#!/usr/bin/env node
// The mandatory whole-run gate. Structural integrity is independent of source recall.
import { readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { audit } from './audit.mjs';
import { parseJSONL, isMainEligible } from './check-timeline.mjs';
import { checkDocument } from './check-document.mjs';
import { renderDocument } from './render-document.mjs';
import { runIdentity, identityHash, settingsHash, withRunLock } from './run.mjs';
import { checkSemanticReview } from './review.mjs';
import { inspectNarrative } from './writing.mjs';
import { loadArtifacts, readArtifact, normalizeEol, hashObject, sha256, stableStringify } from './lib/artifacts.mjs';

const nonempty = value => typeof value === 'string' && !!value.trim();
const unique = values => Array.isArray(values) && values.every(nonempty) && new Set(values).size === values.length;
const equal = (a, b) => stableStringify(a) === stableStringify(b);

export function loadRun(directory) {
  const text = name => readArtifact(directory, name).text;
  const json = name => JSON.parse(text(name));
  const lines = name => parseJSONL(text(name), name);
  const inputRecords = [], inputFiles = [];
  function walk(path, prefix) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const name = prefix + '/' + entry.name;
      if (entry.isDirectory()) walk(join(path, entry.name), name);
      else if (entry.name.endsWith('.jsonl')) {
        const raw = readArtifact(directory, name).text;
        const records = parseJSONL(raw, name);
        inputFiles.push({ name, sha256: sha256(raw), count: records.length });
        inputRecords.push(...records);
      } else throw new Error('Unexpected chunk entry; use JSONL source records: ' + name);
    }
  }
  walk(join(directory, 'chunks'), 'chunks');
  return {
    metadata: json('metadata.json'), plan: json('plan.json'), narrative: json('narrative.json'),
    validation: existsSync(join(directory, 'validation.json')) ? json('validation.json') : undefined,
    semanticReviews: existsSync(join(directory, 'semantic-review.jsonl')) ? lines('semantic-review.jsonl') : [],
    captions: lines('captions.jsonl'), evidence: lines('evidence.jsonl'), timeline: lines('timeline.jsonl'),
    coverage: lines('coverage.jsonl'), mergeMap: lines('merge-map.jsonl'), attempts: lines('ask-attempts.jsonl'),
    documentMap: existsSync(join(directory, 'document-map.jsonl')) ? lines('document-map.jsonl') : [],
    document: existsSync(join(directory, 'document.md')) ? text('document.md') : '',
    inputRecords, inputFiles,
  };
}

