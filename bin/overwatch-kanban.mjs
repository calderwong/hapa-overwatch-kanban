#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  appendReviewDecision,
  appendEvent,
  DEFAULT_PROJECT_ID,
  getProjectState,
  importTaskMemorialAsset,
  listProjects,
  readEvents,
  smoke
} from '../src/overwatch-core.mjs';

const args = process.argv.slice(2);
const command = args[0] || 'help';

try {
  if (command === 'help' || command === '--help' || command === '-h') {
    print({
      ok: true,
      usage: [
        'node bin/avatar-boards.mjs help  # per-Avatar boards and completion cards',
        'node bin/overwatch-kanban.mjs projects',
        'node bin/overwatch-kanban.mjs state [project_id]',
        'node bin/overwatch-kanban.mjs events [project_id]',
        'node bin/overwatch-kanban.mjs telemetry [project_id]',
        'node bin/overwatch-kanban.mjs message <actor> <body> [project_id]',
        'node bin/overwatch-kanban.mjs move <task_id> <column> <actor> [project_id]',
        'node bin/overwatch-kanban.mjs move-ready-waived <task_id> <actor> <project_id> <approved_by> <reason...>',
        'node bin/overwatch-kanban.mjs review <task_id> <accept|revise|promote|defer> <actor> <note> <evidence_href> [project_id] [followup_title]',
        'node bin/overwatch-kanban.mjs block <task_id> <actor> <reason> [project_id]',
        'node bin/overwatch-kanban.mjs unblock <task_id> <actor> [next_column] [project_id]',
        'node bin/overwatch-kanban.mjs memorial-request <task_id> <actor> <packet_json> [project_id]',
        'node bin/overwatch-kanban.mjs memorial-attach <task_id> <actor> <request_id> <local_image> [project_id] [metadata_json]',
        'node bin/overwatch-kanban.mjs memorial-fail <task_id> <actor> <request_id> <failure_json> [project_id]',
        'node bin/overwatch-kanban.mjs memorial-krea-fulfill <task_id> <actor> <request_id> <quest_id> <local_image> [project_id] [metadata_json]',
        'node bin/overwatch-kanban.mjs memorial-credit-award <task_id> <actor> <request_id> <quest_id> <award_json> [project_id]',
        'node bin/overwatch-kanban.mjs demo-plan <task_id> <actor> <plan_json> [project_id]',
        'node bin/overwatch-kanban.mjs demo-attach <task_id> <actor> <capture_id> <local_video> [project_id] [metadata_json]',
        'node bin/overwatch-kanban.mjs demo-disposition <task_id> <actor> <capture_id> <not_applicable|failed> <reason> [project_id] [retry_task_id]',
        'node bin/overwatch-kanban.mjs smoke [project_id]'
      ]
    });
    process.exit(0);
  }

  if (command === 'projects') {
    print({ ok: true, projects: await listProjects() });
    process.exit(0);
  }

  if (command === 'state') {
    const projectId = args[1] || DEFAULT_PROJECT_ID;
    print({ ok: true, state: await getProjectState(projectId) });
    process.exit(0);
  }

  if (command === 'events') {
    const projectId = args[1] || DEFAULT_PROJECT_ID;
    print({ ok: true, events: await readEvents(projectId) });
    process.exit(0);
  }

  if (command === 'telemetry') {
    const projectId = args[1] || DEFAULT_PROJECT_ID;
    const state = await getProjectState(projectId);
    print({ ok: true, telemetry: state.telemetry });
    process.exit(0);
  }

  if (command === 'message') {
    const [actor, body, projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(actor, 'actor');
    requireArg(body, 'body');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'message',
        actor,
        payload: { scope: 'project', body }
      })
    });
    process.exit(0);
  }

  if (command === 'move') {
    const [taskId, column, actor = 'Overwatch', projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(column, 'column');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_moved',
        actor,
        task_id: taskId,
        payload: { to: column }
      })
    });
    process.exit(0);
  }

  if (command === 'move-ready-waived') {
    const [taskId, actor = 'Overwatch', projectId = DEFAULT_PROJECT_ID, approvedBy, ...reasonParts] = args.slice(1);
    const reason = reasonParts.join(' ').trim();
    requireArg(taskId, 'task_id');
    requireArg(approvedBy, 'approved_by');
    requireArg(reason, 'reason');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_moved',
        actor,
        task_id: taskId,
        payload: {
          to: 'ready',
          readinessWaiver: { reason, approvedBy }
        }
      })
    });
    process.exit(0);
  }

  if (command === 'review') {
    const [taskId, decision, actor = 'Human', note, evidenceHref, projectId = DEFAULT_PROJECT_ID, ...followupTitleParts] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(decision, 'decision');
    requireArg(note, 'note');
    requireArg(evidenceHref, 'evidence_href');
    print({
      ok: true,
      result: await appendReviewDecision(projectId, {
        taskId,
        decision,
        actor,
        note,
        evidenceHref,
        followupTitle: followupTitleParts.join(' ').trim()
      })
    });
    process.exit(0);
  }

  if (command === 'block') {
    const [taskId, actor = 'Overwatch', reason = 'Blocked.', projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_blocked',
        actor,
        task_id: taskId,
        payload: { reason }
      })
    });
    process.exit(0);
  }

  if (command === 'unblock') {
    const [taskId, actor = 'Overwatch', nextColumn = 'ready', projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_unblocked',
        actor,
        task_id: taskId,
        payload: { nextColumn }
      })
    });
    process.exit(0);
  }

  if (command === 'memorial-request') {
    const [taskId, actor = 'Overwatch', packetPath, projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(packetPath, 'packet_json');
    const packet = await readJsonFile(packetPath);
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_completion_memorial_requested',
        actor,
        task_id: taskId,
        links: Array.isArray(packet.links) ? packet.links : [],
        payload: { ...packet, taskId }
      })
    });
    process.exit(0);
  }

  if (command === 'memorial-attach') {
    const [taskId, actor = 'Overwatch', requestId, localPath, projectId = DEFAULT_PROJECT_ID, metadataPath] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(requestId, 'request_id');
    requireArg(localPath, 'local_image');
    const metadata = metadataPath ? await readJsonFile(metadataPath) : {};
    print({
      ok: true,
      event: await importTaskMemorialAsset(projectId, {
        ...metadata,
        taskId,
        actor,
        requestId,
        localPath,
        lane: 'gpt_image'
      })
    });
    process.exit(0);
  }

  if (command === 'memorial-fail') {
    const [taskId, actor = 'Overwatch', requestId, failurePath, projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(requestId, 'request_id');
    requireArg(failurePath, 'failure_json');
    const failure = await readJsonFile(failurePath);
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_completion_memorial_failed',
        actor,
        task_id: taskId,
        payload: { taskId, requestId, failure }
      })
    });
    process.exit(0);
  }

  if (command === 'memorial-krea-fulfill') {
    const [taskId, actor = 'Overwatch', requestId, questId, localPath, projectId = DEFAULT_PROJECT_ID, metadataPath] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(requestId, 'request_id');
    requireArg(questId, 'quest_id');
    requireArg(localPath, 'local_image');
    const metadata = metadataPath ? await readJsonFile(metadataPath) : {};
    print({
      ok: true,
      event: await importTaskMemorialAsset(projectId, {
        ...metadata,
        taskId,
        actor,
        requestId,
        questId,
        localPath,
        lane: 'krea2_local'
      })
    });
    process.exit(0);
  }

  if (command === 'memorial-credit-award') {
    const [taskId, actor = 'Human', requestId, questId, awardPath, projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(requestId, 'request_id');
    requireArg(questId, 'quest_id');
    requireArg(awardPath, 'award_json');
    const packet = await readJsonFile(awardPath);
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_completion_memorial_credit_awarded',
        actor,
        task_id: taskId,
        links: Array.isArray(packet.links) ? packet.links : [],
        payload: { ...packet, taskId, requestId, questId }
      })
    });
    process.exit(0);
  }

  if (command === 'demo-plan') {
    const [taskId, actor = 'Codex', planPath, projectId = DEFAULT_PROJECT_ID] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(planPath, 'plan_json');
    const packet = await readJsonFile(planPath);
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_demo_capture_planned',
        actor,
        task_id: taskId,
        links: Array.isArray(packet.links) ? packet.links : [],
        payload: { ...packet, taskId }
      })
    });
    process.exit(0);
  }

  if (command === 'demo-attach') {
    const [taskId, actor = 'Codex', captureId, localPath, projectId = DEFAULT_PROJECT_ID, metadataPath] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(captureId, 'capture_id');
    requireArg(localPath, 'local_video');
    const metadata = metadataPath ? await readJsonFile(metadataPath) : {};
    print({
      ok: true,
      event: await importTaskMemorialAsset(projectId, {
        ...metadata,
        taskId,
        actor,
        captureId,
        localPath,
        lane: 'demo_video'
      })
    });
    process.exit(0);
  }

  if (command === 'demo-disposition') {
    const [taskId, actor = 'Codex', captureId, status, reason, projectId = DEFAULT_PROJECT_ID, retryTaskId] = args.slice(1);
    requireArg(taskId, 'task_id');
    requireArg(captureId, 'capture_id');
    requireArg(status, 'status');
    requireArg(reason, 'reason');
    print({
      ok: true,
      event: await appendEvent(projectId, {
        type: 'task_demo_capture_disposition',
        actor,
        task_id: taskId,
        payload: {
          taskId,
          captureId,
          status,
          reason,
          retryable: status === 'failed',
          retryTaskId: retryTaskId || null
        }
      })
    });
    process.exit(0);
  }

  if (command === 'smoke') {
    const projectId = args[1] || DEFAULT_PROJECT_ID;
    const report = await smoke(projectId);
    print(report);
    process.exit(report.ok ? 0 : 1);
  }

  throw new Error(`Unknown command: ${command}`);
} catch (error) {
  print({ ok: false, error: error.message });
  process.exit(1);
}

function requireArg(value, name) {
  if (!value) throw new Error(`${name} is required`);
}

async function readJsonFile(filePath) {
  const absolutePath = path.resolve(filePath);
  return JSON.parse(await fs.readFile(absolutePath, 'utf8'));
}

function print(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}
