const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderStrategies(host,state,append,reload,openTask,preferences,save) {
  const planning=state.planning; const plans=planning.strategies;
  const chosen=plans.find(p=>p.id===preferences.strategy)||plans.find(p=>p.id===planning.preferredId)||plans[0];
  const compare=plans.find(p=>p.id===preferences.compare && p.id!==chosen?.id);
  const task=id=>state.tasks.find(t=>t.id===id);
  const option=(p,id)=>`<option value="${esc(p.id)}" ${p.id===id?'selected':''}>${esc(p.name)}${p.id===planning.preferredId?' · preferred':''}</option>`;
  const lane=p=>`<section class="strategy-lane"><h2>${esc(p.name)}</h2><p>${esc(p.rationale)}</p><p class="strategy-meta">Revision ${p.revision} · ${esc(p.actor)} · ${esc(p.updatedAt)} · ${p.steps.length} steps</p><ol class="strategy-chain">${p.steps.map(s=>{const t=task(s.taskId);return `<li class="strategy-step ${s.kind==='probe'?'strategy-probe':''}"><div class="strategy-number">${s.position}</div><article><div class="strategy-phase">${esc(s.phase)} · ${s.kind==='probe'?'Exploratory probe':'Delivery'} · ${esc(t.column)}</div><button class="task-title-button" data-strategy-task="${esc(s.taskId)}">${esc(s.taskId)} · ${esc(t.title)}</button><div class="track-chips">${(t.workTracks||[]).map(id=>{const tr=state.workflow.tracks.find(t=>t.id===id);return tr?`<span class="track-chip" style="--track:${esc(tr.color)}">${esc(tr.label)}</span>`:'';}).join('')}</div><p>${esc(s.reason)}</p><small>${t.workflow?.actionable?'Dependencies clear now':t.column==='done'?'Recorded done; inspect evidence':`Current prerequisites: ${esc(t.workflow?.blockedBy.map(x=>x.taskId).join(', ')||'review / external hold')}`}</small>${s.orderWarnings.length?`<p class="workflow-wait">${s.kind==='probe'?'Probe before full acceptance prerequisites':'Order conflict — prerequisites not scheduled earlier'}: ${s.orderWarnings.map(esc).join(', ')}. Gates remain in force.</p>`:''}</article></li>`;}).join('')}</ol><details><summary>${p.unscheduled.length} open tasks outside this strategy</summary>${p.unscheduled.map(id=>`<button class="task-ref" data-strategy-task="${esc(id)}">${esc(id)} · ${esc(task(id).title)}</button>`).join('')||'<p>All open tasks included.</p>'}</details></section>`;
  host.innerHTML=`<div class="strategy-controls"><label>Strategy<select id="strategy-select" aria-label="Strategy">${plans.map(p=>option(p,chosen?.id)).join('')}</select></label><label>Compare with<select id="strategy-compare" aria-label="Compare with"><option value="">No comparison</option>${plans.filter(p=>p.id!==chosen?.id).map(p=>option(p,compare?.id)).join('')}</select></label><button id="strategy-new">New strategy</button>${chosen?'<button id="strategy-edit">Edit order & rationale</button><button id="strategy-clone">Clone strategy</button><button id="strategy-prefer">Use as preferred</button>':''}</div><p class="workflow-count">Strategy order expresses intent, not task status, authorization or an automatic schedule. All tasks remain visible here; track filters apply to Kanban. Repeated task IDs distinguish a probe from final delivery.</p><p id="strategy-status" role="status"></p><div class="strategy-comparison ${compare?'two-plans':''}">${chosen?lane(chosen):'<p>No saved strategies yet. Create one to propose a development order.</p>'}${compare?lane(compare):''}</div>`;
  host.querySelector('#strategy-select').onchange=e=>{preferences.strategy=e.target.value;save();};
  host.querySelector('#strategy-compare').onchange=e=>{preferences.compare=e.target.value;save();};
  host.querySelectorAll('[data-strategy-task]').forEach(b=>b.onclick=()=>openTask(b.dataset.strategyTask));
  host.querySelector('#strategy-new').onclick=()=>edit(null,false);
  if(chosen){
    host.querySelector('#strategy-edit').onclick=()=>edit(chosen,false);
    host.querySelector('#strategy-clone').onclick=()=>edit(chosen,true);
    host.querySelector('#strategy-prefer').onclick=()=>{
      const dlg=document.querySelector('#workflow-detail');
      dlg.innerHTML=`<form><h2>Prefer ${esc(chosen.name)}</h2><p>This sets the shared proposal for discussion. Task statuses and dependency gates stay unchanged.</p><label>Attribution<input name="actor" value="Calder" required></label><button type="submit">Save preference</button><button type="button" id="strategy-cancel">Cancel</button><p role="status"></p></form>`;
      dlg.querySelector('#strategy-cancel').onclick=()=>dlg.close();
      dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();await submit(dlg,{type:'strategy_selected',actor:new FormData(e.target).get('actor'),payload:{strategyId:chosen.id,expectedEventId:planning.selectionEventId}});};dlg.showModal();
    };
  }
  async function submit(dlg,event) {
    const status=dlg.querySelector('[role=status]');const button=dlg.querySelector('[type=submit]');button.disabled=true;status.textContent='Saving strategy revision…';
    try{await append({id:'strategy-'+crypto.randomUUID(),...event});dlg.close();await reload();}catch(e){status.textContent=e.message;button.disabled=false;}
  }
  function edit(p,clone){
    const dlg=document.querySelector('#workflow-detail');
    const rows=(p?.steps||[]).map(s=>({...s}));
    dlg.innerHTML=`<form id="strategy-form"><div class="workflow-detail-head"><h2>${clone?'Clone':p?'Edit':'New'} strategy</h2><button type="button" id="strategy-cancel">Cancel</button></div><label>Name<input name="name" value="${esc(p?(clone?p.name+' — alternative':p.name):'')}" required maxlength="160"></label><label>Rationale<textarea name="rationale" required rows="3">${esc(p?.rationale||'')}</textarea></label><p>Use ↑ / ↓ to reorder. A probe records an early experiment; delivery remains subject to all task gates.</p><div id="strategy-rows"></div><label>Add task<select id="strategy-task-picker">${state.tasks.map(t=>`<option value="${esc(t.id)}">${esc(t.id)} · ${esc(t.title)}</option>`).join('')}</select></label><button type="button" id="strategy-add-step">Add step</button><label>Attribution<input name="actor" required value="Calder"></label><button type="submit">Save strategy revision</button><p role="status"></p></form>`;
    const rowHost=dlg.querySelector('#strategy-rows');
    function draw(){rowHost.innerHTML=rows.map((s,i)=>`<fieldset class="strategy-edit-step"><legend>${i+1}. ${esc(s.taskId)} · ${esc(task(s.taskId)?.title)}</legend><div class="strategy-row-actions"><button type="button" data-up="${i}" ${i===0?'disabled':''} aria-label="Move step ${i+1} up">↑</button><button type="button" data-down="${i}" ${i===rows.length-1?'disabled':''} aria-label="Move step ${i+1} down">↓</button><button type="button" data-remove="${i}">Remove step ${i+1}</button></div><label>Phase<input data-field="phase" data-i="${i}" value="${esc(s.phase)}" required></label><label>Step kind<select data-field="kind" data-i="${i}"><option value="delivery" ${s.kind==='delivery'?'selected':''}>Delivery</option><option value="probe" ${s.kind==='probe'?'selected':''}>Exploratory probe</option></select></label><label>Why here<textarea data-field="reason" data-i="${i}" required>${esc(s.reason)}</textarea></label></fieldset>`).join('');
      rowHost.querySelectorAll('[data-field]').forEach(el=>el.oninput=()=>{rows[Number(el.dataset.i)][el.dataset.field]=el.value;});
      rowHost.querySelectorAll('[data-up]').forEach(el=>el.onclick=()=>{const i=+el.dataset.up;[rows[i-1],rows[i]]=[rows[i],rows[i-1]];draw();});
      rowHost.querySelectorAll('[data-down]').forEach(el=>el.onclick=()=>{const i=+el.dataset.down;[rows[i+1],rows[i]]=[rows[i],rows[i+1]];draw();});
      rowHost.querySelectorAll('[data-remove]').forEach(el=>el.onclick=()=>{rows.splice(+el.dataset.remove,1);draw();});
    }draw();
    dlg.querySelector('#strategy-add-step').onclick=()=>{rows.push({taskId:dlg.querySelector('#strategy-task-picker').value,phase:'New phase',kind:'delivery',reason:''});draw();rowHost.lastElementChild.scrollIntoView({block:'nearest'});};
    dlg.querySelector('#strategy-cancel').onclick=()=>dlg.close();
    dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);const id=p&&!clone?p.id:'plan-'+crypto.randomUUID();preferences.strategy=id;await submit(dlg,{type:'strategy_saved',actor:f.get('actor'),payload:{expectedEventId:p&&!clone?p.eventId:null,strategy:{id,name:f.get('name'),rationale:f.get('rationale'),steps:rows}}});};dlg.showModal();
  }
}
