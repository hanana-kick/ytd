#!/usr/bin/env node
// A review queue and hash-bound decisions, not an automated semantic oracle.
import { existsSync, readdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseJSONL, isMainEligible } from './check-timeline.mjs';
import { withRunLock } from './run.mjs';
import { loadArtifacts, readArtifact, hashObject } from './lib/artifacts.mjs';

const nonempty = value => typeof value === 'string' && !!value.trim();
const object = value => value && typeof value === 'object' && !Array.isArray(value);
export const REVIEW_CHECKS = Object.freeze({
  merge: ['all_information_accounted_for', 'provenance_preserved', 'uncertainty_preserved'],
  record: ['meaning_preserved', 'details_preserved', 'qualification_preserved', 'time_and_order_preserved'],
  paragraph: ['no_unsupported_claims', 'attribution_preserved', 'no_unjustified_causality', 'event_focused_narrative', 'natural_requested_language', 'neutral_titles_and_paragraphs', 'elapsed_time_correct'],
});

function sourcesFor(records, data, receipts) {
  const evidence = new Map(data.evidence.map(e => [e.id, e]));
  const ids = [...new Set(records.flatMap(r => r?.source_ids ?? []))].sort();
  return ids.map(id => {
    const source = evidence.get(id);
    if (!source) throw new Error('Review refers to missing source evidence: ' + id);
    const artifacts = ['artifact', 'reply_artifact', 'media_artifact'].filter(key => source[key]).map(key => {
      const receipt = receipts.get(source[key]);
      if (!receipt) throw new Error('Review source artifact not loaded: ' + source[key]);
      return { field: key, reference: source[key], sha256: receipt.sha256 };
    });
    return { evidence: source, artifacts };
  });
}

export function buildReviewQueue(data, receipts) {
  const records = new Map(data.timeline.map(r => [r.id, r]));
  const mappings = new Map(data.mergeMap.map(m => [m.input_record_id, m]));
  const paragraphs = (data.narrative.scenes ?? []).flatMap((scene, sceneIndex) => scene.paragraphs.map((p, index) => ({
    ...p, scene_id: scene.id, scene_title: scene.title, scene_index: sceneIndex, paragraph_index: index,
  })));
  const tasks = [];
  const add = (kind, subjectId, context) => {
    const task = { schema_version: '0.5.0', id: `${kind}:${subjectId}`, kind, subject_id: subjectId,
      run_id: data.metadata.run_id, required_checks: REVIEW_CHECKS[kind], context };
    tasks.push({ ...task, fingerprint: hashObject(task) });
  };
  for (const input of data.inputRecords) {
    const mapping = mappings.get(input.id), targets = (mapping?.canonical_ids ?? []).map(id => records.get(id)).filter(Boolean);
    add('merge', input.id, { input, mapping: mapping ?? null, targets,
      paragraphs: paragraphs.filter(p => p.timeline_ids.some(id => targets.some(r => r.id === id))),
      sources: sourcesFor([input, ...targets], data, receipts) });
  }
  for (const record of data.timeline.filter(r => isMainEligible(r) || r.type === 'gap')) {
    add('record', record.id, { record, paragraphs: paragraphs.filter(p => p.timeline_ids.includes(record.id)),
      sources: sourcesFor([record], data, receipts) });
  }
  for (const paragraph of paragraphs) {
    const linked = paragraph.timeline_ids.map(id => records.get(id));
    if (linked.some(r => !r)) throw new Error('Review paragraph links an unknown timeline record: ' + paragraph.id);
    add('paragraph', paragraph.id, { paragraph, records: linked, sources: sourcesFor(linked, data, receipts) });
  }
  if (new Set(tasks.map(t => t.id)).size !== tasks.length) throw new Error('Duplicate semantic review subject ID');
  return { schema_version: '0.5.0', run_id: data.metadata.run_id,
    scope: 'Information retention from inputs through canonical records into narrative; declared judgments require direct comparison.',
    instructions: [
      'Compare each distinct information unit. Check names, quantities, examples, repetitions, negation, qualifications and source uncertainty.',
      'Check all paragraph claims, including its scene title, against the linked records. A source ID alone is not semantic preservation.',
      'Apply references/narrative-style.md: record events, actions and dialogue rather than the extraction process; preserve uncertainty without repetitive audit narration. Reject unnecessary source-language glosses, editorial titles, mechanically long or fragmented paragraphs, and incorrect elapsed clock forms. Do not omit details to achieve a smoother style.',
      'Inspect the referenced sources when judging grounding. Keep original-media truth separate from retention of already scoped claims.',
      'Use pass only after every required check succeeds. Use fail for a known defect and unavailable when comparison cannot be completed.',
      'An independent reviewer must provide a concrete reason. This tool never generates passing judgments.',
    ], tasks, fingerprint: hashObject(tasks) };
}

