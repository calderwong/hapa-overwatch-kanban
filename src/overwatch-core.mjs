import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { validateProposal, inspectProposalEvent, readProposalLog } from './proposal-contract.mjs';
import { validateAvatarEvent, projectAvatarCards, withAvatarLock } from './avatar-board-contract.mjs';
import { projectStrategies, validateStrategyEvent } from './strategies.mjs';
import { WORKFLOW_FIELDS, projectWorkflow, validateWorkflowEvent } from './workflow.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = process.env.HAPA_KANBAN_DATA_ROOT || path.resolve(__dirname, '..');
export const DEFAULT_PROJECT_ID = 'hapa-black-horizon-mvp';

const CONFIG_DIR = path.join(ROOT_DIR, 'config', 'projects');
const DATA_DIR = path.join(ROOT_DIR, 'data');

export const EVENT_TYPES = new Set([
  'strategy_saved',
  'strategy_selected',
  'task_created',
  'task_proposal_applied',
  'avatar_card_requested',
  'avatar_card_recorded',
  'task_updated',
  'task_moved',
  'task_assigned',
  'task_blocked',
  'task_unblocked',
  'task_comment',
  'review_decision',
  'message',
  'checkpoint',
  'telemetry',
  'protocol_note',
  'task_completion_memorial_requested',
  'task_completion_memorial_attached',
  'task_completion_memorial_failed',
  'task_completion_memorial_krea_fulfilled',
  'task_completion_memorial_credit_awarded',
  'task_demo_capture_planned',
  'task_demo_capture_attached',
  'task_demo_capture_disposition'
]);

export const COMPLETION_MEMORIAL_EVENT_TYPES = new Set([
  'task_completion_memorial_requested',
  'task_completion_memorial_attached',
  'task_completion_memorial_failed',
  'task_completion_memorial_krea_fulfilled',
  'task_completion_memorial_credit_awarded',
  'task_demo_capture_planned',
  'task_demo_capture_attached',
  'task_demo_capture_disposition'
]);

const MEMORIAL_ASSET_LANES = new Set(['gpt_image', 'krea2_local', 'demo_video']);
const MEMORIAL_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const MEMORIAL_VIDEO_EXTENSIONS = new Set(['.mp4', '.webm', '.mov', '.m4v']);
const MEMORIAL_IMAGE_MAX_BYTES = 50 * 1024 * 1024;
const MEMORIAL_VIDEO_MAX_BYTES = 500 * 1024 * 1024;
const DEMO_CAPTURE_DISPOSITIONS = new Set(['not_applicable', 'failed']);

export const REVIEW_DECISIONS = new Set(['accept', 'revise', 'promote', 'defer']);

export const REVIEW_DECISION_TARGETS = {
  accept: 'done',
  revise: 'ready',
  promote: 'done',
  defer: 'backlog'
};

export const TASK_ROADMAP_FIELDS = [
  'milestone',
  'epic',
  'estimate'
];

export const TASK_ROADMAP_ARRAY_FIELDS = [
  'dependsOn',
  'evidenceRequirements'
];

export async function listProjects() {
  const files = await fs.readdir(CONFIG_DIR).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
  const avatarFiles = await fs.readdir(path.join(DATA_DIR, 'avatar-boards')).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
  const projects = [];

  for (const file of new Set([...files, ...avatarFiles])) {
    if (!file.endsWith('.json')) continue;
    const project = await readProjectConfig(file.replace(/\.json$/, ''));
    projects.push({
      id: project.id,
      name: project.name,
      summary: project.summary,
      subject: project.subject || null,
      active: project.active !== false
    });
  }

  return projects;
}

export async function readProjectConfig(projectId = DEFAULT_PROJECT_ID) {
  if (!/^[a-zA-Z0-9_-]+$/.test(projectId)) throw new Error('Invalid project ID');
  const configPath = path.join(CONFIG_DIR, `${projectId}.json`);
  const raw = await fs.readFile(configPath, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return fs.readFile(path.join(DATA_DIR, 'avatar-boards', `${projectId}.json`), 'utf8');
  });
  return JSON.parse(raw);
}

export function projectDataDir(projectId = DEFAULT_PROJECT_ID) {
  return path.join(DATA_DIR, projectId);
}

export function projectEventsPath(projectId = DEFAULT_PROJECT_ID) {
  return path.join(projectDataDir(projectId), 'events.ndjson');
}

export async function ensureProjectStorage(projectId = DEFAULT_PROJECT_ID) {
  const config = await readProjectConfig(projectId);
  const dir = projectDataDir(projectId);
  const eventsPath = projectEventsPath(projectId);

  await fs.mkdir(dir, { recursive: true });

  try {
    await fs.access(eventsPath);
  } catch {
    if (config.subject?.kind === 'avatar') {
      await fs.writeFile(eventsPath, '', { flag: 'wx', mode: 0o600 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    } else {
      const seedPath = path.join(ROOT_DIR, config.seedEventsPath || '');
      await fs.copyFile(seedPath, eventsPath);
    }
  }

  return { config, eventsPath };
}

export async function readEvents(projectId = DEFAULT_PROJECT_ID) {
  const { eventsPath } = await ensureProjectStorage(projectId);
  const raw = await fs.readFile(eventsPath, 'utf8');

  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      try {
        return { ...JSON.parse(line), sequence: index + 1 };
      } catch (error) {
        return {
          id: `parse_error_${index + 1}`,
          type: 'protocol_note',
          actor: 'Overwatch',
          ts: new Date(0).toISOString(),
          sequence: index + 1,
          payload: {
            title: 'Unparseable event line',
            error: error.message,
            line
          }
        };
      }
    });
}

export async function appendEvent(projectId = DEFAULT_PROJECT_ID, input = {}) {
  const { config, eventsPath } = await ensureProjectStorage(projectId);
  if (input.type?.startsWith('avatar_card_') && config.subject?.kind !== 'avatar') throw new Error('Avatar card events require an Avatar board');
  const append = async () => {
    const event = normalizeEvent(projectId, input);
    if (config.workTracks?.length || event.type.startsWith('strategy_')) {
      const events = await readEvents(projectId);
      const prior = events.find(e => e.id === event.id);
      if (prior) {
        if (['type', 'task_id', 'actor', 'payload', 'links'].some(k => JSON.stringify(prior[k]) !== JSON.stringify(event[k]))) throw new Error('workflow_gate: idempotency conflict');
        return prior;
      }
      const before = deriveState(config, events);
      validateStrategyEvent(before, event);
      validateWorkflowEvent(config, before, deriveState(config, [...events, event]), event);
    }
    if (event.type === 'task_proposal_applied') {
      const snapshot = await readProposalLog(eventsPath);
      const receipt = inspectProposalEvent(snapshot, event);
      if (receipt) return receipt;
      if (snapshot.bytes + Buffer.byteLength(JSON.stringify(event)) + 1 > 16 * 1024 * 1024) throw new Error('proposal_scope_limit: append/readback must fit 16 MiB');
      const state = deriveState(config, snapshot.events);
      validateProposal(config, state, event, snapshot.watermark);
      const prospective = deriveState(config, [...snapshot.events, event]);
      const task = prospective.tasks.find(t => t.id === event.task_id);
      if (task.column === 'ready') assertReadyTransition(prospective, task.id);
      if (event.payload.changes.column?.after === 'done') assertCompletionMemorialTransition(state, task.id, { actor: event.actor, eventType: 'task_moved' });
    }
    if (config.subject?.kind === 'avatar') {
      const events = await readEvents(projectId);
      const prior = events.find(row => row.id === event.id);
      if (prior) {
        const fields = ['actor', 'type', 'task_id', 'payload', 'links', 'protocol', 'parent_event_id', 'visibility'];
        if (fields.some(field => JSON.stringify(prior[field]) !== JSON.stringify(event[field]))) throw new Error('Idempotency key conflict');
        return prior;
      }
      await validateAvatarEvent(config, deriveState(config, events), event, projectDataDir(projectId));
    }
    await enforceReadyGate(projectId, event);
    await enforceCompletionMemorialGate(projectId, event);
    const handle = await fs.open(eventsPath, 'a');
    try { await handle.writeFile(`${JSON.stringify(event)}\n`, 'utf8'); await handle.sync(); }
    finally { await handle.close(); }
    return event;
  };
  return withAvatarLock(projectDataDir(projectId), append);
}

