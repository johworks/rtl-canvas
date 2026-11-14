# Product brief

## Intended experience

Vivado block designs are the interaction reference: blocks, bundled interfaces, hierarchy, and visible connections. RTL Canvas adds explicit verification scope and an agent-oriented representation, without tying projects to a vendor toolchain.

A user can sketch an unimplemented subsystem, define contracts at its interfaces, and assign an agent an implementation task. An agent can propose a design or layout, attach a rationale, and show its changes in the same canvas. Existing RTL can be bound to blocks without first rewriting it into generated code.

## Core workflows

1. **Sketch to implementation:** create blocks and interface instances; connect compatible endpoints; attach requirements and verification boundaries; ask an agent to propose RTL and tests; review graph and source diffs together; run selected checks and inspect evidence.
2. **Existing RTL to understanding:** import an elaborated hierarchy through a frontend adapter, bind stable IDs to module instances and source locations, group a view, and overlay available tests and formal properties. Import may report unresolved or unsupported constructs; it must not silently invent connectivity.
3. **Verification as visible scope:** select a test or formal boundary, see the enclosed instance set, crossing connections, harness, stimulus, assumptions, properties, results, and artifacts. Boundaries may overlap and cross hierarchy; they are not only nested rectangles.
4. **Change review:** highlight added, changed, and removed objects plus agent/task provenance. Show which results became stale. Layout-only changes remain separately reviewable.
5. **Tool substitution:** select another compatible backend without rewriting design structure or boundary membership. Tool-specific configuration and unsupported features remain visible.

## MVP scope

One local project, one user at a time, a small explicit hierarchy, parameterized bundled interfaces, deterministic file persistence, an editable canvas, a CLI, visible verification boundaries, and an inspectable proposal diff. No simulator installation is needed to view or edit a design.

Begin with a custom ready/valid streaming interface. Add an explicit AXI4-Stream subset and AXI4/AXI4-Lite profiles later with documented optional signals and parameter constraints. A matching protocol name alone does not establish compatibility.

## Deferred scope

Vendor implementation flows, physical placement/routing, a complete HDL IDE, arbitrary RTL behavioral synthesis from diagrams, universal HDL parsing, full IP-XACT round trips, collaborative cloud editing, a marketplace, and autonomous long-running agent orchestration are outside the first milestone.

## Open product decisions

- Which initial project should drive real adoption: a stream datapath, AXI peripheral, or existing subsystem?
- How much hierarchy and RTL import is necessary before the editor is useful?
- Should the first implementation use a Python core/CLI with a local API, or a TypeScript core shared directly with a browser UI? Select through a small spike, not an implicit commitment in the prototype format.
- Which coverage metrics matter first: named test outcomes, simulation code coverage, functional bins, formal cover goals, or property proof accounting?
- Local browser UI first is proposed; desktop packaging and editor integration remain optional.
