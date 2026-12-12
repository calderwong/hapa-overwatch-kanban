# Hapa Overwatch Kanban

Append-only coordination tracker for Hapa project work.

This app is a reusable scaffold for:

- Kanban work tracking.
- Blue/Red/Green/Overwatch agent coordination.
- Project-scoped communication.
- Protocol telemetry.
- UI/API/CLI parity checks.

The board is not the source of truth. The event log is.

## Hapa Ecosystem Context

<p>
  <img src="docs/assets/hapa-ecosystem-context/overview.jpg" alt="Hapa ecosystem context visual showing modular nodes, human and AI-agent interfaces, Hapa Cards, avatar-agents, Second Brain, and wiki enrichment loop" width="100%">
</p>

Hapa is built as a constellation of modular nodes. Each node owns a focused capability, but participates in a shared protocol for provenance, handoff, cards, memory, and operations.

Every node is designed for both human operators and AI agents. The target contract is three surfaces: a UI for direct human review/control, an API for node-to-node and agent calls, and a CLI for scripted runs, audits, and handoffs. Individual repos may be at different maturity levels, but the public contract is that humans and agents can inspect, operate, and verify the node.

Hapa nodes power AI agents and avatar-agents that build new nodes and enhance existing ones. As work moves through the ecosystem, it is mined for utility, wisdom, and repeatable logic, then distilled into Hapa Cards: portable packets of skills, context, memories, and operational patterns.

Humans and AIs use Hapa Cards to discuss, ideate, prototype, and deploy increasingly complex workflows through a playable, card-collecting mechanic. Collaboration history, skills, work artifacts, and canonical decisions are stored in [hapa-second-brain](https://github.com/calderwong/hapa-second-brain), enriched into [Hapa Worldbuilding Wiki](https://github.com/calderwong/hapa-worldbuilding-wiki) entries, and converted back into cards. Avatar-agents can also be combined or specialized into purpose-built identities with their own storage, lore, canon, card decks, skills, and protocols.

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
```

## API

- `GET /health`
- `GET /capabilities`
- `GET /v1/projects`
- `GET /v1/projects/hapa-black-horizon-mvp/state`
- `GET /v1/projects/qwen-creative-writer-agent/state`
- `GET /v1/projects/hapa-black-horizon-mvp/events`
- `POST /v1/projects/hapa-black-horizon-mvp/events`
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

## Related Hapa nodes

- [Hapa Quest Keeper](https://github.com/calderwong/hapa-quest-keeper) — Consolidated board overview that audits and enriches per-app Kanban projects.
- [Overwatch](https://github.com/calderwong/overwatch) — Operations spine that gives the board engine its broader inventory/protocol context.
- [Hapa Space](https://github.com/calderwong/hapa-space) — Black Horizon consumer of board tasks, evidence, review gates, and telemetry.
- [Hapa Telemetry Node](https://github.com/calderwong/hapa-telemetry-node) — Discovery and status companion for board-covered services.
- [Hapa](https://github.com/calderwong/hapa) — Front-door documentation for the board standard and ecosystem role.

<!-- HAPA_NODE_ATLAS_DEMO:START -->
## See It In Action

<a href="https://calderwong.github.io/hapa-node-atlas/">
  <img src="https://calderwong.github.io/hapa-node-atlas/assets/atalas-hero-loop-poster.jpg" alt="Hapa Node Atlas live demo" width="360">
</a>

[Open the Hapa Node Atlas demo](https://calderwong.github.io/hapa-node-atlas/)
<!-- HAPA_NODE_ATLAS_DEMO:END -->

## Interface checks

[Compare the documented interfaces](docs/FEATURE_PARITY.md) and see what each check can establish for this source edition.
