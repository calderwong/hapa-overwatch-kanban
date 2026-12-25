# Hapa Language data-foundation quest

Date: 2026-07-15  
Project: `hapa-app-hapa-language`  
Board: `http://127.0.0.1:5181/?project=hapa-app-hapa-language`

## Quest outcome

Build a fully local, reproducible, backed-up multilingual data foundation for
Italian, English, Japanese, Chinese, Vietnamese, and Korean; expand it through a
catalog rather than hard-coded language logic; discover directional expression
opportunities without treating missing data as linguistic absence; rank them with
inspectable confidence and learning-value components; and forge review-required
Hapa Card candidates through UI, CLI, and API.

## Source-truth finding

The WikiDict repositories are CC0 Wikipedia/Wikidata interwiki-title reference
data, not lexical dictionaries. Pair files are two-column title alignments and
wordlists are article-title lists. They do not contain senses, definitions, part
of speech, examples, pronunciation, frequency, QIDs, row dates, or proof of
translation equivalence. A missing edge is therefore `coverage_unknown` or a
`mapping_gap_candidate`, never a lexical gap or evidence that a language cannot
express something.

The pinned legacy seed is:

| Role | Repository | Pinned commit |
| --- | --- | --- |
| Italian target | `calderwong/wikidict-it` | `fc2d8fde` |
| English target | `open-dict-data/wikidict-en` | `cd76d533` |
| Japanese target | `open-dict-data/wikidict-ja` | `e3f84169` |
| Chinese target | `open-dict-data/wikidict-zh` | `3486e42b` |
| Monolingual title lists | `open-dict-data/wikidict-wordlist` | `b6f54ce4` |

There is no WikiDict target repository for Vietnamese or Korean. Their legacy
coverage comes from monolingual wordlists plus source-side files into the four
available target repositories. The six-language legacy graph therefore covers
14 of 15 unordered pairs and lacks Vietnamese–Korean. The 20 available directed
pair files contain 7,602,720 physical rows (318,339,921 bytes); the six wordlists
contain 11,279,508 physical rows (260,839,608 bytes).

The source audit also found non-main namespaces, 740 Italian-target rows with
literal `@@@u0026` corruption, 698 reverse-pair disagreements, split English
wordlist files, and README counts that do not equal physical rows. Acquisition
must enumerate the pinned Git tree. QA must separately report physical,
namespace-0, quarantined, and unknown-namespace counts and must never guess-repair
raw evidence.

### Historical legacy closure oracle

The historical July 16 hardened local receipt
`wikidict-9df02b458d5d1c5a7067d2db67e4b2fa59a4d5eb` seals 27 data
blobs and 579,179,529 exact bytes. A descriptor-streamed audit counted
18,882,228 physical rows: 20 directional TSV blobs / 7,602,720 rows and seven
wordlist blobs / 11,279,508 rows. Every TSV row has exactly one ASCII tab,
every wordlist row has none, all blobs end in LF, and the maximum row payload is
480 bytes. There are 44 exact duplicate extras and no differing-value source or
target conflicts inside a pair artifact.

Identity bytes include U+200B 43 times, embedded U+FEFF 11 times, and U+00AD
once. None of the U+FEFF values is a file, row, or field prefix. The corpus also
contains 43,455 literal ampersands and 1,135 literal `@@@u0026` markers across
740 Italian-target rows. Import must preserve all of these bytes, must never
trim, normalize identity, entity-unescape, reverse-synthesize, or guess-repair,
and must represent the marker as an orthogonal anomaly/quarantine fact.

Legacy rows carry no numeric namespace. A missing colon prefix therefore does
not prove namespace zero: unprefixed rows remain `unknown_namespace` and
ineligible until a numeric-namespace source corroborates them. Only the modern
Wikimedia refresh may positively establish namespace 0.

Single-import ownership is by target repository plus the same-language
wordlist, preventing pair blobs from being imported twice:

| Language slice | Owned physical rows |
| --- | ---: |
| English target repository + two English wordlist shards | 8,784,746 |
| Italian target repository + Italian wordlist | 3,333,907 |
| Japanese target repository + Japanese wordlist | 2,545,270 |
| Chinese target repository + Chinese wordlist | 2,529,794 |
| Vietnamese wordlist; source-side pairs are referenced projections | 1,242,296 |
| Korean wordlist; source-side pairs are referenced projections | 446,215 |

The legacy topology is 20 of 30 directed directions and 14 of 15 unordered
pairs: six reciprocal pairs, eight one-way pairs, and no Vietnamese–Korean pair.

## Architecture boundary

- Keep the ten curated Cards, Claims, and meaning graphs as immutable packaged
  content.
- Keep multi-million-row source data under `STATE_ROOT`, outside Git and wheels,
  in immutable content-addressed raw snapshots plus a dedicated corpus SQLite
  store. Do not emit an append-only event per source row.
- Use the private append-only ledger only for durable curator decisions and Card
  candidate marking; keep those records `local_private` with export `never`.
- Extend backup explicitly: current backup v2 covers three ledgers and excludes
  artifact bytes, so full data custody requires a new scope/version with raw
  snapshots, corpus DB, licenses, manifests, decisions, verification, and staged
  restore.
- Use managed, allowlisted jobs for fetch/import. The browser must not upload
  multi-gigabyte corpora through ordinary API bodies.

## Opportunity method

