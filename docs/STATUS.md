# Session handoff

Updated: 2026-11-15

## Current state

M1, the fixed-demo slice of M2, M3.1 workspace organization, and M3.2 blank-project/draft authoring work locally. The TypeScript core, versioned JSON schemas, CLI and SVG editor share validation and proposal operations. Immutable design/view snapshots and revision checks preserve stable IDs and reject stale edits. The editor supports connection and boundary editing, layout, proposal preview/apply, and save/reload.

The AXI demo is real RTL: traffic generator → five-channel asynchronous FIFO bridge → 4 KiB RAM. Version 1 adds per-interface domains, channel/role metadata, explicit crossing intent, RTL port/source bindings and bound simulation harnesses. Version 0 projects remain readable without silent migration. The pinned MIT-licensed verilog-axis FIFO is vendored with provenance and a physical constraint reference.

Four simulation boundaries run through either Verilator or Icarus using independent cocotbext-axi models where appropriate. The CLI and GUI retain input snapshots, tool identity, options, normalized results, logs and waveforms. GUI evidence distinguishes current/stale results, failures, unavailable tools, timeouts and cancellation. Layout changes preserve evidence; semantic edits invalidate it. Formal scopes remain not run.

This is a fixed topology/profile adapter, not a general RTL elaborator: unsupported hardware edits are rejected before launch. The profile has 16/32/4-bit address/data/ID widths, aligned full-width INCR bursts of 1–16 beats and byte strobes. The traffic generator uses ID 0 and write-then-read sequences; RAM tests exercise concurrent reads and writes. Simulation does not establish physical CDC safety, complete AXI compliance or formal proof.

The workspace now has Design/Library/Checks navigation, a contextual inspector, an explicit Connect mode, and a closed-by-default resizable Runs/Review/Diagnostics drawer. Boundary summaries open filtered history; all historical records remain accessible. Closing the drawer does not cancel a run. Selection and unsubmitted form fields survive panel changes and run completion; temporary fields still require Update and Save to persist. Narrow layouts expose one side panel at a time. No model/schema or backend changes were needed for M3.1. M3.2 adds explicit design v2 drafts and a local project catalog; see below.

M3.2 supplies New/Open, empty or example projects, and Create block with editable purpose/questions. Drafts have no invented ports or clocks; their nullable domain produces an unresolved warning. GUI and CLI share authoring operations. V0/v1 projects stay unchanged until explicit upgrade; example copies preserve their adapter contract. Project selection is scoped to each API request/tab, including run cancellation and artifacts. The catalog covers adjacent project folders and never overwrites existing folders.

## Run

```sh
nix develop .#sim
make axi
```

Open the exact URL printed by the server, select a boundary/backend, and run simulation. `make sim SIM=icarus BOUNDARY=ram_unit` runs one boundary; `make sim-all` runs the 16-scenario regression. `AXI_PROJECT` defaults to `.local/axi-memory`. Existing projects are preserved. The lighter `nix develop --command make run` opens the original stream fixture without EDA dependencies.

Read [usage](USAGE.md), the [AXI guide](../examples/axi-memory/README.md), and [ADR 0003](decisions/0003-axi-demo-and-evidence.md) for the execution/model contract. Generated RTL wrappers and fixtures come from `scripts/generate-axi-demo.mjs`; behavioral inputs are `master.body.sv` and `ram.body.sv`. Regenerate with `npm run generate-demo` after editing those inputs.

## Validation

