import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const AVATAR_BOARD_VERSION = 'hapa-avatar-board/v1';
export const CARD_POLICY = 'open-ring-completion/v1';
export const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const nonempty = value => typeof value === 'string' && value.trim().length > 0;
export const safeEvidence = value => nonempty(value) && /^(https?:\/\/|\/[^/]|urn:|note:|commit:)/.test(value);

// Fail closed on a busy or abandoned lock; never steal another writer's lease.
export async function withAvatarLock(dir, action) {
  const lock = path.join(dir, '.append-lock');
  try { await fs.mkdir(lock, { mode: 0o700 }); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('Avatar board busy: inspect owner before retrying identical event'); throw error; }
  try { return await action(); } finally { await fs.rmdir(lock); }
}

export function completionKey(projectId, taskId, eventId) {
  return `card-${sha256(JSON.stringify([CARD_POLICY, projectId, taskId, eventId])).slice(0, 32)}`;
}

export function projectAvatarCards(tasks, events) {
  for (const task of tasks) {
    const completions = task.history.filter(e => e.type === 'task_moved' && e.payload.to === 'done');
    task.cardCycles = completions.map(completion => {
      const requestId = completionKey(completion.project_id, task.id, completion.id);
      const records = events.filter(e => e.task_id === task.id && e.payload.requestId === requestId && e.type.startsWith('avatar_card_'));
      const request = records.find(e => e.type === 'avatar_card_requested');
      const outcomes = records.filter(e => e.type === 'avatar_card_recorded');
      const last = outcomes.at(-1);
      return { requestId, completionEventId: completion.id, completedAt: completion.ts,
        completionActor: completion.actor, evidence: completion.links, request: request?.payload || null,
        status: last?.payload.status || (request ? 'prepared' : task.tarot ? 'due' : 'unassigned'),
        asset: last?.payload.asset || null, outcomes };
    });
    task.card = task.cardCycles.at(-1) || { status: task.tarot ? 'assigned' : 'unassigned' };
  }
}

export async function validateAvatarEvent(config, state, event, dir) {
  const p = event.payload;
  const task = state.tasks.find(t => t.id === event.task_id);
  if (event.type === 'task_created') {
    if (task) throw new Error('Task already exists; append a correction instead');
    if (!/^[a-zA-Z0-9:_-]+$/.test(event.task_id || '') || !nonempty(p.title)) throw new Error('Task ID and title required');
    if (p.column && p.column !== 'backlog') throw new Error('New Avatar tasks start in backlog');
    if (p.tarot && (!nonempty(p.tarot.deckVersion) || !nonempty(p.tarot.slotId) || !nonempty(p.tarot.name))) throw new Error('Invalid Tarot design assignment');
    if (p.tarot && state.tasks.some(t => t.tarot?.slotId === p.tarot.slotId && t.tarot?.deckVersion === p.tarot.deckVersion)) throw new Error('Tarot slot already assigned on this board');
  } else if (event.type.startsWith('task_') || event.type.startsWith('avatar_card_') || event.type === 'review_decision') {
    if (!task) throw new Error('Unknown Avatar task');
  }
  if (p.rank !== undefined && (!Number.isInteger(p.rank) || p.rank < 1)) throw new Error('rank must be a positive integer');
  if (event.type === 'task_updated' && p.tarot !== undefined) throw new Error('Tarot reassignment requires a new versioned task; original slot is immutable');
  const to = event.type === 'task_moved' ? p.to : event.type === 'task_unblocked' ? p.nextColumn || 'ready' : null;
  if (to && !config.columns.some(c => c.id === to)) throw new Error('Unknown column');
  if (event.type === 'task_unblocked' && to === 'done') throw new Error('Use task_moved for an evidence-backed completion');
  if (to === 'done') {
    if (task.column === 'done') throw new Error('Task already done; reopen explicitly before a new completion');
    const reviewed = p.reviewDecisionId && task.reviewDecisions.some(d => d.id === p.reviewDecisionId && d.targetColumn === 'done');
    if (task.column === 'review' && !reviewed) throw new Error('Use the Review Gate for a task awaiting review');
    if ((!nonempty(p.summary) && !reviewed) || !event.links.some(l => safeEvidence(l.href))) throw new Error('Completion requires an outcome summary and safe evidence link');
  }
  if (!event.type.startsWith('avatar_card_')) return;
  const cycle = task.cardCycles.find(c => c.requestId === p.requestId);
  if (!cycle || !task.tarot) throw new Error('Card receipt requires an assigned, completed task cycle');
  if (event.type === 'avatar_card_requested') {
    if (cycle.request) throw new Error('Card packet already prepared; recover it, do not generate twice');
    if (task.column !== 'done' || cycle !== task.cardCycles.at(-1)) throw new Error('Only the current completed cycle can prepare a card');
    if (p.policy !== CARD_POLICY || p.completionEventId !== cycle.completionEventId || !nonempty(p.prompt) || p.promptSha256 !== sha256(p.prompt)) throw new Error('Invalid frozen card packet');
  } else {
    if (!cycle.request || !['generated', 'deferred', 'failed'].includes(p.status) || !nonempty(p.reason)) throw new Error('Card outcome requires a packet, status and reason');
    if (cycle.status === 'generated') throw new Error('A generated cycle is immutable; add discussion instead');
    if (p.status === 'generated') {
      const a = p.asset;
      if (!a || !/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(a.filename || '') || !nonempty(p.generator)) throw new Error('Generated receipt requires a stored image and generator attribution');
      const bytes = await fs.readFile(path.join(dir, 'media', 'cards', a.filename));
      if (sha256(bytes) !== a.sha256 || !a.filename.startsWith(a.sha256)) throw new Error('Image hash mismatch');
      const expected = `/v1/projects/${config.id}/avatar-card-assets/${a.filename}`;
      if (a.href !== expected) throw new Error('Image href must resolve to the owner artifact');
    } else if (p.asset) throw new Error('Unsuccessful receipt cannot claim generated art');
  }
}
