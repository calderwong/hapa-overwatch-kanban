# AGENTS.md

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

## Code and documentation always sync — 2026-12-25

Push what you commit, at once. Code and documentation always sync to this repository's home on GitHub, public or private, and nobody asks Calder about it. Data that a running copy made follows `.hapa/sync.json`; without a rule it stays. Keys never go. Never force. The rule: [Code, documentation and data](https://github.com/calderwong/hapa/blob/main/docs/CODE_DOCS_AND_DATA.md).
