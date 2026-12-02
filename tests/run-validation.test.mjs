import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync, symlinkSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateRun } from '../skills/ytd/scripts/validate-run.mjs';
import { finalizeRun } from '../skills/ytd/scripts/finalize-run.mjs';
import { readArtifact } from '../skills/ytd/scripts/lib/artifacts.mjs';
import { runFixture, reviewSyntheticFixture } from './helpers/run-fixture.mjs';
import { importCaptions, readRun, runIdentity, identityHash } from '../skills/ytd/scripts/run.mjs';

function use(t) { const fixture = runFixture(); t.after(() => rmSync(fixture.directory, { recursive: true, force: true })); return fixture; }
test('full finalizer validates the exact deliverable and honestly returns partial', t => {
  const { directory } = use(t), result = finalizeRun(directory);
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.status, 'partial'); assert.equal(result.source_recall, 'unknown');
  assert.equal(validateRun(directory).ok, true);
  const first = readFileSync(join(directory, 'document.md'), 'utf8');
  assert.equal(finalizeRun(directory).ok, true);
  assert.equal(readFileSync(join(directory, 'document.md'), 'utf8'), first);
});

test('full audit rejects silently skipped primary requests and changed plan coverage', t => {
  const f = use(t); f.data.plan.windows[0].primary_ask_status = 'pending'; f.save();
  let result = finalizeRun(f.directory); assert.equal(result.ok, false); assert.match(result.errors.join('\n'), /unfinished|omitted/);
  f.data.plan.windows[0].primary_ask_status = 'no_access'; f.data.plan.windows[0].end_ms = 9000; f.save();
  result = finalizeRun(f.directory); assert.match(result.errors.join('\n'), /window bounds/);
});

test('immutable identity and concrete pre-submission access blocker are verified', t => {
  const f = use(t); f.data.metadata.language = 'en'; f.save();
  assert.match(finalizeRun(f.directory).errors.join('\n'), /identity\/settings hash/);
  f.data.metadata.language = 'ko'; f.save();
  writeFileSync(join(f.directory, 'evidence/ask-access-blocker.json'), JSON.stringify({ kind: 'quota', reason: 'Changed', submitted: false }));
  assert.match(finalizeRun(f.directory).errors.join('\n'), /observed access blocker/);
});

test('input records and all original provenance must survive merging', t => {
  const f = use(t); f.data.mergeMap = []; f.save();
  assert.match(finalizeRun(f.directory).errors.join('\n'), /disappeared|accounting/);
  f.data.mergeMap = [{ input_record_id: 'input-1', canonical_ids: ['r-1'], disposition: 'merged', reason: 'Test' }];
  f.data.inputRecords[0].source_ids.push('lost-source'); f.save();
  assert.match(finalizeRun(f.directory).errors.join('\n'), /provenance.*lost/);
});

test('actual files, actual paragraph anchors and appendix text are checked', t => {
  const f = use(t); assert.equal(finalizeRun(f.directory).ok, true);
  const document = join(f.directory, 'document.md');
  writeFileSync(document, readFileSync(document, 'utf8').replace('자전거가 보인다.', '아무 내용도 보존하지 않았다.'));
  assert.match(validateRun(f.directory).errors.join('\n'), /document.md differs/);
  assert.equal(finalizeRun(f.directory).ok, true);
  const mapping = join(f.directory, 'document-map.jsonl');
  writeFileSync(mapping, readFileSync(mapping, 'utf8').replace('paragraph:p-1', 'paragraph:nonexistent'));
  assert.match(validateRun(f.directory).errors.join('\n'), /document-map/);
  rmSync(join(f.directory, 'evidence/frame.txt'));
  assert.equal(finalizeRun(f.directory).ok, false);
});

