# Product direction: a shared RTL design workspace

Updated 2026-11-15 following hands-on feedback. This document defines the target experience; it does not describe features as shipped. [STATUS](STATUS.md) records what works, [EXPERIENCE](EXPERIENCE.md) describes the proposed editor, and [ROADMAP](ROADMAP.md) breaks the work into reviewable increments.

## What we are building

RTL Canvas should let a person and an agent develop hardware together, from an incomplete sketch through interface contracts, RTL and verification. The canvas is a place to author and reason about a design, not just an illustration produced after implementation. The CLI is an equally capable client of the same project model.

The first useful release must support this sentence:

> I can sketch a subsystem, explain what I need, refine its interfaces and test boundaries with an agent, review the proposed changes, and see which parts have actually been checked.

Vivado block designs are a reference for bundled interfaces and structural visibility. Our priorities are lightweight local operation, ordinary source files, inspectable changes, and interchangeable verification tools. A design may contain both hand-written RTL and unfinished intent.

## What the demo taught us

The AXI master → CDC → RAM demo established graph persistence, RTL bindings and real simulation on two tools. It also exposed the next problem: a visitor can inspect the example more easily than they can create something of their own.

| Current friction | Required experience |
| --- | --- |
| Creation is hidden behind a component library and JSON operations | A visible **Create** action supports a new block, interface, connection and verification boundary |
| The inspector mixes editing, all run history and global operations | Selection determines the inspector; history and proposal review open separately |
| Colors identify scope kind more strongly than outcome | Boundary outlines communicate result state; text identifies simulation, proof or cover |
| New concepts require premature implementation details | Draft intent is saved explicitly, with unresolved questions visible |
| A fixed demo is the only executable hardware graph | User-authored supported designs can bind sources, resolve a run plan, and execute |
| Agent proposals mainly describe graph/layout mutations | A review ties requirements, graph changes, source patches and verification evidence together |

## The primary workflow

Start with a blank project or an example. Draw a block called “CDC buffer” and write its purpose. It can exist without ports or RTL. Add two candidate interfaces and clock domains. Mark unresolved decisions such as depth, protocol profile and coordinated reset behavior.

Select the block and choose **Prepare agent task**. The task includes its stable ID, neighboring connections, current contract, requirements, open questions and selected verification goals. A CLI agent proposes interface choices, identifies ambiguities and suggests verification boundaries. The user reviews that proposal in context, edits it, or asks for another iteration. Accepting an interface proposal does not require accepting an implementation.

Once enough is agreed, the agent proposes RTL, harnesses and graph bindings. The user reviews source changes alongside the affected blocks. Verification runs against the exact candidate snapshot, and applying the proposal checks both graph revisions and source hashes. After acceptance, the GUI shows the accepted design and the evidence that actually matches it. Editing the reset contract later makes dependent evidence stale.

```mermaid
flowchart LR
  Sketch[Sketch blocks and intent] --> Contract[Refine interfaces and requirements]
  Contract --> Scope[Define test and formal boundaries]
  Scope --> Task[Prepare scoped task for CLI agent]
  Task --> Proposal[Agent returns proposal and open questions]
  Proposal --> Review[Review graph, contracts and sources in GUI]
  Review -->|Revise or clarify| Contract
  Review -->|Test candidate| Check[Run against candidate snapshot]
  Check --> Review
  Review -->|Accept coherent change| Accepted[Accepted design and matching evidence]
  Accepted -->|Next iteration| Sketch
```

Not every iteration produces code. A successful iteration may settle an interface, capture a reset assumption, introduce a test goal, or reject a design alternative.

## Keep the concepts distinct

| Concept | What it means | Example |
| --- | --- | --- |
| Block definition / instance | Reusable contract / placement of that contract in a design | FIFO component / `rx_buffer` instance |
| Interface | Bundled signals, roles, parameters and behavioral contract | Ready/valid stream, AXI target, custom request/response |
| Connection | Intended relationship between endpoints | Producer output to FIFO input |
| Requirement / open question | Expected behavior / explicitly unresolved decision | Preserve order / decide reset flush policy |
| Verification boundary | A selected DUT member set and its external cuts | FIFO alone, or master + bridge + RAM |
| Verification specification | Harness, stimuli, checks, assumptions and configuration | Backpressure test; ordering property under clock assumptions |
| Implementation binding | Relationship between contract and actual source | Module, files, parameters and physical port mappings |
| Task / proposal | Scoped work request / reviewable suggested change | Add a second clock domain and update tests |
| Evidence | Observation about a specific immutable input and configuration | Simulation pass at seed 73; bounded check at depth 40 |

A boundary is not a hierarchy container and its rectangle does not define membership. Users may drag a region to select candidate members, but confirm an explicit membership set. Overlapping boundaries are useful. Hierarchy groups hardware; boundaries group verification scope.

