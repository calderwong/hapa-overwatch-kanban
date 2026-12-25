import {readProposalLog,hash} from './proposal-contract.mjs';
import {readProjectConfig,projectEventsPath,deriveState} from './overwatch-core.mjs';
// One complete edition. Count encoded bytes across all three files, never
// truncate an individual task or drop history to fit the portable view.
export const EXPORT_LIMIT = 4 * 1024 * 1024;
export function snapshotBytes(files, error = 'repository_export: 4 MiB aggregate snapshot cap exceeded') {
  const bytes = Object.values(files).reduce((total, body) => total + Buffer.byteLength(body, 'utf8'), 0);
  if (bytes > EXPORT_LIMIT) throw new Error(error);
  return bytes;
}
const clean=v=>String(v??'').replace(/(?:\/Users\/|\/private\/|\/var\/folders\/)[^\s<>"`]+/g,'[local reference omitted]');
const md=v=>clean(v).replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c])).replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o?.[k]!==undefined).map(k=>[k,o[k]]));
export function portableBoard(config,events,watermark,binding) {
  const state=deriveState(config,events);
  const data={schema:'hapa.repository-board/v1',project:{id:config.id,name:config.name},repository:binding.repository,
    provenance:{owner:'hapa-overwatch-kanban',policy:'hapa.repository-board-policy/v1',sourceEventCount:events.length,sourceEventId:events.at(-1)?.id||null,sourceUpdatedAt:events.at(-1)?.ts||null,sourceSha256:watermark,projection:'allowlisted task fields and strategies; private history and local evidence excluded',authority:'coordination projection; assertions do not grant execution or certify acceptance'},
    columns:state.columns.map(c=>pick(c,['id','label'])),tracks:(config.workTracks||[]).map(t=>pick(t,['id','label','color','description'])),
    tasks:state.tasks.map(t=>({...pick(t,['id','title','description','column','priority','owner','workTracks','dependsOn','acceptance','nextAction']),
      dependencyGates:(t.dependencyGates||[]).map(g=>pick(g,['taskId','requires','reason','outcome'])),
      verification:t.verification?{status:t.verification.status,note:t.verification.note,evidenceCount:t.verification.evidence?.length||0}:null,
      decision:t.decision?pick(t.decision,['question','options','outcome']):null,
      blockedBy:t.workflow?.blockedBy.map(x=>pick(x,['taskId','state','requires']))||[],explicitHoldCount:t.workflow?.explicitBlocks.length||0,
      sourceEventId:t.history.at(-1)?.id||null,updatedAt:t.history.at(-1)?.ts||null,actor:t.history.at(-1)?.actor||null})),
    planning:{...pick(state.planning,['version','preferredId','selectionEventId']),strategies:state.planning.strategies.map(p=>({...pick(p,['id','name','rationale','eventId','updatedAt','actor','revision','unscheduled']),steps:p.steps.map(s=>pick(s,['taskId','phase','kind','reason','position','orderWarnings','column','available']))}))}};
  // Traverse strings only; never stringify a raw event or export comments, payloads or credentials.
  const scrub=v=>typeof v==='string'?clean(v):Array.isArray(v)?v.map(scrub):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,scrub(x)])):v;
  const result=scrub(data);const text=JSON.stringify(result,null,2)+'\n';
  if(/(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]+|sk-[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{12,}|-----BEGIN[^\n]*PRIVATE KEY)/i.test(text)) throw new Error('repository_export: possible credential; publication held');
  return result;
}
export function renderBoardMarkdown(b) {
  const task=id=>b.tasks.find(t=>t.id===id);
  const ref=t=>`[${md(t.id)}](#${t.id}) ${md(t.title)}`;
  let out=`# ${md(b.project.name)}\n\nRepository-linked Kanban and development strategies. **Read-only published projection.**\n\n[Source repository](https://github.com/${b.repository}) · [Structured board](board.json) · [Portable viewer](board.html)\n\nSource last updated: **${md(b.provenance.sourceUpdatedAt)}**. Published by the existing Overwatch owner after changes; GitHub refresh is required. Offline/paused owners cannot publish newer events.\n\nOwner: \`${b.provenance.owner}\` · ${b.provenance.sourceEventCount} events · last event \`${md(b.provenance.sourceEventId)}\`.\nSource SHA-256: \`${b.provenance.sourceSha256}\`. Private log/history and local evidence are intentionally omitted. Git commits retain publication history; these hashes are commitments, not public evidence of private content.\n\n## Kanban\n\n`;
  for(const c of b.columns){const ts=b.tasks.filter(t=>t.column===c.id);out+=`### ${md(c.label)} (${ts.length})\n\n| Task | Tracks | Prerequisites still open |\n| --- | --- | --- |\n`+ts.map(t=>`| ${ref(t)} | ${(t.workTracks||[]).map(md).join(', ')} | ${t.blockedBy.map(x=>md(x.taskId)+': '+md(x.state)).join('; ')||'—'} |`).join('\n')+'\n\n';}
  out+='## Proposed development strategies\n\nOrder is a proposal, not task status or permission. Probe steps may precede full integration prerequisites.\n\n';
  for(const p of b.planning.strategies){out+=`### ${md(p.name)}${p.id===b.planning.preferredId?' — preferred':''}\n\n${md(p.rationale)}\n\nRevision ${p.revision} · ${md(p.actor)} · ${md(p.updatedAt)} · event \`${md(p.eventId)}\`\n\n| Order | Phase / kind | Task | Why here | Order warnings |\n| --- | --- | --- | --- | --- |\n`+p.steps.map(s=>`| ${s.position} | ${md(s.phase)} / ${md(s.kind)} | ${ref(task(s.taskId))} | ${md(s.reason)} | ${s.orderWarnings.map(md).join(', ')||'—'} |`).join('\n')+`\n\nOpen tasks outside this strategy: ${p.unscheduled.map(md).join(', ')||'none'}.\n\n`;}
  out+='## Task details\n\n';
  for(const t of b.tasks){out+=`### ${t.id}\n\n**${md(t.title)}** · ${md(t.column)} · ${md(t.owner)}\n\n${md(t.description)}\n\nNext: ${md(t.nextAction||'See acceptance criteria.')}\n\n`+(t.acceptance||[]).map(a=>`- ${md(a)}`).join('\n')+'\n\n'+(t.dependencyGates||[]).map(g=>`- Requires **${md(g.taskId)} / ${md(g.requires)}**: ${md(g.reason)}${g.outcome?' · outcome: '+md(g.outcome):''}`).join('\n')+`\n\nVerification: ${md(t.verification?.status||'not recorded')} · ${t.verification?.evidenceCount||0} private evidence references. ${md(t.verification?.note||'')}\n\n${t.decision?'Decision: '+md(t.decision.question)+' · outcome: '+md(t.decision.outcome||'not decided')+'\n\n':''}Last task event: \`${md(t.sourceEventId)}\` · ${md(t.actor)} · ${md(t.updatedAt)}.\n\n`;}
  return out;
}
export function renderBoardHtml(b) {
  const data=JSON.stringify(b).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Repository board</title><style>body{font:15px system-ui;background:#0b1423;color:#ecf3ff;margin:24px}button,select{font:inherit;padding:10px;background:#20364e;color:white;border:1px solid #6082a5;border-radius:8px}nav{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0}.columns{display:flex;gap:16px;overflow:auto}.lane{min-width:280px;flex:1}.card{padding:16px;border:1px solid #405672;background:#122238;border-radius:10px;margin:14px 0;white-space:pre-wrap}.step{border-left:3px solid #65d8f5;margin-left:15px;max-width:1000px}.tag{display:inline-block;padding:4px;margin:3px;border:1px solid;border-radius:5px;font-size:11px}small{color:#b9c9df}h3{font-size:16px}a{color:#65d8f5}</style><h1></h1><p id="provenance"></p><p>Saved read-only projection. This file does not connect to your localhost or receive live events. Refresh/download the latest GitHub edition for updates.</p><nav><button id="kanban">Kanban</button><button id="order">Development order</button><select id="strategy" aria-label="Strategy"></select></nav><main></main><script type="application/json" id="data">${data}</script><script>
const b=JSON.parse(document.querySelector('#data').textContent),main=document.querySelector('main');document.querySelector('h1').textContent=b.project.name;document.querySelector('#provenance').textContent=b.provenance.owner+' · '+b.provenance.sourceUpdatedAt+' · '+b.provenance.sourceEventCount+' source events';const select=document.querySelector('#strategy');for(const p of b.planning.strategies){const o=document.createElement('option');o.value=p.id;o.textContent=p.name+(p.id===b.planning.preferredId?' · preferred':'');select.append(o);}select.value=b.planning.preferredId||select.value;let view='kanban';function text(tag,value,parent){const el=document.createElement(tag);el.textContent=value;parent.append(el);return el;}function card(t,parent){const el=text('article','',parent);el.className='card';text('h3',t.id+' · '+t.title,el);text('small',t.column+' · '+t.owner,el);for(const id of t.workTracks||[]){const tr=b.tracks.find(x=>x.id===id);if(tr){const tag=text('span',tr.label,el);tag.className='tag';tag.style.color=tr.color;}}text('p',t.nextAction||t.description,el);if(t.blockedBy.length)text('small','Waiting on '+t.blockedBy.map(x=>x.taskId).join(', '),el);return el;}function render(){main.replaceChildren();main.className=view==='kanban'?'columns':'';if(view==='kanban'){for(const c of b.columns){const lane=text('section','',main);lane.className='lane';text('h2',c.label,lane);b.tasks.filter(t=>t.column===c.id).forEach(t=>card(t,lane));}}else{const p=b.planning.strategies.find(x=>x.id===select.value);if(!p)return;text('p',p.rationale,main);for(const s of p.steps){const el=card(b.tasks.find(t=>t.id===s.taskId),main);el.classList.add('step');const h=document.createElement('h2');h.textContent=s.position+'. '+s.phase+' / '+s.kind;el.prepend(h);text('p',s.reason,el);if(s.orderWarnings.length)text('small','Order warning: '+s.orderWarnings.join(', '),el);}}}document.querySelector('#kanban').onclick=()=>{view='kanban';render();};document.querySelector('#order').onclick=()=>{view='order';render();};select.onchange=()=>{view='order';render();};render();</script></html>`;
}
export async function exportRepositoryBoard(project,binding) {
  const config=await readProjectConfig(project);const snapshot=await readProposalLog(projectEventsPath(project));
  const board=portableBoard(config,snapshot.events,snapshot.watermark,binding);
  const files={'README.md':renderBoardMarkdown(board),'board.json':JSON.stringify(board,null,2)+'\n','board.html':renderBoardHtml(board)};
  const bytes=snapshotBytes(files);
  return {board,files,bytes,digest:hash(JSON.stringify(files)),watermark:snapshot.watermark};
}
