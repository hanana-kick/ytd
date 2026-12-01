#!/usr/bin/env node
// Repository packaging checks, not a general YAML/Markdown validator.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, basename, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skill = resolve(root, 'skills/ytd');
const errors = [];
// Workflow patch versions may differ from the persisted schema version.
const schemaVersion = '0.3.0';
const requireThat = (condition, message) => { if (!condition) errors.push(message); };
const text = readFileSync(resolve(skill, 'SKILL.md'), 'utf8');
const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
requireThat(block, 'SKILL.md must start with YAML frontmatter.');
const fields = {};
let version;
for (const line of (block?.[1] ?? '').split(/\r?\n/)) {
  if (line === 'metadata:') continue;
  const v = line.match(/^  version: "([^"]+)"$/);
  if (v) { version = v[1]; continue; }
  const entry = line.match(/^(name|description|license|compatibility): (.+)$/);
  if (!entry) { errors.push('Unsupported frontmatter line: ' + line); continue; }
  requireThat(!Object.hasOwn(fields, entry[1]), 'Duplicate field: ' + entry[1]);
  fields[entry[1]] = entry[2];
  requireThat(!/:\s| #/.test(entry[2]), 'Use the supported simple scalar format: ' + entry[1]);
}
requireThat(fields.name === basename(skill), 'Skill name must match directory.');
requireThat(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fields.name ?? '') && (fields.name?.length ?? 0) <= 64, 'Invalid skill name.');
requireThat((fields.description?.length ?? 0) > 0 && fields.description.length <= 1024, 'Description must contain 1–1024 characters.');
requireThat((fields.compatibility?.length ?? 0) > 0 && fields.compatibility.length <= 500, 'Compatibility must contain 1–500 characters.');
requireThat(version && /^\d+\.\d+\.\d+$/.test(version), 'metadata.version must be a quoted semantic version.');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}
const files = [
  resolve(root, 'README.md'), resolve(root, 'CHANGELOG.md'),
  ...walk(skill), ...walk(resolve(root, 'docs')),
  ...walk(resolve(root, 'scripts')), ...walk(resolve(root, 'tests')),
];
let localLinks = 0, scripts = 0;
for (const path of files) {
  const content = readFileSync(path, 'utf8');
  if (extname(path) === '.md') {
    for (const match of content.matchAll(/\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#')) continue;
      const local = resolve(dirname(path), target.split('#')[0]);
      localLinks++;
      requireThat(existsSync(local), relative(root, path) + ': missing link target ' + target);
      if (path.startsWith(skill + '/')) requireThat(local === skill || local.startsWith(skill + '/'), 'Installed skill must be self-contained: ' + target);
    }
  }
  if (extname(path) === '.json') {
    try {
      const json = JSON.parse(content);
      if (path.endsWith('.schema.json') && !path.endsWith('timeline.v0.2.schema.json')) requireThat(json.properties?.schema_version?.const === schemaVersion, 'Schema version mismatch: ' + relative(root, path));
    } catch (error) { errors.push(relative(root, path) + ': ' + error.message); }
  }
  if (extname(path) === '.mjs') {
    scripts++;
    const result = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
    requireThat(result.status === 0, relative(root, path) + ': ' + (result.stderr || result.error?.message || 'syntax check failed'));
  }
}
console.log(JSON.stringify({ ok: errors.length === 0, name: fields.name, version, local_links_checked: localLinks, javascript_files_checked: scripts, errors }, null, 2));
if (errors.length) process.exitCode = 1;
