import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
// File-based harness: this Node process, no children, network or live state.
const root=await fs.mkdtemp(path.join(os.tmpdir(),'hapa-proposal-contract-'));
process.env.HAPA_KANBAN_DATA_ROOT=root;
const core=await import('./overwatch-core.mjs');
const contract=await import('./proposal-contract.mjs');
const {withAvatarLock}=await import('./avatar-board-contract.mjs');
after(()=>fs.rm(root,{recursive:true,force:true}));
let serial=0;
async function fixture(){
 const id='board-'+(++serial),config={id,name:id,columns:['backlog','ready','in_progress','review','blocked','done'].map(id=>({id,label:id})),actors:[{id:'tester'}],protocol:{sourceTruthHierarchy:[]}};
 await fs.mkdir(path.join(root,'config/projects'),{recursive:true});await fs.mkdir(path.join(root,'data',id),{recursive:true});await fs.writeFile(path.join(root,'config/projects',id+'.json'),JSON.stringify(config));await fs.writeFile(core.projectEventsPath(id),'');
 await core.appendEvent(id,{id:'seed',type:'task_created',actor:'tester',task_id:'t1',payload:{title:'Old task',column:'backlog',owner:'tester',priority:'P2',acceptance:['Keep evidence'],dependsOn:[]}});
 return id;
}
async function event(id,changes={title:{before:'Old task',after:'Reviewed task'}}){return {id:'proposal-once',type:'task_proposal_applied',actor:'tester',task_id:'t1',payload:{schema:contract.PROPOSAL_VERSION,expected_watermark:(await contract.readProposalLog(core.projectEventsPath(id))).watermark,proposal:{owner:'fixture',id:'proposal:1',revision:1,digest:'a'.repeat(64)},reason:'A specific reviewed improvement',changes},links:[{href:'urn:fixture:evidence'}]};}
test('one multi-field event preserves old state and exact replay after two lost acknowledgements',async()=>{
 const id=await fixture(),e=await event(id,{title:{before:'Old task',after:'Reviewed task'},owner:{before:'tester',after:'Reviewer'},column:{before:'backlog',after:'in_progress'},priority:{before:'P2',after:'P1'}});
 const original=await fs.readFile(core.projectEventsPath(id));await core.appendEvent(id,e);
 for(let i=0;i<2;i++){
  // Simulate lost client receipts, re-open durable owner log before replay.
  const reopened=await contract.readProposalLog(core.projectEventsPath(id));assert.equal(reopened.events.length,2);
  const replay=await core.appendEvent(id,e);assert.equal(replay.id,e.id);
 }
 const state=await core.getProjectState(id),task=state.tasks[0];assert.equal(task.title,'Reviewed task');assert.equal(task.owner,'Reviewer');assert.equal(task.column,'in_progress');assert.equal(task.priority,'P1');assert.equal(task.history.length,2);
 assert.ok((await fs.readFile(core.projectEventsPath(id))).subarray(0,original.length).equals(original));
});
test('intervening unrelated event refuses stale proposal without writing',async()=>{
 const id=await fixture(),e=await event(id);await core.appendEvent(id,{id:'other',type:'task_comment',task_id:'t1',actor:'tester',payload:{body:'Concurrent information'}});const before=await fs.readFile(core.projectEventsPath(id));
 await assert.rejects(core.appendEvent(id,e),/Native events changed/);assert.deepEqual(await fs.readFile(core.projectEventsPath(id)),before);
});
test('all regular writers share the same lock and never steal an abandoned lock',async()=>{
 const id=await fixture(),e=await event(id);await withAvatarLock(core.projectDataDir(id),async()=>{await assert.rejects(core.appendEvent(id,e),/busy/);await assert.rejects(core.appendEvent(id,{type:'task_comment',task_id:'t1',payload:{body:'Unconditional'}}),/busy/);});
 assert.equal((await contract.readProposalLog(core.projectEventsPath(id))).events.length,1);await core.appendEvent(id,e);
});
test('same event ID with altered fields refuses even after board advancement',async()=>{
 const id=await fixture(),e=await event(id);await core.appendEvent(id,e);const altered=structuredClone(e);altered.payload.changes.title.after='Conflict';await assert.rejects(core.appendEvent(id,altered),/different content/);
});
test('partial tails and malformed events refuse without truncation',async()=>{
 const id=await fixture(),e=await event(id);await fs.appendFile(core.projectEventsPath(id),'{"unfinished":');const bytes=await fs.readFile(core.projectEventsPath(id));await assert.rejects(core.appendEvent(id,e),/Incomplete native tail/);assert.deepEqual(await fs.readFile(core.projectEventsPath(id)),bytes);
});
test('before values, unknown fields, ready dependency gates and cycles are enforced',async()=>{
 const id=await fixture();let e=await event(id,{title:{before:'Wrong',after:'No'}});await assert.rejects(core.appendEvent(id,e),/before value/);
 e=await event(id,{surprise:{before:null,after:'No'}});await assert.rejects(core.appendEvent(id,e),/supported field/);
 await core.appendEvent(id,{id:'second',type:'task_created',actor:'tester',task_id:'t2',payload:{title:'Pending dependency',column:'backlog',dependsOn:['t1']}});
 e=await event(id,{dependsOn:{before:[],after:['t2']}});await assert.rejects(core.appendEvent(id,e),/cycle/);
 await core.appendEvent(id,{id:'third',type:'task_created',actor:'tester',task_id:'t3',payload:{title:'Pending dependency',column:'backlog'}});
 e=await event(id,{dependsOn:{before:[],after:['t3']},column:{before:'backlog',after:'ready'}});await assert.rejects(core.appendEvent(id,e),/Ready|ready|dependenc/);
 assert.equal((await core.getProjectState(id)).tasks.find(t=>t.id==='t1').column,'backlog');
});
