# RTL Canvas

A lightweight workspace for designing, understanding, and verifying RTL through a shared visual and programmatic model.

Humans draw and edit blocks, interfaces, and verification boundaries. Agents inspect the same model, propose changes, implement RTL, and attach evidence. A GUI and CLI operate on the same versioned project files. Simulation and formal engines sit behind adapters.

**Status:** first working local prototype. A shared TypeScript core supports structural and semantic validation, CLI edits, an SVG canvas, verification boundaries, and proposal preview/apply. The AXI demo includes real RTL, Verilator/Icarus simulation, and scoped evidence. Formal execution, general RTL elaboration, and IP-XACT exchange remain future milestones.

## Run it

```sh
nix develop
make run
```

Open the exact local URL printed by the server. Node 24+ also works without Nix. See [usage and agent operations](docs/USAGE.md).

`make run` installs locked dependencies when needed, builds, and creates the default project only if it does not exist. Use `make run PROJECT=.local/other PORT=4318` to choose a project and port, `make check` for type checking and tests, or `make help` for all targets. You can also launch directly with `nix develop --command make run`.

For a blank design, use **New / Open** in the GUI, or `make new PROJECT=.local/receive NAME="Receive subsystem"` followed by `make run PROJECT=.local/receive`.

## AXI hardware demo

```sh
nix develop .#sim
make axi       # Open the master → CDC → RAM graph and run tests in the GUI
make sim       # Run the end-to-end test from the CLI
make sim-all   # Both simulators, clock ratios, reset, and expected fault failures
```

Simulation evidence is recorded per verification boundary, with logs/waveforms and stale-result tracking. The lightweight `make run` stream example is still available. See the [AXI demo guide](examples/axi-memory/README.md) for its fixed operating profile.

## Start here

- [Product direction and collaborative workflow](docs/PRODUCT.md)
- [Proposed editor experience and workspace diagram](docs/EXPERIENCE.md)
- [Architecture proposal](docs/ARCHITECTURE.md)
- [Initial decisions](docs/decisions/0001-project-foundations.md)
- [Milestones and acceptance criteria](docs/ROADMAP.md)
- [Example stream pipeline](examples/stream-pipeline/README.md)
- [AXI demo: master, CDC bridge, and memory](examples/axi-memory/README.md)
- [Session handoff](docs/STATUS.md)

## Current slice

Create a stream pipeline with the CLI, edit blocks and connections in the GUI, inspect overlapping unit-test and formal boundaries, and save/reload through an atomic local project store. Agent proposals use the same revision-checked operations. Layout changes leave the design hash unchanged. The stream fixture has no RTL harness; its evidence remains **not run**. The AXI fixture can produce measured simulation results.

The editor has a Design/Library/Checks navigator, contextual inspector, and an on-demand drawer for runs, proposal review and diagnostics. **New / Open** starts an empty project or an example; **Create block** records unfinished purpose and questions without inventing clocks or ports. Next comes full interface/boundary refinement and CLI-agent proposals reviewed in the GUI. User-authored RTL execution, formal tooling and IP-XACT follow that workflow. See the reordered [roadmap](docs/ROADMAP.md) for slices and acceptance criteria.

## Design principles

- Files and a documented API are the interface for agents; GUI automation is optional.
- Stable IDs connect design intent, RTL implementation, verification scope, and evidence.
- Layout edits do not alter hardware semantics.
- A passing test, a bounded check, and an unbounded proof convey different claims.
- Backend capabilities are explicit; unsupported work fails visibly.
- Local operation and Git review are the baseline. A hosted service is not required.

## License

RTL Canvas is licensed under the [MIT License](LICENSE). Vendored files retain their upstream notices.
