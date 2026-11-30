#!/usr/bin/env node
// Optional, dependency-free structural gate. No audiovisual semantic verification.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function audit(data) {
  const errors=[];const err=s=>errors.push(s);
  const kinds={utterance:["audio","caption"],reported_event:["audio","caption"],static_visual:["frame","sequence"],motion:["sequence"],speaker_identity:["sequence","audio"],on_screen_text:["frame","sequence"],non_speech_audio:["audio"],metadata_context:["metadata"],inference:[],gap:[]};
  const accepted=new Set(["directly_verified","caption_supported"]);
  const statuses=new Set(["directly_verified","caption_supported","ask_reported","inferred","conflict","contradicted","unavailable"]);
  const categories=["captions","events","speakers","actions","visual","on_screen_text","non_speech_audio"];
  const evidence=new Map(), records=new Map(), maps=new Map(), cells=new Set();
  const video=data.metadata?.video_id, D=data.metadata?.duration_ms;
  if(typeof video!=="string"||!video)err("metadata.video_id required");
  if(!Number.isInteger(D)||D<=0)err("metadata.duration_ms must be positive integer");
  const validScope=(a,b)=>Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<b&&b<=D;
  for(const e of [...(data.evidence||[]),...(data.captions||[]).map(c=>({...c,kind:"caption",video_id:c.video_id||video}))]){
    if(!e.id||evidence.has(e.id)){err("duplicate/missing evidence ID: "+e.id);continue}
    evidence.set(e.id,e);
    if(e.video_id!==video)err("source video mismatch: "+e.id);
    if(!["ask","frame","sequence","audio","caption","metadata","external"].includes(e.kind))err("invalid evidence kind: "+e.id);
    if(e.kind==="frame"&&(!Number.isInteger(e.observed_at_ms)||e.observed_at_ms<0||e.observed_at_ms>=D))err("invalid frame timestamp: "+e.id);
    if(["sequence","audio"].includes(e.kind)&&!validScope(e.observed_start_ms,e.observed_end_ms))err("invalid observed interval: "+e.id);
    if(e.kind==="caption"&&(!Number.isInteger(e.start_ms)||e.start_ms<0||e.start_ms>=D||(e.end_ms!=null&&(!Number.isInteger(e.end_ms)||e.end_ms<e.start_ms||e.end_ms>D))))err("invalid caption interval: "+e.id);
  }
  for(const r of data.timeline||[]){
    const id=r.id;
    if(!id||records.has(id)){err("duplicate/missing record ID: "+id);continue}
    records.set(id,r);
    if(!validScope(r.scope_start_ms,r.scope_end_ms))err(id+": invalid scope");
    if(r.start_ms!==null&&(!Number.isInteger(r.start_ms)||r.start_ms<r.scope_start_ms||r.start_ms>=r.scope_end_ms))err(id+": start outside scope");
    if(r.end_ms!==null&&(!Number.isInteger(r.end_ms)||r.start_ms===null||r.end_ms<r.start_ms||r.end_ms>r.scope_end_ms))err(id+": end outside scope");
    if(!["exact","approximate","unknown"].includes(r.time_precision)||(r.time_precision==="unknown"&&(r.start_ms!==null||r.end_ms!==null))||(r.time_precision!=="unknown"&&r.start_ms===null))err(id+": invalid time precision");
    if(!Object.hasOwn(kinds,r.assertion_kind)||!statuses.has(r.status))err(id+": invalid assertion/status");
    if(typeof r.content!=="string"||!r.content.trim())err(id+": missing content");
    const src=[...(Array.isArray(r.source_ids)?r.source_ids:[]),...(Array.isArray(r.caption_ids)?r.caption_ids:[])];
    if(!Array.isArray(r.source_ids)||!Array.isArray(r.caption_ids)||!Array.isArray(r.window_ids)||!r.window_ids.length)err(id+": missing source or window IDs");
    for(const s of src)if(!evidence.has(s))err(id+": unknown source "+s);
    for(const c of r.caption_ids||[])if(evidence.get(c)?.kind!=="caption")err(id+": caption ID not a caption "+c);
    const v=r.verification;
    if(!v||!Array.isArray(v.evidence_ids)||typeof v.notes!=="string"||!v.notes.trim()||!["none","frame","sequence","audio","caption","metadata"].includes(v.method)){err(id+": verification metadata missing/invalid");continue}
    for(const s of v.evidence_ids){if(!src.includes(s)||!evidence.has(s))err(id+": verification evidence not linked "+s);if(["ask","external"].includes(evidence.get(s)?.kind))err(id+": non-independent verification source "+s)}
    if(!accepted.has(r.status))continue;
    if(!v.evidence_ids.length||!kinds[r.assertion_kind]?.includes(v.method))err(id+": evidence modality cannot establish assertion");
    if(r.status==="caption_supported"&&(v.method!=="caption"||!["utterance","reported_event"].includes(r.assertion_kind)))err(id+": caption cannot establish assertion");
    if(r.status==="directly_verified"&&v.method==="caption")err(id+": caption is not directly verified speech");
    if(r.start_ms===null&&r.assertion_kind!=="metadata_context")err(id+": confirmed temporal claim has no start");
    for(const s of v.evidence_ids){
      const e=evidence.get(s);if(!e)continue;
      if(e.kind!==v.method)err(id+": verification source kind mismatch "+s);
      if(e.kind==="frame"&&Number.isInteger(r.start_ms)&&(e.observed_at_ms!==r.start_ms||(r.end_ms!==null&&r.end_ms!==r.start_ms)))err(id+": frame cannot establish other instant or duration");
      if(["audio","sequence"].includes(e.kind)&&Number.isInteger(r.start_ms)&&(r.start_ms<e.observed_start_ms||r.start_ms>=e.observed_end_ms||(r.end_ms!==null&&r.end_ms>e.observed_end_ms)))err(id+": claim outside observed evidence");
      if(e.kind==="caption"&&Number.isInteger(r.start_ms)&&(r.start_ms!==e.start_ms||(r.end_ms!==null&&(e.end_ms==null||r.end_ms>e.end_ms))))err(id+": caption timing not supported");
    }
  }
  for(const m of data.documentMap||[]){
    if(maps.has(m.timeline_id)){err("duplicate mapping "+m.timeline_id);continue}
    maps.set(m.timeline_id,m);
    const r=records.get(m.timeline_id);
    if(!r){err("mapping unknown record "+m.timeline_id);continue}
    if(!["confirmed","uncertainty","excluded"].includes(m.presentation))err(m.timeline_id+": invalid presentation");
    if(m.presentation==="confirmed"&&!accepted.has(r.status))err(m.timeline_id+": unverified claim mapped as confirmed");
    if(accepted.has(r.status)&&(m.presentation!=="confirmed"||!Array.isArray(m.section_anchors)||!m.section_anchors.length))err(m.timeline_id+": supported record not mapped to narrative");
    if(m.presentation==="confirmed"&&!(r.caption_ids||[]).every(c=>(m.caption_ids||[]).includes(c)))err(m.timeline_id+": caption mapping incomplete");
  }
  for(const r of records.values())if(accepted.has(r.status)&&!maps.has(r.id))err(r.id+": missing document mapping");
  const mappedCaptions=new Set((data.documentMap||[]).filter(m=>m.presentation==="confirmed").flatMap(m=>m.caption_ids||[]));
  for(const c of data.captions||[])if(!mappedCaptions.has(c.id))err("caption missing from confirmed mapping: "+c.id);
  const cellMs=data.metadata?.coverage_cell_ms??60000;
  if(!Number.isInteger(cellMs)||cellMs<=0)err("invalid coverage_cell_ms");
  for(const c of data.coverage||[]){
    const key=c.start_ms+"|"+c.category;
    if(cells.has(key))err("duplicate coverage cell "+key);cells.add(key);
    if(!validScope(c.start_ms,c.end_ms)||c.start_ms%cellMs!==0||c.end_ms!==Math.min(c.start_ms+cellMs,D)||!categories.includes(c.category))err("invalid coverage cell "+key);
    if(!["pending","collected","partial","unavailable","failed"].includes(c.status)||!["none","ask_only","caption_track","sampled","continuous"].includes(c.mode))err("invalid coverage state "+key);
    if(typeof c.notes!=="string"||!c.notes.trim()||!Array.isArray(c.source_ids))err("missing coverage metadata "+key);
    for(const s of c.source_ids||[])if(!evidence.has(s))err("unknown coverage evidence "+s);
    if(c.status==="collected"&&(c.mode==="none"||!(c.source_ids||[]).length))err("collected cell has no evidence "+key);
    const ek=(c.source_ids||[]).map(s=>evidence.get(s)?.kind);
    if(c.mode==="continuous"&&!ek.some(k=>["sequence","audio"].includes(k)))err("continuous coverage lacks playback/audio evidence "+key);
    if(c.mode==="sampled"&&!ek.includes("frame"))err("sampled coverage lacks frame evidence "+key);
    if(c.mode==="caption_track"&&!ek.includes("caption"))err("caption coverage lacks caption evidence "+key);
    if(c.mode==="ask_only"&&!ek.includes("ask"))err("Ask coverage lacks Ask response "+key);
  }
  if(Number.isInteger(D)&&D>0&&Number.isInteger(cellMs)&&cellMs>0)for(let start=0;start<D;start+=cellMs)for(const cat of categories)if(!cells.has(start+"|"+cat))err("missing coverage cell "+start+"|"+cat);
  return {ok:errors.length===0,errors,records:records.size,confirmed:[...records.values()].filter(r=>accepted.has(r.status)).length,coverageCells:cells.size};
}

function readJSON(dir,name){return JSON.parse(readFileSync(join(dir,name),"utf8"))}
function readJSONL(dir,name){return readFileSync(join(dir,name),"utf8").split(/\r?\n/).filter(s=>s.trim()).map(JSON.parse)}
function main(dir){
  try{
    const data={metadata:readJSON(dir,"metadata.json"),evidence:readdirSync(join(dir,"evidence")).filter(f=>f.endsWith(".json")).map(f=>readJSON(join(dir,"evidence"),f)),captions:readJSONL(dir,"captions.jsonl"),timeline:readJSONL(dir,"timeline.jsonl"),documentMap:readJSONL(dir,"document-map.jsonl"),coverage:readJSONL(dir,"coverage.jsonl")};
    const result=audit(data);
    console.log(JSON.stringify({...result,scope:"Structural consistency only; source truth and semantic completeness not assessed."},null,2));
    if(!result.ok)process.exitCode=1;
  }catch(e){console.error(e.message);process.exitCode=1}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(!process.argv[2]){console.error("Usage: node audit.mjs <output-directory>");process.exitCode=2}else main(process.argv[2]);
}