function checkPlan(data, errors) {
  const fail = message => errors.push(message), { plan, metadata, attempts, evidence } = data;
  if (plan?.schema_version !== '0.5.0' || !Array.isArray(plan.windows)) { fail('plan.json: unsupported/missing run contract or windows'); return; }
  if (metadata.schema_version !== '0.5.0') fail('metadata.json: new runs require schema_version 0.5.0');
  if (plan.run_id !== metadata.run_id || !nonempty(metadata.run_id)) fail('Plan/run identity mismatch');
  const settings = plan.settings ?? {}, { chunk_ms: C, overlap_ms: O, coverage_cell_ms: A, max_extra_ask_attempts: X } = settings;
  if (!Number.isSafeInteger(C) || C <= 0 || !Number.isSafeInteger(O) || O < 0 || O >= C
      || !Number.isSafeInteger(A) || A <= 0 || !Number.isSafeInteger(X) || X < 0) { fail('Invalid immutable plan settings'); return; }
  if (metadata.coverage_cell_ms !== A) fail('Metadata coverage cell setting differs from plan');
  try {
    const identity = runIdentity(metadata);
    if (identityHash(identity) !== metadata.identity_hash || metadata.identity_hash !== plan.identity_hash
      || identityHash(plan.identity) !== metadata.identity_hash || settingsHash(metadata.settings) !== metadata.settings_hash
      || settingsHash(settings) !== metadata.settings_hash || plan.settings_hash !== metadata.settings_hash) fail('Immutable run identity/settings hash mismatch');
  } catch (error) { fail('Invalid immutable run identity: ' + error.message); }
  const expected = [], duration = metadata.duration_ms;
  if (duration !== null && (!Number.isSafeInteger(duration) || duration <= 0)) { fail('Invalid source duration'); return; }
  if (duration !== null) for (let start = 0; start < duration; start += C - O) {
    expected.push([start, Math.min(start + C, duration)]);
    if (expected.at(-1)[1] === duration) break;
  }
  if (duration === null) {
    if (!nonempty(metadata.duration_reason ?? metadata.duration_unknown_reason ?? metadata.blocker)) fail('Unknown source duration requires its concrete blocker');
    if (data.timeline.length || data.inputRecords.length || data.captions.length || data.coverage.length || attempts.length) fail('Unknown source duration cannot retain timed records, captions, coverage or Ask attempts');
  }
  if (expected.length !== plan.windows.length) fail('Primary plan window count does not cover the source');
  const windows = new Map(), evidenceMap = new Map(evidence.map(e => [e.id, e]));
  plan.windows.forEach((w, i) => {
    if (!nonempty(w.id) || windows.has(w.id)) fail('Duplicate/invalid plan window ID');
    windows.set(w.id, w);
    if (!equal([w.start_ms, w.end_ms], expected[i])) fail(`${w.id}: window bounds differ from duration/settings`);
    if (!unique(w.primary_ask_evidence_ids)) fail(`${w.id}: invalid primary Ask evidence IDs`);
    if (!['responded', 'truncated', 'no_access', 'invalid_input', 'error', 'skipped_quota'].includes(w.primary_ask_status)) fail(`${w.id}: primary Ask pass is unfinished or silently omitted`);
    const actual = attempts.filter(a => a.window_id === w.id && a.kind === 'primary' && a.submitted === true);
    if (w.primary_ask_attempts !== actual.length) fail(`${w.id}: submitted primary Ask count differs from durable attempts`);
    const ids = actual.map(a => a.evidence_id);
    if (!equal(w.primary_ask_evidence_ids, ids)) fail(`${w.id}: primary Ask provenance differs from actual submissions`);
    if (actual.length) {
      const latest = actual.filter(a => a.input_verified && ['response', 'truncated'].includes(a.result)).at(-1) ?? actual.at(-1);
      const expectedStatus = !latest.input_verified ? 'invalid_input' : latest.result === 'response' ? 'responded' : latest.result;
      if (w.primary_ask_status !== expectedStatus) fail(`${w.id}: primary Ask status differs from captured outcomes`);
    }
    if (!actual.length && !['skipped_quota', 'no_access'].includes(w.primary_ask_status)) fail(`${w.id}: primary Ask has no submitted request or permitted blocker`);
    if (!actual.length && ['skipped_quota', 'no_access'].includes(w.primary_ask_status)
      && (!nonempty(w.reason ?? plan.ask_disabled_reason) || !plan.ask_stop)) fail(`${w.id}: skipped Ask requires a concrete reason and persisted access stop`);
    if (w.primary_ask_status === 'skipped_quota' && plan.ask_stop?.kind !== 'quota') fail(`${w.id}: quota skip lacks persisted quota stop`);
    if (!actual.length && w.primary_ask_status === 'no_access' && plan.ask_stop?.kind !== 'no_access') fail(`${w.id}: access skip lacks persisted access stop`);
    if (Array.isArray(w.caption_ids)) {
      const expectedCaptions = data.captions.filter(c => c.end_ms == null || c.end_ms === c.start_ms
        ? c.start_ms >= w.start_ms && c.start_ms < w.end_ms : c.start_ms < w.end_ms && c.end_ms > w.start_ms).map(c => c.id);
      if (!equal(w.caption_ids, expectedCaptions)) fail(`${w.id}: caption assignment differs from original cue bounds`);
    }
  });
  const seen = new Set(), budgets = new Map(); let extras = 0;
  for (const [index, attempt] of attempts.entries()) {
    if (!nonempty(attempt.id) || seen.has(attempt.id)) fail('Duplicate/invalid Ask attempt ID');
    seen.add(attempt.id);
    const w = windows.get(attempt.window_id);
    if (!w) fail(`${attempt.id}: unknown primary window`);
    if (!['primary', 'followup'].includes(attempt.kind) || !nonempty(attempt.category)) fail(`${attempt.id}: invalid attempt kind/category`);
    if (!Number.isSafeInteger(attempt.start_ms) || !Number.isSafeInteger(attempt.end_ms) || attempt.start_ms < 0
        || attempt.end_ms <= attempt.start_ms || attempt.end_ms > duration) fail(`${attempt.id}: invalid intended request scope`);
    if (w && (attempt.start_ms < w.start_ms || attempt.end_ms > w.end_ms)) fail(`${attempt.id}: intended request escapes parent`);
    if (w && attempt.kind === 'primary' && (attempt.start_ms !== w.start_ms || attempt.end_ms !== w.end_ms || attempt.category !== 'cross_check')) fail(`${attempt.id}: primary request must cover its whole parent`);
    if (attempt.state === 'reserved' || attempt.submitted === null) fail(`${attempt.id}: unreconciled Ask reservation; inspect the UI before resuming`);
    if (typeof attempt.submitted !== 'boolean') fail(`${attempt.id}: submission state must be explicitly reconciled`);
    if (attempt.submitted !== false) {
      const key = `${attempt.start_ms}|${attempt.end_ms}|${attempt.category}`;
      budgets.set(key, (budgets.get(key) ?? 0) + 1);
      if (budgets.get(key) > 2) fail(`${attempt.id}: per-scope Ask attempt ceiling exceeded`);
      const previousPrimary = attempts.slice(0, index).some(a => a.window_id === attempt.window_id && a.kind === 'primary' && a.submitted !== false);
      const extra = attempt.kind === 'followup' || previousPrimary;
      if (attempt.extra !== extra) fail(`${attempt.id}: wrong extra-request budget classification`);
      if (extra) { extras++; if (!nonempty(attempt.reason)) fail(`${attempt.id}: extra Ask request requires a concrete unresolved issue`); }
    }
    if (attempt.submitted === true) {
      if (attempt.state !== 'finished') fail(`${attempt.id}: submitted attempt is unfinished`);
      const e = evidenceMap.get(attempt.evidence_id);
      if (!e || e.kind !== 'ask_response') fail(`${attempt.id}: submitted attempt lacks its captured interaction`);
      else {
        if (e.window_id !== attempt.window_id || e.result !== attempt.result || e.input_verified !== attempt.input_verified) fail(`${attempt.id}: result differs from evidence registry`);
        if ((e.requested_start_ms ?? e.start_ms) !== attempt.start_ms || (e.requested_end_ms ?? e.end_ms) !== attempt.end_ms) fail(`${attempt.id}: intended scope differs from preserved provenance`);
        if (e.expected_prompt !== undefined && (!nonempty(attempt.intended_prompt)
          || normalizeEol(e.expected_prompt) !== normalizeEol(attempt.intended_prompt))) fail(`${attempt.id}: intended prompt differs from durable reservation`);
      }
    } else if (attempt.submitted === false && (attempt.state !== 'cancelled' || !nonempty(attempt.reason))) fail(`${attempt.id}: unsent cancellation needs a reason`);
    if (plan.ask_stop && index + 1 > plan.ask_stop.attempt_ordinal) fail(`${attempt.id}: Ask request after the persisted quota/access stop`);
  }
  if (extras > X) fail('Run-wide extra Ask request budget exceeded');
  for (const e of evidence.filter(e => e.kind === 'ask_response')) if (attempts.filter(a => a.submitted === true && a.evidence_id === e.id).length !== 1) fail(`${e.id}: Ask evidence must match exactly one actual submission`);
  if (Boolean(plan.ask_stop) !== nonempty(plan.ask_disabled_reason)) fail('Persisted Ask stop and disabled reason must agree');
  if (plan.ask_stop) {
    const stop = plan.ask_stop;
    if (!['quota', 'no_access'].includes(stop.kind) || !nonempty(stop.reason) || stop.reason !== plan.ask_disabled_reason
      || !Number.isSafeInteger(stop.attempt_ordinal) || stop.attempt_ordinal < 0 || stop.attempt_ordinal > attempts.length) fail('Invalid persisted Ask stop');
  }
  if (plan.ask_stop?.attempt_id) {
    const stopper = attempts.find(a => a.id === plan.ask_stop.attempt_id);
    const flag = plan.ask_stop.kind === 'quota' ? 'quota_limit' : 'global_no_access';
    if (!stopper || !stopper[flag] || attempts.indexOf(stopper) + 1 !== plan.ask_stop.attempt_ordinal
      || (stopper.submitted === true && stopper.evidence_id !== plan.ask_stop.evidence_id)
      || (stopper.submitted === false && (stopper.state !== 'cancelled' || !nonempty(stopper.reason) || !nonempty(stopper.blocker_artifact)))) fail('Ask stop is not backed by the captured limit/access blocker or unsent cancellation');
  }
}

