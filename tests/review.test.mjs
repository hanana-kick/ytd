import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runFixture } from './helpers/run-fixture.mjs';
import { loadArtifacts } from '../skills/ytd/scripts/lib/artifacts.mjs';
import { buildReviewQueue, checkSemanticReview, prepareReview, applyReviews, checkReviews } from '../skills/ytd/scripts/review.mjs';

function fixture(t) { const f = runFixture({ reviewed: false }); t.after(() => rmSync(f.directory, { recursive: true, force: true })); return f; }
const receipts = f => loadArtifacts(f.directory, f.data.evidence).receipts;
// Synthetic explicit decisions test bookkeeping, not a claim of real media review.
const judgments = queue => queue.tasks.map(task => ({ schema_version: '0.5.0', id: task.id, fingerprint: task.fingerprint,
  verdict: 'pass', reviewer: { id: 'synthetic-test-reviewer', kind: 'ai_agent', independent_of_writer: true },
  checks: Object.fromEntries(task.required_checks.map(key => [key, true])), reason: 'Synthetic comparison: the sole bicycle statement is unchanged.' }));

test('review queue covers pre-merge information, canonical units and whole paragraphs without approving them', t => {
  const f = fixture(t), prepared = prepareReview(f.directory);
  assert.equal(prepared.tasks, 3); assert.equal(existsSync(join(f.directory, 'semantic-review.jsonl')), false);
  const queue = JSON.parse(readFileSync(prepared.path));
  assert.deepEqual(queue.tasks.map(task => task.kind), ['merge', 'record', 'paragraph']);
  assert.ok(queue.tasks.every(task => !Object.hasOwn(task, 'verdict')));
  assert.equal(checkReviews(f.directory).ok, false);
  assert.equal(applyReviews(f.directory, judgments(queue)).ok, true);
  assert.equal(checkReviews(f.directory).status, 'passed');
});

test('changed numbers, negation, scene titles or ordering invalidate earlier semantic approval', t => {
  for (const mutate of [
    f => { f.data.narrative.scenes[0].paragraphs[0].text = '자전거 세 대가 보이지 않는다.'; },
    f => { f.data.narrative.scenes[0].title = '자전거를 훔치는 범인'; },
    f => { f.data.timeline[0].content = '자전거 두 대가 보인다.'; },
  ]) {
    const f = fixture(t), queue = buildReviewQueue(f.data, receipts(f)), reviews = judgments(queue);
    mutate(f); const result = checkSemanticReview(f.data, reviews, receipts(f));
    assert.equal(result.ok, false); assert.match(result.errors.join('\n'), /stale review/);
  }
});

test('source artifact changes invalidate decisions even when paragraph strings are unchanged', t => {
  const f = fixture(t), reviews = judgments(buildReviewQueue(f.data, receipts(f)));
  writeFileSync(join(f.directory, 'evidence/frame.txt'), 'Synthetic corrected observation: no bicycle.');
  assert.match(checkSemanticReview(f.data, reviews, receipts(f)).errors.join('\n'), /stale review/);
});

test('known omission and unsupported prose fail through explicit independent comparison', t => {
  const f = fixture(t), queue = buildReviewQueue(f.data, receipts(f)), reviews = judgments(queue);
  reviews.find(r => r.id === 'record:r-1').checks.qualification_preserved = false;
  let result = checkSemanticReview(f.data, reviews, receipts(f));
  assert.equal(result.ok, false); assert.match(result.errors.join('\n'), /pass conflicts/);
  reviews.find(r => r.id === 'record:r-1').verdict = 'fail';
  reviews.find(r => r.id === 'record:r-1').reason = 'The scoped uncertainty was dropped.';
  const p = reviews.find(r => r.id === 'paragraph:p-1'); p.verdict = 'fail'; p.checks.no_unsupported_claims = false;
  p.reason = 'The paragraph claims a cause not established by its linked source.';
  result = applyReviews(f.directory, reviews);
  assert.equal(result.status, 'failed'); assert.equal(result.counts.failed, 2);
  assert.equal(checkReviews(f.directory).ok, false);
});

test('self-approval, missing judgments, unknown IDs and duplicate rows do not certify prose', t => {
  const f = fixture(t), queue = buildReviewQueue(f.data, receipts(f)), reviews = judgments(queue);
  reviews[0].reviewer.independent_of_writer = false;
  assert.match(checkSemanticReview(f.data, reviews, receipts(f)).errors.join('\n'), /independent comparison/);
  reviews[0].reviewer.independent_of_writer = true;
  assert.equal(checkSemanticReview(f.data, reviews.slice(1), receipts(f)).counts.missing, 1);
  assert.throws(() => applyReviews(f.directory, [...reviews, reviews[0]]), /duplicate/);
  assert.throws(() => applyReviews(f.directory, [...reviews, { ...reviews[0], id: 'record:imaginary' }]), /unknown/);
});

test('unavailable comparison remains pending and never turns into a pass', t => {
  const f = fixture(t), reviews = judgments(buildReviewQueue(f.data, receipts(f)));
  reviews[0].verdict = 'unavailable'; reviews[0].reason = 'The reviewer could not inspect the relevant source.';
  for (const key of Object.keys(reviews[0].checks)) reviews[0].checks[key] = null;
  const result = applyReviews(f.directory, reviews);
  assert.equal(result.status, 'pending'); assert.equal(result.counts.unavailable, 1); assert.equal(result.ok, false);
});

test('an empty blocked archive has no semantic assertions to approve', t => {
  const f = fixture(t); f.data.timeline = []; f.data.inputRecords = []; f.data.mergeMap = []; f.data.narrative.scenes = [];
  const result = checkSemanticReview(f.data, [], receipts(f));
  assert.equal(result.status, 'not_applicable'); assert.equal(result.ok, true); assert.equal(result.counts.required, 0);
  assert.equal(checkSemanticReview(f.data, {}, receipts(f)).ok, false);
});

test('CLI prepares and validates without creating passing decisions', t => {
  const f = fixture(t), cli = fileURLToPath(new URL('../skills/ytd/scripts/review.mjs', import.meta.url));
  const call = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(call('prepare', f.directory).status, 0);
  assert.equal(call('check', f.directory).status, 1);
  const input = join(f.directory, 'decisions.jsonl'), queue = JSON.parse(readFileSync(join(f.directory, 'review-queue.json')));
  writeFileSync(input, judgments(queue).map(r => JSON.stringify(r)).join('\n') + '\n');
  assert.equal(call('apply', f.directory, input).status, 0);
  assert.equal(call('check', f.directory).status, 0);
  writeFileSync(input, 'not-json'); assert.equal(call('apply', f.directory, input).status, 2);
});

test('paragraph approval requires explicit event-focused prose, language, title/paragraph and elapsed-time judgments', t => {
  const f = fixture(t), queue = buildReviewQueue(f.data, receipts(f)), reviews = judgments(queue);
  const paragraph = reviews.find(r => r.id === 'paragraph:p-1');
  for (const key of ['event_focused_narrative', 'natural_requested_language', 'neutral_titles_and_paragraphs', 'elapsed_time_correct']) assert.equal(paragraph.checks[key], true);
  paragraph.checks.event_focused_narrative = false;
  assert.equal(checkSemanticReview(f.data, reviews, receipts(f)).ok, false);
  delete paragraph.checks.event_focused_narrative;
  assert.match(checkSemanticReview(f.data, reviews, receipts(f)).errors.join('\n'), /required comparison checks/);
});
