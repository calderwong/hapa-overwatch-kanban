import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertCompletionMemorialTransition,
  assertReadyTransition,
  deriveState,
  normalizeEvent
} from './overwatch-core.mjs';

const config = {
  id: 'roadmap-test',
  name: 'Roadmap Test',
  summary: 'Roadmap metadata fixture.',
  protocolVersion: 'test',
  columns: [
    { id: 'backlog', label: 'Backlog' },
    { id: 'ready', label: 'Ready' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'review', label: 'Review' },
    { id: 'blocked', label: 'Blocked' },
    { id: 'done', label: 'Done' }
  ],
  actors: [{ id: 'Blue', label: 'Blue', color: '#00f' }],
  protocol: { sourceTruthHierarchy: [], recordRule: 'Append only.' }
};

function event(sequence, type, taskId, payload = {}) {
  return {
    id: `evt-${sequence}`,
    project_id: config.id,
    ts: `2026-01-01T00:00:${String(sequence).padStart(2, '0')}.000Z`,
    actor: 'Blue',
    type,
    task_id: taskId,
    payload,
    links: [],
    sequence
  };
}

test('event protocol source remains a string when payload source is structured metadata', () => {
  const normalized = normalizeEvent(config.id, {
    actor: 'Blue',
    type: 'task_demo_capture_planned',
    task_id: 'capture-source',
    payload: {
      captureId: 'capture-source-1',
      eligibility: 'optional',
      intent: { viewerEmotion: 'Confidence.', proofMoment: 'A verified clip appears.' },
      edit: { hyperframesRole: 'proof' },
      source: { commit: 'abc123' }
    }
  });

  assert.equal(normalized.protocol.source, 'operator_entry');
  assert.deepEqual(normalized.payload.source, { commit: 'abc123' });
});

test('roadmap fields survive creation and task_updated events', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'foundation', {
      taskId: 'foundation',
      title: 'Foundation',
      column: 'done',
      milestone: 'M1',
      epic: 'Truth Spine',
      estimate: 2,
      evidenceRequirements: ['golden fixture']
    }),
    event(2, 'task_created', 'playable', {
      taskId: 'playable',
      title: 'Playable',
      column: 'backlog',
      dependsOn: ['foundation'],
      milestone: 'M2',
      epic: 'Rules Proof',
      estimate: 3,
      evidenceRequirements: ['replay']
    }),
    event(3, 'task_updated', 'playable', {
      milestone: 'M2 — Rules Proof',
      epic: 'Playable Slice',
      estimate: 5,
      dependsOn: ['foundation'],
      evidenceRequirements: ['replay', 'playtest notes']
    })
  ]);

  const task = state.tasks.find((candidate) => candidate.id === 'playable');
  assert.equal(task.milestone, 'M2 — Rules Proof');
  assert.equal(task.epic, 'Playable Slice');
  assert.equal(task.estimate, 5);
  assert.deepEqual(task.dependsOn, ['foundation']);
  assert.deepEqual(task.evidenceRequirements, ['replay', 'playtest notes']);
  assert.equal(task.readiness.eligible, true);
  assert.deepEqual(state.roadmap.criticalPath.map((candidate) => candidate.id), ['foundation', 'playable']);
});

test('status changes and historical estimates contribute to board totals', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'historical-build', {
      taskId: 'historical-build',
      title: 'Historical build',
      column: 'ready',
      estimate: 8,
      tags: ['historical-backfill'],
      historical: { backfill: true }
    }),
    event(2, 'task_status_changed', 'historical-build', { status: 'done' })
  ]);

  assert.equal(state.tasks[0].column, 'done');
  assert.equal(state.telemetry.totalEstimatePoints, 8);
  assert.equal(state.telemetry.doneEstimatePoints, 8);
  assert.equal(state.telemetry.historicalBackfillTasks, 1);
  assert.equal(state.telemetry.historicalBackfillPoints, 8);
});

test('dependency diagnostics expose unknown references, cycles, and invalid Ready cards', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'unknown-owner', {
      taskId: 'unknown-owner',
      title: 'Unknown owner',
      column: 'backlog',
      dependsOn: ['missing-task']
    }),
    event(2, 'task_created', 'cycle-a', {
      taskId: 'cycle-a',
      title: 'Cycle A',
      column: 'ready',
      dependsOn: ['cycle-b']
    }),
    event(3, 'task_created', 'cycle-b', {
      taskId: 'cycle-b',
      title: 'Cycle B',
      column: 'backlog',
      dependsOn: ['cycle-a']
    })
  ]);

  assert.deepEqual(state.roadmap.dependencyHealth.unknown, [
    { taskId: 'unknown-owner', dependencyId: 'missing-task' }
  ]);
  assert.equal(state.roadmap.dependencyHealth.cycles.length, 1);
  assert.deepEqual(state.roadmap.dependencyHealth.readyViolations.map((item) => item.taskId), ['cycle-a']);
  assert.equal(state.telemetry.roadmapOk, false);
});