export async function importTaskMemorialAsset(projectId = DEFAULT_PROJECT_ID, input = {}) {
  const taskId = normalizeOptionalString(input.taskId || input.task_id);
  const actor = normalizeOptionalString(input.actor) || 'Overwatch';
  const requestId = normalizeOptionalString(input.requestId || input.request_id);
  const questId = normalizeOptionalString(input.questId || input.quest_id);
  const captureId = normalizeOptionalString(input.captureId || input.capture_id);
  const lane = normalizeOptionalString(input.lane);
  const localPath = normalizeOptionalString(input.localPath || input.local_path);

  if (!taskId) throw new Error('Memorial asset taskId is required.');
  if (lane !== 'demo_video' && !requestId) throw new Error('Memorial asset requestId is required.');
  if (lane === 'demo_video' && !captureId) throw new Error('Demo video captureId is required.');
  if (!MEMORIAL_ASSET_LANES.has(lane)) {
    throw new Error(`Memorial asset lane must be one of: ${Array.from(MEMORIAL_ASSET_LANES).join(', ')}`);
  }
  if (lane === 'krea2_local' && !questId) throw new Error('Krea 2 memorial asset questId is required.');
  if (!localPath) throw new Error('Memorial asset localPath is required.');

  const sourcePath = path.resolve(localPath);
  const stat = await fs.stat(sourcePath);
  if (!stat.isFile()) throw new Error('Memorial asset localPath must point to a file.');
  const extension = path.extname(sourcePath).toLowerCase();
  const allowedExtensions = lane === 'demo_video' ? MEMORIAL_VIDEO_EXTENSIONS : MEMORIAL_IMAGE_EXTENSIONS;
  const maxBytes = lane === 'demo_video' ? MEMORIAL_VIDEO_MAX_BYTES : MEMORIAL_IMAGE_MAX_BYTES;
  if (stat.size > maxBytes) {
    throw new Error(`Memorial asset exceeds ${maxBytes} bytes.`);
  }
  if (!allowedExtensions.has(extension)) {
    throw new Error(`Memorial asset extension must be one of: ${Array.from(allowedExtensions).join(', ')}`);
  }

  const bytes = await fs.readFile(sourcePath);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const assetId = safePathSegment(input.assetId || input.asset_id || `${lane}-${sha256.slice(0, 16)}`);
  const safeTaskId = safePathSegment(taskId);
  const filename = `${assetId}${extension === '.jpeg' ? '.jpg' : extension}`;
  const relativeStoragePath = path.posix.join('media', 'task-memorials', safeTaskId, filename);
  const destinationPath = path.join(projectDataDir(projectId), ...relativeStoragePath.split('/'));
  await fs.mkdir(path.dirname(destinationPath), { recursive: true });
  if (path.resolve(sourcePath) !== path.resolve(destinationPath)) await fs.copyFile(sourcePath, destinationPath);

  const href = `/v1/projects/${encodeURIComponent(projectId)}/memorial-assets/${encodeURIComponent(safeTaskId)}/${encodeURIComponent(filename)}`;
  const provider = normalizeMemorialProvider(input.provider, lane);
  const eventType = lane === 'gpt_image'
    ? 'task_completion_memorial_attached'
    : lane === 'krea2_local'
      ? 'task_completion_memorial_krea_fulfilled'
      : 'task_demo_capture_attached';

  return appendEvent(projectId, {
    type: eventType,
    actor,
    task_id: taskId,
    links: [{
      label: lane === 'gpt_image'
        ? 'GPT Image task memorial'
        : lane === 'krea2_local'
          ? 'Krea 2 local fulfillment'
          : 'Task product demo clip',
      href
    }],
    protocol: {
      truthStatus: lane === 'gpt_image'
        ? 'generated_asset_attached'
        : lane === 'krea2_local'
          ? 'local_generated_asset_attached'
          : 'observed_product_demo_attached',
      recordOwner: 'hapa-overwatch-kanban',
      source: lane === 'gpt_image'
        ? 'codex-gpt-image-completion-memorial'
        : lane === 'krea2_local'
          ? 'krea2-local-open-quest-fulfillment'
          : 'codex-build-week-progressive-demo-capture'
    },
    payload: {
      taskId,
      requestId,
      questId: questId || null,
      captureId: captureId || null,
      lane,
      asset: {
        id: assetId,
        href,
        storagePath: relativeStoragePath,
        filename,
        mediaType: mediaTypeForExtension(extension),
        bytes: stat.size,
        sha256,
        width: normalizePositiveInteger(input.width),
        height: normalizePositiveInteger(input.height),
        generatedAt: normalizeOptionalString(input.generatedAt || input.generated_at),
        importedAt: new Date().toISOString(),
        publicationState: normalizeOptionalString(input.publicationState) || 'local_private_runtime',
        provider,
        durationSeconds: normalizePositiveNumber(input.durationSeconds || input.duration_seconds),
        fps: normalizePositiveNumber(input.fps),
        codec: normalizeOptionalString(input.codec),
        audioCodec: normalizeOptionalString(input.audioCodec || input.audio_codec),
        hasAudio: input.hasAudio === true || input.has_audio === true,
        posterHref: normalizeOptionalString(input.posterHref || input.poster_href)
      },
      demo: lane === 'demo_video' ? normalizePlainObject(input.demo) : null,
      acceptance: lane === 'krea2_local' && input.acceptance && typeof input.acceptance === 'object'
        ? input.acceptance
        : null
    }
  });
}

export async function appendReviewDecision(projectId = DEFAULT_PROJECT_ID, input = {}) {
  const taskId = String(input.taskId || input.task_id || '').trim();
  if (!taskId) throw new Error('Review decision taskId is required.');

  const decision = String(input.decision || '').trim().toLowerCase();
  if (!REVIEW_DECISIONS.has(decision)) {
    throw new Error(`Review decision must be one of: ${Array.from(REVIEW_DECISIONS).join(', ')}`);
  }

  const actor = String(input.actor || 'Human').trim();
  const note = String(input.note || input.body || '').trim();
  const evidenceHref = String(input.evidenceHref || input.evidence || '').trim();
  const evidenceLabel = String(input.evidenceLabel || 'Review evidence').trim();

  if (!note) throw new Error('Human review note is required.');
  if (!evidenceHref) throw new Error('Evidence link is required.');

  const state = await getProjectState(projectId);
  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) throw new Error(`Unknown task for review decision: ${taskId}`);
  if (task.column !== 'review') {
    throw new Error(`Review decisions can only be applied to review cards. ${taskId} is in ${task.column}.`);
  }

  const targetColumn = REVIEW_DECISION_TARGETS[decision];
  if (targetColumn === 'ready') {
    assertReadyTransition(state, taskId, {
      readinessWaiver: input.readinessWaiver
    });
  }
  const nowId = `${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const followupTitle = String(input.followupTitle || '').trim();
  const followupTaskId = decision === 'promote'
    ? String(input.followupTaskId || slugify(`phase2-${task.id}-${followupTitle || 'follow-up'}-${nowId}`)).trim()
    : null;

  const links = [{ label: evidenceLabel, href: evidenceHref }];
  const events = [];

  const decisionEvent = await appendEvent(projectId, {
    type: 'review_decision',
    actor,
    task_id: taskId,
    links,
    protocol: {
      truthStatus: 'human_review_decision',
      recordOwner: 'hapa-overwatch-kanban',
      source: 'human-review-acceptance-gate'
    },
    payload: {
      taskId,
      decision,
      note,
      evidenceHref,
      evidenceLabel,
      targetColumn,
      followupTaskId,
      followupTitle: followupTitle || null
    }
  });
  events.push(decisionEvent);

  events.push(await appendEvent(projectId, {
    type: 'task_comment',
    actor,
    task_id: taskId,
    links,
    protocol: {
      truthStatus: 'human_review_decision',
      recordOwner: 'hapa-overwatch-kanban',
      source: 'human-review-acceptance-gate'
    },
    payload: {
      body: `Review decision: ${decision}. ${note}`,
      reviewDecisionId: decisionEvent.id
    }
  }));

  if (decision === 'promote') {
    const title = followupTitle || `Phase 2 follow-up: ${task.title}`;
    events.push(await appendEvent(projectId, {
      type: 'task_created',
      actor,
      task_id: followupTaskId,
      links,
      protocol: {
        truthStatus: 'human_review_decision',
        recordOwner: 'hapa-overwatch-kanban',
        source: 'human-review-acceptance-gate'
      },
      payload: {
        taskId: followupTaskId,
        title,
        description: `Follow-up created from human review decision on ${taskId}. ${note}`,
        column: 'backlog',
        owner: task.owner || 'Overwatch',
        priority: 'P1',
        node: task.node,
        lane: 'Phase 2 / Review Follow-up',
        tags: ['phase2', 'review-follow-up', taskId],
        acceptance: [
          'Preserve the linked human review decision and evidence.',
          'Do not mutate repositories, services, scenes, prefabs, credentials, or generated asset promotion paths without explicit authority.',
          'Move to review only after verification evidence is appended.'
        ],
        sourceReviewTaskId: taskId,
        reviewDecisionId: decisionEvent.id
      }
    }));
  }

  events.push(await appendEvent(projectId, {
    type: 'task_moved',
    actor,
    task_id: taskId,
    links,
    protocol: {
      truthStatus: 'human_review_decision',
      recordOwner: 'hapa-overwatch-kanban',
      source: 'human-review-acceptance-gate'
    },
    payload: {
      to: targetColumn,
      decision,
      reviewDecisionId: decisionEvent.id
    }
  }));

  events.push(await appendEvent(projectId, {
    type: 'message',
    actor,
    task_id: taskId,
    links,
    protocol: {
      truthStatus: 'human_review_decision',
      recordOwner: 'hapa-overwatch-kanban',
      source: 'human-review-acceptance-gate'
    },
    payload: {
      scope: 'review',
      body: `${taskId}: ${decision} -> ${targetColumn}. ${note}`
    }
  }));

  return {
    taskId,
    decision,
    targetColumn,
    followupTaskId,
    reviewDecisionId: decisionEvent.id,
    events
  };
}

export function normalizeEvent(projectId, input) {
  const type = String(input.type || '').trim();
  if (!EVENT_TYPES.has(type)) {
    throw new Error(`Unsupported event type: ${type || '(empty)'}`);
  }

  const now = new Date().toISOString();
  const actor = String(input.actor || 'Overwatch').trim();
  if (!actor) {
    throw new Error('Event actor is required.');
  }

  let payload = input.payload && typeof input.payload === 'object' && !Array.isArray(input.payload)
    ? input.payload
    : {};

  if (type === 'task_completion_memorial_requested') {
    payload = normalizeCompletionMemorialRequest(input.task_id || payload.taskId, payload);
  }
  if (type === 'task_completion_memorial_attached') {
    payload = normalizeCompletionMemorialOutcome(input.task_id || payload.taskId, payload, 'gpt_image');
  }
  if (type === 'task_completion_memorial_failed') {
    payload = normalizeCompletionMemorialFailure(input.task_id || payload.taskId, payload);
  }
  if (type === 'task_completion_memorial_krea_fulfilled') {
    payload = normalizeCompletionMemorialOutcome(input.task_id || payload.taskId, payload, 'krea2_local');
  }
  if (type === 'task_completion_memorial_credit_awarded') {
    payload = normalizeCompletionMemorialCredit(input.task_id || payload.taskId, payload, actor);
  }
  if (type === 'task_demo_capture_planned') {
    payload = normalizeTaskDemoCapturePlan(input.task_id || payload.taskId, payload);
  }
  if (type === 'task_demo_capture_attached') {
    payload = normalizeTaskDemoCaptureAttachment(input.task_id || payload.taskId, payload);
  }
  if (type === 'task_demo_capture_disposition') {
    payload = normalizeTaskDemoCaptureDisposition(input.task_id || payload.taskId, payload);
  }

  return {
    id: input.id || `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    project_id: projectId,
    ts: input.ts || now,
    actor,
    type,
    task_id: input.task_id || payload.taskId || null,
    parent_event_id: input.parent_event_id || null,
    visibility: input.visibility || 'project',
    protocol: {
      truthStatus: input.protocol?.truthStatus || payload.truthStatus || 'verified_event',
      recordOwner: input.protocol?.recordOwner || payload.recordOwner || 'hapa-overwatch-kanban',
      source: typeof input.protocol?.source === 'string'
        ? input.protocol.source
        : typeof payload.source === 'string'
          ? payload.source
          : 'operator_entry'
    },
    links: Array.isArray(input.links) ? input.links : [],
    payload
  };
}

