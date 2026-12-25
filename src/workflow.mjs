// Optional project workflow. Coordination evidence is an assertion with provenance,
// never an execution grant or an automatic human acceptance.
export const WORKFLOW_FIELDS = ['workTracks', 'dependencyGates', 'verification', 'decision', 'nextAction'];

export function projectWorkflow(config, tasks) {
  if (!config.workTracks?.length) return null;
  const byId = new Map(tasks.map(t => [t.id, t]));
  for (const task of tasks) {
    task.workTracks ||= [];
    task.dependencyGates ||= [];
    const gates = new Map(task.dependencyGates.map(g => [g.taskId, g]));
    const dependencies = (task.dependsOn || []).map(id => {
      const source = byId.get(id);
      const gate = gates.get(id) || { requires: 'done', reason: 'Required predecessor' };
      const verified = source?.verification?.status === 'passed' && source.verification.evidence?.length > 0;
      const outcomeMatches = !gate.outcome || source?.decision?.outcome === gate.outcome;
      const satisfied = source?.column === 'done' && (gate.requires !== 'verified' || verified) && outcomeMatches;
      return { taskId: id, title: source?.title || id, requires: gate.requires, reason: gate.reason,
        outcome: gate.outcome || null, satisfied: Boolean(satisfied), state: !source ? 'missing' : source.column !== 'done' ? source.column : !outcomeMatches ? 'required decision outcome not selected' : verified ? 'verified' : gate.requires === 'verified' ? 'evidence pending' : 'done' };
    });
    const explicitBlocks = (task.blockers || []).filter(b => !b.cleared);
    const blockedBy = dependencies.filter(d => !d.satisfied);
    const eligible = !blockedBy.length && !explicitBlocks.length && !task.readiness?.inCycle;
    task.workflow = { dependencies, blockedBy, explicitBlocks, eligible,
      actionable: eligible && !['done', 'blocked', 'review'].includes(task.column),
      decisionReady: Boolean(task.decision) && eligible && task.column !== 'done',
      unlocks: tasks.filter(t => t.dependsOn?.includes(task.id)).map(t => ({ taskId: t.id, title: t.title, decision: Boolean(t.decision) })) };
    if (task.readiness) {
      task.readiness.eligible = eligible;
      task.readiness.valid = eligible;
      task.readiness.unmet = blockedBy.map(d => d.taskId);
      task.readiness.completeCount = dependencies.filter(d => d.satisfied).length;
    }
  }
  // A reopened upstream dependency also makes downstream conclusions unavailable.
  // Preserve recorded columns; availability is a derived, revocable projection.
  for (let pass = 0; pass < tasks.length; pass++) {
    let changed = false;
    for (const task of tasks) {
      for (const dep of task.workflow.dependencies) {
        if (dep.satisfied && byId.get(dep.taskId)?.workflow.eligible === false) {
          dep.satisfied = false; dep.state = 'upstream prerequisites reopened'; changed = true;
        }
      }
      task.workflow.blockedBy = task.workflow.dependencies.filter(d => !d.satisfied);
      if (task.workflow.blockedBy.length) {
        task.workflow.eligible = task.workflow.actionable = task.workflow.decisionReady = false;
        if (task.readiness) { task.readiness.eligible = task.readiness.valid = false; task.readiness.unmet = task.workflow.blockedBy.map(d => d.taskId); task.readiness.completeCount = task.workflow.dependencies.length-task.workflow.blockedBy.length; }
      }
    }
    if (!changed) break;
  }
  const counts = list => ({ total: list.length, done: list.filter(t => t.column === 'done').length,
    actionable: list.filter(t => t.workflow.actionable).length, waiting: list.filter(t => !t.workflow.eligible && t.column !== 'done').length });
  return { version: 'hapa.work-tracks/v1', tracks: config.workTracks.map(track => ({ ...track, ...counts(tasks.filter(t => t.workTracks.includes(track.id))) })),
    ...counts(tasks), unassigned: tasks.filter(t => !t.workTracks.length).map(t => t.id),
    actionable: tasks.filter(t => t.workflow.actionable).map(t => t.id),
    decisionsReady: tasks.filter(t => t.workflow.decisionReady).map(t => t.id),
    stateConflicts: tasks.filter(t => ['ready', 'in_progress', 'done'].includes(t.column) && !t.workflow.eligible).map(t => t.id) };
}

