#!/usr/bin/env node
// Strict YTD document-shape and collected caption/prompt checks, not a semantic verifier.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseJSONL } from './check-timeline.mjs';
import { escapeMarkdown } from './render-document.mjs';

export function checkDocument(document, metadata, captions, evidence) {
  const errors = [];
  const fail = (message) => errors.push(message);
  const need = (value, message) => { if (!value) fail(message); };
  const normalize = (s) => s.replace(/\r\n?/g, '\n');
  const count = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const clock = (ms, fractional = false) => {
    const n = Math.floor(ms / 1000), p = (v) => String(v).padStart(2, '0');
    return `${p(Math.floor(n / 3600))}:${p(Math.floor(n / 60) % 60)}:${p(n % 60)}${fractional && ms % 1000 ? '.' + String(ms % 1000).padStart(3, '0') : ''}`;
  };
  const tokens = [];
  const lines = normalize(document.replace(/^\uFEFF/, '')).split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      const close = line.match(/^(`{3,})[ \t]*$/);
      if (close && close[1].length >= fence.size) {
        tokens.push({type:'code', language:fence.language, text:fence.lines.join('\n'), line:fence.line});
        fence = null;
      } else fence.lines.push(line);
      continue;
    }
    const open = line.match(/^(`{3,})([^`\s]*)[ \t]*$/);
    if (open) { fence = {size:open[1].length,language:open[2],lines:[],line:i+1}; continue; }
    if (!line.trim()) continue;
    const heading = line.match(/^(#{1,6}) (.+)$/);
    tokens.push(heading ? {type:'heading',level:heading[1].length,text:heading[2],line:i+1} : {type:'line',text:line,line:i+1});
  }
  if (fence) fail(`Unclosed code fence at line ${fence.line}`);
  const result = (extra = {}) => ({format_ok:errors.length===0,structural_only:true,source_recall:'unknown',errors,...extra});
  const h2 = tokens.map((t,i)=>[t,i]).filter(([t])=>t.type==='heading'&&t.level===2);
  if (h2.length !== 2 || h2[0][0].text !== '글 기록' || h2[1][0].text !== '증적') {
    fail('Required H2 sequence: 글 기록 → 증적, with no extra H2 headings'); return result();
  }
  const begin = h2[0][1], end = h2[1][1], preface = tokens.slice(0,begin);
  need(preface.length===2 && preface.every(t=>t.type==='line'), 'Exactly two introductory blockquotes are required; no H1, frontmatter, or introductory essay');
  const source = preface[0]?.text??'', status = preface[1]?.text??'';
  need(/^> \*\*원본 영상:\*\* \[.+\]\(.+\) \(`[^`]+`\) · 채널: .+ · 게시일: .+ · 길이: .+$/.test(source), 'Invalid 원본 영상 blockquote');
  need(/^> \*\*완료 판정:\*\* `(verified-within-scope|partial|blocked)` \(.+\)$/.test(status), 'Invalid 완료 판정 blockquote (include reason)');
  const video = metadata?.video_id, D = metadata?.duration_ms;
  need(typeof video==='string' && !!video && source.includes('(`'+video+'`)'), 'Source video ID does not match metadata');
  const canonical = typeof video==='string' ? 'https://www.youtube.com/watch?v='+video : '';
  need(canonical && source.includes(']('+canonical+')'), 'Source link must match canonical YouTube watch URL');
  if (typeof metadata?.title === 'string') need(source.startsWith('> **원본 영상:** ['+escapeMarkdown(metadata.title)+']('+canonical+')'), 'Source title does not match metadata');
  if (typeof metadata?.channel === 'string') need(source.includes(' · 채널: '+escapeMarkdown(metadata.channel)+' · 게시일: '), 'Source channel does not match metadata');
  const narrative = tokens.slice(begin+1,end);
  let scene = null, hasProse = false, sceneCount = 0;
  const closeScene = () => { if(scene && !hasProse)fail(`Scene requires prose: ${scene}`); };
  for (const t of narrative) {
    if (t.type==='heading') {
      closeScene(); hasProse=false;
      need(t.level===3, `Narrative uses H3 scene titles only (line ${t.line})`);
      need(!/^(?:\[\d|\d{1,3}:\d{2}|청크\s*\d|chunk\s*\d)/i.test(t.text), `Do not title scenes by time/chunk (line ${t.line})`);
      scene=t.text; sceneCount++;
    } else if (t.type==='line') {
      need(!!scene, `Narrative must begin with an H3 scene title (line ${t.line})`);
      need(!/^\s*(?:[-+*]\s|\d+[.)]\s|\||-{3,}$|\[\d{1,3}:\d{2}:\d{2}(?:\.\d+)?\])/.test(t.text), `Raw/list/table log in narrative (line ${t.line})`);
      if(!/^\s*>/.test(t.text))hasProse=true;
    } else {
      need(!!scene, `Source code must be inside a scene (line ${t.line})`);
      need(t.language!=='jsonl'&&!/^\[\d{2,}:\d{2}:\d{2}\] \([^)]+\)/m.test(t.text), `Raw record dump in narrative (line ${t.line})`);
    }
  }
  closeScene();
  need(sceneCount>0,'Missing narrative scene');
  if (!Array.isArray(captions) || !Array.isArray(evidence)) { fail('captions and evidence must be JSONL arrays'); return result(); }
  const total = captions.length;
  const expectedHeadings = ['원본 메타데이터와 설명','질문하기(Ask) 상태 기록','직접 관찰·시청각 증적 및 검증 결과',`원문 자막 (시각·원문 전체 ${count(total)}건)`];
  const appendix = tokens.slice(end+1);
  const h3 = appendix.map((t,i)=>[t,i]).filter(([t])=>t.type==='heading'&&t.level===3);
  if(h3.length!==4 || h3.some(([t],i)=>t.text!==expectedHeadings[i]) || h3[0][1]!==0) {
    fail('Evidence H3 order/labels or total caption count do not match the required four sections');return result({scenes:sceneCount,captions:total});
  }
  const sections = h3.map(([,i],j)=>appendix.slice(i+1,h3[j+1]?.[1]??appendix.length));
  for(const t of appendix) if(t.type==='heading' && ![3,4].includes(t.level))fail(`Invalid evidence heading level at line ${t.line}`);
  const bullet = (label)=>'- **'+label+':** ';
  const labels = (section, names, label) => {
    for(let i=0;i<names.length;i++){
      const t=section[i];
      const prefix=bullet(names[i]);
      need(t?.type==='line'&&t.text.startsWith(prefix)&&!!t.text.slice(prefix.length).trim(),`${label}: missing or out-of-order field ${names[i]}`);
    }
  };
  const m=sections[0], mLabels=['Video ID','Canonical URL','Source URL','Title','Channel','Upload Date','Duration','Caption Track'];
  labels(m,mLabels,'Metadata');
  need(m[0]?.text===bullet('Video ID')+'`'+video+'`','Metadata video ID mismatch');
  need(m[1]?.text===bullet('Canonical URL')+'['+canonical+']('+canonical+')','Metadata canonical URL mismatch');
  if (typeof metadata?.title === 'string') need(m[3]?.text===bullet('Title')+escapeMarkdown(metadata.title),'Metadata title mismatch');
  if (typeof metadata?.channel === 'string') need(m[4]?.text===bullet('Channel')+escapeMarkdown(metadata.channel),'Metadata channel mismatch');
  const durationKnown=Number.isSafeInteger(D)&&D>0;
  need(durationKnown || D===null, 'Positive integer or explicit null metadata.duration_ms required');
  if(D===null){
    need(typeof(metadata.duration_reason??metadata.duration_unknown_reason??metadata.blocker)==='string'
      &&!!(metadata.duration_reason??metadata.duration_unknown_reason??metadata.blocker).trim(),'Unknown duration requires a concrete duration reason');
    need(total===0&&!evidence.some(e=>e?.kind==='ask_response'||e?.start_ms!=null||e?.end_ms!=null),'Unknown duration cannot display timed evidence or captions');
    need(/^> \*\*완료 판정:\*\* `blocked` /.test(status),'Unknown duration must remain blocked');
    need(source.endsWith(' · 길이: 미확인')&&m[6]?.text===bullet('Duration')+'미확인','Unknown duration must be displayed without an invented source clock');
  }
  if(durationKnown)need(m[6]?.text.includes('(`'+clock(D,true)+'`)'),'Metadata duration does not match source clock');
  need(m[7]?.text.includes('총 `'+count(total)+'`개 구간'),'Caption Track count does not match captions.jsonl');
  const desc=m.slice(8);
  const sourceDescription=metadata?.description;
  if(typeof sourceDescription==='string'&&sourceDescription.length>0){
    need(desc.length===1&&desc[0]?.type==='code'&&desc[0]?.language==='txt'&&desc[0].text===normalize(sourceDescription),'Original description differs from metadata.description or is missing');
  }else{
    need(desc.length===1&&((desc[0]?.type==='code'&&desc[0]?.language==='txt')||(desc[0]?.type==='line'&&/^원본 설명 (?:미확보|없음)(?:[: (]|$)/.test(desc[0].text))), 'Provide original description as txt or explicitly record its absence/unavailability');
    if(sourceDescription===''&&desc[0]?.type==='code')need(desc[0].text==='','Empty original description must not contain invented text');
  }
  const asks=evidence.filter(e=>e?.kind==='ask_response'), a=sections[1];
  labels(a,['총 기본 청크 수','실제 제출 / 유효 응답','미수행 사유'],'Ask');
  const usable=asks.filter(e=>e.input_verified===true&&['response','truncated'].includes(e.result)).length;
  need(a[1]?.text===bullet('실제 제출 / 유효 응답')+`${count(asks.length)}개 / ${count(usable)}개`,'Ask submitted/valid response counts differ from evidence registry');
  let ai=3;
  for(const e of asks) {
    const h=a[ai++], info=a[ai++], qlabel=a[ai++], q=a[ai++], rlabel=a[ai++], reply=a[ai++];
    const hasRequested=e.requested_start_ms!==undefined||e.requested_end_ms!==undefined;
    const validRequested=Number.isSafeInteger(e.requested_start_ms)&&e.requested_start_ms>=0
      &&Number.isSafeInteger(e.requested_end_ms)&&e.requested_end_ms>e.requested_start_ms;
    const unknown=e.start_ms===null&&e.end_ms===null;
    const validActual=Number.isSafeInteger(e.start_ms)&&e.start_ms>=0&&Number.isSafeInteger(e.end_ms)&&e.end_ms>e.start_ms;
    need(unknown ? e.input_verified===false&&validRequested : validActual,`Ask ${e.id}: actual scope must be known or explicitly invalid with a preserved requested range`);
    if(hasRequested)need(validRequested,`Ask ${e.id}: invalid requested range`);
    const expected=`질문하기 \`${unknown?'범위 미확인':`${clock(e.start_ms,true)}–${clock(e.end_ms,true)}`}\` (${e.id})`;
    need(h?.type==='heading'&&h.level===4&&h.text===expected,`Missing/out-of-order Ask interaction ${e.id}`);
    need(info?.type==='line'&&info.text.startsWith('**상태:** `'+e.result+'`')&&info.text.includes('입력 검증:'),`Ask ${e.id}: missing state/input validity`);
    if(typeof e.input_verified==='boolean')need(info?.text.endsWith(' · 입력 검증: '+(e.input_verified?'성공':'실패')),`Ask ${e.id}: displayed input validity differs from registry`);
    if(typeof e.session_id==='string')need(info?.text.includes(' · 세션: '+escapeMarkdown(e.session_id)+' · 입력 검증:'),`Ask ${e.id}: displayed session differs from registry`);
    need(qlabel?.type==='line'&&qlabel.text==='**실제 제출 질문:**',`Ask ${e.id}: missing question label`);
    need(q?.type==='code'&&q.language==='txt'&&typeof e.prompt==='string'&&q.text===normalize(e.prompt),`Ask ${e.id}: submitted prompt differs from original registry`);
    need(rlabel?.type==='line'&&rlabel.text==='**응답 원문:**',`Ask ${e.id}: missing reply label`);
    need((reply?.type==='code'&&reply.language==='txt'&&!!reply.text.trim())||(['error','no_access'].includes(e.result)
      &&reply?.type==='line'&&reply.text.startsWith('응답 미확보: ')&&!!reply.text.slice('응답 미확보: '.length).trim()),`Ask ${e.id}: missing captured reply or explicit error/no_access reason`);
  }
  need(ai===a.length,'Unexpected Ask content; include unsent quota/access reasons in 미수행 사유, not invented interactions');
  labels(sections[2],['직접 영상/음성 관찰','미확인 범주','주요 미확인 항목','구조 판정'],'Observation/validation');
  const csec=sections[3], ids=new Set();
  const ordered=captions.map((c,i)=>({c,i}));
  for(const {c} of ordered){
    if(!c || typeof c.id!=='string'||!c.id||/[\s()]/.test(c.id)||ids.has(c.id)||!Number.isSafeInteger(c.start_ms)||c.start_ms<0||!durationKnown||c.start_ms>=D||typeof(c.text??c.original_text)!=='string')fail('Invalid/duplicate caption ID, source start, or text in captions.jsonl');
    else ids.add(c.id);
  }
  if(ids.size!==total)return result({scenes:sceneCount,captions:total});
  ordered.sort((a,b)=>a.c.start_ms-b.c.start_ms||a.i-b.i);
  let bins=0, cursor=0, ci=0;
  if(total===0){
    need(csec.length===1&&csec[0]?.type==='line'&&/^원문 자막 (?:미확보|없음): .+/.test(csec[0].text),'Zero-caption section must explain unavailable/empty source without invented rows');
  }else{
    for(let start=0;start<D;start+=600000){
      const stop=Math.min(start+600000,D), rows=[];
      while(ci<total&&ordered[ci].c.start_ms<stop){
        const c=ordered[ci++].c;
        rows.push(`[${clock(c.start_ms)}] (${c.id}) ${normalize(c.text??c.original_text).replace(/\n/g,'\n  ')}`);
      }
      const expected=`원문 자막 \`${clock(start,true)}–${clock(stop,true)}\` (${count(rows.length)}건)`;
      const h=csec[cursor++], block=csec[cursor++];
      need(h?.type==='heading'&&h.level===4&&h.text===expected,`Caption bin ${clock(start)}: wrong range/count/heading`);
      if(rows.length){
        need(block?.type==='code'&&block.language==='txt'&&block.text===rows.join('\n'),`Caption bin ${clock(start)}: original caption rows, IDs, order or text mismatch`);
      }else{
        need(block?.type==='line'&&/^해당 구간 수집 자막 없음: .+/.test(block.text),`Caption bin ${clock(start)}: zero rows require an explicit reason`);
      }
      bins++;
    }
    need(cursor===csec.length,'Unexpected material after/in caption bins; captions must be the final section');
  }
  return result({scenes:sceneCount,captions:total,caption_bins:bins,ask_interactions:asks.length});
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node check-document.mjs RUN_DIRECTORY');
    return;
  }
  try {
    if (args.length !== 1) throw new Error('Usage: node check-document.mjs RUN_DIRECTORY');
    const read = name => readFileSync(join(args[0], name), 'utf8');
    const result = checkDocument(read('document.md'), JSON.parse(read('metadata.json')),
      parseJSONL(read('captions.jsonl'), 'captions.jsonl'), parseJSONL(read('evidence.jsonl'), 'evidence.jsonl'));
    console.log(JSON.stringify(result, null, 2));
    if (!result.format_ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({format_ok:false, structural_only:true, source_recall:'unknown', errors:[error.message]}, null, 2));
    process.exitCode = 2;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
