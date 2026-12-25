# Build Week Task Completion Memorial Protocol

Status: prototype, project-gated

Date: 2026-07-18

## Purpose

For the `hapa-app-tarot-stargate-reference` sprint, a Codex/agent task should leave a visual, replayable memory of what was built. The memorial is an evidence layer attached to the task, not a substitute for implementation proof and not permission to rewrite the task history.

The Build Week board enables this protocol through `protocol.completionMemorialPolicy`. Other boards retain their existing behavior unless they explicitly opt in.

## Done Gate

A non-exempt task may enter `done` only after the event stream contains:

1. `task_completion_memorial_requested` with a completion summary, implementation evidence, closer/harness/model/Build Week attribution, one canonical visual brief, a GPT Image request, and a paired Krea 2 Open Quest.
2. Either `task_completion_memorial_attached` with a hash-bound GPT Image asset or `task_completion_memorial_failed` with an honest provider failure receipt.
3. A still-open or fulfilled Krea 2 quest projected from the request.

The GPT Image call is expected to succeed. A real service/tool failure does not falsify the engineering result or strand the task forever: the failure receipt satisfies the provider-outcome portion of the gate, remains visibly failed, and preserves a retry path. A bare `task_moved -> done` is rejected.

`BW-001` and `BW-002` are grandfathered because they closed before this sprint-specific policy existed. Human and Quest Keeper maintenance actors are exempt; the protocol targets Codex/agent execution closes.

## Event Sequence

```text
Implementation evidence
  -> completion memorial request + Krea Open Quest
  -> Codex invokes GPT Image
  -> GPT asset attachment OR failure receipt
  -> task moves to Done
  -> local Mac Studio may fulfill Krea quest
  -> human accepts/rejects local result
  -> optional non-monetary Guild contribution credit
```

Canonical event types:

- `task_completion_memorial_requested`
- `task_completion_memorial_attached`
- `task_completion_memorial_failed`
- `task_completion_memorial_krea_fulfilled`
- `task_completion_memorial_credit_awarded`

The request is atomic: the GPT request and Krea Open Quest are stored together so a completed task cannot lose its local-generation counterpart.

## Attribution and Claim Boundary

The receipt keeps these identities distinct:

- closer actor;
- agent harness and surface, such as Codex Desktop;
- language/reasoning model;
- image provider, product, surface, exact model, and settings;
- Build Week sprint/epoch;
- human approval;
- local Krea 2 operator/model/checkpoint/settings;
- task, evidence, commit, test, prompt, and asset digests.

The sprint UI may display `GPT-5.6 (sprint-declared)` as the requested Build Week credit. The receipt must separately preserve an exact runtime model identifier/settings only when the harness or tool exposes them. Unknown values remain `null` with `modelDisclosure: not_exposed`; they are never inferred. The same rule applies to the exact GPT Image model and settings.

OpenAI, Codex, Build Week, GPT-5.6, and GPT Image labels are attribution, not an endorsement claim. The final credit audit must confirm that every visible label is backed by its receipt.

## Visual System

Use one canonical `visualBrief` to compile two provider-specific prompts. Do not copy one provider prompt blindly into the other.

Stable visual grammar:

- Hapa NeonBlade execution-card art, cinematic but legible at thumbnail size;
- one central task transformation, not a collage of every implementation detail;
- hue encodes lane/actor identity;
- motion or energy encodes activity;
- intensity encodes priority/risk;
- a thin event-thread enters from the prior completion and exits toward the next;
- task-specific motifs come from the real result, test, risk, and artifact;
- composition reserves safe negative space for deterministic Card chrome;
- no generated logos, captions, UI labels, code, or credit typography;
- no secret, customer, private-source, token, local-path, or credential content.

The application renders the exact credit strip as deterministic UI chrome. This produces clean, readable credits and avoids treating model-rendered typography or logos as provenance.

Recommended prompt order:

1. format and purpose;
2. central scene and task transformation;
3. task-specific subject/action;
4. composition and camera;
5. lane palette and recurring motifs;
6. material/lighting;
7. hard constraints and exclusions.

## Runtime Asset Boundary

Generated files are runtime artifacts under:

```text
data/<project-id>/media/task-memorials/<task-id>/
```

They are not committed to Git. Import records preserve SHA-256, byte size, media type, observed dimensions, provider metadata, generation/import times, and publication state. The board serves them through a stable local route:

```text
GET /v1/projects/<project-id>/memorial-assets/<task-id>/<filename>
```

The event log stores the stable route and project-relative storage path, not a private source path.

## Krea 2 Open Quest and Guild Credit

Every request includes a provider-specific Krea 2 prompt and a stable `questId`. The Mac Studio can later fulfill it through `task_completion_memorial_krea_fulfilled`, attaching the local image alongside the GPT Image footprint for comparison.

Guild credit is a prototype learning/compute contribution receipt, not currency, ownership, compensation, or a claim of financial value. An award requires:

- the local asset and provenance receipt;
- a named positive amount and unit;
- `nonMonetary: true`;
- recipient and reason;
- human `approvedBy`, acceptance evidence link, and approval time.

Generation alone earns no credit. The local result must be attached, verified, and accepted for the memorial context.

## Execution Memorial Corridor

The Build Week application consumes `state.completionMemorials.ordered` to build the 3D execution history. Its order comes from append-only event sequence, with timestamps as secondary context.

Each spatial Card can reveal:

- task and completion summary;
- real implementation evidence, commits, and tests;
- closer, harness, model disclosure, Build Week epoch;
- canonical visual brief and both prompts;
- GPT Image attachment or failure receipt;
- Krea Open Quest and local fulfillment;
- human acceptance and Guild credit;
- links into the Build Passport and Card-learning flywheel.

The corridor must lazy-load images, cap resident textures, preserve a text/reduced-motion projection, show missing/failed media honestly, and never reorder history based on image availability.

## CLI

```bash
npm run cli -- memorial-request <task_id> <actor> <packet_json> [project_id]
npm run cli -- memorial-attach <task_id> <actor> <request_id> <local_image> [project_id] [metadata_json]
npm run cli -- memorial-fail <task_id> <actor> <request_id> <failure_json> [project_id]
npm run cli -- memorial-krea-fulfill <task_id> <actor> <request_id> <quest_id> <local_image> [project_id] [metadata_json]
npm run cli -- memorial-credit-award <task_id> <actor> <request_id> <quest_id> <award_json> [project_id]
```

The generic append-only event API accepts request/failure/credit events. The local asset import API is:

```text
POST /v1/projects/<project-id>/memorial-assets
```

with the same task/request/lane/local-path metadata as the CLI. It copies an allowed image into bounded runtime storage before appending the asset event.

## Verification

- Done without a request is rejected.
- Done with a request but no GPT outcome is rejected.
- Done with an honest GPT failure and an open Krea quest is allowed and visibly failed.
- Unknown image/model settings remain unknown.
- Asset hashes and served bytes match.
- A Krea fulfillment does not overwrite the GPT asset.
- Guild credit cannot be appended without positive non-monetary units and human approval evidence.
- The full board replays with zero memorial gate violations.
- At least sixty visual Cards remain navigable with bounded textures and an equivalent text mode.