test('dependency diagnostics reject later-milestone prerequisites', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'early', {
      taskId: 'early',
      title: 'Early milestone task',
      column: 'backlog',
      milestone: 'M2',
      dependsOn: ['late']
    }),
    event(2, 'task_created', 'late', {
      taskId: 'late',
      title: 'Later milestone dependency',
      column: 'backlog',
      milestone: 'M6'
    })
  ]);

  assert.deepEqual(state.roadmap.dependencyHealth.milestoneInversions, [{
    taskId: 'early',
    taskMilestone: 'M2',
    dependencyId: 'late',
    dependencyMilestone: 'M6'
  }]);
  assert.equal(state.telemetry.roadmapOk, false);
});

test('roadmap diagnostics expose prose-only prerequisites and unrooted gates', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'prose-only', {
      taskId: 'prose-only',
      title: 'Prose-only dependency',
      description: 'Depends on a real contract but forgot the graph edge.',
      column: 'backlog',
      milestone: 'M1'
    }),
    event(2, 'task_created', 'gate', {
      taskId: 'gate',
      title: 'Unrooted gate',
      column: 'backlog',
      milestone: 'M2',
      tags: ['milestone-gate']
    })
  ]);

  assert.deepEqual(state.roadmap.dependencyHealth.proseDependencyGaps, [{ taskId: 'prose-only' }]);
  assert.deepEqual(state.roadmap.dependencyHealth.unrootedGates, [{ taskId: 'gate', milestone: 'M2' }]);
  assert.equal(state.telemetry.roadmapOk, false);
});

test('task evidence links are projected from append-only event links', () => {
  const created = event(1, 'task_created', 'proof', {
    taskId: 'proof',
    title: 'Proof',
    column: 'review'
  });
  created.links = [{ label: 'Build report', href: '/tmp/build-report.md' }];
  const commented = event(2, 'task_comment', 'proof', { body: 'Profiler evidence.' });
  commented.links = [{ label: 'Profiler', href: '/tmp/profile.json' }];

  const state = deriveState(config, [created, commented]);
  assert.deepEqual(state.tasks[0].artifactLinks, [
    { label: 'Build report', href: '/tmp/build-report.md' },
    { label: 'Profiler', href: '/tmp/profile.json' }
  ]);
});

test('Ready gate requires completed dependencies or an explicit waiver', () => {
  const blockedState = deriveState(config, [
    event(1, 'task_created', 'foundation', {
      taskId: 'foundation',
      title: 'Foundation',
      column: 'backlog'
    }),
    event(2, 'task_created', 'playable', {
      taskId: 'playable',
      title: 'Playable',
      column: 'backlog',
      dependsOn: ['foundation']
    })
  ]);

  assert.throws(
    () => assertReadyTransition(blockedState, 'playable'),
    /foundation \(backlog\)/
  );
  assert.deepEqual(
    assertReadyTransition(blockedState, 'playable', {
      readinessWaiver: { reason: 'Parallel discovery spike', approvedBy: 'Human' }
    }),
    {
      ok: true,
      waived: true,
      waiver: {
        reason: 'Parallel discovery spike',
        approvedBy: 'Human',
        evidenceHref: null
      }
    }
  );

  const readyState = deriveState(config, [
    event(1, 'task_created', 'foundation', {
      taskId: 'foundation',
      title: 'Foundation',
      column: 'done'
    }),
    event(2, 'task_created', 'playable', {
      taskId: 'playable',
      title: 'Playable',
      column: 'backlog',
      dependsOn: ['foundation']
    })
  ]);
  assert.deepEqual(assertReadyTransition(readyState, 'playable'), {
    ok: true,
    waived: false,
    waiver: null
  });
});

test('prospective dependency cycles are rejected before a Ready transition', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'a', {
      taskId: 'a',
      title: 'A',
      column: 'done',
      dependsOn: ['b']
    }),
    event(2, 'task_created', 'b', {
      taskId: 'b',
      title: 'B',
      column: 'backlog'
    })
  ]);

  assert.throws(
    () => assertReadyTransition(state, 'b', { dependsOn: ['a'] }),
    /prospective cycle/
  );
});

