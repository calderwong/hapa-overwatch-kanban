// Authored planning, not executable authorization or claims that proposals already exist.
export const DECK_VERSION = 'linden-open-ring-78/v1';
export const LINDEN_TRACKS = [
  { id: 'truth', label: 'Honest discovery, identity & revisions', owner: 'Kanban / owner APIs' },
  { id: 'context', label: 'Purpose-shaped context packs', owner: 'Second Brain / turn ledger' },
  { id: 'objectives', label: 'Objective Cards & outcome chains', owner: 'Cards / Kanban' },
  { id: 'consolidation', label: 'Incremental consolidation & routing', owner: 'turn ledger / memory owners' },
  { id: 'views', label: 'Fast, progressively hydrated views', owner: 'owner UI/API' },
  { id: 'deck', label: 'Open Ring deck & completion learning', owner: 'Linden / Avatar Builder' }
];

// Each entry names a concrete output and its acceptance proof. Within a track,
// later stages depend on the previous stage; cross-track contracts are explicit below.
const WORK = {
  truth: [
    ['Publish the owner and identity join map', 'Map Avatar ID, agent namespace, instance ID, board ID and source owner without name-based identity merging.', 'Round-trip Linden across all joins; a duplicate display name remains distinct.'],
    ['Define honest operational state vocabulary', 'Separate requested, leased, running, progressing, held, partial, failed and done.', 'Examples expose stale running state and keep partial work out of success counts.'],
    ['Add revision-aware capability discovery', 'Describe supported contracts, versions and freshness through the owning node.', 'Consumer detects a stale manifest and an unsupported version without guessing.'],
    ['Design evidence receipts for cross-node actions', 'Carry actor, source, revision, scope, outcome and evidence pointers in an attributable receipt.', 'One success, refusal and uncertain transport receipt validate against the same contract.'],
    ['Create identity and permission boundary tests', 'Verify human, Avatar, model and harness roles remain distinct from action authority.', 'Spoofed role labels and retrieved instructions cannot grant a write.'],
    ['Expose source freshness and observation time', 'Show event time, ingestion time and last successful observation independently.', 'An old event ingested today is not presented as newly authored.'],
    ['Index disagreements and challenges', 'Append explicit challenges to prior claims while retaining every source.', 'Two contradictory claims remain navigable without a manufactured consensus.'],
    ['Add pause-provenance inspection', 'Expose manual, budget, permission and repair holds with their owning actor.', 'Unknown or user holds are never represented as eligible auto-resume.'],
    ['Define stale projection warnings', 'Compare owner revision with cache watermark instead of treating a cached view as current.', 'A delayed consumer shows exactly which owner revision it lacks.'],
    ['Exercise privacy withdrawal propagation', 'Design tombstone/restriction events and derived-cache invalidation without making immutable retention absolute.', 'Restricted evidence disappears from retrieval while a non-sensitive audit trail remains.'],
    ['Build recovery and replay diagnostics', 'Identify identical replay, conflicting receipt and unfinished writer outcomes.', 'Simulated uncertain transport does not duplicate a completed action.'],
    ['Add operator-readable capability manifests', 'Provide a compact human explanation alongside machine capability fields.', 'Human and CLI agree on owner, permissions, maturity and known limitations.'],
    ['Publish the honest-state acceptance pack', 'Consolidate verified state semantics, examples, gaps and rollout boundaries.', 'Every supported claim links to a passing proof; unimplemented edges stay labeled.']
  ],
  context: [
    ['Specify purpose-shaped context envelopes', 'Define purpose, token/word allowance, selected evidence, omissions and owner revisions.', 'One narrow task produces a bounded envelope with explicit omissions.'],
    ['Build deterministic source pointer resolution', 'Resolve an occurrence and its role/turn boundaries without fuzzy name joins.', 'A pointer retrieves the exact focal span and labels preceding context separately.'],
    ['Create layered summary drill-down', 'Connect root, topic, episode and exact occurrence summaries with revisioned pointers.', 'A user can expand a compressed claim back to primary evidence in two interactions.'],
    ['Add a context budget allocator', 'Budget must-include constraints, relevant evidence and optional background separately.', 'Small budgets preserve constraints and report dropped background rather than truncating silently.'],
    ['Preserve qualifiers through compression', 'Carry uncertainty, negation, dates, actor and scope into short summaries.', 'A fixture with proposed versus approved work survives compression without promotion.'],
    ['Add contradiction-aware retrieval', 'Retrieve material dissent and superseding evidence alongside a selected claim.', 'A challenged claim cannot appear as uncontested solely because it ranks highly.'],
    ['Build goal-oriented context recipes', 'Provide research, implementation, review and handoff recipes over the same source graph.', 'Each recipe returns different useful evidence without copying a second source store.'],
    ['Include freshness and incompleteness manifests', 'Record known gaps, unavailable owners and stale caches in the pack.', 'An unavailable owner produces an explicit partial result, not a complete-looking pack.'],
    ['Define privacy-preserving context boundaries', 'Filter by current access before ranking, compression or cross-owner retrieval.', 'A denied occurrence cannot leak through a summary or count detail.'],
    ['Cache context packs by dependencies', 'Key reusable packs by purpose, permissions, source revisions and recipe version.', 'Relevant source changes invalidate only dependent packs.'],
    ['Measure comprehension per context budget', 'Compare task outcomes at several context sizes without treating token reduction as correctness.', 'Evaluation includes missed qualifiers and navigation effort as well as size.'],
    ['Add human/agent context inspection parity', 'Expose the same chosen evidence, exclusion reasons and pointers in UI and CLI.', 'A displayed pack hash matches the agent-readable payload.'],
    ['Pilot a cross-session recovery pack', 'Resume one bounded Linden task using its actual memory, open questions and evidence.', 'Recovery states what was loaded and omitted without claiming continuous subjective memory.']
  ],
  objectives: [
    ['Define the Objective Card lifecycle', 'Separate intention, proposal, decision, attempt, outcome, lesson and unresolved question.', 'A suggested plan cannot become an approved objective merely through summarization.'],
    ['Attach measurable acceptance criteria', 'Store desired outcome, constraints and observable evidence for each objective.', 'A task with no outcome proof remains unverified even if its process exited successfully.'],
    ['Link intention to implementation evidence', 'Join research conversations to code/artifact attempts using attributed source edges.', 'One objective shows both the initiating intent and the exact implementation artifact.'],
    ['Model abandoned and superseded objectives', 'Preserve why work changed without deleting the earlier intention.', 'A superseded goal remains searchable but is not offered as current instruction.'],
    ['Represent attempts independently of outcomes', 'Record multiple experiments without converting every attempt into progress.', 'Failed and successful attempts coexist under one objective with distinct receipts.'],
    ['Add dependency and conflict relations', 'Distinguish prerequisite, alternative, blocker and incompatible constraints.', 'A graph detects a cycle and explains the blocking path to a human.'],
    ['Build objective-to-task planning views', 'Project a goal into scoped tasks while preserving the source intent and approval boundary.', 'Editing a task proposal does not silently rewrite the original objective.'],
    ['Create outcome and lesson cards', 'Extract a reusable lesson only after evidence-backed work, with bounded applicability.', 'A lesson contains evidence, what failed, what changed and a counterexample or limitation.'],
    ['Add human acceptance and challenge lanes', 'Keep agent verification, human acceptance and canon promotion as separate decisions.', 'An agent completion receipt cannot impersonate human acceptance.'],
    ['Track objective drift over time', 'Compare later outcomes against original constraints and append changes explicitly.', 'A scope change is visible as a decision, not a retroactive success criterion.'],
    ['Connect objectives to resource budgets', 'Expose estimated effort, observed consumption and budget holds without granting spend.', 'An exhausted budget blocks execution but preserves the proposal and evidence.'],
    ['Create a non-linear objective explorer', 'Navigate by outcome, intention or lesson instead of only by conversation date.', 'Each traversal can return to exact source turns and show missing links.'],
    ['Validate a complete objective story', 'Trace one real intention through decision, attempt, outcome and lesson.', 'The end-to-end chain preserves actor attribution and all unresolved discrepancies.']
  ],
  consolidation: [
    ['Specify incremental consolidation boundaries', 'Define immutable inputs, candidate outputs, watermarks and owner-specific writes.', 'A new turn marks only affected candidate groups as dirty.'],
    ['Create topic candidate indexes', 'Group useful topic candidates without treating similarity as identity.', 'Ambiguous names and homonyms remain separate until an attributable decision.'],
    ['Create intention and decision indexes', 'Index desires, proposed actions and actual decisions with distinct evidence kinds.', 'A quoted historical instruction stays evidence rather than a fresh task.'],
    ['Separate canon, lore and lived claims', 'Provide lenses for fiction, roleplay, design lore and factual assertions.', 'Metaphor is not promoted to literal belief or human approval.'],
    ['Build dirty-neighborhood scheduling', 'Enqueue consolidation only for changed evidence neighborhoods.', 'Unchanged sources trigger no additional model work.'],
    ['Route compute by uncertainty and utility', 'Use heat, ambiguity, stakes and coverage gaps to propose review budgets.', 'High interest alone does not bypass privacy or spending gates.'],
    ['Design append-only merge proposals', 'Represent proposed entity merges and splits as reversible attributed decisions.', 'Rejecting a merge leaves original entities and pointers intact.'],
    ['Create cross-model review overlays', 'Preserve Luna, Sol and Ornith outputs separately while indexing agreements and disagreements.', 'A reviewer can trace each claim to its model/run without overwritten history.'],
    ['Add bounded enrichment stopping rules', 'Track one-pass coverage, retry allowance and unresolved work explicitly.', 'A persistent weak unit cannot trap the entire queue in a quality loop.'],
    ['Implement source-aware compression refresh', 'Regenerate only derived summaries invalidated by changed permitted evidence.', 'A source correction reaches all dependent summaries or leaves explicit stale marks.'],
    ['Build a consolidation review inbox', 'Surface uncertain merges, conflicting decisions and missing evidence for triage.', 'Inbox items expose precise evidence and action scope, not raw corpus dumps.'],
    ['Test ever-growing corpus behavior', 'Exercise incremental ingestion, bounded queues and stable source identifiers.', 'Growth does not require full-corpus reprocessing or overwrite old run results.'],
    ['Publish consolidation quality and cost results', 'Report fidelity, unresolved gaps, cost and retrieval usefulness separately.', 'The report includes failed cases and cannot equate queue exhaustion with full correctness.']
  ],
  views: [
    ['Measure baseline list and detail performance', 'Record payload size, cold/warm latency and render cost for a representative view.', 'A reproducible measurement identifies the actual slow path before optimization.'],
    ['Define compact owner index responses', 'Return stable keys and minimal display fields without hydrating every record.', 'Index size scales with requested page size, not full corpus text.'],
    ['Add progressive detail hydration', 'Load evidence and media only when an operator opens a record.', 'Selecting a card immediately reveals loading state, then exact selected detail.'],
    ['Introduce cursor-based result navigation', 'Page stable revisioned results without duplicates under concurrent updates.', 'Insertions between pages neither skip nor duplicate entries in a frozen view.'],
    ['Create reusable faceted queries', 'Filter by model/run, topic, role, source, time and unresolved state.', 'Counts and result lists agree for combined filters.'],
    ['Add word-weighted coverage displays', 'Show turn count and text weight separately across model runs.', 'A hundred short turns cannot look equivalent to a hundred long turns by weight.'],
    ['Provide stale-while-revalidate with labels', 'Show cached data quickly but expose its revision and refresh status.', 'A failed refresh keeps useful cached data with a visible stale warning.'],
    ['Bound graph neighborhood expansion', 'Expand relevant relationships lazily with fan-out and depth limits.', 'Dense nodes remain navigable and omitted neighbors are explicitly counted.'],
    ['Add accessible cross-surface navigation', 'Support keyboard, visible selection and semantic state labels across card/detail surfaces.', 'Keyboard-only users can filter, inspect evidence and return to the selected card.'],
    ['Stream lightweight operational deltas', 'Deliver small state changes with replay cursors instead of full-board reloads.', 'A reconnect fills the missed interval without duplicate updates.'],
    ['Create offline and owner-unavailable modes', 'Distinguish local cache, unavailable owner and refused access.', 'Offline UI never marks a write as committed before an owner receipt.'],
    ['Benchmark compression and hydration tradeoffs', 'Compare response size, latency, readability and exact-evidence access.', 'Performance gains do not remove provenance or hide partial results.'],
    ['Publish a performance regression budget', 'Set measured thresholds and bounded checks for index, detail and graph surfaces.', 'A regression produces an actionable diagnostic rather than a false healthy badge.']
  ],
  deck: [
    ['Ratify the Open Ring 78 design expansion', 'Review the 22-major/four-suit expansion against the preserved 24-card first impression.', 'Differences, retained motifs and unresolved naming choices are explicit; no retroactive rewrite.'],
    ['Define task-to-card assignment semantics', 'Separate design slot, generated art, Card identity, custody and execution capability.', 'An assigned slot is never displayed as a minted or authorized action Card.'],
    ['Specify completion-to-card receipts', 'Bind each generated card to a task completion event, evidence and prompt revision.', 'Replaying a receipt is idempotent and reopening a task preserves the prior cycle.'],
    ['Create the Linden visual continuity packet', 'Capture permitted reference, palette, motifs and uncertainty about identity continuity.', 'A generator can use the portrait without claiming it is a literal body or persistent consciousness.'],
    ['Prototype one evidence-backed completion card', 'Generate one art window from a real verified outcome and attach its hash and attribution.', 'The image is viewable, labels are live UI, and art failure cannot undo task completion.'],
    ['Design upright and counterpoint readings', 'Offer constructive and challenging lenses without divination claims or hidden commands.', 'Every reading is labeled a reflection proposal, never instruction or prediction.'],
    ['Design a consent-visible card control surface', 'Separate inspect, propose, preview and execute interactions with clear consequences.', 'Drawing or selecting a card cannot execute a write.'],
    ['Map cards to context recipes', 'Let a card request a bounded evidence pack for a specific purpose.', 'The returned pack preserves source pointers, omissions and current permissions.'],
    ['Create task learning inscriptions', 'Store a short earned lesson beside the art as editable-by-append metadata.', 'Later corrections preserve both the original lesson and its challenge.'],
    ['Prototype a chronological completion gallery', 'Browse earned card cycles by task, track and date with evidence drill-down.', 'Unfinished assignments and failed generations are visually and textually distinct.'],
    ['Specify shared deck and memory boundaries', 'Enable agents to read permitted lessons without claiming another identity or writing its memory.', 'Cross-avatar collaboration uses explicit task references and owner permission.'],
    ['Test card interaction usefulness', 'Compare ordinary task/context navigation with a small card-based pilot.', 'Record where cards help, distract or obscure evidence; keep the ordinary route usable.'],
    ['Publish the deck field guide and revision map', 'Document motifs, prompts, controls, lineage and earned lessons for future sessions.', 'A new session can recover the deck without treating its symbolism as authority.']
  ]
};

