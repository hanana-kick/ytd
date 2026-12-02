import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { checkTimeline, parseJSONL } from '../skills/ytd/scripts/check-timeline.mjs';

const frame = (changes = {}) => ({ schema_version: '0.3.0', id: 'frame-04', kind: 'video_frame', artifact: 'evidence/frame-04.png', start_ms: 4000, end_ms: 4000, ...changes });
const ask = (changes = {}) => ({ schema_version: '0.3.0', id: 'ask-1', kind: 'ask_response', artifact: 'evidence/ask-1.json', start_ms: 0, end_ms: 30000, session_id: 'session-1', prompt: 'Describe the visible objects between 00:00 and 00:30.', input_verified: true, result: 'response', ...changes });
const record = (changes = {}) => ({
  schema_version: '0.3.0', id: 'r1', scope_start_ms: 0, scope_end_ms: 30000,
  start_ms: 4000, end_ms: 4000, time_precision: 'exact', temporal_basis: 'source',
  type: 'visual', content: 'A motorcycle is visible.', origin: 'direct',
  verification_status: 'verified', verification_evidence_ids: ['frame-04'],
  source_ids: ['frame-04'], caption_ids: [], window_ids: ['c0001'], ...changes,
});
const candidate = (changes = {}) => record({ origin: 'ask', time_precision: 'approximate', temporal_basis: 'ask_link', verification_status: 'unverified', verification_evidence_ids: [], source_ids: ['ask-1'], ...changes });
const rejects = (timeline, evidence, pattern) => {
  const result = checkTimeline(timeline, evidence);
  assert.equal(result.ok, false);
  assert.equal(result.counts.eligible_for_main, null);
  assert.match(result.errors.join('\n'), pattern);
};

test('original point evidence permits a static observation without claiming source recall', () => {
  const result = checkTimeline([record()], [frame()]);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.counts.eligible_for_main, 1);
  assert.equal(result.structural_only, true);
  assert.equal(result.source_recall, 'unknown');
  assert.equal(Object.hasOwn(result, 'complete'), false);
});

test('Ask candidates remain unverified and ineligible even with repeated Ask responses', () => {
  const result = checkTimeline([candidate({ source_ids: ['ask-1', 'ask-2'] })], [ask(), ask({ id: 'ask-2', session_id: 'session-2' })]);
  assert.equal(result.ok, true);
  assert.equal(result.counts.eligible_for_main, 0);
  rejects([candidate({ verification_status: 'verified', verification_evidence_ids: ['ask-1'] })], [ask()], /temporal_basis|verification/);
});

test('independent source confirmation retains Ask origin and confirms only supported point', () => {
  const confirmed = record({ origin: 'ask', source_ids: ['ask-1', 'frame-04'] });
  assert.equal(checkTimeline([confirmed], [ask(), frame()]).ok, true);
  rejects([record({ ...confirmed, verification_evidence_ids: ['frame-04', 'ask-1'] })], [ask(), frame()], /not original/);
});

test('contradicted candidates need appropriate original refutation evidence at the asserted time', () => {
  rejects([candidate({ verification_status: 'contradicted' })], [ask()], /verification_evidence_ids|temporal_basis/);
  rejects([record({ verification_status: 'contradicted', origin: 'ask', source_ids: ['ask-1'], verification_evidence_ids: ['ask-1'] })], [ask()], /not original/);
  const refuted = record({ verification_status: 'contradicted', origin: 'ask', source_ids: ['ask-1', 'frame-04'] });
  const result = checkTimeline([refuted], [ask(), frame()]);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.counts.eligible_for_main, 0);
  rejects([{ ...refuted, type: 'action' }], [ask(), frame()], /cannot verify|source timing/);
  rejects([refuted], [ask(), frame({ start_ms: 6000, end_ms: 6000 })], /does not cover|source timing/);
});

test('Ask timestamp links cannot be promoted to exact source timing alone', () => {
  rejects([candidate({ time_precision: 'exact' })], [ask()], /temporal_basis/);
  rejects([candidate({ time_precision: 'exact', temporal_basis: 'source' })], [ask()], /source timing/);
  rejects([candidate({ time_precision: 'exact', temporal_basis: 'source', source_ids: ['ask-1', 'frame-04'] })], [ask(), frame({ start_ms: 6000, end_ms: 6000 })], /source timing/);
});

test('a frame cannot establish movement, sound or duration', () => {
  for (const type of ['action', 'event', 'audio']) rejects([record({ type })], [frame()], /cannot verify|source timing/);
  rejects([record({ end_ms: 5000 })], [frame()], /does not cover|source timing/);
  rejects([record({ start_ms: 5000, end_ms: null, verification_status: 'unverified', verification_evidence_ids: [] })], [frame()], /source timing/);
});

