#!/usr/bin/env node
// Dependency-free checks for YTD's bundled schemas and evidence relationships.
// This implements only the schema keywords used here, not general JSON Schema.
// It does not open artifact files, inspect media, or establish semantic accuracy.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const loadSchema = (name) => JSON.parse(readFileSync(new URL(`../assets/${name}.schema.json`, import.meta.url), 'utf8'));
const timelineSchema = loadSchema('timeline');
const evidenceSchema = loadSchema('evidence');
const originalKinds = new Set(['caption', 'video_frame', 'video_interval', 'audio_interval']);
const verificationKinds = {
  dialogue: ['caption', 'audio_interval'],
  visual: ['video_frame', 'video_interval'],
  on_screen_text: ['video_frame', 'video_interval'],
  context: ['video_frame', 'video_interval'],
  action: ['video_interval'], event: ['video_interval'], audio: ['audio_interval'], gap: [],
};
const assertions = {
  caption_text: { types: ['dialogue'], kinds: ['caption'] },
  spoken_words: { types: ['dialogue'], kinds: ['audio_interval'] },
  reported_event: { types: ['dialogue'], kinds: ['caption', 'audio_interval'] },
  static_visual: { types: ['visual', 'context'], kinds: ['video_frame', 'video_interval'] },
  motion: { types: ['action', 'event'], kinds: ['video_interval'] },
  speaker_identity: { types: ['context'], kinds: ['audio_interval', 'video_interval'] },
  on_screen_text: { types: ['on_screen_text'], kinds: ['video_frame', 'video_interval'] },
  non_speech_audio: { types: ['audio'], kinds: ['audio_interval'] },
  metadata_context: { types: ['context'], kinds: [] },
  inference: { kinds: [] }, gap: { types: ['gap'], kinds: [] },
};
const kindsFor = (r) => assertions[r.assertion_kind]?.kinds ?? verificationKinds[r.type];
export const isMainEligible = (r) => r.verification_status === 'verified'
  || (r.origin === 'caption' && r.verification_status === 'unverified'
    && (r.assertion_kind === undefined || ['caption_text', 'reported_event'].includes(r.assertion_kind)));

export function parseJSONL(text, label = 'input') {
  return text.replace(/^\uFEFF/, '').split(/\r?\n/).flatMap((line, i) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; }
    catch (error) { throw new Error(`${label}:${i + 1}: invalid JSON: ${error.message}`); }
  });
}

