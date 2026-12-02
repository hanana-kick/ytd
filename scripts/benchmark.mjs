#!/usr/bin/env node
// Scores declared, source-reviewed judgments. It does not infer truth from text.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync, realpathSync, statSync } from 'node:fs';
import { copyFile, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_MANIFEST = join(ROOT, 'benchmarks/big-buck-bunny-opening/source-manifest.json');
const HEX = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const KINDS = { static_visual: 'visual', on_screen_text: 'on_screen_text' };
const fail = message => { throw new Error(message); };
const requireThat = (condition, message) => { if (!condition) fail(message); };
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
export const sha256 = value => createHash('sha256').update(value).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const unique = values => new Set(values).size === values.length;
const fraction = (n, d, unknown = 0) => d > 0 && unknown === 0 ? n / d : null;

export function parseJsonl(text, label = 'JSONL') {
  return text.split(/\r?\n/).flatMap((line, i) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; } catch (error) { fail(`${label}:${i + 1}: ${error.message}`); }
  });
}

function index(rows, key, label) {
  requireThat(Array.isArray(rows), `${label} must be an array`);
  const result = new Map();
  for (const row of rows) {
    requireThat(row && typeof row === 'object' && typeof row[key] === 'string' && ID.test(row[key]), `${label}: invalid ${key}`);
    requireThat(!result.has(row[key]), `${label}: duplicate ${key} ${row[key]}`);
    result.set(row[key], row);
  }
  return result;
}

export function validateManifest(manifest) {
  requireThat(manifest?.schema_version === '1.0', 'Unsupported benchmark manifest schema_version');
  requireThat(/^[a-z0-9][a-z0-9-]{0,100}$/.test(manifest.dataset_id ?? ''), 'Invalid dataset_id');
  const source = manifest.source;
  requireThat(source && HEX.test(source.sha256 ?? ''), 'Invalid source SHA256');
  requireThat(Number.isSafeInteger(source.bytes) && source.bytes > 0, 'Invalid source byte count');
  requireThat(/^[A-Za-z0-9_-]+\.mp4$/.test(source.file_name ?? ''), 'Invalid source file_name');
  requireThat(Number.isSafeInteger(source.video_duration_ms) && source.video_duration_ms > 0, 'Invalid source duration');
  requireThat(Number.isSafeInteger(source.width) && source.width > 0 && Number.isSafeInteger(source.height) && source.height > 0, 'Invalid source dimensions');
  requireThat(/^[a-f0-9]{40}$/.test(source.mirror_commit ?? ''), 'Source must have a pinned mirror commit');
  let url;
  try { url = new URL(source.download_url); } catch { fail('Invalid source download_url'); }
  requireThat(url.protocol === 'https:' && !url.username && !url.password && url.pathname.split('/').includes(source.mirror_commit), 'Source URL must use HTTPS and its pinned commit');
  requireThat(nonempty(manifest.license?.attribution) && nonempty(manifest.license?.url), 'Source license and attribution are required');
  const rate = /^(\d+)\/(\d+)$/.exec(source.frame_rate ?? '');
  requireThat(rate && Number(rate[1]) > 0 && Number(rate[2]) > 0, 'Invalid source frame_rate');
  const frames = index(manifest.frames, 'id', 'frames');
  requireThat(frames.size > 0, 'At least one point frame is required');
  const times = new Set();
  manifest.frames.forEach((frame, i) => {
    requireThat(frame.kind === 'video_frame' && Number.isSafeInteger(frame.start_ms) && frame.start_ms >= 0 && frame.start_ms < source.video_duration_ms && frame.end_ms === frame.start_ms, `${frame.id}: only exact point frames are supported`);
    requireThat(!times.has(frame.start_ms), `${frame.id}: duplicate point time`); times.add(frame.start_ms);
    requireThat(i === 0 || manifest.frames[i - 1].start_ms < frame.start_ms, 'Frames must be ordered by source time');
    requireThat(Number.isSafeInteger(frame.source_frame_index) && frame.source_frame_index >= 0 && frame.source_frame_index * 1000 * Number(rate[2]) / Number(rate[1]) === frame.start_ms, `${frame.id}: source frame index/time mismatch`);
    requireThat(frame.path === `frames/frame-${String(i + 1).padStart(2, '0')}.png`, `${frame.id}: unexpected frame path`);
    requireThat(Number.isSafeInteger(frame.width) && frame.width > 0 && Number.isSafeInteger(frame.height) && frame.height > 0 && frame.width === manifest.frames[0].width && frame.height === manifest.frames[0].height, `${frame.id}: invalid/inconsistent image dimensions`);
    requireThat(HEX.test(frame.sha256 ?? ''), `${frame.id}: invalid frame SHA256`);
  });
  return frames;
}

