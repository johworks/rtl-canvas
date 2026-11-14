import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
  apply,
  boundaryMembers,
  diff,
  revision,
  validate,
} from "../src/core.ts";
import { applyToDisk, createProject, readProject } from "../src/store.ts";
import { serve } from "../src/server.ts";
import type { Project, Proposal, Operation } from "../src/types.ts";
const example: Project = {
  design: JSON.parse(
    await readFile("examples/stream-pipeline/design.json", "utf8"),
  ),
  view: JSON.parse(
    await readFile("examples/stream-pipeline/view.json", "utf8"),
  ),
};
const fixture = () => structuredClone(example);
const proposal = async (
  p: Project,
  operations: Operation[],
): Promise<Proposal> => ({
  format: "rtl-canvas-proposal",
  version: 0,
  id: "test",
  author: "test",
  title: "Test change",
  rationale: "Verify actual edits",
  base: await revision(p),
  operations,
});
const codes = (p: Project) => validate(p).map((d) => d.code);
test("example is valid and malformed data returns diagnostics rather than throwing", () => {
  assert.deepEqual(validate(example), []);
  assert.equal(validate({ design: null, view: [] })[0].code, "SCHEMA");
  const p = fixture();
  (p.design as unknown as Record<string, unknown>).surprise = true;
  assert(codes(p).includes("SCHEMA"));
});
test("rejects duplicate IDs, broken endpoints, missing parameters and boundary members", () => {
  const p = fixture();
  p.design.instances.push(p.design.instances[0]);
  p.design.connections[0].to.interface = "missing";
  delete p.design.instances[1].interface_parameters.in.DATA_WIDTH;
  p.design.verification_boundaries[0].members.push("missing");
  assert(codes(p).includes("DUPLICATE_ID"));
  assert(codes(p).includes("ENDPOINT_REF"));
  assert(codes(p).includes("PARAMETER_MISSING"));
  assert(codes(p).includes("BOUNDARY_MEMBER"));
});
test("checks widths, roles, single drivers and clock domains", () => {
  const p = fixture();
  p.design.instances[1].interface_parameters.in.DATA_WIDTH = 64;
  p.design.connections.push({
    ...p.design.connections[0],
    id: "duplicate_link",
  });
  p.design.connections[1].from = { instance: "sink", interface: "in" };
  assert(codes(p).includes("WIDTH_MISMATCH"));
  assert(codes(p).includes("MULTIPLE_CONNECTIONS"));
  assert(codes(p).includes("ROLE_MISMATCH"));
  p.design.clock_domains.push({ ...p.design.clock_domains[0], id: "other" });
  p.design.instances[0].clock_domain = "other";
  assert(codes(p).includes("DOMAIN_CROSSING"));
});
test("null parameter is explicit unresolved intent and not an inferred compatibility pass", () => {
  const p = fixture();
  p.design.instances[1].interface_parameters.in.DATA_WIDTH = null;
  const d = validate(p);
  assert.equal(d[0].code, "UNRESOLVED_WIDTH");
  assert.equal(d[0].severity, "warning");
});
test("hierarchy cycles fail and descendant boundaries expand", () => {
  const p = fixture();
  p.design.instances[2].parent = "fifo";
  assert(boundaryMembers(p.design, "fifo_unit").has("sink"));
  p.design.instances[1].parent = "sink";
  assert(codes(p).includes("HIERARCHY_CYCLE"));
});
test("moving a block changes only view revision and diff", async () => {
  const p = fixture(),
    rev = await revision(p),
    after = await apply(
      p,
      await proposal(p, [{ op: "move", instance: "fifo", x: 444, y: 222 }]),
    );
  const next = await revision(after);
  assert.equal(next.design, rev.design);
  assert.notEqual(next.view, rev.view);
  assert.deepEqual(diff(p, after), {
    semanticChanged: false,
    viewChanged: true,
    changes: [],
  });
  assert.equal(p.view.nodes[1].x, 360);
});
test("transaction validates final graph, keeps IDs and rejects stale and repeated edits", async () => {
  const p = fixture();
  const edit = await proposal(p, [
    { op: "remove", collection: "connections", id: "source_to_fifo" },
    { op: "remove", collection: "connections", id: "fifo_to_sink" },
    {
      op: "put",
      collection: "connections",
      value: {
        id: "bypass",
        from: { instance: "source", interface: "out" },
        to: { instance: "sink", interface: "in" },
      },
    },
  ]);
  const after = await apply(p, edit);
  assert.equal(after.design.connections.length, 1);
  assert.deepEqual(after.design.instances, p.design.instances);
  await assert.rejects(() => apply(after, edit), /STALE_BASE/);
  const invalid = await proposal(p, [
    { op: "remove", collection: "instances", id: "fifo" },
  ]);
  await assert.rejects(() => apply(p, invalid), /ENDPOINT_REF/);
  assert.equal(p.design.instances.length, 3);
});
test("proposal schema rejects missing bases and unknown operations", async () => {
  const edit = await proposal(fixture(), [
    { op: "move", instance: "fifo", x: 1, y: 2 },
  ]);
  await assert.rejects(() => apply(fixture(), { ...edit, base: {} }), /SCHEMA/);
  await assert.rejects(
    () =>
      apply(fixture(), {
        ...edit,
        operations: [{ op: "execute", command: "x" }],
      }),
    /SCHEMA/,
  );
});
test("canonical hashes ignore object key order but include semantic values", async () => {
  const p = fixture(),
    q = fixture();
  q.design.instances[0] = { ...p.design.instances[0], id: "source" };
  assert.deepEqual(await revision(p), await revision(q));
  q.design.instances[0].label = "Renamed";
  assert.notEqual((await revision(p)).design, (await revision(q)).design);
});
test("store persists both layers, prevents overwrite, protects integrity and serializes writers", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-store-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = fixture();
  await createProject(dir, p);
  await assert.rejects(() => createProject(dir, p), /EXISTS/);
  assert.deepEqual(await readProject(dir), p);
  const edit = await proposal(p, [
    { op: "move", instance: "fifo", x: 9, y: 9 },
  ]);
  const results = await Promise.allSettled([
    applyToDisk(dir, edit),
    applyToDisk(dir, edit),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const saved = await readProject(dir);
  assert.equal(saved.view.nodes.find((n) => n.instance === "fifo")?.x, 9);
  assert.deepEqual(saved.design, p.design);
  assert(!(await readdir(dir)).includes(".rtlcanvas.lock"));
  const rev = await revision(saved);
  await writeFile(join(dir, "objects", `${rev.design}.json`), "{}");
  await assert.rejects(() => readProject(dir), /INTEGRITY/);
});
test("invalid transaction leaves manifest and project unchanged", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-invalid-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await createProject(dir, fixture());
  const before = await readFile(join(dir, "project.json"), "utf8");
  await assert.rejects(() => applyToDisk(dir, awaitedInvalid), /SCHEMA/);
  assert.equal(await readFile(join(dir, "project.json"), "utf8"), before);
});
const awaitedInvalid = { format: "not-a-proposal" };
test("local API enforces token/origin, uses shared diagnostics and persists edits", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-http-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await createProject(dir, fixture());
  const { server, url } = await serve(dir, 0);
  t.after(
    () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  );
  const u = new URL(url),
    headers = {
      "x-rtlcanvas-token": u.hash.slice(1),
      "Content-Type": "application/json",
    };
  assert.equal((await fetch(`${u.origin}/api/project`)).status, 403);
  assert.equal(
    (
      await fetch(`${u.origin}/api/project`, {
        headers: { ...headers, Origin: "https://example.org" },
      })
    ).status,
    403,
  );
  const result = await (
    await fetch(`${u.origin}/api/project`, { headers })
  ).json();
  assert.deepEqual(result.project, fixture());
  const bad = await proposal(fixture(), [
    { op: "remove", collection: "instances", id: "fifo" },
  ]);
  const rejected = await fetch(`${u.origin}/api/apply`, {
    method: "POST",
    headers,
    body: JSON.stringify(bad),
  });
  assert.equal(rejected.status, 409);
  assert(
    (await rejected.json()).diagnostics.some(
      (d: { code: string }) => d.code === "ENDPOINT_REF",
    ),
  );
  const edit = await proposal(fixture(), [
    { op: "move", instance: "fifo", x: 777, y: 99 },
  ]);
  const response = await fetch(`${u.origin}/api/apply`, {
    method: "POST",
    headers,
    body: JSON.stringify(edit),
  });
  assert.equal(response.status, 200);
  assert.equal((await readProject(dir)).view.nodes[1].x, 777);
  assert.equal(
    (
      await fetch(`${u.origin}/api/apply`, {
        method: "POST",
        headers,
        body: JSON.stringify(edit),
      })
    ).status,
    409,
  );
});
test("CLI init, propose, preview, apply, diff and export round trip", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "rtl-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(process.execPath, ["dist/cli.js", ...args], {
        encoding: "utf8",
      }),
    );
  const a = join(root, "a"),
    b = join(root, "b");
  cli("init", a);
  cli("init", b);
  assert.equal(cli("validate", a, "--json").valid, true);
  const ops = join(root, "ops.json"),
    file = join(root, "proposal.json");
  await writeFile(
    ops,
    JSON.stringify([{ op: "move", instance: "fifo", x: 22, y: 44 }]),
  );
  cli("propose", a, ops, file);
  assert.equal(cli("preview", a, file).diff.semanticChanged, false);
  cli("apply", a, file);
  assert.equal(cli("diff", b, a).viewChanged, true);
  assert.equal(cli("inspect", a).project.view.nodes[1].x, 22);
  const exported = join(root, "exported");
  cli("export", a, exported);
  const c = join(root, "c");
  cli(
    "init",
    c,
    "--from",
    join(exported, "design.json"),
    join(exported, "view.json"),
  );
  assert.deepEqual(cli("inspect", a).revision, cli("inspect", c).revision);
});

test("manifest rejects null and unknown properties with a typed diagnostic", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-manifest-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await createProject(dir, fixture());
  const path = join(dir, "project.json"),
    manifest = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, "null");
  await assert.rejects(() => readProject(dir), /MANIFEST/);
  await writeFile(path, JSON.stringify({ ...manifest, unexpected: "value" }));
  await assert.rejects(() => readProject(dir), /MANIFEST/);
});
