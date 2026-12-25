# Reviewed development history: local integration milestone

Status: opt-in local preview, 2026-12-02. No live binding, timer, board mutation,
public repository, source push, owner endpoint or visibility change is enabled.
The private-only publisher must hold against the now-public Harness repository.

`src/repository-history.mjs` adds a bounded preparation adapter over the existing
`portableBoard`, Markdown and HTML renderers. It accepts at most 200 events / 1 MiB
of explicit reviewed input and returns the publisher's existing three-file snapshot
shape, capped at 4 MiB across the three encoded files. Native append-only events remain the task owner. There is
no second editable task store, new database or background process.

Every included event requires an exact canonical source-event digest, reviewed
existence, approved leaf paths and a supported event type. Unknown nested paths or
wrong leaf types fail closed for that event. Private attachments and unapproved
fields never enter native state replay. URI/path/credential-like leaf values are
rejected conservatively, including nested and percent-encoded values. This is a
small review-based adapter, not an exhaustive classifier or secret scanner.
Plain text can still contain private information; a review manifest is an explicit
trusted input and must not be accepted from an unauthenticated public client.

Reviewed source references retain issuer, exact original ID, source type, decision
and artifact revision. Registry verification flags are trusted fixture/preparation
inputs, not independent identity proof. The adapter cannot turn an unresolved real
source into an authenticated issuer or provide source access.

The public projection retains ordered early decisions, state transitions, reopened
tasks, superseding decisions and approved references. Held updates are recorded
only when the exact event's existence was reviewed for publication. An unreviewed
or stale event cannot leak its ID, actor or private existence through a hold. One
held update does not stop clean events for independent tasks. If a task creation is
held, dependent updates also hold rather than inventing a public task. Current task
state reflects the reviewed replay and carries `partial-history` when known public
holds affect it. It is not a claim that omitted private or unreviewed history is
complete. `historyComplete` stays unknown; the digest covers only public editions,
not raw private source bytes or private-source hashes.

CLI (explicit input; no live config or sync calls):

```sh
node bin/repository-history-preview.mjs /path/to/synthetic-reviewed-bundle.json
node bin/repository-history-preview.mjs /path/to/synthetic-reviewed-bundle.json /path/to/local-preview
node --test src/repository-history.test.mjs src/repository-board.test.mjs
```

The no-target command is a dry run. A target writes only local README, JSON and
HTML files; neither command calls GitHub. Input/output locations are trusted local
operator arguments, not a sandboxed public upload interface. An interrupted `.tmp`
file holds a later write for local reconciliation rather than overwriting it.

The synthetic fixture includes an early decision, Done then reopening, a superseding
decision, a retained source reference, a nested private attachment/body, a device
URI and later clean work. Five new tests plus three existing publisher tests pass.
They verify JSON/Markdown/embedded-HTML agreement, omission of private fields,
per-item holds, exact-review binding, unresolved references and idempotent replay.
The real `publishSnapshot` function runs with an injected in-memory Git transport:
tree contents and ref readback are checked, including two ambiguous acknowledgements.
No GitHub API call or authentication is used by these tests.

The separate local Harness integration exercise invokes a synthetic exact-ID owner
adapter across process boundaries, receives an explicitly granted excerpt, passes
it through this projection and the actual publisher function, then revokes future
reads. Its evidence preserves the already-received edition and does not promise
to recall copies. That owner counterpart uses the existing Second Brain message
column contract; it is not a deployed Second Brain permission store or service.

Known live gap: the inspected Second Brain turn-detail route takes a derived Hapa
turn ID, calls legacy schema setup, and includes thread-neighbor data. There is no
verified stable issuing-Brain binding or bounded exact-original-ID import/release
interface for the three Emoji Keyboard Sentinel pointers. Do not expose or wrap
that broad private route as the public resolver. A source-owner adapter must verify
issuer identity, original-ID mapping and authenticated receiver authority, and use
an owner-controlled grant/revocation ledger before live integration. No real source
import or content release is authorized by this milestone.

Execution is finite: preview has no children/network/timers. The Node test runner
owns at most two test-file children for the command above; both exit with the run.
The separate integration harness owns four sequential fixed Python invocations,
10 seconds each, 128 KiB output each, no shell, no descendants or retries. Synthetic
DBs exist only in harness-created temporary directories and are removed on exit.
The whole local milestone is below 1 MiB including retained reports and transient
synthetic DB/journals; no production DB/WAL copy, media, private export or new service.

Next integration decision: establish the source owner's stable issuer identity
and grant authority/receiver authentication contract. Then qualify its exact-ID
adapter and connect reviewed history to an explicitly authorized binding. This
milestone does not silently install either behavior in the live fleet publisher.
