# Architecture proposal

This document describes the intended architecture. The first shared-model/editor slice is implemented; see [usage](USAGE.md) for actual v0 support and [status](STATUS.md) for validation. The fixed AXI demo now has RTL bindings, simulation execution and evidence; broader elaboration, formal and IP-XACT exchange below remain proposals.

The [product direction](PRODUCT.md) and [editor experience](EXPERIENCE.md) define the next priority: collaborative authoring from incomplete intent, with CLI agents and GUI review. Design v2 now stores draft purpose/open questions and undecided domains; [ADR 0004](decisions/0004-draft-intent-and-project-catalog.md) describes it and the per-tab project catalog. Task records, typed requirements, graph/source transactions and candidate execution described there remain proposed extensions. They require explicit schemas and migrations; the current format does not yet support those workflow features. Tasks/proposals are workflow records that refer to design/source identities, not verification evidence or a second copy of the design.

## Shared model and operations

```mermaid
flowchart TB
  Human[Human] --> GUI[Local GUI]
  Agent[Agent or script] --> CLI[CLI / JSON API]
  GUI --> Core[Shared model, operations, validation]
  CLI --> Core
  Core --> Design[Semantic design files]
  Core --> Views[Layout files]
  Core --> Proposals[Change proposals]
  Core --> Bindings[RTL bindings and frontend adapters]
  Core --> Runner[Run orchestration]
  Runner --> Sim[Simulation adapters]
  Runner --> Formal[Formal adapters]
  Sim --> Evidence[Immutable evidence and raw artifacts]
  Formal --> Evidence
  Evidence --> GUI
  Core --> Exchange[IP-XACT import/export adapter]
```

The core owns types, reference resolution, validation, semantic diffs, and transactional edits. GUI and CLI invoke the same operations. CLI inspection and validation must work without a browser or an EDA installation. An agent is an ordinary client; no particular model provider is required.

## Three persisted layers

| Layer | Contents | Change effect |
| --- | --- | --- |
| Design | Definitions, instances, parameters, ports, interface instances, connections, clock/reset domains, requirements, RTL bindings, verification specifications | Changes design or verification identity |
| Views | Coordinates, routing hints, expanded groups, selected overlays, viewport | Changes presentation only |
| Evidence | Run manifests, tool versions, source digests, assumptions, normalized results, logs, waveforms, traces | Adds historical observations; never rewrites design intent |

Use versioned JSON initially as a proposed interchange format. Assign explicit persistent IDs rather than using display names or hierarchy paths as identity. Keep files small and ordering deterministic. Evidence references IDs and a content identity, not only the Git commit: dirty worktrees and external sources must be represented.

## Design semantics

Distinguish reusable component definitions from instances and interface definitions from interface instances. An instance may reference unimplemented intent, external hand-written RTL, or project-generated RTL. Bindings identify module, source files, parameters, logical-to-physical port maps, and elaboration context (top, defines, include directories, and language frontend/version).

Hierarchy supplies containment; connections supply connectivity. Interfaces contain logical signals, directions relative to a role, parameterized widths, optional members, and protocol metadata. Validation checks resolved widths, role compatibility, required members, driver rules, references, and clock/reset associations. Record unresolved symbolic parameters explicitly. Cross-domain links require an explicit crossing policy or bridge; metadata validation alone cannot establish CDC safety.

Keep imported elaborated connectivity distinct from intended connectivity. An explicit reconciliation operation reports drift between them. Never continuously overwrite hand-written RTL from a diagram. Initial code generation, when added, owns only declared wrapper/stub outputs and refuses conflicting edits.

## Verification boundaries

A boundary has a stable ID and a set of selected design instances, plus a declared selection policy for descendants. Its visible outline is computed from membership, not inferred from node coordinates. Boundaries can overlap or span hierarchy; selecting one isolates its membership and boundary cuts.