All six languages form 30 directed comparisons. The product umbrella is
`expression opportunity`, with sense-level realization labels such as exact
lexeme, lexicalized multiword expression, broader, narrower, partial overlap,
colexification, productive morphology/grammar, free paraphrase, borrowing,
culture-referential lacuna, no evidence, and resource gap. Only a corroborated
free-paraphrase result can support a strict lexical-gap hypothesis.

WikiDict topology is a weak seed. Promotion requires a sense/POS lexical unit,
variant and segmentation checks, entity/namespace/artifact filtering,
conventional-MWE and morphology/register/culture analysis, and independent
lexical plus usage/corpus evidence. Pair-specific confidence is calibrated
against blinded bilingual annotation when evidence exists; uncalibrated pairs
remain review-required.

Scientific confidence and pedagogical value remain separate. The value vector
exposes functional and compositional leverage, conceptual divergence,
transfer/misunderstanding risk, cultural/emotional gain, cross-pair reuse,
usage/dispersion, evidence quality, novelty, learner relevance, Card readiness,
uncertainty, and review cost. Ranking uses deterministic integer basis points,
stable tie breaks, pair/domain normalization, and diversity quotas so English or
resource-rich pairs cannot monopolize the queue.

## Dependency-ordered work Cards

### M7 — Local Lexical Foundation

| Card | Owner | Depends on |
| --- | --- | --- |
| `hlang-data-contract` | Blue | completed app source/backup/API contracts |
| `hlang-wikidict-source-catalog` | Blue | data contract |
| `hlang-streaming-artifact-vault` | Red | data contract |
| `hlang-corpus-store` | Blue | data contract, artifact vault |
| `hlang-wikidict-refresh-adr` | Blue | source catalog, artifact vault |
| `hlang-wikidict-fetch-verify` | Red | source catalog, artifact vault, corpus store |
| `hlang-wikidict-parser` | Blue | corpus store, fetch/verify |
| `hlang-wikidict-namespace-quarantine` | Red | source catalog, parser |
| `hlang-language-text-adapters` | Blue | parser, namespace gate |
| `hlang-wikidict-{it,en,ja,zh,vi,ko}-ingest` | Blue | language adapters |
| `hlang-wikidict-six-language-gate` | Overwatch | all six language slices |
| `hlang-wikidict-current-refresh-builder` | Blue | refresh ADR, six-language gate |
| `hlang-wikidict-snapshot-diff-lineage` | Red | current refresh builder |
| `hlang-wikidict-etc-expansion` | QuestKeeper | six-language gate, refresh lineage |
| `hlang-corpus-query-core` | Blue | six-language gate, current refresh |
| `hlang-full-data-backup-v3` | Red | artifact vault, corpus store, query core, refresh lineage |

### M8 — Expression Opportunity Science

| Card | Owner | Depends on |
| --- | --- | --- |
| `hlang-expression-opportunity-taxonomy` | Blue | data contract |
| `hlang-lexical-evidence-source-catalog` | Blue | taxonomy, WikiDict catalog |
| `hlang-sense-enrichment-index` | Blue | lexical catalog, corpus query core |
| `hlang-usage-evidence-index` | Blue | lexical catalog, corpus query core |
| `hlang-concept-alignment-graph` | Blue | taxonomy, sense index, current refresh |
| `hlang-gap-candidate-ensemble` | Blue | usage index, concept graph |
| `hlang-gap-artifact-filter` | Red | candidate ensemble, language adapters |
| `hlang-gap-realization-classifier` | Blue | artifact filter, sense and usage indexes |
| `hlang-gap-benchmark-protocol` | Green | realization classifier |
| `hlang-gap-confidence-calibration` | Overwatch | benchmark protocol |
| `hlang-opportunity-value-policy` | Green | taxonomy, classifier, calibration |
| `hlang-opportunity-ranking-engine` | Blue | value policy |
| `hlang-opportunity-registry-triage` | Red | ranking engine |

### M9 — Opportunity Forge and Release

| Card | Owner | Depends on |
| --- | --- | --- |
| `hlang-card-opportunity-marker` | Blue | opportunity registry/triage |
| `hlang-card-draft-generator` | Green | Card opportunity marker |
| `hlang-data-api` | Blue | full backup, triage, draft generator |
| `hlang-data-cli` | Blue | data API |
| `hlang-data-ui` | Green | data API |
| `hlang-data-scale-security` | Red | backup plus UI/CLI/API |
| `hlang-data-parity-golden` | Overwatch | CLI, UI, scale/security |
| `hlang-data-docs-ecosystem` | QuestKeeper | parity/golden gate |
| `hlang-data-foundation-release-drain` | Overwatch | docs/ecosystem, etc. expansion |

## Drain safety

No task requires a candidate to impersonate bilingual or community acceptance.
The annotation and calibration machinery can be completed with its truth state
intact even when a pair lacks two reviewers: that pair remains uncalibrated and
cannot auto-promote. `resource_gap` produces a data-repair task, never a learning
Card. Published Cards remain behind the existing Hapa review and governance gate.

## Local source-review boundary — 2026-10-22

The legacy oracle measurements above are preserved historical acquisition evidence, not a fresh 579 MB scan/import or current multilingual/namespace/teaching acceptance. The current Language owner documentation separately records the parser, unknown-namespace and quarantine boundaries. This board-document update does not advance any quest card, acquire/import data, release the separate toolchain NO-GO, or authorize source/owner publication.
