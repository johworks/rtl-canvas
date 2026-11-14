# Stream pipeline example

A valid v0 design/view fixture for the first editor milestone. All RTL is unimplemented and all verification is planned. The custom ready/valid interface is not a claim of AXI4-Stream compliance.

```mermaid
flowchart LR
  source[Source] -->|ready_valid: 32 bits| fifo[FIFO]
  fifo -->|ready_valid: 32 bits| sink[Sink]
```

`design.json` declares reusable definitions, instances, interfaces, connections, and overlapping verification boundaries. The FIFO unit-test scope covers only the FIFO, while the pipeline formal scope covers all three instances. Select a scope in the editor to see its crossing connections and planned verification intent.

`view.json` stores positions and visible boundary IDs. Moving nodes changes only the view revision. Outlines are computed from semantic boundary membership, not the position of a hand-drawn rectangle.

From the repository root, `node src/cli.ts init .local/example` creates an editable project from this fixture. See [usage](../../docs/USAGE.md) for build, GUI, and CLI instructions.
