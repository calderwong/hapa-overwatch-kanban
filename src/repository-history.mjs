// Opt-in local preview. Native board events remain authoritative; no new store.
import {canonical, hash} from './proposal-contract.mjs';
import {portableBoard, renderBoardMarkdown, renderBoardHtml, snapshotBytes} from './repository-board.mjs';

const token = /^[A-Za-z0-9:_-]{1,160}$/;
const referenceFields = ['reference_id','issuing_brain_id','source_type','original_turn_id','decision_id','artifact_id','artifact_revision','relation'];
const fields = {
  task_created: ['title','description','column','priority','owner','acceptance','decision.question','decision.options','decision.outcome','nextAction'],
  task_updated: ['title','description','priority','acceptance','decision.question','decision.options','decision.outcome','nextAction'],
  task_moved: ['to','reason'], task_blocked: ['reason'], task_unblocked: ['nextColumn','reason'], task_comment: ['body']
};
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fail() { throw new Error('history_review_invalid'); }
function id(s) { if(typeof s !== 'string' || !token.test(s)) fail(); return safeLeaf(s); }
// Deliberately conservative for this narrow preview: no URIs, paths or encoded
// route syntax in released leaf text. Full private-data classification is review.
export function safeLeaf(s) {
  if(typeof s !== 'string' || s.length > 8000 || /[\u0000-\u001f\u007f]/.test(s)) fail();
  let decoded=s; for(let i=0;i<3;i++){try { const next=decodeURIComponent(decoded); if(next===decoded)break;decoded=next; }catch{fail();}}
  if(/(?:[a-z][a-z0-9+.-]*:\/\/|\b(?:localhost|[\w-]+\.local)\b|\b(?:\d{1,3}\.){3}\d{1,3}\b|(?:^|\s)[~\/]\S|[A-Za-z]:\\|\\\\|gh[pousr]_|github_pat_|\bBearer\s|\bsk-[A-Za-z0-9]|PRIVATE KEY|%[0-9a-f]{2}|&#|\\u[0-9a-f]{4})/i.test(decoded)) fail();
  return s;
}
function value(v) { return Array.isArray(v) ? v.map(x=>safeLeaf(x)) : safeLeaf(v); }
function get(o,p) { return p.split('.').reduce((v,k)=>v?.[k],o); }
function put(o,p,v) { const parts=p.split('.'),last=parts.pop(); for(const k of parts)o=o[k]??=Object.create(null);o[last]=v; }
function publicReference(ref, bindings) {
  if(!ref || canonical(Object.keys(ref).sort())!==canonical([...referenceFields].sort()))fail();
  for(const k of referenceFields)if(k==='artifact_revision'){if(!/^sha256:[0-9a-f]{64}$/.test(ref[k]))fail();}else id(ref[k]);
  if(ref.relation!=='reported_source_for_decision')fail();
  const b=bindings[ref.issuing_brain_id];if(!b||b.ownerVerified!==true||b.resolverVerified!==true)fail();
  return {...ref};
}
export function previewReviewedHistory(bundle) {
  if(!bundle||bundle.schema!=='hapa.reviewed-history-preview/v1'||!Array.isArray(bundle.events)||bundle.events.length>200||Buffer.byteLength(JSON.stringify(bundle))>1024*1024)fail();
  const {config,events,reviews,binding,referenceBindings={}}=bundle;
  id(config.id);safeLeaf(config.name);
  if(!/^[-\w]+\/[-\w.]+$/.test(binding.repository))fail();
  const safeConfig={id:config.id,name:config.name,columns:config.columns.map(c=>({id:id(c.id),label:safeLeaf(c.label)}))};
  const seen=new Set(),projected=[],history=[],holds=[],knownTasks=new Set();
  for(const event of events){
    if(seen.has(event.id))throw new Error('duplicate_event_identity');seen.add(event.id);
    const r=reviews?.[event.id];
    // A private event's existence/count/identity is never made public by this adapter.
    if(!r||r.publicExistence!==true||r.sourceDigest!==hash(canonical(event)))continue;
    let header;
    try{
      header={id:id(event.id),task_id:id(event.task_id),actor:id(event.actor),type:id(event.type),ts:safeLeaf(event.ts)};
      if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(event.ts)||!Number.isFinite(Date.parse(event.ts)))fail();
    }catch{continue;}
    try{
      if(r.sourceDigest!==hash(canonical(event))||r.disposition!=='reviewed'||!fields[event.type]||!Array.isArray(r.paths))fail();
      const payload=Object.create(null);
      for(const p of r.paths){if(!fields[event.type].includes(p))fail();put(payload,p,value(get(event.payload,p)));}
      if(event.type==='task_created'){
        if(knownTasks.has(event.task_id)||!payload.title||!payload.column)fail();
      }else if(!knownTasks.has(event.task_id))fail();
      const target=payload.column||payload.to||payload.nextColumn;
      if(target&&!safeConfig.columns.some(c=>c.id===target))fail();
      const refs=(r.referenceIndexes||[]).map(i=>{
        if(!Number.isSafeInteger(i)||i<0)fail();return publicReference(event.payload.references?.[i],referenceBindings);
      });
      if(r.supersedes&&!history.some(h=>h.id===r.supersedes))fail();
      const publicEvent={...header,payload};
      projected.push(publicEvent);knownTasks.add(event.task_id);
      history.push({...publicEvent,references:refs,supersedes:r.supersedes? id(r.supersedes):null,
        edition:r.edition==='sanitized'?'sanitized':'reviewed',notice:safeLeaf(r.publicNotice||'')});
    }catch{
      // No raw exception values, payloads, field names or raw-event hashes escape.
      holds.push({...header,status:'held',reason:'Review or portability check pending'});
    }
  }
  const watermark=hash(canonical({history,holds}));
  const board=portableBoard(safeConfig,projected,watermark,binding);
  board.schema='hapa.repository-board-history-preview/v1';
  board.history=history;board.publicHolds=holds;
  board.provenance={...board.provenance,projection:'reviewed development editions; private fields and event existence excluded unless explicitly reviewed',
    sourceSha256:watermark,watermarkScope:'public projection only; not a digest of the private source log',
    historyComplete:null,coverage:'reviewed public events only; full legacy coverage not asserted'};
  for(const t of board.tasks)t.publicationStatus=holds.some(h=>h.task_id===t.id)?'partial-history':'reviewed-history';
  const blocks=history.map(e=>`### ${e.id}\n\n${e.ts} · ${e.task_id} · ${e.type} · ${e.actor}\n\n${e.supersedes?'Supersedes: '+e.supersedes+'.\n\n':''}${e.edition}: ${e.notice}\n\n\`\`\`json\n${JSON.stringify(e.payload,null,2)}\n\`\`\`\n\nReferences: ${e.references.length?JSON.stringify(e.references):'none'}.\n`).join('\n');
  const holdText=holds.map(h=>`${h.id} · ${h.task_id} · ${h.reason}`).join('\n');
  const md=renderBoardMarkdown(board).replace('Private log/history and local evidence are intentionally omitted.','Reviewed chronology follows; private source fields and local evidence remain omitted.').replace('Source SHA-256:','Public projection SHA-256:')+
    '\n## Reviewed development chronology\n\n'+blocks+'\n## Public review holds\n\n'+(holdText||'none')+'\n';
  const html=renderBoardHtml(board).replace('<main></main>','<main></main><section><h2>Reviewed development chronology</h2><pre>'+escape(blocks)+'\n'+escape(holdText)+'</pre></section>');
  const files={'README.md':md,'board.json':JSON.stringify(board,null,2)+'\n','board.html':html};
  const bytes=snapshotBytes(files,'history_preview_size_limit');
  return {board,files,bytes,digest:hash(JSON.stringify(files)),watermark};
}
