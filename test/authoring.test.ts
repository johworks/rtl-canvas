import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  readFile,
  writeFile,
  mkdir,
  symlink,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { blankProject, draftBlockOperations } from "../src/authoring.ts";
import { apply, validate, revision } from "../src/core.ts";
import { createProject, readProject } from "../src/store.ts";
import {
  catalogProject,
  createCatalogProject,
  listProjects,
} from "../src/projects.ts";
import { serve } from "../src/server.ts";
import type { Project, Operation, Proposal } from "../src/types.ts";
async function proposal(
  p: Project,
  operations: Operation[],
): Promise<Proposal> {
  return {
    format: "rtl-canvas-proposal",
    version: 0,
    id: "authoring_test",
    author: "test",
    title: "Draft",
    rationale: "Test draft authoring",
    base: await revision(p),
    operations,
  };
}
async function fixture(name: string): Promise<Project> {
  return {
    design: JSON.parse(await readFile(`examples/${name}/design.json`, "utf8")),
    view: JSON.parse(await readFile(`examples/${name}/view.json`, "utf8")),
  };
}
const codes = (p: Project) => validate(p).map((d) => d.code);
test("empty v2 projects and draft blocks persist explicit undecided intent without fake hardware", async (t) => {
  const p = blankProject("Receive subsystem");
  assert.deepEqual(validate(p), []);
  assert.equal(p.design.version, 2);
  const next = await apply(
    p,
    await proposal(
      p,
      draftBlockOperations(p, {
        name: "CDC buffer",
        intent: "Preserve order",
        question: "Flush on reset?",
      }),
    ),
  );
  assert.equal(p.design.instances.length, 0);
  assert.equal(next.design.clock_domains.length, 0);
  assert.equal(next.design.protocols.length, 0);
  assert.equal(next.design.instances[0].clock_domain, null);
  assert.deepEqual(next.design.components[0].interfaces, []);
  assert.deepEqual(next.design.components[0].open_questions, [
    "Flush on reset?",
  ]);
  assert.equal(
    next.design.components[0].implementation.status,
    "unimplemented",
  );
  assert(
    validate(next).some(
      (d) => d.code === "UNRESOLVED_DOMAIN" && d.severity === "warning",
    ),
  );
  assert(!validate(next).some((d) => d.severity === "error"));
  const twice = await apply(
    next,
    await proposal(next, draftBlockOperations(next, { name: "CDC buffer" })),
  );
  assert.equal(twice.design.instances[1].id, "cdc_buffer_2");
  const dir = await mkdtemp(join(tmpdir(), "rtl-draft-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await createProject(dir, twice);
  assert.deepEqual(await readProject(dir), twice);
});
test("old formats remain unchanged and require explicit v2 upgrades; downgrades fail", async () => {
  for (const name of ["stream-pipeline", "axi-memory"]) {
    const p = await fixture(name);
    const before = await revision(p);
    assert.deepEqual(validate(p), []);
    const invalid = structuredClone(p);
    invalid.design.components[0].intent = "Draft";
    assert(codes(invalid).includes("FEATURE_VERSION"));
    const ops = draftBlockOperations(p, { name: "Next block" });
    assert.deepEqual(ops[0], { op: "upgrade", version: 2 });
    const next = await apply(p, await proposal(p, ops));
    assert.equal(next.design.version, 2);
    assert.deepEqual(await revision(p), before);
    const down = await proposal(next, [{ op: "upgrade", version: 1 }]);
    await assert.rejects(() => apply(next, down), /FORMAT_DOWNGRADE/);
  }
});
// Domain equality must not equate two unresolved clocks with a checked connection.
test("unresolved connection domains are warnings while known mismatches and dangling references still fail", async () => {
  const p = await fixture("stream-pipeline");
  p.design.version = 2;
  p.design.instances[0].clock_domain = null;
  p.design.instances[1].clock_domain = null;
  assert(codes(p).includes("UNRESOLVED_CONNECTION_DOMAIN"));
  assert(!codes(p).includes("DOMAIN_CROSSING"));
  p.design.instances[0].clock_domain = "missing";
  assert(codes(p).includes("DOMAIN_REF"));
  const axi = await fixture("axi-memory");
  axi.design.version = 2;
  axi.design.connections[0].to = { instance: "memory", interface: "s_axi" };
  assert(codes(axi).includes("DOMAIN_CROSSING"));
});
test("built CLI creates blank projects and applies shared block authoring operations", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-draft-cli-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(process.execPath, ["dist/cli.js", ...args], {
        encoding: "utf8",
      }),
    );
  cli("init", dir, "--empty", "My empty design");
  cli(
    "add-block",
    dir,
    "Receive buffer",
    "--intent",
    "Hold packets",
    "--question",
    "Which depth?",
  );
  const stored = cli("inspect", dir);
  assert.equal(stored.project.design.label, "My empty design");
  assert.equal(stored.project.design.instances[0].clock_domain, null);
  assert.equal(stored.project.design.components[0].intent, "Hold packets");
  assert.equal(cli("validate", dir).valid, true);
  assert.throws(() => cli("init", dir, "--empty"));
});
test("catalog does not overwrite folders, traverse paths, or follow project symlinks", async (t) => {
  const workspace = await realpath(
    await mkdtemp(join(tmpdir(), "rtl-catalog-")),
  );
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const a = await createCatalogProject(workspace, "My project");
  assert.equal(a.key, "my_project");
  await assert.rejects(
    () => createCatalogProject(workspace, "My project"),
    /EXISTS/,
  );
  await mkdir(join(workspace, "occupied"));
  await writeFile(join(workspace, "occupied", "keep"), "keep");
  await assert.rejects(
    () => createCatalogProject(workspace, "occupied"),
    /EXISTS/,
  );
  assert.equal(
    await readFile(join(workspace, "occupied", "keep"), "utf8"),
    "keep",
  );
  for (const path of ["..", "../escape", "/tmp", "a/b"])
    await assert.rejects(() => catalogProject(workspace, path), /PROJECT_PATH/);
  await symlink(a.directory, join(workspace, "alias"));
  await assert.rejects(
    () => catalogProject(workspace, "alias"),
    /PROJECT_PATH/,
  );
  await mkdir(join(workspace, "broken"));
  await writeFile(join(workspace, "broken", "project.json"), "{}");
  assert(
    (await listProjects(workspace)).find((p) => p.key === "broken")?.error,
  );
  await assert.rejects(
    () => createCatalogProject(workspace, "bad", "unknown"),
    /PROJECT_TEMPLATE/,
  );
  const copy = await createCatalogProject(workspace, "AXI copy", "axi-memory");
  assert.deepEqual(
    await readProject(copy.directory),
    await fixture("axi-memory"),
  );
});
test("project API selection is per request, authenticated and isolated between identical starting graphs", async (t) => {
  const workspace = await realpath(
    await mkdtemp(join(tmpdir(), "rtl-project-api-")),
  );
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const original = blankProject("Same graph");
  await createProject(join(workspace, "first"), original);
  await createProject(join(workspace, "second"), original);
  const { server, url } = await serve(join(workspace, "first"), 0);
  t.after(
    () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  );
  const u = new URL(url);
  const headers = {
    "x-rtlcanvas-token": u.hash.slice(1),
    "Content-Type": "application/json",
  };
  const request = (path: string, key = "", body?: unknown) =>
    fetch(u.origin + "/api/" + path, {
      headers: { ...headers, "x-rtlcanvas-project": key },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
  assert.equal((await fetch(u.origin + "/api/projects")).status, 403);
  assert.equal((await request("project", "../first")).status, 409);
  const created = await request("projects", "", { name: "Third project" });
  assert.equal(created.status, 201);
  const change = await proposal(
    original,
    draftBlockOperations(original, { name: "Only second" }),
  );
  assert.equal((await request("apply", "second", change)).status, 200);
  assert.equal(
    (await (await request("project", "first")).json()).project.design.instances
      .length,
    0,
  );
  assert.equal(
    (await (await request("project", "second")).json()).project.design.instances
      .length,
    1,
  );
  assert.equal((await (await request("project")).json()).location.key, "first");
  assert.equal((await (await request("projects")).json()).projects.length, 3);
  assert.equal(
    (await request("projects", "", { name: "Third project" })).status,
    409,
  );
});
