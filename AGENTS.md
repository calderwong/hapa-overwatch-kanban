# AGENTS.md

<!-- HAPA_ECOSYSTEM_AGENT_CONTEXT_START -->
## Ecosystem stage and claim discipline

- Treat this repository's Hapa-facing work as **First Pass / Prototype Stage** unless the owning docs explicitly declare a narrower, evidence-backed maturity for the capability in scope. Never imply a general stability, compatibility, availability, support, or production-readiness guarantee.
- `Core` means important to current ecosystem operation, not production-ready. Preserve explicit local states such as released, verified, MVP, scaffold, deprecated, or archive/reference, and keep each claim bounded to its evidence.
- Use Hapa as an artist kit: apps/nodes are work surfaces or specialized paints, Cards/Decks are reusable swatches and recipes, agents are paintbrushes, and protocols keep the canvas attributable and reversible. Begin from the nearest existing app, Card, agent pattern, or protocol as a jump-off point; inspect it, adapt it, verify it, and write useful evidence back.
- Preserve origin ownership, custody, authority, privacy, licenses, upstream attribution, and lineage. Hapa presence or integration never transfers upstream ownership.
- The open invite to for-profit and nonprofit teams is exploratory. Do not imply partnership, endorsement, acceptance, compatibility, decentralization, funding, nonprofit status, commerce capability, or commercial terms without separate evidence and explicit human approval.
- Canonical guidance: `$HAPA_FRONT_DOOR_ROOT/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md` ([public copy](https://github.com/calderwong/hapa/blob/main/docs/ECOSYSTEM_STAGE_AND_PARTICIPATION.md)).
<!-- HAPA_ECOSYSTEM_AGENT_CONTEXT_END -->

## Repo Role

`hapa-overwatch-kanban` owns reusable append-only Kanban boards for Hapa projects. It is the per-project coordination/event-log layer used by Quest Keeper and individual Hapa app boards.

## Source Of Truth

- `config/projects/*.json` defines project metadata, actors, columns, source-truth hierarchy, and safe-action policy.
- `seed/*.events.ndjson` contains initial board events.
- `data/<project-id>/events.ndjson` is the append-only event log. Do not rewrite it.
- `src/overwatch-core.mjs`, `server.mjs`, and `bin/overwatch-kanban.mjs` define the projection/API/CLI behavior.
- `docs/OVERWATCH_KANBAN_PROTOCOL.md` and `docs/QA_CHECKLIST.md` document expected behavior.

## Safe Edit Boundaries

- Append events; do not hand-edit historical event lines except for explicit repair work authorized by the human.
- Keep event payloads free of raw secrets, bearer tokens, private keys, and unredacted credentials.
- Do not use board operations to mutate app source repos, generated assets, live databases, or vault contents.
- Preserve project IDs and event IDs once published; downstream dashboards and reports may link to them.

## Verification

```bash
npm run smoke
npm run cli -- projects
npm run cli -- smoke hapa-ecosystem-packaging-quest
```

For server checks:

```bash
npm start
curl -fsS http://127.0.0.1:5181/health
curl -fsS http://127.0.0.1:5181/v1/projects
```

## Related Hapa Nodes

- `hapa-local://desktop/hapa-quest-keeper` reads all project boards and summarizes ecosystem work state.
- `hapa-local://desktop/hapa` is the Hapa front door and node map.
- `hapa-local://desktop/.Overwatch` is the operations knowledgebase.
- `hapa-local://desktop/Hapa_Worldbuilding_Wiki` stores protocol and operations documentation.
- `$HAPA_DESKTOP_ROOT/hapa-quest-keeper` reads all project boards and summarizes ecosystem work state.
- `$HAPA_DESKTOP_ROOT/hapa` is the Hapa front door and node map.
- `$HAPA_DESKTOP_ROOT/.Overwatch` is the operations knowledgebase.
- `$HAPA_DESKTOP_ROOT/Hapa_Worldbuilding_Wiki` stores protocol and operations documentation.

## Code and documentation always sync — 2026-12-25
## New Application Build Gate

Push what you commit, at once. Code and documentation always sync to this repository's home on GitHub, public or private, and nobody asks Calder about it. Data that a running copy made follows `.hapa/sync.json`; without a rule it stays. Keys never go. Never force. The rule: [Code, documentation and data](https://github.com/calderwong/hapa/blob/main/docs/CODE_DOCS_AND_DATA.md).
Before a new application is treated as part of the Hapa fleet, give it a canonical source root, `hapa-node.json`, repository-specific `AGENTS.md`, an ignore boundary for secrets/runtime state, a bounded verification command, and a private source-control home.

## Completion Commit Protocol

After completing a coherent change, verify it, review the staged boundary, scan it for secrets, and commit it. Use a one-shot commit identity when an explicit repository identity is required; do not change global or local Git identity configuration.

<!-- HAPA_STATE_TRIANGLE_V1 -->
## Hapa State Triangle — sync pathways & fastest answers (2026-09-06)

Canonical spec: `$HAPA_DESKTOP_ROOT/.Overwatch/ecosystem/HAPA_STATE_TRIANGLE_PROTOCOL.md` (proposal; ratification gate = board card `amp-100` on `http://127.0.0.1:5181/?project=hapa-agent-mind-parity`).

Second Brain is the durable ledger and the universal entry point. Join key everywhere: `agent:<name>` (conviction|love|truth|codex|...). Board join key: `project_id`.

Fastest path to a state answer:

| Question | Surface | Command / URL |
|---|---|---|
| What's done / doing / could-do on any board? | Second Brain (board-state projection, amp-103) — until built: Overwatch Kanban API `GET http://127.0.0.1:5181/v1/projects/<id>/state` | `python3 second_brain.py board-state [--project X]` (planned) |
| What does agent X know (durable)? | Second Brain ledger | `hapa_avatar_memory_ledger` / `agent_context_items` via `search`/`context` |
| Deep detail of one memory? | SB T1 entry hooks → session file / board URL | hook target from the ledger entry |
| Avatar lore / Mind / visuals? | Avatar Builder | `cli/avatar-builder.mjs mind <id>`; `data/avatar-store.json` (Builder is sole writer) |
| Live task coordination? | Overwatch Kanban | `http://127.0.0.1:5181/?project=<id>`; CLI `bin/overwatch-kanban.mjs state <project>` |
| Ecosystem board coverage audit? | Quest Keeper | `:8768` / `cli audit` (historically reported down on September 6; not rechecked here; audits coverage, not state) |
| Which store is stale? | Second Brain | `python3 second_brain.py sync-status` (per-edge signatures planned, amp-105) |

Ownership & conflict rules: board event log wins task truth; `avatar-store.json` wins lore; SB ledger wins durability; Hermes `MEMORY.md` is a derived cache. No store writes another store's database directly — cross-store writes go through the owner's API/CLI. Builder→SB flows through the subscriber outbox (`data/subscribers/hapa-second-brain.ndjson`); SB→boards is read-only ingress links (`docs/KANBAN_UI_INGRESS.md`).

Local source review, 2026-10-22: the State Triangle block preserves a September6 proposal and planned commands, not ratification or current service availability. This Git custody review grants no worker, memory, project execution or external-owner permission. Resolve current owners and gates before acting.

## Repository board publication and strategies

Follow [the repository-board policy](docs/REPOSITORY_BOARDS.md). Saved strategy
order is separate from task status and execution grants. The explicitly enabled
Harness publisher is authorized to update only its private `hapa-board` projection
branch; this scoped integration does not mutate app-source working trees. Preserve
private histories and existing pauses. New repository bindings require their own
reviewed scope; policy adoption is not permission for a fleet publication.
