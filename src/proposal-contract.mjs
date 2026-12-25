/** Owner-side bounded, exact-revision proposals; no children, network or startup writes. */
import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';
export const PROPOSAL_VERSION = 'hapa.board-proposal-apply.v1';
export const MAX_LOG_BYTES = 16 * 1024 * 1024;
const fields = new Set(['title','description','priority','column','owner','dependsOn','acceptance']);
export const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
export const canonical = value => JSON.stringify(order(value));
function order(value) { return Array.isArray(value) ? value.map(order) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k,order(value[k])])) : value; }
function text(value,max) { return typeof value === 'string' && value.trim().length > 0 && value.length <= max; }
function fail(code,message) { const e = new Error(message); e.code=code; throw e; }
export async function readProposalLog(filename) {
  const handle=await fs.open(filename,'r');
  try {
    const st=await handle.stat();
    if (!st.isFile() || st.size>MAX_LOG_BYTES) fail('proposal_scope_limit','Native log exceeds the admitted 16 MiB scope.');
    // Fixed allocation bounds concurrent file growth too; a changed read refuses.
    const bytes=Buffer.alloc(st.size+1); let n=0;
    while(n<bytes.length){const r=await handle.read(bytes,n,bytes.length-n,n);if(!r.bytesRead)break;n+=r.bytesRead;}
    if(n!==st.size || (await handle.stat()).size!==st.size) fail('board_changed','Native log changed during observation.');
    const raw=bytes.subarray(0,n),content=raw.toString('utf8');
    if(n && !content.endsWith('\n')) fail('partial_event_tail','Incomplete native tail requires owner reconciliation; no append or truncation.');
    const events=content.split('\n').filter(Boolean).map((line,index)=>{try{return {...JSON.parse(line),sequence:index+1};}catch{fail('invalid_event_log','Malformed native event requires owner reconciliation.');}});
    return {events,watermark:hash(raw),bytes:n};
  } finally { await handle.close(); }
}
export function eventCommitment(event) {
  return hash(canonical(Object.fromEntries(['id','project_id','actor','type','task_id','payload','links','protocol','parent_event_id','visibility'].map(k=>[k,event[k]??null]))));
}
export function inspectProposalEvent(snapshot,event) {
  const matches=snapshot.events.filter(e=>e.id===event.id);
  if(matches.length>1)fail('duplicate_native_event','Multiple native events have this identity; reconcile before claiming acceptance.');
  if(!matches.length)return null;
  if(eventCommitment(matches[0])!==eventCommitment(event))fail('idempotency_conflict','Event identity already belongs to different content.');
  return matches[0];
}
export function validateProposal(config,state,event,watermark) {
  if(config.subject?.kind==='avatar')fail('proposal_owner_scope','Avatar-specific transitions require their existing owner workflow.');
  const p=event.payload;
  if(p.schema!==PROPOSAL_VERSION || !/^[a-f0-9]{64}$/.test(p.expected_watermark||''))fail('invalid_proposal','Exact proposal schema and native watermark required.');
  if(p.expected_watermark!==watermark)fail('board_changed','Native events changed; prepare a new proposal edition against the current board.');
  const origin=p.proposal;
  if(!origin || !text(origin.owner,120)||!text(origin.id,240)||!Number.isSafeInteger(origin.revision)||origin.revision<1||!/^[a-f0-9]{64}$/.test(origin.digest||''))fail('invalid_proposal_origin','Exact source owner, proposal identity, edition and digest required.');
  if(!text(event.id,200)||!text(event.actor,200)||!text(p.reason,4000))fail('invalid_proposal','Stable event identity, attributed actor and reason required.');
  const task=state.tasks.find(t=>t.id===event.task_id);
  if(!task)fail('task_unavailable','The exact target task is absent.');
  if(!p.changes || Array.isArray(p.changes)||typeof p.changes!=='object'||!Object.keys(p.changes).length||Object.keys(p.changes).length>7)fail('invalid_changes','Choose 1–7 supported task fields.');
  for(const [key,pair] of Object.entries(p.changes)){
    if(!fields.has(key)||!pair||canonical(Object.keys(pair).sort())!==canonical(['after','before']))fail('invalid_changes','Each supported field requires exact before/after values.');
    if(canonical(task[key]??null)!==canonical(pair.before))fail('field_conflict','Task field differs from the cited before value: '+key);
    if(canonical(pair.before)===canonical(pair.after))fail('empty_change','Proposed field is unchanged: '+key);
    const value=pair.after;
    if(['dependsOn','acceptance'].includes(key)){
      if(!Array.isArray(value)||value.length>128||value.some(v=>!text(v,2000)))fail('invalid_changes','Use bounded nonempty text lists.');
      if(key==='dependsOn'&&(value.includes(task.id)||new Set(value).size!==value.length))fail('invalid_dependencies','Self/duplicate dependencies are invalid.');
    }else if(!text(value,8000))fail('invalid_changes','Use bounded nonempty text fields.');
    if(key==='priority'&&!['P0','P1','P2','P3'].includes(value))fail('invalid_priority','Unknown priority.');
    if(key==='column'&&!config.columns.some(c=>c.id===value))fail('invalid_column','Unknown target column.');
  }
  if(Buffer.byteLength(JSON.stringify(event))>64*1024)fail('proposal_size_limit','One atomic proposal event must fit 64 KiB.');
  // Dependencies are validated even when the task is not being moved to Ready.
  const graph=new Map(state.tasks.map(t=>[t.id,t.id===task.id?(p.changes.dependsOn?.after??t.dependsOn):t.dependsOn]));
  for(const dep of p.changes.dependsOn?.after||[])if(!graph.has(dep))fail('invalid_dependencies','Unknown dependency '+dep);
  const seen=new Set(),active=new Set(),stack=[[task.id,false]];
  while(stack.length){const [id,leave]=stack.pop();if(leave){active.delete(id);seen.add(id);continue;}if(active.has(id))fail('dependency_cycle','Proposed dependency graph contains a cycle.');if(seen.has(id))continue;active.add(id);stack.push([id,true]);for(const dep of graph.get(id)||[])if(graph.has(dep))stack.push([dep,false]);}
}