function checkMerge(data, errors) {
  const inputs = new Map(), mappings = new Map(), canonical = new Map(data.timeline.map(r => [r.id, r]));
  const windowIds = new Set(data.plan.windows.map(w => w.id)), fail = m => errors.push(m);
  for (const r of data.inputRecords) {
    if (!r || !nonempty(r.id) || inputs.has(r.id)) { fail('Invalid or duplicate pre-merge input ID'); continue; }
    inputs.set(r.id, r);
  }
  for (const r of [...data.inputRecords, ...data.timeline]) if (!unique(r.window_ids) || !r.window_ids.length || r.window_ids.some(id => !windowIds.has(id))) fail(`${r.id}: record links an unknown/missing collection window`);
  for (const m of data.mergeMap) {
    if (!m || !inputs.has(m.input_record_id) || mappings.has(m.input_record_id)) { fail('Unknown/duplicate merge input mapping'); continue; }
    mappings.set(m.input_record_id, m);
    if (!['retained', 'merged', 'superseded', 'unresolved'].includes(m.disposition) || !nonempty(m.reason)) fail(`${m.input_record_id}: invalid merge disposition/reason`);
    if (!unique(m.canonical_ids) || !m.canonical_ids.length) { fail(`${m.input_record_id}: merge must retain a canonical target`); continue; }
    for (const id of m.canonical_ids) if (!canonical.has(id)) fail(`${m.input_record_id}: unknown canonical target ${id}`);
    const targets = m.canonical_ids.map(id => canonical.get(id)).filter(Boolean), input = inputs.get(m.input_record_id);
    for (const id of input.source_ids ?? []) if (!targets.some(r => r.source_ids?.includes(id))) fail(`${input.id}: source provenance ${id} was lost during merge`);
    for (const id of input.caption_ids ?? []) if (!targets.some(r => r.caption_ids?.includes(id))) fail(`${input.id}: caption ${id} was lost during merge`);
    if (m.disposition === 'superseded' && !targets.some(isMainEligible)) fail(`${input.id}: supersession needs a supported correction`);
  }
  for (const id of inputs.keys()) if (!mappings.has(id)) fail(`${id}: pre-merge input disappeared without a disposition`);
  const targets = new Set(data.mergeMap.flatMap(m => m.canonical_ids ?? []));
  for (const id of canonical.keys()) if (!targets.has(id)) fail(`${id}: canonical record has no pre-merge accounting`);
}

