# Hapa repository board state and development strategies

Protocol: `hapa.repository-board-policy/v1` · adopted requirement, 2026-12-02.
Owner: Hapa Overwatch Kanban. Source: Calder's direct request to preserve Kanban,
communicate alternative linear development orders, and attach attributable board
state to node/app Git repositories with ongoing GitHub visibility.
Stage: prototype implementation; Harness pilot. Publication is not fleet adoption.

Local follow-up: [reviewed development history preview](REPOSITORY_HISTORY_PREVIEW.md)
adds an opt-in, synthetic-qualified preparation path. It is not enabled in existing
bindings and makes no live owner-access or fleet-enforcement claim.

## Repository attachment policy

Every Hapa app/node repository must carry `.hapa/board.json` with a stable node
and project ID, canonical coordination owner, repository identity, portable
projection schema, readable repository-board URL, update mode and privacy scope.
README and AGENTS link it. In a monorepo, keep one binding per app root, with the
repository-relative app path. Moving a checkout does not change project identity.
A localhost link alone does not provide repository readers with board access.

The owning event log remains canonical task truth. Source commits own code truth;
GitHub contains a versioned, read-only board projection. Do not create a second
editable task owner or silently import GitHub edits. Preserve stable task IDs,
tracks, prerequisite reasons, evidence requirements, decisions, intention, next
action, source event IDs, actors, timestamps and source digest. Include all tasks,
including blocked, completed and currently unscheduled work. Mark omitted private
history/evidence explicitly. Do not equate card completion with release acceptance.

Access inherits the destination repository. Harness source is **public**.
Use, tests, owner bindings, memories, relationship evidence and runtime state
stay private. The original private-only publisher must hold on this audience
change. A successful local export is not permission to release it. Publishing to
another destination or changing visibility requires its own scoped authorization.
Only allowlisted task/strategy fields are exported. Private comments, raw events,
owner payloads, local evidence paths, memories, media, tokens and credentials do
not belong in the projection. Automated credential rejection is an additional
check, not a claim of exhaustive secret detection. Contributors must keep public
coordination fields suitable for the configured repository audience.

## Saved proposed orders

Kanban describes state. A strategy describes proposed order and rationale.
`strategy_saved` appends a revision with an ID, name, rationale and ordered steps;
`strategy_selected` records the preferred proposal. Both use exact prior event
IDs to reject stale edits; stable event IDs reconcile retries. A preference is
an attributed proposal, not human approval or task execution authority.

Each step references an existing task, names a phase, explains why it belongs
there and distinguishes `probe` from `delivery`. A task can appear once of each
kind, allowing early feasibility experiments without claiming final acceptance.
The UI warns when an incomplete prerequisite has not been delivered earlier in
the plan. Actual Done/verified/outcome/permission gates still govern task moves.
Track filters apply to Kanban; strategy views retain the full sequence and show
open tasks outside it so a filtered view cannot hide an ordering conflict.

UI: **Development order**, select/compare, clone, edit, ↑/↓, save, prefer.
API: the existing project event endpoint accepts the two strategy events;
project state includes `planning`. CLI: `bin/workflow.mjs inspect|append` uses
the same projection and writer validation. Limit: 20 strategies, 200 steps each,
64 KiB/event. Revisions remain in the append-only event log.

## GitHub publication contract

Harness uses the dedicated orphan `hapa-board` branch. Its root README renders
Kanban, strategy tables, acceptance and task provenance directly on GitHub.
`board.json` is the portable machine projection; `board.html` is an interactive
read-only viewer after downloading/opening locally. GitHub displays HTML source,
not an automatically hosted app. `main` contains the binding and documentation;
publication never stages or commits app-source changes.

The already managed Overwatch service observes enabled bindings every 15 seconds
(after the prior unit finishes). It freezes one source watermark, projects it,
checks the exact repository numeric identity and private visibility, creates a
Git tree/commit, updates the board ref **without force**, and reads the ref back.
Concurrent remote changes refuse; unfamiliar files/commits require reconciliation.
Updates arriving mid-publication belong to the next edition. GitHub viewers
refresh to see newer commits. This is near-live publication while the owner and
network are available, not a permanent cloud-hosted live socket or zero-lag SLA.

The board shows paused/pending/publishing/synced/retry-wait/held state, unpublished
changes, last confirmed time, source event and GitHub URL. A stale GitHub edition
still carries its source timestamp. No heartbeat commit pretends that unchanged
or offline data is newer. The existing browser refresh cadence is 60 seconds;
manual Refresh shows current publication state immediately.

