const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeHref = value => /^(https?:\/\/|\/[^/])/.test(value || '') ? value : null;
let projects = [], state = null, busy = false;
let requestedAvatar = new URLSearchParams(location.search).get('avatar');
const tell = (text, error = false) => { $('status').textContent = text; $('status').dataset.error = String(error); };
async function api(url, body) {
  const response = await fetch(url, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}
async function action(work) {
  if (busy) return;
  busy = true; tell('Working…');
  document.querySelectorAll('button').forEach(b => b.disabled = true);
  try { await work(); } catch (error) { tell(error.message, true); if ($('detail').open) $('detailError').textContent = error.message; }
  finally { busy = false; document.querySelectorAll('button').forEach(b => b.disabled = false); }
}
function actor() { const value = $('actor').value.trim(); if (!value) throw new Error('Enter an actor for attribution'); return value; }
async function list() {
  projects = (await api('/v1/avatar-boards')).projects;
  projects.sort((a,b) => a.name.localeCompare(b.name));
  $('avatar').innerHTML = projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  const chosen = projects.find(p => p.subject.avatarId === requestedAvatar) || (!requestedAvatar ? projects.find(p => p.subject.avatarId === 'linden') || projects[0] : null);
  if (!chosen) { state = null; $('board').innerHTML = ''; throw new Error('Avatar board not registered. Use Register new Avatars; no unrelated board was substituted.'); }
  $('avatar').value = chosen.id;
  await refresh();
}
async function refresh() {
  state = (await api(`/v1/projects/${$('avatar').value}/state`)).state;
  requestedAvatar = state.project.subject.avatarId;
  const url = new URL(location); url.searchParams.set('avatar', requestedAvatar); history.replaceState({}, '', url);
  const previous = $('track').value;
  $('track').innerHTML = '<option value="">All workstreams</option>' + state.project.priorityTracks.map(t => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join('');
  $('track').value = previous;
  render(); tell(`Owner read ${new Date().toLocaleTimeString()} · ${state.telemetry.totalEvents} immutable events · no background execution`);
}
function render() {
  $('title').textContent = state.project.name; $('summary').textContent = state.protocol.recordRule;
  const tasks = state.tasks, cycles = tasks.flatMap(t => t.cardCycles || []);
  $('counts').innerHTML = [`${tasks.length} tasks`, `${tasks.filter(t => t.column === 'done').length} done`, `${tasks.filter(t => t.tarot).length} card assignments`, `${cycles.filter(c => c.status === 'generated').length} generated`, `${cycles.filter(c => ['due','prepared','failed','deferred'].includes(c.status)).length} art unresolved`].map(t => `<span class="chip">${esc(t)}</span>`).join('');
  $('links').innerHTML = `<a href="/?project=${encodeURIComponent(state.project.id)}">Full project console</a><a href="/v1/projects/${state.project.id}/state" target="_blank">Owner JSON</a><a href="/v1/projects/${state.project.id}/events" target="_blank">Append-only event history</a>`;
  const query = $('search').value.toLowerCase(), track = $('track').value;
  const filtered = tasks.filter(t => (!track || t.epic === track) && `${t.id} ${t.title} ${t.description} ${t.tarot?.name || ''}`.toLowerCase().includes(query));
  const groupByTrack = $('group').value === 'workstream' && state.project.priorityTracks.length;
  const groups = groupByTrack ? [...state.project.priorityTracks, { id: '', label: 'Other work' }].filter(g => g.id || filtered.some(t => !t.epic)) : state.columns;
  $('board').innerHTML = groups.map(c => {
    const rows = filtered.filter(t => groupByTrack ? (t.epic || '') === c.id : t.column === c.id).sort((a,b) => (a.rank || 99999) - (b.rank || 99999));
    return `<section class="column"><h2>${esc(c.label)} · ${rows.length}</h2>${rows.map(t => `<button class="hapa-card" data-card-type="task" data-granularity="mini" data-state="${esc(t.column)}" data-priority="${esc(t.priority)}" data-task="${esc(t.id)}"><span class="chip">${esc(t.id)} · ${t.rank ? `#${t.rank} · ` : ''}${esc(t.priority)}</span><strong>${esc(t.title)}</strong><small>${esc(t.lane)} · ${esc(t.owner)}</small><small>${esc(t.column)} · ${t.dependsOn.length} prerequisites</small>${t.tarot ? `<div class="tarot">${esc(t.tarot.name)} · ${esc(t.card.status)}</div>` : ''}</button>`).join('') || '<p class="muted">No matching tasks</p>'}</section>`;
  }).join('');
  $('cards').innerHTML = cycles.length ? tasks.flatMap(t => (t.cardCycles || []).map(c => `<div class="ledger-row"><button data-task="${esc(t.id)}">${esc(t.id)} · ${esc(t.tarot?.name || 'No assignment')}</button> <span class="chip">${esc(c.status)}</span><small> ${esc(c.completedAt)} · ${esc(c.completionActor)}</small>${c.asset ? `<p><a href="${esc(c.asset.href)}" target="_blank">View generated image</a> · SHA-256 ${esc(c.asset.sha256)}</p>` : ''}</div>`)).join('') : '<p class="muted">No completion cycles yet. Assigned artwork will be earned through verified work.</p>';
  document.querySelectorAll('[data-task]').forEach(b => b.onclick = () => inspect(b.dataset.task));
}
function inspect(id) {
  const t = state.tasks.find(t => t.id === id);
  $('detailBody').innerHTML = `<p class="eyebrow">${esc(t.id)} · ${esc(t.column)} · rank ${esc(t.rank || 'unranked')}</p><h2 id="detailTitle">${esc(t.title)}</h2><p>${esc(t.description)}</p><h3>Acceptance</h3><ul>${t.acceptance.map(s => `<li>${esc(s)}</li>`).join('')}</ul><p>Prerequisites: ${esc(t.dependsOn.join(', ') || 'none')}</p><p>Owner: ${esc(t.owner)} · node: ${esc(t.node || 'not assigned')}</p>
  ${t.tarot ? `<h3>${esc(t.tarot.name)}</h3><p>${esc(t.tarot.deckVersion)} / ${esc(t.tarot.slotId)} · <strong>${esc(t.card.status)}</strong></p><p>${esc(t.tarot.lens)}</p>` : '<p>No Tarot slot assigned.</p>'}
  ${t.card.asset ? `<img class="card-art" src="${esc(t.card.asset.href)}" alt="Generated completion art for ${esc(t.title)}">` : ''}
  <h3>Evidence and artifacts</h3>${t.artifactLinks.length ? `<ul>${t.artifactLinks.map(l => `<li>${safeHref(l.href) ? `<a href="${esc(l.href)}" target="_blank" rel="noreferrer">${esc(l.label || l.href)}</a>` : esc(l.href)}</li>`).join('')}</ul>` : '<p class="muted">No evidence attached yet.</p>'}
  <p id="detailError" role="alert"></p><label>Outcome / note<textarea id="note"></textarea></label><label>Evidence URL or absolute artifact path<input id="evidence" placeholder="https://… or /absolute/artifact/path"></label>
  <div class="actions"><button id="saveNote">Append note / challenge</button><select id="destination" aria-label="Task destination">${state.columns.map(c => `<option value="${c.id}" ${c.id === t.column ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select><button id="moveTask">Record move</button>${t.column === 'done' && t.tarot ? '<button id="prepare">Prepare / recover card prompt</button>' : ''}</div>
  ${t.card.request ? `<details><summary>Frozen generation packet · ${esc(t.card.requestId)}</summary><pre>${esc(t.card.request.prompt)}</pre><p>Use the permitted in-session image generator. Then attach the actual local image using API/CLI; never fabricate a generated receipt.</p></details><label>Generation outcome<select id="artStatus"><option value="deferred">Deferred</option><option value="failed">Failed</option><option value="generated">Generated: attach local image</option></select></label><label>Local image path (generated only)<input id="artPath"></label><label>Generator / model attribution (generated only)<input id="generator"></label><button id="recordArt">Record card outcome</button>` : ''}
  <h3>Recent history · append-only</h3>${t.history.slice(-12).reverse().map(e => `<p><small>${esc(e.ts)} · ${esc(e.actor)} · ${esc(e.type)}</small><br>${esc(e.payload.body || e.payload.summary || e.payload.reason || '')}</p>`).join('')}<p>Record owner: Hapa Overwatch Kanban · updated ${esc(t.updatedAt)}</p>`;
  if (!$('detail').open) $('detail').showModal();
  $('detail').scrollTop = 0;
  const event = async (type, payload, links = []) => { await api(`/v1/projects/${state.project.id}/events`, { id: crypto.randomUUID(), actor: actor(), task_id: t.id, type, payload, links }); await refresh(); inspect(t.id); };
  $('saveNote').onclick = () => action(async () => { if (!$('note').value.trim()) throw new Error('Write a note first'); await event('task_comment', { body: $('note').value.trim() }); });
  $('moveTask').onclick = () => action(async () => { const evidence = $('evidence').value.trim(); await event('task_moved', { to: $('destination').value, summary: $('note').value.trim() }, evidence ? [{ label: 'Operator evidence', href: evidence }] : []); });
  if ($('prepare')) $('prepare').onclick = () => action(async () => { await api(`/v1/projects/${state.project.id}/tasks/${t.id}/card/prepare`, { actor: actor() }); await refresh(); inspect(t.id); });
  if ($('recordArt')) $('recordArt').onclick = () => action(async () => { await api(`/v1/projects/${state.project.id}/tasks/${t.id}/card/record`, { actor: actor(), requestId: t.card.requestId, status: $('artStatus').value, reason: $('note').value.trim(), localPath: $('artPath').value.trim(), generator: $('generator').value.trim() }); await refresh(); inspect(t.id); });
}
$('close').onclick = () => $('detail').close();
$('avatar').onchange = () => action(refresh);
$('refresh').onclick = () => action(refresh);
$('track').onchange = render; $('search').oninput = render; $('group').onchange = render;
$('sync').onclick = () => action(async () => { await api('/v1/avatar-boards/sync', { apply: true }); await list(); });
$('newTask').onclick = () => action(async () => {
  if (!state) throw new Error('Select a registered board');
  const title = prompt('Task proposal title'); if (!title?.trim()) return;
  const criterion = prompt('What observable result would complete it?'); if (!criterion?.trim()) return;
  await api(`/v1/projects/${state.project.id}/events`, { id: crypto.randomUUID(), actor: actor(), type: 'task_created', task_id: `task-${crypto.randomUUID()}`, protocol: { truthStatus: 'proposed', source: 'avatar-board-ui' }, payload: { title: title.trim(), acceptance: [criterion.trim()], column: 'backlog', owner: state.project.subject.agentId || `avatar:${state.project.subject.avatarId}` } });
  await refresh();
});
await action(list);
// Read-only refresh; never an agent scheduler. Dialog edits are not overwritten.
setInterval(() => { if (!document.hidden && !$('detail').open && !busy && state) void action(refresh); }, 60000);
