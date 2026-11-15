# Proposed editor experience

Product/design specification, 2026-11-15. The workspace below is a target wireframe, not a screenshot or an implemented redesign. Its workflow follows [PRODUCT](PRODUCT.md); delivery is split into [ROADMAP](ROADMAP.md) milestones.

M3.1 now implements the workspace organization: Design/Library/Checks navigation, contextual selection inspector, explicit Connect mode, and an on-demand Runs/Review/Diagnostics drawer with boundary-filtered history. Selection and temporary form fields survive panel switches and run completion. M3.2 now also supplies New/Open, a blank-canvas prompt, Create block with purpose/questions, and intent editing. Full interface authoring, richer inspector tabs and agent tasks shown below remain planned. See [USAGE](USAGE.md) for current controls.

## One primary workspace

The canvas should occupy most of the screen. The left navigator answers “what exists?”, the right inspector answers “what have I selected?”, and an on-demand bottom drawer answers “what changed or ran?”. The global toolbar makes creation obvious. Run history should never crowd out block authoring.

![Proposed workspace with navigator, central canvas, contextual inspector and collapsed activity drawer](diagrams/workspace.svg)

| Area | Default content | Opens when needed |
| --- | --- | --- |
| Project bar | Project name, saved/pending state, **Create**, search/commands | New/open project, import, settings |
| Navigator | Design hierarchy with compact block/boundary counts | Library and verification tabs; filter/search |
| Canvas toolbar | Breadcrumb, select/connect/boundary tools, fit, overlay selector | Layout options and view settings |
| Canvas | Blocks, bundled ports, readable connections and chosen boundaries | Hierarchy expansion, connection/channel detail |
| Inspector | Selection title, intent, readiness and relevant actions | Contract, implementation, checks, tasks tabs |
| Activity drawer (closed initially) | Compact indicator of running work or pending proposals | Runs, proposal review, diagnostics; resize/close controls |

On smaller screens, collapse side panels into explicit buttons and show one at a time. Preserve selection and edits when switching panels. Drawers must not cover the only way to save or return to the canvas.

## Creation and progressive detail

The empty canvas offers **Create block**, **Open example**, and later **Import RTL**. The first block form asks for a name and optional purpose. “Define interfaces” and “Prepare agent task” are the next visible actions. A user does not need to know about component definitions, port maps or harness paths to begin.

**Create** exposes Block, Interface definition, Connection and Verification boundary. Creating a block defaults to a new reusable definition plus its first instance; using a library block is a separate clear choice. Editing an interface contract distinguishes changing all uses of a definition from creating a specialized copy. Show affected instances before applying a shared change.

A draft interface can record its purpose before selecting an existing protocol profile or defining signals. Contract editing progressively exposes roles, widths, channels, clock/reset association and behavioral requirements. “Unknown” is explicit and blocks only operations that require that decision. Invalid connections explain the mismatch and offer a route to edit either contract; never insert an implicit CDC or width adapter.

Boundary creation starts from a multi-selection or region selection. Preview the resulting member list and cut connections, then name it and choose its check kind. The inspector records environment models, goals and assumptions. Renaming or moving blocks must not silently change membership. Empty drafts are allowed; running requires a resolvable specification.

## Selection drives the inspector

| Selection | First information | Primary actions |
| --- | --- | --- |
| Nothing | Project intent and unresolved work | Create block; open task/proposal |
| Block | Purpose, implementation readiness, interfaces | Edit contract; prepare task; inspect sources |
| Interface / connection | Both endpoint contracts and compatibility | Refine interface; connect/disconnect; inspect signals |
| Boundary | DUT members, cut endpoints, checks, assumptions, current result | Edit scope; configure/run; inspect result |
| Proposal overlay | Rationale, affected objects, open questions | Compare; request revision; test candidate; accept/reject |

Do not place global connection forms or every run below all of these views. Selection and inspector must stay synchronized when navigating by canvas, tree or CLI-originated proposal.

## Verification presentation