Private enabled bindings live in `data/repository-sync/bindings.json`; receipts
live beside them and are not committed. Bindings are explicit per repository;
this policy does not enable all fleet boards. Repository access is verified on
every publication. The service uses the operator's existing `gh` authentication;
no token is copied into a browser, manifest, source file, log or receipt.

UI controls: Pause publication, Resume publication, and Retry when held.
CLI from this owner:

```sh
node bin/repository-board.mjs status hapa-app-hapa-harness
node bin/repository-board.mjs export hapa-app-hapa-harness
node bin/repository-board.mjs export hapa-app-hapa-harness /tmp/board-preview
node bin/repository-board.mjs sync hapa-app-hapa-harness
node bin/repository-board.mjs pause hapa-app-hapa-harness
node bin/repository-board.mjs resume hapa-app-hapa-harness
node bin/repository-board.mjs retry hapa-app-hapa-harness
```

Export without an output directory is a dry run. API status/control is at
`/v1/projects/<id>/repository-sync`. Browser control requires loopback peer,
exact Host/Origin, same-origin Fetch metadata and `X-Hapa-Intent`.
Do not wire arbitrary repository/configuration writes into the browser.

## Bounded operation, recovery and retention

One existing launchd owner (`ai.hapa.tech-inbox-overwatch`) supplies the timer;
no new daemon, Terminal, browser, worker pool or cron. Maximum four explicitly
bound projects, processed serially, one publish unit at a time. Cross-process
locks refuse concurrent CLI/service publication. Abandoned locks are visible
and require confirming the previous owner stopped before removing the exact
project lock; no lease stealing or blind repeated launches.

Spawn graph: owner Node → `/opt/homebrew/bin/gh api` only; depth 1, concurrency 1,
no shell, detached child, Node inheritance or recursive dispatch. Each child has
an explicit HOME/PATH/prompt-disabled environment, 12-second timeout, 2 MiB output
cap and SIGKILL cleanup. The command never launches a browser or prompts for
credentials. SIGTERM stops admission and kills owned transport children; normal
callbacks finish receipt/lock cleanup. Missing authentication holds publication.
A unit has at most eight sequential API calls (96-second transport ceiling plus
small local commit/cleanup overhead); ordinary latency must be measured, not
promised. No model, paid API, download or media pipeline is part of this work.

Persist an attempt and budget consumption **before** external effects. After an
ambiguous acknowledgment, compare the snapshot digest and exact Git blob hashes
with the existing remote commit before updating the ref again. An interrupted
attempt cannot erase its consumed retries. Retry after 60 seconds, then 5 minutes;
a third failure holds until explicit retry after correction. Pause persists across
restart. A retry does not reset daily or lifetime publication budgets.

The existing private log is limited to 16 MiB per export without a raw-log copy.
One complete snapshot may total **4 MiB (4,194,304 UTF-8 bytes)** across README,
JSON and HTML. Oversize snapshots fail intact before delivery. There are no
local retained per-attempt snapshots. Private control/receipt
JSON at most 16 KiB each with one temporary replacement; four projects have a
conservative 320 KiB control/receipt peak. Serial processing bounds active export
and transport buffers; a 64 MiB working-memory allowance covers parsed source,
projections and the 2 MiB transport cap for this small pilot. No new DB/WAL/media.
Temporary explicit review exports belong in byte-bounded scratch, not a mirror.

At most 200 attempts/day and 1,000 lifetime attempts per binding; hold at the
limit, never silently raise it or rewrite Git history. The previous worst-case
250 MiB lifetime payload per binding stays bounded separately from Git metadata.
Before transport, charge the exact aggregate size to the durable receipt.
Charge legacy attempts at their original maximum of 256 KiB each when byte
accounting is absent. Unknown delivery outcomes keep their reservations.
Failed tree/commit creation also consumes an attempt.
Budget adjustments and history cleanup need a reviewed owner decision. This is
coordination portability, not a complete backup of private event evidence.

Recovery order: stop/pause, inspect exact owner and receipt, preserve last remote
edition and source log, reconcile any ambiguous commit by digest, recover only
an abandoned owned lock, then explicitly retry the same source. A different
strategy or later event never overrides a privacy/identity failure. Future
repository adopters must review audience, fields, limits and existing grants;
copying the manifest alone does not activate a publisher.

## Acceptance and adoption

Verify UI save/reorder/compare, CLI/API parity, stale edits, dependency warnings,
source-safe export, exact private remote identity, actual GitHub readback, a later
real event reaching the remote, pause/resume, no duplicate commits after ambiguous
acknowledgments, bounded failures and process cleanup. Keep technical evidence
and human strategy acceptance separate. Update this owner's handoff and index
this protocol through Second Brain's scoped protocol catalog; no fleet refresh.
