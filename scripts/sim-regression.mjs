// Requires nix develop .#sim. Real simulator runs, never mocked evidence.
import { spawn } from "node:child_process";
const project = process.argv[2] ?? ".local/axi-memory";
const failures = [];
async function run(args, expected = "pass") {
  const child = spawn(
    process.execPath,
    ["dist/cli.js", "simulate", project, ...args],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  let stdout = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  const code = await new Promise((ok, no) => {
    child.once("error", no);
    child.once("close", ok);
  });
  let result;
  try {
    result = JSON.parse(stdout);
  } catch {
    throw new Error(stdout);
  }
  const good =
    result.outcome === expected &&
    result.execution === "completed" &&
    (expected === "pass" ? code === 0 : code === 1);
  console.log(
    `${good ? "PASS" : "FAIL"} ${args.join(" ")}: ${result.execution}/${result.outcome} ${result.id ?? ""}`,
  );
  if (!good) failures.push(result);
}
for (const sim of ["icarus", "verilator"]) {
  for (const boundary of [
    "ram_unit",
    "master_unit",
    "cdc_transport",
    "memory_system",
  ])
    await run(["--backend", sim, "--boundary", boundary]);
  for (const period of ["6", "22"])
    await run([
      "--backend",
      sim,
      "--boundary",
      "cdc_transport",
      "--period",
      period,
      "--phase",
      "2",
      "--seed",
      "73",
    ]);
  await run(
    ["--backend", sim, "--boundary", "memory_system", "--fault"],
    "fail",
  );
  // Leave the demo's latest system result green after exercising a genuine failure.
  await run(["--backend", sim, "--boundary", "memory_system", "--seed", "73"]);
}
if (failures.length) {
  console.error(JSON.stringify(failures, null, 2));
  process.exitCode = 1;
}
