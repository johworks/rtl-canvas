# Roadmap toward collaborative RTL authoring

Reordered 2026-11-15 after the AXI demo review. The next milestone is usability and authoring, not another verification engine. [PRODUCT](PRODUCT.md) defines the outcome; [EXPERIENCE](EXPERIENCE.md) defines the proposed interactions. Future milestone names below supersede the original M3–M5 ordering. No delivery dates are implied.

## Completed foundation

| Milestone | Delivered | Remaining limit |
| --- | --- | --- |
| M0 — Foundation | Private repository, product/architecture notes, fixtures | Product direction now refined by actual use |
| M1 — Shared model/editor | CLI and GUI operations, validation, immutable storage, proposal preview/apply | Authoring is technically possible but not discoverable; hierarchy renders flat |
| M2 — Real AXI demo | Bound RTL, per-interface domains, two simulators, scoped evidence, artifacts and cancellation | Execution accepts only a fixed topology/profile; formal is not run |

The small immediate UI fix makes boundary outlines match result status. It does not complete the workspace redesign below. Retain the AXI demo and its real regression as a reference, alongside new blank-project acceptance tests.

## Delivery order

```mermaid
flowchart LR
  M2[Existing demo] --> M3[M3: Clear workspace and blank-project creation]
  M3 --> M4[M4: Refine contracts and boundaries]
  M4 --> M5[M5: CLI agent proposal loop]
  M5 --> M6[M6: Execute user-authored supported designs]
  M6 --> M7[M7: Formal and deeper evidence]
  M4 --> M8[M8: Reuse, hierarchy and exchange]
```

Each milestone should yield a usable increment. M8 work can be selected when a concrete design needs it; it is not a prerequisite to sketching or the first collaboration loop.

## M3 — A clear workspace that starts from nothing

**Outcome:** a user understands where to create, select, inspect and find results without learning the storage format.

| Slice | Deliverable | Acceptance |
| --- | --- | --- |
| M3.1 Workspace organization | Contextual inspector; navigable project tree; closed-by-default Runs/Review/Diagnostics drawer | Selecting a block exposes block actions; history is available on demand and preserves selection; no permanently expanded run list |
| M3.2 Creation entry points | New/open project, blank-canvas guidance, visible Create menu and create-block form | From an empty project, create a named block with intent, save/reopen, and inspect the same object through CLI |
| M3.3 Visual language | Semantic color tokens, result legend, selection treatment, focus/keyboard support, readable scope labels | Pass/fail/stale/unrun are distinguishable by text and color; selected pass remains visibly pass; narrow layout retains all actions |
| M3.4 Evidence navigation | Selected-boundary summary, filtered run history and detail view | Locate a failure's log/waveform, inspect configuration/freshness, close history and resume editing |

**M3.1 delivered 2026-11-15:** navigable hierarchy/connections, contextual inspector, explicit Connect mode, resizable on-demand drawer, and preserved selection/form drafts. It also includes the basic boundary-filtered history portion of M3.4. Browser tests include actual simulation and narrow layouts. **M3.2 delivered:** New/Open catalog, empty canvas and example creation, explicit draft-block authoring, editable intent/questions, shared CLI operations and a versioned draft contract. Automated and browser checks cover persistence and project isolation. Avoid making the layout depend on a new UI framework unless a specific implementation limitation requires it. The acceptance is interaction quality and discoverability, not a screenshot alone.

M3.2 uses design v2 for an undecided domain plus purpose/questions; see [ADR 0004](decisions/0004-draft-intent-and-project-catalog.md). No clocks, ports or RTL are fabricated. Remaining M3 visual/accessibility refinements should follow observed usability needs; the next authoring work is M4.1/M4.2: richer readiness/requirements and native/custom interface contracts.

## M4 — Refine interface contracts and verification boundaries

**Outcome:** unfinished intent can become a precise contract through several small edits.

| Slice | Deliverable | Acceptance |
| --- | --- | --- |
| M4.1 Draft intent model | Requirements, unresolved questions and execution-readiness diagnostics; explicit format migration | Save incomplete intent; malformed references still fail; unresolved contracts never become guessed hardware |
| M4.2 Interface authoring | Native/custom definitions, roles, signal widths, clocks/resets, behavior notes and reuse/specialization choice | Create a custom interface in GUI and CLI, connect compatible endpoints, explain a mismatch and show shared-definition impact |
| M4.3 Boundary authoring | Multi-selection/region preview, explicit members and cuts, goals/environment/assumptions editing | Define unit and overlapping system scopes; moves do not alter membership; inspect testbench substitutions and missing bindings |

