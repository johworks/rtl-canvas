# Roadmap and backlog

Each milestone should leave a usable increment. Issue-sized tasks below can be copied into GitHub after the repository is available. No dates or completion estimates are implied.

## M0 — Project foundation (this session)

- [x] Capture user workflows, architecture, constraints, and unresolved choices.
- [x] Include a small illustrative design, layout, and verification scope.
- [x] Document milestone acceptance criteria and next-session entry point.
- [x] Create private GitHub repository and push the initial commit.

## M1 — Shared graph and editable canvas (initial slice completed)

Implemented and locally verified on 2026-11-14. See [usage](USAGE.md) for commands and explicit v0 limits, and [ADR 0002](decisions/0002-shared-core-and-storage.md) for stack/storage decisions. Hierarchy is validated but rendered flat; Arrange is a simple grid. The stream fixture still has no executable harness; its evidence remains not run.

1. **Choose implementation stack through a narrow spike.** Compare Python-core/local-API and TypeScript-core options on packaging, headless use, validation reuse, and EDA integration. Record a decision. Avoid a large UI framework evaluation.
2. **Define v0 schema and semantic validation.** Components/instances, protocol definitions/interface instances, connections, clock/reset domains, verification boundaries, and separate views. Reject duplicate IDs, broken references, incompatible interface parameters, and invalid boundary membership. Mark unresolved intent explicitly.
3. **Implement headless inspect, validate, diff, and apply.** Proposed command shape: `rtlcanvas validate <project> --json`, `inspect`, `diff`, `apply`. Document diagnostics and exit codes. Include base-revision checking, atomic writes, deterministic output, and preservation of stable IDs.
4. **Implement local GUI using the same core.** Load/save, pan/zoom, add/connect/rename blocks, manually arrange them, inspect interfaces, select overlapping verification boundaries, and display missing evidence as not run. Save layout separately.
5. **Render proposals.** Show graph changes and a proposed layout with author/task metadata. Apply through the shared operation layer. Manual layout remains available after automatic layout.

Acceptance: create the example through CLI, open it in GUI, edit one connection and move one block, save/reload, and inspect the change through CLI. A layout-only change produces no semantic diff. Invalid edits are reported consistently in both clients. A stale proposal is rejected. All verification badges still say not run. No EDA tools are required.

## M2 — AXI master → CDC bridge → AXI memory (fixed-demo slice implemented)

The version 1 graph, bound RTL, both simulator adapters, run snapshots/artifacts, cancellation/timeouts, and GUI evidence are implemented. The 16-scenario regression exercises both backends and expected fault failures. General hardware elaboration remains deferred; this adapter rejects unsupported graph edits.

The user-selected demo is an AXI master, buffered clock-domain crossing, and AXI RAM. See the [demo specification](../examples/axi-memory/README.md) for the initial burst profile, verification boundaries, and staged acceptance criteria. The stream example remains a small core regression fixture.

1. Extend interface clock/reset bindings and add a native AXI profile so the CDC bridge can be represented without bypassing domain validation. Add a loadable AXI demo fixture, then bind its real modules and harnesses to source/port mappings and elaboration parameters.
2. Define capability discovery, immutable run manifests, cancellation/timeouts, artifact retention, and typed result envelopes.
3. Implement one simulator adapter and real AXI RAM/master tests, then CDC transport and end-to-end memory tests. Cover burst transfers, independent channel backpressure, clock ratios, strobes, and coordinated reset. Candidate tools already appear in the sibling sv-tooling-lab workspace; reuse no files or dependencies implicitly.
4. Implement a second simulator adapter for the same supported test contract. Explain differences in supported constructs and metrics.
5. Overlay real results and artifacts; invalidate them when RTL, parameters, harness, or assumptions change.

Acceptance: the same design and verification boundary run against two simulator backends. Include a deliberate RTL failure, unavailable tool, timeout, and stale-result scenario. Both real passing and failing runs map back to stable boundary IDs. Layout edits preserve evidence freshness.

## M3 — Formal evidence

1. Add a formal harness for the demo's reusable asynchronous FIFO and a first adapter (SBY is a candidate). Make clock/reset and fairness assumptions explicit; FIFO results do not imply whole-system correctness.
2. Display individual assertions, assumptions, cover goals, depth, engine settings, and traces.
3. Preserve distinctions among bounded pass, proof, counterexample, unknown, cover reached, and not reached within bound.
4. Add adapter conformance fixtures and a backend-neutral capability contract. Evaluate a second actual formal tool separately.

Acceptance: demonstrate a proven property, a failing property with counterexample, and a reached cover goal. An inconclusive bounded result must not appear as a proof or an unreachable cover goal. Changing an assumption makes previous evidence stale.

## M4 — Interface library and IP-XACT exchange

1. Implement a documented import/export subset with selected schema versions.
2. Build on M2's native AXI4 demo profile; add IP-XACT exchange fixtures for it, a custom interface, and AXI4-Stream/AXI4-Lite profiles as justified by real projects.
3. Validate roles, widths, optional signals, clock/reset associations, and port maps.
4. Retain original metadata and report unsupported extensions or lossy export.

Acceptance: import a supported component/interface fixture, connect compatible instances, reject a known mismatch, export/reimport the supported subset, and report unsupported constructs explicitly. Protocol behavioral checks remain separate from metadata validation.

## M5 — Agent implementation loop and existing RTL

1. Associate tasks and requirements with selected subgraphs and verification specifications.
2. Accept a proposal containing graph operations, source patches, rationale, and verification requests.
3. Review/apply that proposal, run checks, and render changed objects and evidence.
4. Add one elaboration frontend adapter and reconciliation against an existing RTL hierarchy.

Acceptance: a user sketch leads to an agent implementation with reviewable source and graph changes, real verification evidence, and visible remaining gaps. Imported hierarchy drift is reported without overwriting user sources.

## Later

Hierarchical automatic layout, scoped result invalidation, additional formal tools, waveform integration, richer protocol contracts, CDC/RDC tooling, editor integration, packaging, and optional collaboration. Promote features only when a concrete workflow needs them.