Use calm neutral block surfaces, restrained clock-domain labels and consistent spacing. Reserve result colors for verification; use a separate blue selection outline/handles or increased stroke weight, not “green means selected”. Protocol kind and verification kind use text/icons rather than competing color palettes. Color is always paired with text, and pending/stale states also use line pattern.

| State | Proposed appearance | Meaning |
| --- | --- | --- |
| Current simulation pass | Green solid boundary, “SIM · PASS” | Selected test/configuration passed on matching inputs |
| Simulation fail / counterexample | Red solid boundary with typed label | A check failed; open the specific evidence |
| Execution error | Red dashed boundary, “TOOL ERROR” | Tool execution failed; no correctness verdict |
| Stale | Amber dashed boundary, “STALE” | Historical result does not match current inputs |
| Running | Blue dashed boundary, “RUNNING” | Work is in progress, no verdict yet |
| Not run / cancelled / timeout / unsupported / unknown | Neutral dashed boundary with exact state label | No current conclusive result; these remain separate states |
| Formal bounded / proven / cover | Separate typed labels and property views | Bounded pass is not proof; cover reachability is not safety |

For formal, keep distinct assertion and cover overlays. A green “PROVEN” assertion and a reached cover goal carry different labels, assumptions and detail; a generic all-green boundary must not blend the two. Display depth for bounded results and witnesses/counterexamples where applicable. Do not invent aggregate coverage percentages.

**Immediate prototype behavior:** the boundary outline now follows the latest recorded boundary result, matching its badge, and semantic previews turn it amber. Selection increases stroke weight. The label includes verification kind. This fixes the immediate color mismatch; it is not the full overlay design.

**Target behavior:** the user chooses a specification/configuration (backend, parameters, seed policy, assumptions) for the overlay. A later run under another configuration must not silently replace that context. Show “2/3 required checks passed; 1 not run” when aggregating an explicitly defined set; green requires all required checks to be current and pass. Execution failure after a pass stays visible. Historical passes remain discoverable without suggesting the newest run succeeded. Source-current evidence with an unchecked tool environment carries a visible qualifier.

## Runs are detail, not navigation

Selecting a boundary shows one compact result summary and **View result / History**. **History** opens the drawer filtered to that boundary and current specification; a visible filter switches to all project runs. Runs have stable IDs, timestamps, configuration and freshness reasons. Expand one run for tests/properties, assumptions, logs, waveform/trace and exact input provenance.

Starting a run opens its progress view without losing canvas selection. Closing the drawer does not cancel it. Completion updates the boundary summary; a click opens failures. Cancellation, errors and partial artifacts remain inspectable. Keep history accessible and searchable rather than deleting it to reduce clutter.

## Collaborating with an external agent

Select objects → **Prepare agent task** → enter intended change and constraints → export task packet / copy CLI command. Show the exported revision and open questions. These controls must work without an installed model client. The agent returns a proposal; the user opens it through the GUI or the GUI notices its arrival.

Review has tabs for **Summary**, **Design**, **Sources** and **Checks**. On the canvas, proposed additions/removals/changes use explicit markers and a dedicated review legend. Evidence colors should not be mistaken for diff colors. Layout has its own review toggle. A proposal that only settles an interface is a valid result.

The user can reject, accept a coherent proposal, or record feedback for the next iteration. Unsaved manual edits and external changes produce an explicit conflict state; refreshing must not discard work. Future in-app conversation belongs to this task context, not to a separate source of truth.

## Usability checks for each increment

Validate on a fresh project as well as on the demo, at desktop and narrow widths. Ask whether a user can locate creation, identify selection, explain a boundary status, find a failure and return to their design without losing edits. Use keyboard focus, meaningful labels, adequate text contrast and non-color status cues. Avoid overlapping scope labels and wires through block interiors; allow inactive boundaries to be hidden or dimmed.

The full blank-project acceptance exercise is in [PRODUCT](PRODUCT.md). Visual polish alone does not pass it: the actions must use the same validated project operations available to CLI agents.
