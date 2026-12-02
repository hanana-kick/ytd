import test from 'node:test';
import assert from 'node:assert/strict';
import { narrativeStyleErrors, publicationPlan, verifyPublicationReadback } from '../skills/ytd/scripts/lib/archive-policy.mjs';

const sample = [
  '> **원본 영상:** 원본', '> **완료 판정:** `partial` (source limitation)', '## 글 기록', '### 인사와 출발',
  '<!-- ytd:paragraph p-1 -->\n두 사람이 인사를 나눈다.\n<!-- /ytd:paragraph p-1 -->', '## 증적',
  '### 원본 메타데이터와 설명', '- **Title:** example', '### 질문하기(Ask) 상태 기록',
  '### 직접 관찰·시청각 증적 및 검증 결과', '#### video_frame `00:01:00` (frame-1)',
  '````txt\nraw ``` text\nwith newline\n````', '### 원문 자막 (시각·원문 전체 2건)',
  '#### 원문 자막 `00:00:00–00:10:00` (2건)', '```txt\n[00:00:01] (cap-1) おはよう😀\n[00:00:03] (cap-2) おはよう😀\n```'
].join('\n\n') + '\n';
const snapshot = plan => ({ destination: 'synthetic-page', complete: true, plan_sha256: plan.plan_sha256, blocks: plan.blocks.map((block, i) => ({ ...block, remote_id: `read-${i}` })) });
const verify = (plan, readback) => verifyPublicationReadback(plan, readback, 'synthetic-page');

test('detect impossible narrative clock but preserve quotations and source code', () => {
  assert.equal(narrativeStyleErrors('165시 58분경 장면이 끝난다.').length, 1);
  assert.equal(narrativeStyleErrors('69시 15분, 137시 46분').length, 2);
  assert.deepEqual(narrativeStyleErrors('02:45:58에 인사한다. "25시 30분까지"라고 말한다.\n```txt\n165시 58분\n```'), []);
});
test('plans native H4 fallback and keeps actual raw code including repeated cues and surrogate pairs', () => {
  const plan = publicationPlan(sample, { profile: 'native-h3', codeLimit: 11, batchSize: 3 });
  assert.ok(plan.blocks.every(b => b.level !== 4));
  assert.ok(plan.blocks.some(b => b.type === 'paragraph' && b.text.startsWith('**원문 자막 `')));
  const captionHeading = plan.blocks.findIndex(b => b.type === 'heading' && b.text.startsWith('원문 자막 ('));
  assert.equal(plan.blocks.slice(captionHeading + 2).map(b => b.text).join(''), '[00:00:01] (cap-1) おはよう😀\n[00:00:03] (cap-2) おはよう😀');
  assert.ok(plan.blocks.filter(b => b.type === 'code').every(b => !/[\uD800-\uDBFF]$/.test(b.text)));
  assert.ok(plan.batches.every(b => b.end - b.start <= 3));
  assert.equal(verify(plan, snapshot(plan)).ok, true);
});
test('missing captions, truncation, duplicates, reordering and wrong native block kinds fail', () => {
  const plan = publicationPlan(sample);
  const mutate = [r => { r.blocks.pop(); }, r => { r.blocks.at(-1).text = '원문 전송 실패'; }, r => { r.blocks[1].remote_id = r.blocks[0].remote_id; }, r => { [r.blocks[0], r.blocks[1]] = [r.blocks[1], r.blocks[0]]; }, r => { r.blocks[0].type = 'paragraph'; }, r => { r.complete = false; }, r => { r.destination = 'wrong'; }, r => { r.plan_sha256 = 'stale'; }, r => { r.blocks.at(-1).text = r.blocks.at(-1).text.slice(0, 10) + '…(+3128 chars)'; }];
  for (const change of mutate) { const r = snapshot(plan); change(r); assert.equal(verify(plan, r).ok, false); }
});
test('reject added H1 and unclosed evidence fence', () => {
  assert.throws(() => publicationPlan('# Analysis\n' + sample), /heading level/);
  assert.throws(() => publicationPlan(sample + '```txt\nunfinished'), /Unclosed/);
});
test('5 hour scale: 18,000 exact captions survive transport splitting', () => {
  const rows = Array.from({ length: 18000 }, (_, i) => `[${String(Math.floor(i/3600)).padStart(2,'0')}:${String(Math.floor(i/60)%60).padStart(2,'0')}:${String(i%60).padStart(2,'0')}] (cap-${i}) 原文😀`).join('\n');
  const plan = publicationPlan('## 증적\n### 원문 자막 (시각·원문 전체 18,000건)\n```txt\n' + rows + '\n```\n', { profile: 'native-h3' });
  assert.equal(plan.blocks.filter(b => b.type === 'code').map(b => b.text).join(''), rows);
  assert.equal(verify(plan, snapshot(plan)).ok, true);
});
