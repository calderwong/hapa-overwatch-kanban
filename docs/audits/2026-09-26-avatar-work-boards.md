# Avatar work boards — focused proof and design pass

2026-09-26 · Linden · Hapa Neoblade token/component semantics.
Scope: new Avatar work surface and Builder entry panel; existing healing,
Tarot Draw and corpus workers left alone. Legacy fleet panels are excluded
from Avatar boards rather than attributed to their task state.

## Verification

- Kanban: 21 tests passed, including seven new isolated Avatar tests and the
  existing 14 core/roadmap/memorial checks. Server/client JavaScript syntax passes.
- Builder: two focused link/integration tests pass; normal production build
  succeeds. Existing large-chunk warnings remain. No full Builder-suite claim.
- Live compact Builder index: 75 exact identities. Registration created 75
  boards; repeated registration created zero. No Avatar store writes.
- Linden seed: 78 tasks / six epics / 78 distinct assignments / 77 dependency
  edges; no unknown dependencies, cycles or readiness violations. Second seed
  adds zero tasks. All 78 remain proposed backlog, not claimed completion.
- Owner HTTP health succeeds; a cross-origin registration POST is refused 403.
- Live UI: exact Linden selection, 13-task deck filter, card-name search, immediate
  modal inspection, six workstream groups, owner API/history/docs links.
- Real human/agent write path: appended one attributed implementation note to
  LIN-012 and read it back. An attempted Ready move was refused because LIN-006
  remains backlog; refusal changed no task state. No waiver was supplied.
- Builder Kanban tab displays the new Red Work Board link alongside unchanged
  healing boards. Opt-in iframe loads Red's actual owner board. Builder's
  pre-existing fallback shell/telemetry-offline state was observed; this patch
  does not claim to repair its unrelated world bootstrap.
- Completion/image cycle verified in isolated fixtures: evidence required,
  repeated prepare and image receipt do not duplicate, deferred art leaves the
  task done, reopened completion preserves earlier art. No real task was falsely
  completed for testing; no real card image has been generated in this pass.

## Design scorecard

| Surface | Tokens A | Records B | Motion C | Operator D | Protocol E | Total |
| --- | --- | --- | --- | --- | --- | --- |
| Avatar board | 2 | 2 | 2 | 2 | 2 | 10/10 |
| Builder entry panel | 2 | 2 | 2 | 1 | 2 | 9/10 |

Scores cover the scoped additions, not the complete apps. Static evidence:
public/avatars.css supplies token semantics, 40px controls, visible focus,
reduced motion and bounded column scrolling. public/avatars.js provides
textual states, explicit working/error feedback, exact-ID selection and a
modal inspector. Builder's AvatarWorkBoardPanel is scoped CSS plus an owner
link/embed, not another local task store. Live screenshots and DOM inspection
confirmed the card layout and immediate selected detail in this Codex turn.
No visual restyle or new motion system was applied to legacy surfaces.

## Remaining limits / follow-up

- Local trusted operator prototype, not authenticated multi-user isolation.
- Manual service startup and explicit roster sync; no launch agent or monitor.
- Runtime boards/assets are private ignored data, not backed up by source Git.
- Generation is an in-session protocol, not unattended orchestration.
- Existing Builder fallback bootstrap remains out of this patch's scope; the
  independent Avatar board index exposes all 75 registered boards regardless.

Reuse and learning: an audit/healing projection is not a durable task queue.
Reuse Kanban for events, Builder for identities and Second Brain for memory.
Separate proposed design, completed work, generated art and Card custody.
The initial UI placed 78 backlog tasks in an unbounded column; the live review
led to bounded column scrolling and an optional six-workstream grouping.

Final integration check: the legacy full-project console now skips and hides
fleet-only panels on Avatar boards, while retaining task history, roadmap and
Review Decision. Both Avatar fleet-data endpoints return explicit 404 not-
applicable responses. Live Linden console rendering and those HTTP refusals
were verified after restart; the same 21 Kanban tests still pass. Other project
fleet behavior is unchanged.
