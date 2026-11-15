# Using the first prototype

## Setup

From the repository root:

```sh
nix develop
make run
```

Node 24+ can also be used without Nix. The flake pins nixpkgs, and package-lock.json pins JavaScript dependencies. All examples below assume the repository root. `npm run cli -- ...` runs TypeScript sources directly; `node dist/cli.js ...` runs the built CLI.

`make run` installs dependencies when package files change, builds the application, and initializes `.local/my-project` only if its manifest is missing. Subsequent runs keep the existing project. Use `make run PROJECT=.local/custom PORT=4318` to override these defaults, `make build` to build without launching, and `make check` for type checking and tests. `make help` lists all targets. Outside a shell, `nix develop --command make run` performs the same workflow.

The equivalent individual steps remain available: `npm ci`, `npm run build`, `node dist/cli.js init .local/my-project` (first use only), and `node dist/cli.js serve .local/my-project`.

Open the exact URL printed by `serve`. It includes a temporary authorization token in the fragment; the editor retains it in tab session storage so page reload works. The server listens only on `127.0.0.1`. A server restart generates a new token, so reopen the new printed URL. Stop it with Ctrl+C. There is no cloud account or EDA dependency for editing.

`init` creates the sample stream pipeline and never overwrites an existing manifest. To start from your own validated files:

```sh
node dist/cli.js init .local/custom --from my-design.json my-view.json
```

## Start from a blank project

Choose **New / Open** in the editor, enter a name, and choose **Empty canvas**. Projects are created alongside the directory used to start the server; the dialog shows the folder before creation and refuses existing folders. Stream and AXI examples are also available as independent graph copies with no copied evidence. Open existing projects from the same catalog. The selected project remains in the tab URL across reloads, and separate tabs do not redirect one another’s writes. To work elsewhere, start `serve` on that project directory.

From the CLI:

```sh
nix develop
make new PROJECT=.local/receive NAME="Receive subsystem"
make run PROJECT=.local/receive
# Equivalent creation and agent operation:
node dist/cli.js init .local/another --empty "Another design"
node dist/cli.js add-block .local/another "CDC buffer" --intent "Preserve order" --question "Flush or drain on reset?"
```

**Create block** asks for a name and optional purpose/question. It stages a new unimplemented block without made-up ports or clocks. Save keeps it; Discard removes the proposal. Its inspector lets you refine purpose/questions with Update intent then Save. The clock is explicitly undecided, shown as a warning rather than a broken reference. GUI interface/clock authoring remains future work; proposals can define those contracts today.

Drafts use design version 2. Creating one in an older project explains and stages an explicit upgrade; merely opening a project never upgrades it. CLI `add-block` applies the same upgrade/operations directly. New/Open refuses to drop pending graph or inspector edits. Temporary form values must be updated/saved or discarded first.

## GUI

- Use the left navigator’s **Design**, **Library**, and **Checks** sections. Design shows the instance hierarchy and connections; selecting an item selects the same object on the canvas. Add an existing component from Library. New blocks appear below existing blocks.
- Select a block to rename it or set coordinates; drag it to arrange it. Display-name changes preserve its stable ID.
- Choose **Connect** in the canvas toolbar to open a focused producer/consumer form in the inspector. **Return to selection** restores the selected object. Select an existing connection in the navigator or canvas to change endpoints or remove it.
- Select a verification scope to inspect membership, crossing connections, and planned verification. Edit its explicit members or create a new boundary. Descendant selection is supported by the model; the current canvas renders hierarchy as a flat view.
- Use Fit, zoom, background drag, and Arrange. Arrange currently places blocks in a grid.
- The bottom activity drawer starts closed. Open **Runs**, **Review**, or **Diagnostics** when needed. Resize its handle by dragging or with Up/Down arrow keys; Close or Escape returns to the canvas. Counts show recorded runs, pending operations and diagnostics.
- Review staged edits in **Review**. Save writes a complete validated transaction; Discard resets local edits to the loaded base. Reload refreshes from disk when no edits are pending. Loading a proposal opens Review automatically.
- Load a proposal JSON to preview an agent's changes and provenance. Added/changed blocks and connections are highlighted; removed blocks/connections remain visible as ghosts. Save applies the proposal. Export proposal downloads manual edits for CLI review or application.

The stream example has planned harnesses and unimplemented blocks, so its outcomes remain **not run**. The AXI example supports actual simulation. Selecting a boundary shows a compact latest-result summary; **View result / History** opens Runs filtered to that boundary. Choose **All boundaries** to browse the whole history. Formal/unbound scopes cannot launch simulation; select a bound simulation boundary explicitly.

