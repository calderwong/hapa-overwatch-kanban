// Only the existing owner service schedules this opt-in publisher. No shells or GUI.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import {ROOT_DIR,projectEventsPath,readProjectConfig} from './overwatch-core.mjs';
import {exportRepositoryBoard,snapshotBytes} from './repository-board.mjs';
// Preserve the previous maximum lifetime payload while permitting larger
// individual editions. A lost acknowledgement cannot refund a reservation.
const LEGACY_MAX_BYTES = 256 * 1024;
const LIFETIME_BYTES = 1000 * LEGACY_MAX_BYTES;
export function reserveSnapshotBytes(receipt, files) {
  const prior = receipt.reservedSnapshotBytes ?? (receipt.totalAttempts ?? 0) * LEGACY_MAX_BYTES;
  if (!Number.isSafeInteger(prior) || prior < 0) throw new Error('Invalid snapshot accounting');
  const next = prior + snapshotBytes(files);
  return next <= LIFETIME_BYTES ? next : null;
}
const dir=path.join(ROOT_DIR,'data','repository-sync');
const bindingPath=path.join(dir,'bindings.json');
const MAX_STATE=16384;
const children=new Set();let stopping=false;
export async function atomicJson(file,value){const body=JSON.stringify(value,null,2)+'\n';if(Buffer.byteLength(body)>MAX_STATE)throw new Error('sync state cap');await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});const temp=file+'.tmp';const h=await fs.open(temp,'w',0o600);try{await h.writeFile(body);await h.sync();}finally{await h.close();}await fs.rename(temp,file);const d=await fs.open(path.dirname(file),'r');try{await d.sync();}finally{await d.close();}}
async function readJson(file,fallback){try{const st=await fs.stat(file);if(st.size>MAX_STATE)throw new Error('sync state cap');return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}}
export async function bindings(){const b=await readJson(bindingPath,{version:'hapa.repository-sync/v1',bindings:[]});if(b.version!=='hapa.repository-sync/v1'||!Array.isArray(b.bindings)||b.bindings.length>4)throw new Error('invalid repository bindings');for(const x of b.bindings){if(!/^[a-zA-Z0-9_-]+$/.test(x.project)||!/^[-\w]+\/[-\w.]+$/.test(x.repository)||!/^\d+$/.test(String(x.repositoryId))||x.branch!=='hapa-board'||x.visibility!=='private'||!x.authorization)throw new Error('invalid scoped repository binding');}return b;}
export async function setBindings(b){await atomicJson(bindingPath,b);}
const receiptPath=id=>path.join(dir,id+'.json');
async function sourceSignature(project,b){const st=await fs.stat(projectEventsPath(project));const config=await readProjectConfig(project);return `${st.size}:${st.mtimeMs}:`+crypto.createHash('sha256').update(JSON.stringify([config,b.repository,b.repositoryId,b.branch])).digest('hex');}
export async function repositorySyncStatus(project){const b=(await bindings()).bindings.find(b=>b.project===project);if(!b)return {configured:false};const r=await readJson(receiptPath(project),{});const pending=r.sourceSignature!==await sourceSignature(project,b);const locked=await fs.stat(path.join(dir,project+'.lock')).then(()=>true,()=>false);return {configured:true,enabled:b.enabled,repository:b.repository,url:`https://github.com/${b.repository}/tree/${b.branch}`,status:!b.enabled?'paused':locked?'publishing-or-locked':pending&&r.status==='synced'?'pending':r.status||'pending',pending,lastPublishedAt:r.lastPublishedAt||null,sourceEventId:r.sourceEventId||null,sourceSha256:r.sourceSha256||null,commit:r.commit||null,attempts:r.failures||0,error:r.error||null,nextAttemptAt:r.nextAttemptAt||null};}
// gh reads its existing keychain/config. Never print/copy a token. Explicit command,
// args and environment; at most one child, 12 seconds, SIGKILL, no shell or retries.
export function githubApi(method,endpoint,body){return new Promise((resolve,reject)=>{if(stopping)return reject(new Error('Publication owner is stopping'));const args=['api','--hostname','github.com','--method',method,endpoint];if(body!==undefined)args.push('--input','-');const child=execFile('/opt/homebrew/bin/gh',args,{timeout:12000,killSignal:'SIGKILL',maxBuffer:2*1024*1024,env:{HOME:process.env.HOME,PATH:'/opt/homebrew/bin:/usr/bin:/bin',GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0',GH_PAGER:'cat',HAPA_BOARD_PUBLISH_ROLE:'transport'}},(err,stdout,stderr)=>{children.delete(child);if(err){const status=/HTTP (\d{3})/.exec(stderr)?.[1];const e=new Error(status?`GitHub HTTP ${status}`:err.killed?'GitHub transport timed out':'GitHub transport unavailable; inspect gh authentication');e.status=Number(status)||null;reject(e);}else{try{resolve(stdout.trim()?JSON.parse(stdout):{});}catch{reject(new Error('GitHub response was not JSON'));}}});children.add(child);child.stdin.on('error',()=>{});child.stdin.end(body===undefined?'':JSON.stringify(body));});}
// Compare-and-swap via non-force fast-forward. A changed remote head refuses.
export async function publishSnapshot(binding,snapshot,api=githubApi,isEnabled=async()=>true){
  snapshotBytes(snapshot.files);
  const root=`repos/${binding.repository}`;const repo=await api('GET',root);
  if(String(repo.id)!==String(binding.repositoryId)||repo.private!==true)throw new Error('Repository identity/privacy changed; publication held');
  let ref;try{ref=await api('GET',`${root}/git/ref/heads/${binding.branch}`);}catch(e){if(e.status!==404)throw e;}
  const previous=ref?await api('GET',`${root}/git/commits/${ref.object.sha}`):null;
  const message=`Hapa board snapshot ${snapshot.digest}`;
  if(previous && !previous.message.startsWith('Hapa board snapshot '))throw new Error('Board branch has foreign changes; reconcile without overwrite');
  if(previous){const tree=await api('GET',`${root}/git/trees/${previous.tree.sha}`);if(tree.truncated||tree.tree.some(x=>!['README.md','board.json','board.html'].includes(x.path)))throw new Error('Board branch contains foreign files; reconcile without overwrite');if(previous.message===message){const exact=Object.entries(snapshot.files).every(([name,body])=>tree.tree.find(x=>x.path===name)?.sha===crypto.createHash('sha1').update(Buffer.concat([Buffer.from('blob '+Buffer.byteLength(body)+'\0'),Buffer.from(body)])).digest('hex'));if(!exact)throw new Error('Remote snapshot content mismatch');return {commit:previous.sha,reused:true};}}
  const tree=await api('POST',`${root}/git/trees`,{tree:Object.entries(snapshot.files).map(([p,content])=>({path:p,mode:'100644',type:'blob',content}))});
  const commit=await api('POST',`${root}/git/commits`,{message,tree:tree.sha,parents:previous?[previous.sha]:[]});
  if(!await isEnabled())throw new Error('Publication paused before remote ref update');
  if(ref)await api('PATCH',`${root}/git/refs/heads/${binding.branch}`,{sha:commit.sha,force:false});
  else await api('POST',`${root}/git/refs`,{ref:`refs/heads/${binding.branch}`,sha:commit.sha});
  const verified=await api('GET',`${root}/git/ref/heads/${binding.branch}`);
  if(verified.object.sha!==commit.sha)throw new Error('Publication acknowledgement changed; reconcile');
  return {commit:commit.sha,reused:false};
}
export async function syncRepository(project,{api=githubApi}={}) {
  const b=(await bindings()).bindings.find(b=>b.project===project);if(!b?.enabled)return {status:'paused'};
  await fs.mkdir(dir,{recursive:true,mode:0o700});const lock=path.join(dir,project+'.lock');
  try{await fs.mkdir(lock,{mode:0o700});}catch(e){if(e.code==='EEXIST')return {status:'locked',error:'Inspect owner process before recovering abandoned lock'};throw e;}
  try{
    const file=receiptPath(project);let r=await readJson(file,{});const signature=await sourceSignature(project,b);
    if(r.status==='synced'&&r.sourceSignature===signature)return r;
    if(r.status==='retention-limit')return r;
    if(r.failures>=3)return {...r,status:'held'};
    if(r.nextAttemptAt && Date.parse(r.nextAttemptAt)>Date.now())return r;
    const today=new Date().toISOString().slice(0,10);if(r.day!==today)r={...r,day:today,publications:0};
    if(r.totalAttempts>=1000){r.status='retention-limit';await atomicJson(file,r);return r;}
    if(r.publications>=200){r.status='daily-limit';await atomicJson(file,r);return r;}
    // Persist attempt before any external effect. Restart cannot erase retries or
    // publication budget; uncertain attempts conservatively consume a slot.
    const beforeAttempt=r;
    r={...r,status:'publishing',failures:(r.failures||0)+1,publications:(r.publications||0)+1,totalAttempts:(r.totalAttempts||0)+1};await atomicJson(file,r);
    try{
      const snapshot=await exportRepositoryBoard(project,b);
      const reservedSnapshotBytes=reserveSnapshotBytes(beforeAttempt,snapshot.files);
      if(reservedSnapshotBytes===null){
        r.status='retention-limit';r.error='Lifetime board byte budget reached';
        await atomicJson(file,r);return r;
      }
      r={...r,reservedSnapshotBytes};
      await atomicJson(file,r);
      const result=await publishSnapshot(b,snapshot,api,async()=>{const current=(await bindings()).bindings.find(x=>x.project===project);return !stopping&&current?.enabled===true&&current.repository===b.repository&&current.repositoryId===b.repositoryId;});
      r={...r,status:'synced',failures:0,error:null,nextAttemptAt:null,sourceSignature:signature,sourceSha256:snapshot.watermark,sourceEventId:snapshot.board.provenance.sourceEventId,lastPublishedAt:new Date().toISOString(),commit:result.commit,bytes:snapshot.bytes};
    }catch(e){r={...r,status:r.failures>=3?'held':'retry-wait',error:e.message,nextAttemptAt:new Date(Date.now()+(r.failures===1?60000:300000)).toISOString()};}
    await atomicJson(file,r);return r;
  }finally{await fs.rmdir(lock);}
}
export async function controlRepositorySync(project,action){const all=await bindings();const b=all.bindings.find(b=>b.project===project);if(!b)throw new Error('No binding');if(action==='pause'||action==='resume'){b.enabled=action==='resume';await setBindings(all);}else if(action==='retry'){const r=await readJson(receiptPath(project),{});await atomicJson(receiptPath(project),{...r,failures:0,nextAttemptAt:null,status:'pending'});}else throw new Error('Use pause, resume or retry');return repositorySyncStatus(project);}
export function startRepositorySync(){let stopped=false,timer;const tick=async()=>{try{const all=await bindings();for(const b of all.bindings){if(stopped)break;if(b.enabled)await syncRepository(b.project);}}catch{/* Keep service available; per-project receipts expose publication failures. */}finally{if(!stopped){timer=setTimeout(tick,15000);timer.unref();}}};timer=setTimeout(tick,5000);timer.unref();return()=>{stopped=true;stopping=true;clearTimeout(timer);for(const child of children)child.kill('SIGKILL');};}
