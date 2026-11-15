# RTL Canvas

A lightweight workspace for designing, understanding, and verifying RTL through a shared visual and programmatic model.

Humans draw and edit blocks, interfaces, and verification boundaries. Agents inspect the same model, propose changes, implement RTL, and attach evidence. A GUI and CLI operate on the same versioned project files. Simulation and formal engines sit behind adapters.

**Status:** first working local prototype. A shared TypeScript core supports structural and semantic validation, CLI edits, an SVG canvas, verification boundaries, and proposal preview/apply. RTL implementation, simulation/formal execution, and IP-XACT exchange remain future milestones.

## Run it

```sh
nix develop
make run
```

Open the exact local URL printed by the server. Node 24+ also works without Nix. See [usage and agent operations](docs/USAGE.md).

`make run` installs locked dependencies when needed, builds, and creates the default project only if it does not exist. Use `make run PROJECT=.local/other PORT=4318` to choose a project and port, `make check` for type checking and tests, or `make help` for all targets. You can also launch directly with `nix develop --command make run`.

## Start here

- [Product scope and workflows](docs/PRODUCT.md)
- [Architecture proposal](docs/ARCHITECTURE.md)
- [Initial decisions](docs/decisions/0001-project-foundations.md)
- [Milestones and acceptance criteria](docs/ROADMAP.md)
- [Example stream pipeline](examples/stream-pipeline/README.md)
- [Next demo: AXI master, CDC bridge, and memory](examples/axi-memory/README.md)
- [Session handoff](docs/STATUS.md)

## Current slice

Create a stream pipeline with the CLI, edit blocks and connections in the GUI, inspect overlapping unit-test and formal boundaries, and save/reload through an atomic local project store. Agent proposals use the same revision-checked operations. Layout changes leave the design hash unchanged. Evidence is explicitly **not run**.

Later slices add RTL binding, simulation, formal execution, IP-XACT exchange, and reviewable agent implementation proposals.

## Design principles

- Files and a documented API are the interface for agents; GUI automation is optional.
- Stable IDs connect design intent, RTL implementation, verification scope, and evidence.
- Layout edits do not alter hardware semantics.
- A passing test, a bounded check, and an unbounded proof convey different claims.
- Backend capabilities are explicit; unsupported work fails visibly.
- Local operation and Git review are the baseline. A hosted service is not required.

No license has been selected. Do not assume this private project is open source.
