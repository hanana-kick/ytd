import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { audit } from '../skills/ytd/scripts/audit.mjs';
import { checkTimeline } from '../skills/ytd/scripts/check-timeline.mjs';

function fixture() {
  const evidence = [{ schema_version: '0.3.0', id: 'frame', kind: 'video_frame', video_id: 'synthetic', artifact: 'frame.png', start_ms: 3000, end_ms: 3000 }];
  const timeline = [{ schema_version: '0.3.0', id: 'r', scope_start_ms: 0, scope_end_ms: 10000, start_ms: 3000, end_ms: 3000,
    time_precision: 'approximate', temporal_basis: 'source', type: 'visual', assertion_kind: 'static_visual', content: 'A bicycle is visible.',
    origin: 'direct', verification_status: 'verified', verification_evidence_ids: ['frame'], source_ids: ['frame'], caption_ids: [], window_ids: ['w'] }];
  return { metadata: { video_id: 'synthetic', duration_ms: 10000 }, evidence, timeline, captions: [],
    documentMap: [{ timeline_id: 'r', caption_ids: [], section_anchors: ['scene-1'], disposition: 'rendered' }],
    coverage: ['captions', 'events', 'speakers', 'actions', 'visual', 'on_screen_text', 'non_speech_audio'].map((category) => ({
      start_ms: 0, end_ms: 10000, category, status: category === 'visual' ? 'partial' : 'unavailable',
      mode: category === 'visual' ? 'sampled' : 'none', source_ids: category === 'visual' ? ['frame'] : [],
      query_status: 'not_used', notes: 'Synthetic fixture: remaining original source not observed.',
    })),
  };
}
function rejects(data, pattern) {
  const result = audit(data);
  assert.equal(result.ok, false);
  assert.equal(result.counts.eligible_for_main, null);
  assert.match(result.errors.join('\n'), pattern);
}
const interval = (id, kind, start, end) => ({ schema_version: '0.3.0', id, video_id: 'synthetic', kind, artifact: `${id}.json`, start_ms: start, end_ms: end });

test('a genuine partial run passes without declaring source completeness', () => {
  const result = audit(fixture());
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.structural_only, true);
  assert.equal(result.source_recall, 'unknown');
  assert.equal(result.counts.coverage_cells, 7);
  assert.equal(Object.hasOwn(result, 'complete'), false);
});

test('full-run audit rejects missing/wrong video IDs and out-of-video bounds', () => {
  const wrong = fixture(); wrong.evidence[0].video_id = 'another'; rejects(wrong, /video mismatch/);
  delete wrong.evidence[0].video_id;
  assert.equal(checkTimeline(wrong.timeline, wrong.evidence).ok, true);
  rejects(wrong, /missing video_id/);
  const bounds = fixture(); bounds.metadata.duration_ms = 2000; rejects(bounds, /outside video/);
});

test('document audit rejects missing mapping and unresolved or contradicted fact leakage', () => {
  const missing = fixture(); missing.documentMap = []; rejects(missing, /missing document mapping/);
  for (const status of ['unverified', 'conflict', 'contradicted']) {
    const data = fixture(); data.timeline[0].verification_status = status;
    rejects(data, /mapped as rendered/);
    data.documentMap[0].disposition = 'uncertainty';
    assert.equal(audit(data).ok, true);
  }
});

test('all disjoint coverage cells and valid states are required', () => {
  const missing = fixture(); missing.coverage.pop(); rejects(missing, /missing coverage cells/);
  const duplicate = fixture(); duplicate.coverage.push(duplicate.coverage[0]); rejects(duplicate, /duplicate coverage/);
  const badState = fixture(); badState.coverage[0].query_status = 'complete'; rejects(badState, /query_status/);
  const quota = fixture(); quota.coverage[0].query_status = 'skipped_quota'; quota.coverage[0].notes = 'Ask usage limit reached; original evidence collection continued.';
  assert.equal(audit(quota).ok, true);
  const sampled = fixture(); sampled.coverage[4].status = 'collected'; assert.equal(audit(sampled).ok, true);
});