export function checkSemanticReview(data, reviews, receipts) {
  const queue = buildReviewQueue(data, receipts), expected = new Map(queue.tasks.map(t => [t.id, t]));
  const invalid = [], errors = [], seen = new Set();
  const counts = { required: queue.tasks.length, passed: 0, failed: 0, unavailable: 0, missing: 0, invalid: 0 };
  if (!Array.isArray(reviews)) { invalid.push('Semantic reviews must be an array of JSONL decisions'); reviews = []; }
  for (const review of reviews) {
    const start = invalid.length;
    if (!object(review) || !nonempty(review.id)) { invalid.push('Semantic review requires a subject ID'); continue; }
    if (seen.has(review.id)) invalid.push(review.id + ': duplicate semantic review');
    seen.add(review.id);
    const task = expected.get(review.id);
    if (!task) { invalid.push(review.id + ': unknown semantic review subject'); continue; }
    if (review.schema_version !== '0.5.0') invalid.push(review.id + ': unsupported review schema');
    if (review.fingerprint !== task.fingerprint) invalid.push(review.id + ': stale review; source, wording, mapping or order changed');
    if (!['pass', 'fail', 'unavailable'].includes(review.verdict)) invalid.push(review.id + ': explicit pass/fail/unavailable verdict required');
    if (!nonempty(review.reason)) invalid.push(review.id + ': concrete comparison reason required');
    if (!object(review.reviewer) || !nonempty(review.reviewer.id) || !['human', 'ai_agent'].includes(review.reviewer.kind)
      || typeof review.reviewer.independent_of_writer !== 'boolean') invalid.push(review.id + ': reviewer identity and independence declaration required');
    if (!object(review.checks) || Object.keys(review.checks).length !== task.required_checks.length
      || !task.required_checks.every(key => Object.hasOwn(review.checks, key)
        && (typeof review.checks[key] === 'boolean' || review.verdict === 'unavailable' && review.checks[key] === null))) invalid.push(review.id + ': all required comparison checks must be recorded');
    if (invalid.length !== start) continue;
    if (review.verdict === 'pass') {
      if (!task.required_checks.every(key => review.checks[key] === true)) { counts.failed++; errors.push(review.id + ': pass conflicts with a failed comparison check'); }
      else if (!review.reviewer.independent_of_writer) { counts.failed++; errors.push(review.id + ': independent comparison is still required'); }
      else counts.passed++;
    } else if (review.verdict === 'fail') { counts.failed++; errors.push(review.id + ': semantic comparison failed: ' + review.reason); }
    else { counts.unavailable++; errors.push(review.id + ': semantic comparison unavailable: ' + review.reason); }
  }
  for (const task of queue.tasks) if (!seen.has(task.id)) { counts.missing++; errors.push(task.id + ': semantic comparison is missing'); }
  counts.invalid = invalid.length;
  const allErrors = [...invalid, ...errors];
  return { ok: allErrors.length === 0, status: allErrors.length ? (counts.failed || counts.invalid ? 'failed' : 'pending')
    : queue.tasks.length ? 'passed' : 'not_applicable', counts, errors: allErrors, invalid_errors: invalid,
    queue_fingerprint: queue.fingerprint, reviews_fingerprint: hashObject(reviews),
    limitation: 'These checks bind explicit reviewer judgments to exact inputs; they do not automatically prove semantic accuracy or source recall.' };
}

