import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveState } from './overwatch-core.mjs';
import { validateWorkflowEvent } from './workflow.mjs';
const config = {id:'workflow-test',columns:[{id:'backlog'},{id:'ready'},{id:'in_progress'},{id:'done'}],actors:[],protocol:{},workTracks:[{id:'core',label:'Core',color:'#aabbcc'},{id:'audio',label:'Audio',color:'#bbccdd'}]};
let n=0;
const event=(type,id,payload)=>({id:`e${++n}`,type,task_id:id,actor:'Test',ts:'2026-12-02T00:00:00Z',links:[],payload});
const create=(id,payload={})=>event('task_created',id,{title:id,column:'backlog',workTracks:['core'],...payload});
function append(events,e) {const before=deriveState(config,events),after=deriveState(config,[...events,e]);validateWorkflowEvent(config,before,after,e);events.push(e);return after;}
const proof={status:'passed',evidence:['fixture:result'],note:'Targeted fixture passed; not live acceptance.'};
test('multi-track counts preserve unique totals and optional legacy behavior',()=>{
  const s=deriveState(config,[create('a',{workTracks:['core','audio']})]);
  assert.equal(s.workflow.total,1);assert.deepEqual(s.workflow.tracks.map(t=>t.total),[1,1]);
  assert.equal(deriveState({...config,workTracks:undefined},[create('old')]).workflow,null);
});
test('done alone cannot unlock verified dependency; proof and reverse links enable it',()=>{
  const events=[create('a',{column:'done'}),create('b',{dependsOn:['a'],dependencyGates:[{taskId:'a',requires:'verified',reason:'Live evidence required'}]})];
  assert.equal(deriveState(config,events).tasks.find(t=>t.id==='b').workflow.actionable,false);
  assert.throws(()=>append(events,event('task_moved','b',{to:'in_progress'})),/workflow_gate/);
  assert.throws(()=>append(events,event('task_moved','b',{to:'done'})),/workflow_gate/);
  append(events,event('task_updated','a',{verification:proof}));
  const s=append(events,event('task_moved','b',{to:'ready'}));
  assert.equal(s.tasks.find(t=>t.id==='b').workflow.actionable,true);
  assert.equal(s.tasks.find(t=>t.id==='a').workflow.unlocks[0].taskId,'b');
});
test('reject unknown, self, cycles, missing evidence, bad labels and duplicate create',()=>{
  const events=[create('a'),create('b',{dependsOn:['a']})];
  for(const payload of [{dependsOn:['missing']},{dependsOn:['a']},{dependsOn:['b']},{workTracks:['alien']},{verification:{status:'passed',evidence:[],note:'claim'}}])
    assert.throws(()=>append(events,event('task_updated','a',payload)),/workflow_gate/);
  assert.throws(()=>append(events,create('a')),/duplicate/);
});
test('decision readiness is not an outcome; fallback does not pass full-speech gate',()=>{
  const events=[create('research',{column:'done',verification:proof}),create('decision',{decision:{question:'Speech path?',options:['live','fallback'],outcome:null},dependsOn:['research'],dependencyGates:[{taskId:'research',requires:'verified',reason:'Inspect result'}]}),create('full',{dependsOn:['decision'],dependencyGates:[{taskId:'decision',requires:'verified',reason:'Full speech',outcome:'live'}]})];
  assert.deepEqual(deriveState(config,events).workflow.decisionsReady,['decision']);
  assert.throws(()=>append(events,event('task_moved','decision',{to:'done'})),/outcome/);
  append(events,event('task_updated','decision',{decision:{question:'Speech path?',options:['live','fallback'],outcome:'fallback'},verification:proof}));
  let s=append(events,event('task_moved','decision',{to:'done'}));
  assert.equal(s.tasks.find(t=>t.id==='full').workflow.eligible,false);
  s=append(events,event('task_updated','decision',{decision:{question:'Speech path?',options:['live','fallback'],outcome:'live'}}));
  assert.equal(s.tasks.find(t=>t.id==='full').workflow.eligible,true);
});
test('reopening source invalidates dependent readiness without moving its historical column',()=>{
  const events=[create('a',{column:'done',verification:proof}),create('b',{column:'ready',dependsOn:['a']})];
  const s=append(events,event('task_moved','a',{to:'backlog'}));
  assert.equal(s.tasks.find(t=>t.id==='b').column,'ready');
  assert.equal(s.tasks.find(t=>t.id==='b').workflow.actionable,false);
  assert.deepEqual(s.workflow.stateConflicts,['b']);
  assert.throws(()=>append(events,event('task_moved','b',{to:'in_progress',readinessWaiver:{reason:'skip',approvedBy:'Test'}})),/workflow_gate/);
});
test('explicit external blockers survive metadata edits',()=>{
  const events=[create('a'),event('task_blocked','a',{reason:'Owner permission pending'})];
  assert.throws(()=>append(events,event('task_moved','a',{to:'ready'})),/workflow_gate/);
  const s=append(events,event('task_unblocked','a',{nextColumn:'ready'}));
  assert.equal(s.tasks[0].workflow.eligible,true);
});
test('stale editor refused and reopened ancestor blocks transitive descendants',()=>{
  const events=[create('a',{column:'done'}),create('b',{column:'done',dependsOn:['a']}),create('c',{column:'ready',dependsOn:['b']})];
  assert.throws(()=>append(events,event('task_updated','a',{expectedEventId:'obsolete',nextAction:'overwrite'})),/changed since read/);
  const s=append(events,event('task_moved','a',{to:'backlog'}));
  assert.equal(s.tasks.find(t=>t.id==='c').workflow.eligible,false);
  assert.equal(s.tasks.find(t=>t.id==='c').workflow.blockedBy[0].state,'upstream prerequisites reopened');
});