test('source artifacts cannot escape through traversal, symlinks, or invalid fragments', t => {
  const f = use(t), outside = mkdtempSync(join(tmpdir(), 'ytd-artifact-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  writeFileSync(join(outside, 'source.json'), '[{"id":"x"}]');
  symlinkSync(join(outside, 'source.json'), join(f.directory, 'evidence/escape.json'));
  assert.throws(() => readArtifact(f.directory, 'evidence/escape.json'), /escapes|inside/);
  assert.throws(() => readArtifact(f.directory, '../outside.json'), /escapes/);
  writeFileSync(join(f.directory, 'evidence/rows.jsonl'), '{"id":"a"}\n');
  assert.throws(() => readArtifact(f.directory, 'evidence/rows.jsonl#b'), /exactly one/);
  assert.equal(readArtifact(f.directory, 'evidence/rows.jsonl#a').selected.id, 'a');
});

test('unreconciled requests and fabricated completion cannot pass finalization', t => {
  const f = use(t); f.data.attempts.push({ id: 'ask-1', window_id: 'w-1', category: 'cross_check', kind: 'primary',
    start_ms: 0, end_ms: 10000, extra: false, state: 'reserved', submitted: null }); f.save();
  assert.match(finalizeRun(f.directory).errors.join('\n'), /unreconciled/);
  f.data.attempts = []; f.save(); assert.equal(finalizeRun(f.directory).ok, true);
  const validationFile = join(f.directory, 'validation.json'), validation = JSON.parse(readFileSync(validationFile));
  Object.assign(validation, { status: 'verified-within-scope', source_review: 'complete', semantic_review: 'passed' });
  writeFileSync(validationFile, JSON.stringify(validation));
  assert.equal(validateRun(f.directory).ok, false);
});

test('read-only CLI separates malformed inputs from failed gates', t => {
  const f = use(t), script = fileURLToPath(new URL('../skills/ytd/scripts/validate-run.mjs', import.meta.url));
  assert.equal(finalizeRun(f.directory).ok, true);
  const run = () => spawnSync(process.execPath, [script, f.directory], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  writeFileSync(join(f.directory, 'merge-map.jsonl'), '{}\n'); assert.equal(run().status, 1);
  writeFileSync(join(f.directory, 'merge-map.jsonl'), '{bad}\n'); assert.equal(run().status, 2);
});

test('mandatory final gate rejects missing or stale semantic decisions and preserves prior output', t => {
  const f = use(t); assert.equal(finalizeRun(f.directory).ok, true);
  const document = readFileSync(join(f.directory, 'document.md'), 'utf8');
  rmSync(join(f.directory, 'semantic-review.jsonl'));
  let result = finalizeRun(f.directory);
  assert.equal(result.ok, false); assert.equal(result.semantic_review, 'pending');
  assert.equal(result.document_format, 'passed');
  assert.equal(readFileSync(join(f.directory, 'document.md'), 'utf8'), document);
  reviewSyntheticFixture(f.directory);
  f.data.narrative.scenes[0].paragraphs[0].text = '자전거가 보이지 않으며 자동차가 세 대 있다.'; f.save();
  result = finalizeRun(f.directory);
  assert.equal(result.semantic_review, 'failed'); assert.match(result.errors.join('\n'), /stale review/);
  assert.equal(readFileSync(join(f.directory, 'document.md'), 'utf8'), document);
});

test('verified-within-scope requires complete interval proofs and fresh semantic review together', t => {
  // All observations and review decisions here are explicitly synthetic.
  const f = use(t), track = { id: 'synthetic-empty', language: 'ko', type: 'manual' };
  f.data.metadata.caption_track = track;
  f.data.plan.identity = runIdentity(f.data.metadata);
  f.data.plan.identity_hash = f.data.metadata.identity_hash = identityHash(f.data.plan.identity); f.save();
  importCaptions(f.directory, { track, complete: true, captions: [] });
  const collected = readRun(f.directory);
  for (const key of ['metadata', 'plan', 'captions', 'evidence', 'coverage']) f.data[key] = collected[key];
  for (const [id, kind] of [['video-whole', 'video_interval'], ['audio-whole', 'audio_interval']]) {
    f.data.evidence.push({ schema_version: '0.3.0', id, kind, video_id: f.data.metadata.video_id,
      artifact: `evidence/${id}.txt`, start_ms: 0, end_ms: 10000 });
    writeFileSync(join(f.directory, 'evidence', id + '.txt'), 'Synthetic whole-interval observation log.');
  }
  f.data.coverage = f.data.coverage.map(c => c.category === 'captions' ? c : { ...c, status: 'collected', mode: 'continuous',
    source_ids: [c.category === 'non_speech_audio' ? 'audio-whole' : 'video-whole'] });
  f.save(); reviewSyntheticFixture(f.directory);
  let result = finalizeRun(f.directory);
  assert.equal(result.ok, true, result.errors.join('\n')); assert.equal(result.status, 'verified-within-scope');
  assert.equal(result.semantic_review, 'passed'); assert.equal(result.source_recall, 'unknown');
  assert.equal(validateRun(f.directory).ok, true);
  rmSync(join(f.directory, 'evidence/audio-whole.txt'));
  result = finalizeRun(f.directory); assert.equal(result.ok, false); assert.equal(result.status, 'partial');
});
