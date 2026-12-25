#!/usr/bin/env node
/** One finite owner action. No subprocess, thread, network, imports or seed init on check. */
import { promises as fs } from 'node:fs';
import { appendEvent, normalizeEvent, readProjectConfig, projectEventsPath, deriveState, assertReadyTransition, assertCompletionMemorialTransition } from '../src/overwatch-core.mjs';
import { PROPOSAL_VERSION, readProposalLog, inspectProposalEvent, validateProposal, eventCommitment } from '../src/proposal-contract.mjs';
try {
  const [project,filename,mode]=process.argv.slice(2);
  if(process.argv.length!==5 || !['--check','--apply'].includes(mode)||!/^[a-zA-Z0-9_-]+$/.test(project||''))throw new Error('Usage: guarded-proposal.mjs PROJECT EXACT_EVENT_JSON --check|--apply');
  const inputHandle=await fs.open(filename,'r');let input;
  try{const st=await inputHandle.stat();if(!st.isFile()||st.size>128*1024)throw new Error('Proposal input exceeds 128 KiB');const b=Buffer.alloc(st.size+1);const {bytesRead}=await inputHandle.read(b,0,b.length,0);if(bytesRead!==st.size)throw new Error('Input changed');input=JSON.parse(b.subarray(0,bytesRead));}finally{await inputHandle.close();}
  if(input.type!=='task_proposal_applied'||!input.id)throw new Error('Only an exact task proposal event is accepted');
  const config=await readProjectConfig(project),event=normalizeEvent(project,input);
  let snapshot=await readProposalLog(projectEventsPath(project)),prior=inspectProposalEvent(snapshot,event);
  if(!prior){const state=deriveState(config,snapshot.events);validateProposal(config,state,event,snapshot.watermark);const future=deriveState(config,[...snapshot.events,event]);const task=future.tasks.find(t=>t.id===event.task_id);if(task.column==='ready')assertReadyTransition(future,task.id);if(event.payload.changes.column?.after==='done')assertCompletionMemorialTransition(state,task.id,{actor:event.actor,eventType:'task_moved'});}
  if(mode==='--apply'&&!prior){await appendEvent(project,event);snapshot=await readProposalLog(projectEventsPath(project));prior=inspectProposalEvent(snapshot,event);if(!prior)throw new Error('Append lacks exact readback; reconcile before retry');}
  console.log(JSON.stringify({ok:true,schema:PROPOSAL_VERSION,state:prior?'acknowledged':'ready',applied:mode==='--apply',project_id:project,event_id:event.id,event_digest:eventCommitment(event),watermark:snapshot.watermark,native_bytes:snapshot.bytes,sequence:prior?.sequence??null,recorded_at:prior?.ts??null,proposal:event.payload.proposal}));
}catch(e){console.log(JSON.stringify({ok:false,error:e.code||'owner_proposal_error',reason:e.message}));process.exitCode=1;}