Closing the drawer does not cancel a simulation. A running badge remains visible, and you can navigate and edit while it runs. Results refer to the saved snapshot; later semantic edits make them stale. Expanding a run shows its ID, configuration, goals, logs and waveform downloads. History is no longer limited to the latest 12 records.

At narrow widths, **Navigator** and **Inspector** buttons open one side panel at a time. Drawers/panel switches and run completion preserve selection and unsubmitted form values. Form values are temporary: press the form’s Update button to stage them, then Save to persist. Explicit Reload/Discard resets form drafts; refreshing the browser loses unsubmitted values. Drafts are reused only while their underlying model still matches.

New draft component definitions and purpose/questions can be authored in the GUI. Full protocol/interface definitions, parameters, hierarchy and verification specifications still use proposals or imported JSON; their complete authoring UI is deferred. A block removal cleans up its connections and explicit boundary membership in the GUI; children must be explicitly reparented or removed before removing a parent.

## CLI and agent workflow

```sh
node dist/cli.js inspect .local/my-project --json
node dist/cli.js validate .local/my-project --json
```

Create `move.json` containing:

```json
[
  { "op": "move", "instance": "fifo", "x": 400, "y": 240 }
]
```

Then:

```sh
node dist/cli.js propose .local/my-project move.json move-proposal.json
node dist/cli.js preview .local/my-project move-proposal.json --json
node dist/cli.js apply .local/my-project move-proposal.json --json
```

`propose` binds the operations to both current revision hashes and validates the result. Edit the proposal's `author`, `title`, and `rationale` before sharing. `preview` validates without writing. `apply` checks the saved base again under the writer lock. A changed base is a `STALE_BASE` error, requiring a fresh inspection and newly reviewed proposal. Replaying a state-changing proposal is rejected; a no-op upsert can be repeated without creating duplicate IDs.

Proposals support:

| Operation | Fields | Behavior |
| --- | --- | --- |
| `put` | `collection`, `value` | Add or replace the complete entity with that stable ID |
| `remove` | `collection`, `id` | Remove an existing entity; caller repairs dependent semantic references in the same transaction |
| `move` | `instance`, `x`, `y` | Add/update a node position without changing semantic design |
| `show-boundaries` | `ids` | Set the visible boundary IDs in the view |

Collections are `protocols`, `clock_domains`, `components`, `instances`, `connections`, `verification_boundaries`, and `verification_specs`. The whole proposal is validated after all operations, so reconnecting a path can remove old connections and insert new ones in one transaction. Removing an instance also removes its placement; removing a boundary removes its visibility entry.

```sh
node dist/cli.js diff .local/before .local/after --json
node dist/cli.js export .local/my-project exported-project
```

Export creates a new directory containing separate `design.json` and `view.json`. It refuses an existing output directory. The immutable store retains old snapshots; no garbage collection exists yet.

Results and errors are JSON by default; `--json` is accepted for scripting. Exit codes: 0 success (including unresolved-intent warnings), 1 validation/conflict/integrity failure, 2 usage or filesystem failure. Diagnostics carry `severity`, `code`, `path`, and `message`. Diagnostic paths are logical object locations; semantic paths use stable IDs rather than array offsets.

## v0 contract and limitations

See `schemas/*.schema.json` and `src/types.ts`. Unknown properties and versions are rejected, not dropped. Instance IDs are stable; labels are presentation names. IDs begin with an ASCII letter and contain letters, digits, underscores, or hyphens.

Interfaces use explicit producer/consumer roles, point-to-point connectivity, and positive integer parameters. Signal widths are positive integer literals or a named parameter. Use `null` for an unresolved parameter; validation emits a warning rather than guessing a value. Missing required parameters, mismatched resolved widths, duplicate endpoint connections, and direct clock-domain crossings are errors. Optional signals, multidrop buses, width expressions, per-interface domains, full AXI profiles, and IP-XACT import/export are not supported yet. Unconnected interfaces are allowed while sketching.

Hierarchy parent references and overlapping boundary membership are validated. The editor displays all instances in a flat canvas. Empty boundaries are allowed during authoring. All implementation states are `unimplemented` and verification specifications are `planned`; claiming measured evidence is outside this format slice.

The schemas are generated from `scripts/schema.mjs`, as are the shared standalone validators. After a contract change, run `npm run schema`, review the generated schemas, and update tests and types together.

## Recovery and concurrency