test('interval evidence verifies a matching motion span but not adjacent or clipped spans', () => {
  const interval = frame({ kind: 'video_interval', start_ms: 3000, end_ms: 6000, artifact: 'evidence/video-review.json' });
  assert.equal(checkTimeline([record({ type: 'action', end_ms: 5000 })], [interval]).ok, true);
  rejects([record({ type: 'action', end_ms: 7000 })], [interval], /does not cover|source timing/);
  rejects([record({ start_ms: 6000, end_ms: 6000 })], [interval], /does not cover|source timing/);
});

test('audio must be supported by original audio intervals, not video or caption timing', () => {
  const audio = frame({ id: 'audio-1', kind: 'audio_interval', start_ms: 3000, end_ms: 5000 });
  const sound = record({ type: 'audio', end_ms: 4500, source_ids: ['audio-1'], verification_evidence_ids: ['audio-1'] });
  assert.equal(checkTimeline([sound], [audio]).ok, true);
  rejects([sound], [{ ...audio, kind: 'video_interval' }], /cannot verify|source timing/);
});

test('unknown-end captions are available as caption text, with no verified interval claim', () => {
  const cap = frame({ id: 'cap-1', kind: 'caption', end_ms: null, artifact: 'captions.jsonl#cap-1' });
  const speech = record({ type: 'dialogue', origin: 'caption', end_ms: null, verification_status: 'unverified', verification_evidence_ids: [], source_ids: ['cap-1'], caption_ids: ['cap-1'], content: 'Caption track reads: hello.' });
  const result = checkTimeline([speech], [cap]);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.counts.caption_only, 1);
  assert.equal(result.counts.eligible_for_main, 1);
  rejects([{ ...speech, verification_status: 'verified', verification_evidence_ids: ['cap-1'] }], [cap], /end_ms/);
  rejects([{ ...speech, type: 'action' }], [cap], /type/);
});

test('unknown times and known gaps remain explicit without being marked complete', () => {
  const gap = record({ type: 'gap', origin: 'gap', verification_status: 'unavailable', source_ids: [], verification_evidence_ids: [], start_ms: null, end_ms: null, time_precision: 'unknown', temporal_basis: 'scope_only', content: 'Visual access unavailable in this scope.' });
  const result = checkTimeline([gap], []);
  assert.equal(result.ok, true);
  assert.equal(result.counts.gaps, 1);
  assert.equal(result.counts.eligible_for_main, 0);
  rejects([{ ...gap, start_ms: 0 }], [], /start_ms/);
  rejects([{ ...gap, verification_status: 'verified' }], [], /verification_status/);
});

test('invalid input cannot supply facts; raw invalid evidence can remain in the registry', () => {
  const invalid = ask({ input_verified: false, prompt: 'Corrupted prompt', expected_prompt: 'Intended prompt' });
  assert.equal(checkTimeline([], [invalid]).ok, true);
  rejects([candidate()], [invalid], /usable Ask|invalid-input/);
  rejects([record({ source_ids: ['ask-1', 'frame-04'] })], [invalid, frame()], /invalid-input/);
  rejects([], [{ ...invalid, input_verified: true }], /readback/);
});

test('no-access responses are diagnostic; truncated candidates need original confirmation', () => {
  rejects([candidate()], [ask({ result: 'no_access' })], /usable Ask/);
  const truncated = checkTimeline([candidate()], [ask({ result: 'truncated' })]);
  assert.equal(truncated.ok, true);
  assert.equal(truncated.counts.eligible_for_main, 0);
  assert.equal(checkTimeline([record({ origin: 'ask', source_ids: ['ask-1', 'frame-04'] })], [ask({ result: 'truncated' }), frame()]).ok, true);
});

test('duplicate IDs and dangling source, caption, related and verification references fail', () => {
  rejects([record(), record()], [frame()], /duplicate id/);
  rejects([record()], [frame(), frame()], /duplicate id/);
  rejects([record({ source_ids: ['missing'] })], [frame()], /unknown source_id/);
  rejects([record({ caption_ids: ['frame-04'] })], [frame()], /caption_id/);
  rejects([record({ related_record_ids: ['missing'] })], [frame()], /related_record_id/);
  rejects([record({ verification_evidence_ids: ['missing'] })], [frame()], /must be in source_ids|not original/);
});

test('invalid timing, unsupported fields and unsafe numeric precision fail', () => {
  rejects([record({ scope_end_ms: 0 })], [frame()], /scope_end_ms/);
  rejects([record({ start_ms: 30000, end_ms: 30000 })], [frame()], /outside half-open scope/);
  rejects([record({ end_ms: 3999 })], [frame()], /reversed/);
  rejects([record({ status: 'directly_verified' })], [frame()], /unexpected field status/);
  rejects([{ ...record(), ...JSON.parse('{"__proto__":{}}') }], [frame()], /unexpected field __proto__/);
  rejects([record({ start_ms: 2 ** 53 })], [frame()], /expected integer/);
  rejects([], [frame({ end_ms: 4500 })], /must be a point/);
});