export function deriveState(config, events) {
  const columns = config.columns || [];
  const actors = config.actors || [];
  const tasks = new Map();
  const messages = [];
  const checkpoints = [];
  const protocolNotes = [];
  const reviewDecisions = [];
  const eventTypeCounts = {};
  const actorEventCounts = {};

  for (const event of events) {
    eventTypeCounts[event.type] = (eventTypeCounts[event.type] || 0) + 1;
    actorEventCounts[event.actor] = (actorEventCounts[event.actor] || 0) + 1;

    if (event.type === 'task_created') {
      const taskId = event.task_id || event.payload.taskId;
      if (!taskId) continue;
      tasks.set(taskId, {
        id: taskId,
        title: event.payload.title || taskId,
        description: event.payload.description || '',
        column: event.payload.column || columns[0]?.id || 'backlog',
        owner: event.payload.owner || event.actor,
        priority: event.payload.priority || 'P2',
        rank: event.payload.rank ?? null,
        tarot: event.payload.tarot || null,
        node: event.payload.node || null,
        lane: event.payload.lane || 'Coordination',
        tags: Array.isArray(event.payload.tags) ? event.payload.tags : [],
        ...Object.fromEntries(WORKFLOW_FIELDS.filter(k => event.payload[k] !== undefined).map(k => [k, event.payload[k]])),
        acceptance: Array.isArray(event.payload.acceptance) ? event.payload.acceptance : [],
        milestone: normalizeOptionalString(event.payload.milestone),
        epic: normalizeOptionalString(event.payload.epic),
        dependsOn: normalizeStringArray(event.payload.dependsOn),
        estimate: normalizeEstimate(event.payload.estimate),
        estimateScale: normalizeOptionalString(event.payload.estimateScale),
        historical: event.payload.historical && typeof event.payload.historical === 'object'
          ? event.payload.historical
          : null,
        evidenceRequirements: normalizeStringArray(event.payload.evidenceRequirements),
        artifactLinks: normalizeArtifactLinks(event.links),
        readinessWaiver: normalizeReadinessWaiver(event.payload.readinessWaiver),
        createdAt: event.ts,
        updatedAt: event.ts,
        history: [event],
        comments: [],
        blockers: [],
        reviewDecisions: [],
        lastReviewDecision: null,
        completionMemorial: createCompletionMemorialProjection(config, taskId)
      });
      continue;
    }

    if (event.type === 'message') {
      messages.push({
        id: event.id,
        ts: event.ts,
        actor: event.actor,
        scope: event.payload.scope || 'project',
        body: event.payload.body || event.payload.message || '',
        taskId: event.task_id,
        links: event.links
      });
      continue;
    }

    if (event.type === 'checkpoint') {
      checkpoints.push(event);
      continue;
    }

    if (event.type === 'protocol_note') {
      protocolNotes.push(event);
    }

    const taskId = event.task_id || event.payload.taskId;
    if (!taskId || !tasks.has(taskId)) continue;

    const task = tasks.get(taskId);
    task.updatedAt = event.ts;
    task.history.push(event);
    task.artifactLinks = mergeArtifactLinks(task.artifactLinks, event.links);

    if (event.type === 'task_proposal_applied') {
      for (const [field, pair] of Object.entries(event.payload.changes || {})) {
        if (['title','description','priority','column','owner','dependsOn','acceptance'].includes(field)) task[field] = pair.after;
      }
      if (event.payload.changes?.column) task.readinessWaiver = null;
    }

    if (event.type === 'task_updated') {
      for (const field of WORKFLOW_FIELDS) {
        if (event.payload[field] !== undefined) task[field] = event.payload[field];
      }
      for (const field of ['title', 'description', 'priority', 'node', 'lane', 'rank']) {
        if (event.payload[field] !== undefined) task[field] = event.payload[field];
      }
      for (const field of TASK_ROADMAP_FIELDS) {
        if (event.payload[field] === undefined) continue;
        task[field] = field === 'estimate'
          ? normalizeEstimate(event.payload[field])
          : normalizeOptionalString(event.payload[field]);
      }
      for (const field of TASK_ROADMAP_ARRAY_FIELDS) {
        if (event.payload[field] !== undefined) task[field] = normalizeStringArray(event.payload[field]);
      }
      if (Array.isArray(event.payload.tags)) task.tags = event.payload.tags;
      if (Array.isArray(event.payload.acceptance)) task.acceptance = event.payload.acceptance;
      if (event.payload.estimateScale !== undefined) task.estimateScale = normalizeOptionalString(event.payload.estimateScale);
      if (event.payload.historical !== undefined) {
        task.historical = event.payload.historical && typeof event.payload.historical === 'object'
          ? event.payload.historical
          : null;
      }
      if (event.payload.readinessWaiver !== undefined) {
        task.readinessWaiver = normalizeReadinessWaiver(event.payload.readinessWaiver);
      }
    }

    if (event.type === 'task_moved') {
      task.column = event.payload.to || event.payload.column || task.column;
      task.readinessWaiver = task.column === 'ready'
        ? normalizeReadinessWaiver(event.payload.readinessWaiver)
        : null;
    }

    if (event.type === 'task_status_changed') {
      task.column = normalizeTaskColumn(event.payload.status, task.column);
    }

    if (event.type === 'task_assigned') {
      task.owner = event.payload.owner || event.payload.to || task.owner;
    }

    if (event.type === 'task_blocked') {
      task.column = 'blocked';
      task.blockers.push({
        id: event.id,
        ts: event.ts,
        actor: event.actor,
        reason: event.payload.reason || 'Blocked without reason.',
        cleared: false
      });
    }

    if (event.type === 'task_unblocked') {
      for (const blocker of task.blockers) blocker.cleared = true;
      task.column = event.payload.nextColumn || 'ready';
      task.readinessWaiver = task.column === 'ready'
        ? normalizeReadinessWaiver(event.payload.readinessWaiver)
        : null;
    }

    if (event.type === 'task_comment') {
      task.comments.push({
        id: event.id,
        ts: event.ts,
        actor: event.actor,
        body: event.payload.body || event.payload.comment || ''
      });
    }

    if (event.type === 'review_decision') {
      const decision = {
        id: event.id,
        ts: event.ts,
        actor: event.actor,
        decision: event.payload.decision || '',
        note: event.payload.note || '',
        evidenceHref: event.payload.evidenceHref || '',
        evidenceLabel: event.payload.evidenceLabel || 'Review evidence',
        targetColumn: event.payload.targetColumn || REVIEW_DECISION_TARGETS[event.payload.decision] || '',
        followupTaskId: event.payload.followupTaskId || null
      };
      task.reviewDecisions.push(decision);
      task.lastReviewDecision = decision;
      reviewDecisions.push({ taskId, ...decision });
    }

    if (event.type === 'task_completion_memorial_requested') {
      applyCompletionMemorialRequest(task.completionMemorial, event);
    }

    if (event.type === 'task_completion_memorial_attached') {
      applyCompletionMemorialAttachment(task.completionMemorial, event, 'gpt_image');
    }

    if (event.type === 'task_completion_memorial_failed') {
      applyCompletionMemorialFailure(task.completionMemorial, event);
    }

    if (event.type === 'task_completion_memorial_krea_fulfilled') {
      applyCompletionMemorialAttachment(task.completionMemorial, event, 'krea2_local');
    }

    if (event.type === 'task_completion_memorial_credit_awarded') {
      applyCompletionMemorialCredit(task.completionMemorial, event);
    }

    if (event.type === 'task_demo_capture_planned') {
      applyTaskDemoCapturePlan(task.completionMemorial, event);
    }

    if (event.type === 'task_demo_capture_attached') {
      applyTaskDemoCaptureAttachment(task.completionMemorial, event);
    }

    if (event.type === 'task_demo_capture_disposition') {
      applyTaskDemoCaptureDisposition(task.completionMemorial, event);
    }
  }

  const tasksList = Array.from(tasks.values());
  for (const task of tasksList) finalizeCompletionMemorialProjection(config, task);
  if (config.subject?.kind === 'avatar') projectAvatarCards(tasksList, events);
  const roadmap = buildRoadmapProjection(tasksList);
  const workflow = projectWorkflow(config, tasksList);

  tasksList.sort((a, b) => {
    const colA = columns.findIndex((column) => column.id === a.column);
    const colB = columns.findIndex((column) => column.id === b.column);
    if (colA !== colB) return colA - colB;
    if (config.subject?.kind === 'avatar') return (a.rank ?? 999999) - (b.rank ?? 999999) || a.id.localeCompare(b.id);
    return a.createdAt.localeCompare(b.createdAt);
  });

  const columnCounts = {};
  for (const column of columns) columnCounts[column.id] = 0;
  for (const task of tasksList) {
    columnCounts[task.column] = (columnCounts[task.column] || 0) + 1;
  }

  const actorLoad = {};
  for (const actor of actors) {
    actorLoad[actor.id] = {
      id: actor.id,
      label: actor.label,
      color: actor.color,
      activeTasks: 0,
      blockedTasks: 0,
      doneTasks: 0,
      eventCount: actorEventCounts[actor.id] || 0
    };
  }

  for (const task of tasksList) {
    if (!actorLoad[task.owner]) {
      actorLoad[task.owner] = {
        id: task.owner,
        label: task.owner,
        color: '#9aa4b2',
        activeTasks: 0,
        blockedTasks: 0,
        doneTasks: 0,
        eventCount: actorEventCounts[task.owner] || 0
      };
    }
    if (task.column === 'done') actorLoad[task.owner].doneTasks += 1;
    else actorLoad[task.owner].activeTasks += 1;
    if (task.column === 'blocked') actorLoad[task.owner].blockedTasks += 1;
  }

  const doneCount = columnCounts.done || 0;
  const blockedCount = columnCounts.blocked || 0;
  const progress = tasksList.length ? Math.round((doneCount / tasksList.length) * 100) : 0;
  const estimatedTasks = tasksList.filter((task) => task.estimate !== null);
  const historicalTasks = tasksList.filter(isHistoricalBackfill);
  const totalEstimatePoints = estimatedTasks.reduce((sum, task) => sum + estimateWeight(task.estimate), 0);
  const doneEstimatePoints = estimatedTasks
    .filter((task) => task.column === 'done')
    .reduce((sum, task) => sum + estimateWeight(task.estimate), 0);
  const historicalEstimatePoints = historicalTasks.reduce((sum, task) => sum + estimateWeight(task.estimate), 0);
  const memorialTasks = tasksList.filter((task) => task.completionMemorial?.policyEnabled);
  const memorialRequested = memorialTasks.filter((task) => task.completionMemorial.request).length;
  const memorialAttached = memorialTasks.filter((task) => task.completionMemorial.gptImage.status === 'attached').length;
  const memorialFailed = memorialTasks.filter((task) => task.completionMemorial.gptImage.status === 'failed').length;
  const kreaOpenQuests = memorialTasks.filter((task) => task.completionMemorial.krea2Quest.status === 'open').length;
  const kreaFulfilledQuests = memorialTasks.filter((task) => task.completionMemorial.krea2Quest.status === 'fulfilled').length;
  const guildCreditAwards = memorialTasks.reduce((sum, task) => sum + task.completionMemorial.guildCredits.length, 0);
  const demoCapturePlanned = memorialTasks.filter((task) => task.completionMemorial.demoCapture.plan).length;
  const demoCaptureClips = memorialTasks.reduce((sum, task) => sum + task.completionMemorial.demoCapture.clips.length, 0);
  const demoCaptureNotApplicable = memorialTasks.filter((task) => task.completionMemorial.demoCapture.status === 'not_applicable').length;
  const demoCaptureFailed = memorialTasks.filter((task) => task.completionMemorial.demoCapture.status === 'failed').length;
  const demoCaptureRequiredOpen = memorialTasks.filter((task) => task.completionMemorial.demoCapture.required
    && !['captured', 'failed'].includes(task.completionMemorial.demoCapture.status)).length;

  return {
    project: {
      id: config.id,
      name: config.name,
      summary: config.summary,
      protocolVersion: config.protocolVersion,
      subject: config.subject || null,
      priorityTracks: config.priorityTracks || []
    },
    columns,
    workflow,
    planning: projectStrategies(events, tasksList),
    actors,
    protocol: config.protocol,
    tasks: tasksList,
    messages: messages.slice(-80).reverse(),
    checkpoints: checkpoints.slice(-20).reverse(),
    protocolNotes: protocolNotes.slice(-20).reverse(),
    telemetry: {
      ok: blockedCount === 0,
      generatedAt: new Date().toISOString(),
      totalEvents: events.length,
      totalTasks: tasksList.length,
      columnCounts,
      eventTypeCounts,
      actorLoad: Object.values(actorLoad),
      blockedCount,
      doneCount,
      reviewDecisionCount: reviewDecisions.length,
      progress,
      estimatedTasks: estimatedTasks.length,
      totalEstimatePoints,
      doneEstimatePoints,
      historicalBackfillTasks: historicalTasks.length,
      historicalBackfillPoints: historicalEstimatePoints,
      completionMemorials: {
        policyTasks: memorialTasks.length,
        requested: memorialRequested,
        gptImageAttached: memorialAttached,
        gptImageFailed: memorialFailed,
        kreaOpenQuests,
        kreaFulfilledQuests,
        guildCreditAwards,
        demoCapturePlanned,
        demoCaptureClips,
        demoCaptureNotApplicable,
        demoCaptureFailed,
        demoCaptureRequiredOpen,
        doneGateViolations: memorialTasks.filter((task) => task.column === 'done' && !task.completionMemorial.doneGateSatisfied).length
      },
      roadmapOk: roadmap.dependencyHealth.ok,
      dependencyIssues: {
        unknown: roadmap.dependencyHealth.unknown.length,
        cycles: roadmap.dependencyHealth.cycles.length,
        readyViolations: roadmap.dependencyHealth.readyViolations.length,
        milestoneInversions: roadmap.dependencyHealth.milestoneInversions.length,
        proseDependencyGaps: roadmap.dependencyHealth.proseDependencyGaps.length,
        unrootedGates: roadmap.dependencyHealth.unrootedGates.length,
        criticalPathInversions: roadmap.dependencyHealth.criticalPathInversions.length
      },
      lastEvent: events.at(-1) || null
    },
    roadmap,
    reviewGate: {
      decisions: Array.from(REVIEW_DECISIONS),
      targets: REVIEW_DECISION_TARGETS,
      reviewTasks: tasksList.filter((task) => task.column === 'review').map((task) => ({
        id: task.id,
        title: task.title,
        owner: task.owner,
        priority: task.priority,
        riskTags: task.tags
      })),
      decisionCount: reviewDecisions.length,
      recentDecisions: reviewDecisions.slice(-20).reverse()
    },
    completionMemorials: {
      policy: normalizeCompletionMemorialPolicy(config.protocol?.completionMemorialPolicy),
      ordered: tasksList
        .filter((task) => task.completionMemorial?.request)
        .sort((a, b) => (a.completionMemorial.request.sequence || 0) - (b.completionMemorial.request.sequence || 0))
        .map((task) => ({
          taskId: task.id,
          title: task.title,
          column: task.column,
          request: task.completionMemorial.request,
          gptImage: task.completionMemorial.gptImage,
          krea2Quest: task.completionMemorial.krea2Quest,
          guildCredits: task.completionMemorial.guildCredits,
          demoCapture: task.completionMemorial.demoCapture,
          doneGateSatisfied: task.completionMemorial.doneGateSatisfied
        }))
    }
  };
}

