#!/usr/bin/env node
// Optional v0.3 run-directory audit. Reads declarations, never source media.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkTimeline, isMainEligible, parseJSONL } from './check-timeline.mjs';

const categories = ['captions', 'events', 'speakers', 'actions', 'visual', 'on_screen_text', 'non_speech_audio'];
const queryStates = ['pending', 'responded', 'truncated', 'no_access', 'invalid_input', 'error', 'skipped_quota', 'not_used'];
const intervalKinds = {
  captions: [], events: ['video_interval'], speakers: ['video_interval', 'audio_interval'],
  actions: ['video_interval'], visual: ['video_interval'], on_screen_text: ['video_interval'], non_speech_audio: ['audio_interval'],
};
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const ids = (v) => Array.isArray(v) && v.every(text) && new Set(v).size === v.length;
const intersects = (e, cell) => e.start_ms !== null && (e.end_ms === null || e.end_ms === e.start_ms
  ? e.start_ms >= cell.start_ms && e.start_ms < cell.end_ms
  : e.start_ms < cell.end_ms && e.end_ms > cell.start_ms);

function coversCell(entries, cell) {
  let end = cell.start_ms;
  for (const e of [...entries].sort((a, b) => a.start_ms - b.start_ms)) {
    if (e.start_ms > end) return false;
    end = Math.max(end, e.end_ms);
    if (end >= cell.end_ms) return true;
  }
  return false;
}

