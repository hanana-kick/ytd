import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DEFAULT_MANIFEST, evaluateBenchmark, parseJsonl, prepareBenchmark, scoreBenchmark, sha256, validateManifest } from '../scripts/benchmark.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'scripts/benchmark.mjs');
const realManifest = JSON.parse(readFileSync(DEFAULT_MANIFEST, 'utf8'));
const fixtures = JSON.parse(readFileSync(join(root, 'benchmarks/fixtures/derived-cases.json'), 'utf8'));
const jsonl = rows => rows.map(row => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : '');
function temporary(t) { const dir = mkdtempSync(join(tmpdir(), 'ytd-benchmark-test-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; }
function sample(caseIndex = 0) {
  const entry = fixtures.cases[caseIndex];
  const references = structuredClone(fixtures.references), predictions = structuredClone(fixtures.predictions);
  const manifest = structuredClone(realManifest);
  const referenceText = jsonl(references), predictionText = jsonl(predictions);
  const adjudication = {
    schema_version: '1.0', dataset_id: manifest.dataset_id, source_sha256: manifest.source.sha256,
    reference_sha256: sha256(referenceText), prediction_sha256: sha256(predictionText),
    reviewer: { id: 'test-fixture-only', kind: 'ai_agent', method: 'direct_frame_inspection', independent_of_extractor: true, notes: 'Hand-authored test judgments; not an actual quality trial.' },
    reviewed_frames: manifest.frames.slice(0, 2).map(frame => ({ frame_id: frame.id, sha256: frame.sha256 })),
    references: references.map((ref, i) => ({ reference_id: ref.id, status: entry.reference_statuses[i], prediction_ids: i === 0 ? ['pred-cloud'] : [], reason: 'Explicit fixture judgment.' })),
    predictions: predictions.map((pred, i) => ({ prediction_id: pred.id, status: entry.prediction_statuses[i], frame_ids: [i === 0 ? 'frame-01' : 'frame-02'], atomic: true, reason: 'Explicit fixture judgment.' })),
  };
  return { manifest, referenceText, predictionText, adjudication };
}
function replaceRows(input, name, rows) {
  input[`${name}Text`] = jsonl(rows);
  input.adjudication[`${name}_sha256`] = sha256(input[`${name}Text`]);
}
function files(t, input = sample()) {
  const dir = temporary(t);
  const paths = { manifest: join(dir, 'manifest.json'), references: join(dir, 'references.jsonl'), predictions: join(dir, 'predictions.jsonl'), adjudication: join(dir, 'adjudication.json') };
  writeFileSync(paths.manifest, JSON.stringify(input.manifest));
  writeFileSync(paths.references, input.referenceText); writeFileSync(paths.predictions, input.predictionText);
  writeFileSync(paths.adjudication, JSON.stringify(input.adjudication));
  return { dir, paths, args: ['score', '--manifest', paths.manifest, '--references', paths.references, '--predictions', paths.predictions, '--adjudication', paths.adjudication] };
}

test('the two derived fixtures count source-reviewed matches, misses and wrong claims', () => {
  fixtures.cases.forEach((entry, i) => {
    const report = evaluateBenchmark(sample(i));
    assert.equal(report.metrics.sampled_reference_recall, entry.expected_recall);
    assert.equal(report.metrics.supported_claim_precision, entry.expected_precision);
    assert.equal(report.counts.extra_confirmed_claims, 1);
    assert.equal(report.details.extra_confirmed_claims[0].id, 'pred-extra');
    assert.equal(report.source.file_sha256_verified_this_run, false);
  });
  const report = evaluateBenchmark(sample());
  assert.equal(report.details.missed_references[0].id, 'ref-flowers');
  assert.equal(report.details.unsupported_claims[0].content, 'A purple moon is visible.');
  assert.equal(report.by_sample[0].metrics.sampled_reference_recall, 1);
  assert.equal(report.by_sample[1].metrics.supported_claim_precision, 0.5);
});

test('unassessed and empty denominators yield null without hiding assessment coverage', () => {
  const unassessed = evaluateBenchmark(sample(1));
  assert.equal(unassessed.counts.unassessed_reference_units, 1);
  assert.equal(unassessed.counts.unassessed_claims, 1);
  assert.equal(unassessed.assessment_coverage.reference_judgments_assessed, 0.5);
  assert.equal(unassessed.assessment_coverage.claim_judgments_assessed, 2 / 3);
  assert.equal(unassessed.assessment_coverage.unassessed_atomic_claim_rate, 1 / 3);
  assert.equal(unassessed.metrics.unsupported_atomic_claim_rate, null);
  const input = sample(); replaceRows(input, 'reference', []); replaceRows(input, 'prediction', []);
  input.adjudication.references = []; input.adjudication.predictions = [];
  const empty = evaluateBenchmark(input);
  assert.equal(Object.values(empty.metrics).every(value => value === null), true);
  assert.equal(empty.assessment_coverage.reference_judgments_assessed, null);
  assert.equal(empty.assessment_coverage.claim_judgments_assessed, null);
});

test('each reference and prediction requires one explicit judgment, including unassessed rows', () => {
  for (const section of ['references', 'predictions']) {
    const missing = sample(); missing.adjudication[section].pop();
    assert.throws(() => evaluateBenchmark(missing), /every subject needs exactly one judgment/);
    const duplicate = sample(); duplicate.adjudication[section].push(duplicate.adjudication[section][0]);
    assert.throws(() => evaluateBenchmark(duplicate), /duplicate/);
  }
  const unknown = sample(); unknown.adjudication.references[0].reference_id = 'unknown';
  assert.throws(() => evaluateBenchmark(unknown), /unknown or missing IDs/);
  const malformed = sample(); malformed.adjudication.predictions[0].status = 'correct';
  assert.throws(() => evaluateBenchmark(malformed), /invalid prediction status/);
});

test('stale source, reference, prediction and reviewed frame hashes are rejected', () => {
  for (const field of ['source_sha256', 'reference_sha256', 'prediction_sha256']) {
    const input = sample(); input.adjudication[field] = '0'.repeat(64);
    assert.throws(() => evaluateBenchmark(input), /SHA256 mismatch/);
  }
  const frame = sample(); frame.adjudication.reviewed_frames[0].sha256 = '0'.repeat(64);
  assert.throws(() => evaluateBenchmark(frame), /frame SHA256 mismatch/);
  const changed = sample(); changed.predictionText += '\n';
  assert.throws(() => evaluateBenchmark(changed), /prediction SHA256 mismatch/);
});

test('matches cannot reuse a prediction, include unsupported claims, or cross point/category boundaries', () => {
  const duplicate = sample();
  const refs = parseJsonl(duplicate.referenceText); refs.push({ ...refs[0], id: 'ref-other' });
  replaceRows(duplicate, 'reference', refs);
  duplicate.adjudication.references.push({ ...duplicate.adjudication.references[0], reference_id: 'ref-other' });
  assert.throws(() => evaluateBenchmark(duplicate), /duplicate mapping across references/);
  const unsupported = sample(); unsupported.adjudication.predictions[0].status = 'unsupported';
  assert.throws(() => evaluateBenchmark(unsupported), /must be source-supported/);
  const timing = sample(); timing.adjudication.references[0].prediction_ids = ['pred-extra'];
  assert.throws(() => evaluateBenchmark(timing), /timing\/category mismatch/);
  const category = sample(); const preds = parseJsonl(category.predictionText); preds[0].assertion_kind = 'on_screen_text'; replaceRows(category, 'prediction', preds);
  assert.throws(() => evaluateBenchmark(category), /timing\/category mismatch/);
  const outside = sample(); const outsidePreds = parseJsonl(outside.predictionText); outsidePreds[0].time_ms++;
  replaceRows(outside, 'prediction', outsidePreds); assert.throws(() => evaluateBenchmark(outside), /outside the sampled point times/);
});

test('assessed statements require point-frame evidence and identified independent review', () => {
  const noFrames = sample(); noFrames.adjudication.predictions[0].frame_ids = [];
  assert.throws(() => evaluateBenchmark(noFrames), /requires the reviewed source point frame/);
  const wrongFrame = sample(); wrongFrame.adjudication.predictions[0].frame_ids = ['frame-02'];
  assert.throws(() => evaluateBenchmark(wrongFrame), /evidence timing\/frame mismatch/);
  const duplicateFrame = sample(); duplicateFrame.adjudication.predictions[0].frame_ids.push('frame-01');
  assert.throws(() => evaluateBenchmark(duplicateFrame), /duplicate\/invalid frame_ids/);
  const notIndependent = sample(); notIndependent.adjudication.reviewer.independent_of_extractor = false;
  assert.throws(() => evaluateBenchmark(notIndependent), /independent source-frame reviewer/);
  const reason = sample(); reason.adjudication.predictions[0].reason = ' ';
  assert.throws(() => evaluateBenchmark(reason), /invalid prediction status\/reason/);
});

test('multiple supported predictions can jointly recover one reference without a text-overlap rule', () => {
  const input = sample(); const preds = parseJsonl(input.predictionText);
  preds.push({ ...preds[0], id: 'pred-second', content: 'A differently worded observed detail.' }); replaceRows(input, 'prediction', preds);
  input.adjudication.predictions.push({ ...input.adjudication.predictions[0], prediction_id: 'pred-second', atomic: false });
  input.adjudication.references[0].prediction_ids.push('pred-second');
  const report = evaluateBenchmark(input);
  assert.equal(report.counts.matched_reference_units, 1);
  assert.equal(report.counts.non_atomic_claims, 1);
  assert.equal(report.metrics.supported_claim_precision, 3 / 4);
  assert.equal(report.metrics.supported_atomic_claim_precision, 2 / 3);
  assert.equal(report.metrics.unsupported_atomic_claim_rate, 1 / 3);
  assert.equal(report.assessment_coverage.non_atomic_claim_rate, 1 / 4);
  assert.equal(report.details.matched_references[0].judgment.prediction_ids.length, 2);
});

test('manifest validation rejects unpinned downloads, escaping frame paths and invented frame times', () => {
  for (const mutate of [m => { m.source.download_url = m.source.download_url.replace(m.source.mirror_commit, 'main'); }, m => { m.frames[0].path = '../escape.png'; }, m => { m.frames[0].source_frame_index++; }, m => { m.frames[0].end_ms++; }]) {
    const manifest = structuredClone(realManifest); mutate(manifest); assert.throws(() => validateManifest(manifest));
  }
});

test('prepare rejects bad downloaded bytes and oversized responses before publishing prepared.json', async t => {
  const dir = temporary(t), manifest = structuredClone(realManifest);
  manifest.source.bytes = 4; manifest.source.sha256 = sha256('good');
  const manifestPath = join(dir, 'manifest.json'); writeFileSync(manifestPath, JSON.stringify(manifest));
  for (const body of ['evil', 'larger']) {
    await assert.rejects(prepareBenchmark({ manifestPath, fetchImpl: async () => new Response(body) }), error => {
      t.after(() => rmSync(error.run_directory, { recursive: true, force: true }));
      assert.match(error.message, /SHA256 mismatch|exceeds expected byte count/);
      assert.equal(existsSync(join(error.run_directory, 'prepared.json')), false);
      assert.equal(existsSync(join(error.run_directory, manifest.source.file_name)), false);
      return true;
    });
  }
});

test('prepare verifies downloads/local copies and always allocates unique temporary output', async t => {
  const dir = temporary(t), manifest = structuredClone(realManifest);
  manifest.source.bytes = 4; manifest.source.sha256 = sha256('good');
  const manifestPath = join(dir, 'manifest.json'), sourcePath = join(dir, 'source.mp4');
  writeFileSync(manifestPath, JSON.stringify(manifest)); writeFileSync(sourcePath, 'good');
  const a = await prepareBenchmark({ manifestPath, sourcePath });
  const b = await prepareBenchmark({ manifestPath, fetchImpl: async url => { assert.equal(url, manifest.source.download_url); return new Response('good'); } });
  for (const run of [a, b]) { t.after(() => rmSync(run.run_directory, { recursive: true, force: true })); assert.equal(run.source_verified, true); assert.equal(run.frames_extracted, false); assert.equal(readFileSync(join(run.run_directory, manifest.source.file_name), 'utf8'), 'good'); }
  assert.notEqual(a.run_directory, b.run_directory);
});

test('CLI rejects an invalid download hash with a failure exit status', t => {
  const dir = temporary(t), manifest = structuredClone(realManifest);
  manifest.source.bytes = 4; manifest.source.sha256 = sha256('good');
  const manifestPath = join(dir, 'manifest.json'), preload = join(dir, 'mock-download.cjs');
  writeFileSync(manifestPath, JSON.stringify(manifest));
  writeFileSync(preload, "globalThis.fetch = async () => new Response('evil');\n");
  const result = spawnSync(process.execPath, ['--require', preload, cli, 'prepare', '--manifest', manifestPath], { encoding: 'utf8' });
  assert.equal(result.status, 1); const error = JSON.parse(result.stderr); assert.match(error.error, /SHA256 mismatch/);
  t.after(() => rmSync(error.run_directory, { recursive: true, force: true }));
});

test('CLI preserves a scored report and fails on bad judgments or an input-overwriting output', t => {
  const packet = files(t), output = join(packet.dir, 'report.json');
  const result = spawnSync(process.execPath, [cli, ...packet.args, '--out', output], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); assert.equal(JSON.parse(readFileSync(output)).counts.missed_reference_units, 1);
  const before = readFileSync(packet.paths.predictions, 'utf8');
  const overwrite = spawnSync(process.execPath, [cli, ...packet.args, '--out', packet.paths.predictions], { encoding: 'utf8' });
  assert.equal(overwrite.status, 1); assert.match(overwrite.stderr, /must not overwrite/); assert.equal(readFileSync(packet.paths.predictions, 'utf8'), before);
  const bad = JSON.parse(readFileSync(packet.paths.adjudication)); bad.predictions.pop(); writeFileSync(packet.paths.adjudication, JSON.stringify(bad));
  const failure = spawnSync(process.execPath, [cli, ...packet.args], { encoding: 'utf8' });
  assert.equal(failure.status, 1); assert.match(failure.stderr, /every subject needs exactly one judgment/);
});

test('the retained real-source trial has current artifact bindings and a reproducible summary', async () => {
  const dir = dirname(DEFAULT_MANIFEST);
  const report = JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
  const replay = await scoreBenchmark({ predictionPath: join(dir, 'predictions.jsonl'), adjudicationPath: join(dir, 'adjudication.json') });
  assert.deepEqual(replay.artifact_hashes, report.artifact_hashes);
  assert.deepEqual(replay.counts, report.counts);
  assert.deepEqual(replay.metrics, report.metrics);
  assert.deepEqual(replay.assessment_coverage, report.assessment_coverage);
  assert.deepEqual(replay.details, report.details);
  assert.equal(replay.source.file_sha256_verified_this_run, false);
  const trial = JSON.parse(readFileSync(join(dir, 'trial-provenance.json'), 'utf8'));
  assert.equal(trial.reference_sha256, replay.artifact_hashes.reference_sha256);
  assert.equal(trial.prediction_sha256, replay.artifact_hashes.prediction_sha256);
  assert.equal(trial.adjudication_sha256, replay.artifact_hashes.adjudication_sha256);
  assert.equal(trial.source_sha256, realManifest.source.sha256);
  assert.equal(trial.extraction.candidate_count, parseJsonl(readFileSync(join(dir, 'predictions.jsonl'), 'utf8')).length);
  const prepared = JSON.parse(readFileSync(join(dir, 'preparation.json'), 'utf8'));
  assert.equal(prepared.source_sha256, realManifest.source.sha256);
  assert.equal(prepared.manifest_sha256, replay.artifact_hashes.manifest_sha256);
  for (const frame of prepared.frames) assert.equal(frame.sha256, realManifest.frames.find(source => source.id === frame.frame_id).sha256);
});