function shape(value, schema, path, errors) {
  const fail = (message) => errors.push(`${path}: ${message}`);
  const matchesType = (type) => type === 'null' ? value === null
    : type === 'integer' ? Number.isSafeInteger(value)
    : type === 'array' ? Array.isArray(value)
    : type === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
    : typeof value === type;
  if (schema.type && ![].concat(schema.type).some(matchesType)) { fail(`expected ${[].concat(schema.type).join('|')}`); return; }
  if (Object.hasOwn(schema, 'const') && value !== schema.const) fail(`must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) fail(`must be one of ${schema.enum.join(', ')}`);
  if (typeof value === 'string' && schema.minLength !== undefined && value.length < schema.minLength) fail('must not be empty');
  if (typeof value === 'string' && schema.pattern && !new RegExp(schema.pattern).test(value)) fail(`must match ${schema.pattern}`);
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) fail(`must be >= ${schema.minimum}`);
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) fail(`requires at least ${schema.minItems} item(s)`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) fail(`allows at most ${schema.maxItems} item(s)`);
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) fail('items must be unique');
    if (schema.items) value.forEach((item, i) => shape(item, schema.items, `${path}[${i}]`, errors));
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required ?? []) if (!Object.hasOwn(value, key)) fail(`missing ${key}`);
    for (const [key, item] of Object.entries(value)) {
      if (Object.hasOwn(schema.properties ?? {}, key)) shape(item, schema.properties[key], `${path}.${key}`, errors);
      else if (schema.additionalProperties === false) fail(`unexpected field ${key}`);
    }
  }
  for (const rule of schema.allOf ?? []) shape(value, rule, path, errors);
  if (schema.if) {
    const conditionErrors = [];
    shape(value, schema.if, path, conditionErrors);
    const branch = conditionErrors.length ? schema.else : schema.then;
    if (branch) shape(value, branch, path, errors);
  }
}

function covers(evidence, record) {
  // A cue with no source end supports its wording at a point, never an interval.
  if (evidence.kind === 'caption' && record.assertion_kind === 'caption_text'
      && record.start_ms !== null && evidence.start_ms !== null
      && (record.end_ms === null || record.start_ms === record.end_ms)) {
    return evidence.end_ms === null || evidence.start_ms === evidence.end_ms
      ? record.start_ms === evidence.start_ms
      : evidence.start_ms <= record.start_ms && record.start_ms < evidence.end_ms;
  }
  if (record.start_ms === null || record.end_ms === null || evidence.start_ms === null || evidence.end_ms === null) return false;
  if (evidence.kind === 'video_frame') return record.start_ms === record.end_ms && evidence.start_ms === record.start_ms;
  return evidence.start_ms <= record.start_ms && evidence.end_ms >= record.end_ms
    && (record.start_ms !== record.end_ms || record.start_ms < evidence.end_ms || evidence.start_ms === evidence.end_ms);
}

function anchors(evidence, record) {
  if (!kindsFor(record).includes(evidence.kind) || evidence.start_ms === null || record.start_ms === null) return false;
  if (record.end_ms !== null) return covers(evidence, record);
  if (evidence.end_ms === null) return evidence.start_ms === record.start_ms;
  if (evidence.start_ms === evidence.end_ms) return evidence.start_ms === record.start_ms;
  return evidence.start_ms <= record.start_ms && record.start_ms < evidence.end_ms;
}

export function checkTimeline(timeline, evidence) {
  const errors = [];
  const fail = (id, message) => errors.push(`${id}: ${message}`);
  const validTimeline = [], validEvidence = [];
  for (const [label, entries, schema, valid] of [['timeline', timeline, timelineSchema, validTimeline], ['evidence', evidence, evidenceSchema, validEvidence]]) {
    if (!Array.isArray(entries)) { fail(label, 'expected an array of JSONL records'); continue; }
    const ids = new Set();
    entries.forEach((entry, i) => {
      const before = errors.length;
      shape(entry, schema, `${label}[${i + 1}]`, errors);
      if (errors.length !== before) return;
      if (ids.has(entry.id)) fail(label, `duplicate id ${entry.id}`);
      ids.add(entry.id);
      valid.push(entry);
    });
  }
  const byId = new Map(validEvidence.map((e) => [e.id, e]));
  const records = new Map(validTimeline.map((r) => [r.id, r]));
  for (const e of validEvidence) {
    if (e.end_ms !== null && (e.start_ms === null || e.end_ms < e.start_ms)) fail(e.id, 'invalid evidence time order');
    if (e.kind === 'video_frame' && e.start_ms !== e.end_ms) fail(e.id, 'video_frame must be a point (start_ms=end_ms)');
    if (['video_interval', 'audio_interval', 'caption_track', 'ask_response'].includes(e.kind)
      && e.start_ms !== null && e.end_ms !== null && e.end_ms <= e.start_ms) fail(e.id, 'interval/request scope must have positive duration');
    if (e.kind === 'ask_response') {
      if (e.requested_start_ms !== undefined && e.requested_end_ms <= e.requested_start_ms) fail(e.id, 'requested scope must have positive duration');
      if (e.input_verified && e.requested_start_ms !== undefined
        && (e.start_ms !== e.requested_start_ms || e.end_ms !== e.requested_end_ms)) fail(e.id, 'verified actual scope differs from requested scope');
      if (e.input_verified && e.expected_prompt !== undefined
        && e.prompt.replace(/\r\n?/g, '\n') !== e.expected_prompt.replace(/\r\n?/g, '\n')) fail(e.id, 'input_verified contradicts expected_prompt readback');
    }
  }
  for (const r of validTimeline) {
    if (r.scope_end_ms <= r.scope_start_ms) fail(r.id, 'scope must have positive duration');
    if (r.start_ms !== null && (r.start_ms < r.scope_start_ms || r.start_ms >= r.scope_end_ms)) fail(r.id, 'start_ms is outside half-open scope');
    if (r.end_ms !== null && (r.start_ms === null || r.end_ms < r.start_ms || r.end_ms > r.scope_end_ms)) fail(r.id, 'end_ms is reversed or outside scope');
    for (const id of r.source_ids) if (!byId.has(id)) fail(r.id, `unknown source_id ${id}`);
    for (const id of r.related_record_ids ?? []) if (!records.has(id)) fail(r.id, `unknown related_record_id ${id}`);
    const assertion = assertions[r.assertion_kind];
    if (assertion?.types && !assertion.types.includes(r.type)) fail(r.id, `assertion_kind ${r.assertion_kind} is incompatible with type ${r.type}`);
    if (r.assertion_kind === 'inference' && r.origin !== 'inference') fail(r.id, 'inference assertion must retain inference origin');
    if (r.assertion_kind === 'speaker_identity' && !r.speaker?.trim()) fail(r.id, 'speaker_identity requires a speaker label');
    if (r.speaker?.trim() && r.assertion_kind !== 'speaker_identity' && isMainEligible(r)) {
      const identities = (r.related_record_ids ?? []).map((id) => records.get(id));
      if (!identities.some((i) => i?.assertion_kind === 'speaker_identity' && i.verification_status === 'verified'
        && i.speaker === r.speaker && covers(i, r))) fail(r.id, 'speaker attribution requires a linked verified speaker_identity covering the claim');
    }
    const sources = r.source_ids.map((id) => byId.get(id)).filter(Boolean);
    for (const id of r.caption_ids) {
      if (!r.source_ids.includes(id) || byId.get(id)?.kind !== 'caption') fail(r.id, `caption_id ${id} must reference a caption in source_ids`);
    }
    if (r.origin === 'caption' && !sources.some((e) => e.kind === 'caption')) fail(r.id, 'caption origin requires caption evidence');
    if (r.origin === 'direct' && !sources.some((e) => (originalKinds.has(e.kind) && e.kind !== 'caption')
      || (r.assertion_kind === 'metadata_context' && e.kind === 'metadata'))) fail(r.id, 'direct origin requires original audiovisual evidence');
    if (r.origin === 'ask' && !sources.some((e) => e.kind === 'ask_response' && e.input_verified && ['response', 'truncated'].includes(e.result))) fail(r.id, 'ask origin requires usable Ask evidence');
    if (r.origin === 'inference' && !sources.some((e) => e.kind === 'inference')) fail(r.id, 'inference origin requires an inference evidence/log entry');
    if (r.type !== 'gap' && sources.some((e) => e.kind === 'ask_response' && !e.input_verified)) fail(r.id, 'invalid-input Ask response may only be retained as diagnostic/gap evidence');
    if (r.temporal_basis === 'ask_link' && !sources.some((e) => e.kind === 'ask_response')) fail(r.id, 'ask_link basis requires Ask provenance');
    if (r.temporal_basis === 'source' && r.type !== 'gap' && !sources.some((e) => anchors(e, r))) fail(r.id, 'source timing requires appropriate original evidence at the asserted time');
    for (const id of r.verification_evidence_ids) {
      const e = byId.get(id);
      if (!r.source_ids.includes(id)) fail(r.id, `verification ${id} must be in source_ids`);
      if (!e || !originalKinds.has(e.kind)) fail(r.id, `verification ${id} is not original audiovisual/caption evidence`);
      if (['verified', 'contradicted'].includes(r.verification_status) && e) {
        if (!kindsFor(r).includes(e.kind)) fail(r.id, `${e.kind} cannot verify ${r.assertion_kind ?? r.type}`);
        if (!covers(e, r)) fail(r.id, `verification ${id} does not cover the asserted time span`);
      }
    }
  }
  const count = (predicate) => validTimeline.filter(predicate).length;
  return {
    ok: errors.length === 0,
    structural_only: true,
    source_recall: 'unknown',
    note: 'No media or artifact contents inspected. Eligibility is conditional on faithful source comparison by the agent; caption-only text is not verified speech or speaker identity.',
    counts: {
      timeline: Array.isArray(timeline) ? timeline.length : 0, evidence: Array.isArray(evidence) ? evidence.length : 0,
      eligible_for_main: errors.length ? null : count(isMainEligible),
      caption_only: count((r) => r.origin === 'caption' && r.verification_status === 'unverified' && isMainEligible(r)),
      verified: count((r) => r.verification_status === 'verified'),
      unverified: count((r) => r.verification_status === 'unverified'),
      conflicts: count((r) => r.verification_status === 'conflict'),
      contradicted: count((r) => r.verification_status === 'contradicted'),
      gaps: count((r) => r.type === 'gap'),
    },
    errors,
  };
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node check-timeline.mjs TIMELINE.jsonl EVIDENCE.jsonl\nRead-only structural checks; does not verify media, document coverage or source completeness.');
    return;
  }
  try {
    if (args.length !== 2) throw new Error('Usage: node check-timeline.mjs TIMELINE.jsonl EVIDENCE.jsonl');
    const [timeline, evidence] = args.map((path) => parseJSONL(readFileSync(path, 'utf8'), path));
    const result = checkTimeline(timeline, evidence);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ ok: false, structural_only: true, source_recall: 'unknown', errors: [error.message] }, null, 2));
    process.exitCode = 2;
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