function checkOriginals(data, receipts, errors, directory) {
  const fail = m => errors.push(m), captions = new Map(data.captions.map(c => [c.id, c]));
  if (data.plan.caption_import) {
    const imported = data.plan.caption_import, original = readArtifact(directory, imported.artifact);
    receipts.set(imported.artifact, original);
    if (original.sha256 !== imported.artifact_sha256 || identityHash(JSON.parse(original.text)) !== imported.sha256
      || identityHash(data.captions) !== imported.captions_sha256 || imported.count !== data.captions.length) fail('Imported original caption source or normalized captions changed');
    const tracks = data.evidence.filter(e => e.kind === 'caption_track'), track = tracks[0];
    if (tracks.length !== 1) fail('Caption import requires exactly one retained track artifact');
    if (!track) fail('Caption import lacks its retained track artifact');
    else {
      const captured = JSON.parse(receipts.get(track.artifact)?.text ?? 'null');
      if (!captured || !equal(captured.captions, data.captions) || !equal(captured.track, data.metadata.caption_track)
        || captured.track_id !== data.metadata.caption_track.id || captured.complete !== imported.complete) fail('Normalized caption track differs from immutable import');
      if (track.complete !== captured?.complete || track.track_id !== captured?.track_id) fail('Declared caption track proof differs from its original artifact');
    }
  } else if (data.captions.length || data.evidence.some(e => ['caption', 'caption_track'].includes(e.kind))) fail('Caption records have no immutable import checkpoint');
  if (data.plan.ask_stop && !data.plan.ask_stop.attempt_id) {
    const reference = 'evidence/ask-access-blocker.json', original = readArtifact(directory, reference);
    receipts.set(reference, original);
    const blocker = JSON.parse(original.text);
    if (blocker.kind !== data.plan.ask_stop.kind || blocker.reason !== data.plan.ask_stop.reason || blocker.submitted !== false) fail('Persisted Ask stop differs from the observed access blocker');
  }
  for (const attempt of data.attempts.filter(a => a.submitted === false && a.blocker_artifact)) {
    const original = readArtifact(directory, attempt.blocker_artifact), blocker = JSON.parse(original.text);
    receipts.set(attempt.blocker_artifact, original);
    const kind = attempt.quota_limit ? 'quota' : attempt.global_no_access ? 'no_access' : null;
    if (!kind || blocker.attempt_id !== attempt.id || blocker.kind !== kind || blocker.reason !== attempt.reason
      || blocker.submitted !== false) fail(`${attempt.id}: unsent cancellation differs from captured blocker`);
    if (data.plan.ask_stop?.attempt_id === attempt.id && data.plan.ask_stop.reason !== blocker.reason) fail(`${attempt.id}: persisted stop differs from captured blocker`);
  }
  for (const e of data.evidence) {
    const raw = receipts.get(e.artifact);
    if (!raw) { fail(`${e.id}: raw evidence is missing`); continue; }
    if (e.kind === 'caption' && raw.selected) {
      const c = captions.get(e.id), source = raw.selected;
      if (!c || source.start_ms !== c.start_ms || source.end_ms !== c.end_ms
        || normalizeEol(source.text ?? source.original_text ?? '') !== normalizeEol(c.text ?? c.original_text ?? '')) fail(`${e.id}: original caption artifact differs from imported cue`);
    }
    if (e.kind === 'ask_response' && raw.name.endsWith('.json')) {
      let interaction; try { interaction = JSON.parse(raw.text); } catch { fail(`${e.id}: malformed Ask artifact`); continue; }
      for (const key of ['session_id', 'input_verified', 'result']) if (interaction[key] !== undefined && !equal(interaction[key], e[key])) fail(`${e.id}: captured ${key} differs from registry`);
      if (typeof interaction.prompt !== 'string') fail(`${e.id}: captured prompt is missing`);
      else if (normalizeEol(interaction.prompt) !== normalizeEol(e.prompt)) fail(`${e.id}: captured prompt differs from registry`);
      if (interaction.intended_prompt !== undefined && (typeof interaction.intended_prompt !== 'string'
        || typeof e.expected_prompt !== 'string' || normalizeEol(interaction.intended_prompt) !== normalizeEol(e.expected_prompt))) fail(`${e.id}: captured intended prompt differs from registry`);
      for (const key of ['requested_start_ms', 'requested_end_ms']) if (interaction[key] !== undefined && interaction[key] !== e[key]) fail(`${e.id}: captured requested scope differs from registry`);
      if (interaction.scope !== undefined && (!equal(interaction.scope?.start_ms ?? null, e.start_ms)
        || !equal(interaction.scope?.end_ms ?? null, e.end_ms))) fail(`${e.id}: captured actual scope differs from registry`);
      const reply = e.reply_artifact ? receipts.get(e.reply_artifact)?.text : interaction.reply;
      if (!nonempty(reply) && (!['error', 'no_access'].includes(e.result) || !nonempty(e.notes))) fail(`${e.id}: Ask has no captured reply or explicit error/no_access reason`);
    }
  }
}

