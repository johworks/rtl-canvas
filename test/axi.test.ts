import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validate, apply, revision } from "../src/core.ts";
import { createProject } from "../src/store.ts";
import {
  runVerification,
  defaultRunOptions,
  validateOptions,
  listEvidence,
} from "../src/runs.ts";
import type { Project, Proposal } from "../src/types.ts";
const fixture: Project = {
  design: JSON.parse(await readFile("examples/axi-memory/design.json", "utf8")),
  view: JSON.parse(await readFile("examples/axi-memory/view.json", "utf8")),
};
const codes = (p: Project) => validate(p).map((d) => d.code);
test("AXI graph has explicit two-domain crossing, RTL port maps and five channels", () => {
  assert.deepEqual(validate(fixture), []);
  assert.equal(
    new Set(fixture.design.protocols[0].signals.map((s) => s.channel)).size,
    5,
  );
  assert.equal(
    fixture.design.components[1].clock_crossings?.[0].reset_policy,
    "coordinated",
  );
});
test("per-interface domains never allow direct mismatched domain links", () => {
  const p = structuredClone(fixture);
  p.design.connections[0].to = { instance: "memory", interface: "s_axi" };
  assert(codes(p).includes("DOMAIN_CROSSING"));
});
test("multi-domain blocks require declared crossings and existing bindings", () => {
  const p = structuredClone(fixture);
  delete p.design.components[1].clock_crossings;
  assert(codes(p).includes("UNDECLARED_CROSSING"));
  p.design.instances[1].interface_domains!.m_axi = "unknown";
  assert(codes(p).includes("DOMAIN_REF"));
  p.design.instances[1].interface_domains!.absent = "master_clock";
  assert(codes(p).includes("INTERFACE_REF"));
});
test("crossing endpoints and RTL port/source bindings are validated", () => {
  const p = structuredClone(fixture);
  p.design.components[1].clock_crossings![0].to = "missing";
  assert(codes(p).includes("CROSSING_REF"));
  const impl = p.design.components[0].implementation;
  if (impl.status !== "rtl") throw Error();
  delete impl.port_map["m_axi.awaddr"];
  impl.files = ["../outside.sv"];
  assert(codes(p).includes("PORT_MAP"));
  assert(codes(p).includes("SOURCE_PATH"));
});
test("version 0 remains readable and upgrade is explicit and revision checked", async () => {
  const p = structuredClone(fixture);
  p.design.version = 0;
  assert(codes(p).includes("FEATURE_VERSION"));
  const old: Project = {
    design: JSON.parse(
      await readFile("examples/stream-pipeline/design.json", "utf8"),
    ),
    view: JSON.parse(
      await readFile("examples/stream-pipeline/view.json", "utf8"),
    ),
  };
  assert.deepEqual(validate(old), []);
  const proposal: Proposal = {
    format: "rtl-canvas-proposal",
    version: 0,
    id: "upgrade",
    author: "test",
    title: "Upgrade",
    rationale: "Opt into v1",
    base: await revision(old),
    operations: [{ op: "upgrade", version: 1 }],
  };
  const next = await apply(old, proposal);
  assert.equal(next.design.version, 1);
  assert.equal(old.design.version, 0);
  await assert.rejects(() => apply(next, proposal), /STALE_BASE/);
});
test("runner rejects unsupported topology and invalid options before executing tools", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "rtl-unsupported-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const p = structuredClone(fixture);
  p.design.connections = [];
  await createProject(dir, p);
  await assert.rejects(
    () => runVerification(dir, defaultRunOptions),
    /UNSUPPORTED_DESIGN/,
  );
  assert.throws(
    () => validateOptions({ ...defaultRunOptions, period: 0 }),
    /RUN_OPTION/,
  );
  assert.throws(
    () => validateOptions({ ...defaultRunOptions, boundary: "fifo_formal" }),
    /UNSUPPORTED_BOUNDARY/,
  );
  assert.deepEqual(await listEvidence(dir), []);
});

test("missing tools record unsupported execution; layout preserves evidence, design/source changes stale it", async (t) => {
  const { applyToDisk } = await import("../src/store.ts");
  const { writeFile } = await import("node:fs/promises");
  const dir = await mkdtemp(join(tmpdir(), "rtl-evidence-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await createProject(dir, fixture);
  const previousPath = process.env.PATH;
  process.env.PATH = "/no-rtl-tools";
  try {
    const result = await runVerification(dir, defaultRunOptions);
    assert.equal(result.execution, "unsupported");
    assert.equal(result.outcome, "unknown");
    assert.equal(result.tests.length, 0);
    assert.equal((await listEvidence(dir))[0].environment, "unchecked");
    const move: Proposal = {
      format: "rtl-canvas-proposal",
      version: 0,
      id: "move",
      author: "test",
      title: "Move",
      rationale: "Layout only",
      base: await revision(fixture),
      operations: [{ op: "move", instance: "cdc", x: 444, y: 555 }],
    };
    const moved = await applyToDisk(dir, move);
    assert.equal((await listEvidence(dir))[0].freshness, "current");
    const snapshot = join(dir, ".rtlcanvas/runs", result.id, "inputs");
    await writeFile(
      join(snapshot, "examples/axi-memory/rtl/axi_demo_ram.sv"),
      "// changed source\n",
    );
    assert.equal((await listEvidence(dir, snapshot))[0].freshness, "stale");
    const rename: Proposal = {
      ...move,
      id: "rename",
      base: moved.revision,
      operations: [
        {
          op: "put",
          collection: "instances",
          value: { ...fixture.design.instances[0], label: "New label" },
        },
      ],
    };
    await applyToDisk(dir, rename);
    assert.equal((await listEvidence(dir))[0].freshness, "stale");
  } finally {
    if (previousPath === undefined) delete process.env.PATH;
    else process.env.PATH = previousPath;
  }
});
