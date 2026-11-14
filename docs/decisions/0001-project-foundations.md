# ADR 0001: Project foundations

Date: 2026-11-14

Status: proposed implementation direction. These decisions capture the initial brief and can be revised before a stable format ships.

## Decisions

1. Use a vendor-neutral semantic graph as the common GUI/CLI contract. A GUI-specific serialized canvas is insufficient for validating hardware and scripted edits.
2. Store semantic design, presentation, and evidence separately. Result freshness depends on inputs, not block coordinates.
3. Treat verification boundaries and assumptions as explicit objects. A test can cover a subgraph; hierarchy alone does not describe its scope.
4. Normalize common tool lifecycle and evidence concepts while exposing capabilities and native artifacts. Do not force all tools into a lowest-common-denominator success boolean.
5. Put IP-XACT behind an exchange adapter. Start with a deliberately small supported subset and preserve unsupported data for diagnosis.
6. Keep agent access provider-neutral through files, CLI, and structured operations. Review graph changes and RTL patches together.
7. Start locally, with Git-friendly files and no mandatory server account. Do not choose desktop packaging, a hosted deployment, or a frontend library yet.

## Consequences

We must implement a semantic validator, stable identities, and explicit binding/reconciliation between diagram intent and RTL. The prototype will support a small subset rather than claiming arbitrary RTL import or universal tool interchangeability. Evidence semantics and unsupported cases are part of the first real backend integration.

## Alternatives left open

Python core plus a thin local API versus TypeScript shared core; graph UI library and layout engine; HDL frontend; first simulator/test harness combination. Evaluate these with the first milestone's acceptance criteria and existing local tooling, then record a separate decision.
