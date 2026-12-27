# Hapa Overwatch Kanban

<!-- HAPA_ECOSYSTEM_CONTEXT_START -->
## Hapa ecosystem context

Unless this repository explicitly declares a narrower, evidence-backed maturity for a particular capability, treat its Hapa-facing work as **First Pass / Prototype Stage**. Interfaces and workflows may change. There is no general promise of stability, compatibility, uptime, production support, or fitness for a particular use. A label such as **Core** describes current ecosystem importance, not production readiness; a declared release, verified state, MVP, scaffold, or archive status applies only to the named surface and supporting evidence.

Use Hapa as an artist kit. Apps and nodes are work surfaces or specialized paints; Cards and Decks are reusable swatches, recipes, constraints, and remembered techniques; agents are paintbrushes that apply and combine them; Hapa protocols keep the canvas attributable, bounded, and reversible. Start from the closest existing app, Card, agent pattern, or protocol as a **jump-off point**, adapt that pre-existing wisdom to the new problem, verify the result, and preserve source ownership, custody, licenses, attribution, and lineage.

Calder welcomes **for-profit and nonprofit teams and organizations** to suggest a clearly attributed ecosystem presence, service integration, public-interest pilot, connector, Card/Deck, agent route, or future decentralized-commerce experiment. This is an open invitation to explore, not a promise of partnership, acceptance, compatibility, decentralization, funding, commerce capability, or commercial outcome. Canonical guidance: `$HAPA_FRONT_DOOR_ROOT/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md` ([public copy](https://github.com/calderwong/hapa/blob/main/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md)).
<!-- HAPA_ECOSYSTEM_CONTEXT_END -->

Append-only coordination tracker for Hapa project work.

This app is a reusable scaffold for:

- Kanban work tracking.
- Blue/Red/Green/Overwatch agent coordination.
- Project-scoped communication.
- Protocol telemetry.
- UI/API/CLI parity checks.
- Project-gated visual completion memorials with GPT Image receipts, paired local Krea 2 Open Quests, and non-monetary Guild contribution receipts.
- Project-gated, emotionally directed product demo clips that attach to completed tasks and retain deterministic HyperFrames/HeyGen edit handles.

The board is not the source of truth. The event log is.

## Hapa Ecosystem Context
## Repository boards and development order

<p>
  <img src="docs/assets/hapa-ecosystem-context/overview.jpg" alt="Hapa ecosystem context visual showing modular nodes, human and AI-agent interfaces, Hapa Cards, avatar-agents, Second Brain, and wiki enrichment loop" width="100%">
</p>
Switch between Kanban and **Development order**, save/clone/reorder strategies
and compare proposals. [Repository board policy](docs/REPOSITORY_BOARDS.md)
attaches board identity, portable state and provenance to app/node Git repositories.
The Harness [GitHub board](https://github.com/calderwong/hapa-harness/tree/hapa-board)
is a historical edition. Harness source is public, while use and testing remain
private. The private-only publisher holds on this visibility change. Local
exports allow 4 MiB across Markdown, JSON and HTML combined.

Hapa is built as a constellation of modular nodes. Each node owns a focused capability, but participates in a shared protocol for provenance, handoff, cards, memory, and operations.
## Harness work tracks and dependencies

Every node is designed for both human operators and AI agents. The target contract is three surfaces: a UI for direct human review/control, an API for node-to-node and agent calls, and a CLI for scripted runs, audits, and handoffs. Individual repos may be at different maturity levels, but the public contract is that humans and agents can inspect, operate, and verify the node.
[Open the Harness board](http://127.0.0.1:5181/?project=hapa-app-hapa-harness)
to focus or group Core & Identity, Games & Memory, Duplex & Embodiment, and
Telemetry & Tuning. Tasks may belong to several tracks. Prerequisite reasons,
verified-evidence gates and explicit decision outcomes determine availability.
See [Work tracks](docs/WORK_TRACKS.md) for UI/API/CLI use and recovery.

Hapa nodes power AI agents and avatar-agents that build new nodes and enhance existing ones. As work moves through the ecosystem, it is mined for utility, wisdom, and repeatable logic, then distilled into Hapa Cards: portable packets of skills, context, memories, and operational patterns.
## Avatar work boards

Humans and AIs use Hapa Cards to discuss, ideate, prototype, and deploy increasingly complex workflows through a playable, card-collecting mechanic. Collaboration history, skills, work artifacts, and canonical decisions are stored in [hapa-second-brain](https://github.com/calderwong/hapa-second-brain), enriched into [Hapa Worldbuilding Wiki](https://github.com/calderwong/hapa-worldbuilding-wiki) entries, and converted back into cards. Avatar-agents can also be combined or specialized into purpose-built identities with their own storage, lore, canon, card decks, skills, and protocols.
[Open per-Avatar boards](http://127.0.0.1:5181/avatars.html) or
[Linden's 78-task roadmap](http://127.0.0.1:5181/avatars.html?avatar=linden).
The Avatar Builder Kanban view links each exact Avatar ID to this owner.
[Avatar board / completion-card protocol](docs/AVATAR_BOARDS.md) documents
registration, human/agent collaboration, CLI/API and the evidence-backed
task-to-Tarot workflow. `node bin/avatar-boards.mjs help` is the agent entry.
Runtime instances live under ignored `data/avatar-boards/`; no new memory
owner, worker, paid generation path or schedule is created.

## Hapa App Build Rule

Every Hapa app build should get an Overwatch Kanban project before implementation work spreads across agents. The project must include:

- `config/projects/<project-id>.json` with actors, columns, source-truth hierarchy, and safe-action policy.
- `seed/<project-id>.events.ndjson` with the initial backlog, protocol note, and checkpoint.
- Agent writeback instructions in the owning app's `AGENTS.md`.

Agents should append progress, blockers, handoffs, verification notes, and review evidence to the project event log. The UI/API/CLI board is a projection of those events.

## Prerequisites and local setup

Use Node.js 18 or newer, matching [package.json](package.json). The board
engine uses Node built-ins and declares no package dependencies; no install or
build is required for the existing source CLI/server. From this checkout:

```sh
node bin/overwatch-kanban.mjs help
```

Before starting `npm start`, verify that this is the intended owner checkout and
that port 5181 is not already serving it elsewhere. Do not start another board
service just to inspect documentation. Project config and seed events are
source; live `data/<project-id>/events.ndjson` is private append-only state.
Reads/smoke can initialize a missing project log from its seed, so use a temporary
seed-only fixture when validating a historical source copy. Do not present a
fresh seed as the current canonical board or overwrite an existing event log.

This remains a prototype/scaffold coordination engine. Setup and fixture smoke
do not authorize messages, task movements, review decisions, asset generation
or another owner's implementation work. Preserve project-specific gates and
distinguish event replay, current live state and human acceptance.

## Run

```bash
npm start
```

Default URL:

```text
http://127.0.0.1:5181
```

## CLI

```bash
npm run smoke
npm run cli -- state
npm run cli -- telemetry
npm run cli -- message Overwatch "Integration note"
npm run cli -- move blue-fleet-manifest in_progress Blue
npm run cli -- memorial-request <task_id> Codex <packet.json> hapa-app-tarot-stargate-reference
npm run cli -- demo-plan <task_id> Codex <plan.json> hapa-app-tarot-stargate-reference
npm run cli -- demo-attach <task_id> Codex <capture_id> <clip.mp4> hapa-app-tarot-stargate-reference <metadata.json>
```

## API

- `GET /health`
- `GET /capabilities`
- `GET /v1/projects`
- `GET /v1/projects/hapa-black-horizon-mvp/state`
- `GET /v1/projects/qwen-creative-writer-agent/state`
- `GET /v1/projects/hapa-black-horizon-mvp/events`
- `POST /v1/projects/hapa-black-horizon-mvp/events`
- `POST /v1/projects/<project-id>/memorial-assets`
- `GET /v1/projects/<project-id>/memorial-assets/<task-id>/<filename>`
- `GET /v1/projects/hapa-black-horizon-mvp/smoke`

## Record Rule

Every board change, communication, block, checkpoint, and telemetry observation is appended as an event in:

```text
data/hapa-black-horizon-mvp/events.ndjson
```

The Kanban board, project log, and telemetry panels are projections from that event log.

## Reuse For Another Project

1. Add `config/projects/<project-id>.json`.
2. Add `seed/<project-id>.events.ndjson`.
3. Start the server.
4. Open `http://127.0.0.1:5181/?project=<project-id>` or call `/v1/projects/<project-id>/state`.
5. Register the project in the owning app's `AGENTS.md` and node manifest.

The event model is intentionally small so other Hapa nodes can write to it from a CLI, API, or future agent harness.

Build Week visual closures are opt-in per project. See [Build Week Task Completion Memorial Protocol](docs/BUILD_WEEK_COMPLETION_MEMORIAL_PROTOCOL.md). When enabled, agent-owned tasks cannot enter Done until implementation evidence, a stored GPT Image request/outcome, and a paired Krea 2 Open Quest are present. Generated images remain local runtime data outside Git.

The same project can require a capture plan and product-demo disposition before Done. See [Build Week Progressive Product Demo Capture Protocol](docs/BUILD_WEEK_PROGRESSIVE_DEMO_CAPTURE_PROTOCOL.md). Demo clips remain runtime media outside Git and preserve their task/build/event truth plus HyperFrames/HeyGen edit metadata.

## Related Hapa nodes

- [Hapa Quest Keeper](https://github.com/calderwong/hapa-quest-keeper) — Consolidated board overview that audits and enriches per-app Kanban projects.
- [Overwatch](https://github.com/calderwong/overwatch) — Operations spine that gives the board engine its broader inventory/protocol context.
- [Hapa Space](https://github.com/calderwong/hapa-space) — Black Horizon consumer of board tasks, evidence, review gates, and telemetry.
- [Hapa Telemetry Node](https://github.com/calderwong/hapa-telemetry-node) — Discovery and status companion for board-covered services.
- [Hapa](https://github.com/calderwong/hapa) — Front-door documentation for the board standard and ecosystem role.

<!-- HAPA_NODE_ATLAS_DEMO:START -->
## See It In Action
## Exact proposal application

<a href="https://calderwong.github.io/hapa-node-atlas/">
  <img src="https://calderwong.github.io/hapa-node-atlas/assets/atalas-hero-loop-poster.jpg" alt="Hapa Node Atlas live demo" width="360">
</a>
[Guarded proposals](docs/GUARDED_PROPOSALS.md) add a bounded owner CLI and one
atomic `task_proposal_applied` event. Upgraded native append paths share a writer
lock; exact board hash and before values are checked under it. Readback and stable
event commitments reconcile lost responses. Existing readiness/completion gates
remain; private event histories and unrelated operator files are unchanged.

[Open the Hapa Node Atlas demo](https://calderwong.github.io/hapa-node-atlas/)
<!-- HAPA_NODE_ATLAS_DEMO:END -->

## Interface checks

[Compare the documented interfaces](docs/FEATURE_PARITY.md) and see what each check can establish for this source edition.

## License

[AGPL-3.0-or-later](LICENSE) with [additional terms](LICENSE-ADDITIONS.md): free to use, change and sell. Whoever passes on a changed version, or lets others use one over a network, gives them its source, and the line “Built on Hapa Overwatch Kanban, from Hapa” stays. Who made it, what is in it from others and what is not given: [NOTICE.md](NOTICE.md). Why this license: [Licenses and credit](https://github.com/calderwong/hapa/blob/main/docs/LICENSING.md).
