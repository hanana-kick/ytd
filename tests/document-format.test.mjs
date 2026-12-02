import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocument } from '../skills/ytd/scripts/check-document.mjs';

function fixture() {
  const video='DEMO0000001', D=620000;
  const metadata={video_id:video,duration_ms:D,description:'Synthetic description.\nSecond line.'};
  const captions=[{id:'cap-00001',start_ms:1000,text:'原文です。'},{id:'cap-00002',start_ms:599999,text:'繰り返し'},{id:'cap-00003',start_ms:600000,text:'繰り返し\n二行目'}];
  const evidence=[{id:'ask-1',kind:'ask_response',start_ms:0,end_ms:600000,result:'response',input_verified:true,prompt:'Question?\nSecond line.'}];
  const document=[
    '> **원본 영상:** [Synthetic demo](https://www.youtube.com/watch?v='+video+') (`'+video+'`) · 채널: Demo · 게시일: 2026-01-01 · 길이: 10분 20초','',
    '> **완료 판정:** `partial` (합성 데이터로 서식만 검사하며 원본 영상은 확인하지 않았다.)','',
    '## 글 기록','','### 첫 번째 설명과 이어지는 발언','','설명자는 예시 문구를 읽는다. 자막에는 "원문입니다"라는 문장이 표시된다.','','### 같은 발언의 반복','','이어서 같은 문구를 다시 말하는 자막이 나타난다. 두 번째 자막은 두 줄로 이어진다.','','## 증적','','### 원본 메타데이터와 설명','',
    '- **Video ID:** `'+video+'`','- **Canonical URL:** [https://www.youtube.com/watch?v='+video+'](https://www.youtube.com/watch?v='+video+')','- **Source URL:** [https://www.youtube.com/watch?v='+video+'](https://www.youtube.com/watch?v='+video+')','- **Title:** Synthetic demo','- **Channel:** Demo','- **Upload Date:** 20260101','- **Duration:** `620s` (`00:10:20`)','- **Caption Track:** `ja-orig` (총 `3`개 구간)','','```txt','Synthetic description.','Second line.','```','',
    '### 질문하기(Ask) 상태 기록','','- **총 기본 청크 수:** 2개 (600초 윈도우, 120초 중첩)','- **실제 제출 / 유효 응답:** 1개 / 1개','- **미수행 사유:** 두 번째 청크 사용량 제한','','#### 질문하기 `00:00:00–00:10:00` (ask-1)','','**상태:** `response` · 입력 검증: 성공','','**실제 제출 질문:**','','```txt','Question?','Second line.','```','','**응답 원문:**','','```txt','Synthetic response.','## 증적','```','',
    '### 직접 관찰·시청각 증적 및 검증 결과','','- **직접 영상/음성 관찰:** `unavailable`','- **미확인 범주:** 영상·음성','- **주요 미확인 항목:** 화면','- **구조 판정:** `partial`','','### 원문 자막 (시각·원문 전체 3건)','','#### 원문 자막 `00:00:00–00:10:00` (2건)','','```txt','[00:00:01] (cap-00001) 原文です。','[00:09:59] (cap-00002) 繰り返し','```','','#### 원문 자막 `00:10:00–00:10:20` (1건)','','```txt','[00:10:00] (cap-00003) 繰り返し','  二行目','```',''
  ].join('\n');
  return {document,metadata,captions,evidence};
}

