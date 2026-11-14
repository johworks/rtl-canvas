# ADR 0002: Shared TypeScript core and local project storage

Date: 2026-11-14
Status: accepted for the first implementation milestone

## Stack choice

The decision is based on the application contract, not tools already installed on the desktop. nixpkgs supplies the pinned Node development environment.

| Candidate | Strengths | Cost for this milestone |
| --- | --- | --- |
| Python core, local API, browser client | Familiar EDA scripting, direct access to Python test ecosystems | Browser edits must call the server for every authoritative preview, or duplicate validation; two runtime/tooling stacks |
| TypeScript core, Node CLI/server, browser client | Identical schema validation, semantic checks, diffs, and proposal application run headlessly and in the browser; one package/toolchain | EDA Python integrations will need subprocess adapters later |

Choose TypeScript. The narrow implementation spike exercised the same `apply` and `validate` functions in the CLI, local API, and browser. No Python performance comparison was conducted or needed: sharing the edit contract is the deciding requirement. Backend tools remain external processes behind future adapters; the core does not depend on an EDA runtime.

Use JSON Schema draft 7 for structural contracts and explicit semantic checks for graph rules. Ajv validators are generated ahead of time and bundled into both clients; the browser does not require runtime code evaluation. TypeScript interfaces are convenience types; schemas remain authoritative for external data.

Use a small DOM/SVG editor for the initial flat view. It avoids committing to a graph framework before hierarchy and protocol interactions are understood. This is a functional prototype, not a decision to maintain a custom graph renderer indefinitely. Automatic arrangement is a simple grid, not an RTL-aware layout engine.

## Atomic persistence

A project directory contains `project.json` and immutable `objects/<sha256>.json` files. The manifest identifies separate design and view objects. Their hashes use recursively sorted object keys; array order remains significant. Two matching manifests identify the same project state, independent of serialization whitespace.

A writer obtains an exclusive project lock, reads the current manifest, checks both proposal base revisions, validates the full resulting project, writes and flushes the objects, then atomically renames a flushed manifest. Readers use one manifest and therefore see either the old or new pair. The object directory and manifest directory are flushed for local POSIX filesystem durability.

Both GUI and CLI use this store. A view-only edit keeps the semantic hash unchanged. Rejecting either revision mismatch conservatively protects simultaneous layout edits too. v0 intentionally provides no automatic proposal rebase.

Tradeoffs: snapshots accumulate and ordinary Git diffs show new object files. `diff`, `inspect`, `preview`, and `export` provide human-readable views. Garbage collection and more granular storage can follow actual usage. Do not edit objects in place. Export separate design/view JSON, edit those files, and import them into a new project if direct file editing is needed.

The store is intended for a local POSIX filesystem. Network filesystem lock/rename semantics, hostile external file writers, and Windows durability have not been validated. A lock left by an interrupted writer requires explicit recovery after confirming no writer remains. Orphan objects are harmless and retained.

## Format change

The original inception fixture used `rtl-canvas-proposal` for a design and `rtl-canvas-view-proposal` for layout. Those were explicitly illustrative, not supported persisted formats. This implementation introduces `rtl-canvas-design`, `rtl-canvas-view`, and the project manifest at version 0. `rtl-canvas-proposal` now identifies a revision-bound operation list. The fixture is updated; no stable-format migration is claimed.
