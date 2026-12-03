#!/usr/bin/env node
// Incremental narrative work selection and append-only checkpoints.
// Linked record counts and character counts are diagnostics, not semantic proof.
import { readFileSync, lstatSync, openSync, writeFileSync, fsyncSync, closeSync, renameSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { withRunLock } from './run.mjs';
import { safeArtifactPath } from './render-document.mjs';
import { isMainEligible, parseJSONL } from './check-timeline.mjs';
const eligible = r => r.type === 'gap' || isMainEligible(r);
const assert = (ok,msg) => {if(!ok)throw Error(msg)};
const identifier = v => typeof v==='string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(v);
const nonempty = v => typeof v==='string'&&!!v.trim();

export function inspectNarrative(timeline, narrative) {
  assert(Array.isArray(timeline),'Expected canonical timeline array');
  assert(narrative?.schema_version==='0.5.0'&&Array.isArray(narrative.scenes),'Expected narrative schema 0.5.0 and scenes array');
  const records=new Map(), required=[], linked=new Set(), sceneIds=new Set(), paragraphIds=new Set();
  for(const record of timeline){
    assert(identifier(record?.id)&&!records.has(record.id),'Invalid or duplicate canonical record ID');
    records.set(record.id,record);
    if(eligible(record))required.push(record);
  }
  let characters=0, paragraphs=0;
  for(const scene of narrative.scenes){
    assert(identifier(scene?.id)&&!sceneIds.has(scene.id),'Invalid or duplicate scene ID');
    sceneIds.add(scene.id);
    assert(nonempty(scene.title)&&!/[\r\n]/.test(scene.title),'Invalid scene title: '+scene.id);
    assert(!/^(?:\[\d|\d{1,3}:\d{2}|청크\s*\d|chunk\s*\d)/i.test(scene.title),'Scene title must describe content: '+scene.id);
    assert(Array.isArray(scene.paragraphs)&&scene.paragraphs.length>0,'Scene needs paragraphs: '+scene.id);
    for(const p of scene.paragraphs){
      assert(identifier(p?.id)&&!paragraphIds.has(p.id),'Invalid or duplicate paragraph ID');
      paragraphIds.add(p.id);
      assert(nonempty(p.text)&&!p.text.includes('<!--')&&!p.text.includes('-->'),'Invalid paragraph text: '+p.id);
      assert(Array.isArray(p.timeline_ids)&&new Set(p.timeline_ids).size===p.timeline_ids.length,'Invalid timeline_ids: '+p.id);
      for(const id of p.timeline_ids){
        assert(records.has(id)&&eligible(records.get(id)),'Unknown or non-narrative record: '+id);
        linked.add(id);
      }
      characters += [...p.text].length;
      paragraphs++;
    }
  }
  // Canonical timeline order is authoritative. Do not sort uncertain timestamps or deduplicate repeated content.
  const pending=required.filter(r=>!linked.has(r.id));
  return {summary:{
    mapping_only:true,source_recall:'unknown',required_records:required.length,
    linked_records:linked.size,pending_records:pending.length,
    scenes:narrative.scenes.length,paragraphs,narrative_characters:characters,
    first_pending_id:pending[0]?.id??null,
    first_pending_start_ms:pending[0]?.start_ms??pending[0]?.scope_start_ms??null,
    last_pending_id:pending.at(-1)?.id??null,
    last_pending_end_ms:pending.at(-1)?.end_ms??pending.at(-1)?.scope_end_ms??null
  },pending};
}

export function nextRecords(timeline,narrative,batchRecords=32){
  assert(Number.isSafeInteger(batchRecords)&&batchRecords>0,'Batch record count must be a positive integer');
  const state=inspectNarrative(timeline,narrative);
  return {...state.summary,work_batch_records:batchRecords,records:state.pending.slice(0,batchRecords)};
}

export function appendNarrative(timeline,narrative,batch){
  const before=inspectNarrative(timeline,narrative);
  assert(batch?.schema_version==='0.5.0'&&Array.isArray(batch.scenes)&&batch.scenes.length>0,'Append input needs schema_version 0.5.0 and nonempty scenes');
  // Deep copy the old state, then append; never re-generate previous prose.
  const next=JSON.parse(JSON.stringify(narrative));
  const ids=new Set(next.scenes.map(s=>s.id));
  const incoming=new Set();
  for(const scene of batch.scenes){
    assert(identifier(scene?.id)&&!incoming.has(scene.id),'Invalid or repeated incoming scene ID');
    incoming.add(scene.id);
    assert(Array.isArray(scene.paragraphs)&&scene.paragraphs.length>0,'Append scene needs paragraphs');
    for(const p of scene.paragraphs)assert(Array.isArray(p?.timeline_ids)&&p.timeline_ids.length>0,'Each appended paragraph must link source records or gaps');
    if(ids.has(scene.id)){
      const last=next.scenes.at(-1);
      assert(last?.id===scene.id&&last.title===scene.title,'Only append to the current last scene with its unchanged title; revise earlier scenes explicitly');
      last.paragraphs.push(...scene.paragraphs);
    }else{
      next.scenes.push(scene);
      ids.add(scene.id);
    }
  }
  const after=inspectNarrative(timeline,next);
  assert(after.summary.paragraphs>before.summary.paragraphs,'Append made no progress');
  return {narrative:next,summary:after.summary};
}

function readNarrative(root) {
  const path = join(root, 'narrative.json');
  try {
    const stat = lstatSync(path);
    assert(stat.isFile() && !stat.isSymbolicLink(), 'narrative.json must be a regular file');
  } catch (error) {
    if (error.code === 'ENOENT') return {schema_version:'0.5.0',scenes:[]};
    throw error;
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

function saveNarrative(root, narrative) {
  const path = join(root, 'narrative.json');
  const temporary = join(root, '.narrative-' + randomUUID() + '.tmp');
  let fd;
  try {
    fd = openSync(temporary, 'wx', 0o600);
    writeFileSync(fd, JSON.stringify(narrative, null, 2) + '\n', 'utf8');
    fsyncSync(fd); closeSync(fd); fd = undefined;
    renameSync(temporary, path);
  } finally {
    if (fd !== undefined) closeSync(fd);
    try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export function writingRun(directory, command, argument) {
  return withRunLock(directory, root => {
    const timeline = parseJSONL(readFileSync(safeArtifactPath(root, 'timeline.jsonl'), 'utf8'), 'timeline.jsonl');
    const narrative = readNarrative(root);
    if (command === 'status' || command === 'check') {
      assert(argument === undefined, 'Unexpected argument');
      const {summary} = inspectNarrative(timeline, narrative);
      return command === 'check' ? {...summary, ok: summary.pending_records === 0} : summary;
    }
    if (command === 'next') return nextRecords(timeline, narrative, argument === undefined ? 32 : Number(argument));
    if (command === 'append') {
      assert(typeof argument === 'string' && argument.length > 0, 'Append requires BATCH.json');
      const batch = JSON.parse(readFileSync(resolve(argument), 'utf8'));
      const result = appendNarrative(timeline, narrative, batch);
      saveNarrative(root, result.narrative);
      return result.summary;
    }
    throw new Error('Unknown writing command');
  });
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node writing.mjs status|next|append|check RUN_DIRECTORY [BATCH_RECORDS|BATCH.json]\\nInput batch size is not an output-length limit; check proves mapping only.');
    return;
  }
  try {
    assert(args.length >= 2 && args.length <= 3, 'Usage: node writing.mjs status|next|append|check RUN_DIRECTORY [argument]');
    const result = writingRun(args[1], args[0], args[2]);
    console.log(JSON.stringify(result, null, 2));
    if (args[0] === 'check' && !result.ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({ok:false,errors:[error.message]}, null, 2));
    process.exitCode = 2;
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