M3.2 already supplies versioned purpose/open-question fields and unresolved-domain diagnostics. Extend these in M4.1 rather than building a competing notes model. Existing v0/v1 projects must remain readable.

## M5 — Iterative CLI-agent collaboration and review

**Outcome:** an external agent can refine a selected design and return changes the user understands and can accept or reject.

| Slice | Deliverable | Acceptance |
| --- | --- | --- |
| M5.1 Scoped task packet | Export selected IDs, neighbors, contracts, requirements, source identities, constraints and open questions | A CLI agent has enough context to propose an interface without browser automation; task remains linked to objects |
| M5.2 Contract proposal iteration | Proposal arrival/refresh, rationale, resolved/remaining questions and user feedback record | Agent proposes interfaces and boundary goals, user requests revision, next proposal preserves IDs and rationale |
| M5.3 Graph and source review | Source patches with base hashes, graph/layout diff, touched-object links and coherent application | Preview does not change accepted files; accept applies a consistent graph/source set; reject leaves files unchanged; stale source or graph bases fail explicitly |
| M5.4 External-change handling | Safe refresh and explicit conflicts with unsaved GUI edits | CLI proposal arrival never discards manual edits; user can preserve/export their draft and retry |

Start with file-based task/proposal exchange and existing CLI mechanics. No embedded chat, agent scheduler or model-provider integration is required. Proposed task/proposal extensions need documented schemas and migration/version behavior before being implemented. Source+graph transactions need rollback/recovery rules, not two unrelated writes.

## M6 — Run what the user authored

**Outcome:** execution follows a declared supported project contract rather than an exact demo-fixture match.

| Slice | Deliverable | Acceptance |
| --- | --- | --- |
| M6.1 Explicit elaboration/run plan | Resolve declared module/source/port bindings, harness, dependencies and backend capabilities | Inspect a plan before execution; missing ports/sources and unsupported constructs are actionable; no silent fallback to demo RTL |
| M6.2 Generic supported simulation path | Launch supported user-bound sources/harnesses with immutable manifests and artifacts | A fresh custom ready/valid FIFO project runs on both supported simulators, including a deliberate failure |
| M6.3 Candidate verification | Isolated proposal snapshot, graph/source identity checks and evidence association | Test proposed RTL without modifying accepted files; accepting identical inputs preserves matching evidence; further edits stale it |
| M6.4 Evidence context | Explicit specification/configuration overlay and required-check sets | Switching configuration is visible; unrelated runs do not replace the selected claim; failed/incomplete checks prevent all-pass aggregation |

Define a narrow supported HDL/build subset first. Arbitrary imported RTL hierarchy is a separate feature. Preserve process-group cancellation, raw artifacts and distinct failure/unknown states. Generalizing the backend API must be driven by these concrete projects.

## M7 — Formal and deeper verification evidence

**Outcome:** formal assertions and cover goals are inspectable in the same workspace without being conflated with simulation.

Add a reusable FIFO harness and one actual formal adapter. Record assumptions, clocks/resets, engines and depth. Display assertion outcomes and counterexamples separately from reached/unreached-within-bound cover goals. Demonstrate a proof, a failing property and a reached cover goal; never present bounded safety as unbounded proof. Changing an assumption invalidates matching evidence. FIFO results do not imply whole-system correctness.

Then add useful measured coverage types individually, each with its denominator, exclusions and provenance. A second actual formal backend is justified by a real portability need, not by mocked adapter output.

## M8 — Reuse, hierarchy and exchange

**Outcome:** the workflow scales to designs beyond a single flat demo.

Add collapsible hierarchy and reusable components/protocol profiles, then a documented IP-XACT import/export subset. Preserve source metadata and report lossy/unsupported fields. Add one elaboration frontend for existing RTL and reconcile imported connectivity against intended structure without overwriting hand-written sources. Select these tasks based on real projects rather than attempting universal HDL parsing.

## How an agent takes a slice

Choose one slice and state the user-visible outcome, dependencies, touched areas and exact acceptance exercise before editing. Read PRODUCT, EXPERIENCE, ARCHITECTURE and STATUS. Keep semantic design, layout, tasks/proposals and run artifacts distinct. GUI actions and CLI operations must use the same validation/mutation logic.

For each slice, deliver the implementation, necessary format/API documentation, appropriate behavioral checks, and a STATUS update with what works and what remains. Preserve existing examples and execute the relevant regressions. Mark illustrative UI and mocked evidence explicitly. No milestone is complete merely because its data model exists.

The release gate is the blank-project collaboration exercise in PRODUCT: sketch → refine interface/boundary with a CLI agent → review → bind/run real RTL → diagnose/fix → retain correct evidence identity. Do not substitute “the shipped AXI demo still opens” for that gate.
