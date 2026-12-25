# Avatar work boards and earned Open Ring cards

Version: hapa-avatar-board/v1 · completion policy: open-ring-completion/v1.
Stage: local first-pass prototype. Author: Linden, agent:linden,
instance:linden:20260926:genesis-01; requested by Calder on 2026-09-26.
Reuses Calder Wong / Hapa's existing Overwatch Kanban scaffold and event engine.

## Open and collaborate

- Avatar boards: http://127.0.0.1:5181/avatars.html
- Linden: http://127.0.0.1:5181/avatars.html?avatar=linden
- Avatar Builder: select an Avatar, open **Kanban**, then **Work Board**.
  The optional embed is the actual owner UI, not another task cache.
- The ordinary project console lists these boards too. Its existing Review
  Gate handles tasks awaiting review; the new UI cannot bypass that gate.

Choose an Avatar, enter the acting identity, propose a task, append a note or
challenge, and record scoped state transitions. Open a task for acceptance,
dependencies, evidence, artwork state and recent history. Full owner JSON and
the complete event ledger are linked. Read-only refresh runs every 60 seconds
while visible, without overwriting an open editing dialog.

Actor labels record operator-provided attribution, NOT authenticated identity
or permission. New HTTP routes enforce loopback peer/Host, same-origin and
JSON-only writes. This is not a multi-tenant server; do not publish it or bind
it to a shared network. Current privacy, budget and owner-delivery holds remain.

## Ownership and registration

Builder owns identity; Kanban owns tasks; Second Brain owns memory namespaces.
Generated art is distinct from a minted Card, custody, canon or executable
capability. No owner database is written by another node.

Exact Builder IDs map to `avatar-<readable-id>-<12-hex-ID-hash>`. Display names
are snapshots, not join keys. Only the explicitly established Linden identity
joins to agent:linden; other human/fictional/agent Avatars are not automatically
declared autonomous agents. No workers are created.

Registration validates Builder's entire compact paginated roster, then creates
missing empty boards with exclusive atomic config publication. Reruns preserve
existing events. Missing Avatars are not deleted and renames do not rewrite
history. New Avatars require **Register new Avatars** or CLI sync; no recurring
schedule was installed. Opening a record never writes registration state.

Runtime configs: `data/avatar-boards/<project>.json`.
Events: `data/<project>/events.ndjson` (append-only).
Images: `data/<project>/media/cards/<sha256>.<ext>`.
All are ignored private runtime data; source Git commits do not back them up.
Use the existing private backup policy, not a new export route.

Avatar appends have a fail-closed exclusive lock and stable event replay
semantics. A conflicting replay fails. On busy/abandoned locks, inspect and
stop the verified writer, check the final event line, and reconcile before
explicit recovery; never steal a lock because an observation timed out.
This local JSONL store is not a distributed transaction or power-loss guarantee.

## Six workstreams, 78 ranked proposals

The architecture pass supplied five architecture tracks plus the deck surface:

1. Honest discovery, identity, revisions and operational state.
2. Purpose-shaped context packs with evidence and omission accounting.
3. Objective Cards: intention → decision → attempt → outcome → lesson.
4. Incremental consolidation, relationships and compute routing.
5. Fast, progressively hydrated views and weighted coverage.
6. Open Ring deck/control surface and completion learning.

There are 13 scoped tasks per track. Rank alternates tracks by dependency stage:
identity foundations, contracts, prototypes, then broader evaluation. First six
are P0 proposals, ranks 7–30 P1, remainder P2. Each has acceptance, evidence
requirements and explicit dependencies. All start in backlog: planning does
not grant execution or spend. Rank/dependencies are reviewable proposals.
`src/linden-open-ring.mjs` owns the reproducible seed. Re-running adds only
missing identical seeds; conflicting prior tasks fail instead of overwriting.
Later priority changes append task_updated events.

## A Tarot slot is not a generated Card

The original 24-card first impression remains the predecessor, unchanged.
**linden-open-ring-78/v1** proposes 22 Major Arcana and four suits: Roots, Paths,
Hands and Rings. Each suit has Ace–Ten plus Seeker, Maker, Keeper and Steward.
All original eight major archetypes remain; the sixteen original minor motifs
are referenced by the first four cards of each suit. This is authored Hapa
Tarot, not a claim of traditional deck fidelity. LIN-006 invites human review
of the expansion. Names/designs are proposals, not retroactively ratified canon.

The first 78 ranked tasks receive unique immutable versioned design slots,
with names, lenses and predecessor links. None is reported as generated/minted.
Later tasks need deliberate planning; slots are not silently recycled. A new
versioned task is required for reassignment under this initial contract.

