# Work tracks and evidence-dependent planning

Prototype / December 2, 2026. Enabled on `hapa-app-hapa-harness` only.
Overwatch owns the append-only tasks; Quest Keeper remains the overview and links
to this same board. No parallel board, task executor or scheduler is introduced.

## Use the board

Open http://127.0.0.1:5181/?project=hapa-app-hapa-harness . Select one or more
colored tracks (matching **any** selection), optionally group into track rows,
hide Done or show dependencies-clear work. Focus is remembered per project and
the selected tracks are shareable in the URL. Multi-track cards are one task:
they appear in each selected group but unique totals count them once.

- Purple: Core & Identity — Harness capabilities and multiple models / one Avatar.
- Green: Games & Memory — authoritative game actions, learning and scoped recall.
- Amber: Duplex & Embodiment — concurrent audio/cognition and visible expression.
- Cyan: Telemetry & Tuning — human iteration with actual causal measurements.

Open a card to inspect acceptance, why each prerequisite blocks it, recorded
evidence and what it enables next. Edit tracks and dependencies in that view;
each save appends a new event. Stale editor writes are refused; refresh and
reconcile rather than overwriting newer work. “Add task” creates a normal backlog
card with chosen tracks and acceptance. A task's first track supplies its accent;
every membership remains visible as text, not color alone.

## Dependency contract

Existing `dependsOn` IDs remain the graph. Optional `dependencyGates` refine each
edge: `{taskId, requires: "done" | "verified", reason, outcome?}`.
`verified` requires the predecessor to be Done **and** carry
`verification: {status: "passed", evidence: [reference], note: result}`.
References are attributed assertions, not automatic re-execution or proof that
the board verified their contents. The test/result note must name the tested
scope and limitations. A failed experiment may be a successfully completed
research task if its acceptance was to resolve feasibility; it is not a passed
product qualification. Preserve that distinction in evidence and dependent gates.

Decision cards have `{question, options, outcome}`. Completed prerequisites make
the decision **available**, never automatically selected. Completing it requires
an outcome plus recorded evidence. An edge can require a particular outcome:
the full spoken MVP requires “Live Haru grounding qualified”; selecting a
controlled-speech fallback does not clear that gate. Owner grants and human
verdicts must have actual evidence; labels cannot create them.

Unknown IDs, self/cyclic dependencies and malformed conditions are rejected before
append. Ready, In Progress and Done transitions check dependencies and explicit
external blockers through the common UI/API/CLI writer. Old readiness-waiver text
does not bypass this opt-in workflow. Reopened or invalidated prerequisites
recompute downstream availability. Historical columns stay intact and appear as
status/dependency conflicts; reconcile the affected scope before resuming.
Resolve an external hold with the existing `task_unblocked` owner operation and
an attributable resolution note, rather than simply dragging past it.

`nextAction` names the next concrete action, separate from acceptance and status.
Availability is not permission to execute, start a worker, spend, expand memory
access, publish or resume an old goal. This upgrade authorized planning and board
implementation only. All Living Avatar product cards remain unstarted.

## Agent / API / CLI

- `GET /v1/projects/<id>/state`: `workflow` track counts, available tasks, enabled
  decisions and conflicts; each task has `workflow.dependencies`, `blockedBy`,
  `unlocks`, `eligible` and `decisionReady`.
- `POST /v1/projects/<id>/events`: ordinary `task_created`, `task_updated`,
  `task_moved`, `task_unblocked` operations. Include a stable `id`, `actor`, and
  `payload.expectedEventId` from the task's latest history entry for safe edits.
  Workflow gate refusals return HTTP 409 and append nothing. No automatic retry
  of ambiguous mutations; reconcile the stable event ID first.
- `node bin/workflow.mjs inspect hapa-app-hapa-harness`
- `node bin/workflow.mjs append hapa-app-hapa-harness event.json`
- `node bin/upgrade-harness-workflow.mjs` previews the fixed migration;
  `--apply` appends it, with optional `--max-events=N` for bounded resumption.

Use the existing planning source [Living Avatar additions](workflows/harness-living-avatar-plan.json).
It maps the original 18 cards and adds 21 incremental product/decision cards plus
one board-upgrade card. Existing detailed progress remains in each card's history;
old broad qualification cards are not recreated as new accomplishments.
Source requirements remain `/Users/calderwong/Desktop/hapa-harness/HAPA_LIVING_AVATAR_MVP_DISCOVERY_v0.3.md`.

## Delivery and recovery boundary

One owner checkout: this repository. Shared grounding, Agent Start, Hapa Protocol
Standards and Loose Screws reviewed for this change. Preserve existing dirty
Aholo/Tech Inbox edits and all private runtime histories. This feature is opt-in;
other boards retain their existing UI and gate behavior.

Migration workload: 18 metadata updates, 22 creates, one intent event; source log
188,541 bytes at preflight. Forecast under a few seconds locally (not a model
workload); each append is one locked/fsynced unit. Budget <=1 MiB new metadata,
<=2 MiB disposable fixture/recovery controls; no media/model copies, DB/WAL,
network publication or inference. A single before-config and original log prefix
digest plus original card statuses live in private `data/<project>/workflow-upgrade-v1/`.
The entire historical prefix remains in the canonical log. Resume skips stable
event IDs; no intentional replay of accepted units. Config promotion is atomic.
Rollback uses compensating metadata events and the saved config; never truncate
the event log. Git preserves source recovery, including a separate saved copy of
pre-existing uncommitted core/UI edits while this change is prepared.

Process boundary: migration and domain tests have no child launch paths. Node's
test runner is bounded with `--test-concurrency=1`; no watchers or inference.
The existing launchd owner `ai.hapa.tech-inbox-overwatch` runs one Node server on
5181, KeepAlive enabled with 15s throttle, no GUI launcher or child fan-out in the
server path. One controlled reload of that same owner installs the changed gate;
no second server or repeated restart loop. Harness/model services are untouched.

Verification includes dependency/evidence/outcome/stale-edit tests, preserved
legacy core tests, two bounded migration resumptions and an idempotent final
readback, plus actual rendered board focus/group/detail inspection. Reuse those
results unless a related change invalidates them; do not turn board upkeep into
a repeated qualification cycle.
