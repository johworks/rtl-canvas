# RTL Canvas

A lightweight workspace for designing, understanding, and verifying RTL through a shared visual and programmatic model.

Humans draw and edit blocks, interfaces, and verification boundaries. Agents inspect the same model, propose changes, implement RTL, and attach evidence. A GUI and CLI operate on the same versioned project files. Simulation and formal engines sit behind adapters.

**Status:** project inception. This repository contains the initial design proposal, an illustrative project, and an implementation backlog. There is no working editor, RTL generator, tool runner, or stable file format yet. RTL Canvas is a working name.

## Start here

- [Product scope and workflows](docs/PRODUCT.md)
- [Architecture proposal](docs/ARCHITECTURE.md)
- [Initial decisions](docs/decisions/0001-project-foundations.md)
- [Milestones and acceptance criteria](docs/ROADMAP.md)
- [Example stream pipeline](examples/stream-pipeline/README.md)
- [Session handoff](docs/STATUS.md)

## First useful slice

Load a small stream pipeline, inspect and edit its blocks and connections through CLI and GUI, show a unit-test boundary and a formal boundary, and save/reload without losing semantics or layout. Agent proposals use that same representation. Until real tools are integrated, evidence is explicitly **not run**.

Later slices add RTL binding, simulation, formal execution, IP-XACT exchange, and reviewable agent implementation proposals.

## Design principles

- Files and a documented API are the interface for agents; GUI automation is optional.
- Stable IDs connect design intent, RTL implementation, verification scope, and evidence.
- Layout edits do not alter hardware semantics.
- A passing test, a bounded check, and an unbounded proof convey different claims.
- Backend capabilities are explicit; unsupported work fails visibly.
- Local operation and Git review are the baseline. A hosted service is not required.

No license has been selected. Do not assume this private project is open source.
