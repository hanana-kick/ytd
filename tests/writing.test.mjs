import test from 'node:test';
import assertNode from 'node:assert/strict';
import { inspectNarrative, nextRecords, appendNarrative } from '../skills/ytd/scripts/writing.mjs';
const assert = (ok, msg) => assertNode.ok(ok, msg);
function syntheticTimeline(minutes){
  return Array.from({length:minutes},(_,i)=>({id:'r-'+String(i+1).padStart(5,'0'),type:'dialogue',origin:'caption',verification_status:'unverified',assertion_kind:'caption_text',start_ms:i*60000,end_ms:i*60000+5000,scope_start_ms:i*60000,scope_end_ms:(i+1)*60000,caption_ids:['c-'+i],source_ids:['c-'+i],content:`Synthetic distinct fact ${i+1}. Repeated phrase. Quantity ${i+1}.`}));
}
function emptyNarrative(){return {schema_version:'0.5.0',scenes:[]}}
function makeBatch(records,sceneId='scene-1'){
  return {schema_version:'0.5.0',scenes:[{id:sceneId,title:'Information in source order',paragraphs:records.map(r=>({id:'p-'+r.id,text:r.content+' '+('Detail retained for testing. '.repeat(4)),timeline_ids:[r.id]}))}]};
}
function runCases(){
  const results=[];
  const runTest=(name,fn)=>{test(name,fn);results.push(name)};
  for(const mins of [20,60,300]){
    runTest(`drains all ${mins} minutes without a global output cap`,()=>{
      const timeline=syntheticTimeline(mins);
      let narrative=emptyNarrative(), passes=0;
      while(true){
        const work=nextRecords(timeline,narrative,17);
        if(!work.records.length)break;
        const old=JSON.stringify(narrative);
        const changed=appendNarrative(timeline,narrative,makeBatch(work.records));
        assert(JSON.stringify(narrative)===old,'Earlier narrative was mutated');
        narrative=changed.narrative;passes++;
        assert(passes<=mins,'Loop stalled');
      }
      const status=inspectNarrative(timeline,narrative).summary;
      assert(status.required_records===mins&&status.pending_records===0&&status.linked_records===mins,'Records lost');
      assert(status.narrative_characters>2000,'Text incorrectly clipped');
      assert(narrative.scenes[0].paragraphs.map(p=>p.timeline_ids[0]).join()===timeline.map(r=>r.id).join(),'Chronology or repeated items lost');
      assert(passes===Math.ceil(mins/17),'Unexpected batch count');
    });
  }
  runTest('batch size controls input work only, not prose length',()=>{
    const t=syntheticTimeline(3);
    const batch=makeBatch([t[0]]);
    batch.scenes[0].paragraphs[0].text='한'.repeat(50000);
    const {narrative,summary}=appendNarrative(t,emptyNarrative(),batch);
    assert(summary.narrative_characters===50000&&summary.pending_records===2,'Long paragraph shortened or remaining records lost');
    assert(nextRecords(t,narrative,1).records[0].id===t[1].id,'Wrong next record');
  });
  runTest('count only eligible and gap records; preserve genuine repeated content',()=>{
    const t=syntheticTimeline(3);
    t[1].content=t[0].content;
    t.push({id:'ask-only',origin:'ask',verification_status:'unverified',type:'visual'},{id:'gap-1',type:'gap',origin:'gap',verification_status:'unavailable'});
    const w=nextRecords(t,emptyNarrative(),32);
    assert(w.required_records===4&&w.records.map(r=>r.id).join()==='r-00001,r-00002,r-00003,gap-1','Incorrect eligibility or deduplication');
  });
  runTest('resume reads mapped records and returns earliest pending record',()=>{
    const t=syntheticTimeline(4);
    const {narrative}=appendNarrative(t,emptyNarrative(),makeBatch([t[0],t[2]]));
    assert(nextRecords(t,narrative,1).records[0].id===t[1].id,'Skipped earlier pending record');
  });
  runTest('append keeps existing paragraph bytes and supports additional paragraphs for the same record',()=>{
    const t=syntheticTimeline(2), first=appendNarrative(t,emptyNarrative(),makeBatch([t[0]])).narrative;
    const batch=makeBatch([t[0]]);
    batch.scenes[0].paragraphs[0].id='p-continuation';
    const next=appendNarrative(t,first,batch).narrative;
    assert(next.scenes[0].paragraphs.length===2&&JSON.stringify(next.scenes[0].paragraphs[0])===JSON.stringify(first.scenes[0].paragraphs[0]),'Previous prose rewritten');
  });
  runTest('summary linked to every ID does not claim semantic completeness',()=>{
    const t=syntheticTimeline(60), n=emptyNarrative();
    n.scenes=[{id:'scene-1',title:'Summary',paragraphs:[{id:'p-1',text:'One short sentence.',timeline_ids:t.map(r=>r.id)}]}];
    const s=inspectNarrative(t,n).summary;
    assert(s.pending_records===0&&s.mapping_only===true&&s.source_recall==='unknown'&&!Object.hasOwn(s,'semantic_passed'),'Fake semantic result');
  });
  const rejects=(name,fn)=>runTest(name,()=>{let threw=false;try{fn()}catch{threw=true}assert(threw,'Expected failure')});
  rejects('reject unsupported Ask-only record mapped to prose',()=>appendNarrative([{id:'a',origin:'ask',type:'visual',verification_status:'unverified'}],emptyNarrative(),{schema_version:'0.5.0',scenes:[{id:'s',title:'A',paragraphs:[{id:'p',text:'unsupported',timeline_ids:['a']}]}]}));
  rejects('reject duplicate record IDs',()=>inspectNarrative([syntheticTimeline(1)[0],syntheticTimeline(1)[0]],emptyNarrative()));
  rejects('reject duplicate paragraph IDs',()=>{const t=syntheticTimeline(2),n=appendNarrative(t,emptyNarrative(),makeBatch([t[0]])).narrative;appendNarrative(t,n,makeBatch([t[0]]))});
  rejects('reject rewriting previous scene title',()=>{const t=syntheticTimeline(2),n=appendNarrative(t,emptyNarrative(),makeBatch([t[0]])).narrative,b=makeBatch([t[1]]);b.scenes[0].title='Changed';appendNarrative(t,n,b)});
  rejects('reject empty append',()=>appendNarrative(syntheticTimeline(1),emptyNarrative(),emptyNarrative()));
  rejects('reject zero batch size',()=>nextRecords(syntheticTimeline(1),emptyNarrative(),0));
  return results;
}
runCases();
