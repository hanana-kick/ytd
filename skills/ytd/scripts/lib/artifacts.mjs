// Local evidence access. A declared path is not proof that an artifact exists.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';

export const normalizeEol = value => value.replace(/\r\n?/g, '\n');
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export function stableStringify(value) {
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort()
    .filter(key => value[key] !== undefined).map(key => JSON.stringify(key) + ':' + stableStringify(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
export const hashObject = value => sha256(stableStringify(value));

export function artifactPath(directory, reference) {
  if (typeof reference !== 'string' || !reference || /[\0\\]/.test(reference)
      || /^[a-z][a-z0-9+.-]*:/i.test(reference) || isAbsolute(reference)) throw new Error('Artifact must be a local relative path: ' + reference);
  const [name, ...fragments] = reference.split('#');
  if (!name || fragments.length > 1) throw new Error('Invalid artifact reference: ' + reference);
  const root = realpathSync(directory), candidate = resolve(root, name);
  const inside = path => { const r = relative(root, path); return !!r && r !== '..' && !r.startsWith('..' + sep) && !isAbsolute(r); };
  if (!inside(candidate)) throw new Error('Artifact escapes run directory: ' + reference);
  const actual = realpathSync(candidate);
  if (!inside(actual) || !statSync(actual).isFile()) throw new Error('Artifact is not a file inside run directory: ' + reference);
  return { path: actual, name, fragment: fragments[0] ?? null };
}

export function readArtifact(directory, reference) {
  const resolved = artifactPath(directory, reference), bytes = readFileSync(resolved.path);
  let selected = null;
  if (resolved.fragment !== null) {
    const raw = bytes.toString('utf8');
    const parsed = resolved.name.endsWith('.jsonl')
      ? raw.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)) : JSON.parse(raw);
    const rows = Array.isArray(parsed) ? parsed : (parsed.captions ?? parsed.records ?? parsed.segments ?? [parsed]);
    const matches = rows.filter(row => row?.id === resolved.fragment);
    if (matches.length !== 1) throw new Error('Artifact fragment must identify exactly one record: ' + reference);
    selected = matches[0];
  }
  return { ...resolved, bytes, text: bytes.toString('utf8'), selected, sha256: sha256(bytes) };
}

export function loadArtifacts(directory, evidence) {
  const artifacts = new Map(), receipts = new Map();
  for (const entry of evidence) {
    for (const field of ['artifact', 'reply_artifact', 'media_artifact']) {
      const reference = entry[field];
      if (reference === undefined) continue;
      const artifact = readArtifact(directory, reference);
      artifacts.set(reference, artifact.bytes);
      artifacts.set(artifact.name, artifact.bytes);
      receipts.set(reference, artifact);
      if (field === 'artifact' && entry.sha256 && entry.sha256 !== artifact.sha256) throw new Error(entry.id + ': raw artifact checksum mismatch');
    }
  }
  return { artifacts, receipts };
}
