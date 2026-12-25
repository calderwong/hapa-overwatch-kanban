import test from 'node:test';
import assert from 'node:assert/strict';
import {simulatedGit} from './repository-publication-fixture.mjs';
import {previewReviewedHistory} from './repository-history.mjs';
import {historyFixture} from './repository-history-fixture.mjs';
import {canonical,hash} from './proposal-contract.mjs';
import {publishSnapshot} from './repository-sync.mjs';

test('actual projection and renderers retain chronology, decision supersession and reopened task',()=>{
  const s=previewReviewedHistory(historyFixture()),b=JSON.parse(s.files['board.json']);
  assert.deepEqual(b.history.map(e=>e.id),['e1','e2','e3','e4','e5','e7']);
  assert.equal(b.tasks.find(t=>t.id==='palette').column,'in_progress');
  assert.equal(b.tasks.find(t=>t.id==='palette').decision.outcome,'revised');
  assert.equal(b.history[3].supersedes,'e1');assert.equal(b.history[0].payload.decision.outcome,'early');
  for(const e of b.history){assert.ok(s.files['README.md'].includes(JSON.stringify(e.payload,null,2)));assert.ok(s.files['README.md'].includes('### '+e.id));assert.ok(s.files['board.html'].includes(e.id));}
  const embedded=/<script type="application\/json" id="data">(.*?)<\/script>/s.exec(s.files['board.html'])[1];assert.deepEqual(JSON.parse(embedded),b);
});
test('private nested fields, device URI and private event existence stay out; clean history advances',()=>{
  const s=previewReviewedHistory(historyFixture()),all=JSON.stringify(s.files);
  for(const secret of ['SYNTHETIC-PRIVATE','SYNTHETIC-NESTED','silicon://','fixture-device','private-event','privateBody','"attachments"'])assert.ok(!all.includes(secret),secret);
  assert.equal(s.board.publicHolds.length,1);assert.equal(s.board.publicHolds[0].id,'e6');
  assert.equal(s.board.tasks.find(t=>t.id==='held-task').publicationStatus,'partial-history');
  assert.equal(s.board.tasks.find(t=>t.id==='clean-task').column,'done');
  assert.equal(s.board.history.at(-1).id,'e7');assert.equal(s.board.provenance.historyComplete,null);
});
test('wrong types, unknown nested paths, encoded URLs and stale reviews fail closed per item',()=>{
  for(const attack of [{path:'decision.privateBody',value:'SYNTHETIC-PRIVATE'}, {path:'description',value:{nested:{secret:'SYNTHETIC-PRIVATE'}}}, {path:'description',value:'silicon%253A%252F%252Ffixture-device'}]){
    const b=historyFixture(),e=b.events[3];e.payload.description=attack.value;b.reviews.e4.paths=[attack.path];b.reviews.e4.sourceDigest=hash(canonical(e));
    const s=previewReviewedHistory(b);assert.ok(s.board.publicHolds.some(h=>h.id==='e4'));assert.ok(s.board.history.some(h=>h.id==='e7'));
  }
  const b=historyFixture();b.events[0].payload.description='changed after review';const s=previewReviewedHistory(b);assert.ok(!s.board.history.some(h=>h.id==='e1'));assert.ok(s.board.history.some(h=>h.id==='e7'));
});
test('unresolved real-style pointer cannot masquerade as verified synthetic source',()=>{
  const b=historyFixture();b.events[0].payload.references[0].issuing_brain_id=null;b.reviews.e1.sourceDigest=hash(canonical(b.events[0]));
  const s=previewReviewedHistory(b);assert.ok(!s.board.history.some(h=>h.id==='e1'));assert.ok(s.board.history.some(h=>h.id==='e7'));
});
test('real publication function with injected transport reconciles replay and two lost acknowledgements',async()=>{
  const b=historyFixture(),git=simulatedGit();
  for(let i=0;i<2;i++){
    if(i){b.events[6].payload.title='A second clean edition';b.reviews.e7.sourceDigest=hash(canonical(b.events[6]));}
    const s=previewReviewedHistory(b);git.dropNextAck();await assert.rejects(publishSnapshot(b.binding,s,git.api),/lost ack/);
    const result=await publishSnapshot(b.binding,s,git.api);assert.equal(result.reused,true);assert.equal(git.refWrites,i+1);
    const again=await publishSnapshot(b.binding,previewReviewedHistory(b),git.api);assert.equal(again.reused,true);assert.equal(git.refWrites,i+1);
    assert.deepEqual(Object.fromEntries(git.tree.tree.map(x=>[x.path,x.content])),s.files);
  }
});
