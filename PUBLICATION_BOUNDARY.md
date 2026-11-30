# Publication Boundary

Generated: 2026-06-01T06:27:37.808Z

This repository is the public source snapshot for `hapa-overwatch-kanban`. The dated rehearsal describes its initial packaging.

## Included

- Source code, docs, protocol/config fixtures, package metadata, and source-safe UI files copied from the generated snapshot.
- This boundary note, which replaces local absolute snapshot metadata for GitHub-facing review.

## Excluded

- Live databases and SQLite sidecars.
- Local token, env, credential, and key files.
- Live board event data and runtime artifacts.
- Generated media exports, model/training outputs, dependency folders, and vault payloads.

## Gates

- Review each change against the current GitHub ref and check the staged paths and secret scan before publishing.
- Keep native project configurations, board seeds and generated source indexes out of a public delta unless individually reviewed as publication-safe fixtures.
- Verify public source behavior against the fixtures shipped on GitHub. Native roadmap and board features may require coordinated code, schema and fixture updates.
- Keep companion payloads in `hapa-vault`.
