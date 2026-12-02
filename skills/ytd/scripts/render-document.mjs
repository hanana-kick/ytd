#!/usr/bin/env node
// Deterministic assembly only. Prose and source verification remain agent work.
import { readFileSync, writeFileSync, renameSync, unlinkSync, realpathSync, statSync, lstatSync, existsSync } from 'node:fs';
import { resolve, relative, sep, extname, basename, join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { isMainEligible, parseJSONL } from './check-timeline.mjs';
import { narrativeStyleErrors } from './lib/archive-policy.mjs';

const normalize = value => value.replace(/\r\n?/g, '\n');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
const integerTime = value => Number.isSafeInteger(value) && value >= 0;
const count = value => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const hash = value => createHash('sha256').update(value).digest('hex');

export function escapeMarkdown(value, fallback = '미확인') {
  if (!nonempty(value)) return fallback;
  return value.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/[\\`*_{}\[\]()#!|]/g, '\\$&');
}

export function fencedText(value) {
  requireThat(typeof value === 'string', 'Raw text must be a string');
  const text = normalize(value);
  const width = Math.max(3, ...[...text.matchAll(/`+/g)].map(match => match[0].length + 1));
  const fence = '`'.repeat(width);
  return `${fence}txt\n${text}\n${fence}`;
}

export function sourceClock(ms, fractional = true) {
  requireThat(integerTime(ms), 'Cannot display an unknown or invalid source time');
  const n = Math.floor(ms / 1000), pad = value => String(value).padStart(2, '0');
  return `${pad(Math.floor(n / 3600))}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`
    + (fractional && ms % 1000 ? `.${String(ms % 1000).padStart(3, '0')}` : '');
}

function range(start, end) {
  if (!integerTime(start)) return '범위 미확인';
  return integerTime(end) ? `${sourceClock(start)}–${sourceClock(end)}` : `${sourceClock(start)}–종료 미확인`;
}

