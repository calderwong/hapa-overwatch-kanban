#!/usr/bin/env node
import { avatarBoards, syncAvatarRoster, seedLinden, prepareCard, recordCard } from '../src/avatar-boards.mjs';
import { getProjectState, appendEvent } from '../src/overwatch-core.mjs';

const [command = 'help', ...args] = process.argv.slice(2);
try {
  let result;
  if (command === 'list') result = await avatarBoards();
  else if (command === 'sync') result = await syncAvatarRoster({ apply: args.includes('--apply'), source: args.find(a => a.startsWith('--source='))?.slice(9) || 'http://127.0.0.1:8797' });
  else if (command === 'seed-linden') result = await seedLinden({ apply: args.includes('--apply') });
  else if (command === 'state') result = await getProjectState(args[0]);
  else if (command === 'complete') {
    const [project, task, actor, summary, evidence, eventId] = args;
    if (!actor || !eventId) throw new Error('Actor and stable event ID required');
    result = await appendEvent(project, { id: eventId, type: 'task_moved', actor, task_id: task,
      payload: { to: 'done', summary }, links: [{ label: 'Completion evidence', href: evidence }] });
  } else if (command === 'prepare-card') {
    if (!args[2]) throw new Error('Actor required');
    result = await prepareCard(args[0], args[1], args[2]);
  } else if (command === 'record-card') {
    const [project, task, actor, requestId, status, reason, localPath, generator] = args;
    if (!actor) throw new Error('Actor required');
    result = await recordCard(project, task, { actor, requestId, status, reason, localPath, generator });
  } else if (['help', '--help'].includes(command)) result = {
    usage: ['list', 'sync [--apply] [--source=http://127.0.0.1:8797]', 'seed-linden [--apply]', 'state <project>',
      'complete <project> <task> <actor> <summary> <evidence URI> <stable-event-id>',
      'prepare-card <project> <task> <actor>',
      'record-card <project> <task> <actor> <request-id> <generated|deferred|failed> <reason> [local-image] [generator]'],
    note: 'No command invokes inference. Completion art is an in-session owner-attributed step. Standard task APIs/CLI remain available.' };
  else throw new Error('Unknown command; use help');
  process.stdout.write(`${JSON.stringify({ ok: true, result }, null, 2)}\n`);
} catch (error) { process.stderr.write(`${JSON.stringify({ ok: false, error: error.message })}\n`); process.exitCode = 1; }
