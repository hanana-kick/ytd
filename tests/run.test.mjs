import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createRun, disableAsk, finishAsk, importCaptions, planCoverage, planWindows, readRun, resumeRun, startAsk, statusRun, videoId, withRunLock } from '../skills/ytd/scripts/run.mjs';
const settings = { chunk_ms: 600000, overlap_ms: 120000, coverage_cell_ms: 60000, max_extra_ask_attempts: 2 };
const input = (extra = {}) => ({ video_id: 'DEMO0000001', duration_ms: 620000, caption_track: { id: 'ja', language: 'ja', type: 'manual' }, language: 'ko', settings, ...extra });
function run(t, extra = {}) { const value = createRun(input(extra)); t.after(() => rmSync(value.run_directory, { recursive: true, force: true })); return value.run_directory; }
const finish = (id, extra = {}) => ({ attempt_id: id, submitted: true, prompt: 'Question?\n原文', reply: 'Source candidate.', session_id: 'session-1', input_verified: true, result: 'response', ...extra });
const start = (dir, extra = {}) => startAsk(dir, { window_id: 'chunk-00001', prompt: 'Question?\n原文', ...extra });
const read = (dir, name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');

test('windows clip once, never add redundant overlap tails, and coverage is disjoint', () => {
  assert.deepEqual(planWindows(600000).map(w => [w.start_ms, w.end_ms]), [[0, 600000]]);
  assert.deepEqual(planWindows(600001).map(w => [w.start_ms, w.end_ms]), [[0, 600000], [480000, 600001]]);
  assert.deepEqual(planWindows(1620000).map(w => [w.start_ms, w.end_ms]), [[0, 600000], [480000, 1080000], [960000, 1560000], [1440000, 1620000]]);
  const cells = planCoverage(60001);
  assert.equal(cells.length, 14);
  assert.equal(cells[6].end_ms, 60000);
  assert.equal(cells[7].start_ms, 60000);
  assert.equal(cells.at(-1).end_ms, 60001);
  assert.deepEqual(planWindows(null), []); assert.deepEqual(planCoverage(null), []);
  for (const args of [[0], [-1], [100, 100, 100], [100, 100, -1], [Number.MAX_SAFE_INTEGER]]) assert.throws(() => planWindows(...args));
  assert.throws(() => planCoverage(Number.MAX_SAFE_INTEGER));
});

test('init uses unique OS temp directories even when callers work inside a project', t => {
  const a = run(t), b = run(t);
  assert.notEqual(a, b);
  assert.equal(a.startsWith(resolve(tmpdir()) + '/ytd-DEMO0000001-'), true);
  const state = readRun(a);
  assert.equal(state.plan.windows.length, 2);
  assert.equal(state.coverage.length, 77);
  assert.equal(state.plan.schema_version, '0.5.0');
  assert.equal(state.metadata.identity_hash, state.plan.identity_hash);
  assert.equal(existsSync(join(a, '.checkpoint-pending.json')), false);
  assert.equal(existsSync(join(a, '.run.lock')), false);
});

test('blocked unknown-duration runs have no invented windows and require a reason', t => {
  assert.throws(() => createRun(input({ duration_ms: null })), /duration_unknown_reason/);
  const dir = run(t, { duration_ms: null, duration_reason: 'Source access blocked.' });
  assert.equal(statusRun(dir).primary_chunks, 0);
  assert.deepEqual(readRun(dir).coverage, []);
  assert.equal(readRun(dir).metadata.duration_reason, 'Source access blocked.');
  assert.throws(() => start(dir), /Unknown primary/);
});

test('video identity parses supported URLs and rejects unsafe unrelated locations', () => {
  assert.equal(videoId('DEMO0000001'), 'DEMO0000001');
  for (const value of ['short', 'TOO_LONG_ID_123', 'https://youtu.be/short', 'https://www.youtube.com/watch?v=short']) assert.throws(() => videoId(value));
  for (const url of ['https://youtu.be/DEMO0000001?t=1', 'https://www.youtube.com/watch?v=DEMO0000001', 'https://m.youtube.com/shorts/DEMO0000001']) assert.equal(videoId(url), 'DEMO0000001');
  for (const url of ['../../secret', 'file:///tmp/a', 'https://evil.com/watch?v=DEMO0000001', 'https://user:pass@youtube.com/watch?v=DEMO0000001']) assert.throws(() => videoId(url));
  assert.throws(() => createRun(input({ source_url: 'https://youtu.be/DIFFERENT01' })), /mismatch/);
});

test('resume rejects source/track/settings/schema changes and metadata tampering', t => {
  const dir = run(t);
  assert.equal(resumeRun(dir, input()).primary_chunks, 2);
  for (const changed of [{ video_id: 'DIFFERENT01' }, { duration_ms: 620001 }, { caption_track: { id: 'en', language: 'en', type: 'manual' } }, { settings: { ...settings, overlap_ms: 0 } }, { schema_version: '0.4.1' }]) assert.throws(() => resumeRun(dir, input(changed)), /mismatch|Unsupported/);
  const metadata = read(dir, 'metadata.json'); metadata.duration_ms++;
  writeFileSync(join(dir, 'metadata.json'), JSON.stringify(metadata));
  assert.throws(() => readRun(dir), /identity/);
});

test('caption import preserves repeats, source text and null ends; IDs survive retries', t => {
  const dir = run(t);
  const captions = [{ start_ms: 1000, text: '  原文\r\n二行目  ', end_ms: null }, { start_ms: 599999, text: 'repeat' }, { start_ms: 600000, text: 'repeat', end_ms: 600100 }];
  const packet = { track: input().caption_track, complete: true, captions };
  const result = importCaptions(dir, packet);
  assert.deepEqual(result.ids, ['cap-00001', 'cap-00002', 'cap-00003']);
  assert.equal(importCaptions(dir, packet).imported, false);
  const state = readRun(dir);
  assert.equal(state.captions[0].text, captions[0].text);
  assert.equal(state.captions[0].end_ms, null);
  assert.equal(state.captions[2].text, 'repeat');
  assert.deepEqual(state.plan.windows[0].caption_ids, ['cap-00001', 'cap-00002']);
  assert.deepEqual(state.plan.windows[1].caption_ids, ['cap-00002', 'cap-00003']);
  assert.equal(state.coverage.find(c => c.category === 'captions' && c.start_ms === 60000).status, 'collected');
  assert.deepEqual(state.coverage.find(c => c.category === 'captions' && c.start_ms === 60000).source_ids, ['caption-track']);
  assert.equal(state.coverage.find(c => c.category === 'non_speech_audio').status, 'pending');
  assert.equal(read(dir, 'evidence/caption-track.json').complete, true);
  assert.throws(() => importCaptions(dir, { ...packet, captions: captions.slice(1) }), /changed/);
});

test('explicitly empty complete caption track is distinguished from partial track', t => {
  const dir = run(t), partial = run(t);
  importCaptions(dir, { track: input().caption_track, complete: true, captions: [] });
  assert.equal(readRun(dir).evidence[0].kind, 'caption_track');
  assert.equal(readRun(dir).coverage.filter(c => c.category === 'captions').every(c => c.status === 'collected' && c.source_ids[0] === 'caption-track'), true);
  importCaptions(partial, { track: input().caption_track, complete: false, captions: [] });
  assert.equal(readRun(partial).coverage.filter(c => c.category === 'captions').every(c => c.status === 'pending' && c.mode === 'none'), true);
});

test('caption import rejects wrong tracks, duplicate IDs and conflicting original times', t => {
  const dir = run(t), packet = { track: input().caption_track, complete: true, captions: [] };
  for (const captions of [[{ id: 'x', start_ms: 1, text: 'a' }, { id: 'x', start_ms: 2, text: 'a' }], [{ start_ms: 620000, text: 'a' }], [{ start_ms: 10, end_ms: 1, text: 'a' }], [{ start_ms: 10, text: 'a', original_text: 'b' }]]) assert.throws(() => importCaptions(dir, { ...packet, captions }));
  assert.throws(() => importCaptions(dir, { ...packet, track: { ...packet.track, id: 'other' } }), /track/);
  assert.equal(readRun(dir).captions.length, 0);
});

test('reservation is durable, not a sent request, and blocks replay across resume', t => {
  const dir = run(t), attempt = start(dir);
  assert.equal(statusRun(dir).submitted_attempts, 0);
  assert.deepEqual(resumeRun(dir, input()).reserved_attempts, [attempt.id]);
  assert.throws(() => start(dir), /Reconcile/);
  finishAsk(dir, { attempt_id: attempt.id, submitted: false, reason: 'Input could not be verified; nothing sent.' });
  assert.equal(statusRun(dir).submitted_attempts, 0);
  assert.equal(readRun(dir).evidence.length, 0);
  assert.equal(start(dir).id, 'ask-00002');
});

test('actual Ask prompt and reply are preserved; input verification normalizes line endings only', t => {
  const dir = run(t), a = start(dir), packet = finish(a.id, { prompt: 'Question?\r\n原文', reply: '  Full reply.\r\nSecond line.  ' });
  finishAsk(dir, packet);
  assert.equal(finishAsk(dir, packet).updated, false);
  assert.equal(statusRun(dir).submitted_attempts, 1);
  assert.equal(statusRun(dir).valid_responses, 1);
  const state = readRun(dir), e = state.evidence[0], raw = read(dir, e.artifact);
  assert.equal(e.prompt, packet.prompt); assert.equal(raw.reply, packet.reply);
  assert.equal(state.plan.windows[0].primary_ask_status, 'responded');
  assert.equal(state.plan.windows[0].primary_ask_attempts, 1);
  assert.throws(() => finishAsk(dir, { ...packet, reply: 'Edited.' }), /immutable/);
});

test('corrupted input can record unknown actual scope without inventing request timing', t => {
  const dir = run(t), a = start(dir);
  assert.throws(() => finishAsk(dir, finish(a.id, { prompt: 'Corrupt' })), /readback/);
  finishAsk(dir, finish(a.id, { prompt: 'Corrupt', input_verified: false, actual_scope: null }));
  const state = readRun(dir), e = state.evidence[0];
  assert.equal(e.start_ms, null); assert.equal(e.end_ms, null);
  assert.equal(e.requested_start_ms, 0); assert.equal(e.requested_end_ms, 600000);
  assert.equal(state.plan.windows[0].primary_ask_status, 'invalid_input');
  assert.equal(statusRun(dir).valid_responses, 0);
});

test('two-attempt scope cap and global follow-up cap are separate from ordinary primary calls', t => {
  const dir = run(t);
  const a = start(dir); finishAsk(dir, finish(a.id));
  assert.throws(() => start(dir), /specific unresolved/);
  const b = start(dir, { reason: 'A number remains unresolved.' }); finishAsk(dir, finish(b.id));
  assert.throws(() => start(dir, { reason: 'Still unclear.' }), /Two-attempt/);
  const c = start(dir, { kind: 'followup', category: 'visual', start_ms: 1000, end_ms: 2000, reason: 'Read a label.' }); finishAsk(dir, finish(c.id));
  assert.throws(() => start(dir, { kind: 'followup', category: 'actions', start_ms: 2000, end_ms: 3000, reason: 'Action unclear.' }), /budget/);
  const d = start(dir, { window_id: 'chunk-00002' }); finishAsk(dir, finish(d.id));
  assert.equal(statusRun(dir).submitted_attempts, 4);
  assert.equal(statusRun(dir).extra_attempts_used, 2);
});

test('quota stop persists, marks only unsent primary windows, and preserves original source work', t => {
  const dir = run(t), a = start(dir);
  finishAsk(dir, finish(a.id, { result: 'error', reply: 'Usage limit reached.', quota_limit: true, reason: 'Watch page usage limit.' }));
  const state = readRun(dir);
  assert.equal(state.plan.ask_stop.attempt_ordinal, 1);
  assert.equal(state.plan.ask_stop.evidence_id, a.id);
  assert.equal(state.plan.windows[0].primary_ask_status, 'error');
  assert.equal(state.plan.windows[1].primary_ask_status, 'skipped_quota');
  assert.equal(resumeRun(dir, input()).submitted_attempts, 1);
  assert.throws(() => start(dir, { window_id: 'chunk-00002' }), /disabled/);
  importCaptions(dir, { track: input().caption_track, complete: true, captions: [] });
  assert.equal(readRun(dir).coverage.find(c => c.category === 'captions').status, 'collected');
  assert.equal(readRun(dir).plan.ask_disabled_reason, 'Watch page usage limit.');
});

test('modality-specific refusal does not disable other primary queries, but global access does', t => {
  const dir = run(t), a = start(dir);
  finishAsk(dir, finish(a.id, { result: 'no_access', reply: 'Visual frames inaccessible.' }));
  assert.equal(readRun(dir).plan.ask_disabled_reason, null);
  const b = start(dir, { window_id: 'chunk-00002' });
  finishAsk(dir, finish(b.id));
  const other = run(t);
  disableAsk(other, { kind: 'no_access', reason: 'Ask control absent for this video.' });
  assert.equal(readRun(other).plan.windows.every(w => w.primary_ask_status === 'no_access'), true);
  assert.equal(readRun(other).evidence.length, 0);
  assert.equal(readRun(other).attempts.length, 0);
});

test('an unsubmitted quota notice never becomes a fabricated Ask evidence row', t => {
  const dir = run(t), a = start(dir);
  finishAsk(dir, { attempt_id: a.id, submitted: false, reason: 'Usage limit before send.', quota_limit: true });
  const state = readRun(dir);
  assert.equal(state.attempts[0].state, 'cancelled');
  assert.equal(state.evidence.length, 0);
  assert.equal(state.plan.windows.every(w => w.primary_ask_status === 'skipped_quota'), true);
});

test('locking prevents parallel mutation and releases on thrown operations', t => {
  const dir = run(t);
  withRunLock(dir, () => assert.throws(() => start(dir), /locked/));
  assert.throws(() => withRunLock(dir, () => { throw new Error('failure'); }), /failure/);
  assert.equal(existsSync(join(dir, '.run.lock')), false);
  assert.equal(statusRun(dir).submitted_attempts, 0);
});

test('interrupted multi-file checkpoints recover idempotently and reject conflicting files', t => {
  const dir = run(t), target = join(dir, 'unverified.md');
  const before = readFileSync(target, 'utf8'), content = 'Preserved unfinished observation.\n';
  writeFileSync(join(dir, '.checkpoint-pending.json'), JSON.stringify({ files: [{ path: 'unverified.md', before: sha(before), after: sha(content), content }] }));
  statusRun(dir);
  assert.equal(readFileSync(target, 'utf8'), content);
  assert.equal(existsSync(join(dir, '.checkpoint-pending.json')), false);
  writeFileSync(join(dir, '.checkpoint-pending.json'), JSON.stringify({ files: [{ path: 'unverified.md', before: sha('other'), after: sha('new'), content: 'new' }] }));
  assert.throws(() => statusRun(dir), /conflicts/);
  assert.equal(readFileSync(target, 'utf8'), content);
});

test('checkpoint recovery refuses outside paths and symlink escapes', t => {
  const dir = run(t), outside = mkdtempSync(join(tmpdir(), 'ytd-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  symlinkSync(outside, join(dir, 'outside'));
  for (const path of ['../secret', 'outside/secret']) {
    writeFileSync(join(dir, '.checkpoint-pending.json'), JSON.stringify({ files: [{ path, before: null, after: sha('secret'), content: 'secret' }] }));
    assert.throws(() => statusRun(dir), /Unsafe|escapes/);
  }
  assert.equal(existsSync(join(outside, 'secret')), false);
});

test('CLI init/status/resume and errors use documented JSON results', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'ytd-cli-')), script = fileURLToPath(new URL('../skills/ytd/scripts/run.mjs', import.meta.url));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const path = join(scratch, 'input.json'); writeFileSync(path, JSON.stringify(input()));
  const call = args => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: scratch });
  const created = call(['init', path]); assert.equal(created.status, 0, created.stderr);
  const dir = JSON.parse(created.stdout).run_directory;
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const resumed = call(['resume', dir, path]); assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(JSON.parse(resumed.stdout).primary_chunks, 2);
  assert.match(call(['--help']).stdout, /ask-start/);
  const invalid = call(['init']); assert.equal(invalid.status, 2); assert.equal(JSON.parse(invalid.stderr).ok, false);
  assert.equal(existsSync(join(scratch, 'ytd-output')), false);
});