Only one writer may hold `.rtlcanvas.lock/` at a time. Lock contention is an error rather than an implicit retry. If a process was killed while saving, stop/check all RTL Canvas writers for that project before removing this lock directory. Read the project with `inspect` afterward. Do not remove locks belonging to active writers. The committed manifest remains authoritative; extra unreferenced object files do not affect it.

This is a local editor, not a sandbox. Opening projects does not run their commands. The server runs the fixed AXI simulation adapter only after an explicit authenticated run request. Directly changing immutable objects will produce an integrity error; use proposals or export/import instead.

## Validation

```sh
npm run schema
npm run check
npm test
npm run build
```

The Node tests exercise semantic failures, proposal conflicts, atomic store behavior, CLI round trips, and the local API. `test/browser-smoke.playwright.js` is a Playwright function to run against a freshly initialized project with the editor already open. It adds/edits blocks, tests invalid connectivity, drags a block, saves/reloads, loads a proposal, rejects a stale replay, and checks a narrow viewport. It is separate from `npm test` and needs a Playwright browser environment. `test/browser-workspace.playwright.js` exercises the drawer, navigator, form preservation, filtered history, real Icarus completion, and narrow layouts against an AXI project with existing evidence in the simulation shell.

The separate `test/browser-authoring.playwright.js` starts on a blank project in a dedicated simulation-enabled QA catalog. It creates/saves/reopens intent, checks switching guards and version-upgrade discard, creates an AXI example and runs a real Icarus check with artifact download.

## Version 1 AXI demo and simulation

The stream fixture and its version 0 semantics above remain supported. Version 1 adds `interface_domains` overrides, channel metadata and role labels, declared `clock_crossings`, RTL source/module/port bindings, and bound harness paths. Old projects are never rewritten automatically. A proposal containing `{"op":"upgrade","version":1}` opts an existing project into the new design format; view/proposal/manifest versions stay unchanged.

```sh
nix develop .#sim
make axi
make sim SIM=icarus BOUNDARY=ram_unit
make sim-all
```

The GUI run button uses the selected simulator and boundary. Cancel terminates the process group; partial logs remain. Save or discard pending edits before running. The latest run determines each boundary badge; inspect history for the other seeds, clock scenarios, or previous failures. Formal boundaries stay not run. Each simulation boundary has a real harness binding; this is separate from the outcome of any run.

```sh
node dist/cli.js simulate .local/axi-memory --backend verilator --boundary cdc_transport --seed 73 --period 6 --phase 2 --timeout 180
node dist/cli.js simulate .local/axi-memory --backend icarus --boundary memory_system --fault
node dist/cli.js evidence .local/axi-memory --json
```

The fault command deliberately corrupts read data and exits 1 with a measured failing assertion. Available execution states distinguish completion, error, unavailable/unsupported tools, timeout and cancellation; unknown outcomes are never treated as pass. CLI run cancellation also handles SIGINT/SIGTERM. The server cancels its active run on orderly shutdown.

Run artifacts are stored separately in `.rtlcanvas/runs/<id>/`: exact input snapshots, design and input manifests, resolved command, tool versions, test results, logs and waveforms. Downloads through the GUI are limited to listed artifacts up to 50 MB; larger files remain available locally. No cache or automatic garbage collection exists.

Design, RTL, harness, dependency or tool changes invalidate prior results; layout changes do not. Viewing without the simulation tools labels otherwise matching results as source-current with tool environment unchecked. Reload to refresh external CLI runs. A hard-killed process can leave a historical running record; recovery is not yet automatic.

The adapter is deliberately restricted to the shipped AXI demo topology, fixed widths, and verification scopes. Editing hardware metadata without matching RTL elaboration is rejected. A generic backend/plugin API, arbitrary module import, formal execution, and physical CDC signoff remain future work. See the [demo guide](../examples/axi-memory/README.md) for the tested profile, source provenance, and operating assumptions.

## Version 2 draft contract

Version 2 adds a project display label, component purpose/open questions, and a nullable default domain meaning undecided. Undecided domains produce warnings until resolved; nonexistent domain references and known incompatible domains remain errors. An upgrade proposal may use `{"op":"upgrade","version":2}`; downgrades are rejected. V0/v1 snapshots and their hashes stay unchanged until an explicit edit. The fixed AXI adapter still requires its v1 demo contract; adding a new draft or upgrading the graph does not make arbitrary hardware executable. See [ADR 0004](decisions/0004-draft-intent-and-project-catalog.md).