export async function verifySource(path, source) {
  requireThat(statSync(path).isFile(), 'Source is not a regular file');
  requireThat(statSync(path).size === source.bytes, 'Source byte count mismatch');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  const actual = hash.digest('hex');
  requireThat(actual === source.sha256, `Source SHA256 mismatch: expected ${source.sha256}, received ${actual}`);
  return actual;
}

function command(binary, args) {
  const result = spawnSync(binary, args, { encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
  requireThat(!result.error && result.status === 0, `${binary} failed: ${result.error?.message ?? result.stderr?.trim() ?? result.status}`);
  return result.stdout;
}

// Always creates its own temporary directory; no media is placed in the repository.
export async function prepareBenchmark({ manifestPath = DEFAULT_MANIFEST, sourcePath = null, extractFrames = false, fetchImpl = globalThis.fetch } = {}) {
  const manifest = json(manifestPath);
  validateManifest(manifest);
  const runDirectory = mkdtempSync(join(tmpdir(), `ytd-benchmark-${manifest.dataset_id}-`));
  const target = join(runDirectory, manifest.source.file_name);
  const partial = `${target}.part`;
  try {
    if (sourcePath) {
      await verifySource(resolve(sourcePath), manifest.source);
      await copyFile(resolve(sourcePath), partial);
    } else {
      const response = await fetchImpl(manifest.source.download_url, { redirect: 'error', signal: AbortSignal.timeout(60000) });
      requireThat(response.ok && response.body, `Source download failed: HTTP ${response.status}`);
      let bytes = 0;
      const bound = new Transform({ transform(chunk, encoding, callback) {
        bytes += chunk.length;
        callback(bytes > manifest.source.bytes ? new Error('Download exceeds expected byte count') : null, chunk);
      } });
      await pipeline(Readable.fromWeb(response.body), bound, createWriteStream(partial, { flags: 'wx' }));
    }
    await verifySource(partial, manifest.source);
    await rename(partial, target);
    const prepared = {
      schema_version: '1.0', dataset_id: manifest.dataset_id, source_sha256: manifest.source.sha256,
      source_verified: true, source_file: manifest.source.file_name,
      manifest_sha256: sha256(readFileSync(manifestPath)), frames_extracted: false, frames: [],
    };
    if (extractFrames) {
      const probe = JSON.parse(command('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,width,height,avg_frame_rate,start_time,duration', '-of', 'json', target]));
      const video = probe.streams?.[0];
      requireThat(video && video.width === manifest.source.width && video.height === manifest.source.height && video.avg_frame_rate === manifest.source.frame_rate && Number(video.start_time) === 0 && Math.abs(Number(video.duration) * 1000 - manifest.source.video_duration_ms) < 1, 'Video metadata does not match the source manifest');
      prepared.video = video;
      prepared.ffmpeg_version = command('ffmpeg', ['-version']).split(/\r?\n/)[0];
      mkdirSync(join(runDirectory, 'frames'));
      const select = manifest.frames.map(frame => `eq(n,${frame.source_frame_index})`).join('+');
      command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', target, '-vf', `select='${select}',scale=${manifest.frames[0].width}:${manifest.frames[0].height}`, '-vsync', '0', join(runDirectory, 'frames/frame-%02d.png')]);
      prepared.frames = manifest.frames.map(frame => {
        const actual = sha256(readFileSync(join(runDirectory, frame.path)));
        return { frame_id: frame.id, path: frame.path, time_ms: frame.start_ms, sha256: actual, matches_reference_image: actual === frame.sha256 };
      });
      prepared.frames_extracted = true;
      prepared.reference_images_match = prepared.frames.every(frame => frame.matches_reference_image);
    }
    writeFileSync(join(runDirectory, 'source-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    writeFileSync(join(runDirectory, 'ATTRIBUTION.txt'), `${manifest.license.attribution}\n${manifest.license.url}\n${manifest.license.changes ?? ''}\n`);
    writeFileSync(join(runDirectory, 'prepared.json'), JSON.stringify(prepared, null, 2) + '\n');
    return { run_directory: runDirectory, ...prepared };
  } catch (error) {
    await rm(partial, { force: true });
    writeFileSync(join(runDirectory, 'prepare-failed.json'), JSON.stringify({ error: error.message }, null, 2) + '\n');
    error.run_directory = runDirectory;
    throw error;
  }
}

function sameIds(rows, subjects, key, label) {
  const result = index(rows, key, label);
  requireThat(result.size === subjects.size && [...result.keys()].every(id => subjects.has(id)), `${label}: every subject needs exactly one judgment; unknown or missing IDs`);
  return result;
}

function summarize(refs, predictions, refJudgments, predJudgments) {
  const count = (rows, judgments, status) => rows.filter(row => judgments.get(row.id).status === status).length;
  const matched = count(refs, refJudgments, 'matched');
  const missed = count(refs, refJudgments, 'missed');
  const refUnknown = count(refs, refJudgments, 'unassessed');
  const supported = count(predictions, predJudgments, 'supported');
  const unsupported = count(predictions, predJudgments, 'unsupported');
  const predUnknown = count(predictions, predJudgments, 'unassessed');
  const atomic = predictions.filter(pred => predJudgments.get(pred.id).atomic);
  const atomicSupported = count(atomic, predJudgments, 'supported');
  const atomicUnsupported = count(atomic, predJudgments, 'unsupported');
  const atomicUnknown = count(atomic, predJudgments, 'unassessed');
  const mapped = new Set(refs.flatMap(ref => refJudgments.get(ref.id).prediction_ids));
  return {
    counts: {
      source_ref_count: refs.length, assessed_reference_units: matched + missed, matched_reference_units: matched, missed_reference_units: missed, unassessed_reference_units: refUnknown,
      predictions_count: predictions.length, assessed_claims: supported + unsupported, supported_claims: supported, unsupported_claims: unsupported, unassessed_claims: predUnknown,
      atomic_claims: atomic.length, assessed_atomic_claims: atomicSupported + atomicUnsupported, supported_atomic_claims: atomicSupported, unsupported_atomic_claims: atomicUnsupported, unassessed_atomic_claims: atomicUnknown,
      non_atomic_claims: predictions.length - atomic.length,
      extra_confirmed_claims: predictions.filter(pred => predJudgments.get(pred.id).status === 'supported' && !mapped.has(pred.id)).length,
    },
    metrics: {
      sampled_reference_recall: fraction(matched, refs.length, refUnknown),
      supported_claim_precision: fraction(supported, predictions.length, predUnknown),
      supported_atomic_claim_precision: fraction(atomicSupported, atomic.length, atomicUnknown),
      unsupported_atomic_claim_rate: fraction(atomicUnsupported, atomic.length, atomicUnknown),
    },
    assessment_coverage: {
      reference_judgments_assessed: fraction(matched + missed, refs.length),
      claim_judgments_assessed: fraction(supported + unsupported, predictions.length),
      non_atomic_claim_rate: fraction(predictions.length - atomic.length, predictions.length),
      unassessed_atomic_claim_rate: fraction(atomicUnknown, atomic.length),
    },
  };
}

// The raw-text hashes bind judgments to exactly the reference/candidate artifacts reviewed.
export function evaluateBenchmark({ manifest, referenceText, predictionText, adjudication, manifestHash, adjudicationHash, sourceVerified = false }) {
  const frames = validateManifest(manifest);
  const references = parseJsonl(referenceText, 'references');
  const predictions = parseJsonl(predictionText, 'predictions');
  const refIndex = index(references, 'id', 'references');
  const predIndex = index(predictions, 'id', 'predictions');
  const atTime = new Map(manifest.frames.map(frame => [frame.start_ms, frame]));
  for (const ref of references) {
    const frame = frames.get(ref.frame_id);
    requireThat(frame && ref.start_ms === frame.start_ms && ref.end_ms === frame.end_ms, `${ref.id}: reference timing/frame mismatch`);
    requireThat(KINDS[ref.assertion_kind] && ref.modality === KINDS[ref.assertion_kind] && nonempty(ref.claim), `${ref.id}: invalid reference category/content`);
  }
  for (const pred of predictions) {
    requireThat(Number.isSafeInteger(pred.time_ms) && atTime.has(pred.time_ms), `${pred.id}: prediction is outside the sampled point times`);
    requireThat(KINDS[pred.assertion_kind] && nonempty(pred.content), `${pred.id}: invalid prediction category/content`);
  }
  requireThat(adjudication?.schema_version === '1.0' && adjudication.dataset_id === manifest.dataset_id, 'Adjudication schema/dataset mismatch');
  requireThat(adjudication.source_sha256 === manifest.source.sha256, 'Adjudication source SHA256 mismatch');
  requireThat(adjudication.reference_sha256 === sha256(referenceText), 'Adjudication reference SHA256 mismatch');
  requireThat(adjudication.prediction_sha256 === sha256(predictionText), 'Adjudication prediction SHA256 mismatch');
  const reviewer = adjudication.reviewer;
  requireThat(nonempty(reviewer?.id) && ['ai_agent', 'human'].includes(reviewer.kind) && reviewer.method === 'direct_frame_inspection' && reviewer.independent_of_extractor === true && nonempty(reviewer.notes), 'An identified independent source-frame reviewer and method/notes are required');
  const reviewed = index(adjudication.reviewed_frames, 'frame_id', 'reviewed_frames');
  for (const [id, frame] of reviewed) requireThat(frames.has(id) && frame.sha256 === frames.get(id).sha256, `${id}: reviewed frame SHA256 mismatch`);
  const refJudgments = sameIds(adjudication.references, refIndex, 'reference_id', 'reference judgments');
  const predJudgments = sameIds(adjudication.predictions, predIndex, 'prediction_id', 'prediction judgments');
  for (const [id, judgment] of predJudgments) {
    requireThat(['supported', 'unsupported', 'unassessed'].includes(judgment.status) && nonempty(judgment.reason), `${id}: invalid prediction status/reason`);
    requireThat(typeof judgment.atomic === 'boolean', `${id}: atomic judgment must be boolean`);
    requireThat(Array.isArray(judgment.frame_ids) && unique(judgment.frame_ids), `${id}: duplicate/invalid frame_ids`);
    const frame = atTime.get(predIndex.get(id).time_ms);
    requireThat(judgment.frame_ids.every(frameId => frameId === frame.id && reviewed.has(frameId)), `${id}: judgment evidence timing/frame mismatch`);
    if (judgment.status !== 'unassessed') requireThat(judgment.frame_ids.length === 1, `${id}: assessed claim requires the reviewed source point frame`);
  }
  const assigned = new Set();
  for (const [id, judgment] of refJudgments) {
    requireThat(['matched', 'missed', 'unassessed'].includes(judgment.status) && nonempty(judgment.reason), `${id}: invalid reference status/reason`);
    requireThat(Array.isArray(judgment.prediction_ids) && unique(judgment.prediction_ids), `${id}: duplicate/invalid prediction mappings`);
    const ref = refIndex.get(id);
    if (judgment.status !== 'unassessed') requireThat(reviewed.has(ref.frame_id), `${id}: reference judgment requires its reviewed source frame`);
    requireThat(judgment.status === 'matched' ? judgment.prediction_ids.length > 0 : judgment.prediction_ids.length === 0, `${id}: only matched references may have prediction mappings`);
    for (const predictionId of judgment.prediction_ids) {
      const pred = predIndex.get(predictionId);
      requireThat(pred, `${id}: unknown mapped prediction ${predictionId}`);
      requireThat(!assigned.has(predictionId), `${predictionId}: duplicate mapping across references; split claims before grading`);
      assigned.add(predictionId);
      requireThat(predJudgments.get(predictionId).status === 'supported', `${id}: matched prediction must be source-supported`);
      requireThat(pred.time_ms === ref.start_ms && KINDS[pred.assertion_kind] === ref.modality, `${id}: match timing/category mismatch`);
    }
  }
  const result = summarize(references, predictions, refJudgments, predJudgments);
  const details = (rows, judgments, status) => rows.filter(row => judgments.get(row.id).status === status).map(row => ({ ...row, judgment: judgments.get(row.id) }));
  return {
    schema_version: '1.0', dataset_id: manifest.dataset_id, evaluation_scope: 'sampled-visual-reference',
    source: { sha256: manifest.source.sha256, bytes: manifest.source.bytes, file_sha256_verified_this_run: sourceVerified, sample_points_ms: manifest.frames.map(frame => frame.start_ms), reviewed_point_samples: reviewed.size, total_point_samples: frames.size },
    artifact_hashes: { manifest_sha256: manifestHash ?? sha256(JSON.stringify(manifest)), reference_sha256: sha256(referenceText), prediction_sha256: sha256(predictionText), adjudication_sha256: adjudicationHash ?? sha256(JSON.stringify(adjudication)) },
    reviewer, ...result,
    by_sample: manifest.frames.map(frame => ({ frame_id: frame.id, time_ms: frame.start_ms, ...summarize(references.filter(ref => ref.frame_id === frame.id), predictions.filter(pred => pred.time_ms === frame.start_ms), refJudgments, predJudgments) })),
    by_modality: Object.values(KINDS).map(modality => ({ modality, ...summarize(references.filter(ref => ref.modality === modality), predictions.filter(pred => KINDS[pred.assertion_kind] === modality), refJudgments, predJudgments) })),
    details: {
      matched_references: details(references, refJudgments, 'matched'), missed_references: details(references, refJudgments, 'missed'), unassessed_references: details(references, refJudgments, 'unassessed'),
      unsupported_claims: details(predictions, predJudgments, 'unsupported'), unassessed_claims: details(predictions, predJudgments, 'unassessed'),
      non_atomic_claims: predictions.filter(pred => !predJudgments.get(pred.id).atomic).map(pred => ({ ...pred, judgment: predJudgments.get(pred.id) })),
      extra_confirmed_claims: predictions.filter(pred => predJudgments.get(pred.id).status === 'supported' && !assigned.has(pred.id)).map(pred => ({ ...pred, judgment: predJudgments.get(pred.id) })),
    },
    limitations: [
      'Recall uses only the annotated information units at the sampled source points; it is not whole-video recall.',
      'Frame samples do not establish motion, speech, sound or coverage between samples.',
      'The evaluator validates and counts explicit judgments; it does not inspect media, infer semantic matches or certify reviewer independence.',
      'References and this trial are AI-reviewed, not human-validated ground truth. A second reviewer can revise the retained judgments.',
      'Extra confirmed claims are supported candidate claims outside the annotated set, not proof that all additional source information was extracted.',
      'Candidate-claim precision includes compound claims only when all their assertions are supported; atomic-claim metrics exclude every atomic:false claim and are separately denominated.',
      'A metric is null when its denominator is zero or any relevant judgment is unassessed; counts and assessment coverage remain visible.',
    ],
  };
}

export async function scoreBenchmark({ manifestPath = DEFAULT_MANIFEST, referencePath = join(dirname(manifestPath), 'reference-units.jsonl'), predictionPath, adjudicationPath, sourcePath = null }) {
  requireThat(predictionPath && adjudicationPath, 'score requires --predictions and --adjudication');
  const manifestText = readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(manifestText);
  validateManifest(manifest);
  if (sourcePath) await verifySource(sourcePath, manifest.source);
  const adjudicationText = readFileSync(adjudicationPath, 'utf8');
  return evaluateBenchmark({ manifest, referenceText: readFileSync(referencePath, 'utf8'), predictionText: readFileSync(predictionPath, 'utf8'), adjudication: JSON.parse(adjudicationText), manifestHash: sha256(manifestText), adjudicationHash: sha256(adjudicationText), sourceVerified: Boolean(sourcePath) });
}

async function main(args) {
  const action = args.shift();
  if (!action || action === '--help') {
    console.log('Usage:\n  node scripts/benchmark.mjs prepare [--manifest FILE] [--source MP4] [--frames]\n  node scripts/benchmark.mjs score --predictions JSONL --adjudication JSON [--manifest FILE] [--references JSONL] [--source MP4] [--out JSON]\nprepare downloads the pinned, SHA256-verified source into a unique OS temporary directory. --frames additionally requires ffprobe and ffmpeg. score uses explicit source-reviewed judgments, never text similarity.');
    return;
  }
  requireThat(['prepare', 'score'].includes(action), `Unknown command: ${action}`);
  const values = {};
  const allowed = action === 'prepare' ? ['manifest', 'source', 'frames'] : ['manifest', 'references', 'predictions', 'adjudication', 'source', 'out'];
  while (args.length) {
    const option = args.shift();
    requireThat(option.startsWith('--') && allowed.includes(option.slice(2)) && !Object.hasOwn(values, option.slice(2)), `Unknown/duplicate option: ${option}`);
    const key = option.slice(2);
    if (key === 'frames') values[key] = true;
    else { const value = args.shift(); requireThat(value && !value.startsWith('--'), `Missing value: ${option}`); values[key] = resolve(value); }
  }
  const options = { manifestPath: values.manifest ?? DEFAULT_MANIFEST, sourcePath: values.source, extractFrames: values.frames, referencePath: values.references, predictionPath: values.predictions, adjudicationPath: values.adjudication };
  if (action === 'prepare') console.log(JSON.stringify(await prepareBenchmark(options), null, 2));
  else {
    const report = await scoreBenchmark(options);
    if (values.out) {
      const identity = path => existsSync(path) ? realpathSync(path) : resolve(path);
      const inputs = [options.manifestPath, options.referencePath ?? join(dirname(options.manifestPath), 'reference-units.jsonl'), values.predictions, values.adjudication, values.source].filter(Boolean);
      requireThat(!inputs.some(path => identity(path) === identity(values.out)), '--out must not overwrite an input artifact');
      writeFileSync(values.out, JSON.stringify(report, null, 2) + '\n');
      console.log(JSON.stringify({ report: values.out, counts: report.counts, metrics: report.metrics }, null, 2));
    } else console.log(JSON.stringify(report, null, 2));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(JSON.stringify({ ok: false, error: error.message, ...(error.run_directory ? { run_directory: error.run_directory } : {}) }, null, 2));
    process.exitCode = 1;
  });
}
