import test from 'node:test';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {portableBoard,renderBoardHtml,snapshotBytes,EXPORT_LIMIT} from './repository-board.mjs';import {publishSnapshot,reserveSnapshotBytes} from './repository-sync.mjs';
const config={id:'demo',name:'Demo',columns:[{id:'backlog',label:'Backlog'}]};
const events=[{id:'e1',ts:'2026-12-02',type:'task_created',actor:'Codex',task_id:'a',payload:{title:'Task',description:'/Users/private/secret.txt is local',column:'backlog',acceptance:[]}}, {id:'e2',type:'task_comment',actor:'Private',task_id:'a',payload:{body:'PRIVATE COMMENT NEVER EXPORT'}}];
test('portable snapshot excludes private history and paths; HTML data cannot break script boundary',()=>{const b=portableBoard(config,events,'abc',{repository:'o/r'});const s=JSON.stringify(b);assert.ok(!s.includes('PRIVATE COMMENT'));assert.ok(!s.includes('/Users/'));b.tasks[0].title='</script><script>bad</script>';assert.ok(!renderBoardHtml(b).includes('</script><script>bad'));});
function fake(){let current=null;let commits=new Map(),trees=new Map(),count=0,writes=0;let drop=false;const api=async(method,endpoint,body)=>{if(endpoint==='repos/o/r')return {id:1,private:true};if(method==='GET'&&endpoint.includes('/git/ref/')){if(!current){const e=new Error('404');e.status=404;throw e;}return{object:{sha:current}};}if(method==='GET'&&endpoint.includes('/git/commits/'))return commits.get(endpoint.split('/').at(-1));if(method==='GET'&&endpoint.includes('/git/trees/'))return trees.get(endpoint.split('/').at(-1));if(endpoint.endsWith('/git/trees')){const sha='tree'+(++count);trees.set(sha,{tree:body.tree.map(x=>({...x,sha:crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(x.content)+'\0'),Buffer.from(x.content)])).digest('hex')}))});return{sha};}if(endpoint.endsWith('/git/commits')){const sha='commit'+(++count);commits.set(sha,{sha,message:body.message,tree:{sha:body.tree},parents:body.parents});return{sha};}if(endpoint.includes('/git/refs')){if(method==='PATCH'&&!commits.get(body.sha).parents.includes(current))throw new Error('non-fast-forward');current=body.sha;writes++;if(drop){drop=false;throw new Error('lost acknowledgement');}return{};}throw new Error('unknown route '+endpoint);};return{api,get writes(){return writes;},drop(){drop=true;},mutate(){current='foreign';commits.set(current,{sha:current,message:'Manual foreign change',tree:{sha:'none'}});}};}
const binding={repository:'o/r',repositoryId:'1',branch:'hapa-board'};const snapshot={digest:'digest',files:{'README.md':'board','board.json':'{}','board.html':'html'}};
test('the three UTF-8 files can total exactly 4 MiB; one extra byte refuses before transport',async()=>{
  assert.equal(EXPORT_LIMIT,4*1024*1024);
  const files={'README.md':'é', 'board.json':'{}','board.html':'x'.repeat(EXPORT_LIMIT-4)};
  assert.equal(snapshotBytes(files),EXPORT_LIMIT);
  files['README.md']+='!';
  assert.throws(()=>snapshotBytes(files),/4 MiB/);
  let calls=0;
  await assert.rejects(publishSnapshot(binding,{files,bytes:1},async()=>{calls++;}),/4 MiB/);
  assert.equal(calls,0);
});
test('previous attempts and uncertain deliveries remain charged without an enlarged lifetime budget',()=>{
  const files={...snapshot.files,'board.html':'x'.repeat(300*1024)};
  const first=reserveSnapshotBytes({totalAttempts:2},files);
  assert.equal(first,2*256*1024+snapshotBytes(files));
  assert.equal(reserveSnapshotBytes({totalAttempts:3,reservedSnapshotBytes:first},files),first+snapshotBytes(files));
  assert.equal(reserveSnapshotBytes({totalAttempts:999},files),null);
  assert.throws(()=>reserveSnapshotBytes({reservedSnapshotBytes:-1},files),/accounting/);
});
test('a board larger than the original cap survives offline delivery and exact replay',async()=>{
  const transport=fake(), files={...snapshot.files,'board.html':'x'.repeat(306000)};
  assert.equal((await publishSnapshot(binding,{...snapshot,files},transport.api)).reused,false);
  assert.equal((await publishSnapshot(binding,{...snapshot,files},transport.api)).reused,true);
  assert.equal(transport.writes,1);
});
test('a public repository still fails the private binding guard before any writes',async()=>{
  const calls=[];
  await assert.rejects(publishSnapshot(binding,snapshot,async method=>{
    calls.push(method);return {id:1,private:false};
  }),/privacy changed/);
  assert.deepEqual(calls,['GET']);
});
test('publication and two ambiguous interruptions reconcile without duplicate remote updates',async()=>{const f=fake();for(let i=0;i<2;i++){const s={...snapshot,digest:'d'+i,files:{...snapshot.files,'README.md':'board'+i}};f.drop();await assert.rejects(publishSnapshot(binding,s,f.api),/lost acknowledgement/);const result=await publishSnapshot(binding,s,f.api);assert.equal(result.reused,true);assert.equal(f.writes,i+1);}});
test('privacy mismatch, pause and foreign branch changes refuse before ref mutation',async()=>{const f=fake();await assert.rejects(publishSnapshot({...binding,repositoryId:'2'},snapshot,f.api),/identity/);await assert.rejects(publishSnapshot(binding,snapshot,f.api,async()=>false),/paused/);assert.equal(f.writes,0);f.mutate();await assert.rejects(publishSnapshot(binding,snapshot,f.api),/foreign/);assert.equal(f.writes,0);});