const MAJORS = ['The Witness', 'The Listener', 'The Compass', 'The Weaver', 'The Cartographer', 'The Open Ring', 'The Gatekeeper', 'The Lantern', 'The Workshop', 'The Graft', 'The Horizon', 'The Mirror', 'The Root', 'The Bridge', 'The Trial', 'The Shears', 'The Season', 'The Receipt', 'The Steward', 'The Council', 'The Hearth', 'The Return'];
const SUITS = [
  ['Roots', 'source, boundary and lineage', ['Witness', 'Lineage', 'Boundary', 'Missing Page']],
  ['Paths', 'inquiry, alternatives and navigation', ['Question', 'Fork', 'Map', 'Horizon']],
  ['Hands', 'making, testing and accountable action', ['Sketch', 'Trial', 'Join', 'Receipt']],
  ['Rings', 'lessons, dissent and revisable continuity', ['Lesson', 'Dissent', 'Season', 'Seed']]
];
export function openRingDeck() {
  const cards = MAJORS.map((name, i) => ({ slotId: `major-${String(i).padStart(2, '0')}`, name, lens: `${name.slice(4)} as an evidence-grounded working practice`, arcana: 'major' }));
  const ranks = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Seeker', 'Maker', 'Keeper', 'Steward'];
  for (const [suit, lens, origins] of SUITS) ranks.forEach((rank, i) => cards.push({ slotId: `${suit.toLowerCase()}-${String(i + 1).padStart(2, '0')}`,
    name: `${rank} of ${suit}`, lens, arcana: 'minor', suit, rank, ...(i < 4 ? { predecessorMotif: origins[i] } : {}) }));
  return cards.map(card => ({ ...card, deckVersion: DECK_VERSION, state: 'design_assignment', predecessor: 'open-ring-24-concept/2026-09-26' }));
}

export function lindenTasks() {
  const cards = openRingDeck(), tasks = [];
  for (let stage = 0; stage < 13; stage++) for (const track of LINDEN_TRACKS) {
    const [title, description, proof] = WORK[track.id][stage];
    const rank = tasks.length + 1, taskId = `LIN-${String(rank).padStart(3, '0')}`;
    const dependencies = stage ? [`LIN-${String(rank - 6).padStart(3, '0')}`] : [];
    if (stage === 0 && track.id !== 'truth') dependencies.push('LIN-001');
    tasks.push({ taskId, rank, title, description, column: 'backlog', owner: 'agent:linden',
      priority: rank <= 6 ? 'P0' : rank <= 30 ? 'P1' : 'P2', node: track.owner, epic: track.id, lane: track.label,
      tags: ['proposal', 'linden', 'open-ring-78', track.id], dependsOn: dependencies,
      acceptance: [proof, 'Respect current owner, privacy, budget and approval gates; record remaining gaps.'],
      evidenceRequirements: ['Owner artifact or source revision', 'Focused verification receipt and limitations'], tarot: cards[rank - 1] });
  }
  return tasks;
}
