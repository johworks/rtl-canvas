# Session handoff

Updated: 2026-11-14

## Current state

Project inception only. Product brief, proposed architecture, foundation ADR, milestone backlog, and illustrative JSON design/view files exist. No GUI, CLI, schema validator, RTL implementation, simulator adapter, or formal adapter exists yet.

Working name approved: RTL Canvas (`rtl-canvas`). Intended owner: `johworks`. The user explicitly requested a private GitHub repository.

## GitHub repository

Private repository: https://github.com/johworks/rtl-canvas. The desktop GitHub CLI is authenticated as `johworks`; Git transport uses the existing SSH key. Repository creation completed after the user authorized the CLI.

The GitHub connector currently returns 404 for this new repository. Use the authenticated local CLI for repository operations until connector access is available. Keep repository visibility private.

## Validation

The example receives JSON parsing and explicit cross-reference checks for components, interfaces, instance membership, domains, boundary references, and view references. This is a fixture sanity check, not a schema/semantic validator or HDL verification. Documentation receives `git diff --cached --check` before the initial commit.

## Next implementation session

Start M1 in docs/ROADMAP.md: choose a stack through a narrow spike, define the v0 schema and semantics, and implement headless inspect/validate/diff/apply. Then build the smallest GUI that exercises those same operations. Do not begin with simulator-specific UI or a full IP-XACT parser.

Read the sibling `/home/john/proj/sv-tooling-lab/README.md` for existing local EDA experiments. It is separate prior work and has not been modified or incorporated.