export async function getProjectState(projectId = DEFAULT_PROJECT_ID) {
  const config = await readProjectConfig(projectId);
  const events = await readEvents(projectId);
  return deriveState(config, events);
}

export async function smoke(projectId = DEFAULT_PROJECT_ID) {
  const started = Date.now();
  const config = await readProjectConfig(projectId);
  const events = await readEvents(projectId);
  const state = deriveState(config, events);

  const checks = [
    {
      name: 'config_loaded',
      ok: Boolean(config.id && config.columns?.length && config.actors?.length),
      data: { project_id: config.id }
    },
    {
      name: 'events_parse',
      ok: events.length > 0,
      data: { events: events.length }
    },
    {
      name: 'board_projection',
      ok: state.tasks.length > 0 && state.columns.length > 0,
      data: { tasks: state.tasks.length, columns: state.columns.length }
    },
    {
      name: 'telemetry_projection',
      ok: typeof state.telemetry.progress === 'number',
      data: { progress: state.telemetry.progress, blocked: state.telemetry.blockedCount }
    },
    {
      name: 'review_gate_projection',
      ok: Array.isArray(state.reviewGate.reviewTasks) && state.reviewGate.decisions.length === 4,
      data: {
        reviewTasks: state.reviewGate.reviewTasks.length,
        decisions: state.reviewGate.decisions
      }
    },
    {
      name: 'roadmap_metadata_projection',
      ok: state.tasks.every((task) => (
        Array.isArray(task.dependsOn)
        && Array.isArray(task.evidenceRequirements)
        && task.readiness
      )),
      data: {
        milestones: state.roadmap.milestones.length,
        epics: state.roadmap.epics.length,
        dependencyEdges: state.roadmap.dependencyHealth.totalEdges
      }
    },
    {
      name: 'dependency_graph_integrity',
      ok: state.roadmap.dependencyHealth.unknown.length === 0
        && state.roadmap.dependencyHealth.cycles.length === 0
        && state.roadmap.dependencyHealth.readyViolations.length === 0
        && state.roadmap.dependencyHealth.milestoneInversions.length === 0
        && state.roadmap.dependencyHealth.proseDependencyGaps.length === 0
        && state.roadmap.dependencyHealth.unrootedGates.length === 0
        && state.roadmap.dependencyHealth.criticalPathInversions.length === 0,
      data: {
        unknown: state.roadmap.dependencyHealth.unknown.length,
        cycles: state.roadmap.dependencyHealth.cycles.length,
        readyViolations: state.roadmap.dependencyHealth.readyViolations.length,
        milestoneInversions: state.roadmap.dependencyHealth.milestoneInversions.length,
        proseDependencyGaps: state.roadmap.dependencyHealth.proseDependencyGaps.length,
        unrootedGates: state.roadmap.dependencyHealth.unrootedGates.length,
        criticalPathInversions: state.roadmap.dependencyHealth.criticalPathInversions.length
      }
    },
    {
      name: 'completion_memorial_projection',
      ok: !state.completionMemorials.policy.enabled
        || state.telemetry.completionMemorials.doneGateViolations === 0,
      data: state.telemetry.completionMemorials
    }
  ];

  return {
    ok: checks.every((check) => check.ok),
    run_id: `overwatch_smoke_${Date.now()}`,
    duration_seconds: Number(((Date.now() - started) / 1000).toFixed(3)),
    steps_results: checks.map((check) => ({
      ...check,
      duration_seconds: 0,
      error: check.ok ? null : 'check failed'
    })),
    tasks: state.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      column: task.column,
      owner: task.owner
    })),
    downloads: [],
    provenance: {
      project_id: projectId,
      record_owner: 'hapa-overwatch-kanban',
      event_log: projectEventsPath(projectId)
    }
  };
}

async function enforceReadyGate(projectId, event) {
  const targetColumn = event.type === 'task_created'
    ? event.payload.column
    : event.type === 'task_moved'
      ? event.payload.to || event.payload.column
      : event.type === 'task_unblocked'
        ? event.payload.nextColumn || 'ready'
        : null;

  const updatesReadyTaskDependencies = event.type === 'task_updated'
    && event.payload.dependsOn !== undefined;

  if (targetColumn !== 'ready' && !updatesReadyTaskDependencies) return;

  const state = await getProjectState(projectId);
  const taskId = event.task_id || event.payload.taskId;

  if (event.type === 'task_created') {
    assertReadyTransition(state, taskId, {
      dependsOn: event.payload.dependsOn,
      readinessWaiver: event.payload.readinessWaiver,
      creating: true
    });
    return;
  }

  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (updatesReadyTaskDependencies && task?.column !== 'ready') return;

  assertReadyTransition(state, taskId, {
    dependsOn: event.payload.dependsOn,
    readinessWaiver: event.payload.readinessWaiver
  });
}

