import { createHash } from 'node:crypto';

const normalize = value => value.replace(/\r\n?/g, '\n');
const digest = value => createHash('sha256').update(value).digest('hex');
const nonempty = value => typeof value === 'string' && !!value.trim();

// This is intentionally narrow: semantics and prose style still need a reviewer.
// Never rewrite a source quotation or a raw evidence artifact.
export function narrativeStyleErrors(text) {
  const errors = [];
  let fence = 0;
  for (const line of normalize(text).split('\n')) {
    const boundary = line.match(/^(`{3,})([^`\s]*)\s*$/);
    if (fence) {
      if (boundary && !boundary[2] && boundary[1].length >= fence) fence = 0;
      continue;
    }
    if (boundary) { fence = boundary[1].length; continue; }
    const prose = line.replace(/「[^」]*」|『[^』]*』|“[^”]*”|"[^"\n]*"|`[^`\n]*`/g, '');
    for (const match of prose.matchAll(/(?<![\d.])(\d{2,})시\s*(\d{1,2})분/g)) {
      if (Number(match[1]) >= 24 || Number(match[2]) >= 60)
        errors.push(`Invalid narrative clock: ${match[0]}; use HH:MM:SS for elapsed time, or an unambiguous real clock time.`);
    }
  }
  return errors;
}

// Split code only at Unicode code-point boundaries; retain every character,
// including trailing newlines. Never treat code payload as Markdown.
function codeParts(text, limit) {
  const parts = [];
  let part = '';
  for (const char of text) {
    if (part.length + char.length > limit) { parts.push(part); part = ''; }
    part += char;
  }
  parts.push(part);
  return parts;
}

// A provider-neutral block contract, not a publishing client. Inline text is
// canonical Markdown. A native adapter must read it back from actual rich text.
export function publicationPlan(document, { profile = 'markdown', codeLimit = 1600, batchSize = 20 } = {}) {
  if (!['markdown', 'native-h3'].includes(profile)) throw new Error('Unknown publication profile');
  if (!Number.isSafeInteger(codeLimit) || codeLimit < 2 || codeLimit > 1800 || !Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 50)
    throw new Error('Invalid publication batch limits');
  if (!nonempty(document)) throw new Error('Validated document is required');
  const blocks = [];
  let pending = [], fence = null;
  const add = (type, text, extra = {}) => blocks.push({ type, text, ...extra });
  const flush = () => { if (pending.length) add('paragraph', pending.join('\n')); pending = []; };
  for (const line of normalize(document).split('\n')) {
    if (fence) {
      const close = line.match(/^(`{3,})[ \t]*$/);
      if (close && close[1].length >= fence.width) {
        for (const part of codeParts(fence.lines.join('\n'), codeLimit)) add('code', part, { language: fence.language });
        fence = null;
      } else fence.lines.push(line);
      continue;
    }
    if (/^<!-- (?:\/)?ytd:paragraph [A-Za-z0-9][A-Za-z0-9._-]* -->$/.test(line) || /^<!-- ytd:uncertainty [A-Za-z0-9][A-Za-z0-9._-]* -->$/.test(line)) { flush(); continue; }
    const open = line.match(/^(`{3,})([^`\s]*)[ \t]*$/);
    if (open) { flush(); fence = { width: open[1].length, language: open[2], lines: [] }; continue; }
    if (!line.trim()) { flush(); continue; }
    const heading = line.match(/^(#{1,6}) (.+)$/);
    if (heading) {
      flush(); const level = heading[1].length;
      if (![2,3,4].includes(level)) throw new Error(`Unsupported body heading level ${level}`);
      if (level === 4 && profile === 'native-h3') add('paragraph', `**${heading[2]}**`);
      else add('heading', heading[2], { level });
    } else if (line.startsWith('> ')) { flush(); add('quote', line.slice(2)); }
    else if (line.startsWith('- ')) { flush(); add('bullet', line.slice(2)); }
    else pending.push(line);
  }
  if (fence) throw new Error('Unclosed publication code fence');
  flush();
  const batches = [];
  for (let i = 0; i < blocks.length; i += batchSize) batches.push({ start: i, end: Math.min(i + batchSize, blocks.length) });
  const plan = { schema_version: '1.0.0', profile, document_sha256: digest(document), code_limit: codeLimit, batch_size: batchSize, blocks, batches };
  return { ...plan, plan_sha256: digest(JSON.stringify(plan)) };
}

// The adapter must derive rows from a paginated actual destination read-back,
// not from the outbound plan. Only exact normalized block equality is accepted.
// This verifies content, not remote authenticity or attachment availability.
export function verifyPublicationReadback(plan, readback, destination) {
  const errors = [];
  if (!nonempty(destination) || readback?.destination !== destination) errors.push('Read-back destination mismatch');
  if (readback?.complete !== true) errors.push('Read-back is incomplete; fetch every page of blocks');
  if (readback?.plan_sha256 !== plan.plan_sha256) errors.push('Read-back is not bound to the current publication plan');
  const actual = Array.isArray(readback?.blocks) ? readback.blocks : [];
  if (actual.length !== plan.blocks.length) errors.push(`Block count mismatch: expected ${plan.blocks.length}, received ${actual.length}`);
  const ids = new Set();
  for (let i = 0; i < actual.length; i++) {
    const row = actual[i], expected = plan.blocks[i];
    if (!row || !nonempty(row.remote_id) || ids.has(row.remote_id)) errors.push(`Block ${i}: missing or duplicate remote block ID`);
    else ids.add(row.remote_id);
    if (!expected || !row || row.type !== expected.type || typeof row.text !== 'string' || normalize(row.text) !== expected.text || row.level !== expected.level || row.language !== expected.language)
      errors.push(`Block ${i}: content, order, heading level or code language mismatch`);
  }
  return { ok: errors.length === 0, publication_content: errors.length ? 'failed' : 'verified', expected_blocks: plan.blocks.length, observed_blocks: actual.length, errors };
}