test('Ready cycle checks stay bounded on a deeply reconvergent dependency graph', () => {
  const events = [
    event(1, 'task_created', 'root', {
      taskId: 'root',
      title: 'Root',
      column: 'done'
    })
  ];
  let sequence = 2;
  let prior = ['root'];
  for (let level = 1; level <= 60; level += 1) {
    const left = `left-${level}`;
    const right = `right-${level}`;
    for (const taskId of [left, right]) {
      events.push(event(sequence, 'task_created', taskId, {
        taskId,
        title: taskId,
        column: 'done',
        dependsOn: prior
      }));
      sequence += 1;
    }
    prior = [left, right];
  }
  events.push(event(sequence, 'task_created', 'candidate', {
    taskId: 'candidate',
    title: 'Candidate',
    column: 'backlog',
    dependsOn: [prior[0]]
  }));

  const state = deriveState(config, events);
  const started = performance.now();
  assert.deepEqual(assertReadyTransition(state, 'candidate'), {
    ok: true,
    waived: false,
    waiver: null
  });
  assert.ok(
    performance.now() - started < 250,
    'Ready cycle detection should be linear in the reachable graph'
  );
});

test('critical path weights standard shirt-size estimates', () => {
  const state = deriveState(config, [
    event(1, 'task_created', 'short-root', {
      taskId: 'short-root',
      title: 'Short root',
      column: 'done',
      estimate: 'S'
    }),
    event(2, 'task_created', 'short-leaf', {
      taskId: 'short-leaf',
      title: 'Short leaf',
      column: 'backlog',
      estimate: 'S',
      dependsOn: ['short-root']
    }),
    event(3, 'task_created', 'large-root', {
      taskId: 'large-root',
      title: 'Large root',
      column: 'done',
      estimate: 'XL'
    })
  ]);

  assert.deepEqual(
    state.roadmap.criticalPath.map((candidate) => candidate.id),
    ['large-root']
  );
});

test('Build Week completion memorial projects GPT Image, Krea quest, and non-monetary Guild credit', () => {
  const memorialConfig = {
    ...config,
    protocol: {
      ...config.protocol,
      completionMemorialPolicy: {
        enabled: true,
        displayCredits: ['OpenAI', 'Codex', 'Build Week', 'GPT-5.6', 'GPT Image'],
        exemptActors: ['Human'],
        grandfatheredTaskIds: []
      }
    }
  };
  const requestPayload = {
    taskId: 'memorial-task',
    requestId: 'req-001',
    closeAttemptId: 'close-001',
    completion: {
      summary: 'Implemented and verified the completion memorial projection.',
      evidence: [{ label: 'Tests', href: '/evidence/tests.json' }]
    },
    attribution: {
      closer: { id: 'Codex' },
      harness: { name: 'Codex Desktop' },
      model: { displayLabel: 'GPT-5.6', disclosure: 'sprint-declared; exact runtime identifier not exposed' },
      buildWeek: { event: 'OpenAI Build Week' },
      imageTool: { product: 'GPT Image' },
      displayCredits: ['OpenAI', 'Codex', 'Build Week', 'GPT-5.6', 'GPT Image']
    },
    visualBrief: { taskSignature: 'protocol-gate' },
    gptImageRequest: { prompt: 'A wordless neon task gate becoming a durable card.' },
    krea2OpenQuest: {
      questId: 'quest-001',
      prompt: 'A local cinematic task gate rendered as a Hapa Card.',
      creditPolicy: { nonMonetary: true }
    }
  };
  const normalizedRequest = normalizeEvent(memorialConfig.id, {
    type: 'task_completion_memorial_requested',
    actor: 'Codex',
    task_id: 'memorial-task',
    payload: requestPayload
  });
  assert.equal(normalizedRequest.payload.gptImageRequest.promptSha256.length, 64);
  assert.equal(normalizedRequest.payload.krea2OpenQuest.promptSha256.length, 64);

  const created = event(1, 'task_created', 'memorial-task', {
    taskId: 'memorial-task',
    title: 'Memorial task',
    column: 'in_progress'
  });
  const request = { ...normalizedRequest, id: 'evt-2', sequence: 2, ts: '2026-01-01T00:00:02.000Z' };
  const requestedState = deriveState(memorialConfig, [created, request]);
  assert.throws(
    () => assertCompletionMemorialTransition(requestedState, 'memorial-task', { actor: 'Codex' }),
    /GPT Image attachment or honest failure receipt/
  );
  assert.equal(requestedState.tasks[0].completionMemorial.krea2Quest.status, 'open');

  const gptAttached = event(3, 'task_completion_memorial_attached', 'memorial-task', {
    taskId: 'memorial-task',
    requestId: 'req-001',
    lane: 'gpt_image',
    asset: {
      id: 'gpt-asset',
      href: '/v1/projects/roadmap-test/memorial-assets/memorial-task/gpt.png',
      sha256: 'a'.repeat(64),
      provider: { organization: 'OpenAI', product: 'GPT Image', modelDisclosure: 'not_exposed' }
    }
  });
  const kreaAttached = event(4, 'task_completion_memorial_krea_fulfilled', 'memorial-task', {
    taskId: 'memorial-task',
    requestId: 'req-001',
    questId: 'quest-001',
    lane: 'krea2_local',
    asset: {
      id: 'krea-asset',
      href: '/v1/projects/roadmap-test/memorial-assets/memorial-task/krea.png',
      sha256: 'b'.repeat(64),
      provider: { product: 'Krea 2', model: 'local-checkpoint' }
    }
  });
  const credit = event(5, 'task_completion_memorial_credit_awarded', 'memorial-task', {
    taskId: 'memorial-task',
    requestId: 'req-001',
    questId: 'quest-001',
    award: { amount: 1, unit: 'HAPA_BUILD_WEEK_CONTRIBUTION_POINT', nonMonetary: true },
    approval: { approvedBy: 'Calder', evidenceHref: '/evidence/human-acceptance.json' }
  });
  const completeState = deriveState(memorialConfig, [created, request, gptAttached, kreaAttached, credit]);
  assert.deepEqual(
    assertCompletionMemorialTransition(completeState, 'memorial-task', { actor: 'Codex' }),
    { ok: true, required: true, reason: 'memorial_complete' }
  );
  assert.equal(completeState.tasks[0].completionMemorial.gptImage.status, 'attached');
  assert.equal(completeState.tasks[0].completionMemorial.krea2Quest.status, 'fulfilled');
  assert.equal(completeState.tasks[0].completionMemorial.guildCredits.length, 1);
  assert.equal(completeState.telemetry.completionMemorials.doneGateViolations, 0);
});

