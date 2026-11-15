// Local execution orchestration. Tool-specific behavior belongs to the adapter,
// never to the graph model. The first adapter supports the fixed AXI demo only.
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, createHash } from "node:crypto";
import { canonical, digest, fail } from "./core.ts";
import { readProject } from "./store.ts";
import type { Design } from "./types.ts";
export const sourceRoot = resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);
export const backends = {
  verilator: { executable: "verilator", args: ["--version"] },
  icarus: { executable: "iverilog", args: ["-V"] },
} as const;
export interface RunOptions {
  backend: "verilator" | "icarus";
  boundary: string;
  seed: number;
  period: number;
  phase: number;
  fault: boolean;
  timeout: number;
}
export const defaultRunOptions: RunOptions = {
  backend: "verilator",
  boundary: "memory_system",
  seed: 1,
  period: 14,
  phase: 3,
  fault: false,
  timeout: 180,
};
export interface Evidence {
  format: "rtl-canvas-evidence";
  version: 0;
  id: string;
  boundary: string;
  kind: "simulation";
  design: string;
  source_digest: string;
  tools: Record<string, string>;
  options: RunOptions;
  started: string;
  finished?: string;
  execution:
    | "running"
    | "completed"
    | "error"
    | "timeout"
    | "cancelled"
    | "unsupported";
  outcome: "pass" | "fail" | "unknown";
  tests: { name: string; passed: boolean }[];
  observed_goals: string[];
  artifacts: string[];
  error?: string;
}
export interface EvidenceView extends Evidence {
  freshness: "current" | "stale";
  environment: "checked" | "unchecked" | "changed";
}
const files = [
  "examples/axi-memory/design.json",
  "examples/axi-memory/tests/run.py",
  "examples/axi-memory/tests/test_axi_demo.py",
  ...[
    "axi_demo_ram",
    "axi_demo_master",
    "axi_demo_cdc",
    "axi_demo_transport",
    "axi_demo_system",
  ].map((n) => `examples/axi-memory/rtl/${n}.sv`),
  "vendor/verilog-axis/axis_async_fifo.v",
  "flake.lock",
  "nix/cocotbext-axi.nix",
  "flake.nix",
  "src/runs.ts",
  "package-lock.json",
];
function contract(design: Design) {
  return {
    id: design.id,
    version: design.version,
    protocols: design.protocols,
    clock_domains: design.clock_domains,
    components: design.components.map(({ label: _, ...c }) => c),
    instances: design.instances.map(({ label: _, ...i }) => i),
    connections: design.connections,
  };
}
export function validateOptions(o: RunOptions) {
  if (!Object.hasOwn(backends, o.backend))
    fail("BACKEND", "Choose verilator or icarus");
  if (
    !["ram_unit", "master_unit", "cdc_transport", "memory_system"].includes(
      o.boundary,
    )
  )
    fail("UNSUPPORTED_BOUNDARY", "No simulation adapter for this boundary");
  for (const [k, n, min, max] of [
    ["seed", o.seed, 0, 2147483647],
    ["period", o.period, 4, 100],
    ["phase", o.phase, 1, 100],
    ["timeout", o.timeout, 1, 3600],
  ] as const)
    if (!Number.isInteger(n) || n < min || n > max)
      fail("RUN_OPTION", `${k} must be an integer between ${min} and ${max}`);
  if (typeof o.fault !== "boolean") fail("RUN_OPTION", "fault must be boolean");
  if (o.fault && !["ram_unit", "memory_system"].includes(o.boundary))
    fail(
      "RUN_OPTION",
      "Fault injection is supported for RAM/system tests only",
    );
}
async function inputs(root: string) {
  const data = await Promise.all(
    files.map(async (path) => ({
      path,
      bytes: await readFile(join(root, path)),
    })),
  );
  const hashes = Object.fromEntries(
    data.map((f) => [
      f.path,
      createHash("sha256").update(f.bytes).digest("hex"),
    ]),
  );
  return { data, hashes, digest: await digest(hashes) };
}
async function capture(
  command: string,
  args: readonly string[],
): Promise<string> {
  return new Promise((ok, no) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 10000);
    child.stdout.on("data", (d) => (text += d));
    child.stderr.on("data", (d) => (text += d));
    child.once("error", (e) => {
      clearTimeout(timer);
      no(e);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code === 0) ok(text.trim());
      else no(new Error(`${command} probe failed: ${text.slice(0, 500)}`));
    });
  });
}
export async function probe(backend: keyof typeof backends) {
  const b = backends[backend];
  const [tool, python] = await Promise.all([
    capture(b.executable, b.args),
    capture("python", [
      "-c",
      'import sys,importlib.metadata as m; print(sys.version); print("cocotb="+m.version("cocotb")); print("cocotbext-axi="+m.version("cocotbext-axi")); print("cocotb-bus="+m.version("cocotb-bus"))',
    ]),
  ]);
  return { simulator: tool, python };
}
async function artifacts(dir: string, prefix = ""): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) {
      if (entry.name !== "inputs" && entry.name !== "__pycache__")
        result.push(...(await artifacts(join(dir, entry.name), rel + "/")));
    } else if (/\.(log|xml|vcd|fst|json)$/.test(entry.name)) result.push(rel);
  }
  return result.sort();
}
async function save(dir: string, e: Evidence) {
  await writeFile(join(dir, "result.json"), JSON.stringify(e, null, 2) + "\n", {
    flush: true,
  });
}
export async function runVerification(
  projectDir: string,
  options: RunOptions,
  signal?: AbortSignal,
  root = sourceRoot,
): Promise<Evidence> {
  validateOptions(options);
  const project = await readProject(projectDir);
  const expected = JSON.parse(
    await readFile(join(root, "examples/axi-memory/design.json"), "utf8"),
  ) as Design;
  if (canonical(contract(project.design)) !== canonical(contract(expected)))
    fail(
      "UNSUPPORTED_DESIGN",
      "This adapter only elaborates the fixed AXI demo topology, interfaces and RTL bindings. Changed hardware needs a matching adapter/elaboration contract.",
    );
  const spec = project.design.verification_specs.find(
    (s) => s.boundary === options.boundary && s.kind === "simulation",
  );
  const expectedScope = expected.verification_boundaries.find(
    (b) => b.id === options.boundary,
  );
  const actualScope = project.design.verification_boundaries.find(
    (b) => b.id === options.boundary,
  );
  if (
    !spec ||
    canonical(spec) !==
      canonical(
        expected.verification_specs.find(
          (s) => s.boundary === options.boundary && s.kind === "simulation",
        ),
      ) ||
    canonical(actualScope) !== canonical(expectedScope)
  )
    fail(
      "UNSUPPORTED_BOUNDARY",
      "Boundary membership does not match the adapter DUT scope",
    );
  const input = await inputs(root),
    id = `run_${randomUUID().replaceAll("-", "")}`,
    dir = join(resolve(projectDir), ".rtlcanvas/runs", id);
  await mkdir(join(dir, "inputs"), { recursive: true });
  const e: Evidence = {
    format: "rtl-canvas-evidence",
    version: 0,
    id,
    boundary: options.boundary,
    kind: "simulation",
    design: await digest(project.design),
    source_digest: input.digest,
    tools: {},
    options,
    started: new Date().toISOString(),
    execution: "running",
    outcome: "unknown",
    tests: [],
    observed_goals: [],
    artifacts: [],
  };
  // Snapshot exact bytes before launch. Subsequent source edits cannot race the run.
  for (const f of input.data) {
    const dest = join(dir, "inputs", f.path);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, f.bytes);
  }
  await writeFile(
    join(dir, "design.json"),
    JSON.stringify(project.design, null, 2) + "\n",
  );
  await writeFile(
    join(dir, "inputs.json"),
    JSON.stringify(input.hashes, null, 2) + "\n",
  );
  const args = [
    join(dir, "inputs/examples/axi-memory/tests/run.py"),
    "--sim",
    options.backend,
    "--boundary",
    options.boundary,
    "--root",
    join(dir, "inputs"),
    "--output",
    dir,
    "--seed",
    String(options.seed),
    "--period",
    String(options.period),
    "--phase",
    String(options.phase),
    ...(options.fault ? ["--fault"] : []),
  ];
  await writeFile(
    join(dir, "command.json"),
    JSON.stringify({ executable: "python", args, cwd: dir }, null, 2) + "\n",
  );
  await save(dir, e);
  try {
    try {
      e.tools = await probe(options.backend);
    } catch (error) {
      e.execution = "unsupported";
      e.error = `Toolchain unavailable: ${(error as Error).message}. Enter nix develop .#sim.`;
      return e;
    }
    if (signal?.aborted) {
      e.execution = "cancelled";
      return e;
    }
    await save(dir, e);
    let timedOut = false,
      cancelled = false;
    const code = await new Promise<number | null>((ok, no) => {
      const log = createWriteStream(join(dir, "tool.log"));
      const child = spawn("python", args, {
        cwd: dir,
        stdio: ["ignore", "pipe", "pipe"],
        detached: true,
      });
      child.stdout.pipe(log, { end: false });
      child.stderr.pipe(log, { end: false });
      const stop = () => {
        try {
          if (child.pid) process.kill(-child.pid, "SIGKILL");
        } catch {
          /* group already exited */
        }
      };
      const abort = () => {
        cancelled = true;
        stop();
      };
      const timer = setTimeout(() => {
        timedOut = true;
        stop();
      }, options.timeout * 1000);
      signal?.addEventListener("abort", abort, { once: true });
      if (signal?.aborted) abort();
      child.once("error", (error) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        log.end();
        no(error);
      });
      child.once("close", (code) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        log.end(() => ok(code));
      });
    });
    if (timedOut) e.execution = "timeout";
    else if (cancelled) e.execution = "cancelled";
    else {
      const result = JSON.parse(
        await readFile(join(dir, "adapter-result.json"), "utf8"),
      );
      if (
        !["completed", "error"].includes(result.execution) ||
        !["pass", "fail", "unknown"].includes(result.outcome) ||
        !Array.isArray(result.tests)
      )
        throw new Error("Malformed adapter result");
      e.execution = result.execution;
      e.outcome = result.outcome;
      e.tests = result.tests;
      e.error = result.error;
      if (
        e.execution === "completed" &&
        (!e.tests.length ||
          (e.outcome === "pass" && e.tests.some((t) => !t.passed)))
      )
        throw new Error("Adapter did not supply consistent test evidence");
      if (code !== 0 && e.outcome === "pass")
        throw new Error("Adapter process failed despite a passing result");
      try {
        const obs = JSON.parse(
          await readFile(join(dir, "observations.json"), "utf8"),
        );
        e.observed_goals = obs.observed_goals.filter(
          (x: unknown) => typeof x === "string",
        );
      } catch {
        /* failures may have no complete observations */
      }
    }
  } catch (error) {
    e.execution = "error";
    e.outcome = "unknown";
    e.error = (error as Error).message;
  } finally {
    e.finished = new Date().toISOString();
    e.artifacts = await artifacts(dir);
    await save(dir, e);
  }
  return e;
}
export async function listEvidence(
  projectDir: string,
  root = sourceRoot,
): Promise<EvidenceView[]> {
  const project = await readProject(projectDir),
    design = await digest(project.design);
  const runs = join(resolve(projectDir), ".rtlcanvas/runs");
  let names: string[];
  try {
    names = await readdir(runs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const source = await inputs(root);
  const results: EvidenceView[] = [];
  const toolCache = new Map<string, Record<string, string> | null>();
  for (const id of names.filter((n) => /^run_[a-f0-9]{32}$/.test(n))) {
    let e: Evidence;
    try {
      e = JSON.parse(await readFile(join(runs, id, "result.json"), "utf8"));
    } catch {
      continue;
    }
    if (!Object.hasOwn(backends, e.options.backend)) continue;
    if (!toolCache.has(e.options.backend)) {
      try {
        toolCache.set(e.options.backend, await probe(e.options.backend));
      } catch {
        toolCache.set(e.options.backend, null);
      }
    }
    const tools = toolCache.get(e.options.backend),
      environment = tools
        ? canonical(tools) === canonical(e.tools)
          ? "checked"
          : "changed"
        : "unchecked";
    results.push({
      ...e,
      freshness:
        e.design === design &&
        e.source_digest === source.digest &&
        environment !== "changed"
          ? "current"
          : "stale",
      environment,
    });
  }
  return results.sort((a, b) => b.started.localeCompare(a.started));
}
export async function artifactPath(
  projectDir: string,
  id: string,
  path: string,
) {
  if (
    !/^run_[a-f0-9]{32}$/.test(id) ||
    !path ||
    path.split(/[\\/]/).some((p) => p === ".." || p === ".") ||
    path.startsWith("/")
  )
    fail("ARTIFACT", "Invalid artifact path");
  const dir = join(resolve(projectDir), ".rtlcanvas/runs", id),
    e = JSON.parse(
      await readFile(join(dir, "result.json"), "utf8"),
    ) as Evidence;
  if (!e.artifacts.includes(path))
    fail("ARTIFACT", "Artifact is not in the run manifest");
  const file = join(dir, path);
  if ((await stat(file)).size > 50_000_000)
    fail(
      "ARTIFACT",
      "Artifact exceeds browser download limit; open it from the local run directory",
    );
  return file;
}