test('continuous collected coverage requires a suitable interval union with no holes', () => {
  const data = fixture();
  data.evidence.push(interval('v1', 'video_interval', 0, 5000), interval('v2', 'video_interval', 5000, 10000));
  Object.assign(data.coverage[4], { mode: 'continuous', status: 'collected', source_ids: ['v1', 'v2'] });
  assert.equal(audit(data).ok, true);
  data.evidence[2].start_ms = 6000; rejects(data, /whole cell/);
  data.coverage[4].status = 'partial'; assert.equal(audit(data).ok, true);
  data.evidence[1].kind = data.evidence[2].kind = 'audio_interval'; rejects(data, /suitable observed intervals/);
  data.coverage[4].source_ids = ['frame']; rejects(data, /suitable observed intervals/);
});

test('captions are accounted for and cannot become verified speech or unsupported identity', () => {
  const data = fixture(), cap = interval('cap', 'caption', 1000, 1500);
  data.evidence.push(cap);
  data.captions.push({ id: 'cap', text: 'Hello.', start_ms: 1000, end_ms: 1500 });
  const r = { ...data.timeline[0], id: 'speech', type: 'dialogue', assertion_kind: 'caption_text', content: 'The caption reads “Hello”.',
    origin: 'caption', start_ms: 1000, end_ms: 1500, verification_status: 'unverified', verification_evidence_ids: [], source_ids: ['cap'], caption_ids: ['cap'] };
  data.timeline.push(r);
  data.documentMap.push({ timeline_id: 'speech', caption_ids: ['cap'], section_anchors: ['scene-1'], disposition: 'rendered' });
  assert.equal(audit(data).ok, true);
  data.documentMap[1].caption_ids = []; rejects(data, /caption mapping incomplete|missing from rendered/);
  data.documentMap[1].caption_ids = ['cap']; r.speaker = 'Alice'; rejects(data, /speaker attribution/);
  delete r.speaker; r.verification_status = 'verified'; r.verification_evidence_ids = ['cap'];
  assert.equal(audit(data).ok, true);
  r.assertion_kind = 'spoken_words'; rejects(data, /cannot verify spoken_words|source timing/);
  delete r.assertion_kind; rejects(data, /missing assertion_kind/);
});

test('speaker attribution uses an explicit independently confirmed identity claim', () => {
  const data = fixture();
  data.evidence.push(interval('audio', 'audio_interval', 0, 5000));
  const identity = { ...data.timeline[0], id: 'identity', type: 'context', assertion_kind: 'speaker_identity', speaker: 'Alice',
    start_ms: 1000, end_ms: 4000, content: 'A source cue identifies Alice as the speaker.', source_ids: ['audio'], verification_evidence_ids: ['audio'] };
  data.timeline.push(identity);
  data.timeline[0].speaker = 'Alice'; data.timeline[0].related_record_ids = ['identity'];
  data.documentMap.push({ timeline_id: 'identity', caption_ids: [], section_anchors: ['scene-1'], disposition: 'rendered' });
  assert.equal(audit(data).ok, true);
  identity.end_ms = 3000; rejects(data, /speaker attribution/); identity.end_ms = 4000;
  identity.source_ids = identity.verification_evidence_ids = ['frame']; rejects(data, /cannot verify speaker_identity|source timing/);
});

test('legacy inputs need explicit legacy tooling; superseded records need a rendered correction', () => {
  const old = fixture(); delete old.timeline[0].schema_version; rejects(old, /missing schema_version/);
  const data = fixture(); data.documentMap[0].disposition = 'superseded'; rejects(data, /linked rendered correction/);
});

test('active CLI reads v0.3 run artifacts and reports parse failures distinctly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ytd-audit-test-'));
  const script = fileURLToPath(new URL('../skills/ytd/scripts/audit.mjs', import.meta.url));
  const data = fixture();
  try {
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify(data.metadata));
    for (const [key, file] of [['timeline', 'timeline'], ['evidence', 'evidence'], ['captions', 'captions'], ['documentMap', 'document-map'], ['coverage', 'coverage']]) {
      writeFileSync(join(dir, `${file}.jsonl`), data[key].map((v) => JSON.stringify(v)).join('\n') + '\n');
    }
    const run = () => spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
    const valid = run(); assert.equal(valid.status, 0, valid.stderr); assert.equal(JSON.parse(valid.stdout).source_recall, 'unknown');
    writeFileSync(join(dir, 'coverage.jsonl'), 'broken\n');
    const malformed = run(); assert.equal(malformed.status, 2); assert.match(malformed.stderr, /coverage\.jsonl:1/);
  } finally { rmSync(dir, { recursive: true }); }
});