test('conflicts and inference are preserved but cannot become main-body facts', () => {
  const conflict = record({ verification_status: 'conflict' });
  const reasoning = frame({ id: 'reason-1', kind: 'inference' });
  const inferred = record({ id: 'r2', origin: 'inference', verification_status: 'unverified', temporal_basis: 'estimated', time_precision: 'approximate', verification_evidence_ids: [], source_ids: ['reason-1'] });
  const result = checkTimeline([conflict, inferred], [frame(), reasoning]);
  assert.equal(result.ok, true);
  assert.equal(result.counts.eligible_for_main, 0);
  assert.equal(result.counts.conflicts, 1);
  rejects([{ ...inferred, verification_status: 'verified' }], [reasoning], /verification_status/);
});

test('JSONL parser accepts BOM/CRLF and reports actual malformed line', () => {
  assert.deepEqual(parseJSONL('\uFEFF{"id":1}\r\n\r\n{"id":2}\r\n'), [{ id: 1 }, { id: 2 }]);
  assert.throws(() => parseJSONL('{}\n\nnot JSON', 'evidence.jsonl'), /evidence\.jsonl:3/);
  rejects([null], [], /expected object/);
});

test('CLI distinguishes valid partial records, structural errors and unreadable input', () => {
  const directory = mkdtempSync(join(tmpdir(), 'ytd-evidence-test-'));
  const script = fileURLToPath(new URL('../skills/ytd/scripts/check-timeline.mjs', import.meta.url));
  const t = join(directory, 'timeline.jsonl'), e = join(directory, 'evidence.jsonl');
  const run = () => spawnSync(process.execPath, [script, t, e], { encoding: 'utf8' });
  try {
    writeFileSync(t, JSON.stringify(candidate()) + '\n'); writeFileSync(e, JSON.stringify(ask()) + '\n');
    const partial = run();
    assert.equal(partial.status, 0, partial.stderr);
    assert.equal(JSON.parse(partial.stdout).counts.eligible_for_main, 0);
    writeFileSync(t, JSON.stringify(record()) + '\n');
    assert.equal(run().status, 1);
    writeFileSync(e, 'broken JSON\n');
    const malformed = run();
    assert.equal(malformed.status, 2);
    assert.match(malformed.stderr, /evidence\.jsonl:1/);
  } finally { rmSync(directory, { recursive: true }); }
});

test('unknown actual Ask scope retains requested bounds and cannot be promoted to verified input', () => {
  const unknown = ask({ start_ms: null, end_ms: null, requested_start_ms: 0, requested_end_ms: 30000, input_verified: false });
  assert.equal(checkTimeline([], [unknown]).ok, true);
  rejects([], [{ ...unknown, input_verified: true }], /start_ms|end_ms|input_verified/);
  rejects([], [{ ...unknown, requested_end_ms: 0 }], /requested_end_ms|positive duration/);
  rejects([], [{ ...unknown, start_ms: 0 }], /end_ms/);
  const missing = { ...unknown }; delete missing.requested_start_ms;
  rejects([], [missing], /requested_start_ms/);
  rejects([], [ask({ requested_start_ms: 1, requested_end_ms: 30000 })], /actual scope differs/);
});

test('prompt readback normalizes only EOL and evidence supports explicit artifact contracts', () => {
  assert.equal(checkTimeline([], [ask({ prompt: 'A\r\nB\rC', expected_prompt: 'A\nB\nC', reply_artifact: 'reply.txt', window_id: 'w' })]).ok, true);
  rejects([], [ask({ prompt: 'A  B', expected_prompt: 'A B' })], /readback/);
  assert.equal(checkTimeline([], [frame({ media_artifact: 'video.mp4', sha256: 'a'.repeat(64) })]).ok, true);
  rejects([], [frame({ sha256: 'not-a-digest' })], /must match/);
  rejects([], [frame({ reply_artifact: 'reply.txt' })], /kind/);
});

test('a known caption start with unknown end verifies wording at that point only', () => {
  const cap = frame({ id: 'cap', kind: 'caption', end_ms: null });
  const wording = record({ type: 'dialogue', assertion_kind: 'caption_text', origin: 'caption', end_ms: null,
    source_ids: ['cap'], verification_evidence_ids: ['cap'], caption_ids: ['cap'] });
  assert.equal(checkTimeline([wording], [cap]).ok, true);
  assert.equal(checkTimeline([{ ...wording, end_ms: 4000 }], [cap]).ok, true);
  rejects([{ ...wording, end_ms: 5000 }], [cap], /cover|source timing/);
  rejects([{ ...wording, assertion_kind: 'spoken_words' }], [cap], /end_ms|cannot verify|source timing/);
  rejects([{ ...wording, start_ms: 5000 }], [cap], /cover|source timing/);
});
