// Integration fixtures use the public collection API, then exercise the actual finalizer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createRun, readRun, importCaptions, startAsk, finishAsk, disableAsk } from '../skills/ytd/scripts/run.mjs';
import { finalizeRun } from '../skills/ytd/scripts/finalize-run.mjs';
import { validateRun } from '../skills/ytd/scripts/validate-run.mjs';
import { checkDocument } from '../skills/ytd/scripts/check-document.mjs';
import { reviewSyntheticFixture } from './helpers/run-fixture.mjs';

const track = { id: 'ko-original', language: 'ko', type: 'manual' };
const writeJSON = (dir, name, value) => writeFileSync(join(dir, name), JSON.stringify(value, null, 2)+'\n');
const writeLines = (dir, name, values) => writeFileSync(join(dir, name), values.map(value=>JSON.stringify(value)).join('\n')+(values.length?'\n':''));
function setup(t, extra = {}) {
  const { run_directory: directory } = createRun({ video_id: 'DEMO0000001', duration_ms: 70000,
    title: 'Synthetic [caption] contract', channel: 'Test *channel*', source_url: 'https://youtu.be/DEMO0000001',
    caption_track: track, ...extra });
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  return directory;
}
function content(directory) {
  const { metadata, plan, captions } = readRun(directory);
  const records = captions.map(c=>({ schema_version:'0.3.0', id:'record-'+c.id,
    scope_start_ms:0, scope_end_ms:metadata.duration_ms, start_ms:c.start_ms, end_ms:c.end_ms,
    time_precision:'exact', temporal_basis:'source', type:'dialogue', assertion_kind:'caption_text',
    content:c.text, origin:'caption', verification_status:'verified', verification_evidence_ids:[c.id],
    source_ids:[c.id], caption_ids:[c.id], window_ids:[plan.windows[0].id] }));
  writeLines(directory,'timeline.jsonl',records); writeLines(directory,'chunks/captions.jsonl',records);
  writeLines(directory,'merge-map.jsonl',records.map(r=>({ input_record_id:r.id, canonical_ids:[r.id], disposition:'retained', reason:'Preserve each source cue.' })));
  writeJSON(directory,'narrative.json',{ schema_version:'0.5.0', scenes:records.length?[{ id:'scene-1', title:'보존된 자막 문구',
    paragraphs:[{ id:'p-1', text:'자막에 기록된 문구는 다음과 같다. '+captions.map(c=>c.text.replace(/\r\n?/g,'\n')).join(' '), timeline_ids:records.map(r=>r.id) }] }]:[] });
}
const finalize = directory => {
  reviewSyntheticFixture(directory);
  const result=finalizeRun(directory);
  assert.equal(result.ok,true,result.errors.join('\n'));
  assert.equal(validateRun(directory).ok,true);
  return result;
};

test('public caption import and Ask collection finalize with EOL-only changes and unknown cue ends', t => {
  const dir=setup(t);
  importCaptions(dir,{ track, complete:true, captions:[
    { start_ms:1000, end_ms:null, text:'원문 첫 줄\r\n둘째 줄' },
    { start_ms:2000, end_ms:3000, text:'반복' }, { start_ms:65000, end_ms:66000, text:'반복' }
  ] });
  const reserved=startAsk(dir,{ window_id:'chunk-00001',prompt:'Actual question?\r\nSecond line.' });
  finishAsk(dir,{ attempt_id:reserved.id,submitted:true,prompt:'Actual question?\nSecond line.',reply:'Original response.\n```\n## source text',session_id:'session-1',input_verified:true,result:'response' });
  content(dir);
  const result=finalize(dir); assert.equal(result.status,'partial');
  const data=readRun(dir), document=readFileSync(join(dir,'document.md'),'utf8');
  assert.equal(checkDocument(document,data.metadata,data.captions,data.evidence).format_ok,true);
  const artifact=join(dir,'evidence/ask-00001.json'), raw=JSON.parse(readFileSync(artifact));
  raw.prompt=raw.prompt.replace(/\n/g,'\r\n'); writeFileSync(artifact,JSON.stringify(raw));
  finalize(dir);
  writeFileSync(join(dir,'document.md'),readFileSync(join(dir,'document.md'),'utf8').replace('Original response.','Edited response.'));
  assert.match(validateRun(dir).errors.join('\n'),/document.md differs/);
});