export function audit(data = {}) {
  const base = checkTimeline(data.timeline, data.evidence);
  const errors = [...base.errors], fail = (message) => errors.push(message);
  const video = data.metadata?.video_id, duration = data.metadata?.duration_ms;
  const durationKnown = Number.isSafeInteger(duration) && duration > 0;
  const cellMs = data.metadata?.coverage_cell_ms ?? 60000;
  const validTime = (t) => Number.isSafeInteger(t) && t >= 0 && t < duration;
  const validScope = (start, end) => validTime(start) && Number.isSafeInteger(end) && start < end && end <= duration;
  if (!text(video)) fail('metadata.video_id is required');
  if (!durationKnown && duration !== null) fail('metadata.duration_ms must be a positive safe integer or explicit null');
  if (duration === null && !text(data.metadata.duration_reason ?? data.metadata.duration_unknown_reason ?? data.metadata.blocker)) fail('Unknown duration requires a concrete duration reason');
  if (!Number.isSafeInteger(cellMs) || cellMs <= 0) fail('metadata.coverage_cell_ms must be a positive safe integer');
  for (const name of ['captions', 'documentMap', 'coverage']) if (!Array.isArray(data[name])) fail(`${name} must be an array of JSONL records`);
  const result = (extra = {}) => ({ ...base, ok: errors.length === 0, errors,
    counts: { ...base.counts, eligible_for_main: errors.length ? null : base.counts.eligible_for_main, ...extra },
    note: 'Structural checks only: source contents, actual document wording, caption-track completeness and source recall are not established.',
  });
  if (errors.length) return result();
  if (duration === null) {
    for (const name of ['timeline', 'captions', 'coverage']) if (data[name].length) fail(`Unknown duration cannot contain timed ${name}`);
    if (data.plan?.windows?.length) fail('Unknown duration cannot contain planned windows');
    if (data.validation?.status !== undefined && data.validation.status !== 'blocked') fail('Unknown duration must remain blocked');
  }
  const evidence = new Map(data.evidence.map((e) => [e.id, e]));
  const records = new Map(data.timeline.map((r) => [r.id, r]));
  const captions = new Map(), mappings = new Map(), cells = new Set();
  for (const e of data.evidence) {
    if (e.video_id !== video) fail(`${e.id}: source video mismatch or missing video_id`);
    if (e.start_ms !== null && !validTime(e.start_ms)) fail(`${e.id}: evidence start outside video`);
    if (e.end_ms !== null && e.end_ms > duration) fail(`${e.id}: evidence end outside video`);
    if (e.requested_start_ms !== undefined && !validScope(e.requested_start_ms, e.requested_end_ms)) fail(`${e.id}: requested Ask scope outside video`);
  }
  for (const r of data.timeline) if (!validScope(r.scope_start_ms, r.scope_end_ms)) fail(`${r.id}: scope outside video`);
  for (const c of data.captions) {
    if (!object(c) || !text(c.id)) { fail('caption requires an id'); continue; }
    if (captions.has(c.id)) fail(`duplicate caption id ${c.id}`);
    captions.set(c.id, c);
    if (typeof (c.text ?? c.original_text) !== 'string') fail(`${c.id}: original caption text required`);
    if (c.video_id !== undefined && c.video_id !== video) fail(`${c.id}: caption video mismatch`);
    const e = evidence.get(c.id);
    if (!e || e.kind !== 'caption') fail(`${c.id}: caption missing from evidence.jsonl`);
    else if (c.start_ms !== e.start_ms || c.end_ms !== e.end_ms) fail(`${c.id}: caption times differ from original evidence`);
  }
  for (const e of data.evidence) if (e.kind === 'caption' && !captions.has(e.id)) fail(`${e.id}: original caption missing from captions.jsonl`);
  for (const m of data.documentMap) {
    if (!object(m) || !text(m.timeline_id)) { fail('document mapping requires timeline_id'); continue; }
    if (mappings.has(m.timeline_id)) fail(`duplicate mapping ${m.timeline_id}`);
    mappings.set(m.timeline_id, m);
    const r = records.get(m.timeline_id);
    if (!r) { fail(`mapping unknown record ${m.timeline_id}`); continue; }
    if (!['rendered', 'uncertainty', 'gap', 'superseded'].includes(m.disposition)) fail(`${r.id}: invalid mapping disposition`);
    if (!ids(m.caption_ids) || !ids(m.section_anchors)) { fail(`${r.id}: mapping IDs/anchors must be unique string arrays`); continue; }
    if (m.disposition !== 'superseded' && !m.section_anchors.length) fail(`${r.id}: mapping requires a document/ledger section anchor`);
    for (const id of m.caption_ids) if (!captions.has(id) || !r.caption_ids.includes(id)) fail(`${r.id}: mapping caption ${id} is not linked to this record`);
    if (m.disposition === 'rendered') {
      if (!isMainEligible(r)) fail(`${r.id}: unverified or rejected claim mapped as rendered`);
      if (!r.caption_ids.every((id) => m.caption_ids.includes(id))) fail(`${r.id}: caption mapping incomplete`);
    }
    if (isMainEligible(r) && !['rendered', 'superseded'].includes(m.disposition)) fail(`${r.id}: supported record not rendered`);
    if ((m.disposition === 'gap') !== (r.type === 'gap')) fail(`${r.id}: gap disposition must match a gap record`);
  }
  for (const r of data.timeline) {
    const m = mappings.get(r.id);
    if (!m) fail(`${r.id}: missing document mapping`);
    if (m?.disposition === 'superseded' && !(r.related_record_ids ?? []).some((id) =>
      isMainEligible(records.get(id)) && mappings.get(id)?.disposition === 'rendered')) fail(`${r.id}: superseded record needs a linked rendered correction`);
  }
  const renderedCaptions = new Set(data.documentMap.filter((m) => object(m) && m.disposition === 'rendered')
    .flatMap((m) => Array.isArray(m.caption_ids) ? m.caption_ids : []));
  for (const id of captions.keys()) if (!renderedCaptions.has(id)) fail(`${id}: caption missing from rendered mapping`);
  for (const c of data.coverage) {
    if (!object(c)) { fail('coverage cell must be an object'); continue; }
    const key = `${c.start_ms}|${c.category}`;
    const valid = validScope(c.start_ms, c.end_ms) && c.start_ms % cellMs === 0
      && c.end_ms === Math.min(c.start_ms + cellMs, duration) && categories.includes(c.category);
    if (!valid) fail(`invalid coverage cell ${key}`);
    else { if (cells.has(key)) fail(`duplicate coverage cell ${key}`); cells.add(key); }
    if (!['pending', 'collected', 'partial', 'unavailable', 'failed'].includes(c.status)
      || !['none', 'ask_only', 'caption_track', 'sampled', 'continuous'].includes(c.mode)) fail(`invalid coverage state ${key}`);
    if (c.query_status !== undefined && !queryStates.includes(c.query_status)) fail(`invalid query_status ${key}`);
    if (!text(c.notes) || !ids(c.source_ids)) { fail(`missing coverage notes/source_ids ${key}`); continue; }
    for (const id of c.source_ids) if (!evidence.has(id)) fail(`unknown coverage evidence ${id}`);
    const sources = c.source_ids.map((id) => evidence.get(id)).filter(Boolean);
    if (c.status === 'collected' && (c.mode === 'none' || !sources.length)) fail(`collected cell has no observation evidence ${key}`);
    if (c.mode === 'sampled' && !sources.some((e) => e.kind === 'video_frame' && intersects(e, c))) fail(`sampled cell lacks an in-cell frame ${key}`);
    if (c.mode === 'caption_track') {
      const cues = sources.some(e => e.kind === 'caption' && intersects(e, c));
      const completeTrack = sources.some(e => e.kind === 'caption_track' && e.complete === true
        && e.start_ms <= c.start_ms && e.end_ms >= c.end_ms);
      if (c.category !== 'captions') fail(`caption track cannot establish audiovisual coverage ${key}`);
      if (!cues && !completeTrack) fail(`caption cell lacks caption evidence or a complete selected track ${key}`);
      if (sources.some(e => e.kind === 'caption_track') && c.status === 'collected' && !completeTrack) fail(`collected caption cell lacks complete track inspection ${key}`);
    }
    if (c.mode === 'ask_only' && !sources.some((e) => e.kind === 'ask_response' && intersects(e, c)
      && (['failed', 'unavailable'].includes(c.status) || (e.input_verified && ['response', 'truncated'].includes(e.result))))) fail(`Ask cell lacks applicable Ask evidence ${key}`);
    if (c.mode === 'continuous') {
      const intervals = sources.filter((e) => (intervalKinds[c.category] ?? []).includes(e.kind) && intersects(e, c));
      if (!intervals.length) fail(`continuous cell lacks suitable observed intervals ${key}`);
      if (c.status === 'collected' && !coversCell(intervals, c)) fail(`continuous intervals do not cover the whole cell ${key}`);
    }
  }
  const expected = durationKnown ? Math.ceil(duration / cellMs) * categories.length : 0;
  if (cells.size !== expected) fail(`missing coverage cells: expected ${expected}, found ${cells.size}`);
  return result({ coverage_cells: cells.size, rendered: [...mappings.values()].filter((m) => m.disposition === 'rendered').length });
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node audit.mjs OUTPUT_DIRECTORY\nAudits v0.3 evidence.jsonl, timeline.jsonl, captions.jsonl, document-map.jsonl, coverage.jsonl and metadata.json. For v0.2 use audit-v0.2.mjs.'); return;
  }
  try {
    if (args.length !== 1) throw new Error('Usage: node audit.mjs OUTPUT_DIRECTORY');
    const read = (name) => readFileSync(join(args[0], name), 'utf8');
    const readLines = (name) => parseJSONL(read(name), name);
    const data = { metadata: JSON.parse(read('metadata.json')), timeline: readLines('timeline.jsonl'), evidence: readLines('evidence.jsonl'),
      captions: readLines('captions.jsonl'), documentMap: readLines('document-map.jsonl'), coverage: readLines('coverage.jsonl') };
    const result = audit(data);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ ok: false, structural_only: true, source_recall: 'unknown', errors: [error.message] }, null, 2));
    process.exitCode = 2;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
