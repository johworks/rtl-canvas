# Working on RTL Canvas

Read README.md, docs/PRODUCT.md, docs/EXPERIENCE.md, docs/ARCHITECTURE.md, docs/ROADMAP.md, and docs/STATUS.md before implementation. Keep STATUS.md current with what actually works, validation, and the next actionable task.

The current priority is collaborative authoring from a blank project: clear creation/inspection, iterative interface and boundary refinement, CLI agents with GUI proposal review, then user-authored execution. Follow the reordered roadmap rather than advancing directly to another verification backend. Proposed wireframes and workflows are targets, not shipped capabilities.

The current format is a proposal. Record substantive changes to it and add migrations once persisted formats become supported. Keep semantic design, visual layout, and run artifacts separate. Preserve stable IDs across edits and renames.

GUI and CLI must share validation and mutation logic. Core code must not import a particular simulator, solver, or GUI framework. Backend support must be capability-driven, with raw outputs retained alongside normalized evidence.

Do not equate simulation coverage, formal cover reachability, bounded safety checks, or unbounded proofs. Missing, stale, unsupported, timed out, and failed results must remain distinguishable. Illustrative or mocked evidence must be labeled as such.

Prefer a small complete milestone over speculative framework work. Validate meaningful behaviors and report the commands and results. Do not claim RTL or tools were tested when only metadata was checked.
