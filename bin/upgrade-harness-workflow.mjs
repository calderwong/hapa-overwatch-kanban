#!/usr/bin/env node
// One bounded, resumable board migration. No service/model/worker launches.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT_DIR, getProjectState, readEvents, appendEvent, deriveState, readProjectConfig } from '../src/overwatch-core.mjs';
import { validateWorkflowEvent } from '../src/workflow.mjs';
const apply = process.argv.includes('--apply');
const limitArg = process.argv.find(a=>a.startsWith('--max-events='));
const maxEvents = limitArg ? Number(limitArg.split('=')[1]) : 100;
if (!Number.isInteger(maxEvents) || maxEvents < 1 || maxEvents > 100) throw new Error('max-events must be 1..100');
const plan = JSON.parse(await fs.readFile(new URL('../docs/workflows/harness-living-avatar-plan.json',import.meta.url),'utf8'));
const project = plan.project;
const oldConfig = await readProjectConfig(project);
const config = {...oldConfig,workTracks:plan.tracks,workflowVersion:'hapa.work-tracks/v1'};
const events = await readEvents(project);
if (events.some(e=>e.id.startsWith('parse_error_'))) throw new Error('Unreadable history; stop before any writes');
const initial = deriveState(oldConfig,events);
const byId = new Map(initial.tasks.map(t=>[t.id,t]));
const batch=[];
function record(id,type,task_id,payload,links=[]) {batch.push({id,type,actor:'Codex',task_id,payload,links});}
for (const [id,workTracks] of Object.entries(plan.existingTracks)) {
  const task=byId.get(id);if(!task) throw new Error(`Missing original task ${id}`);
  record(`hh-workflow-v1-track-${id}`,'task_updated',id,{expectedEventId:task.history.at(-1).id,workTracks});
}
for (const row of plan.tasks) record(`hh-workflow-v1-create-${row.id}`,'task_created',row.id,row.payload,[{href:plan.source,label:'Living Avatar v0.3 source requirements'}]);
record('hh-workflow-v1-intent','protocol_note',null,{body:'December 2 user-authorized scope: upgrade this board only before further product work. Four overlapping work tracks, incremental Living Avatar cards, explicit prerequisites / verified evidence / decision outcomes. Existing statuses and history preserved. A backlog card or dependency-clear projection does not resume the prior goal or authorize its work. Live memory grants, resource limits and human gates remain unchanged.'});
const known = new Map(events.map(e=>[e.id,e]));
const pending=batch.filter(e=>!known.has(e.id));
// Validate the entire proposed order without writing. Existing deterministic IDs
// are receipts: rerunning never overwrites subsequent operator edits.
let projected=[...events];
for(const input of pending) {
  const e={...input,ts:new Date().toISOString()};
  validateWorkflowEvent(config,deriveState(config,projected),deriveState(config,[...projected,e]),e);
  projected.push(e);
}
const preview=deriveState(config,projected);
if(preview.workflow.unassigned.length || !preview.roadmap.dependencyHealth.ok) throw new Error('Plan has unassigned tasks or dependency diagnostics');
if(!apply) console.log(JSON.stringify({ok:true,dryRun:true,originalTasks:initial.tasks.length,pendingEvents:pending.length,totalTasks:preview.tasks.length,tracks:preview.workflow.tracks,dependencies:preview.roadmap.dependencyHealth.totalEdges},null,2));
else {
  const recovery=path.join(ROOT_DIR,'data',project,'workflow-upgrade-v1');
  await fs.mkdir(recovery,{recursive:true});
  const log=await fs.readFile(path.join(ROOT_DIR,'data',project,'events.ndjson'));
  if(log.length>16*1024*1024) throw new Error('Migration log cap exceeded');
  const baseline={config:oldConfig,eventBytes:log.length,eventSha256:crypto.createHash('sha256').update(log).digest('hex'),tasks:initial.tasks.map(t=>({id:t.id,column:t.column,workTracks:t.workTracks||[]}))};
  try {await fs.writeFile(path.join(recovery,'before.json'),JSON.stringify(baseline,null,2),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
  const configPath=path.join(ROOT_DIR,'config','projects',`${project}.json`);
  if (!oldConfig.workTracks?.length) {
    const temp=configPath+'.workflow-tmp';await fs.writeFile(temp,JSON.stringify(config,null,2)+'\n');await fs.rename(temp,configPath);
  }
  for(const e of pending.slice(0,maxEvents)) await appendEvent(project,e);
  const after=await getProjectState(project);
  const saved=JSON.parse(await fs.readFile(path.join(recovery,'before.json'),'utf8'));
  const now=await fs.readFile(path.join(ROOT_DIR,'data',project,'events.ndjson'));
  if(crypto.createHash('sha256').update(now.subarray(0,saved.eventBytes)).digest('hex')!==saved.eventSha256) throw new Error('Historical prefix changed');
  if(saved.tasks.some(t=>after.tasks.find(x=>x.id===t.id)?.column!==t.column)) throw new Error('Original status changed');
  console.log(JSON.stringify({ok:true,appended:Math.min(pending.length,maxEvents),remaining:Math.max(0,pending.length-maxEvents),totalTasks:after.tasks.length,historicalPrefixPreserved:true,originalStatusesPreserved:true,workflow:after.workflow},null,2));
}
