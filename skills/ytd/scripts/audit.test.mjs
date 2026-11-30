import assert from "node:assert/strict";
import { audit } from "./audit-v0.2.mjs";

function fixture(){
 const frame={id:"f",kind:"frame",video_id:"synthetic",observed_at_ms:3000};
 const ask={id:"a",kind:"ask",video_id:"synthetic"};
 const record={id:"r",scope_start_ms:0,scope_end_ms:10000,start_ms:3000,end_ms:null,time_precision:"approximate",type:"visual",assertion_kind:"static_visual",content:"Visible bicycle",status:"directly_verified",source_ids:["f","a"],caption_ids:[],window_ids:["w"],verification:{method:"frame",evidence_ids:["f"],notes:"Observed in frame"}};
 return {metadata:{video_id:"synthetic",duration_ms:10000},evidence:[frame,ask],captions:[],timeline:[record],documentMap:[{timeline_id:"r",caption_ids:[],section_anchors:["section-1"],presentation:"confirmed"}],coverage:["captions","events","speakers","actions","visual","on_screen_text","non_speech_audio"].map(category=>({start_ms:0,end_ms:10000,category,status:category==="visual"?"partial":"unavailable",mode:category==="visual"?"sampled":"none",source_ids:category==="visual"?["f"]:[],notes:"Synthetic test scope"}))};
}
const cases = [
  ["valid frame-backed observation", true, d=>{}],
  ["Ask alone cannot verify fact", false, d=>{d.timeline[0].verification.evidence_ids=["a"]}],
  ["single frame cannot verify motion", false, d=>{d.timeline[0].assertion_kind="motion"}],
  ["single frame cannot establish speaker", false, d=>{d.timeline[0].assertion_kind="speaker_identity"}],
  ["wrong video", false, d=>{d.evidence[0].video_id="another"}],
  ["timestamp outside scope", false, d=>{d.timeline[0].start_ms=11000}],
  ["frame does not establish duration", false, d=>{d.timeline[0].end_ms=4000}],
  ["wrong seek timestamp", false, d=>{d.timeline[0].start_ms=3500}],
  ["unverified claim leaked into prose", false, d=>{d.timeline[0].status="ask_reported"}],
  ["unverified claim retained separately", true, d=>{d.timeline[0].status="ask_reported";d.timeline[0].verification={method:"none",evidence_ids:[],notes:"Not corroborated"};d.documentMap[0].presentation="excluded";d.documentMap[0].section_anchors=[]}],
  ["missing coverage cell", false, d=>{d.coverage.pop()}],
  ["caption cannot support visual claim", false, d=>{d.timeline[0].status="caption_supported";d.timeline[0].verification.method="caption"}],
  ["missing supported mapping", false, d=>{d.documentMap=[]}],
  ["Ask is not continuous video", false, d=>{d.coverage[0].mode="continuous";d.coverage[0].source_ids=["a"]}],
  ["valid sequence action", true, d=>{d.evidence.push({id:"s",video_id:"synthetic",kind:"sequence",observed_start_ms:2000,observed_end_ms:5000});Object.assign(d.timeline[0],{assertion_kind:"motion",type:"action",end_ms:4000,source_ids:["s"],verification:{method:"sequence",evidence_ids:["s"],notes:"Observed change"}})}]
];
for(const [name,expected,mutate] of cases){
  const data=fixture();mutate(data);const result=audit(data);
  assert.equal(result.ok,expected,name+" "+JSON.stringify(result.errors));
  console.log("PASS "+name);
}
console.log(cases.length+"/"+cases.length+" tests passed.");
