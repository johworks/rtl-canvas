#!/usr/bin/env node
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, join, basename } from "node:path";
import { blankProject, draftBlockOperations } from "./authoring.ts";
import { fileURLToPath } from "node:url";
import { apply, diff, ProjectError, revision, validate } from "./core.ts";
import {
  applyToDisk,
  createProject,
  importProject,
  readProject,
} from "./store.ts";
import {
  runVerification,
  listEvidence,
  defaultRunOptions,
  type RunOptions,
} from "./runs.ts";
import { serve } from "./server.ts";
const usage = `RTL Canvas — shared graph tools\n\n  init <directory> [--empty [name] | --from <design.json> <view.json>]\n  add-block <directory> <name> [--intent text] [--question text]\n  inspect <directory> [--json]\n  validate <directory> [--json]\n  diff <before-directory> <after-directory> [--json]\n  propose <directory> <operations.json> <proposal.json>\n  preview <directory> <proposal.json> [--json]\n  apply <directory> <proposal.json> [--json]\n  export <directory> <new-output-directory>\n  simulate <directory> [--backend verilator|icarus] [--boundary name] [--seed N] [--period N] [--phase N] [--timeout seconds] [--fault]
  evidence <directory> [--json]
  serve <directory> [--port <port>]\n\npropose creates a revision-bound proposal. Edit its author/title/rationale before sharing.\nAll results are JSON; --json is accepted for scripts. Exit 1: validation/conflict; 2: usage/IO.\n`;
const json = (x: unknown) => console.log(JSON.stringify(x, null, 2));
try {
  const args = process.argv.slice(2).filter((a) => a !== "--json"),
    [command, directory, ...rest] = args;
  if (!command || command === "--help" || command === "help") {
    console.log(usage);
  } else {
    if (!directory) throw new Error(usage);
    if (command === "init") {
      if (
        rest.length &&
        !(rest[0] === "--from" && rest.length === 3) &&
        !(rest[0] === "--empty" && rest.length <= 2)
      )
        throw new Error(usage);
      const example = fileURLToPath(
        new URL("../examples/stream-pipeline/", import.meta.url),
      );
      const project =
        rest[0] === "--empty"
          ? blankProject(rest[1] ?? basename(resolve(directory)))
          : await importProject(
              rest[1] ?? join(example, "design.json"),
              rest[2] ?? join(example, "view.json"),
            );
      json({
        directory: resolve(directory),
        revision: await createProject(directory, project),
      });
    } else if (command === "add-block") {
      const [name, ...flags] = rest;
      if (!name || flags.length % 2) throw new Error(usage);
      const input: { name: string; intent?: string; question?: string } = {
        name,
      };
      for (let i = 0; i < flags.length; i += 2) {
        if (!["--intent", "--question"].includes(flags[i]))
          throw new Error(usage);
        input[flags[i].slice(2) as "intent" | "question"] = flags[i + 1];
      }
      const project = await readProject(directory);
      const proposal = {
        format: "rtl-canvas-proposal",
        version: 0,
        id: "draft_" + Date.now(),
        author: "local CLI",
        title: "Create " + name,
        rationale: "Create an unfinished block for iterative refinement.",
        base: await revision(project),
        operations: draftBlockOperations(project, input),
      };
      json(await applyToDisk(directory, proposal));
    } else if (command === "serve") {
      if (rest.length && (rest[0] !== "--port" || rest.length !== 2))
        throw new Error(usage);
      const port = rest[1] === undefined ? 4317 : Number(rest[1]);
      if (!Number.isInteger(port) || port < 0 || port > 65535)
        throw new Error("Invalid port");
      const { url } = await serve(directory, port);
      console.log(
        `RTL Canvas: ${url}\nLocal project: ${resolve(directory)}\nCtrl+C to stop.`,
      );
    } else if (["inspect", "validate"].includes(command)) {
      if (rest.length) throw new Error(usage);
      const project = await readProject(directory),
        diagnostics = validate(project);
      json(
        command === "inspect"
          ? { project, revision: await revision(project), diagnostics }
          : {
              valid: !diagnostics.some((d) => d.severity === "error"),
              diagnostics,
              revision: await revision(project),
            },
      );
    } else if (command === "simulate") {
      const options = { ...defaultRunOptions };
      for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];
        if (arg === "--fault") {
          options.fault = true;
          continue;
        }
        if (
          ![
            "--backend",
            "--boundary",
            "--seed",
            "--period",
            "--phase",
            "--timeout",
          ].includes(arg) ||
          rest[i + 1] === undefined
        )
          throw new Error(usage);
        const key = arg.slice(2);
        const value = rest[++i];
        if (key === "backend") options.backend = value as RunOptions["backend"];
        else if (key === "boundary") options.boundary = value;
        else
          (options as unknown as Record<string, unknown>)[key] = Number(value);
      }
      const controller = new AbortController();
      const cancel = () => controller.abort();
      process.once("SIGINT", cancel);
      process.once("SIGTERM", cancel);
      try {
        const result = await runVerification(
          directory,
          options,
          controller.signal,
        );
        json(result);
        if (result.outcome !== "pass") process.exitCode = 1;
      } finally {
        process.removeListener("SIGINT", cancel);
        process.removeListener("SIGTERM", cancel);
      }
    } else if (command === "evidence") {
      if (rest.length) throw new Error(usage);
      json(await listEvidence(directory));
    } else if (command === "diff") {
      if (rest.length !== 1) throw new Error(usage);
      json(diff(await readProject(directory), await readProject(rest[0])));
    } else if (command === "propose") {
      if (rest.length !== 2) throw new Error(usage);
      const project = await readProject(directory),
        operations = JSON.parse(await readFile(rest[0], "utf8"));
      const proposal = {
        format: "rtl-canvas-proposal",
        version: 0,
        id: `proposal_${Date.now()}`,
        author: "cli",
        title: "Proposed graph changes",
        rationale: "Review these operations before applying.",
        base: await revision(project),
        operations,
      };
      await apply(project, proposal);
      await writeFile(rest[1], JSON.stringify(proposal, null, 2) + "\n", {
        flag: "wx",
      });
      json({ proposal: resolve(rest[1]), base: proposal.base });
    } else if (command === "preview" || command === "apply") {
      if (rest.length !== 1) throw new Error(usage);
      const proposal = JSON.parse(await readFile(rest[0], "utf8"));
      if (command === "apply") json(await applyToDisk(directory, proposal));
      else {
        const before = await readProject(directory),
          after = await apply(before, proposal);
        json({
          diff: diff(before, after),
          diagnostics: validate(after),
          project: after,
        });
      }
    } else if (command === "export") {
      if (rest.length !== 1) throw new Error(usage);
      const project = await readProject(directory);
      await mkdir(rest[0]);
      for (const key of ["design", "view"] as const)
        await writeFile(
          join(rest[0], `${key}.json`),
          JSON.stringify(project[key], null, 2) + "\n",
          { flag: "wx" },
        );
      json({ directory: resolve(rest[0]) });
    } else throw new Error(usage);
  }
} catch (e) {
  json(
    e instanceof ProjectError
      ? { diagnostics: e.diagnostics }
      : { error: (e as Error).message },
  );
  process.exitCode = e instanceof ProjectError ? 1 : 2;
}