test('Build Week completion gate accepts an honest GPT Image failure receipt but keeps the Krea quest open', () => {
  const memorialConfig = {
    ...config,
    protocol: {
      ...config.protocol,
      completionMemorialPolicy: { enabled: true, exemptActors: ['Human'] }
    }
  };
  const created = event(1, 'task_created', 'failed-image-task', {
    taskId: 'failed-image-task',
    title: 'Failed image task',
    column: 'in_progress'
  });
  const request = normalizeEvent(memorialConfig.id, {
    id: 'evt-2',
    type: 'task_completion_memorial_requested',
    actor: 'Codex',
    task_id: 'failed-image-task',
    payload: {
      taskId: 'failed-image-task',
      requestId: 'req-fail',
      completion: { summary: 'Verified work.', evidence: ['test receipt'] },
      attribution: {
        closer: { id: 'Codex' },
        harness: { name: 'Codex Desktop' },
        model: { requestedLabel: 'GPT-5.6' }
      },
      gptImageRequest: { prompt: 'Wordless task memorial.' },
      krea2OpenQuest: { questId: 'quest-fail', prompt: 'Local fallback task memorial.' }
    }
  });
  request.sequence = 2;
  const failed = normalizeEvent(memorialConfig.id, {
    id: 'evt-3',
    type: 'task_completion_memorial_failed',
    actor: 'Codex',
    task_id: 'failed-image-task',
    payload: {
      taskId: 'failed-image-task',
      requestId: 'req-fail',
      failure: { message: 'Provider unavailable.', retryable: true }
    }
  });
  failed.sequence = 3;
  const state = deriveState(memorialConfig, [created, request, failed]);
  assert.equal(state.tasks[0].completionMemorial.gptImage.status, 'failed');
  assert.equal(state.tasks[0].completionMemorial.krea2Quest.status, 'open');
  assert.doesNotThrow(() => assertCompletionMemorialTransition(state, 'failed-image-task', { actor: 'Codex' }));
});