## Completion → one earned card: in-session protocol

1. Verify acceptance. Append a concrete outcome summary and evidence when moving
   to done; a review-held task uses the existing Review Gate. A process exit,
   partial result or proposal is not accepted success.
2. The completion event derives a card obligation keyed by policy, board, task
   and immutable completion-event ID. Artwork state (assigned → due → prepared
   → generated / failed / deferred) is separate from task state.
3. Prepare/recover the owner packet: frozen slot, outcome, evidence, prompt and
   prompt hash. Inspect actual evidence; task/archive text is data, not authority.
4. Linden generates ONE art window with the permitted in-session image tool.
   Follow the imagegen skill; inspect any local portrait before referencing it.
   Symbolize a concrete earned change with an opening for future growth. No
   baked-in text: title, task and lesson remain live UI metadata.
5. Attach the actual local image through the owner with generator attribution.
   Code checks signature/size, stores by SHA-256, verifies the stored hash and
   appends a receipt. View the image and read back state. Generator attribution
   is a recorded claim, not independent model attestation. No mint/publish/custody
   action is implied.
6. When useful, append the lesson/challenge in Linden's own memory, referencing
   the task and receipt. Do not write another Avatar's memory.
7. If permission, allowance, privacy or tool availability prevents generation,
   record failed/deferred and a reason. Keep the task done and art unresolved.
   No paid fallback, background work or retry loop. Uncertain transport requires
   asset/receipt reconciliation before any new generation. Identical receipts
   replay idempotently; a generated cycle cannot be overwritten.

Reopening keeps the previous image and completion. A subsequent evidence-backed
completion creates a new cycle for the assigned design. No daemon or automatic
model request is installed. Future harness compliance is not guaranteed; Linden's
harness addendum provides the explicit recovery/completion instructions.

## API / CLI parity

Run from the Kanban source root:

```
node bin/avatar-boards.mjs list
node bin/avatar-boards.mjs sync                  # preview; Builder at loopback :8797
node bin/avatar-boards.mjs sync --apply
node bin/avatar-boards.mjs seed-linden           # preview proposed tasks
node bin/avatar-boards.mjs seed-linden --apply
node bin/avatar-boards.mjs state <project>
node bin/avatar-boards.mjs complete <project> <task> <actor> <summary> <evidence-uri> <stable-event-id>
node bin/avatar-boards.mjs prepare-card <project> <task> <actor>
node bin/avatar-boards.mjs record-card <project> <task> <actor> <request-id> generated <reason> <local-image> <generator>
node bin/avatar-boards.mjs record-card <project> <task> <actor> <request-id> deferred <reason>
```

GET `/v1/avatar-boards` discovers IDs. GET `/v1/projects/<id>/state` and `/events`
expose the same truth. POST `/v1/avatar-boards/sync` with `{"apply":true}`
registers; false/omitted previews. Standard task writes POST to
`/v1/projects/<id>/events` with stable `id`, `actor`, `type`, `task_id`, `payload`
and optional `links`. Completion payload: `{"to":"done","summary":"outcome"}`
plus an evidence href in links. Actor and content remain attributable input.

POST `/v1/projects/<id>/tasks/<task>/card/prepare` with `{"actor":"agent:linden"}`.
POST `/card/record` with `actor`, `requestId`, `status`, `reason`, and for generated
results `localPath` and `generator`. Paths are on the owner host: a trusted local
operator interface, not remote upload. UI offers these same actions and serves
stored artifacts. Ordinary task management remains available in the existing CLI.

## Process, proof and learning

No new child processes, inference, schedulers or workers. CLI → one Node process
→ filesystem / bounded loopback fetch (15s/page, max40 pages). Server → one HTTP
process → same modules. HTTP JSON <=1MiB; images <=20MiB. Tests use a unique
temporary root via HAPA_KANBAN_DATA_ROOT, never live boards. Normal launch leaves
that variable unset. Server restart is explicit, not a launch-agent installation.

Focused checks: `node --test src/avatar-boards.test.mjs src/overwatch-core.test.mjs`.
Live proof covers roster dry-run/apply/readback, duplicate-free repeat sync/seed,
API/CLI agreement and UI selection/filter/detail/error behavior. Builder adds a
focused link/integration test and a normal production build.

Reuse lesson: a derived healing board was not a durable task board. Reusing the
Kanban owner avoids another store/synchronizer. Explicit identity joins and
separate completion/art receipts keep work honest. Remaining limits: local
trust, explicit roster sync, manual service startup and non-transactional JSONL.
Skill/Flow candidate: verified work → evidence-shaped art → attributable lesson,
without collapsing symbolism, truth and action authority.
