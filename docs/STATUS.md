# Session handoff

Updated: 2026-11-14

## Current state

M1 has a working local prototype: TypeScript shared core, version 0 JSON schemas, structural/semantic validation, CLI init/inspect/validate/diff/propose/preview/apply/export/serve, immutable design/view storage with atomic manifest updates, and a local SVG editor.

GUI supports adding library instances, renaming and moving blocks, adding/editing/removing connections, inspecting/editing/creating overlapping verification boundaries, pan/zoom/fit/grid arrangement, proposal import/export and visual preview, and save/reload. Browser and CLI share validators and edit logic. State-changing stale proposals fail visibly.

There is no RTL implementation, simulator/formal adapter, measured evidence, IP-XACT exchange, or full hierarchy editor. The example is a custom ready/valid stream pipeline. Protocol/component creation and parameter/hierarchy authoring currently use JSON proposals. The canvas renders a flat view of all instances. Review docs/USAGE.md for supported v0 semantics and limitations.

## Run

```sh
nix develop
make run
```

Open the exact URL printed by the server. `make run` installs dependencies when needed, builds, and initializes only if the project has no manifest. Override `PROJECT` and `PORT` as needed; `make check` runs type checking and tests. The Nix shell includes GNU Make. Development and QA projects under `.local/` are ignored; they are not fixtures or repository state.

## GitHub repository

Private repository: https://github.com/johworks/rtl-canvas. The desktop GitHub CLI is authenticated as `johworks`; Git transport uses the existing SSH key. The connector initially returned 404 for this repository, so local Git/gh is the working route. Keep visibility private.

## Validation

- `nix develop --command node --version`: pinned nixpkgs shell provides Node v24.22.2.
- `nix develop --command bash -c 'npm run check && npm test'`: typecheck and 14 tests passed; npm test first builds both CLI and browser bundle.
- Tests cover malformed data, references, widths, direction roles, domains, hierarchy, boundary membership, layout-only hashes, stale/repeated proposals, transaction rejection, concurrent writers, integrity, CLI round trips using the built CLI, and local API authentication/conflicts.
- Browser smoke passed: boundary crossings, block addition, invalid connection rejection, connection editing, rename, drag, save/reload, agent proposal preview/provenance, layout-only changes, stale replay rejection, and narrow layout. No browser console errors on the passing run.
- Built CLI inspection independently confirmed saved GUI changes, including the edited endpoint and proposed layout coordinates.
- No HDL or EDA tools were executed. CI covers schema generation drift, typecheck, build, and Node tests; browser smoke is a separate Playwright function.

A packaging issue with external CommonJS validator helpers was found by testing the built CLI, fixed by bundling those helpers, and covered by the built-CLI round-trip test. The browser smoke also caught overlapping initial placement of new blocks; new blocks now appear below the current graph.

## Next session

The user selected AXI master → buffered CDC bridge → AXI RAM as the next demo. The agreed direction and proposed operating profile are recorded in [examples/axi-memory/README.md](../examples/axi-memory/README.md). This is specification only; the runnable example remains the stream pipeline.

Start M2 with per-interface clock/reset bindings and a native AXI profile. Preserve domain checks on ordinary connections. Then add real RTL bindings, RAM/master tests, CDC transport, backend run manifests, and a second simulator for the same test contract. Formal FIFO properties follow separately. Keep tool-specific code out of the shared graph core.

Potential usability follow-ups: richer component/interface authoring, hierarchical presentation, layout-aware routing, keyboard editing beyond selection, proposal rebasing/undo, and snapshot garbage collection. Current immutable snapshots accumulate intentionally; never edit their contents directly.

The sibling `/home/john/proj/sv-tooling-lab` remains untouched prior work and can inform the first real RTL integration.
