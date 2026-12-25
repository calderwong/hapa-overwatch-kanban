# Build Week Progressive Product Demo Capture Protocol

Status: prototype, project-gated

Date: 2026-07-18

## Purpose

Build Week should leave a visual history of the product becoming real, not only a final polished recording. Every covered task starts with a capture decision. Visually demonstrable work records a short, emotionally directed product proof and attaches it to the same Kanban Card as its implementation evidence and completion memorial. Nonvisual work records an explicit `not_applicable` disposition instead of manufacturing meaningless footage.

The clip is a Product Demo Video Card and a reusable editing source. It is not implementation evidence by itself and may not claim anything outside the recorded build, event range, and visible action.

## Capture-before-code question

At task start, Codex asks:

> What should a viewer feel when this change becomes real, and what single visible moment proves it?

That becomes `task_demo_capture_planned` with:

- `viewerEmotion`;
- narrative beat;
- before state, action, payoff, and exact proof moment;
- required/optional/not-applicable eligibility;
- named app/window capture surface and privacy boundary;
- target/max duration, dimensions, frame rate, and audio policy;
- HyperFrames role, HeyGen beat IDs, transition, director tags, edit handles, hero window, and reuse notes;
- starting commit/build/source context.

The plan exists before the final take so implementation choices can make the result legible and delightful rather than merely technically present.

## Good micro-demo grammar

Target one emotionally complete 8–20 second take; allow up to 45 seconds only when the proof cannot be understood otherwise.

1. **Orient** for one or two seconds: show the Card, Gate, peer, queue, or control that matters.
2. **Act** once: place, open, connect, record, generate, compare, or mint.
3. **Pay off**: hold on the visible state change long enough to feel it.
4. **Prove**: expose the receipt, digest, second peer, event, or replay signal that makes the moment trustworthy.
5. **Leave handles**: preserve approximately one second before and after the hero action for HyperFrames transitions.

The emotional objective is specific, not generic enthusiasm. Examples:

- relief when a failed task reconstructs after restart;
- surprise when two isolated peers independently open the same Gate;
- intimacy when a physical phone becomes a live Card;
- trust when a response appears on both peers without rewriting the creator;
- agency when the human stops a generated proposal from minting;
- momentum when a closed task becomes a reusable visual memory.

## Capture surface and privacy

Default to the named application window, not the entire desktop. The standalone Electron app should use a scoped `desktopCapturer`/`MediaRecorder` path, or deterministic in-app canvas/window capture, with a visible recording indicator and explicit start/stop. FFmpeg/FFprobe normalize and inspect the returned local file after capture.

Do not capture:

- other windows, notifications, menu-bar secrets, private file paths, credentials, tokens, customer data, unrelated conversations, or unreviewed runtime stores;
- microphone audio by default;
- personal camera/phone media without the separate consent contract;
- fake progress, fixture replay, or pre-existing footage labeled as a live Build Week action.

If safe window-scoped capture is unavailable, append an honest `failed` receipt with a retry path. Do not silently fall back to full-screen recording.

## Source clip contract

Preferred source master:

- 1920×1080 or the app's exact 16:9 window;
- 30 fps constant frame rate;
- H.264 MP4 for HyperFrames compatibility, with a preserved original WebM/MOV when the recorder emits one;
- silent source by default; app audio and live narration are separate stems;
- no baked-in captions, credits, model names, or decorative music;
- cursor only when it teaches the action;
- one take and one hero action per clip.

The attachment preserves:

- task, capture plan, build, source commit, event range, and take;
- SHA-256, bytes, MIME type, duration, dimensions, frame rate, codecs, audio presence, and poster frame;
- exact verified actions and truth boundary;
- director tags, HeyGen beat IDs, hero window, edit handles, and caption draft;
- capture tool/surface and observed settings;
- privacy/publication/reuse status.

Generated or normalized media stays under the board's local runtime storage and outside Git.

## Events and Done gate

Canonical events:

- `task_demo_capture_planned`
- `task_demo_capture_attached`
- `task_demo_capture_disposition`

When the Build Week project enables the policy:

- every non-grandfathered task requires a capture plan;
- required visual tasks need an attached clip or an honest failed-capture receipt before Done;
- other tasks need a clip, `not_applicable`, or an honest failure;
- a required visual task cannot use `not_applicable`;
- capture failure is visible and retryable, and the final release gate still requires enough real clips to support every spoken claim.

`BW-001` through `BW-003` are grandfathered because they closed before the progressive-capture rule existed.

## Runtime and playback

Video files use the existing task memorial runtime:

```text
data/<project-id>/media/task-memorials/<task-id>/
```

The stable local route supports byte ranges so browser/Electron playback and scrubbing do not load the full file into memory:

```text
GET /v1/projects/<project-id>/memorial-assets/<task-id>/<filename>
```

Allowed input formats are MP4, WebM, MOV, and M4V, up to 500 MB per clip. Release media should be normalized to H.264 MP4 after the original receipt is preserved.

## HyperFrames and HeyGen reuse

The source clip remains silent and truth-bound. A later deterministic assembly creates a `hapa.build-week.progression-reel.v1` shot manifest whose timeline points to exact clip digests and hero windows.

HyperFrames:

- treats clips as full-bright video media with `muted playsinline`;
- uses `data-start`, `data-duration`, and track order from the manifest;
- keeps transitions full-bright and finite;
- uses the stored edit handles and preferred transition;
- never crops away the proof state or captions over critical UI;
- may use task memorial art as a bridge, but not as a substitute for the product clip;
- records any crop, speed change, time compression, or loss in the director plan.

HeyGen presenter video and voice are separate tracks. The approved 417-word script supplies narration; task clips supply visual proof. App audio, presenter voice, music, captions, GPT/Krea memorial art, and task demo clips keep separate provenance and mix roles.

## Clip library and progression reel

Quest Keeper and the Build Week app project demo clips in canonical task/event order. The 3D Memorial Corridor can play a task's short clip on focus and fall back to its GPT memorial art when no safe clip exists.

The progression reel should show meaningful stages rather than every commit:

1. empty standalone shell;
2. first readable Card interaction;
3. phone becomes live;
4. deterministic Gate changes and restores;
5. first two-peer convergence;
6. attributed media response;
7. Wisdom dissent and human authority;
8. local generation and attachment;
9. first newly minted Card;
10. ordered execution corridor and Passport.

The editor may select the strongest take for the three-minute video while the full clip library remains attached to task history.

## CLI

```bash
npm run cli -- demo-plan <task_id> <actor> <plan_json> [project_id]
npm run cli -- demo-attach <task_id> <actor> <capture_id> <local_video> [project_id] [metadata_json]
npm run cli -- demo-disposition <task_id> <actor> <capture_id> <not_applicable|failed> <reason> [project_id] [retry_task_id]
```

The generic event endpoint provides equivalent API writes. The existing board UI projects plans, required status, video playback, emotional intent, and HyperFrames/HeyGen edit metadata. The standalone app owns the future capture-authoring UI.

## Verification

- A visually required task cannot close with `not_applicable`.
- A nonvisual task can close only after an explicit capture decision.
- An attached clip's served bytes match its recorded digest and support range requests.
- FFprobe metadata matches the stored duration, dimensions, rate, codecs, and audio state.
- Screen/window capture does not include another application or unreviewed data.
- Playback, keyboard controls, reduced motion, and text transcript/description remain available.
- HyperFrames consumes exact clip digests/hero windows and produces no black gaps.
- The final video maps every spoken product claim to at least one real capture or removes the claim.