export function validateWorkflowEvent(config, before, after, event) {
  if (!config.workTracks?.length || !event.type.startsWith('task_')) return;
  const taskId = event.task_id || event.payload.taskId;
  const task = after.tasks.find(t => t.id === taskId);
  if (!task) throw new Error('workflow_gate: unknown task');
  if (event.payload.expectedEventId && before.tasks.find(t => t.id === taskId)?.history.at(-1)?.id !== event.payload.expectedEventId)
    throw new Error('workflow_gate: task changed since read; refresh and reconcile');
  if (event.type === 'task_created' && before.tasks.some(t => t.id === taskId)) throw new Error('workflow_gate: duplicate task');
  const ids = new Set(config.workTracks.map(t => t.id));
  if (!Array.isArray(task.workTracks) || !task.workTracks.length || task.workTracks.some(id => !ids.has(id)) || new Set(task.workTracks).size !== task.workTracks.length)
    throw new Error('workflow_gate: select unique registered work tracks');
  const changedGraph = event.type === 'task_created' || event.payload.dependsOn !== undefined || event.payload.dependencyGates !== undefined || event.payload.changes?.dependsOn;
  if (changedGraph) {
    if (after.roadmap.dependencyHealth.unknown.length || after.roadmap.dependencyHealth.cycles.length)
      throw new Error('workflow_gate: dependency graph contains unknown tasks or a cycle');
    if (!Array.isArray(task.dependencyGates) || task.dependencyGates.some(g => !task.dependsOn.includes(g.taskId) || !['done', 'verified'].includes(g.requires) || !g.reason?.trim() || g.outcome && !after.tasks.find(t => t.id === g.taskId)?.decision?.options?.includes(g.outcome)) || new Set(task.dependencyGates.map(g => g.taskId)).size !== task.dependencyGates.length)
      throw new Error('workflow_gate: dependency conditions need unique predecessor, done/verified and reason');
  }
  const v = task.verification;
  if (v && (!['pending', 'passed', 'failed'].includes(v.status) || !Array.isArray(v.evidence) || v.evidence.some(x => typeof x !== 'string' || !x.trim()) || (v.status === 'passed' && (!v.evidence.length || !v.note?.trim()))))
    throw new Error('workflow_gate: passed verification needs evidence references and a result note');
  const decision = task.decision;
  if (decision && (!decision.question?.trim() || !Array.isArray(decision.options) || decision.options.length < 2 || decision.options.some(x => typeof x !== 'string' || !x.trim()) || (decision.outcome && !decision.options.includes(decision.outcome))))
    throw new Error('workflow_gate: decision needs a question, options and an outcome from those options');
  const prior = before.tasks.find(t => t.id === task.id);
  const entering = prior?.column !== task.column || event.type === 'task_created';
  // Metadata reconciliation may expose historical in-progress conflicts without
  // rewriting their status; subsequent admission cannot bypass the gate.
  if ((entering || changedGraph && task.column === 'ready') && ['ready', 'in_progress', 'done'].includes(task.column) && !task.workflow.eligible)
    throw new Error('workflow_gate: unmet dependencies or explicit blockers: ' + task.workflow.blockedBy.map(d => `${d.taskId} (${d.state}; requires ${d.requires})`).join(', '));
  if (task.column === 'done' && decision && (!decision.outcome || v?.status !== 'passed' || !v.evidence.length))
    throw new Error('workflow_gate: completing a decision requires a recorded outcome and evidence');
}