async function enforceCompletionMemorialGate(projectId, event) {
  const targetColumn = event.type === 'task_created'
    ? event.payload.column
    : event.type === 'task_moved'
      ? event.payload.to || event.payload.column
      : null;
  if (targetColumn !== 'done') return;

  const state = await getProjectState(projectId);
  assertCompletionMemorialTransition(state, event.task_id || event.payload.taskId, {
    actor: event.actor,
    eventType: event.type
  });
}

export function assertCompletionMemorialTransition(state, taskId, options = {}) {
  const policy = normalizeCompletionMemorialPolicy(state.protocol?.completionMemorialPolicy);
  if (!policy.enabled) return { ok: true, required: false, reason: 'policy_disabled' };

  const actor = normalizeOptionalString(options.actor) || 'Overwatch';
  if (policy.exemptActors.includes(actor)) {
    return { ok: true, required: false, reason: 'actor_exempt' };
  }
  if (policy.grandfatheredTaskIds.includes(taskId)) {
    return { ok: true, required: false, reason: 'task_grandfathered' };
  }

  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task) throw new Error(`completion_memorial_gate: unknown task ${taskId}`);
  const memorial = task.completionMemorial;
  const missing = [];
  if (!memorial?.request) missing.push('stored GPT Image request');
  if (policy.requireGptImageOutcome && !['attached', 'failed'].includes(memorial?.gptImage?.status)) missing.push('GPT Image attachment or honest failure receipt');
  if (policy.requireKrea2OpenQuest && !['open', 'fulfilled'].includes(memorial?.krea2Quest?.status)) missing.push('linked Krea 2 open quest');
  if (policy.requireImplementationEvidence && !memorial?.request?.completionEvidence?.length) missing.push('implementation evidence');
  if (policy.requireDemoCapturePlan && !memorial?.demoCapture?.plan) missing.push('emotional demo capture plan');
  if (policy.requireDemoCaptureDisposition) {
    const validDemoStates = memorial?.demoCapture?.required
      ? (policy.allowHonestDemoCaptureFailure ? ['captured', 'failed'] : ['captured'])
      : ['captured', 'not_applicable', ...(policy.allowHonestDemoCaptureFailure ? ['failed'] : [])];
    if (!validDemoStates.includes(memorial?.demoCapture?.status)) {
      missing.push(memorial?.demoCapture?.required ? 'required product demo clip or honest failure receipt' : 'demo capture clip or not-applicable disposition');
    }
  }

  if (missing.length) {
    throw new Error(
      `completion_memorial_gate: ${taskId} cannot move to done; missing ${missing.join(', ')}. `
      + 'Append the completion memorial request, record the GPT Image outcome, preserve the Krea 2 fulfillment quest, and resolve the task demo-capture plan first.'
    );
  }
  return { ok: true, required: true, reason: 'memorial_complete' };
}

export function assertReadyTransition(state, taskId, options = {}) {
  const waiver = normalizeReadinessWaiver(options.readinessWaiver);
  if (waiver) return { ok: true, waived: true, waiver };

  const task = state.tasks.find((candidate) => candidate.id === taskId);
  if (!task && !options.creating) {
    throw new Error(`ready_dependency_gate: unknown task ${taskId}`);
  }

  const dependsOn = options.dependsOn === undefined
    ? normalizeStringArray(task?.dependsOn)
    : normalizeStringArray(options.dependsOn);
  const taskById = new Map(state.tasks.map((candidate) => [candidate.id, candidate]));
  const unknown = dependsOn.filter((dependencyId) => !taskById.has(dependencyId));
  const incomplete = dependsOn.filter((dependencyId) => {
    const dependency = taskById.get(dependencyId);
    return dependency && dependency.column !== 'done';
  });
  const selfDependency = dependsOn.includes(taskId) ? [taskId] : [];
  const existingCycle = state.roadmap?.dependencyHealth?.cycles
    ?.filter((candidate) => candidate.includes(taskId))
    .flat() || [];
  const prospectiveCycles = findProspectiveDependencyCycles(taskId, dependsOn, taskById);

  const violations = Array.from(new Set([
    ...unknown.map((id) => `${id} (unknown)`),
    ...incomplete.map((id) => `${id} (${taskById.get(id)?.column || 'missing'})`),
    ...selfDependency.map((id) => `${id} (self dependency)`),
    ...existingCycle.map((id) => `${id} (cycle)`),
    ...prospectiveCycles.map((path) => `${path.join(' -> ')} (prospective cycle)`)
  ]));

  if (violations.length) {
    throw new Error(
      `ready_dependency_gate: ${taskId} has unmet roadmap dependencies: ${violations.join(', ')}. `
      + 'Complete them or provide readinessWaiver { reason, approvedBy }.'
    );
  }

  return { ok: true, waived: false, waiver: null };
}

function findProspectiveDependencyCycles(taskId, dependsOn, taskById) {
  const cycles = [];

  for (const rootDependencyId of dependsOn) {
    const pending = [
      { currentId: rootDependencyId, path: [taskId] },
    ];
    const visited = new Set();

    while (pending.length > 0) {
      const current = pending.pop();
      if (!current) break;
      if (current.currentId === taskId) {
        cycles.push([...current.path, taskId]);
        break;
      }
      if (visited.has(current.currentId)) continue;
      visited.add(current.currentId);

      const dependencies =
        taskById.get(current.currentId)?.dependsOn || [];
      for (let index = dependencies.length - 1; index >= 0; index -= 1) {
        pending.push({
          currentId: dependencies[index],
          path: [...current.path, current.currentId],
        });
      }
    }
  }
  return cycles;
}

export function buildRoadmapProjection(tasks) {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const unknown = [];
  const milestoneInversions = [];
  const proseDependencyGaps = [];
  const unrootedGates = [];
  let totalEdges = 0;

  for (const task of tasks) {
    task.dependsOn = normalizeStringArray(task.dependsOn);
    task.evidenceRequirements = normalizeStringArray(task.evidenceRequirements);
    task.milestone = normalizeOptionalString(task.milestone);
    task.epic = normalizeOptionalString(task.epic);
    task.estimate = normalizeEstimate(task.estimate);
    totalEdges += task.dependsOn.length;
    if (/^\s*depends on\b/i.test(task.description || '') && task.dependsOn.length === 0) {
      proseDependencyGaps.push({ taskId: task.id });
    }
    if (task.tags?.includes('milestone-gate') && task.dependsOn.length === 0) {
      unrootedGates.push({ taskId: task.id, milestone: task.milestone });
    }
    for (const dependencyId of task.dependsOn) {
      const dependency = taskById.get(dependencyId);
      if (!dependency) {
        unknown.push({ taskId: task.id, dependencyId });
        continue;
      }

      const taskMilestoneOrder = milestoneOrder(task.milestone);
      const dependencyMilestoneOrder = milestoneOrder(dependency.milestone);
      if (
        taskMilestoneOrder !== null
        && dependencyMilestoneOrder !== null
        && dependencyMilestoneOrder > taskMilestoneOrder
      ) {
        milestoneInversions.push({
          taskId: task.id,
          taskMilestone: task.milestone,
          dependencyId,
          dependencyMilestone: dependency.milestone
        });
      }
    }
  }

  const cycles = findDependencyCycles(tasks, taskById);
  const cycleTaskIds = new Set(cycles.flat());
  const readyViolations = [];

  for (const task of tasks) {
    const dependencies = task.dependsOn.map((dependencyId) => {
      const dependency = taskById.get(dependencyId);
      return {
        id: dependencyId,
        known: Boolean(dependency),
        column: dependency?.column || null,
        complete: dependency?.column === 'done'
      };
    });
    const unmet = dependencies.filter((dependency) => !dependency.complete);
    const waiver = normalizeReadinessWaiver(task.readinessWaiver);
    const inCycle = cycleTaskIds.has(task.id);
    const eligible = unmet.length === 0 && !inCycle;
    const valid = eligible || Boolean(waiver);

    task.readiness = {
      eligible,
      valid,
      waived: Boolean(waiver),
      waiver,
      inCycle,
      completeCount: dependencies.filter((dependency) => dependency.complete).length,
      totalCount: dependencies.length,
      dependencies,
      unmet: unmet.map((dependency) => dependency.id)
    };

    if (task.column === 'ready' && !valid) {
      readyViolations.push({
        taskId: task.id,
        unmet: task.readiness.unmet,
        inCycle
      });
    }
  }

  const criticalPath = calculateCriticalPath(tasks, taskById, cycleTaskIds);
  const criticalPathInversions = [];
  for (let index = 1; index < criticalPath.length; index += 1) {
    const previous = criticalPath[index - 1];
    const current = criticalPath[index];
    const previousOrder = milestoneOrder(previous.milestone);
    const currentOrder = milestoneOrder(current.milestone);
    if (previousOrder !== null && currentOrder !== null && currentOrder < previousOrder) {
      criticalPathInversions.push({
        fromTaskId: previous.id,
        fromMilestone: previous.milestone,
        toTaskId: current.id,
        toMilestone: current.milestone
      });
    }
  }
  const criticalTaskIds = new Set(criticalPath.map((item) => item.id));
  for (const task of tasks) task.onCriticalPath = criticalTaskIds.has(task.id);

  const milestones = summarizeRoadmapGroups(tasks, 'milestone');
  const epics = summarizeRoadmapGroups(tasks, 'epic');
  const lovableGates = tasks
    .filter(isLovableGate)
    .map(taskRoadmapSummary)
    .sort((a, b) => roadmapStatusRank(a.column) - roadmapStatusRank(b.column));

  return {
    milestones,
    epics,
    criticalPath,
    lovableGates,
    unassigned: {
      milestone: tasks.filter((task) => !task.milestone).length,
      epic: tasks.filter((task) => !task.epic).length
    },
    dependencyHealth: {
      ok: unknown.length === 0
        && cycles.length === 0
        && readyViolations.length === 0
        && milestoneInversions.length === 0
        && proseDependencyGaps.length === 0
        && unrootedGates.length === 0
        && criticalPathInversions.length === 0,
      totalEdges,
      unknown,
      cycles,
      readyViolations,
      milestoneInversions,
      proseDependencyGaps,
      unrootedGates,
      criticalPathInversions
    }
  };
}

