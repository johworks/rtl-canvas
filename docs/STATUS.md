# Session handoff

Updated: 2026-11-14

## Current state

Project inception only. Product brief, proposed architecture, foundation ADR, milestone backlog, and illustrative JSON design/view files exist. No GUI, CLI, schema validator, RTL implementation, simulator adapter, or formal adapter exists yet.

Working name approved: RTL Canvas (`rtl-canvas`). Intended owner: `johworks`. The user explicitly requested a private GitHub repository.

## Remote blocker

GitHub connector identifies `johworks` but offers no repository-creation operation. Local desktop `gh api user` returns HTTP 401. The NUC is reachable over SSH but its `gh api user` reports missing authentication. Browser fallback is signed out. No credentials were copied or changed.

Authenticate `gh` on the desktop or NUC, or create an empty private repository through GitHub. Then create/push with the available authorized route and verify repository visibility is PRIVATE. Do not publish publicly. Do not assume a remote exists merely because the local Git repository exists.

## Validation

The example receives JSON parsing and explicit cross-reference checks for components, interfaces, instance membership, domains, boundary references, and view references. This is a fixture sanity check, not a schema/semantic validator or HDL verification. Documentation receives `git diff --cached --check` before the initial commit.

## Next implementation session

Start M1 in docs/ROADMAP.md: choose a stack through a narrow spike, define the v0 schema and semantics, and implement headless inspect/validate/diff/apply. Then build the smallest GUI that exercises those same operations. Do not begin with simulator-specific UI or a full IP-XACT parser.

Read the sibling `/home/john/proj/sv-tooling-lab/README.md` for existing local EDA experiments. It is separate prior work and has not been modified or incorporated.
