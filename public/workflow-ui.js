import { renderStrategies } from './strategy-ui.js';
import { secondBrainProgress } from './second-brain-progress.js';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let preferences = {};
let currentProject;
export function renderWorkflow(state, board, append, reload) {
  const key = `hapa-work-tracks:${state.project.id}`;
  if (currentProject !== state.project.id) {
    currentProject = state.project.id;
    try { preferences = JSON.parse(localStorage.getItem(key) || '{}'); } catch { preferences = {}; }
    const params = new URLSearchParams(location.search);
    if (params.has('view')) preferences.view = params.get('view');
    if (params.has('strategy')) preferences.strategy = params.get('strategy');
    if (params.has('tracks')) preferences.tracks = params.get('tracks').split(',').filter(Boolean);
  }
  const tracks = state.workflow.tracks;
  const selected = (preferences.tracks || []).filter(id => tracks.some(t => t.id === id));
  const save = () => {
    localStorage.setItem(key, JSON.stringify(preferences));
    const u = new URL(location.href); u.searchParams.set('tracks', (preferences.tracks || []).join(','));
    u.searchParams.set('view', preferences.view || 'kanban');
    if(preferences.strategy) u.searchParams.set('strategy',preferences.strategy);
    history.replaceState(null, '', u);
    renderWorkflow(state, board, append, reload);
  };
  const chip = id => { const t = tracks.find(t => t.id === id); return t ? `<span class="track-chip" style="--track:${esc(t.color)}">${esc(t.label)}</span>` : ''; };
  const ref = id => { const t = state.tasks.find(t => t.id === id); return `<button type="button" class="task-ref" data-open="${esc(id)}">${esc(id)} · ${esc(t?.title || 'Unknown')}</button>`; };
  const tasks = state.tasks.filter(t => (!selected.length || t.workTracks?.some(id => selected.includes(id))) && (!preferences.hideDone || t.column !== 'done') && (!preferences.actionable || t.workflow?.actionable) && (!preferences.search || `${t.id} ${t.title} ${t.description}`.toLowerCase().includes(preferences.search.toLowerCase())));
  function card(t) {
    const w = t.workflow;
    return `<article class="workflow-card" style="--track:${esc(tracks.find(x => x.id === t.workTracks?.[0])?.color || '#9aa9bd')}" data-task-id="${esc(t.id)}">
      <div class="workflow-card-head"><span>${esc(t.id)}</span><span>${esc(t.priority)} · ${esc(t.owner)}</span></div>
      <button type="button" class="task-title-button" data-open="${esc(t.id)}">${esc(t.title)}</button>
      <div class="track-chips">${(t.workTracks || []).map(chip).join('')}</div>
      <p class="workflow-summary">${esc(t.nextAction || t.description)}</p>
      <div class="workflow-state">${t.column === 'done' ? 'Completed scoped outcome' : w.decisionReady ? 'Decision enabled · review evidence' : w.actionable ? 'Dependencies clear' : w.explicitBlocks.length ? 'External hold' : w.blockedBy.length ? `Waiting on ${w.blockedBy.length} prerequisite${w.blockedBy.length === 1 ? '' : 's'}` : 'Awaiting review / held'}</div>
      ${w.blockedBy.length ? `<p class="workflow-wait">${w.blockedBy.map(d => `${esc(d.taskId)}: ${esc(d.state)}`).join('<br>')}</p>` : ''}
      <div class="workflow-card-foot"><span>Enables ${w.unlocks.length}</span><button type="button" data-open="${esc(t.id)}">Details & dependencies</button></div>
    </article>`;
  }
  function columns(list) { return `<div class="workflow-columns">${state.columns.map(c => { const rows = list.filter(t => t.column === c.id); return `<section class="workflow-column"><h3>${esc(c.label)} <span>${rows.length}</span></h3>${rows.map(card).join('') || '<p class="empty-lane">No matching tasks</p>'}</section>`; }).join('')}</div>`; }
  board.classList.add('workflow-board');
  board.innerHTML = `<div class="workflow-toolbar">
    <div id="repository-sync-panel"></div>
    ${secondBrainProgress(state)}
    <div class="workflow-view-switch" aria-label="Board view"><button data-view="kanban" aria-pressed="${preferences.view!=='strategy'}">Kanban</button><button data-view="strategy" aria-pressed="${preferences.view==='strategy'}">Development order</button></div>
    <div class="workflow-track-picker"><button type="button" data-track="all" aria-pressed="${!selected.length}">All tracks <strong>${state.tasks.length}</strong></button>${tracks.map(t => `<button type="button" data-track="${esc(t.id)}" style="--track:${esc(t.color)}" aria-pressed="${selected.includes(t.id)}"><span class="track-dot"></span>${esc(t.label)} <strong>${t.total}</strong><small>${t.done} done · ${t.actionable} available</small></button>`).join('')}</div>
    <div class="workflow-options"><label>Find <input id="workflow-search" type="search" value="${esc(preferences.search || '')}" placeholder="Task or intention"></label><label><input id="workflow-group" type="checkbox" ${preferences.group ? 'checked' : ''}> Group by track</label><label><input id="workflow-actionable" type="checkbox" ${preferences.actionable ? 'checked' : ''}> Dependencies clear</label><label><input id="workflow-hide-done" type="checkbox" ${preferences.hideDone ? 'checked' : ''}> Hide done</label><button type="button" id="workflow-add">Add task</button></div>
    <p class="workflow-count">${tasks.length} unique tasks shown / ${state.tasks.length} total. Track selection matches any selected track. Shared tasks appear in each applicable group. Availability is coordination guidance, not permission to execute.</p>
    <details class="workflow-next"><summary>Next available work (${state.workflow.actionable.length}) · Enabled decisions (${state.workflow.decisionsReady.length})</summary><div class="workflow-next-grid"><div><h3>Available within this focus</h3>${tasks.filter(t => t.workflow.actionable).map(t => ref(t.id)).join('') || '<p>No available work in this focus.</p>'}</div><div><h3>Decisions enabled by completed evidence</h3>${state.workflow.decisionsReady.map(ref).join('') || '<p>No decisions enabled yet. Open a decision card to see its prerequisites.</p>'}</div></div></details>
    ${state.workflow.stateConflicts.length ? `<details class="workflow-conflicts"><summary>${state.workflow.stateConflicts.length} historical status / dependency conflicts</summary><p>Existing status has been preserved. These cards are not available until their prerequisites clear; inspect their retained progress before resuming.</p>${state.workflow.stateConflicts.map(ref).join('')}</details>` : ''}
  </div>
  ${preferences.view === 'strategy' ? '<div id="strategy-view"></div>' : preferences.group ? tracks.filter(t => !selected.length || selected.includes(t.id)).map(t => `<section class="track-swimlane"><h2 style="--track:${esc(t.color)}">${esc(t.label)} <small>${esc(t.description)}</small></h2>${columns(tasks.filter(x => x.workTracks.includes(t.id)))}</section>`).join('') : columns(tasks)}
  <dialog id="workflow-detail" class="workflow-dialog"></dialog>`;
  const sync=state.repositorySync;
  if(sync?.configured){
    const panel=board.querySelector('#repository-sync-panel');
    panel.innerHTML=`<div class="repository-sync"><strong>Repository board</strong> <a href="${esc(sync.url||'#')}" target="_blank" rel="noreferrer">Open on GitHub ↗</a><span>${esc(sync.status)}${sync.pending?' · unpublished changes':''}</span><small>Last confirmed publication: ${esc(sync.lastPublishedAt||'none')} · ${esc(sync.sourceEventId||'no source receipt')}</small>${sync.error?`<p>${esc(sync.error)}</p>`:''}<button id="repository-sync-toggle">${sync.enabled?'Pause publication':'Resume publication'}</button>${['held','retry-wait'].includes(sync.status)?'<button id="repository-sync-retry">Retry publication</button>':''}<span role="status" id="repository-sync-result"></span></div>`;
    const control=async action=>{const status=panel.querySelector('[role=status]');status.textContent='Updating publication control…';try{const response=await fetch(`/v1/projects/${state.project.id}/repository-sync`,{method:'POST',headers:{'Content-Type':'application/json','X-Hapa-Intent':'repository-sync-control'},body:JSON.stringify({action})});const result=await response.json();if(!result.ok)throw new Error(result.error);await reload();}catch(e){status.textContent=e.message;}};
    panel.querySelector('#repository-sync-toggle').onclick=()=>control(sync.enabled?'pause':'resume');
    const retry=panel.querySelector('#repository-sync-retry');if(retry)retry.onclick=()=>control('retry');
  }
  board.querySelectorAll('[data-track]').forEach(b => b.onclick = () => { preferences.tracks = b.dataset.track === 'all' ? [] : selected.includes(b.dataset.track) ? selected.filter(x => x !== b.dataset.track) : [...selected, b.dataset.track]; save(); });
  for (const [id, field] of [['workflow-group','group'],['workflow-actionable','actionable'],['workflow-hide-done','hideDone']]) board.querySelector(`#${id}`).onchange = e => { preferences[field] = e.target.checked; save(); };
  board.querySelector('#workflow-search').onchange = e => { preferences.search = e.target.value; save(); };
  board.querySelector('#workflow-add').onclick = () => open(null);
  board.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  board.querySelectorAll('[data-view]').forEach(b => b.onclick = () => {preferences.view=b.dataset.view;save();});
  if(preferences.view==='strategy') renderStrategies(board.querySelector('#strategy-view'),state,append,reload,open,preferences,save);
  function open(id) {
    const t = state.tasks.find(x => x.id === id);
    const dlg = board.querySelector('#workflow-detail');
    if (dlg.open) dlg.close();
    dlg.innerHTML = `<form id="workflow-edit"><div class="workflow-detail-head"><h2>${t ? esc(t.id) : 'New task'}</h2><button type="button" id="workflow-close">Close</button></div>
      ${t ? `<div class="track-chips">${t.workTracks.map(chip).join('')}</div><p>${esc(t.description)}</p><h3>Acceptance</h3><ul>${t.acceptance.map(a => `<li>${esc(a)}</li>`).join('')}</ul><h3>Prerequisites</h3>${t.workflow.dependencies.map(d => `<div class="workflow-dependency">${ref(d.taskId)}<span>${d.satisfied ? 'Satisfied' : esc(d.state)} · requires ${esc(d.requires)}</span><p>${esc(d.reason)}</p></div>`).join('') || '<p>No task prerequisites.</p>'}${t.workflow.explicitBlocks.map(b => `<p class="workflow-wait">External hold: ${esc(b.reason)}</p>`).join('')}<details><summary>Retained progress history (${t.comments.length} notes)</summary>${t.comments.slice(-5).map(c => `<p><strong>${esc(c.actor)} · ${esc(c.ts)}</strong></p><p>${esc(c.body)}</p>`).join('') || '<p>No progress notes yet.</p>'}</details><h3>Recorded verification</h3><p>${esc(t.verification?.status || 'Not recorded')} · ${esc(t.verification?.note || 'No verification assertion supplied.')}</p>${(t.verification?.evidence || []).map(x => `<p class="workflow-evidence">${esc(x)}</p>`).join('')}<h3>Enables next</h3>${t.workflow.unlocks.map(x => ref(x.taskId)).join('') || '<p>No recorded dependents.</p>'}` : ''}
      <details ${t ? '' : 'open'}><summary>${t ? 'Edit tracks, dependencies and evidence' : 'Task fields'}</summary>
      <label>Title<input name="title" required value="${esc(t?.title || '')}"></label>
      <label>Intention / description<textarea name="description" rows="3">${esc(t?.description || '')}</textarea></label>
      <label>Acceptance criteria (one per line)<textarea name="acceptance" rows="3">${esc(t?.acceptance?.join('\n') || '')}</textarea></label><label>Next executable action<textarea name="nextAction" rows="2">${esc(t?.nextAction || '')}</textarea></label>
      <fieldset><legend>Work tracks (choose all that apply)</legend>${tracks.map(track => `<label class="workflow-check"><input type="checkbox" name="tracks" value="${esc(track.id)}" ${t?.workTracks?.includes(track.id) ? 'checked' : ''}>${esc(track.label)}</label>`).join('')}</fieldset>
      <label>Dependencies: task ID | done or verified | why it blocks | required decision outcome (optional)<textarea name="dependencies" rows="4" placeholder="hh-la-01 | verified | Exact model identity is required">${esc((t?.dependsOn || []).map(id => { const g = t.dependencyGates?.find(g => g.taskId === id); return `${id} | ${g?.requires || 'done'} | ${g?.reason || 'Required predecessor'}${g?.outcome ? ' | ' + g.outcome : ''}`; }).join('\n'))}</textarea></label>
      <label>Verification<select name="verification">${['pending','passed','failed'].map(s => `<option ${s === (t?.verification?.status || 'pending') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label>Evidence references (one path or URL per line)<textarea name="evidence" rows="3">${esc(t?.verification?.evidence?.join('\n') || '')}</textarea></label>
      <label>Test result / limitations<textarea name="note" rows="2">${esc(t?.verification?.note || '')}</textarea></label>
      ${t?.decision ? `<h3>${esc(t.decision.question)}</h3><label>Decision outcome<select name="outcome"><option value="">Not decided</option>${t.decision.options.map(o => `<option value="${esc(o)}" ${o === t.decision.outcome ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` : ''}
      <label>Attribution<input name="actor" value="Calder" required></label>
      <button type="submit">Append changes</button></details>
      <p id="workflow-edit-status" role="status"></p>
      ${t ? `<label>Move task<select id="workflow-move" aria-label="Move task"><option value="">Choose status…</option>${state.columns.map(c => `<option value="${esc(c.id)}">${esc(c.label)}</option>`).join('')}</select></label><p>Moving into Ready, In Progress or Done checks prerequisites. A decision also needs its recorded outcome and evidence. External holds must be explicitly resolved.</p>` : ''}
    </form>`;
    dlg.querySelector('#workflow-close').onclick = () => dlg.close();
    dlg.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    dlg.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const f = new FormData(e.target); const status = dlg.querySelector('#workflow-edit-status');
      const dependencyGates = String(f.get('dependencies')).split('\n').filter(s => s.trim()).map(line => { const [taskId, requires, reason, outcome] = line.split('|').map(s => s.trim()); return {taskId, requires: requires || 'done', reason: reason || 'Required predecessor', ...(outcome ? {outcome} : {})}; });
      const payload = {...(t ? {expectedEventId:t.history.at(-1).id} : {}),title:f.get('title'),description:f.get('description'),acceptance:String(f.get('acceptance')).split('\n').map(s=>s.trim()).filter(Boolean),nextAction:f.get('nextAction'),workTracks:f.getAll('tracks'),dependsOn:dependencyGates.map(g => g.taskId),dependencyGates,
        verification:{status:f.get('verification'),evidence:String(f.get('evidence')).split('\n').map(s => s.trim()).filter(Boolean),note:f.get('note')}};
      if (t?.decision) payload.decision = {...t.decision, outcome:f.get('outcome') || null};
      const taskId = t?.id || `task-${crypto.randomUUID()}`;
      if (!t) Object.assign(payload,{column:'backlog',owner:f.get('actor'),priority:'P2',tags:['manual']});
      status.textContent = 'Saving append-only update…';
      const submit = dlg.querySelector('[type=submit]'); submit.disabled = true;
      try { await append({id:`workflow-${crypto.randomUUID()}`,type:t?'task_updated':'task_created',actor:f.get('actor'),task_id:taskId,payload}); dlg.close(); await reload(); }
      catch (err) { status.textContent = err.message; submit.disabled = false; }
    };
    if (t) dlg.querySelector('#workflow-move').onchange = async e => {
      if (!e.target.value) return;
      const status = dlg.querySelector('#workflow-edit-status'); status.textContent = 'Checking prerequisites…'; e.target.disabled = true;
      try { await append({id:`workflow-${crypto.randomUUID()}`,type:'task_moved',actor:dlg.querySelector('[name=actor]').value,task_id:t.id,payload:{to:e.target.value,expectedEventId:t.history.at(-1).id}}); dlg.close(); await reload(); }
      catch(err) {status.textContent=err.message;e.target.disabled=false;e.target.value='';}
    };
    dlg.showModal();
  }
}
