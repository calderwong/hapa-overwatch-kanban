const project = 'hapa-reset-sprint-2026-12-19';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n = v => Number.isSafeInteger(v) && v >= 0 ? v.toLocaleString('en-US') : 'Not verified';
const states = {working:'In progress', waiting:'Waiting', verified:'Verified', partial:'Partial', blocked:'Blocked', unknown:'Unknown'};
const stages = [
  ['RS-10','1. Reconcile sources','Enumerate source histories and compare exact IDs and content.'],
  ['RS-11','2. Recover turns','Verify recovered rows and disclose unresolved gaps.'],
  ['RS-13','3. Mine skills','Account for every eligible turn and link the evidence.'],
  ['RS-13','4. Update downstream views','Verify Living Résumé and other dependent views against the new actuals.']
];
// A count is not proof. Gate-specific reconciliation, its cutoff and an independent readback must all be present.
export function coverageGate(gate) {
  if (!gate) return 'Not verified';
  const {expected, matched, missing, extra, duplicate, mismatch, unchecked, cutoff, scope, evidence, independent, listingComplete} = gate;
  const counts = [expected, matched, missing, extra, duplicate, mismatch, unchecked];
  if (![matched, missing, extra, duplicate, mismatch, unchecked].every(v => Number.isSafeInteger(v) && v >= 0)) return 'Not verified';
  if (missing || extra || duplicate || mismatch) return 'Gaps found';
  if (!counts.every(v => Number.isSafeInteger(v) && v >= 0) || matched !== expected || unchecked || listingComplete !== true) return 'Partial';
  if (typeof cutoff !== 'string' || !Number.isFinite(Date.parse(cutoff)) || typeof scope !== 'string' || !scope.trim() || typeof evidence !== 'string' || !evidence.trim()) return 'Not verified';
  if (independent?.result !== 'verified' || typeof independent.evidence !== 'string' || !independent.evidence.trim() || independent.evidence === evidence || independent.scope !== scope || independent.cutoff !== cutoff || independent.expected !== expected || independent.matched !== matched) return 'Awaiting independent check';
  return 'Verified';
}
export function secondBrainProgress(state) {
  if (state.project.id !== project) return '';
  const gate = state.tasks.find(t => t.id === 'RS-10');
  const receipt = [...(gate?.history || [])].reverse().find(e =>
    e.actor === 'loom' && e.payload?.secondBrainProgress?.schema === 'hapa.second-brain.progress/1');
  const p = receipt?.payload.secondBrainProgress || {};
  const baseline = p.baseline || {};
  const status = s => states[s?.status] || states.unknown;
  const phases = Array.isArray(p.stages) ? p.stages : [];
  const prioritySources = Array.isArray(p.prioritySources) ? p.prioritySources : [];
  const fullyReconciled = prioritySources.length === 2 && prioritySources.every(row =>
    ['integrity', 'chats', 'turns'].every(k => coverageGate(row.checks?.[k]) === 'Verified'));
  const cell = (check, baseline) => `<td><strong>${coverageGate(check)}</strong>${
    Number.isSafeInteger(check?.matched) ? '<br><small>'+n(check.matched)+' / '+n(check.expected)+'</small>' : ''
  }${baseline ? '<br><small>'+esc(baseline)+'</small>' : ''}</td>`;
  const priorityRows = prioritySources.map(row => `<tr>
    <th scope="row">${esc(row.label)}</th>
    ${cell(row.checks?.integrity,'Stored content matches source')}
    ${cell(row.checks?.chats,n(row.storedThreads)+' stored thread IDs')}
    ${cell(row.checks?.turns,n(row.storedTurns)+' stored turn rows')}
    </tr>`).join('');
  const sourceRows = (Array.isArray(baseline.sources) ? baseline.sources : []).map(row => `<tr><th scope="row">${esc(row.label)}</th><td>${n(row.rows)}</td><td>${esc(row.coverage || 'Not reconciled')}</td></tr>`).join('');
  return `<section class="sb-progress" id="second-brain-progress" aria-labelledby="sb-progress-title">
    <header><div><small>SPRINT PRIORITY · SECOND BRAIN</small><h2 id="sb-progress-title">Completeness &amp; recovery</h2></div>
    <span>${receipt ? 'Checked <time datetime="'+esc(receipt.ts)+'">'+esc(receipt.ts.slice(0,16).replace('T',' '))+' UTC</time>' : 'No verified checkpoint yet'}</span></header>
    <div class="sb-progress-metrics">
      <div><strong>${n(baseline.turnRows)}</strong><span>Stored turn rows at baseline</span></div>
      <div><strong>${n(p.exactReconciledTurns)}</strong><span>Turns verified against sources</span></div>
      <div><strong>${n(p.minedEligibleTurns)}</strong><span>Eligible turns processed by Skill Miner</span></div>
    </div>
    <p>${esc(p.summary || 'Source coverage has not been established.')}</p>
    ${priorityRows ? `<h3>First target: ChatGPT and Codex</h3>
      <table aria-label="Priority thread and turn reconciliation"><thead><tr><th>Source</th><th>Content integrity</th><th>Chat coverage</th><th>Turn coverage</th></tr></thead><tbody>${priorityRows}</tbody></table>` : ''}
    <ol class="sb-progress-stages">${stages.map(([id,title,description],i) => `<li>
      <button type="button" class="task-ref" data-open="${id}">${esc(title)}</button>
      <strong data-sb-stage="${i}">${esc(!fullyReconciled && status(phases[i]) === 'Verified' ? 'Awaiting source checks' : status(phases[i]))}</strong>
      <span>${esc(phases[i]?.note || description)}</span></li>`).join('')}</ol>
    ${sourceRows ? `<details><summary>Stored rows and known gaps by source</summary><table aria-label="Second Brain baseline by source"><thead><tr><th>Source</th><th>Stored rows</th><th>Coverage</th></tr></thead><tbody>${sourceRows}</tbody></table></details>` : ''}
    <footer><a href="?project=hapa-app-hapa-second-brain&amp;view=kanban">Open Second Brain quest board</a> · Updated from sprint receipts. No percentage until the source total is verified.</footer>
  </section>`;
}
