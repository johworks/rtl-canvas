import { mkdir, readFile, writeFile, rename, rm, open } from "node:fs/promises";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";
import { assertValid, apply, digest, fail, revision } from "./core.ts";
import type { Project, Revision } from "./types.ts";
const parse = async (path: string) => JSON.parse(await readFile(path, "utf8"));
export async function readProject(directory: string): Promise<Project> {
  const root = resolve(directory),
    m = await parse(join(root, "project.json"));
  if (
    !m ||
    typeof m !== "object" ||
    Array.isArray(m) ||
    Object.keys(m).some(
      (k) => !["format", "version", "design", "view"].includes(k),
    ) ||
    m.format !== "rtl-canvas-project" ||
    m.version !== 0 ||
    typeof m.design !== "string" ||
    typeof m.view !== "string" ||
    !/^[a-f0-9]{64}$/.test(m.design) ||
    !/^[a-f0-9]{64}$/.test(m.view)
  )
    fail("MANIFEST", "Unsupported or malformed project manifest");
  const design = await parse(join(root, "objects", `${m.design}.json`)),
    view = await parse(join(root, "objects", `${m.view}.json`));
  if ((await digest(design)) !== m.design || (await digest(view)) !== m.view)
    fail(
      "INTEGRITY",
      "A content-addressed object was modified; import edited files into a new project instead",
    );
  const p = { design, view };
  assertValid(p);
  return p;
}
async function publish(root: string, p: Project) {
  assertValid(p);
  const rev = await revision(p);
  await mkdir(join(root, "objects"), { recursive: true });
  for (const kind of ["design", "view"] as const) {
    const path = join(root, "objects", `${rev[kind]}.json`);
    try {
      await writeFile(path, JSON.stringify(p[kind], null, 2) + "\n", {
        flag: "wx",
        flush: true,
      });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      if ((await digest(await parse(path))) !== rev[kind])
        fail("INTEGRITY", "Existing object failed integrity validation");
    }
  }
  const objectsDir = await open(join(root, "objects"), "r");
  try {
    await objectsDir.sync();
  } finally {
    await objectsDir.close();
  }
  const temp = join(root, `.manifest-${randomUUID()}.tmp`);
  try {
    await writeFile(
      temp,
      JSON.stringify(
        { format: "rtl-canvas-project", version: 0, ...rev },
        null,
        2,
      ) + "\n",
      { flag: "wx", flush: true },
    );
    await rename(temp, join(root, "project.json"));
    const dir = await open(root, "r");
    try {
      await dir.sync();
    } finally {
      await dir.close();
    }
  } finally {
    await rm(temp, { force: true });
  }
  return rev;
}
async function locked<T>(root: string, fn: () => Promise<T>): Promise<T> {
  const lock = join(root, ".rtlcanvas.lock");
  try {
    await mkdir(lock);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST")
      fail(
        "LOCKED",
        "Another writer is active, or a previous process exited during a save. See docs/USAGE.md for recovery.",
      );
    throw e;
  }
  try {
    return await fn();
  } finally {
    await rm(lock, { recursive: true });
  }
}
export async function createProject(directory: string, p: Project) {
  assertValid(p);
  const root = resolve(directory);
  await mkdir(root, { recursive: true });
  return locked(root, async () => {
    try {
      await readFile(join(root, "project.json"));
      fail("EXISTS", "Project already exists; init will not overwrite it");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
    return publish(root, p);
  });
}
export async function applyToDisk(
  directory: string,
  proposal: unknown,
): Promise<{ project: Project; revision: Revision }> {
  const root = resolve(directory);
  return locked(root, async () => {
    const before = await readProject(root),
      project = await apply(before, proposal);
    return { project, revision: await publish(root, project) };
  });
}
export async function importProject(
  designPath: string,
  viewPath: string,
): Promise<Project> {
  const p = { design: await parse(designPath), view: await parse(viewPath) };
  assertValid(p);
  return p;
}
