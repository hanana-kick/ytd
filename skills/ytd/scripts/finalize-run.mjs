#!/usr/bin/env node
// Assemble in memory, validate the actual candidate, then replace deliverables.
import { writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadRun, validateData } from './validate-run.mjs';
import { renderDocument, fencedText } from './render-document.mjs';
import { loadArtifacts } from './lib/artifacts.mjs';
import { withRunLock } from './run.mjs';
import { isMainEligible } from './check-timeline.mjs';

function atomic(directory, name, text) {
  const temporary = join(directory, '.' + name + '.' + randomUUID() + '.tmp');
  try { writeFileSync(temporary, text, { flag: 'wx' }); renameSync(temporary, join(directory, name)); }
  finally { try { unlinkSync(temporary); } catch {} }
}

function report(result, data) {
  const escape = text => String(text).replace(/[\r\n|]/g, ' ');
  const out = ['# YTD validation', '', `- Run: ${data.metadata.run_id}`, `- Video: ${data.metadata.video_id}`,
    `- status: ${result.status}`, `- integrated_gate: ${result.ok ? 'passed' : 'failed'}`,
    `- document_format: ${result.document_format}`, `- source_review: ${result.source_review}`,
    `- semantic_review: ${result.semantic_review}`, '- source_recall: unknown', '', result.reason, '',
    '## Counts', '', ...Object.entries(result.counts).map(([key, value]) => `- ${key}: ${value}`), '',
    '## Remaining source coverage', '', '| Start ms | End ms | Category | Status | Mode | Reason |', '| ---: | ---: | --- | --- | --- | --- |'];
  for (const c of data.coverage.filter(c => c.status !== 'collected' || !['continuous', 'caption_track'].includes(c.mode))) {
    out.push(`| ${c.start_ms} | ${c.end_ms} | ${escape(c.category)} | ${escape(c.status)} | ${escape(c.mode)} | ${escape(c.notes)} |`);
  }
  out.push('', '## Semantic comparison', '', ...Object.entries(result.semantic_counts ?? {}).map(([key, value]) => `- ${key}: ${value}`),
    '', 'Judgments are bound to source artifacts, exact records and paragraphs. Passing checks do not measure source recall.',
    '', '## Errors', '', ...(result.errors.length ? result.errors.map(e => '- ' + escape(e)) : ['None.']), '',
    '## Reproducibility fingerprints', '', fencedText(JSON.stringify(result.fingerprints, null, 2)), '');
  return out.join('\n');
}

export function finalizeRun(directory) {
  return withRunLock(directory, () => {
    const data = loadRun(directory);
    const missing = data.coverage.filter(c => c.status !== 'collected' || !['continuous', 'caption_track'].includes(c.mode));
    const observations = data.evidence.filter(e => ['video_frame', 'video_interval', 'audio_interval'].includes(e.kind));
    const outstanding = data.timeline.filter(r => !isMainEligible(r));
    const presentation = {
      status: data.timeline.some(isMainEligible) || data.captions.length ? 'partial' : 'blocked',
      reason: '수집한 원본과 문서의 통합 검증을 진행 중이다.',
      observation_summary: observations.length ? `${observations.length}개 원본 관찰 증적. 상세 시각과 관찰 방법은 아래 기록에 보존한다.` : 'unavailable — 직접 영상·음성 관찰 증적이 없다.',
      missing_categories: missing.length ? [...new Set(missing.map(c => c.category))].join(', ') + ' — 상세 미확보 범위는 validation.md에 기록했다.' : '없음',
      outstanding_items: outstanding.length ? outstanding.map(r => r.id + ': ' + r.content).join('; ') : '없음',
      structure_status: 'pending',
    };
    let result = validateData({ ...data, validation: presentation }, { directory, compareDocument: false });
    if (result.ok) {
      const validation = { ...presentation, ...result, structure_status: 'passed' };
      const { artifacts } = loadArtifacts(directory, data.evidence);
      const assembled = renderDocument({ ...data, validation, artifacts });
      result = validateData({ ...data, validation, document: assembled.document, documentMap: assembled.documentMap }, { directory });
      if (result.ok) {
        // A run-level lock excludes collection/checkpoint writes during this commit.
        atomic(directory, 'document.md', assembled.document);
        atomic(directory, 'document-map.jsonl', assembled.documentMap.map(v => JSON.stringify(v)).join('\n') + (assembled.documentMap.length ? '\n' : ''));
        atomic(directory, 'unverified.md', '# Unresolved and rejected records\n\n' + (outstanding.length
          ? outstanding.map(r => `## ${r.id}\n\n${fencedText(JSON.stringify(r, null, 2))}`).join('\n\n') : 'None.') + '\n');
        result = { ...presentation, ...result, structure_status: 'passed' };
      }
    }
    atomic(directory, 'validation.json', JSON.stringify(result, null, 2) + '\n');
    atomic(directory, 'validation.md', report(result, data));
    return result;
  });
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log('Usage: node finalize-run.mjs RUN_DIRECTORY\nAssemble and validate the exact document, mappings, raw artifacts, collection plan and merge accounting. Failed gates preserve previous documents as stale drafts.'); return; }
  try {
    if (args.length !== 1) throw new Error('Usage: node finalize-run.mjs RUN_DIRECTORY');
    const result = finalizeRun(resolve(args[0])); console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exitCode = 1;
  } catch (error) { console.error(JSON.stringify({ ok: false, errors: [error.message] }, null, 2)); process.exitCode = 2; }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
