import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderDocument, renderRun, readRenderData, safeArtifactPath } from '../skills/ytd/scripts/render-document.mjs';
import { checkDocument } from '../skills/ytd/scripts/check-document.mjs';

function fixture() {
  const metadata = { video_id: 'DEMO0000001', title: '합성 서식 시험', channel: 'Test', upload_date: '20261202',
    source_url: 'https://youtu.be/DEMO0000001', duration_ms: 1200001, description: 'Description.\n```\n## Raw heading\n',
    caption_track: { id: 'ja-original', language: 'ja', type: 'automatic' } };
  const captions = [
    { id: 'cap-00001', start_ms: 500, end_ms: 1000, text: '原文。\n二行目' },
    { id: 'cap-00002', start_ms: 599999, end_ms: 601000, text: '反復' },
    { id: 'cap-00003', start_ms: 1200000, end_ms: null, text: '反復\n````\n# source heading' },
  ];
  const timeline = captions.map((c, i) => ({ id: `t-${i + 1}`, origin: 'caption', verification_status: 'unverified',
    assertion_kind: 'caption_text', type: 'dialogue', content: c.text, caption_ids: [c.id], source_ids: [c.id] }));
  const evidence = [
    ...captions.map(c => ({ ...c, kind: 'caption', artifact: `captions.jsonl#${c.id}` })),
    { id: 'ask-00001', kind: 'ask_response', artifact: 'evidence/ask-00001.json', start_ms: 0, end_ms: 600000,
      prompt: 'Actual question?\n```\n# a question', session_id: 'session-1', input_verified: true, result: 'response' },
    { id: 'frame-00001', kind: 'video_frame', artifact: 'evidence/frame.png', start_ms: 1000, end_ms: 1000 },
    { id: 'obs-00001', kind: 'video_interval', artifact: 'evidence/observation.txt', start_ms: 0, end_ms: 1000 },
  ];
  const artifacts = new Map([
    ['captions.jsonl', captions.map(c => JSON.stringify(c)).join('\n') + '\n'],
    ['evidence/ask-00001.json', JSON.stringify({ prompt: evidence[3].prompt, reply: 'Original reply.\n````\n## 증적' })],
    ['evidence/frame.png', Buffer.from([137, 80, 78, 71])],
    ['evidence/observation.txt', 'Preserved observation.\n```\nEnd.\n'],
  ]);
  for (const c of captions) artifacts.set(`captions.jsonl#${c.id}`, artifacts.get('captions.jsonl'));
  const plan = { schema_version: '0.5.0', settings: { chunk_ms: 600000, overlap_ms: 120000, coverage_cell_ms: 60000 },
    windows: [{ id: 'w-00001', start_ms: 0, end_ms: 600000, primary_ask_status: 'responded', primary_ask_attempts: 1 },
      { id: 'w-00002', start_ms: 480000, end_ms: 1080000, primary_ask_status: 'skipped_quota', primary_ask_attempts: 0 },
      { id: 'w-00003', start_ms: 960000, end_ms: 1200001, primary_ask_status: 'skipped_quota', primary_ask_attempts: 0 }],
    ask_disabled_reason: '사용량 제한' };
  const narrative = { schema_version: '0.5.0', scenes: [{ id: 'scene-1', title: '반복되는 문구', paragraphs: [
    { id: 'p-1', text: '자막에는 “원문”과 두 번째 줄이 나타난다. 자막의 “반복”이 두 번 표시된다.', timeline_ids: timeline.map(t => t.id) },
  ] }] };
  return { metadata, captions, timeline, evidence, plan, narrative, artifacts, validation: null };
}