function milestoneOrder(value) {
  const match = String(value || '').trim().match(/^M(\d+)\b/i);
  return match ? Number(match[1]) : null;
}

function findDependencyCycles(tasks, taskById) {
  const visiting = new Set();
  const visited = new Set();
  const stack = [];
  const cycles = [];
  const cycleKeys = new Set();

  function visit(taskId) {
    if (visiting.has(taskId)) {
      const start = stack.indexOf(taskId);
      const cycle = [...stack.slice(start), taskId];
      const key = [...new Set(cycle)].sort().join('|');
      if (!cycleKeys.has(key)) {
        cycleKeys.add(key);
        cycles.push(cycle);
      }
      return;
    }
    if (visited.has(taskId)) return;

    visiting.add(taskId);
    stack.push(taskId);
    const task = taskById.get(taskId);
    for (const dependencyId of task?.dependsOn || []) {
      if (taskById.has(dependencyId)) visit(dependencyId);
    }
    stack.pop();
    visiting.delete(taskId);
    visited.add(taskId);
  }

  for (const task of tasks) visit(task.id);
  return cycles;
}

function calculateCriticalPath(tasks, taskById, cycleTaskIds) {
  const memo = new Map();

  function longestPath(taskId) {
    if (memo.has(taskId)) return memo.get(taskId);
    const task = taskById.get(taskId);
    if (!task || cycleTaskIds.has(taskId)) return { weight: 0, path: [] };

    let best = { weight: 0, path: [] };
    for (const dependencyId of task.dependsOn || []) {
      if (!taskById.has(dependencyId) || cycleTaskIds.has(dependencyId)) continue;
      const candidate = longestPath(dependencyId);
      if (candidate.weight > best.weight) best = candidate;
    }

    const result = {
      weight: best.weight + estimateWeight(task.estimate),
      path: [...best.path, taskId]
    };
    memo.set(taskId, result);
    return result;
  }

  let best = { weight: 0, path: [] };
  for (const task of tasks.filter((candidate) => !isPostFoundationTask(candidate))) {
    const candidate = longestPath(task.id);
    if (candidate.weight > best.weight) best = candidate;
  }

  return best.path.map((taskId) => taskRoadmapSummary(taskById.get(taskId)));
}

function isPostFoundationTask(task) {
  const milestone = String(task?.milestone || '').trim().toUpperCase();
  return milestone === 'POST'
    || milestone === 'M8'
    || task?.tags?.includes('post-foundation')
    || task?.tags?.includes('deferred');
}

export function normalizeCompletionMemorialPolicy(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    enabled: input.enabled === true,
    schemaVersion: normalizeOptionalString(input.schemaVersion) || 'hapa.task-completion-memorial-policy.v1',
    sprintId: normalizeOptionalString(input.sprintId),
    epochId: normalizeOptionalString(input.epochId),
    displayCredits: normalizeStringArray(input.displayCredits),
    exemptActors: normalizeStringArray(input.exemptActors || ['Human', 'QuestKeeper']),
    grandfatheredTaskIds: normalizeStringArray(input.grandfatheredTaskIds),
    requireImplementationEvidence: input.requireImplementationEvidence !== false,
    requireGptImageOutcome: input.requireGptImageOutcome !== false,
    requireKrea2OpenQuest: input.requireKrea2OpenQuest !== false,
    requireDemoCapturePlan: input.requireDemoCapturePlan === true,
    requireDemoCaptureDisposition: input.requireDemoCaptureDisposition === true,
    demoCaptureRequiredTaskIds: normalizeStringArray(input.demoCaptureRequiredTaskIds),
    demoCaptureRequiredTag: normalizeOptionalString(input.demoCaptureRequiredTag) || 'demo-capture-required',
    allowHonestDemoCaptureFailure: input.allowHonestDemoCaptureFailure !== false,
    demoCaptureTargetSeconds: normalizePositiveNumber(input.demoCaptureTargetSeconds) || 15,
    demoCaptureMaxSeconds: normalizePositiveNumber(input.demoCaptureMaxSeconds) || 45,
    guildCreditUnit: normalizeOptionalString(input.guildCreditUnit) || 'HAPA_BUILD_WEEK_CONTRIBUTION_POINT',
    nonMonetary: input.nonMonetary !== false,
    artDirectionId: normalizeOptionalString(input.artDirectionId) || 'hapa-build-week-memorial-v1'
  };
}

function createCompletionMemorialProjection(config, taskId) {
  const policy = normalizeCompletionMemorialPolicy(config.protocol?.completionMemorialPolicy);
  return {
    policyEnabled: policy.enabled,
    grandfathered: policy.grandfatheredTaskIds.includes(taskId),
    request: null,
    requests: [],
    gptImage: { status: 'not_requested', asset: null, failure: null },
    krea2Quest: { status: 'not_opened', questId: null, prompt: null, asset: null },
    guildCredits: [],
    demoCapture: {
      required: policy.demoCaptureRequiredTaskIds.includes(taskId),
      status: 'unplanned',
      plan: null,
      plans: [],
      clips: [],
      disposition: null
    },
    doneGateSatisfied: !policy.enabled || policy.grandfatheredTaskIds.includes(taskId),
    doneGateMissing: []
  };
}

function applyCompletionMemorialRequest(memorial, event) {
  const request = {
    eventId: event.id,
    sequence: event.sequence || null,
    ts: event.ts,
    actor: event.actor,
    requestId: event.payload.requestId,
    closeAttemptId: event.payload.closeAttemptId,
    summary: event.payload.completion.summary,
    completionEvidence: event.payload.completion.evidence,
    attribution: event.payload.attribution,
    visualBrief: event.payload.visualBrief,
    gptImageRequest: event.payload.gptImageRequest,
    krea2OpenQuest: event.payload.krea2OpenQuest
  };
  memorial.requests.push(request);
  memorial.request = request;
  memorial.gptImage = { status: 'requested', asset: null, failure: null, requestId: request.requestId };
  memorial.krea2Quest = {
    status: 'open',
    questId: request.krea2OpenQuest.questId,
    prompt: request.krea2OpenQuest.prompt,
    promptSha256: request.krea2OpenQuest.promptSha256,
    provider: request.krea2OpenQuest.provider,
    creditPolicy: request.krea2OpenQuest.creditPolicy,
    asset: null,
    openedByEventId: event.id
  };
}

function applyCompletionMemorialAttachment(memorial, event, lane) {
  if (lane === 'gpt_image') {
    memorial.gptImage = {
      status: 'attached',
      requestId: event.payload.requestId,
      eventId: event.id,
      asset: event.payload.asset,
      failure: null
    };
    return;
  }
  memorial.krea2Quest = {
    ...memorial.krea2Quest,
    status: 'fulfilled',
    requestId: event.payload.requestId,
    questId: event.payload.questId,
    fulfilledByEventId: event.id,
    asset: event.payload.asset,
    acceptance: event.payload.acceptance || null
  };
}

function applyCompletionMemorialFailure(memorial, event) {
  memorial.gptImage = {
    status: 'failed',
    requestId: event.payload.requestId,
    eventId: event.id,
    asset: null,
    failure: event.payload.failure
  };
}

function applyCompletionMemorialCredit(memorial, event) {
  memorial.guildCredits.push({
    eventId: event.id,
    ts: event.ts,
    actor: event.actor,
    requestId: event.payload.requestId,
    questId: event.payload.questId,
    award: event.payload.award,
    approval: event.payload.approval
  });
}

function applyTaskDemoCapturePlan(memorial, event) {
  const plan = {
    eventId: event.id,
    sequence: event.sequence || null,
    ts: event.ts,
    actor: event.actor,
    ...event.payload
  };
  memorial.demoCapture.plans.push(plan);
  memorial.demoCapture.plan = plan;
  memorial.demoCapture.required = plan.eligibility === 'required' || memorial.demoCapture.required;
  if (!['captured', 'failed', 'not_applicable'].includes(memorial.demoCapture.status)) {
    memorial.demoCapture.status = 'planned';
  }
}

function applyTaskDemoCaptureAttachment(memorial, event) {
  const clip = {
    eventId: event.id,
    sequence: event.sequence || null,
    ts: event.ts,
    actor: event.actor,
    captureId: event.payload.captureId,
    asset: event.payload.asset,
    demo: event.payload.demo || {},
    links: event.links || []
  };
  memorial.demoCapture.clips.push(clip);
  memorial.demoCapture.status = 'captured';
  memorial.demoCapture.disposition = null;
}

function applyTaskDemoCaptureDisposition(memorial, event) {
  memorial.demoCapture.status = event.payload.status;
  memorial.demoCapture.disposition = {
    eventId: event.id,
    sequence: event.sequence || null,
    ts: event.ts,
    actor: event.actor,
    ...event.payload
  };
}

function finalizeCompletionMemorialProjection(config, task) {
  const policy = normalizeCompletionMemorialPolicy(config.protocol?.completionMemorialPolicy);
  const memorial = task.completionMemorial;
  const missing = [];
  if (policy.enabled && !memorial.grandfathered) {
    if (!memorial.request) missing.push('request');
    if (policy.requireImplementationEvidence && !memorial.request?.completionEvidence?.length) missing.push('implementation_evidence');
    if (policy.requireGptImageOutcome && !['attached', 'failed'].includes(memorial.gptImage.status)) missing.push('gpt_image_outcome');
    if (policy.requireKrea2OpenQuest && !['open', 'fulfilled'].includes(memorial.krea2Quest.status)) missing.push('krea2_open_quest');
    const requiredByTag = task.tags?.includes(policy.demoCaptureRequiredTag);
    memorial.demoCapture.required = memorial.demoCapture.required
      || policy.demoCaptureRequiredTaskIds.includes(task.id)
      || requiredByTag;
    if (policy.requireDemoCapturePlan && !memorial.demoCapture.plan) missing.push('demo_capture_plan');
    if (policy.requireDemoCaptureDisposition) {
      const allowedStates = memorial.demoCapture.required
        ? (policy.allowHonestDemoCaptureFailure ? ['captured', 'failed'] : ['captured'])
        : ['captured', 'not_applicable', ...(policy.allowHonestDemoCaptureFailure ? ['failed'] : [])];
      if (!allowedStates.includes(memorial.demoCapture.status)) missing.push('demo_capture_outcome');
    }
  }
  memorial.doneGateMissing = missing;
  memorial.doneGateSatisfied = !policy.enabled || memorial.grandfathered || missing.length === 0;
}