function inline(value) {
  const text = nonempty(value) ? value.replace(/[\r\n]+/g, ' ') : '미확인';
  const fence = '`'.repeat(Math.max(1, ...[...text.matchAll(/`+/g)].map(match => match[0].length + 1)));
  return `${fence}${/^`|`$|^ | $/.test(text) ? ' ' : ''}${text}${/^`|`$|^ | $/.test(text) ? ' ' : ''}${fence}`;
}

function sourceLink(value) {
  if (!nonempty(value)) return '미확인';
  let url;
  try { url = new URL(value); } catch { throw new Error('metadata.source_url must be an HTTP(S) URL'); }
  requireThat(['https:', 'http:'].includes(url.protocol), 'metadata.source_url must be an HTTP(S) URL');
  requireThat(!url.username && !url.password, 'Source URLs must not include credentials');
  const destination = value.replace(/[\s()[\]<>\\]/g, c => [...Buffer.from(c)].map(byte => '%' + byte.toString(16).toUpperCase()).join(''));
  return `[${escapeMarkdown(value)}](${destination})`;
}

function relativeName(name) {
  requireThat(nonempty(name) && !name.includes('\\') && !name.includes('\0') && !/^[a-z][a-z0-9+.-]*:/i.test(name)
    && !name.startsWith('/') && name.split('/').every(part => part !== '..' && part !== ''), `Unsafe artifact path: ${name}`);
  return name;
}

function artifactReference(name) {
  relativeName(name);
  const pieces = name.split('#');
  requireThat(pieces.length <= 2 && pieces[0] && (pieces.length === 1 || identifier(pieces[1])), `Invalid artifact fragment: ${name}`);
  return { file: pieces[0], fragment: pieces[1] };
}

/** Resolve an existing regular source file without allowing traversal or symlink escape. */
export function safeArtifactPath(runDirectory, name) {
  const { file } = artifactReference(name);
  const root = realpathSync(runDirectory), candidate = realpathSync(resolve(root, file));
  const local = relative(root, candidate);
  requireThat(local && local !== '..' && !local.startsWith(`..${sep}`), `Artifact escapes run directory: ${name}`);
  requireThat(candidate.startsWith(`${root}${sep}`) && statSync(candidate).isFile(), `Artifact is not a regular run file: ${name}`);
  return candidate;
}

function artifactLink(name) {
  const { file } = artifactReference(name);
  return `[${escapeMarkdown(name)}](${file.split('/').map(encodeURIComponent).join('/').replace(/[()]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())})`;
}

function artifactValue(artifacts, name) {
  relativeName(name);
  const found = artifacts instanceof Map ? artifacts.get(name) : Object.hasOwn(artifacts ?? {}, name) ? artifacts[name] : undefined;
  requireThat(typeof found === 'string' || Buffer.isBuffer(found), `Missing preserved artifact: ${name}`);
  return found;
}

function rawText(artifacts, name) {
  const value = artifactValue(artifacts, name);
  const text = typeof value === 'string' ? value : new TextDecoder('utf-8', { fatal: true }).decode(value);
  return normalize(text);
}

function askReply(entry, artifacts) {
  const raw = rawText(artifacts, entry.artifact);
  if (extname(artifactReference(entry.artifact).file).toLowerCase() === '.json') {
    let interaction;
    try { interaction = JSON.parse(raw); } catch { throw new Error(`Malformed Ask interaction artifact: ${entry.artifact}`); }
    requireThat(typeof interaction.prompt === 'string' && normalize(interaction.prompt) === normalize(entry.prompt), `Ask artifact prompt mismatch: ${entry.id}`);
    for (const field of ['session_id', 'input_verified', 'result']) if (interaction[field] !== undefined) {
      requireThat(interaction[field] === entry[field], `Ask artifact ${field} mismatch: ${entry.id}`);
    }
    if (entry.reply_artifact) {
      const reply = rawText(artifacts, entry.reply_artifact);
      requireThat(interaction.reply == null || (typeof interaction.reply === 'string' && normalize(interaction.reply) === reply), `Ask reply artifacts disagree: ${entry.id}`);
      return reply;
    }
    requireThat(typeof interaction.reply === 'string' || interaction.reply === null, `Ask artifact needs a reply string or explicit null: ${entry.id}`);
    return interaction.reply;
  }
  if (entry.reply_artifact) return rawText(artifacts, entry.reply_artifact);
  // A textual artifact is a lossless response export; the submitted prompt is in the registry.
  return raw;
}

function uniqueRecords(entries, label) {
  requireThat(Array.isArray(entries), `${label} must be an array`);
  const byId = new Map();
  for (const entry of entries) {
    requireThat(entry && identifier(entry.id) && !byId.has(entry.id), `Invalid or duplicate ${label} ID: ${entry?.id}`);
    byId.set(entry.id, entry);
  }
  return byId;
}

function prepareNarrative(narrative, timeline, validation) {
  requireThat(narrative?.schema_version === '0.5.0' && Array.isArray(narrative.scenes), 'narrative.json must contain schema_version 0.5.0 and scenes');
  const records = uniqueRecords(timeline, 'timeline'), seen = new Set(), sceneIds = new Set(), locations = new Map();
  const parts = [];
  for (const scene of narrative.scenes) {
    requireThat(identifier(scene.id) && !sceneIds.has(scene.id), `Invalid or duplicate scene ID: ${scene.id}`);
    sceneIds.add(scene.id);
    requireThat(nonempty(scene.title) && !/[\r\n]/.test(scene.title), `Scene ${scene.id} needs a single-line title`);
    requireThat(!/^(?:\[\d|\d{1,3}:\d{2}|청크\s*\d|chunk\s*\d)/i.test(scene.title), `Scene ${scene.id} must describe content, not a time window`);
    requireThat(Array.isArray(scene.paragraphs) && scene.paragraphs.length > 0, `Scene ${scene.id} needs prose`);
    const titleStyle = narrativeStyleErrors(scene.title);
    requireThat(!titleStyle.length, `Scene ${scene.id}: ${titleStyle.join('; ')}`);
    parts.push(`### ${escapeMarkdown(scene.title)}`);
    for (const paragraph of scene.paragraphs) {
      requireThat(identifier(paragraph.id) && !seen.has(paragraph.id), `Invalid or duplicate paragraph ID: ${paragraph.id}`);
      seen.add(paragraph.id);
      requireThat(nonempty(paragraph.text) && !paragraph.text.includes('<!--') && !paragraph.text.includes('-->'), `Paragraph ${paragraph.id} needs prose without hidden HTML markers`);
      requireThat(Array.isArray(paragraph.timeline_ids) && new Set(paragraph.timeline_ids).size === paragraph.timeline_ids.length, `Paragraph ${paragraph.id} needs unique timeline_ids`);
      const text = normalize(paragraph.text);
      const style = narrativeStyleErrors(text);
      requireThat(!style.length, `Paragraph ${paragraph.id}: ${style.join('; ')}`);
      let fence = null;
      for (const line of text.split('\n')) {
        const fenceLine = line.match(/^(`{3,})([^`\s]*)\s*$/);
        if (fence) { if (/^`{3,}\s*$/.test(line) && line.trim().length >= fence) fence = null; continue; }
        if (fenceLine) { fence = fenceLine[1].length; continue; }
        requireThat(!/^\s*(?:#{1,6}\s|[-+*]\s|\d+[.)]\s|\||[-*_]{3,}\s*$)/.test(line), `Paragraph ${paragraph.id} contains a heading, list, table or divider`);
      }
      requireThat(fence === null, `Paragraph ${paragraph.id} has an unclosed code fence`);
      for (const id of paragraph.timeline_ids) {
        const record = records.get(id);
        requireThat(record, `Paragraph ${paragraph.id} links unknown timeline record ${id}`);
        requireThat(isMainEligible(record) || record.type === 'gap', `Unsupported timeline record ${id} cannot be rendered as narrative`);
        const refs = locations.get(id) ?? [];
        refs.push({ paragraph_id: paragraph.id, scene_id: scene.id, text_sha256: hash(text) });
        locations.set(id, refs);
      }
      parts.push(`<!-- ytd:paragraph ${paragraph.id} -->\n${text}\n<!-- /ytd:paragraph ${paragraph.id} -->`);
    }
  }
  for (const record of timeline) if (isMainEligible(record) || record.type === 'gap') {
    requireThat(locations.has(record.id), `Supported or gap timeline record ${record.id} has no narrative paragraph`);
  }
  if (!parts.length) {
    requireThat(!timeline.some(isMainEligible), 'No narrative was written for supported records');
    parts.push('### 기록 불가', escapeMarkdown(validation?.reason, '원본 근거로 확인된 기록을 아직 확보하지 못했다.'));
  }
  const documentMap = timeline.map(record => {
    const refs = locations.get(record.id);
    return {
      timeline_id: record.id,
      caption_ids: refs ? [...(record.caption_ids ?? [])] : [],
      paragraph_ids: refs ? refs.map(ref => ref.paragraph_id) : [],
      section_anchors: refs ? refs.map(ref => `paragraph:${ref.paragraph_id}`) : [`uncertainty:${record.id}`],
      disposition: record.type === 'gap' ? 'gap' : refs ? 'rendered' : 'uncertainty',
      ...(refs ? { paragraph_refs: refs } : {}),
    };
  });
  return { text: parts.join('\n\n'), documentMap };
}

/** Pure assembly. artifacts contains the original bytes keyed by relative artifact path. */
export function renderDocument(data) {
  const { metadata, plan, narrative, captions, evidence, timeline, validation, artifacts } = data;
  requireThat(metadata && typeof metadata.video_id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(metadata.video_id), 'metadata.video_id must be an 11-character YouTube ID');
  const D = metadata.duration_ms, knownDuration = Number.isSafeInteger(D) && D > 0;
  requireThat(knownDuration || D === null, 'metadata.duration_ms must be a positive integer or explicit null');
  requireThat(plan?.schema_version === '0.5.0' && Array.isArray(plan.windows), 'plan.json must contain schema_version 0.5.0 and windows');
  requireThat(Number.isSafeInteger(plan.settings?.chunk_ms) && plan.settings.chunk_ms > 0
    && integerTime(plan.settings.overlap_ms) && plan.settings.overlap_ms < plan.settings.chunk_ms, 'Invalid collection window settings');
  if (!knownDuration) {
    requireThat(nonempty(metadata.duration_reason ?? metadata.duration_unknown_reason ?? metadata.blocker), 'Unknown duration requires a concrete duration reason');
    requireThat(!plan.windows.length && !captions.length && !timeline.length && !(data.coverage?.length)
      && !evidence.some(e => e.kind === 'ask_response' || e.start_ms != null || e.end_ms != null), 'Cannot retain timed sources or planned windows without a known duration');
    requireThat(validation?.status === 'blocked', 'Unknown duration must remain blocked');
  }
  uniqueRecords(captions, 'caption'); uniqueRecords(evidence, 'evidence');
  for (const e of evidence) {
    requireThat(nonempty(e.artifact), `Evidence ${e.id} needs an artifact`);
    artifactValue(artifacts, e.artifact);
    if (e.reply_artifact) artifactValue(artifacts, e.reply_artifact);
    if (e.media_artifact) artifactValue(artifacts, e.media_artifact);
    if (e.sha256 !== undefined) requireThat(e.sha256 === hash(artifactValue(artifacts, e.artifact)), `Evidence artifact checksum mismatch: ${e.id}`);
  }
  const prepared = prepareNarrative(narrative, timeline, validation);
  const status = validation?.status ?? 'partial';
  requireThat(['verified-within-scope', 'partial', 'blocked'].includes(status), 'Invalid validation.status');
  if (status === 'verified-within-scope') {
    requireThat(validation.ok === true && validation.document_format === 'passed'
      && validation.semantic_review === 'passed' && validation.source_review === 'complete', 'Completion requires a successful integrated validation result and semantic/source review');
  }
  const reason = escapeMarkdown(validation?.reason, '원본 범위·의미 검수와 통합 검증이 아직 완료되지 않았다.');
  const title = escapeMarkdown(metadata.title), channel = escapeMarkdown(metadata.channel);
  const canonical = `https://www.youtube.com/watch?v=${metadata.video_id}`;
  const date = nonempty(metadata.upload_date) && /^\d{8}$/.test(metadata.upload_date)
    ? `${metadata.upload_date.slice(0, 4)}-${metadata.upload_date.slice(4, 6)}-${metadata.upload_date.slice(6)}` : escapeMarkdown(metadata.upload_date);
  const track = metadata.caption_track ?? {};
  const trackProofs = evidence.filter(entry => entry.kind === 'caption_track');
  const seconds = knownDuration ? count(D / 1000) : '미확인';
  const parts = [
    `> **원본 영상:** [${title}](${canonical}) (\`${metadata.video_id}\`) · 채널: ${channel} · 게시일: ${date} · 길이: ${knownDuration ? sourceClock(D) : '미확인'}`,
    `> **완료 판정:** \`${status}\` (${reason})`,
    '## 글 기록', prepared.text, '## 증적', '### 원본 메타데이터와 설명',
    [
      `- **Video ID:** \`${metadata.video_id}\``,
      `- **Canonical URL:** [${canonical}](${canonical})`,
      `- **Source URL:** ${sourceLink(metadata.source_url)}`,
      `- **Title:** ${title}`, `- **Channel:** ${channel}`, `- **Upload Date:** ${escapeMarkdown(metadata.upload_date)}`,
      `- **Duration:** ${knownDuration ? `\`${seconds}s\` (\`${sourceClock(D)}\`)` : '미확인'}`,
      `- **Caption Track:** ${inline(track.id)} (${escapeMarkdown(track.language)} · ${escapeMarkdown(track.type)}, 총 \`${count(captions.length)}\`개 구간)${trackProofs.length ? ' · ' + trackProofs.map(entry => artifactLink(entry.artifact)).join(' · ') : ''}`,
    ].join('\n'),
  ];
  if (typeof metadata.description === 'string' && metadata.description !== '') parts.push(fencedText(metadata.description));
  else parts.push(`원본 설명 ${metadata.description === '' ? '없음' : '미확보'}: ${escapeMarkdown(metadata.description_reason, metadata.description === '' ? '수집한 원본 설명이 빈 문자열이다.' : '원본 설명을 확보하지 못했다.')}`);
  const asks = evidence.filter(entry => entry.kind === 'ask_response');
  const skips = plan.windows.filter(window => !window.primary_ask_attempts);
  const skipReason = skips.map(window => `${range(window.start_ms, window.end_ms)} ${window.primary_ask_status ?? 'pending'} ${window.reason ?? plan.ask_disabled_reason ?? '아직 제출하지 않음'}`).join('; ');
  parts.push('### 질문하기(Ask) 상태 기록', [
    `- **총 기본 청크 수:** ${count(plan.windows.length)}개 (${count(plan.settings.chunk_ms / 1000)}초 윈도우, ${count(plan.settings.overlap_ms / 1000)}초 중첩)`,
    `- **실제 제출 / 유효 응답:** ${count(asks.length)}개 / ${count(asks.filter(e => e.input_verified === true && ['response', 'truncated'].includes(e.result)).length)}개`,
    `- **미수행 사유:** ${escapeMarkdown(skipReason, plan.windows.length ? '해당 없음' : '영상 길이 미확인으로 기본 청크를 확정하지 못했다.')}`,
  ].join('\n'));
  for (const e of asks) {
    requireThat(nonempty(e.prompt), `Ask ${e.id} needs the actual submitted prompt`);
    const reply = askReply(e, artifacts);
    requireThat(nonempty(reply) || (['error', 'no_access'].includes(e.result) && nonempty(e.notes)), `Ask ${e.id} has no captured reply or concrete error/no_access reason`);
    parts.push(`#### 질문하기 \`${range(e.start_ms, e.end_ms)}\` (${e.id})`,
      `**상태:** ${inline(e.result)} · 세션: ${escapeMarkdown(e.session_id)} · 입력 검증: ${e.input_verified === true ? '성공' : '실패'}`,
      '**실제 제출 질문:**', fencedText(e.prompt), '**응답 원문:**',
      nonempty(reply) ? fencedText(reply) : `응답 미확보: ${escapeMarkdown(e.notes, '제출 결과 응답 본문이 수집되지 않았다.')}`);
  }
  const observed = evidence.filter(e => ['video_frame', 'video_interval', 'audio_interval'].includes(e.kind));
  parts.push('### 직접 관찰·시청각 증적 및 검증 결과', [
    `- **직접 영상/음성 관찰:** ${escapeMarkdown(validation?.observation_summary, observed.length ? `증적 ${count(observed.length)}건. 연속 범위 검수 미완료.` : 'unavailable (직접 영상·음성 증적 미확보)')}`,
    `- **미확인 범주:** ${escapeMarkdown(validation?.missing_categories, '원본 범위별 관찰 상태 검수 미완료')}`,
    `- **주요 미확인 항목:** ${escapeMarkdown(validation?.outstanding_items, '통합 검증과 본문 의미 검수 미완료')}`,
    `- **구조 판정:** ${escapeMarkdown(validation?.structure_status, 'pending')} (서식: ${escapeMarkdown(validation?.document_format, 'pending')}, structural_only: true, source_recall: ${escapeMarkdown(validation?.source_recall, 'unknown')})`,
  ].join('\n'));
  // The normalized track is an inventory proof, not an audiovisual observation
  // log. Link its retained artifact above; print each cue in the final bins.
  for (const e of evidence.filter(entry => !['ask_response', 'caption', 'caption_track'].includes(entry.kind))) {
    const references = [e.artifact, ...(e.media_artifact && e.media_artifact !== e.artifact ? [e.media_artifact] : [])];
    parts.push(`#### ${escapeMarkdown(e.kind)} \`${range(e.start_ms, e.end_ms)}\` (${e.id})`, references.map(artifactLink).join(' · '));
    if (['.txt', '.md', '.json', '.jsonl', '.csv', '.vtt', '.srt', '.log'].includes(extname(artifactReference(e.artifact).file).toLowerCase())) parts.push(fencedText(rawText(artifacts, e.artifact)));
    if (nonempty(e.notes)) parts.push(`기록 메모: ${escapeMarkdown(e.notes)}`);
  }
  for (const record of timeline.filter(record => !isMainEligible(record) && record.type !== 'gap')) {
    parts.push(`#### 미확인 기록 (${record.id})`, `<!-- ytd:uncertainty ${record.id} -->`,
      `상태: ${inline(record.verification_status)} · 범위: ${inline(range(record.start_ms, record.end_ms))}`,
      fencedText(record.content), `근거 ID: ${(record.source_ids ?? []).map(inline).join(', ') || '미확인'}`);
  }
  if (validation) {
    // A document cannot contain its own digest. Keep input fingerprints here;
    // the detached validation.json records the digest of the final document.
    const embedded = structuredClone(validation);
    if (embedded.fingerprints) delete embedded.fingerprints.document;
    parts.push('#### 검증 결과 (문서 자체 지문은 validation.json에 보존)', fencedText(JSON.stringify(embedded, null, 2)));
  }
  parts.push(`### 원문 자막 (시각·원문 전체 ${count(captions.length)}건)`);
  if (!captions.length) {
    parts.push(`원문 자막 ${metadata.captions_status === 'empty' ? '없음' : '미확보'}: ${escapeMarkdown(metadata.caption_reason, '수집된 원문 자막이 없다. 원본에 발언이 없다는 뜻은 아니다.')}`);
  } else {
    requireThat(knownDuration, 'Cannot assign caption bins without a known duration');
    const ordered = captions.map((caption, index) => ({ caption, index })).sort((a, b) => a.caption.start_ms - b.caption.start_ms || a.index - b.index);
    for (const { caption } of ordered) requireThat(integerTime(caption.start_ms) && caption.start_ms < D
      && typeof (caption.text ?? caption.original_text) === 'string', `Invalid source caption ${caption.id}`);
    let cursor = 0;
    for (let start = 0; start < D; start += 600000) {
      const stop = Math.min(start + 600000, D), rows = [];
      while (cursor < ordered.length && ordered[cursor].caption.start_ms < stop) {
        const c = ordered[cursor++].caption;
        rows.push(`[${sourceClock(c.start_ms, false)}] (${c.id}) ${normalize(c.text ?? c.original_text).replace(/\n/g, '\n  ')}`);
      }
      parts.push(`#### 원문 자막 \`${sourceClock(start)}–${sourceClock(stop)}\` (${count(rows.length)}건)`,
        rows.length ? fencedText(rows.join('\n')) : `해당 구간 수집 자막 없음: ${escapeMarkdown(metadata.caption_empty_bin_reason, '이 구간에 시작하는 수집 자막이 없다. 원본 트랙의 완전성은 별도 검증한다.')}`);
    }
  }
  return { document: parts.join('\n\n') + '\n', documentMap: prepared.documentMap };
}

export function readRenderData(runDirectory) {
  const root = realpathSync(runDirectory);
  const text = name => readFileSync(safeArtifactPath(root, name), 'utf8');
  const json = name => JSON.parse(text(name));
  const evidence = parseJSONL(text('evidence.jsonl'), 'evidence.jsonl');
  const artifacts = new Map(), fragments = new Map();
  for (const entry of evidence) for (const name of [entry.artifact, entry.reply_artifact, entry.media_artifact].filter(Boolean)) {
    const { file, fragment } = artifactReference(name);
    if (!artifacts.has(file)) artifacts.set(file, readFileSync(safeArtifactPath(root, file)));
    if (fragment) {
      if (!fragments.has(file)) {
        const source = rawText(artifacts, file);
        const data = extname(file).toLowerCase() === '.jsonl' ? parseJSONL(source, file) : JSON.parse(source);
        const records = Array.isArray(data) ? data : data.captions ?? data.records ?? data.segments ?? (data.id ? [data] : null);
        requireThat(Array.isArray(records), `Artifact has no record collection: ${file}`);
        const counts = new Map();
        for (const record of records) if (record && typeof record.id === 'string') counts.set(record.id, (counts.get(record.id) ?? 0) + 1);
        fragments.set(file, counts);
      }
      requireThat(fragments.get(file).get(fragment) === 1, `Artifact fragment must identify exactly one record: ${name}`);
    }
    artifacts.set(name, artifacts.get(file));
  }
  return { metadata: json('metadata.json'), plan: json('plan.json'), narrative: json('narrative.json'),
    captions: parseJSONL(text('captions.jsonl'), 'captions.jsonl'), evidence,
    timeline: parseJSONL(text('timeline.jsonl'), 'timeline.jsonl'),
    validation: existsSync(join(root, 'validation.json')) ? json('validation.json') : null, artifacts };
}

export function renderRun(runDirectory) {
  const root = realpathSync(runDirectory), result = renderDocument(readRenderData(root));
  const outputs = new Map([['document.md', result.document], ['document-map.jsonl', result.documentMap.map(record => JSON.stringify(record)).join('\n') + (result.documentMap.length ? '\n' : '')]]);
  const staged = [];
  try {
    for (const [name, content] of outputs) {
      const target = join(root, name);
      if (existsSync(target)) requireThat(lstatSync(target).isFile(), `Generated output must be a regular file: ${name}`);
      const temporary = join(root, `.${basename(name)}.${randomUUID()}.tmp`);
      writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
      staged.push({ temporary, target });
    }
    for (const { temporary, target } of staged) renameSync(temporary, target);
  } finally {
    for (const { temporary } of staged) if (existsSync(temporary)) unlinkSync(temporary);
  }
  return { ok: true, document: join(root, 'document.md'), document_map: join(root, 'document-map.jsonl'),
    paragraphs: new Set(result.documentMap.flatMap(record => record.paragraph_refs?.map(ref => ref.paragraph_id) ?? [])).size,
    mapped_records: result.documentMap.length, requires_integrated_validation: true };
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log('Usage: node render-document.mjs RUN_DIRECTORY\nAssemble narrative.json and preserved evidence without modifying raw sources; run integrated validation before delivery.'); return; }
  try {
    requireThat(args.length === 1, 'Usage: node render-document.mjs RUN_DIRECTORY');
    console.log(JSON.stringify(renderRun(args[0]), null, 2));
  } catch (error) { console.error(JSON.stringify({ ok: false, errors: [error.message] }, null, 2)); process.exitCode = 2; }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
