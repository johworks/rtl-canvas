# ADR 0004: draft intent and a local project catalog

Date: 2026-11-15
Status: implemented (M3.2)

## Persist a sketch without inventing hardware

Design version 2 adds an optional project `label`, optional component `intent` and `open_questions`, and permits `Instance.clock_domain: null` to mean undecided. A newly created block is a new reusable definition plus its first instance: unimplemented, no interfaces, no interface parameters, and no clock binding. Purpose and questions belong to the definition and are shared by its instances. No requirements/task/event schema is introduced yet.

An empty interface list is valid unfinished intent. It does not certify that the eventual implementation needs no ports. Null domains produce `UNRESOLVED_DOMAIN` warnings. Connections with an unresolved endpoint produce `UNRESOLVED_CONNECTION_DOMAIN`; two null values do not establish clock compatibility. Known-domain mismatches, dangling references, hierarchy errors and other structural failures remain errors. A warning-bearing design can be saved but is not thereby executable or verified. Null does not mean a combinational block.

Version 0/1 projects load unchanged and cannot use these fields. An explicit `upgrade` operation can opt into version 1 or 2; downgrades are rejected. Upgrade to 2 may be applied directly to version 0. View, proposal and storage-manifest versions stay at 0. Creating a draft block in the GUI explains the upgrade, stages it in the proposal and waits for the ordinary Save action; Discard leaves the accepted format unchanged. CLI `add-block` explicitly applies the same operation set, including the upgrade when needed.

`src/authoring.ts` constructs blank projects and draft-block operations for both clients. Labels produce deterministic safe IDs; duplicate block names get unique IDs. New v2 instances from the library leave clock and width decisions unresolved instead of assigning an arbitrary clock or width. Existing fixtures and the legacy library behavior remain available unchanged.

## New/open project workflow

A server exposes a catalog of projects adjacent to the directory it was started with. New/Open shows that location and the proposed new folder before creation. Creation refuses any existing folder, including an empty non-project folder; it never overwrites or silently renames it. The catalog lists validated manifests and marks invalid projects as unreadable. Paths are immediate child names; parent traversal, absolute paths and symlink aliases are rejected. Serve a resolved project directory explicitly to work elsewhere.

The GUI can start from an empty v2 canvas or create an independent copy of the stream/AXI graph fixture. Example copies retain their semantic IDs and original format versions so their existing bindings and fixed adapter contract still match. Their folder identifies the independent copy; measured evidence is not copied. The user-supplied name labels an empty project and determines its folder; example copies retain fixture labels.

Every project API request, including artifact downloads and cancellation, selects its directory with `x-rtlcanvas-project`. The tab URL retains this key across reload. There is no global mutable current-project variable: opening one project cannot redirect another tab's writes, even if the two graphs initially have identical hashes. Requests without the header retain the original server project for backward compatibility. Existing token and origin checks protect catalog operations as well as edits.

The server still allows one active verification run at a time. Cancellation applies only to its project. The GUI prevents changing projects during its own active run or with uncommitted graph edits/unsubmitted inspector fields. Creation/loading never executes project RTL. A failed creation may leave an incomplete folder for inspection; there is no recursive deletion of existing user directories.

## Execution and remaining limits

The AXI adapter still executes the fixed version 1 fixture contract. New drafts and upgraded/modified hardware require later elaboration work; they are not simulated against unrelated demo RTL. General interface/clock/requirement authoring, agent task export, source-patch review and generic execution remain separate milestones.

The first intent editor handles purpose and one question per line. It does not establish typed requirements, protocol compliance, or completed verification. Temporary form values still require Update then Save to persist. GUI catalog scope is deliberately local; it is not a recursive filesystem browser or a collaboration server.
