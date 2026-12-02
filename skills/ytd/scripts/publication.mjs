#!/usr/bin/env node
// Offline preparation and read-back verification. Never sends remote writes.
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { publicationPlan, verifyPublicationReadback } from './lib/archive-policy.mjs';
import { withRunLock } from './run.mjs';
import { loadRun, validateData } from './validate-run.mjs';

function save(root, name, value) {
  const path = join(root, name), temporary = path + '.' + randomUUID() + '.tmp';
  try { writeFileSync(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); renameSync(temporary, path); }
  finally { try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
}

try {
  const [command, directory, destination, profile, snapshot] = process.argv.slice(2);
  if (!directory || !destination?.trim() || !['markdown', 'native-h3'].includes(profile) || !((command === 'prepare' && process.argv.length === 6) || (command === 'verify' && process.argv.length === 7)))
    throw new Error('Usage: publication.mjs prepare RUN DESTINATION PROFILE | publication.mjs verify RUN DESTINATION PROFILE READBACK.json');
  const root = resolve(directory);
  const result = withRunLock(root, () => {
    const data = loadRun(root), current = validateData(data, { directory: root });
    if (!current.ok || data.validation?.ok !== true || current.status !== data.validation.status)
      throw new Error('Finalize and validate the current run before publication');
    const plan = publicationPlan(data.document, { profile });
    if (plan.document_sha256 !== current.fingerprints.document || plan.document_sha256 !== data.validation.fingerprints?.document)
      throw new Error('Final document digest mismatch; re-finalize rather than editing generated Markdown');
    if (command === 'prepare') {
      save(root, 'publication-plan.json', { destination, ...plan });
      return { ok: true, publication_content: 'pending', path: join(root, 'publication-plan.json'), blocks: plan.blocks.length, batches: plan.batches.length, plan_sha256: plan.plan_sha256 };
    }
    const receipt = verifyPublicationReadback(plan, JSON.parse(readFileSync(resolve(snapshot), 'utf8')), destination);
    const report = { ...receipt, destination, plan_sha256: plan.plan_sha256, document_sha256: plan.document_sha256,
      checked_at: new Date().toISOString(), limitation: 'Content equality only; actual remote read-back provenance and accessible original attachment preservation must also be established.' };
    save(root, 'publication-verification.json', report);
    return report;
  });
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error.message }, null, 2));
  process.exitCode = 2;
}
