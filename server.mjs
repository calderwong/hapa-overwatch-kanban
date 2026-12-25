import http from 'node:http';
import { startRepositorySync, repositorySyncStatus, controlRepositorySync } from './src/repository-sync.mjs';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { avatarBoards, syncAvatarRoster, prepareCard, recordCard } from './src/avatar-boards.mjs';
import {
  appendReviewDecision,
  appendEvent,
  DEFAULT_PROJECT_ID,
  getProjectState,
  importTaskMemorialAsset,
  listProjects,
  projectDataDir,
  readEvents,
  smoke
} from './src/overwatch-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CONTROL_PLANE_PATH = path.join(PROJECT_ROOT, 'hapa-fleet-compiler', 'phase5_live_telemetry_control_plane_alpha.json');
const AGENT_CREW_OPS_PATH = path.join(PROJECT_ROOT, 'hapa-fleet-compiler', 'phase5_agent_crew_ops_console_alpha.json');
const PORT = Number(process.env.PORT || 5181);
const HOST = process.env.HOST || '127.0.0.1';

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v'
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `${HOST}:${PORT}`}`);
    const avatarRoute = url.pathname === '/v1/projects' || url.pathname.startsWith('/v1/avatar-boards') || url.pathname.startsWith('/v1/projects/');
    if (avatarRoute) {
      const allowedHost = [`127.0.0.1:${PORT}`, `localhost:${PORT}`].includes(req.headers.host);
      const localPeer = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      if (!allowedHost || !localPeer || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)) return sendJson(res, { ok: false, error: 'loopback_same_origin_required' }, 403);
      if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) return sendJson(res, { ok: false, error: 'JSON required' }, 415);
    }
    if (req.method === 'GET' && url.pathname === '/v1/avatar-boards') return sendJson(res, { ok: true, projects: await avatarBoards() });
    if (req.method === 'POST' && url.pathname === '/v1/avatar-boards/sync') {
      const body = await readJsonBody(req);
      return sendJson(res, { ok: true, result: await syncAvatarRoster({ apply: body.apply === true }) });
    }
    const cardAction = url.pathname.match(/^\/v1\/projects\/(avatar-[^/]+)\/tasks\/([^/]+)\/card\/(prepare|record)$/);
    if (cardAction && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.actor?.trim()) return sendJson(res, { ok: false, error: 'actor required' }, 400);
      const result = cardAction[3] === 'prepare' ? await prepareCard(cardAction[1], cardAction[2], body.actor)
        : await recordCard(cardAction[1], cardAction[2], body);
      return sendJson(res, { ok: true, result });
    }
    const cardAsset = url.pathname.match(/^\/v1\/projects\/(avatar-[a-zA-Z0-9_-]+)\/avatar-card-assets\/([a-f0-9]{64}\.(png|jpg|webp))$/);
    if (cardAsset && req.method === 'GET') {
      const bytes = await fs.readFile(path.join(projectDataDir(cardAsset[1]), 'media', 'cards', cardAsset[2]));
      res.writeHead(200, { 'Content-Type': contentTypes[`.${cardAsset[3]}`], 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
      return res.end(bytes);
    }
    if (req.method === 'GET' && url.pathname === '/docs/avatar-boards') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await fs.readFile(path.join(__dirname, 'docs', 'AVATAR_BOARDS.md')));
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, {
        ok: true,
        service: 'hapa-overwatch-kanban',
        project_id: DEFAULT_PROJECT_ID,
        stage: 'prototype',
        ts: new Date().toISOString()
      });
    }

    if (req.method === 'GET' && url.pathname === '/capabilities') {
      return sendJson(res, {
        ok: true,
        capabilities: [
          'per-avatar-boards-v1',
          'evidence-bound-completion-card-packets-v1',
          'append-only-events',
          'kanban-projection',
          'project-communications',
          'protocol-telemetry',
          'human-review-gate',
          'roadmap-metadata',
          'dependency-graph-diagnostics',
          'milestone-order-diagnostics',
          'ready-dependency-gate',
          'build-week-completion-memorial-gate',
          'gpt-image-task-memorial-projection',
          'krea2-open-quest-projection',
          'guild-credit-receipt-projection',
          'progressive-product-demo-capture-gate',
          'window-scoped-demo-video-card-projection',
          'hyperframes-edit-handle-projection',
          'milestone-epic-lovable-gate-dashboard',
          'cli-api-ui-parity-scaffold'
        ],
        event_types: [
          'avatar_card_requested',
          'avatar_card_recorded',
          'task_created',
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
        ],
        auth: 'loopback prototype; bind to 127.0.0.1 by default'
      });
    }

    if (req.method === 'GET' && url.pathname === '/v1/projects') {
      return sendJson(res, { ok: true, projects: await listProjects() });
    }

    const stateMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/state$/);
    if (req.method === 'GET' && stateMatch) {
      const state = await getProjectState(stateMatch[1]);
      if(state.workflow) state.repositorySync = await repositorySyncStatus(stateMatch[1]).catch(()=>({configured:true,status:'configuration-error'}));
      return sendJson(res, { ok: true, state });
    }

    const controlPlaneMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/control-plane$/);
    if (req.method === 'GET' && controlPlaneMatch) {
      if (controlPlaneMatch[1].startsWith('avatar-')) return sendJson(res, { ok: false, error: 'fleet_telemetry_not_applicable_to_avatar_board' }, 404);
      try {
        const controlPlane = JSON.parse(await fs.readFile(CONTROL_PLANE_PATH, 'utf8'));
        return sendJson(res, {
          ok: true,
          project_id: controlPlaneMatch[1],
          source: CONTROL_PLANE_PATH,
          controlPlane
        });
      } catch (error) {
        return sendJson(res, {
          ok: false,
          project_id: controlPlaneMatch[1],
          source: CONTROL_PLANE_PATH,
          error: `control_plane_unavailable: ${error.message}`
        }, 404);
      }
    }

    const agentCrewOpsMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/agent-crew-ops$/);
    if (req.method === 'GET' && agentCrewOpsMatch) {
      if (agentCrewOpsMatch[1].startsWith('avatar-')) return sendJson(res, { ok: false, error: 'fleet_telemetry_not_applicable_to_avatar_board' }, 404);
      try {
        const agentCrewOps = JSON.parse(await fs.readFile(AGENT_CREW_OPS_PATH, 'utf8'));
        return sendJson(res, {
          ok: true,
          project_id: agentCrewOpsMatch[1],
          source: AGENT_CREW_OPS_PATH,
          agentCrewOps
        });
      } catch (error) {
        return sendJson(res, {
          ok: false,
          project_id: agentCrewOpsMatch[1],
          source: AGENT_CREW_OPS_PATH,
          error: `agent_crew_ops_unavailable: ${error.message}`
        }, 404);
      }
    }

    const repoSyncMatch = url.pathname.match(/^\/v1\/projects\/([a-zA-Z0-9_-]+)\/repository-sync$/);
    if (repoSyncMatch) {
      const authority=`127.0.0.1:${PORT}`;
      if(req.headers.host!==authority || !['127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return sendJson(res,{ok:false,error:'loopback_required'},403);
      if(req.method==='GET')return sendJson(res,{ok:true,result:await repositorySyncStatus(repoSyncMatch[1])});
      if(req.method==='POST') {
        if(req.headers.origin!==`http://${authority}` || req.headers['sec-fetch-site']!=='same-origin' || req.headers['x-hapa-intent']!=='repository-sync-control')return sendJson(res,{ok:false,error:'same_origin_intent_required'},403);
        const body=await readJsonBody(req);
        return sendJson(res,{ok:true,result:await controlRepositorySync(repoSyncMatch[1],body.action)});
      }
    }

    const eventsMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/events$/);
    if (eventsMatch && req.method === 'GET') {
      return sendJson(res, { ok: true, events: await readEvents(eventsMatch[1]) });
    }

    if (eventsMatch && req.method === 'POST') {
      const body = await readJsonBody(req);
      const event = await appendEvent(eventsMatch[1], body);
      return sendJson(res, { ok: true, event }, 201);
    }

    const memorialAssetImportMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/memorial-assets$/);
    if (memorialAssetImportMatch && req.method === 'POST') {
      const body = await readJsonBody(req);
      const event = await importTaskMemorialAsset(memorialAssetImportMatch[1], body);
      return sendJson(res, { ok: true, event }, 201);
    }

    const memorialAssetMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/memorial-assets\/([^/]+)\/([^/]+)$/);
    if (memorialAssetMatch && req.method === 'GET') {
      return serveMemorialAsset(memorialAssetMatch[1], memorialAssetMatch[2], memorialAssetMatch[3], req, res);
    }

    const reviewDecisionMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/review-decisions$/);
    if (reviewDecisionMatch && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await appendReviewDecision(reviewDecisionMatch[1], body);
      return sendJson(res, { ok: true, result }, 201);
    }

    const smokeMatch = url.pathname.match(/^\/v1\/projects\/([^/]+)\/smoke$/);
    if (smokeMatch && req.method === 'GET') {
      return sendJson(res, await smoke(smokeMatch[1]));
    }

    if (req.method === 'GET') {
      return serveStatic(url.pathname, res);
    }

    sendJson(res, { ok: false, error: 'not_found' }, 404);
  } catch (error) {
    const gateError = String(error.message || '').startsWith('workflow_gate:')
      || String(error.message || '').startsWith('ready_dependency_gate:')
      || String(error.message || '').startsWith('completion_memorial_gate:');
    const status = gateError ? 409 : 500;
    sendJson(res, { ok: false, error: error.message }, status);
  }
});

