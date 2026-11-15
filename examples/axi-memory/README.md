# AXI memory demo specification

Status: selected next demo; specification only. No AXI RTL, executable fixture, or verification evidence is implemented here yet. The stream-pipeline fixture remains the runnable editor example until the model can represent this design honestly.

## Target design

```mermaid
flowchart LR
  subgraph A[Master clock domain]
    M[AXI traffic generator]
  end
  C[AXI CDC bridge\nfive asynchronous channel FIFOs]
  subgraph B[Memory clock domain]
    R[AXI RAM target]
  end
  M -->|AW / W / AR| C
  C -->|B / R| M
  C -->|AW / W / AR| R
  R -->|B / R| C
```

The final demo has an RTL master traffic generator, a buffered AXI clock-domain bridge, and an RTL RAM target. A testbench master/memory model may substitute at a verification boundary for unit tests; those models must be visibly identified as testbench components rather than presented as implemented hardware.

The bridge supplies the FIFO stage. There is no separate synchronous FIFO in the first design. Its internal AW, W, and AR channels travel toward memory; B and R return toward the master. Eventually the canvas should expand this block into its five channel FIFOs and show per-channel evidence.

## Initial operating profile

These are proposed demo defaults, not an assertion of full AXI4 feature support:

| Setting | First slice |
| --- | --- |
| Protocol | AXI4 memory mapped; restricted burst profile |
| Address/data/ID widths | 16 / 32 / 4 bits |
| Memory region | 4 KiB at address 0; out-of-range requests return an error |
| Transactions | Read and write, aligned full-width INCR bursts, 1–16 beats |
| Byte strobes | Supported; check untouched bytes against the scoreboard |
| IDs / concurrency | Initially ID 0, at most one read and one write transaction outstanding; add multiple IDs/outstanding operations after baseline |
| CDC buffering | Initial depth 4 per channel, subject to chosen implementation's constraints |
| Clocks | Independently driven; initial periods 10 ns and 14 ns, plus faster/slower destination and varied phase tests |
| Reset | Coordinated reset request to both sides, release synchronized in each domain; no independent live-side reset support initially |

All required signals for the chosen AXI profile must be present or explicitly tied off. Define sideband defaults and supported values in the interface contract. FIXED/WRAP bursts, narrow/unaligned transfers, exclusives, and unrestricted reordering are outside the initial operating profile. The harness must detect unsupported traffic; do not silently truncate requests or claim complete AXI4 compliance. Valid generated bursts must respect AXI boundary rules.

Reset clears protocol state, not necessarily RAM contents. A reset during traffic aborts the current test epoch: outstanding requests cannot be assumed completed or rolled back. Reinitialize the tested memory region before checking a fresh epoch. Coordinated reset behavior must be checked against the selected bridge implementation. Independent resets require a separate design/protocol decision.

## Canvas and model changes needed first

The current v0 model gives each instance one clock domain and rejects cross-domain links. It cannot describe the bridge faithfully.

1. Add explicit per-interface clock/reset domain bindings, retaining a documented default for existing single-domain instances. Record the schema evolution/migration policy.
2. Represent the bridge's internal crossing explicitly. External links remain same-domain: master to bridge target port in domain A; bridge initiator port to RAM in domain B. Do not disable clock compatibility checks globally.
3. Add an AXI interface profile with logical channels and signal directions. Initiator/target labels describe the bundled interface; responses flow in the opposite direction to requests. Metadata compatibility does not establish protocol compliance.
4. Bind component instances to actual RTL modules, ports, parameters, and source files; distinguish RTL implementations from testbench models and unimplemented intent.
5. Render domain labels, channel details, and verification scopes. Clock-crossing declarations are design intent, not a CDC signoff result.

A full IP-XACT importer is not a prerequisite. Keep the native profile compatible with a later import/export adapter and document its parameter constraints.

## Visible verification boundaries

| Boundary | DUT scope | Initial checks |
| --- | --- | --- |
| `ram_unit` | AXI RAM | Read/write bursts, strobes, response timing, independent AW/W timing, out-of-range errors |
| `master_unit` | RTL traffic generator | Requests against an independent memory model, response handling, backpressure |
| `cdc_transport` | AXI CDC bridge | Channel preservation and ordering, pressure on each channel, clock ratio/phase variation, coordinated reset |
| `memory_system` | Master + CDC + RAM | End-to-end memory scoreboard, bursts and concurrency, reproducible seeds, timeout detection |
| `fifo_formal` (later) | One reusable async FIFO implementation | No overflow/underflow, data ordering/preservation, pointer invariants under explicit clock/reset assumptions |

Simulation tests and future formal results remain separate. Testing different clock ratios does not prove freedom from metastability or satisfy physical CDC constraints. FIFO proofs do not automatically prove the entire AXI bridge; end-to-end liveness also needs fairness assumptions about clocks and backpressure.

Capture test ID, seed, clock periods/phase, reset scenario, parameters, tool/version, complete input digest, logs, and waveform artifacts. Functional goals include each burst length tested, partial strobes, stalls on all five channels, FIFO full/empty transitions, and reset/recovery. Store named goals and their actual observations; do not manufacture a coverage percentage.

## Implementation sequence and acceptance

1. **Represent the design.** Extend domain/interface metadata, add a native AXI profile and loadable demo fixture, and render the scopes above. Acceptance: the bridge has two correctly bound interfaces; an accidental direct cross-domain connection fails validation; every result still says not run.
2. **Run a small real test.** Establish RTL bindings and a runner manifest. Test the RAM first using a testbench AXI master; then include the RTL generator. Use Verilator as the first candidate backend with a cocotb harness. Acceptance: a read-after-write burst passes, a deliberate data fault fails, and both results attach to the correct boundary/revision.
3. **Add CDC transport.** Select/pin an existing suitable bridge after checking licensing, dependencies, reset assumptions, and simulator support. Test independently with master and RAM reference models, then integrate with the RTL master and RAM. Acceptance: varying clocks, independent channel stalls, and coordinated reset have deterministic scoreboard checks and traceable failures.
4. **Exercise backend substitution.** Run the same supported fixture/test contract on a second simulator, with Icarus as the initial candidate. Verify actual HDL/frontend compatibility before choosing imported IP; an unavailable or unsupported backend is reported explicitly. Keep backend code out of the model and GUI.
5. **Add scoped evidence and formal.** Overlay actual results, show stale evidence after changing RTL/parameters/constraints, and retain evidence through layout edits. Add FIFO-level formal verification as a distinct follow-up with bounded/proven/unknown/cover semantics preserved.

The RTL components and protocol monitors must not all share one implementation as their correctness oracle. Independent AXI testbench models and a byte-addressed scoreboard help catch matching bugs in the demo master and RAM.

## References and candidates

- [PULP AXI CDC documentation](https://pulp-platform.github.io/axi/master/module.axi_cdc.html) describes a per-channel CDC FIFO design and required physical path constraints. This is a reference/candidate, not a selected or imported dependency.
- [cocotbext-axi](https://github.com/alexforencich/cocotbext-axi) provides AXI master and RAM simulation models suitable for isolated verification boundaries. Pin versions and confirm simulator compatibility during integration.
- The separate local `sv-tooling-lab` contains an AXI-Lite register experiment and hand-written test driver. It is useful background but is not a burst-capable AXI RAM/CDC implementation and has not been copied here.
