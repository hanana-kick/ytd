#!/usr/bin/env node
// Deterministic YTD run bookkeeping. Browser/media collection remains an agent operation.
import { closeSync, existsSync, fsyncSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const RUN_SCHEMA_VERSION = '0.5.0';
export const DEFAULT_SETTINGS = Object.freeze({ chunk_ms: 600000, overlap_ms: 120000, coverage_cell_ms: 60000, max_extra_ask_attempts: 2 });
export const CATEGORIES = Object.freeze(['captions', 'events', 'speakers', 'actions', 'visual', 'on_screen_text', 'non_speech_audio']);
const fail = (message) => { throw new Error(message); };
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = v => typeof v === 'string' && v.trim().length > 0;
const normalize = v => v.replace(/\r\n?/g, '\n');
const integer = (n, minimum = 0) => Number.isSafeInteger(n) && n >= minimum;
const now = () => new Date().toISOString();
const json = v => JSON.stringify(v, null, 2) + '\n';
const jsonl = rows => rows.map(v => JSON.stringify(v)).join('\n') + (rows.length ? '\n' : '');
const hash = value => createHash('sha256').update(value).digest('hex');
const stable = value => Array.isArray(value) ? value.map(stable) : object(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
export const identityHash = value => hash(JSON.stringify(stable(value)));
export const settingsHash = settings => identityHash(settings);
function settingsOf(input = {}) {
  if (!object(input)) fail('settings must be an object');
  if (Object.keys(input).some(k => !Object.hasOwn(DEFAULT_SETTINGS, k))) fail('Unknown run setting');
  const s = { ...DEFAULT_SETTINGS, ...input };
  if (!integer(s.chunk_ms, 1) || !integer(s.overlap_ms) || s.overlap_ms >= s.chunk_ms
    || !integer(s.coverage_cell_ms, 1) || !integer(s.max_extra_ask_attempts)) fail('Invalid run settings');
  return s;
}
function durationOf(value) {
  if (value === null || value === undefined) return null;
  if (!integer(value, 1)) fail('duration_ms must be a positive safe integer or null');
  return value;
}
export function videoId(input) {
  if (typeof input !== 'string') fail('A YouTube video URL or 11-character video ID is required');
  if (/^[A-Za-z0-9_-]{11}$/.test(input)) return input;
  let url;
  try { url = new URL(input); } catch { fail('Invalid video URL'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) fail('Invalid video URL');
  const host = url.hostname.toLowerCase();
  let id;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (/^\/(?:shorts|live|embed)\//.test(url.pathname)) id = url.pathname.split('/')[2];
  }
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) fail('Unsupported YouTube video URL or invalid 11-character video ID');
  return id;
}
function trackOf(track = {}) {
  if (!object(track)) fail('caption_track must be an object');
  return Object.fromEntries(['id', 'language', 'type'].map(k => {
    const v = track[k] ?? null;
    if (v !== null && !text(v)) fail(`caption_track.${k} must be a nonempty string or null`);
    return [k, v];
  }));
}
export function runIdentity(metadata, settings = metadata.settings) {
  return { schema_version: metadata.schema_version, video_id: metadata.video_id, duration_ms: metadata.duration_ms,
    language: metadata.language, caption_track: trackOf(metadata.caption_track), settings: settingsOf(settings) };
}
function normalizeInput(input) {
  if (!object(input)) fail('Input must be a JSON object');
  if (input.schema_version !== undefined && input.schema_version !== RUN_SCHEMA_VERSION) fail('Unsupported run schema_version');
  const id = videoId(input.video_id ?? input.source_url ?? input.url);
  const sourceInput = input.source_url ?? input.url ?? `https://www.youtube.com/watch?v=${id}`;
  if (videoId(sourceInput) !== id) fail('Source URL video ID mismatch');
  const source = sourceInput === id ? `https://www.youtube.com/watch?v=${id}` : sourceInput;
  const settings = settingsOf(input.settings);
  if (input.coverage_cell_ms !== undefined && input.coverage_cell_ms !== settings.coverage_cell_ms) fail('coverage_cell_ms must match settings');
  const metadata = { schema_version: RUN_SCHEMA_VERSION, video_id: id, source_url: source,
    canonical_url: `https://www.youtube.com/watch?v=${id}`, duration_ms: durationOf(input.duration_ms),
    title: input.title ?? null, channel: input.channel ?? null, upload_date: input.upload_date ?? null,
    description: input.description ?? null, description_status: input.description_status ?? (typeof input.description === 'string' ? (input.description ? 'collected' : 'absent') : 'unavailable'),
    language: input.language ?? 'ko', caption_track: trackOf(input.caption_track),
    coverage_cell_ms: settings.coverage_cell_ms, settings, capabilities: input.capabilities ?? {},
    duration_unknown_reason: input.duration_unknown_reason ?? input.duration_reason ?? null,
    duration_reason: input.duration_unknown_reason ?? input.duration_reason ?? null };
  if (!text(metadata.language)) fail('language is required');
  for (const key of ['title', 'channel', 'upload_date', 'description']) if (metadata[key] !== null && typeof metadata[key] !== 'string') fail(`${key} must be a string or null`);
  if (metadata.duration_ms === null && !text(metadata.duration_unknown_reason)) fail('Unknown duration requires duration_unknown_reason');
  return metadata;
}
export function planWindows(durationMs, chunkMs = DEFAULT_SETTINGS.chunk_ms, overlapMs = DEFAULT_SETTINGS.overlap_ms) {
  const duration = durationOf(durationMs);
  if (!integer(chunkMs, 1) || !integer(overlapMs) || overlapMs >= chunkMs) fail('Invalid chunk/overlap');
  if (duration === null) return [];
  const rows = [];
  if (Math.max(1, Math.ceil((duration - chunkMs) / (chunkMs - overlapMs)) + 1) > 1000000) fail('Too many planned windows');
  for (let start = 0; start < duration;) {
    const end = Math.min(start + chunkMs, duration);
    rows.push({ id: `chunk-${String(rows.length + 1).padStart(5, '0')}`, start_ms: start, end_ms: end,
      primary_ask_status: 'pending', primary_ask_attempts: 0, primary_ask_evidence_ids: [], caption_ids: [] });
    if (end === duration) break;
    start += chunkMs - overlapMs;
  }
  return rows;
}
export function planCoverage(durationMs, cellMs = DEFAULT_SETTINGS.coverage_cell_ms) {
  const duration = durationOf(durationMs);
  if (!integer(cellMs, 1)) fail('Invalid coverage cell length');
  const rows = [];
  if (duration === null) return rows;
  if (Math.ceil(duration / cellMs) * CATEGORIES.length > 1000000) fail('Too many coverage cells');
  for (let start = 0; start < duration; start += cellMs) for (const category of CATEGORIES) rows.push({
    start_ms: start, end_ms: Math.min(start + cellMs, duration), category, status: 'pending', mode: 'none',
    source_ids: [], query_status: 'pending', notes: 'Original-source collection has not been performed.' });
  return rows;
}
const inside = (root, path) => path === root || path.startsWith(root + sep);
function safeFile(root, name) {
  if (typeof name !== 'string' || !name || isAbsolute(name) || name.split(/[\\/]/).includes('..')) fail('Unsafe checkpoint path');
  const path = resolve(root, name);
  if (!inside(root, path)) fail('Checkpoint path escapes run');
  let parent = existsSync(path) ? path : dirname(path);
  while (!existsSync(parent)) parent = dirname(parent);
  if (!inside(root, realpathSync(parent))) fail('Checkpoint path escapes run through a symlink');
  return path;
}
function atomicWrite(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = path + '.tmp-' + randomUUID();
  let fd;
  try {
    fd = openSync(temp, 'wx', 0o600);
    writeFileSync(fd, content, 'utf8'); fsyncSync(fd); closeSync(fd); fd = null;
    renameSync(temp, path);
  } finally { if (fd !== null && fd !== undefined) closeSync(fd); if (existsSync(temp)) rmSync(temp); }
}
const fileHash = path => existsSync(path) ? hash(readFileSync(path)) : null;
function completeTransaction(root, pending) {
  if (!object(pending) || !Array.isArray(pending.files)) fail('Malformed pending checkpoint');
  // Validate every path and before/after hash before repairing any part of a transaction.
  const writes = pending.files.map(entry => {
    const path = safeFile(root, entry.path), current = fileHash(path);
    if (typeof entry.content !== 'string' || hash(entry.content) !== entry.after
      || (current !== entry.before && current !== entry.after)) fail(`Interrupted checkpoint conflicts with ${entry.path}`);
    return { ...entry, path };
  });
  for (const entry of writes) if (fileHash(entry.path) !== entry.after) atomicWrite(entry.path, entry.content);
  rmSync(join(root, '.checkpoint-pending.json'));
}
function recover(root) {
  const path = join(root, '.checkpoint-pending.json');
  if (existsSync(path)) completeTransaction(root, JSON.parse(readFileSync(path, 'utf8')));
}
function checkpoint(root, contents) {
  const files = Object.entries(contents).map(([path, content]) => ({ path, content, before: fileHash(safeFile(root, path)), after: hash(content) }));
  const pending = { id: randomUUID(), created_at: now(), files };
  atomicWrite(join(root, '.checkpoint-pending.json'), json(pending));
  completeTransaction(root, pending);
}
export function withRunLock(directory, operation) {
  const root = realpathSync(resolve(directory)), lock = join(root, '.run.lock');
  let fd;
  try { fd = openSync(lock, 'wx', 0o600); }
  catch (error) { if (error.code === 'EEXIST') fail('Run is locked; preserve the lock until the owning process is known to have stopped.'); throw error; }
  try {
    writeFileSync(fd, json({ pid: process.pid, created_at: now() })); fsyncSync(fd);
    recover(root);
    return operation(root);
  } finally { closeSync(fd); rmSync(lock); }
}
function readJSON(root, name) { return JSON.parse(readFileSync(safeFile(root, name), 'utf8')); }
function readLines(root, name) {
  return readFileSync(safeFile(root, name), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).flatMap((line, i) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; } catch { fail(`${name}:${i + 1}: invalid JSON`); }
  });
}
function assertIdentity(data) {
  const { metadata, plan } = data;
  if (metadata.schema_version !== RUN_SCHEMA_VERSION || plan.schema_version !== RUN_SCHEMA_VERSION) fail('Run schema mismatch');
  const actual = runIdentity(metadata);
  if (metadata.run_id !== plan.run_id || identityHash(actual) !== metadata.identity_hash || metadata.identity_hash !== plan.identity_hash
    || settingsHash(metadata.settings) !== metadata.settings_hash || settingsHash(plan.settings) !== metadata.settings_hash
    || plan.settings_hash !== metadata.settings_hash || identityHash(plan.identity) !== metadata.identity_hash) fail('Run identity/settings changed; create a new run or explicitly migrate');
  if (metadata.coverage_cell_ms !== metadata.settings.coverage_cell_ms) fail('Run coverage cell setting changed');
}
function loadRun(root) {
  const data = { root, metadata: readJSON(root, 'metadata.json'), plan: readJSON(root, 'plan.json'),
    captions: readLines(root, 'captions.jsonl'), evidence: readLines(root, 'evidence.jsonl'),
    coverage: readLines(root, 'coverage.jsonl'), attempts: readLines(root, 'ask-attempts.jsonl') };
  assertIdentity(data);
  return data;
}
export function readRun(directory) { return withRunLock(directory, root => loadRun(root)); }
export function createRun(input) {
  const metadata = normalizeInput(input), settings = metadata.settings;
  metadata.run_id = randomUUID(); metadata.created_at = now();
  const identity = runIdentity(metadata);
  metadata.identity_hash = identityHash(identity); metadata.settings_hash = settingsHash(settings);
  const root = mkdtempSync(join(tmpdir(), `ytd-${metadata.video_id}-`));
  const plan = { schema_version: RUN_SCHEMA_VERSION, run_id: metadata.run_id, identity,
    identity_hash: metadata.identity_hash, settings_hash: metadata.settings_hash, settings,
    windows: planWindows(metadata.duration_ms, settings.chunk_ms, settings.overlap_ms),
    ask_disabled_reason: null, ask_stop: null, caption_import: null, checkpoint: { updated_at: now(), operation: 'init' } };
  const files = { 'metadata.json': json(metadata), 'plan.json': json(plan),
    'coverage.jsonl': jsonl(planCoverage(metadata.duration_ms, settings.coverage_cell_ms)),
    'captions.jsonl': '', 'evidence.jsonl': '', 'ask-attempts.jsonl': '', 'timeline.jsonl': '',
    'merge-map.jsonl': '', 'document-map.jsonl': '', 'unverified.md': '', 'validation.md': '' };
  mkdirSync(join(root, 'evidence')); mkdirSync(join(root, 'chunks'));
  checkpoint(root, files);
  return { run_directory: root, run_id: metadata.run_id, primary_chunks: plan.windows.length,
    coverage_cells: Math.ceil((metadata.duration_ms ?? 0) / settings.coverage_cell_ms) * CATEGORIES.length };
}
export function resumeRun(directory, expected) {
  return withRunLock(directory, root => {
    const data = loadRun(root);
    if (!object(expected)) fail('Resume requires expected video identity, duration, selected track and settings');
    const identity = runIdentity(normalizeInput(expected));
    if (identityHash(identity) !== data.metadata.identity_hash) fail('Resume identity/settings/schema mismatch; create a new run or explicitly migrate');
    return summary(data);
  });
}
function summary(data) {
  return { run_directory: data.root, run_id: data.metadata.run_id, identity_hash: data.metadata.identity_hash,
    primary_chunks: data.plan.windows.length, caption_count: data.captions.length,
    submitted_attempts: data.attempts.filter(a => a.submitted === true).length,
    reserved_attempts: data.attempts.filter(a => a.state === 'reserved').map(a => a.id),
    valid_responses: data.evidence.filter(e => e.kind === 'ask_response' && e.input_verified && ['response', 'truncated'].includes(e.result)).length,
    extra_attempts_used: data.attempts.filter(a => a.extra && a.submitted !== false).length,
    ask_disabled_reason: data.plan.ask_disabled_reason, windows: data.plan.windows };
}
export function statusRun(directory) { return withRunLock(directory, root => summary(loadRun(root))); }
const intersects = (caption, w) => caption.start_ms < w.end_ms
  && (caption.end_ms === null || caption.end_ms === caption.start_ms ? caption.start_ms >= w.start_ms : caption.end_ms > w.start_ms);