test('complete empty track establishes only caption coverage and its declaration is checked against raw evidence', t => {
  const dir=setup(t); importCaptions(dir,{track,complete:true,captions:[]});
  disableAsk(dir,{kind:'no_access',reason:'Synthetic run has no browser access.'}); content(dir);
  const result=finalize(dir); assert.equal(result.status,'blocked');
  const data=readRun(dir);
  assert.equal(data.coverage.filter(c=>c.category==='captions'&&c.status==='collected').length,2);
  assert.ok(data.coverage.filter(c=>c.category==='non_speech_audio').every(c=>c.status==='pending'&&c.mode==='none'));
  data.evidence[0].complete=false; writeLines(dir,'evidence.jsonl',data.evidence);
  assert.match(finalizeRun(dir).errors.join('\n'),/track proof|complete selected track|complete track inspection/);
});

test('unknown duration is an honest blocked run and cannot acquire timed data', t => {
  const dir=setup(t,{duration_ms:null,duration_reason:'Source metadata is inaccessible.'}); content(dir);
  assert.equal(finalize(dir).status,'blocked');
  const data=readRun(dir); delete data.metadata.duration_reason; delete data.metadata.duration_unknown_reason;
  writeJSON(dir,'metadata.json',data.metadata);
  assert.match(finalizeRun(dir).errors.join('\n'),/duration.*reason|duration.*blocker/i);
});

test('submitted no_access without reply is distinct from an unsent quota blocker', t => {
  const dir=setup(t), reserved=startAsk(dir,{window_id:'chunk-00001',prompt:'Question?'});
  finishAsk(dir,{attempt_id:reserved.id,submitted:true,prompt:'Question?',reply:null,session_id:'session-1',input_verified:true,result:'no_access',reason:'The response body was unavailable after submission.'});
  content(dir); finalize(dir);
  assert.equal(readRun(dir).plan.ask_stop,null);
  assert.match(readFileSync(join(dir,'document.md'),'utf8'),/응답 미확보: The response body/);
  const quota=setup(t,{duration_ms:700000}), pending=startAsk(quota,{window_id:'chunk-00001',prompt:'Question?'});
  finishAsk(quota,{attempt_id:pending.id,submitted:false,quota_limit:true,reason:'Quota banner appeared before submission.'});
  content(quota); const result=finalize(quota); assert.equal(result.counts.ask_submitted,0);
  const cancelled=readRun(quota).attempts[0]; assert.equal(cancelled.quota_limit,true);
  assert.throws(()=>startAsk(quota,{window_id:'chunk-00002',prompt:'Again?'}),/disabled/);
  const blocker=JSON.parse(readFileSync(join(quota,cancelled.blocker_artifact))); blocker.reason='Changed';
  writeJSON(quota,cancelled.blocker_artifact,blocker);
  assert.match(finalizeRun(quota).errors.join('\n'),/captured blocker/);
});

test('corrupted submitted input finalizes with unknown actual scope and preserved intended bounds', t => {
  const dir=setup(t), pending=startAsk(dir,{window_id:'chunk-00001',prompt:'Complete intended question'});
  finishAsk(dir,{attempt_id:pending.id,submitted:true,prompt:'Corrupted',reply:null,session_id:'session-1',input_verified:false,result:'error',actual_scope:null,reason:'Submitted readback was corrupted; actual scope could not be recovered.'});
  content(dir); finalize(dir);
  const data=readRun(dir); assert.equal(data.evidence[0].start_ms,null); assert.equal(data.evidence[0].requested_start_ms,0);
  assert.equal(data.plan.windows[0].primary_ask_status,'invalid_input');
  assert.match(readFileSync(join(dir,'document.md'),'utf8'),/질문하기 `범위 미확인`/);
});
