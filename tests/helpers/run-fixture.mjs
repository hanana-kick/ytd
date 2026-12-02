// Synthetic unit fixture, never a real-video benchmark or proof of source recall.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runIdentity, identityHash, settingsHash } from '../../skills/ytd/scripts/run.mjs';
import { prepareReview, applyReviews } from '../../skills/ytd/scripts/review.mjs';
import { readFileSync } from 'node:fs';

// These decisions exercise the synthetic unit fixture only. Production review
// requires an independent reviewer to compare the actual claims and sources.
export function reviewSyntheticFixture(directory) {
  const queue = JSON.parse(readFileSync(prepareReview(directory).path));
  return applyReviews(directory, queue.tasks.map(task => ({ schema_version: '0.5.0', id: task.id, fingerprint: task.fingerprint,
    verdict: 'pass', reviewer: { id: 'synthetic-test-reviewer', kind: 'ai_agent', independent_of_writer: true },
    checks: Object.fromEntries(task.required_checks.map(key => [key, true])),
    reason: 'Synthetic fixture comparison; no claim of actual original-media review.' })));
}
export function runFixture({ reviewed = true } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'ytd-full-gate-test-'));
  const video = 'DEMO0000001', settings = { chunk_ms: 600000, overlap_ms: 120000, coverage_cell_ms: 60000, max_extra_ask_attempts: 2 };
  const metadata = { schema_version: '0.5.0', run_id: 'test-run', video_id: video, duration_ms: 10000, coverage_cell_ms: 60000,
    title: 'Synthetic fixture', channel: 'Test', upload_date: '20260101', source_url: `https://www.youtube.com/watch?v=${video}`,
    description: '', caption_track: { id: null, language: null, type: null }, language: 'ko', settings };
  const plan = { schema_version: '0.5.0', run_id: metadata.run_id, settings,
    windows: [{ id: 'w-1', start_ms: 0, end_ms: 10000, primary_ask_status: 'no_access', primary_ask_attempts: 0,
      primary_ask_evidence_ids: [], caption_ids: [], reason: 'Synthetic fixture has no browser session.' }],
    ask_disabled_reason: 'Synthetic fixture has no browser session.',
    ask_stop: { kind: 'no_access', reason: 'Synthetic fixture has no browser session.', attempt_ordinal: 0 },
  };
  plan.identity = runIdentity(metadata);
  plan.identity_hash = metadata.identity_hash = identityHash(plan.identity);
  plan.settings_hash = metadata.settings_hash = settingsHash(settings);
  const evidence = [{ schema_version: '0.3.0', id: 'frame-1', kind: 'video_frame', video_id: video,
    artifact: 'evidence/frame.txt', start_ms: 3000, end_ms: 3000 }];
  const record = { schema_version: '0.3.0', id: 'r-1', scope_start_ms: 0, scope_end_ms: 10000, start_ms: 3000, end_ms: 3000,
    time_precision: 'approximate', temporal_basis: 'source', type: 'visual', assertion_kind: 'static_visual', content: '자전거가 보인다.',
    origin: 'direct', verification_status: 'verified', verification_evidence_ids: ['frame-1'], source_ids: ['frame-1'], caption_ids: [], window_ids: ['w-1'] };
  const coverage = ['captions', 'events', 'speakers', 'actions', 'visual', 'on_screen_text', 'non_speech_audio'].map(category => ({
    start_ms: 0, end_ms: 10000, category, status: category === 'visual' ? 'partial' : 'unavailable',
    mode: category === 'visual' ? 'sampled' : 'none', source_ids: category === 'visual' ? ['frame-1'] : [],
    query_status: 'no_access', notes: 'Synthetic fixture. No actual media observed.',
  }));
  const data = { metadata, plan, evidence, timeline: [record], coverage, captions: [], attempts: [], documentMap: [],
    mergeMap: [{ input_record_id: 'input-1', canonical_ids: ['r-1'], disposition: 'retained', reason: 'Keep the only synthetic input.' }],
    inputRecords: [{ ...structuredClone(record), id: 'input-1' }],
    narrative: { schema_version: '0.5.0', scenes: [{ id: 'scene-1', title: '자전거가 보이는 장면',
      paragraphs: [{ id: 'p-1', text: '자전거가 보인다.', timeline_ids: ['r-1'] }] }] },
  };
  mkdirSync(join(directory, 'evidence')); mkdirSync(join(directory, 'chunks'));
  writeFileSync(join(directory, 'evidence/frame.txt'), 'Synthetic fixture observation: a bicycle is visible.\n');
  writeFileSync(join(directory, 'evidence/ask-access-blocker.json'), JSON.stringify({ kind: 'no_access', submitted: false,
    reason: 'Synthetic fixture has no browser session.' }));
  const save = () => {
    for (const name of ['metadata', 'plan', 'narrative']) writeFileSync(join(directory, name + '.json'), JSON.stringify(data[name], null, 2) + '\n');
    for (const [name, key] of [['evidence', 'evidence'], ['timeline', 'timeline'], ['coverage', 'coverage'], ['captions', 'captions'],
      ['ask-attempts', 'attempts'], ['merge-map', 'mergeMap'], ['document-map', 'documentMap'], ['chunks/w-1', 'inputRecords']]) {
      writeFileSync(join(directory, name + '.jsonl'), data[key].map(r => JSON.stringify(r)).join('\n') + (data[key].length ? '\n' : ''));
    }
  };
  save(); if (reviewed) reviewSyntheticFixture(directory);
  return { directory, data, save };
}
