// A local catalog of adjacent projects. Selection is per request, never global.
import { lstat, mkdir, readdir, realpath, access } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { blankProject } from "./authoring.ts";
import { createProject, importProject, readProject } from "./store.ts";
import { fail } from "./core.ts";
export function catalogKey(key: string) {
  if (typeof key !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(key))
    fail("PROJECT_PATH", "Choose a project folder from this workspace");
  return key;
}
export async function catalogProject(workspace: string, key: string) {
  const path = join(workspace, catalogKey(key));
  if ((await lstat(path)).isSymbolicLink())
    fail(
      "PROJECT_PATH",
      "Project symlinks are not opened through the catalog; serve their resolved directory explicitly",
    );
  const actual = await realpath(path);
  if (dirname(actual) !== workspace)
    fail(
      "PROJECT_PATH",
      "Project must be an immediate child of this workspace",
    );
  return actual;
}
export async function listProjects(workspace: string) {
  const entries = await readdir(workspace, { withFileTypes: true });
  const projects = await Promise.all(
    entries
      .filter(
        (e) => e.isDirectory() && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(e.name),
      )
      .map(async (e) => {
        const root = join(workspace, e.name);
        try {
          await access(join(root, "project.json"));
        } catch {
          return null;
        }
        try {
          const p = await readProject(root);
          return {
            key: e.name,
            label: p.design.label ?? p.design.id,
            version: p.design.version,
          };
        } catch {
          return {
            key: e.name,
            label: e.name,
            error: "Project is invalid or unreadable; inspect it with the CLI.",
          };
        }
      }),
  );
  return projects
    .filter((p) => p !== null)
    .sort((a, b) => a.label.localeCompare(b.label));
}
export async function createCatalogProject(
  workspace: string,
  name: string,
  template: string = "empty",
) {
  const blank = blankProject(name),
    key = blank.design.id;
  if (!["empty", "stream-pipeline", "axi-memory"].includes(template))
    fail("PROJECT_TEMPLATE", "Unknown project template");
  const project =
    template === "empty"
      ? blank
      : await importProject(
          fileURLToPath(
            new URL(`../examples/${template}/design.json`, import.meta.url),
          ),
          fileURLToPath(
            new URL(`../examples/${template}/view.json`, import.meta.url),
          ),
        );
  // Reference examples keep their semantic identity and adapter contract.
  // The catalog folder identifies this independent copy.
  const root = resolve(workspace, key);
  try {
    await mkdir(root);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST")
      fail(
        "EXISTS",
        "That folder already exists; choose another project name or open the existing project",
      );
    throw error;
  }
  await createProject(root, project);
  return { key, directory: root };
}