## Drafts must be useful without being misleading

A sketch can be saved with no implementation and unresolved contracts. Missing decisions are first-class work items, not fake parameter values or invented RTL. Structural corruption (duplicate IDs, dangling references) remains an error. Incomplete intent is separately reported as an unresolved decision or an execution blocker.

Interface refinement must include direction/role, payload widths, optional signals, clocks/resets and behavioral expectations such as ordering, backpressure and reset effects. A reusable library should provide native profiles and custom interfaces first. IP-XACT will exchange supported metadata later; it is not a prerequisite for sketching.

Implementation readiness and verification status are independent. A block can have complete RTL and no tests, or a complete contract and no RTL. A passing unit boundary does not certify the whole block for every environment.

```mermaid
flowchart TB
  Intent[Intent and requirements] --> Contract[Interface contract]
  Contract --> Binding[RTL and harness bindings]
  Contract --> Checks[Verification specifications]
  Binding --> Snapshot[Resolved immutable run inputs]
  Checks --> Snapshot
  Snapshot --> Evidence[Typed results and artifacts]
  Intent -. stable object IDs .-> Task[Task and proposal]
  Contract -.-> Task
  Binding -.-> Task
  Evidence -. informs next change .-> Task
```

## Human and agent collaboration

**Confirmed direction: CLI agents first, review in the GUI.** No embedded chat or particular model provider is required for the first useful release. A user can take a task packet to their preferred coding agent; the agent uses project commands and returns a proposal. The GUI can refresh external changes without losing local edits. Conflicts are explicit.

A task packet needs the base design/source identities, selected objects and context, desired outcome, allowed scope, open questions, constraints, and acceptance checks. It must let an agent ask for clarification or return a partial contract proposal without pretending work is complete. Discussion and decisions should remain linked to task/object IDs; a future chat panel can consume that same record.

A proposal needs rationale, graph operations, separately reviewable layout, source patches with base hashes, resolved questions and remaining gaps, plus requested checks and any candidate evidence. Accept coherent transactions, not arbitrary individual hunks that leave graph bindings inconsistent. Reject stale bases and offer explicit revision/rebase work. Preview must not mutate the accepted project or execute code.

```mermaid
sequenceDiagram
  actor User
  participant GUI
  participant Project as Shared project and operation API
  participant Agent as CLI agent
  participant Runner
  User->>GUI: Sketch block and select task scope
  GUI->>Project: Save intent and export task packet
  Agent->>Project: Inspect task, interfaces and sources
  Agent->>Project: Submit contract/source proposal
  GUI->>Project: Load proposal against its base
  GUI-->>User: Graph, contract and source diff; open questions
  User->>GUI: Request revision or test candidate
  GUI->>Runner: Execute explicit check on candidate snapshot
  Runner->>Project: Append evidence for that snapshot
  User->>GUI: Accept coherent proposal
  GUI->>Project: Check graph and source bases; apply transaction
```

These are proposed capabilities, not a claim that candidate execution or source-patch transactions already exist. Today proposals cover graph/layout changes, and execution supports only the fixed AXI demo.

## What counts as usable

The first usability acceptance exercise starts from **an empty project**, not from editing a prebuilt fixture:

1. Create a named block with intent and one unresolved design question, save, close and reopen.
2. Define a custom interface, instantiate it twice and connect endpoints with useful compatibility feedback.
3. Select members and create a test boundary; explain what is inside, what the harness replaces and what is assumed.
4. Export a scoped task, use a CLI agent to refine the interface, and review its proposal visually.
5. Accept a contract change; reject a second proposal without changing the project. Recover visibly from a stale proposal.
6. Bind real RTL and a test harness within a documented supported subset, review the resolved run plan, and run it.
7. Find a failed check and its log/trace from the selected boundary. Fix it, rerun, and see a current green outline.
8. Move the block without invalidating results; change its contract and see stale evidence with a reason.

Run this exercise with a small custom ready/valid FIFO as well as the AXI example. That demonstrates authoring and portability without requiring a universal HDL frontend.

## Priorities and open decisions

Next: editor clarity and creation, then contract/boundary refinement, then the CLI-agent review loop and user-defined execution. Formal tooling remains important, but adding another engine alone does not make the authoring workflow usable. The roadmap is reordered accordingly.

Proposed defaults still to validate through use: exact panel widths and terminology; how much source editing belongs in the app; whether task discussion is stored as structured notes or an event stream; and how users choose a verification configuration for the canvas overlay. Start with explicit scope and configuration, then generalize from observed needs.

Out of scope for this next cycle: hosted collaboration, an agent scheduler, marketplace, full HDL IDE, vendor implementation flows, universal RTL import and complete IP-XACT round trips. Local files, Git and external editors remain normal parts of the workflow.
