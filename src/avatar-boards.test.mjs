import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Process graph: node --test -> this single test process -> zero children/network.
// Explicit fixture root prevents writes to live boards. Removed only in after().
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'hapa-avatar-boards-test-'));
process.env.HAPA_KANBAN_DATA_ROOT = fixture;
const core = await import('./overwatch-core.mjs');
const boards = await import('./avatar-boards.mjs');
const { withAvatarLock } = await import('./avatar-board-contract.mjs');
const { lindenTasks, openRingDeck } = await import('./linden-open-ring.mjs');
after(async () => { await fs.rm(fixture, { recursive: true, force: true }); });
let serial = 0;
async function fresh() { return (await boards.registerAvatar({ id: `test-${++serial}`, primaryName: 'Shared name' })).projectId; }
async function create(project, id = 't1', tarot = openRingDeck()[0]) {
  return core.appendEvent(project, { id: `create-${id}`, actor: 'tester', type: 'task_created', task_id: id, payload: { title: 'Fixture task', tarot } });
}
async function complete(project, id = 'done-1') {
  return core.appendEvent(project, { id, actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'done', summary: 'Verified fixture outcome' }, links: [{ href: 'urn:test:proof' }] });
}

test('exact identity registration is idempotent and names do not merge boards', async () => {
  const a = await boards.registerAvatar({ id: 'one', primaryName: 'Same' });
  const replay = await boards.registerAvatar({ id: 'one', primaryName: 'Renamed' });
  const b = await boards.registerAvatar({ id: 'two', primaryName: 'Same' });
  assert.equal(a.projectId, replay.projectId); assert.equal(replay.created, false); assert.notEqual(a.projectId, b.projectId);
  assert.notEqual(boards.avatarProjectId('a/b'), boards.avatarProjectId('a-b'));
  assert.equal((await core.readEvents(a.projectId)).length, 0);
  await assert.rejects(core.readProjectConfig('../secret'), /Invalid/);
  assert.ok((await core.listProjects()).some(p => p.subject.avatarId === 'one'));
});

test('78 ranked, unique, attributable proposals form a dependency DAG', async () => {
  const tasks = lindenTasks(), deck = openRingDeck();
  assert.equal(tasks.length, 78); assert.equal(deck.length, 78);
  assert.equal(new Set(deck.map(c => c.slotId)).size, 78);
  assert.equal(deck.filter(c => c.arcana === 'major').length, 22);
  for (const task of tasks) {
    assert.equal(task.column, 'backlog'); assert.ok(task.acceptance[0]);
    for (const dep of task.dependsOn) assert.ok(tasks.find(t => t.taskId === dep).rank < task.rank);
  }
  const first = await boards.seedLinden({ apply: true });
  assert.equal(first.added, 78);
  assert.equal((await boards.seedLinden({ apply: true })).added, 0);
  const state = await core.getProjectState(first.projectId);
  assert.equal(state.tasks.length, 78); assert.equal(state.tasks[0].rank, 1);
  assert.ok(state.tasks.every(t => t.card.status === 'assigned'));
  assert.equal((await core.readEvents(first.projectId)).length, 78);
});

test('task replay is idempotent, conflicting IDs and duplicate slots are rejected', async () => {
  const p = await fresh(); await create(p); await create(p);
  assert.equal((await core.readEvents(p)).length, 1);
  await assert.rejects(core.appendEvent(p, { id: 'create-t1', actor: 'other', type: 'task_created', task_id: 't1', payload: { title: 'Changed' } }), /conflict/);
  await assert.rejects(create(p, 't2'), /slot already/);
  await assert.rejects(core.appendEvent(p, { actor: 'tester', type: 'task_updated', task_id: 't1', payload: { tarot: {} } }), /reassignment/);
});

test('completion requires evidence and never silently means artwork exists', async () => {
  const p = await fresh(); await create(p);
  await assert.rejects(boards.prepareCard(p, 't1', 'tester'), /completed first/);
  await assert.rejects(core.appendEvent(p, { actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'done' } }), /summary/);
  await assert.rejects(core.appendEvent(p, { actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'done', summary: 'x' }, links: [{ href: 'javascript:alert(1)' }] }), /evidence/);
  await complete(p); await complete(p);
  const state = await core.getProjectState(p); assert.equal(state.tasks[0].card.status, 'due');
  const packet = await boards.prepareCard(p, 't1', 'tester');
  assert.deepEqual(await boards.prepareCard(p, 't1', 'tester'), packet);
  assert.match(packet.prompt, /Verified fixture outcome/);
  assert.equal((await core.readEvents(p)).filter(e => e.type === 'avatar_card_requested').length, 1);
  await boards.recordCard(p, 't1', { actor: 'tester', requestId: packet.requestId, status: 'deferred', reason: 'Budget gate' });
  const after = await core.getProjectState(p); assert.equal(after.tasks[0].column, 'done'); assert.equal(after.tasks[0].card.status, 'deferred');
});

test('image attachment, replay, reopen and new completion retain original history', async () => {
  const p = await fresh(); await create(p); await complete(p);
  const packet = await boards.prepareCard(p, 't1', 'tester');
  const localPath = path.join(fixture, 'pixel.png');
  await fs.writeFile(localPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII=', 'base64'));
  const receipt = { actor: 'tester', requestId: packet.requestId, status: 'generated', reason: 'Test fixture only, not production generation', localPath, generator: 'deterministic fixture' };
  const a = await boards.recordCard(p, 't1', receipt), b = await boards.recordCard(p, 't1', receipt);
  assert.equal(a.id, b.id);
  assert.match(a.payload.asset.sha256, /^[a-f0-9]{64}$/);
  await assert.rejects(boards.recordCard(p, 't1', { ...receipt, reason: 'replace it' }), /immutable/);
  await core.appendEvent(p, { actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'backlog' } });
  await complete(p, 'done-2');
  const task = (await core.getProjectState(p)).tasks[0];
  assert.equal(task.cardCycles.length, 2); assert.equal(task.cardCycles[0].status, 'generated'); assert.equal(task.card.status, 'due');
  assert.notEqual(task.card.requestId, packet.requestId);
});

test('busy board lock never steals or creates duplicate events', async () => {
  const p = await fresh();
  await withAvatarLock(core.projectDataDir(p), async () => { await assert.rejects(create(p), /busy/); });
  assert.equal((await core.readEvents(p)).length, 0); await create(p);
});

test('unregistered task and unsupported columns fail; Review Gate remains required', async () => {
  const p = await fresh();
  await assert.rejects(complete(p), /Unknown Avatar task/);
  await create(p);
  await assert.rejects(core.appendEvent(p, { actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'magic' } }), /Unknown column/);
  await assert.rejects(core.appendEvent(p, { actor: 'tester', type: 'task_unblocked', task_id: 't1', payload: { nextColumn: 'done', summary: 'Attempt to bypass completion cycle' }, links: [{ href: 'urn:test:evidence' }] }), /task_moved/);
  await core.appendEvent(p, { actor: 'tester', type: 'task_moved', task_id: 't1', payload: { to: 'review' } });
  await assert.rejects(complete(p), /Review Gate/);
});