function normalizeTaskDemoCapturePlan(taskIdValue, payload) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const captureId = normalizeOptionalString(payload.captureId);
  const eligibility = normalizeOptionalString(payload.eligibility) || 'optional';
  const intent = normalizePlainObject(payload.intent);
  const capture = normalizePlainObject(payload.capture);
  const edit = normalizePlainObject(payload.edit);
  if (!taskId) throw new Error('Task demo capture plan taskId is required.');
  if (!captureId) throw new Error('Task demo capture plan captureId is required.');
  if (!['required', 'optional', 'not_applicable'].includes(eligibility)) {
    throw new Error('Task demo capture eligibility must be required, optional, or not_applicable.');
  }
  if (!normalizeOptionalString(intent.viewerEmotion)) throw new Error('Task demo capture viewerEmotion is required.');
  if (!normalizeOptionalString(intent.proofMoment)) throw new Error('Task demo capture proofMoment is required.');
  if (!normalizeOptionalString(edit.hyperframesRole)) throw new Error('Task demo capture HyperFrames role is required.');
  return {
    ...payload,
    schemaVersion: normalizeOptionalString(payload.schemaVersion) || 'hapa.task-demo-capture-plan.v1',
    taskId,
    captureId,
    eligibility,
    intent: {
      viewerEmotion: normalizeOptionalString(intent.viewerEmotion),
      narrativeBeat: normalizeOptionalString(intent.narrativeBeat),
      beforeState: normalizeOptionalString(intent.beforeState),
      action: normalizeOptionalString(intent.action),
      payoff: normalizeOptionalString(intent.payoff),
      proofMoment: normalizeOptionalString(intent.proofMoment)
    },
    capture: {
      surface: normalizeOptionalString(capture.surface) || 'window-scoped-app-capture',
      targetDurationSeconds: normalizePositiveNumber(capture.targetDurationSeconds) || 15,
      maxDurationSeconds: normalizePositiveNumber(capture.maxDurationSeconds) || 45,
      width: normalizePositiveInteger(capture.width),
      height: normalizePositiveInteger(capture.height),
      fps: normalizePositiveNumber(capture.fps) || 30,
      audioPolicy: normalizeOptionalString(capture.audioPolicy) || 'silent-source-clip',
      privacyBoundary: normalizeOptionalString(capture.privacyBoundary) || 'Capture only the named app window and reviewed demo data.'
    },
    edit: {
      hyperframesRole: normalizeOptionalString(edit.hyperframesRole),
      heygenBeatIds: normalizeStringArray(edit.heygenBeatIds),
      directorTags: normalizeStringArray(edit.directorTags),
      preferredTransition: normalizeOptionalString(edit.preferredTransition) || 'light-sweep',
      handleSeconds: normalizePositiveNumber(edit.handleSeconds) || 1,
      heroWindow: normalizePlainObject(edit.heroWindow),
      reuseNotes: normalizeOptionalString(edit.reuseNotes)
    },
    source: normalizePlainObject(payload.source)
  };
}

function normalizeTaskDemoCaptureAttachment(taskIdValue, payload) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const captureId = normalizeOptionalString(payload.captureId);
  const asset = payload.asset && typeof payload.asset === 'object' ? payload.asset : {};
  if (!taskId || !captureId) throw new Error('Task demo capture attachment taskId and captureId are required.');
  if (!normalizeOptionalString(asset.id) || !normalizeOptionalString(asset.href) || !normalizeOptionalString(asset.sha256)) {
    throw new Error('Task demo capture asset id, href, and sha256 are required.');
  }
  if (!String(asset.mediaType || '').startsWith('video/')) throw new Error('Task demo capture asset must be video media.');
  return {
    ...payload,
    schemaVersion: normalizeOptionalString(payload.schemaVersion) || 'hapa.task-demo-capture-attachment.v1',
    taskId,
    captureId,
    lane: 'demo_video',
    asset: {
      ...asset,
      id: normalizeOptionalString(asset.id),
      href: normalizeOptionalString(asset.href),
      sha256: normalizeOptionalString(asset.sha256),
      provider: normalizeMemorialProvider(asset.provider, 'demo_video')
    },
    demo: normalizePlainObject(payload.demo)
  };
}

function normalizeTaskDemoCaptureDisposition(taskIdValue, payload) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const captureId = normalizeOptionalString(payload.captureId);
  const status = normalizeOptionalString(payload.status);
  const reason = normalizeOptionalString(payload.reason);
  if (!taskId || !captureId) throw new Error('Task demo capture disposition taskId and captureId are required.');
  if (!DEMO_CAPTURE_DISPOSITIONS.has(status)) {
    throw new Error(`Task demo capture disposition must be one of: ${Array.from(DEMO_CAPTURE_DISPOSITIONS).join(', ')}`);
  }
  if (!reason) throw new Error('Task demo capture disposition reason is required.');
  return {
    ...payload,
    schemaVersion: normalizeOptionalString(payload.schemaVersion) || 'hapa.task-demo-capture-disposition.v1',
    taskId,
    captureId,
    status,
    reason,
    retryable: status === 'failed' ? payload.retryable !== false : false,
    retryTaskId: normalizeOptionalString(payload.retryTaskId),
    evidence: normalizeMemorialEvidence(payload.evidence)
  };
}

function normalizeCompletionMemorialRequest(taskIdValue, payload) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const requestId = normalizeOptionalString(payload.requestId);
  const closeAttemptId = normalizeOptionalString(payload.closeAttemptId) || requestId;
  const completion = payload.completion && typeof payload.completion === 'object' ? payload.completion : {};
  const evidence = normalizeMemorialEvidence(completion.evidence);
  const attribution = payload.attribution && typeof payload.attribution === 'object' ? payload.attribution : {};
  const gptImageRequest = payload.gptImageRequest && typeof payload.gptImageRequest === 'object' ? payload.gptImageRequest : {};
  const krea2OpenQuest = payload.krea2OpenQuest && typeof payload.krea2OpenQuest === 'object' ? payload.krea2OpenQuest : {};
  const gptPrompt = normalizeOptionalString(gptImageRequest.prompt);
  const kreaPrompt = normalizeOptionalString(krea2OpenQuest.prompt);
  const questId = normalizeOptionalString(krea2OpenQuest.questId);

  if (!taskId) throw new Error('Completion memorial taskId is required.');
  if (!requestId) throw new Error('Completion memorial requestId is required.');
  if (!normalizeOptionalString(completion.summary)) throw new Error('Completion memorial summary is required.');
  if (!evidence.length) throw new Error('Completion memorial implementation evidence is required.');
  if (!normalizeOptionalString(attribution.closer?.id || attribution.closer?.label)) throw new Error('Completion memorial closer attribution is required.');
  if (!normalizeOptionalString(attribution.harness?.name)) throw new Error('Completion memorial harness attribution is required.');
  if (!normalizeOptionalString(attribution.model?.displayLabel || attribution.model?.observedId || attribution.model?.requestedLabel)) {
    throw new Error('Completion memorial model attribution is required.');
  }
  if (!gptPrompt) throw new Error('Completion memorial GPT Image prompt is required.');
  if (!questId || !kreaPrompt) throw new Error('Completion memorial Krea 2 questId and prompt are required.');

  return {
    ...payload,
    taskId,
    requestId,
    closeAttemptId,
    schemaVersion: normalizeOptionalString(payload.schemaVersion) || 'hapa.task-completion-memorial-request.v1',
    completion: {
      summary: normalizeOptionalString(completion.summary),
      evidence
    },
    attribution: normalizeMemorialAttribution(attribution),
    visualBrief: normalizeMemorialVisualBrief(payload.visualBrief),
    gptImageRequest: {
      provider: normalizeOptionalString(gptImageRequest.provider) || 'OpenAI',
      product: normalizeOptionalString(gptImageRequest.product) || 'GPT Image',
      surface: normalizeOptionalString(gptImageRequest.surface) || 'Codex built-in image generation',
      model: normalizeOptionalString(gptImageRequest.model),
      modelDisclosure: normalizeOptionalString(gptImageRequest.modelDisclosure) || (gptImageRequest.model ? 'observed' : 'not_exposed'),
      settings: normalizePlainObject(gptImageRequest.settings),
      prompt: gptPrompt,
      promptSha256: sha256Text(gptPrompt),
      status: 'requested'
    },
    krea2OpenQuest: {
      questId,
      status: 'open',
      provider: normalizeOptionalString(krea2OpenQuest.provider) || 'Local Krea 2 on Mac Studio',
      prompt: kreaPrompt,
      promptSha256: sha256Text(kreaPrompt),
      requiredEvidence: normalizeStringArray(krea2OpenQuest.requiredEvidence),
      creditPolicy: {
        unit: normalizeOptionalString(krea2OpenQuest.creditPolicy?.unit) || 'HAPA_BUILD_WEEK_CONTRIBUTION_POINT',
        nonMonetary: krea2OpenQuest.creditPolicy?.nonMonetary !== false,
        awardCondition: normalizeOptionalString(krea2OpenQuest.creditPolicy?.awardCondition)
          || 'Verified local asset attached and human accepted for this task memorial.'
      }
    }
  };
}