function formatCases(){
  return [
    ['complete reference-shaped synthetic document',true,d=>{}],
    ['reject H1 before source quotes',false,d=>{d.document='# 제목\n\n'+d.document}],
    ['reject changed H2',false,d=>{d.document=d.document.replace('## 글 기록','## 요약')}],
    ['reject swapped evidence section',false,d=>{d.document=d.document.replace('### 질문하기(Ask) 상태 기록','### 검증 결과')}],
    ['reject extra H2',false,d=>{d.document=d.document.replace('## 글 기록','## 소개\n\n## 글 기록')}],
    ['reject timestamped scene title',false,d=>{d.document=d.document.replace('### 첫 번째 설명과 이어지는 발언','### 00:00:00–00:10:00')}],
    ['reject list instead of prose',false,d=>{d.document=d.document.replace('설명자는 예시','- 설명자는 예시')}],
    ['reject empty scene',false,d=>{d.document=d.document.replace(/설명자는 예시 문구를 읽는다\..+\n/,'')}],
    ['reject wrong source ID',false,d=>{d.metadata.video_id='DIFFERENT01'}],
    ['reject wrong description',false,d=>{d.document=d.document.replace('Synthetic description.','Edited description.')}],
    ['reject wrong caption total',false,d=>{d.document=d.document.replace('전체 3건','전체 2건')}],
    ['reject overlapping caption bin',false,d=>{d.document=d.document.replace('원문 자막 `00:10:00–00:10:20`','원문 자막 `00:08:00–00:10:20`')}],
    ['reject incorrect per-bin count',false,d=>{d.document=d.document.replace('(2건)','(3건)')}],
    ['reject changed original caption',false,d=>{d.document=d.document.replace('原文です。','原文。')}],
    ['reject lost multiline caption',false,d=>{d.document=d.document.replace('\n  二行目','')}],
    ['reject duplicate caption ID',false,d=>{d.captions[1].id=d.captions[0].id}],
    ['reject missing repeated caption',false,d=>{d.document=d.document.replace('[00:09:59] (cap-00002) 繰り返し\n','')}],
    ['reject wrong Ask count',false,d=>{d.document=d.document.replace('1개 / 1개','2개 / 2개')}],
    ['reject edited prompt',false,d=>{d.document=d.document.replace('Question?','Different?')}],
    ['reject missing reply',false,d=>{d.document=d.document.replace('Synthetic response.\n## 증적','')}],
    ['reject material after final raw caption',false,d=>{d.document+='\n완료했습니다.\n'}],
    ['accept CRLF',true,d=>{d.document=d.document.replace(/\n/g,'\r\n')}],
    ['accept explicit zero-caption and zero-Ask partial run',true,d=>{
      d.captions=[];d.evidence=[];
      d.document=d.document.replace('총 `3`개 구간','총 `0`개 구간').replace('1개 / 1개','0개 / 0개').replace(/#### 질문하기 `[\s\S]*?(?=### 직접 관찰)/,'').replace(/### 원문 자막 \(시각·원문 전체 3건\)[\s\S]*$/,'### 원문 자막 (시각·원문 전체 0건)\n\n원문 자막 미확보: 접근 불가.\n');
    }],
    ['accept a zero-count intermediate group without inventing captions',true,d=>{
      d.captions=d.captions.filter(c=>c.start_ms>=600000);
      d.document=d.document.replace('총 `3`개 구간','총 `1`개 구간').replace('전체 3건','전체 1건').replace('원문 자막 `00:00:00–00:10:00` (2건)','원문 자막 `00:00:00–00:10:00` (0건)').replace(/```txt\n\[00:00:01\][\s\S]*?```/,'해당 구간 수집 자막 없음: 자막 미확보.');
    }]
  ];
}

for (const [name, expected, mutate] of formatCases()) {
  test(name, () => {
    const d = fixture();
    mutate(d);
    const result = checkDocument(d.document, d.metadata, d.captions, d.evidence);
    assert.equal(result.format_ok, expected, JSON.stringify(result));
    assert.equal(result.structural_only, true);
    assert.equal(result.source_recall, 'unknown');
  });
}

test('checks displayed title, channel, input validity and supplied session exactly', () => {
  const d = fixture(); d.metadata.title = 'Synthetic demo'; d.metadata.channel = 'Demo';
  const check = () => checkDocument(d.document, d.metadata, d.captions, d.evidence);
  assert.equal(check().format_ok, true);
  d.metadata.title = 'Another title'; assert.match(check().errors.join('\n'), /title/);
  d.metadata.title = 'Synthetic demo'; d.metadata.channel = 'Another channel'; assert.match(check().errors.join('\n'), /channel/i);
  d.metadata.channel = 'Demo'; d.evidence[0].input_verified = false;
  assert.match(check().errors.join('\n'), /input validity/);
  d.evidence[0].input_verified = true; d.evidence[0].session_id = 'actual-session';
  assert.match(check().errors.join('\n'), /session/);
  d.document = d.document.replace('`response` · 입력 검증:', '`response` · 세션: actual-session · 입력 검증:');
  assert.equal(check().format_ok, true);
});

test('unknown actual range and explicit no_access absence remain diagnostic', () => {
  const d = fixture(), e = d.evidence[0];
  Object.assign(e, { start_ms: null, end_ms: null, requested_start_ms: 0, requested_end_ms: 600000, input_verified: false, result: 'no_access' });
  d.document = d.document.replace('1개 / 1개', '1개 / 0개').replace('질문하기 `00:00:00–00:10:00`', '질문하기 `범위 미확인`')
    .replace('`response` · 입력 검증: 성공', '`no_access` · 입력 검증: 실패')
    .replace('```txt\nSynthetic response.\n## 증적\n```', '응답 미확보: 접근 제한 화면만 확인했다.');
  const check = () => checkDocument(d.document, d.metadata, d.captions, d.evidence);
  assert.equal(check().format_ok, true, JSON.stringify(check().errors));
  d.document = d.document.replace('범위 미확인', '00:00:00–00:10:00');
  assert.equal(check().format_ok, false);
  d.document = d.document.replace('00:00:00–00:10:00` (ask-1)', '범위 미확인` (ask-1)');
  d.document = d.document.replace('응답 미확보: 접근 제한 화면만 확인했다.', '응답 미확보: ');
  assert.equal(check().format_ok, false);
});
