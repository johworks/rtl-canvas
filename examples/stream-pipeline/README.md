# Illustrative stream pipeline

These files illustrate the proposed data model; they are not a stable schema, runnable RTL, or evidence of verification. All blocks are unimplemented. The protocol is custom ready/valid, not a claim of AXI4-Stream compliance.

```mermaid
flowchart LR
  source[Source] -->|ready_valid: 32 bits| fifo[FIFO]
  fifo -->|ready_valid: 32 bits| sink[Sink]
```

`design.json` declares reusable definitions, instances, interfaces, connections, and two overlapping verification boundaries. The FIFO unit-test scope and the pipeline formal scope deliberately differ. Harnesses and behavior are still unspecified: their status is planned, with no results.

`view.json` holds positions and boundary display choices. Moving these nodes must not alter the design or invalidate future verification evidence. Boundary membership comes from `design.json`; a future renderer computes its outline.

The first implementation milestone must turn this example into a validated project and support equivalent GUI and CLI edits. The current files only receive JSON syntax/reference sanity checks during inception.