function readInputs(directory) {
  const json = name => JSON.parse(readArtifact(directory, name).text);
  const lines = name => parseJSONL(readArtifact(directory, name).text, name);
  const data = { metadata: json('metadata.json'), narrative: json('narrative.json'), evidence: lines('evidence.jsonl'),
    timeline: lines('timeline.jsonl'), mergeMap: lines('merge-map.jsonl'), inputRecords: [] };
  // Use the same explicit chunk inventory as the integrated gate, without a
  // dependency cycle between the gate and this pure review implementation.
  const files = [];
  const walk = (path, prefix) => {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const relative = prefix + '/' + entry.name;
      if (entry.isDirectory()) walk(join(path, entry.name), relative);
      else if (entry.name.endsWith('.jsonl')) files.push(relative);
      else throw new Error('Unexpected chunk entry: ' + relative);
    }
  };
  walk(join(directory, 'chunks'), 'chunks');
  data.inputRecords = files.sort().flatMap(lines);
  const { receipts } = loadArtifacts(directory, data.evidence);
  const reviews = existsSync(join(directory, 'semantic-review.jsonl')) ? lines('semantic-review.jsonl') : [];
  return { data, receipts, reviews };
}
function atomic(directory, name, content) {
  const temporary = join(directory, '.' + name + '.' + randomUUID() + '.tmp');
  try { writeFileSync(temporary, content, { flag: 'wx' }); renameSync(temporary, join(directory, name)); }
  finally { try { unlinkSync(temporary); } catch {} }
}

export function prepareReview(directory) {
  return withRunLock(directory, () => {
    const { data, receipts } = readInputs(directory), queue = buildReviewQueue(data, receipts);
    atomic(directory, 'review-queue.json', JSON.stringify(queue, null, 2) + '\n');
    return { ok: true, path: join(directory, 'review-queue.json'), tasks: queue.tasks.length,
      queue_fingerprint: queue.fingerprint, instruction: 'An independent reviewer must compare the supplied contexts and source artifacts, then supply semantic-review.jsonl. No passing judgments were generated.' };
  });
}

export function applyReviews(directory, reviews) {
  return withRunLock(directory, () => {
    const { data, receipts } = readInputs(directory), result = checkSemanticReview(data, reviews, receipts);
    if (result.invalid_errors.length) throw new Error(result.invalid_errors.join('\n'));
    atomic(directory, 'semantic-review.jsonl', reviews.map(row => JSON.stringify(row)).join('\n') + (reviews.length ? '\n' : ''));
    return result;
  });
}

export function checkReviews(directory) {
  return withRunLock(directory, () => {
    const { data, receipts, reviews } = readInputs(directory);
    return checkSemanticReview(data, reviews, receipts);
  });
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node review.mjs prepare RUN\n       node review.mjs apply RUN REVIEW.jsonl\n       node review.mjs check RUN\nPrepare comparison tasks, record explicit reviewer decisions, or verify their freshness. This tool never auto-approves prose.'); return;
  }
  try {
    const [command, directory, path] = args;
    if (!directory || !['prepare', 'apply', 'check'].includes(command) || args.length !== (command === 'apply' ? 3 : 2)) throw new Error('Use review.mjs --help');
    const root = resolve(directory);
    const result = command === 'prepare' ? prepareReview(root) : command === 'check' ? checkReviews(root)
      : applyReviews(root, parseJSONL(readFileSync(resolve(path), 'utf8'), path));
    console.log(JSON.stringify(result, null, 2)); if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(JSON.stringify({ ok: false, errors: [error.message] }, null, 2)); process.exitCode = 2; }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
