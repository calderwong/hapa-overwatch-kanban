# QA Checklist

## Smoke

- `npm run smoke` returns `ok: true`.
- `GET /health` returns `ok: true`.
- `GET /capabilities` lists append-only events and Kanban projection.

## UI

- Board loads the seeded Blue, Red, Green, and Overwatch cards.
- Dragging a card to another column appends a `task_moved` event.
- `Append Message` creates a durable `message` event.
- `Create Card` creates a durable `task_created` event.
- `Block` records a reason and moves the card to Blocked.
- Telemetry updates after event append.

## Protocol

- Event log is append-only.
- UI state can be rebuilt from `data/<project-id>/events.ndjson`.
- Task completion is not claimed unless a verification event, comment, or checkpoint supports it.
- Generated or inferred status is labeled in the event payload or checkpoint.

## Build Week Completion Memorial

- Opt-in policy does not alter projects where `completionMemorialPolicy.enabled` is false or absent.
- A covered agent task cannot move to Done without a stored completion memorial request.
- A request contains implementation evidence, closer/harness/model disclosure, GPT Image prompt, and Krea 2 Open Quest prompt.
- Done remains blocked until GPT Image is attached or a real failure receipt is appended.
- An attached GPT image renders on the task from bounded runtime storage and is not committed to Git.
- The local Krea 2 result appears as a separate asset and never overwrites the GPT Image receipt.
- Guild credit requires positive, explicitly non-monetary units and human approval evidence.
- Exact model/settings are shown only when observed; unknown values remain visibly unknown.
- The ordered memorial projection follows event sequence and keeps failed/missing assets visible.

## Build Week Progressive Demo Capture

- Every covered task has an emotional demo-capture plan or is explicitly grandfathered.
- Required visual tasks have a real clip or honest capture-failure receipt; `not_applicable` is rejected.
- Nonvisual tasks record an explicit capture disposition instead of placeholder footage.
- Demo clips are window-scoped, private-data reviewed, hash-bound, FFprobe-verified, and byte-range playable.
- HyperFrames consumes exact clip digests, hero windows, handles, and transition hints without black gaps.
- HeyGen narration, app clips, app audio, music, captions, and memorial art retain separate provenance.