export function validateData(data, { directory, compareDocument = true } = {}) {
  const errors = [];
  let raw, assembled, writing, formatOkay = false, sourceIntegrity = false;
  try {
    writing = inspectNarrative(data.timeline, data.narrative).summary;
    if (writing.pending_records > 0) errors.push(`Narrative has ${writing.pending_records} pending supported or gap records (first: ${writing.first_pending_id})`);
  } catch (error) { errors.push('Narrative progress: ' + error.message); }
  checkPlan(data, errors);
  if (Array.isArray(data.plan?.windows)) checkMerge(data, errors);
  try { raw = loadArtifacts(directory, data.evidence); checkOriginals(data, raw.receipts, errors, directory); }
  catch (error) { errors.push(error.message); }
  try {
    assembled = renderDocument({ ...data, artifacts: raw?.artifacts ?? new Map() });
    const structural = audit({ ...data, documentMap: assembled.documentMap });
    errors.push(...structural.errors);
    sourceIntegrity = structural.ok && errors.length === 0;
    const formatted = checkDocument(assembled.document, data.metadata, data.captions, data.evidence);
    errors.push(...formatted.errors);
    formatOkay = formatted.format_ok;
    if (compareDocument) {
      if (normalizeEol(data.document) !== normalizeEol(assembled.document)) {
        errors.push('document.md differs from the deterministic assembly of actual narrative and raw evidence');
        const actualFormat = checkDocument(data.document, data.metadata, data.captions, data.evidence);
        formatOkay = formatOkay && actualFormat.format_ok;
        errors.push(...actualFormat.errors.map(error => 'Delivered document: ' + error));
      }
      if (!equal(data.documentMap, assembled.documentMap)) errors.push('document-map.jsonl differs from actual narrative paragraph references');
    }
  } catch (error) { errors.push(error.message); }
  const sourceComplete = sourceIntegrity && data.metadata.duration_ms !== null && data.coverage.length > 0
    && data.coverage.every(c => c.status === 'collected' && (c.category === 'captions' ? c.mode === 'caption_track' : c.mode === 'continuous'))
    && !data.timeline.some(r => ['gap'].includes(r.type) || ['unverified', 'conflict'].includes(r.verification_status));
  const meaningful = data.timeline.some(isMainEligible) || data.captions.length > 0;
  let semantic = { status: 'failed', counts: { required: 0, passed: 0 }, errors: [] };
  try { semantic = checkSemanticReview(data, data.semanticReviews ?? [], raw?.receipts ?? new Map()); errors.push(...semantic.errors); }
  catch (error) { errors.push('Semantic comparison inputs: ' + error.message); }
  const semanticReview = semantic.status;
  if (data.validation?.status === 'verified-within-scope' && (!sourceComplete || semanticReview !== 'passed')) errors.push('Completion claim is not supported by actual source coverage and semantic review');
  const status = meaningful ? (errors.length === 0 && sourceComplete && semanticReview === 'passed' ? 'verified-within-scope' : 'partial') : 'blocked';
  return {
    schema_version: '0.5.0', ok: errors.length === 0, structural_only: true, source_recall: 'unknown',
    status, reason: status === 'verified-within-scope' ? '요청 범위의 원본 증적·기록 보존·본문 의미 검수와 통합 검증을 통과했다.'
      : meaningful ? (errors.length ? '통합 검증 또는 의미 비교에 미완료 항목이 있어 최종 전달할 수 없다.' : '수집한 기록의 보존·의미 검수는 통과했으나 원본 관찰 범위가 불완전하다.')
        : '의미 있는 원본 기록을 아직 확보하지 못했다.',
    document_format: formatOkay ? 'passed' : 'failed', source_review: sourceComplete ? 'complete' : 'partial',
    semantic_review: semanticReview, semantic_counts: semantic.counts, errors,
    counts: { primary_windows: data.plan?.windows?.length ?? 0, ask_submitted: data.attempts.filter(a => a.submitted === true).length,
      input_records: data.inputRecords.length, canonical_records: data.timeline.length, captions: data.captions.length, artifacts: raw?.receipts.size ?? 0,
      narrative_required_records: writing?.required_records ?? null, narrative_linked_records: writing?.linked_records ?? null,
      narrative_pending_records: writing?.pending_records ?? null, narrative_paragraphs: writing?.paragraphs ?? null,
      narrative_characters: writing?.narrative_characters ?? null },
    fingerprints: { metadata: hashObject(data.metadata), plan: hashObject(data.plan), timeline: hashObject(data.timeline),
      captions: hashObject(data.captions), evidence: hashObject(data.evidence), coverage: hashObject(data.coverage),
      inputs: hashObject(data.inputRecords), merge_map: hashObject(data.mergeMap),
      semantic_reviews: hashObject(data.semanticReviews ?? []),
      narrative: hashObject(data.narrative), raw: hashObject(raw ? [...raw.receipts].map(([ref, receipt]) => [ref, receipt.sha256]) : []),
      document: assembled ? sha256(assembled.document) : null },
  };
}

export const validateRun = (directory, overrides = {}) => withRunLock(directory,
  () => validateData({ ...loadRun(directory), ...overrides }, { directory }));

function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log('Usage: node validate-run.mjs RUN_DIRECTORY\nRead-only whole-run integrity gate. Use finalize-run.mjs to assemble and write validation.'); return; }
  try {
    if (args.length !== 1) throw new Error('Usage: node validate-run.mjs RUN_DIRECTORY');
    const result = validateRun(resolve(args[0]));
    console.log(JSON.stringify(result, null, 2)); if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(JSON.stringify({ ok: false, errors: [error.message] }, null, 2)); process.exitCode = 2; }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