function normalizeCompletionMemorialOutcome(taskIdValue, payload, lane) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const requestId = normalizeOptionalString(payload.requestId);
  const questId = normalizeOptionalString(payload.questId);
  const asset = payload.asset && typeof payload.asset === 'object' ? payload.asset : {};
  if (!taskId || !requestId) throw new Error('Completion memorial outcome taskId and requestId are required.');
  if (lane === 'krea2_local' && !questId) throw new Error('Completion memorial Krea 2 outcome questId is required.');
  if (!normalizeOptionalString(asset.id) || !normalizeOptionalString(asset.href) || !normalizeOptionalString(asset.sha256)) {
    throw new Error('Completion memorial asset id, href, and sha256 are required.');
  }
  return {
    ...payload,
    taskId,
    requestId,
    questId: questId || null,
    lane,
    asset: {
      ...asset,
      id: normalizeOptionalString(asset.id),
      href: normalizeOptionalString(asset.href),
      sha256: normalizeOptionalString(asset.sha256),
      provider: normalizeMemorialProvider(asset.provider, lane)
    }
  };
}

function normalizeCompletionMemorialFailure(taskIdValue, payload) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const requestId = normalizeOptionalString(payload.requestId);
  const failure = payload.failure && typeof payload.failure === 'object' ? payload.failure : {};
  const message = normalizeOptionalString(failure.message || payload.message);
  if (!taskId || !requestId || !message) throw new Error('Completion memorial failure taskId, requestId, and message are required.');
  return {
    ...payload,
    taskId,
    requestId,
    failure: {
      code: normalizeOptionalString(failure.code) || 'gpt_image_request_failed',
      message,
      attemptedAt: normalizeOptionalString(failure.attemptedAt) || new Date().toISOString(),
      retryable: failure.retryable !== false,
      provider: normalizeMemorialProvider(failure.provider, 'gpt_image')
    }
  };
}

function normalizeCompletionMemorialCredit(taskIdValue, payload, actor) {
  const taskId = normalizeOptionalString(taskIdValue || payload.taskId);
  const requestId = normalizeOptionalString(payload.requestId);
  const questId = normalizeOptionalString(payload.questId);
  const award = payload.award && typeof payload.award === 'object' ? payload.award : {};
  const approval = payload.approval && typeof payload.approval === 'object' ? payload.approval : {};
  const amount = Number(award.amount);
  if (!taskId || !requestId || !questId) throw new Error('Guild credit taskId, requestId, and questId are required.');
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Guild credit amount must be positive.');
  if (award.nonMonetary !== true) throw new Error('Guild credit must be explicitly non-monetary.');
  if (!normalizeOptionalString(approval.approvedBy) || !normalizeOptionalString(approval.evidenceHref)) {
    throw new Error('Guild credit requires human approvedBy and evidenceHref.');
  }
  return {
    ...payload,
    taskId,
    requestId,
    questId,
    award: {
      amount,
      unit: normalizeOptionalString(award.unit) || 'HAPA_BUILD_WEEK_CONTRIBUTION_POINT',
      nonMonetary: true,
      recipient: normalizeOptionalString(award.recipient) || actor,
      reason: normalizeOptionalString(award.reason) || 'Verified local Krea 2 task-memorial fulfillment.'
    },
    approval: {
      approvedBy: normalizeOptionalString(approval.approvedBy),
      evidenceHref: normalizeOptionalString(approval.evidenceHref),
      approvedAt: normalizeOptionalString(approval.approvedAt) || new Date().toISOString()
    }
  };
}

function normalizeMemorialEvidence(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === 'string') return { label: item, href: null, sha256: null };
    return {
      label: normalizeOptionalString(item?.label || item?.href || item?.sha256),
      href: normalizeOptionalString(item?.href),
      sha256: normalizeOptionalString(item?.sha256)
    };
  }).filter((item) => item.label);
}

function normalizeMemorialAttribution(value) {
  return {
    closer: normalizePlainObject(value.closer),
    harness: normalizePlainObject(value.harness),
    model: {
      ...normalizePlainObject(value.model),
      disclosure: normalizeOptionalString(value.model?.disclosure) || 'Record observed identifiers only; otherwise label requested or sprint-declared values.'
    },
    buildWeek: normalizePlainObject(value.buildWeek),
    imageTool: normalizePlainObject(value.imageTool),
    displayCredits: normalizeStringArray(value.displayCredits)
  };
}

function normalizeMemorialVisualBrief(value) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    artDirectionId: normalizeOptionalString(input.artDirectionId) || 'hapa-build-week-memorial-v1',
    taskSignature: normalizeOptionalString(input.taskSignature),
    scene: normalizeOptionalString(input.scene),
    subject: normalizeOptionalString(input.subject),
    action: normalizeOptionalString(input.action),
    palette: normalizeStringArray(input.palette),
    motifs: normalizeStringArray(input.motifs),
    constraints: normalizeStringArray(input.constraints),
    uiChromeRule: normalizeOptionalString(input.uiChromeRule)
      || 'Render provider/model/Build Week credits as deterministic app chrome; do not rely on generated typography.'
  };
}

function normalizePlainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
}

function normalizeMemorialProvider(value, lane) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    organization: normalizeOptionalString(input.organization) || (lane === 'gpt_image' ? 'OpenAI' : 'Local operator'),
    product: normalizeOptionalString(input.product) || (lane === 'gpt_image' ? 'GPT Image' : lane === 'demo_video' ? 'Product Demo Capture' : 'Krea 2'),
    surface: normalizeOptionalString(input.surface) || (lane === 'gpt_image' ? 'Codex built-in image generation' : lane === 'demo_video' ? 'Window-scoped Electron/FFmpeg capture' : 'Mac Studio local generation'),
    model: normalizeOptionalString(input.model),
    modelDisclosure: normalizeOptionalString(input.modelDisclosure) || (input.model ? 'observed' : 'not_exposed'),
    settings: normalizePlainObject(input.settings),
    requestId: normalizeOptionalString(input.requestId)
  };
}

function sha256Text(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function safePathSegment(value) {
  const normalized = String(value || '').trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!normalized || normalized === '.' || normalized === '..') throw new Error('Invalid memorial asset path segment.');
  return normalized.slice(0, 128);
}

function mediaTypeForExtension(extension) {
  return {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.m4v': 'video/x-m4v'
  }[extension] || 'application/octet-stream';
}

function normalizePositiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function normalizePositiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function normalizeArtifactLinks(links) {
  if (!Array.isArray(links)) return [];
  return links
    .map((link) => ({
      label: String(link?.label || link?.href || '').trim(),
      href: String(link?.href || '').trim()
    }))
    .filter((link) => link.href);
}

function mergeArtifactLinks(existing, incoming) {
  const byHref = new Map();
  for (const link of [...normalizeArtifactLinks(existing), ...normalizeArtifactLinks(incoming)]) {
    byHref.set(link.href, link);
  }
  return Array.from(byHref.values());
}

function summarizeRoadmapGroups(tasks, field) {
  const groups = new Map();
  for (const task of tasks) {
    const id = task[field] || 'Unassigned';
    if (!groups.has(id)) {
      groups.set(id, {
        id,
        total: 0,
        done: 0,
        ready: 0,
        inProgress: 0,
        review: 0,
        blocked: 0,
        estimatedPoints: 0,
        donePoints: 0,
        progress: 0
      });
    }
    const group = groups.get(id);
    group.total += 1;
    if (task.column === 'done') group.done += 1;
    if (task.column === 'ready') group.ready += 1;
    if (task.column === 'in_progress' || task.column === 'in-progress') group.inProgress += 1;
    if (task.column === 'review') group.review += 1;
    if (task.column === 'blocked') group.blocked += 1;
    if (task.estimate !== null) group.estimatedPoints += estimateWeight(task.estimate);
    if (task.column === 'done' && task.estimate !== null) group.donePoints += estimateWeight(task.estimate);
  }

  for (const group of groups.values()) {
    group.progress = group.total ? Math.round((group.done / group.total) * 100) : 0;
  }

  return Array.from(groups.values()).sort((a, b) => {
    if (a.id === 'Unassigned') return 1;
    if (b.id === 'Unassigned') return -1;
    return a.id.localeCompare(b.id, undefined, { numeric: true });
  });
}

function taskRoadmapSummary(task) {
  return {
    id: task.id,
    title: task.title,
    column: task.column,
    owner: task.owner,
    priority: task.priority,
    milestone: task.milestone,
    epic: task.epic,
    estimate: task.estimate
  };
}

function isLovableGate(task) {
  const tags = new Set((task.tags || []).map((tag) => String(tag).toLowerCase()));
  const title = String(task.title || '').toLowerCase();
  const milestone = String(task.milestone || '').toLowerCase();
  return tags.has('lovable-gate')
    || (tags.has('lovable') && (tags.has('gate') || tags.has('playtest') || tags.has('release')))
    || (title.includes('lovable') && (title.includes('gate') || title.includes('beta')))
    || milestone.includes('lovable');
}

function roadmapStatusRank(column) {
  return ['in_progress', 'in-progress', 'ready', 'review', 'blocked', 'backlog', 'done'].indexOf(column);
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function normalizeStringArray(value) {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : [];
  return Array.from(new Set(values.map((item) => String(item).trim()).filter(Boolean)));
}

function normalizeEstimate(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const normalized = String(value).trim();
  return normalized || null;
}

function normalizeTaskColumn(value, fallback) {
  const normalized = String(value || '').trim().toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
  const aliases = { complete: 'done', completed: 'done', active: 'in_progress', started: 'in_progress' };
  const candidate = aliases[normalized] || normalized;
  return ['backlog', 'ready', 'in_progress', 'blocked', 'review', 'done'].includes(candidate) ? candidate : fallback;
}

function isHistoricalBackfill(task) {
  return Boolean(task?.historical?.backfill) || (task?.tags || []).includes('historical-backfill');
}

function estimateWeight(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  const size = String(value || '').trim().toUpperCase();
  const sizeWeights = {
    XS: 0.5,
    S: 1,
    M: 2,
    L: 3,
    XL: 5,
    XXL: 8
  };
  if (sizeWeights[size]) return sizeWeights[size];
  const numeric = Number.parseFloat(String(value || ''));
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
}

function normalizeReadinessWaiver(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const reason = normalizeOptionalString(value.reason);
  const approvedBy = normalizeOptionalString(value.approvedBy || value.actor);
  if (!reason || !approvedBy) return null;
  return {
    reason,
    approvedBy,
    evidenceHref: normalizeOptionalString(value.evidenceHref)
  };
}

function slugify(value) {
  const base = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72);
  return base || `review-follow-up-${Date.now().toString(36)}`;
}