test('Build Week completion gate requires an emotional demo plan and a clip for visual tasks', () => {
  const memorialConfig = {
    ...config,
    protocol: {
      ...config.protocol,
      completionMemorialPolicy: {
        enabled: true,
        exemptActors: ['Human'],
        requireDemoCapturePlan: true,
        requireDemoCaptureDisposition: true,
        demoCaptureRequiredTaskIds: ['visual-task'],
        allowHonestDemoCaptureFailure: true
      }
    }
  };
  const created = event(1, 'task_created', 'visual-task', {
    taskId: 'visual-task',
    title: 'Visual task',
    column: 'in_progress'
  });
  const request = normalizeEvent(memorialConfig.id, {
    id: 'evt-2',
    type: 'task_completion_memorial_requested',
    actor: 'Codex',
    task_id: 'visual-task',
    payload: {
      taskId: 'visual-task',
      requestId: 'req-demo',
      completion: { summary: 'Verified visual work.', evidence: ['test receipt'] },
      attribution: {
        closer: { id: 'Codex' },
        harness: { name: 'Codex Desktop' },
        model: { requestedLabel: 'GPT-5.6' }
      },
      gptImageRequest: { prompt: 'Wordless visual task memorial.' },
      krea2OpenQuest: { questId: 'quest-demo', prompt: 'Local visual task memorial.' }
    }
  });
  request.sequence = 2;
  const gptAttached = event(3, 'task_completion_memorial_attached', 'visual-task', {
    taskId: 'visual-task',
    requestId: 'req-demo',
    lane: 'gpt_image',
    asset: {
      id: 'gpt-demo',
      href: '/v1/projects/roadmap-test/memorial-assets/visual-task/gpt.png',
      sha256: 'c'.repeat(64),
      provider: { product: 'GPT Image' }
    }
  });
  const withoutPlan = deriveState(memorialConfig, [created, request, gptAttached]);
  assert.throws(
    () => assertCompletionMemorialTransition(withoutPlan, 'visual-task', { actor: 'Codex' }),
    /emotional demo capture plan/
  );

  const plan = normalizeEvent(memorialConfig.id, {
    id: 'evt-4',
    type: 'task_demo_capture_planned',
    actor: 'Codex',
    task_id: 'visual-task',
    payload: {
      taskId: 'visual-task',
      captureId: 'capture-001',
      eligibility: 'required',
      intent: {
        viewerEmotion: 'delight at seeing the feature become real',
        proofMoment: 'the new 3D card responds to a verified event'
      },
      capture: { surface: 'window-scoped-app-capture', targetDurationSeconds: 12 },
      edit: { hyperframesRole: 'progression-proof', heygenBeatIds: ['2:08-2:18'] }
    }
  });
  plan.sequence = 4;
  const notApplicable = normalizeEvent(memorialConfig.id, {
    id: 'evt-5',
    type: 'task_demo_capture_disposition',
    actor: 'Codex',
    task_id: 'visual-task',
    payload: {
      taskId: 'visual-task',
      captureId: 'capture-001',
      status: 'not_applicable',
      reason: 'Invalid for a required visual task.'
    }
  });
  notApplicable.sequence = 5;
  const invalidDispositionState = deriveState(memorialConfig, [created, request, gptAttached, plan, notApplicable]);
  assert.throws(
    () => assertCompletionMemorialTransition(invalidDispositionState, 'visual-task', { actor: 'Codex' }),
    /required product demo clip/
  );

  const clip = normalizeEvent(memorialConfig.id, {
    id: 'evt-6',
    type: 'task_demo_capture_attached',
    actor: 'Codex',
    task_id: 'visual-task',
    payload: {
      taskId: 'visual-task',
      captureId: 'capture-001',
      lane: 'demo_video',
      asset: {
        id: 'demo-clip',
        href: '/v1/projects/roadmap-test/memorial-assets/visual-task/demo.mp4',
        sha256: 'd'.repeat(64),
        mediaType: 'video/mp4',
        durationSeconds: 12,
        provider: { product: 'Product Demo Capture' }
      },
      demo: { sourceCommit: 'abc123', eventRange: [10, 14] }
    }
  });
  clip.sequence = 6;
  const completeState = deriveState(memorialConfig, [created, request, gptAttached, plan, clip]);
  assert.doesNotThrow(() => assertCompletionMemorialTransition(completeState, 'visual-task', { actor: 'Codex' }));
  assert.equal(completeState.tasks[0].completionMemorial.demoCapture.status, 'captured');
  assert.equal(completeState.tasks[0].completionMemorial.demoCapture.clips.length, 1);
  assert.equal(completeState.telemetry.completionMemorials.demoCaptureClips, 1);
});