function writeFixture(t, data = fixture()) {
  const dir = mkdtempSync(join(tmpdir(), 'ytd-render-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'evidence'));
  for (const [name, value] of data.artifacts) if (!name.includes('#')) writeFileSync(join(dir, name), value);
  for (const name of ['metadata', 'plan', 'narrative']) writeFileSync(join(dir, `${name}.json`), JSON.stringify(data[name]));
  for (const name of ['captions', 'timeline', 'evidence']) writeFileSync(join(dir, `${name}.jsonl`), data[name].map(row => JSON.stringify(row)).join('\n') + '\n');
  if (data.validation) writeFileSync(join(dir, 'validation.json'), JSON.stringify(data.validation));
  return dir;
}

test('assembles exact source evidence, disjoint bins and paragraph mappings deterministically', () => {
  const data = fixture(), first = renderDocument(data), second = renderDocument(data);
  assert.deepEqual(first, second);
  const format = checkDocument(first.document, data.metadata, data.captions, data.evidence);
  assert.equal(format.format_ok, true, JSON.stringify(format.errors));
  assert.match(first.document, /원문 자막 `00:10:00–00:20:00` \(0건\)/);
  assert.match(first.document, /원문 자막 `00:20:00–00:20:00\.001` \(1건\)/);
  assert.match(first.document, /\[00:20:00\] \(cap-00003\) 反復\n  ````\n  # source heading/);
  assert.equal(first.document.match(/\(cap-00002\)/g).length, 1);
  assert.match(first.document, /`````txt\nOriginal reply\.\n````\n## 증적\n`````/);
  assert.match(first.document, /Preserved observation\.\n```\nEnd\.\n/);
  assert.match(first.document, /<!-- ytd:paragraph p-1 -->/);
  assert.match(first.document, /<!-- \/ytd:paragraph p-1 -->/);
  assert.deepEqual(first.documentMap[0].paragraph_ids, ['p-1']);
  assert.deepEqual(first.documentMap[0].section_anchors, ['paragraph:p-1']);
  assert.match(first.documentMap[0].paragraph_refs[0].text_sha256, /^[a-f0-9]{64}$/);
});

test('links retained media beside its unchanged observation log without duplicate links', () => {
  const data = fixture(), observation = data.evidence.find(entry => entry.id === 'obs-00001');
  observation.media_artifact = 'evidence/clip.mp4';
  data.artifacts.set(observation.media_artifact, Buffer.from([0, 0, 0, 24]));
  const { document } = renderDocument(data);
  const logLink = '[evidence/observation.txt](evidence/observation.txt)';
  assert.ok(document.includes(logLink + ' · [evidence/clip.mp4](evidence/clip.mp4)'));
  assert.ok(document.includes(data.artifacts.get(observation.artifact)));
  assert.equal(checkDocument(document, data.metadata, data.captions, data.evidence).format_ok, true);
  observation.media_artifact = observation.artifact;
  assert.equal(renderDocument(data).document.split(logLink).length - 1, 1);
});

test('source text is inert even with Markdown controls and metacharacters', () => {
  const data = fixture();
  data.metadata.title = '](' + 'javascript:alert(1))\n## Injected <script>&';
  data.metadata.channel = '```\n## Channel';
  data.metadata.source_url = 'https://example.test/video(a)';
  const { document } = renderDocument(data);
  assert.equal(document.split('\n').filter(line => line === '## Injected <script>&').length, 0);
  assert.match(document, /&lt;script&gt;&amp;/);
  assert.match(document, /\(https:\/\/example.test\/video%28a%29\)/);
  const result = checkDocument(document, data.metadata, data.captions, data.evidence);
  assert.equal(result.format_ok, true, JSON.stringify(result.errors));
});

test('retains the caption inventory proof without dumping every cue twice', () => {
  const data = fixture(), artifact = 'evidence/caption-track.json';
  data.evidence.push({ id: 'caption-track', kind: 'caption_track', artifact, complete: true,
    track_id: data.metadata.caption_track.id, start_ms: 0, end_ms: data.metadata.duration_ms });
  const normalized = JSON.stringify({ track_id: data.metadata.caption_track.id, complete: true, captions: data.captions });
  data.artifacts.set(artifact, normalized);
  const { document } = renderDocument(data);
  assert.ok(document.includes('(evidence/caption-track.json)'));
  assert.ok(!document.includes(normalized));
  assert.ok(!document.includes('#### caption\\_track'));
  for (const caption of data.captions) assert.equal(document.split(`(${caption.id})`).length - 1, 1);
  assert.equal(checkDocument(document, data.metadata, data.captions, data.evidence).format_ok, true);
});

test('blocked unknown-duration source produces explicit absence, no invented bins or source content', () => {
  const data = fixture();
  data.metadata.duration_ms = null; data.metadata.description = null;
  data.metadata.duration_reason = '영상 및 자막에 접근하지 못했다.';
  data.captions = []; data.evidence = []; data.timeline = []; data.plan.windows = []; data.narrative.scenes = [];
  data.validation = { status: 'blocked', reason: '영상 및 자막에 접근하지 못했다.' };
  const result = renderDocument(data);
  assert.match(result.document, /`blocked` \(영상 및 자막에 접근하지 못했다\.\)/);
  assert.match(result.document, /### 기록 불가/);
  assert.match(result.document, /원문 설명|원본 설명 미확보/);
  assert.match(result.document, /원문 자막 \(시각·원문 전체 0건\)/);
  assert.doesNotMatch(result.document, /#### 원문 자막/);
  assert.equal(checkDocument(result.document, data.metadata, data.captions, data.evidence).format_ok, true);
});

test('does not silently lose supported records or render unverified Ask claims', () => {
  const data = fixture();
  data.narrative.scenes[0].paragraphs[0].timeline_ids.pop();
  assert.throws(() => renderDocument(data), /t-3 has no narrative/);
  data.narrative.scenes[0].paragraphs[0].timeline_ids.push('t-3');
  data.timeline.push({ id: 'uncertain-1', origin: 'ask', verification_status: 'unverified', type: 'visual',
    content: 'An unsupported candidate.', source_ids: ['ask-00001'], caption_ids: [], start_ms: null, end_ms: null });
  const result = renderDocument(data);
  assert.equal(result.documentMap.at(-1).disposition, 'uncertainty');
  assert.equal(result.document.split('## 증적')[0].includes('An unsupported candidate.'), false);
  assert.match(result.document, /<!-- ytd:uncertainty uncertain-1 -->/);
  data.narrative.scenes[0].paragraphs[0].timeline_ids.push('uncertain-1');
  assert.throws(() => renderDocument(data), /Unsupported timeline record/);
});

test('requires declared successful semantic/source checks to claim completed scope', () => {
  const data = fixture();
  data.validation = { status: 'verified-within-scope', ok: true, document_format: 'passed' };
  assert.throws(() => renderDocument(data), /semantic\/source review/);
  data.validation.semantic_review = 'passed'; data.validation.source_review = 'complete';
  assert.match(renderDocument(data).document, /`verified-within-scope`/);
});

test('rejects altered Ask prompt, missing source artifact and unknown caption duration', () => {
  const data = fixture();
  data.artifacts.set('evidence/ask-00001.json', JSON.stringify({ prompt: 'Different', reply: 'Still a reply.' }));
  assert.throws(() => renderDocument(data), /prompt mismatch/);
  data.artifacts.delete('evidence/ask-00001.json');
  assert.throws(() => renderDocument(data), /Missing preserved artifact/);
  const unknown = fixture(); unknown.metadata.duration_ms = null;
  unknown.metadata.duration_reason = '영상 길이 미확인';
  assert.throws(() => renderDocument(unknown), /without a known duration/);
});

test('retains explicit missing reply and failed readback without fabricating scope', () => {
  const data = fixture(), ask = data.evidence.find(e => e.kind === 'ask_response');
  ask.input_verified = false; ask.result = 'error'; ask.start_ms = null; ask.end_ms = null;
  ask.requested_start_ms = 0; ask.requested_end_ms = 600000;
  ask.notes = '입력 손상으로 범위를 확인하지 못했고 응답을 확보하지 못했다.';
  data.artifacts.set(ask.artifact, JSON.stringify({ prompt: ask.prompt, reply: null }));
  const { document } = renderDocument(data);
  assert.match(document, /질문하기 `범위 미확인` \(ask-00001\)/);
  assert.match(document, /입력 검증: 실패/);
  assert.match(document, /응답 미확보: 입력 손상/);
  assert.match(document, /실제 제출 \/ 유효 응답:\*\* 1개 \/ 0개/);
});

test('rejects hidden markers, duplicate paragraph IDs, structural prose injection and absent gap notice', () => {
  const data = fixture(), p = data.narrative.scenes[0].paragraphs[0];
  p.text += '\n<!-- ytd:paragraph other -->';
  assert.throws(() => renderDocument(data), /hidden HTML markers/);
  p.text = '## fake section';
  assert.throws(() => renderDocument(data), /contains a heading/);
  p.text = '정상 문단이다.';
  data.narrative.scenes[0].paragraphs.push({ ...p });
  assert.throws(() => renderDocument(data), /duplicate paragraph ID/);
  data.narrative.scenes[0].paragraphs.pop();
  data.timeline.push({ id: 'gap-1', type: 'gap', origin: 'gap', verification_status: 'unavailable', caption_ids: [] });
  assert.throws(() => renderDocument(data), /gap-1 has no narrative/);
});

test('filesystem assembly is repeatable, validates fragment IDs, and leaves raw inputs unchanged', t => {
  const data = fixture(), dir = writeFixture(t, data);
  const raw = readFileSync(join(dir, 'captions.jsonl'));
  renderRun(dir);
  const before = readFileSync(join(dir, 'document.md'));
  renderRun(dir);
  assert.deepEqual(readFileSync(join(dir, 'document.md')), before);
  assert.deepEqual(readFileSync(join(dir, 'captions.jsonl')), raw);
  data.evidence[0].artifact = 'captions.jsonl#missing';
  writeFileSync(join(dir, 'evidence.jsonl'), data.evidence.map(row => JSON.stringify(row)).join('\n'));
  assert.throws(() => renderRun(dir), /exactly one record/);
  assert.deepEqual(readFileSync(join(dir, 'document.md')), before);
});

test('rejects traversal and symlink escape instead of reading unrelated source files', t => {
  const data = fixture(), dir = writeFixture(t, data);
  assert.throws(() => safeArtifactPath(dir, '../outside.txt'), /Unsafe artifact path/);
  assert.throws(() => safeArtifactPath(dir, '/etc/passwd'), /Unsafe artifact path/);
  assert.throws(() => safeArtifactPath(dir, 'https://example.test/secret'), /Unsafe artifact path/);
  symlinkSync('/etc/passwd', join(dir, 'evidence', 'escaped.txt'));
  data.evidence[0].artifact = 'evidence/escaped.txt';
  writeFileSync(join(dir, 'evidence.jsonl'), data.evidence.map(row => JSON.stringify(row)).join('\n'));
  assert.throws(() => readRenderData(dir), /escapes run directory|not a regular run file/);
});

test('CLI succeeds for a preserved run and fails without overwriting output on missing evidence', t => {
  const dir = writeFixture(t), script = fileURLToPath(new URL('../skills/ytd/scripts/render-document.mjs', import.meta.url));
  const success = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  assert.equal(success.status, 0, success.stderr);
  assert.equal(JSON.parse(success.stdout).requires_integrated_validation, true);
  const before = readFileSync(join(dir, 'document.md'));
  rmSync(join(dir, 'evidence', 'frame.png'));
  const failed = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  assert.equal(failed.status, 2);
  assert.equal(JSON.parse(failed.stderr).ok, false);
  assert.deepEqual(readFileSync(join(dir, 'document.md')), before);
});

test('separate reply exports cannot bypass captured prompt, validity, or session checks', () => {
  const data = fixture(), ask = data.evidence.find(e => e.kind === 'ask_response');
  ask.reply_artifact = 'evidence/reply.txt'; data.artifacts.set(ask.reply_artifact, 'Captured reply.');
  data.artifacts.set(ask.artifact, JSON.stringify({ prompt: 'Altered', reply: null }));
  assert.throws(() => renderDocument(data), /prompt mismatch/);
  for (const [field, value] of [['session_id', 'wrong-session'], ['input_verified', false], ['result', 'error']]) {
    data.artifacts.set(ask.artifact, JSON.stringify({ prompt: ask.prompt, reply: null, [field]: value }));
    assert.throws(() => renderDocument(data), new RegExp(field+' mismatch'));
  }
  data.artifacts.set(ask.artifact, JSON.stringify({ prompt: ask.prompt.replace(/\n/g,'\r\n'), reply: null, session_id: ask.session_id, input_verified: true }));
  assert.match(renderDocument(data).document, /Captured reply\./);
});

test('unknown duration cannot silently render timed sources or a nonblocked completion', () => {
  const data = fixture(); data.metadata.duration_ms = null;
  assert.throws(() => renderDocument(data), /duration reason/);
  data.metadata.duration_reason = 'Source is inaccessible.';
  assert.throws(() => renderDocument(data), /timed sources/);
  data.captions = []; data.evidence = []; data.timeline = []; data.plan.windows = []; data.narrative.scenes = [];
  data.validation = { status: 'partial', reason: data.metadata.duration_reason };
  assert.throws(() => renderDocument(data), /remain blocked/);
});