- Typecheck, built CLI/browser and 27 Node tests pass. Tests cover validation, storage/proposals, CLI/API behavior, explicit v1 upgrade, crossing/port bindings, unsupported topology, unavailable tools and evidence freshness.
- Real simulation regression: all 16 scenarios return their expected outcomes on Verilator and Icarus, including two intentional assertion failures. Tests cover RAM bursts 1–16, byte strobes, concurrent read/write, errors, master/CDC/system operation, destination clock periods 6/14/22 ns, phase changes and coordinated reset after an accepted CDC request. The RTL master's unit/system tests use burst lengths 1/2/8/16.
- AXI browser smoke passed: interface/domain/channel display, layout-only save/reload preserving evidence, semantic edit making evidence stale, real simulation cancellation, successful subsequent Icarus run, artifact download and formal remaining not run. No browser console errors. The smoke function lives in `test/browser-axi.playwright.js` and requires an initialized AXI project with passing evidence.
- A real Verilator run with a one-second limit returned timeout/unknown and retained its log. All four boundaries' passing evidence was checked against current source and tool identities on both backends.
- The simulation shell was exercised on x86_64 Linux with Verilator 5.052, Icarus 13.0, Python 3.12, cocotb 2.1.0 and cocotbext-axi 0.1.28. macOS simulation is unvalidated. A documented local nixpkgs override repairs cocotb package metadata/runtime dependencies.
- CI checks generated schemas/fixtures, typecheck, build and Node tests. EDA regression and browser smoke are local checks, not CI jobs. `.local/` evidence and logs are ignored Git state.
- Product-direction/outline update: typecheck and build pass; browser checks confirmed green solid pass, selection retaining result color, amber dashed semantic preview, discard restoring green, red solid real historical failure and neutral dashed unrun formal. The history selection used a browser-only response fixture backed by an actual recorded failing run; no evidence or project files were changed. The proposed workspace SVG was rendered and visually inspected. No EDA rerun was needed for this UI/documentation change.

- M3.1 validation: typecheck, build and all 21 Node tests pass. Updated stream smoke passes add/connect/edit/drag/save/reload/proposal/stale-replay flows. AXI smoke passes real Verilator cancellation, subsequent Icarus simulation, artifact retrieval and evidence freshness. New workspace smoke passes default-closed drawer, navigation, form preservation, keyboard resize/Escape, boundary/all history filters, formal no-run state, real Icarus completion with drawer closed, and 760px/390px layouts. Browser console errors: none. Visual inspection also verified narrow inspector scrolling stays above an open drawer. QA used separate `.local/m31-*` projects; no changes to the user’s demo project.

- M3.2 validation: all 27 Node tests pass, including v2 persistence/migration, unresolved-vs-invalid domains, built CLI authoring, folder/traversal/symlink protection and API isolation between identical starting graphs. Browser authoring passed create/save/reopen/refine intent, unsubmitted-edit guards, new/open/reload, a real Icarus run in a newly created AXI example, scoped artifact download, v1 upgrade preview/discard and narrow dialogs. Updated stream/AXI browser regressions also pass through catalog-selected projects; no console errors. Draft library reuse without invented clocks was checked. QA lives under `.local/m32-catalog`; user projects were not modified.

## Next session

The user reviewed the demo and prioritized usability and collaborative authoring. CLI agents with GUI review are confirmed; in-app chat is not required for the first useful release. Read the rewritten [PRODUCT](PRODUCT.md), new [EXPERIENCE](EXPERIENCE.md) and its workspace diagram, and reordered [ROADMAP](ROADMAP.md). These remain target specifications beyond the delivered M3.1/M3.2 slices. Blank-project and intent authoring are implemented; full interface/clock authoring and agent tasks remain planned.

**M3.1 and M3.2 are implemented and validated. Next: M4.1/M4.2 contract authoring.** Extend the existing v2 intent/readiness model and add native/custom interface editing with clock/reset association and clear compatibility feedback. Then refine boundaries and the CLI task/proposal loop. Visual/accessibility follow-ups in M3.3 remain available; configuration-specific evidence overlays remain M6.4. Formal integration is M7.

The immediate color fix is implemented: boundary outlines and labels follow latest result status (green pass, red fail/error, amber stale, neutral inconclusive/unrun); labels retain verification kind, and selection increases stroke weight. Pass/fail use solid outlines; stale/unrun/error use dashed outlines. Run history now lives in the on-demand activity drawer. The current latest-run summary remains a limitation; explicit configuration overlays are planned in M6.4.

Other concrete follow-ups: expose bridge internals, general RTL elaboration/reconciliation, interface/IP-XACT exchange, richer source-and-graph agent proposals, and recovery for abandoned runs. The current runner has no cache or automatic garbage collection; hard-killed processes can leave historical running records. The canvas remains flat. Labels conservatively invalidate evidence. A viewer without simulation tools labels source-current evidence as tool-environment unchecked.

## Repository

Private repository: https://github.com/johworks/rtl-canvas. Local Git/gh is the working route; keep visibility private. The sibling `/home/john/proj/sv-tooling-lab` remains untouched prior work.