A verification specification records its boundary, harness, DUT binding, environment/driver/monitor roles, clocks, reset sequence, assumptions, properties or test cases, configuration, and required backend capabilities. Crossing connections identify where the environment replaces the wider design. Display assumptions and constraints alongside results.

Evidence distinguishes simulation test outcomes, code coverage, functional coverage, formal cover reachability, bounded safety checks, unbounded proofs, and vacuity diagnostics when supported. Do not reduce these to one green percentage. A cover goal not reached within a depth is not automatically unreachable; a bounded safety pass is not an unbounded proof. Coverage always carries metric kind, denominator, exclusions, source revision, and tool provenance.

Freshness is separate from execution and outcome. Evidence can be complete yet stale. Initially invalidate conservatively on any semantic design, RTL source, harness, constraint, dependency, or tool-configuration change. Layout changes do not invalidate. Refine dependency-based invalidation only when it can be validated. Historical results remain inspectable.

## Backend contract

Adapters advertise their ID, version, supported HDL/frontend combinations, run kinds, coverage types, artifacts, cancellation behavior, and tool-specific options. A run request contains an immutable resolved input manifest and a requested verification specification. Capability checks happen before execution.

Proposed lifecycle: `probe -> plan -> execute -> collect -> normalize`. Planning produces an inspectable executable/argument list, working directory, environment allowlist, input digests, resource limits, and artifact paths. Support timeout and cancellation, and retain partial outputs. Cache identity includes tools and all resolved inputs. Never infer a successful proof from process exit code alone.

A result envelope records schema version, run ID, target IDs, input fingerprint, backend/version, timestamps, execution status, typed findings, and artifact references. Execution status includes queued/running/completed/error/timeout/cancelled/unsupported. Finding outcomes depend on kind: simulation pass/fail, bounded pass/counterexample/unknown, proof proven/counterexample/unknown, and cover reached/not-reached-within-bound/unknown. Preserve original backend status and diagnostics.

The fixed AXI example already runs on two actual simulators. Generalize execution through a second, user-authored supported design and an inspectable run plan. Formal integration follows the authoring/review loop in the reordered roadmap. A second formal backend is a later integration milestone; fake adapters validate orchestration only and cannot demonstrate real tool compatibility.

## IP-XACT boundary

Use IP-XACT as an import/export and identity layer for reusable component and interface metadata. Keep the interactive model independent of XML and retain original documents plus extension data. Declare supported standard versions and subsets. Report unsupported or lossy translations; do not promise full round-trip fidelity.

IP-XACT metadata does not establish behavioral protocol compliance. Associate executable monitors/assertions with interface profiles separately. Start with a custom protocol; add AXI profiles with explicit versions, optional channels/signals, parameters, and rights to distribute source definitions.

## Agent proposals and review

A proposal identifies its base semantic revision, task/author metadata, operations, rationale, touched object IDs, source patches, optional layout, and requested verification. Validate a proposal before applying it atomically. Reject stale preconditions and expose conflicts; never silently replace simultaneous user edits. Reapplying the same proposal must not duplicate objects.

Render proposed additions/removals/changes over the base view and link blocks to source diffs and evidence. Provenance is descriptive, not proof of correctness. Integration with an agent runtime comes after a reliable CLI and file contract.

## Execution boundary

Opening, importing, or rendering a project does not execute its commands. Execution is a separate explicit user/CLI action. Paths and artifacts stay within declared project/run roots; disable XML external entity/network resolution in importers. Run tools with argument arrays and isolated run directories. This is a local application, not a sandbox for untrusted RTL or executables.

## References

- [Accellera IP-XACT 2022 user guide](https://www.accellera.org/images/downloads/standards/ip-xact/IPXACT-2022_user_guide.pdf): component, bus, and abstraction metadata inform the proposed exchange boundary.
- [SBY reference](https://symbiyosys.readthedocs.io/en/stable/reference.html): distinct bmc, prove, and cover modes inform the proposed typed evidence model.