export function importCaptions(directory, input) {
  return withRunLock(directory, root => {
    const data = loadRun(root), { metadata, plan } = data;
    if (!object(input) || !Array.isArray(input.captions) || typeof input.complete !== 'boolean') fail('Caption import requires captions array and explicit complete boolean');
    if (metadata.duration_ms === null) fail('Establish duration before importing captions; create a new run with known duration');
    const track = trackOf(input.track ?? input.caption_track);
    if (!text(track.id) || identityHash(track) !== identityHash(metadata.caption_track)) fail('Caption track does not match immutable run identity');
    const digest = identityHash(input);
    if (plan.caption_import) {
      if (plan.caption_import.sha256 !== digest) fail('Caption source changed; create a new run or explicitly migrate');
      if (fileHash(join(root, 'evidence/caption-import.json')) !== plan.caption_import.artifact_sha256
        || identityHash(data.captions) !== plan.caption_import.captions_sha256) fail('Previously imported captions changed');
      return { run_directory: root, imported: false, captions: data.captions.length, ids: data.captions.map(c => c.id) };
    }
    if (data.captions.length || data.evidence.some(e => ['caption', 'caption_track'].includes(e.kind))) fail('Existing caption data requires explicit migration');
    const ids = new Set();
    for (const c of input.captions) if (c?.id !== undefined) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(c.id) || ids.has(c.id)) fail('Invalid or duplicate caption ID');
      ids.add(c.id);
    }
    let next = 1;
    const captions = input.captions.map(c => {
      if (!object(c) || typeof (c.text ?? c.original_text) !== 'string') fail('Caption requires original text');
      if (c.text !== undefined && c.original_text !== undefined && c.text !== c.original_text) fail('Conflicting original caption strings');
      const end = c.end_ms ?? null;
      if (!integer(c.start_ms) || c.start_ms >= metadata.duration_ms || (end !== null && (!integer(end) || end < c.start_ms || end > metadata.duration_ms))) fail('Invalid original caption timing');
      let id = c.id;
      if (id === undefined) { do { id = `cap-${String(next++).padStart(5, '0')}`; } while (ids.has(id)); ids.add(id); }
      return { ...c, id, video_id: metadata.video_id, start_ms: c.start_ms, end_ms: end,
        text: c.text ?? c.original_text, language: track.language, track_type: track.type, track_id: track.id };
    });
    const artifact = 'evidence/caption-track.json';
    const trackEvidence = { schema_version: '0.3.0', id: 'caption-track', kind: 'caption_track', artifact,
      video_id: metadata.video_id, start_ms: 0, end_ms: metadata.duration_ms, complete: input.complete, track_id: track.id,
      captured_at: now(), notes: input.complete ? 'The complete selected caption track was inspected; empty cells have no cue in that track, not proof of silent audio.' : 'Only part of the selected caption track was obtained.' };
    const evidence = [...data.evidence, trackEvidence, ...captions.map(c => ({ schema_version: '0.3.0', id: c.id,
      kind: 'caption', artifact: `${artifact}#${c.id}`, video_id: metadata.video_id, start_ms: c.start_ms, end_ms: c.end_ms }))];
    if (new Set(evidence.map(e => e.id)).size !== evidence.length) fail('Caption IDs collide with existing evidence');
    for (const w of plan.windows) w.caption_ids = captions.filter(c => intersects(c, w)).map(c => c.id);
    const coverage = data.coverage.map(cell => {
      if (cell.category !== 'captions') return cell;
      const local = captions.filter(c => intersects(c, cell)).map(c => c.id);
      return { ...cell, status: input.complete ? 'collected' : (local.length ? 'partial' : 'pending'),
        mode: input.complete || local.length ? 'caption_track' : 'none',
        source_ids: input.complete || local.length ? ['caption-track', ...local] : [], query_status: 'not_used',
        notes: input.complete ? (local.length ? 'All source cues from the selected track are preserved.' : 'Complete selected track checked: no cue starts or overlaps this cell; audible speech has not been established.') : 'Partial track import; completeness is unknown.' };
    });
    const raw = json(input);
    plan.caption_import = { sha256: digest, artifact: 'evidence/caption-import.json', artifact_sha256: hash(raw),
      captions_sha256: identityHash(captions), complete: input.complete, count: captions.length };
    plan.checkpoint = { updated_at: now(), operation: 'import-captions' };
    checkpoint(root, { 'plan.json': json(plan), 'captions.jsonl': jsonl(captions), 'evidence.jsonl': jsonl(evidence),
      'coverage.jsonl': jsonl(coverage), 'evidence/caption-import.json': raw,
      [artifact]: json({ track_id: track.id, track, complete: input.complete, captions }) });
    return { run_directory: root, imported: true, captions: captions.length, ids: captions.map(c => c.id) };
  });
}
function windowFor(data, id) {
  const window = data.plan.windows.find(w => w.id === id);
  if (!window) fail('Unknown primary window_id');
  return window;
}
function checkScope(start, end, window) {
  if (!integer(start) || !integer(end, 1) || start >= end || start < window.start_ms || end > window.end_ms) fail('Ask requested scope must be inside its primary window');
}
function updatePlanFromAttempts(data) {
  for (const window of data.plan.windows) {
    const primary = data.attempts.filter(a => a.window_id === window.id && a.kind === 'primary' && a.submitted === true);
    window.primary_ask_attempts = primary.length;
    window.primary_ask_evidence_ids = primary.map(a => a.evidence_id);
    if (primary.length) {
      const usable = primary.filter(a => a.input_verified && ['response', 'truncated'].includes(a.result)).at(-1);
      const latest = usable ?? primary[primary.length - 1];
      window.primary_ask_status = !latest.input_verified ? 'invalid_input' : latest.result === 'response' ? 'responded' : latest.result;
    } else window.primary_ask_status = data.plan.ask_disabled_reason
      ? (data.plan.ask_stop?.kind === 'quota' ? 'skipped_quota' : 'no_access') : 'pending';
  }
  for (const cell of data.coverage) {
    // Query states never change the actual source observation status/mode.
    const applicable = data.plan.windows.filter(w => w.start_ms < cell.end_ms && w.end_ms > cell.start_ms);
    const states = applicable.map(w => w.primary_ask_status);
    for (const state of ['responded', 'truncated', 'invalid_input', 'error', 'no_access', 'skipped_quota', 'pending']) {
      if (states.includes(state)) { cell.query_status = state; break; }
    }
  }
}
function applyStop(data, kind, reason, attempt = null) {
  if (!text(reason)) fail('Ask stop requires a concrete reason');
  if (data.plan.ask_disabled_reason) {
    if (data.plan.ask_stop.kind !== kind) fail('Ask has already been disabled for a different reason');
    return;
  }
  data.plan.ask_disabled_reason = reason;
  data.plan.ask_stop = { kind, reason, attempt_id: attempt?.id ?? null, evidence_id: attempt?.evidence_id ?? null,
    stopped_at: now(), attempt_ordinal: attempt ? data.attempts.indexOf(attempt) + 1 : data.attempts.length };
}
export function startAsk(directory, request) {
  return withRunLock(directory, root => {
    const data = loadRun(root), { plan, attempts } = data;
    if (!object(request)) fail('Ask request must be an object');
    if (plan.ask_disabled_reason) fail('Ask disabled for this run: ' + plan.ask_disabled_reason);
    if (attempts.some(a => a.state === 'reserved')) fail('Reconcile the reserved Ask attempt before another submission; do not replay it');
    const window = windowFor(data, request.window_id), kind = request.kind ?? 'primary', category = request.category ?? 'cross_check';
    if (!['primary', 'followup'].includes(kind) || !['cross_check', 'gap', ...CATEGORIES].includes(category)) fail('Invalid Ask kind/category');
    const start = request.start_ms ?? window.start_ms, end = request.end_ms ?? window.end_ms;
    checkScope(start, end, window);
    if (kind === 'primary' && (category !== 'cross_check' || start !== window.start_ms || end !== window.end_ms)) fail('Primary Ask must use the complete primary range and cross_check category');
    if (!text(request.prompt)) fail('Exact intended Ask prompt is required');
    const charged = attempts.filter(a => a.submitted !== false);
    if (charged.filter(a => a.start_ms === start && a.end_ms === end && a.category === category).length >= 2) fail('Two-attempt limit reached for this interval/category');
    const extra = kind === 'followup' || charged.some(a => a.window_id === window.id && a.kind === 'primary');
    if (extra && !text(request.reason)) fail('Additional Ask attempt requires a specific unresolved issue');
    if (extra && charged.filter(a => a.extra).length >= plan.settings.max_extra_ask_attempts) fail('Run-wide extra Ask attempt budget exhausted');
    const attempt = { id: `ask-${String(attempts.length + 1).padStart(5, '0')}`, window_id: window.id, category, kind,
      start_ms: start, end_ms: end, extra, state: 'reserved', submitted: null, reserved_at: now(),
      intended_prompt: request.prompt, reason: request.reason ?? null };
    attempts.push(attempt);
    plan.checkpoint = { updated_at: now(), operation: 'ask-start', attempt_id: attempt.id };
    checkpoint(root, { 'plan.json': json(plan), 'ask-attempts.jsonl': jsonl(attempts) });
    return { ...attempt, instruction: 'Read back and submit once through the supported browser. Reconcile this attempt with ask-finish; reserved does not mean submitted.' };
  });
}
export function finishAsk(directory, result) {
  return withRunLock(directory, root => {
    const data = loadRun(root), { metadata, plan, attempts } = data;
    if (!object(result)) fail('Ask result must be an object');
    const attempt = attempts.find(a => a.id === result.attempt_id);
    if (!attempt) fail('Unknown Ask attempt_id');
    const resultHash = identityHash(result);
    if (attempt.state !== 'reserved') {
      if (attempt.result_hash === resultHash) return { attempt_id: attempt.id, updated: false, submitted: attempt.submitted };
      fail('Finished Ask attempt is immutable');
    }
    if (typeof result.submitted !== 'boolean') fail('Reconcile submitted as true or false from actual UI evidence');
    for (const field of ['quota_limit', 'global_no_access']) if (result[field] !== undefined && typeof result[field] !== 'boolean') fail(`${field} must be a boolean`);
    if (result.quota_limit && result.global_no_access) fail('Use one observed global Ask stop kind');
    const writes = {};
    if (!result.submitted) {
      if (!text(result.reason)) fail('An unsubmitted attempt requires a reason');
      if (result.reply !== undefined || result.prompt !== undefined || result.result !== undefined) fail('An unsubmitted attempt cannot fabricate a prompt/reply interaction');
      Object.assign(attempt, { state: 'cancelled', submitted: false, finished_at: now(), reason: result.reason, result_hash: resultHash,
        quota_limit: result.quota_limit === true, global_no_access: result.global_no_access === true });
      if (result.quota_limit || result.global_no_access) {
        const artifact = `evidence/${attempt.id}-blocker.json`;
        if (existsSync(join(root, artifact))) fail('Ask blocker artifact collision');
        attempt.blocker_artifact = artifact;
        writes[artifact] = json({ attempt_id: attempt.id, kind: result.quota_limit ? 'quota' : 'no_access',
          reason: result.reason, submitted: false, captured_at: now() });
      }
      if (result.quota_limit) applyStop(data, 'quota', result.reason, attempt);
      else if (result.global_no_access) applyStop(data, 'no_access', result.reason, attempt);
    } else {
      if (!text(result.prompt) || !text(result.session_id) || typeof result.input_verified !== 'boolean'
        || !['response', 'truncated', 'error', 'no_access'].includes(result.result)) fail('Submitted result requires exact prompt, session_id, input_verified and valid result');
      if (result.input_verified && normalize(result.prompt) !== normalize(attempt.intended_prompt)) fail('input_verified contradicts prompt readback');
      if (result.reply !== null && result.reply !== undefined && typeof result.reply !== 'string') fail('reply must be a string or null');
      if (!text(result.reply) && !(['error', 'no_access'].includes(result.result) && text(result.reason))) fail('Captured reply is required, or error/no_access with concrete missing-reply reason');
      let actual = result.actual_scope;
      if (actual === undefined && result.input_verified) actual = { start_ms: attempt.start_ms, end_ms: attempt.end_ms };
      if (actual === undefined) fail('Invalid input requires explicit actual_scope or null');
      if (actual !== null) {
        if (!object(actual) || !integer(actual.start_ms) || !integer(actual.end_ms, 1) || actual.start_ms >= actual.end_ms
          || actual.end_ms > metadata.duration_ms) fail('Invalid actual submitted scope');
        if (result.input_verified && (actual.start_ms !== attempt.start_ms || actual.end_ms !== attempt.end_ms)) fail('Verified input cannot change requested scope');
      } else if (result.input_verified) fail('Verified input requires actual scope');
      const artifact = `evidence/${attempt.id}.json`;
      const captured = { intended_prompt: attempt.intended_prompt, prompt: result.prompt, reply: result.reply ?? null,
        session_id: result.session_id, scope: actual, requested_start_ms: attempt.start_ms, requested_end_ms: attempt.end_ms,
        input_verified: result.input_verified, result: result.result, missing_reply_reason: result.reason ?? null };
      const entry = { schema_version: '0.3.0', id: attempt.id, kind: 'ask_response', artifact,
        video_id: metadata.video_id, window_id: attempt.window_id, start_ms: actual?.start_ms ?? null, end_ms: actual?.end_ms ?? null,
        requested_start_ms: attempt.start_ms, requested_end_ms: attempt.end_ms, session_id: result.session_id,
        prompt: result.prompt, expected_prompt: attempt.intended_prompt, input_verified: result.input_verified,
        result: result.result, captured_at: now(), notes: result.reason ?? '' };
      if (data.evidence.some(e => e.id === entry.id) || existsSync(join(root, artifact))) fail('Ask evidence ID/artifact collision');
      data.evidence.push(entry); writes[artifact] = json(captured);
      Object.assign(attempt, { state: 'finished', submitted: true, finished_at: now(), evidence_id: entry.id,
        result: entry.result, input_verified: entry.input_verified, result_hash: resultHash,
        quota_limit: result.quota_limit === true, global_no_access: result.global_no_access === true });
      if (result.quota_limit) applyStop(data, 'quota', result.reason ?? result.reply, attempt);
      else if (result.global_no_access) applyStop(data, 'no_access', result.reason ?? result.reply, attempt);
    }
    updatePlanFromAttempts(data);
    plan.checkpoint = { updated_at: now(), operation: 'ask-finish', attempt_id: attempt.id };
    checkpoint(root, { ...writes, 'plan.json': json(plan), 'ask-attempts.jsonl': jsonl(attempts),
      'evidence.jsonl': jsonl(data.evidence), 'coverage.jsonl': jsonl(data.coverage) });
    return { attempt_id: attempt.id, updated: true, submitted: attempt.submitted, ask_disabled_reason: plan.ask_disabled_reason };
  });
}
export const updateAsk = finishAsk;
export function disableAsk(directory, blocker) {
  return withRunLock(directory, root => {
    const data = loadRun(root);
    if (!object(blocker) || !['quota', 'no_access'].includes(blocker.kind) || !text(blocker.reason)) fail('Ask blocker requires kind quota/no_access and concrete reason');
    if (data.attempts.some(a => a.state === 'reserved')) fail('Reconcile the reserved attempt before disabling Ask');
    applyStop(data, blocker.kind, blocker.reason);
    updatePlanFromAttempts(data);
    data.plan.checkpoint = { updated_at: now(), operation: 'disable-ask' };
    const artifact = 'evidence/ask-access-blocker.json';
    if (existsSync(join(root, artifact))) fail('The original Ask blocker is immutable');
    checkpoint(root, { 'plan.json': json(data.plan), 'coverage.jsonl': jsonl(data.coverage), [artifact]: json({ ...blocker, captured_at: now(), submitted: false }) });
    return summary(data);
  });
}
const usage = `Usage: node run.mjs COMMAND [RUN_DIRECTORY] [INPUT.json]
  init INPUT.json                Create a unique OS temporary run (never cwd)
  status RUN                     Inspect state and unresolved Ask reservations
  resume RUN EXPECTED.json       Check exact source, track, settings and schema
  import-captions RUN INPUT.json  {track:{id,language,type},complete:boolean,captions:[]}
  ask-start RUN REQUEST.json      {window_id,prompt,kind?,category?,start_ms?,end_ms?,reason?}
  ask-finish RUN RESULT.json      {attempt_id,submitted,prompt,reply,session_id,input_verified,result,actual_scope?,quota_limit?,reason?}
  disable-ask RUN BLOCKER.json    {kind:"quota"|"no_access",reason,...captured UI details}
Init accepts {video_id|source_url,duration_ms,caption_track:{id,language,type},language,settings}.
Unknown duration requires duration_unknown_reason. Settings: chunk_ms,overlap_ms,coverage_cell_ms,max_extra_ask_attempts.
Before sending Ask, reserve; after sending, reconcile. A reserved attempt is NOT a submitted request.
Do not delete a lock without establishing that its owning process has stopped.
Exit 0 success; exit 2 invalid input/state or I/O failure.`;
function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  try {
    const [command, first, second] = args;
    const input = file => JSON.parse(readFileSync(resolve(file), 'utf8'));
    let result;
    if (command === 'init' && args.length === 2) result = createRun(input(first));
    else if (command === 'status' && args.length === 2) result = statusRun(first);
    else if (args.length === 3 && ['resume', 'import-captions', 'ask-start', 'ask-finish', 'disable-ask'].includes(command)) {
      result = ({ resume: resumeRun, 'import-captions': importCaptions, 'ask-start': startAsk, 'ask-finish': finishAsk, 'disable-ask': disableAsk })[command](first, input(second));
    } else fail(usage);
    console.log(json(result).trimEnd());
  } catch (error) { console.error(json({ ok: false, error: error.message }).trimEnd()); process.exitCode = 2; }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
