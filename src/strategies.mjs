// Order is a proposal; completion, dependency gates and permission remain separate.
export function projectStrategies(events, tasks) {
  const plans = new Map(); let preferredId = null; let selectionEventId = null;
  for (const e of events) {
    if (e.type === 'strategy_saved') {
      const p = e.payload.strategy;
      plans.set(p.id, {...p, eventId:e.id, updatedAt:e.ts, actor:e.actor,
        revision:(plans.get(p.id)?.revision || 0)+1});
    }
    if (e.type === 'strategy_selected') { preferredId=e.payload.strategyId; selectionEventId=e.id; }
  }
  const byId = new Map(tasks.map(t=>[t.id,t]));
  const strategies = [...plans.values()].map(p => {
    const earlier = new Set(tasks.filter(t=>t.column==='done' && t.workflow?.eligible!==false).map(t=>t.id));
    const steps = p.steps.map((step,index) => {
      const t=byId.get(step.taskId);
      const orderWarnings=(t?.dependsOn || []).filter(id=>!earlier.has(id));
      if(step.kind==='delivery') earlier.add(step.taskId);
      return {...step, position:index+1, orderWarnings, column:t?.column || 'missing', available:Boolean(t?.workflow?.actionable)};
    });
    const included = new Set(steps.map(s=>s.taskId));
    return {...p,steps,unscheduled:tasks.filter(t=>t.column!=='done' && !included.has(t.id)).map(t=>t.id)};
  });
  return {version:'hapa.strategies/v1',preferredId,selectionEventId,strategies};
}

export function validateStrategyEvent(before,event) {
  if (!event.type.startsWith('strategy_')) return;
  const fail = m=>{throw new Error('workflow_gate: '+m);};
  if (Buffer.byteLength(JSON.stringify(event))>65536) fail('strategy event exceeds 64 KiB');
  const old=before.planning;
  if(event.type==='strategy_selected') {
    if(event.payload.expectedEventId !== old.selectionEventId) fail('preferred strategy changed; refresh');
    if(!old.strategies.some(p=>p.id===event.payload.strategyId)) fail('unknown strategy');
    return;
  }
  const p=event.payload.strategy;
  if(!p || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(p.id || '')) fail('invalid strategy ID');
  const prior=old.strategies.find(x=>x.id===p.id);
  if(event.payload.expectedEventId !== (prior?.eventId || null)) fail('strategy changed since read; refresh');
  if(!prior && old.strategies.length>=20) fail('limit of 20 saved strategies');
  if(typeof p.name!=='string' || !p.name.trim() || p.name.length>160 || typeof p.rationale!=='string' || !p.rationale.trim() || p.rationale.length>4000) fail('name and rationale required');
  if(!Array.isArray(p.steps) || !p.steps.length || p.steps.length>200) fail('strategy requires 1–200 steps');
  const tasks=new Set(before.tasks.map(t=>t.id)); const seen=new Set();
  for(const s of p.steps) {
    if(!tasks.has(s.taskId)) fail('unknown task '+s.taskId);
    if(!['probe','delivery'].includes(s.kind)) fail('step must be probe or delivery');
    if(typeof s.phase!=='string' || !s.phase.trim() || s.phase.length>160 || typeof s.reason!=='string' || !s.reason.trim() || s.reason.length>2000) fail('phase and reason required');
    const key=s.taskId+':'+s.kind;
    if(seen.has(key)) fail('duplicate task/step kind'); seen.add(key);
  }
}