const stopRepositorySync = startRepositorySync();
process.once('SIGTERM', () => {stopRepositorySync();server.close();process.exitCode=0;});
server.listen(PORT, HOST, () => {
  console.log(`Hapa Overwatch Kanban listening at http://${HOST}:${PORT}`);
});

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) throw new Error('JSON body exceeds 1MiB');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function serveStatic(requestPath, res) {
  const safePath = requestPath === '/' ? '/index.html' : requestPath;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    return sendJson(res, { ok: false, error: 'invalid_path' }, 400);
  }

  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error('not a file');
    const ext = path.extname(filePath);
    res.writeHead(200, {
      'Content-Type': contentTypes[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(await fs.readFile(filePath));
  } catch {
    sendJson(res, { ok: false, error: 'not_found' }, 404);
  }
}

async function serveMemorialAsset(projectId, taskId, filename, req, res) {
  const safeProjectId = safeSegment(projectId);
  const safeTaskId = safeSegment(taskId);
  const safeFilename = safeSegment(filename);
  const mediaRoot = path.resolve(projectDataDir(safeProjectId), 'media', 'task-memorials');
  const filePath = path.resolve(mediaRoot, safeTaskId, safeFilename);
  if (!filePath.startsWith(`${mediaRoot}${path.sep}`)) {
    return sendJson(res, { ok: false, error: 'invalid_memorial_asset_path' }, 400);
  }
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error('not a file');
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': contentTypes[ext] || 'application/octet-stream',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    };
    const range = String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/);
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        return res.end();
      }
      res.writeHead(206, {
        ...headers,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`
      });
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size });
    createReadStream(filePath).pipe(res);
  } catch {
    sendJson(res, { ok: false, error: 'memorial_asset_not_found' }, 404);
  }
}

function safeSegment(value) {
  const decoded = decodeURIComponent(String(value || ''));
  if (!/^[a-zA-Z0-9._-]+$/.test(decoded) || decoded === '.' || decoded === '..') {
    throw new Error('invalid_memorial_asset_path');
  }
  return decoded;
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(data, null, 2));
}
