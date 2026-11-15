// Shared authoring operations for GUI and CLI. Drafts never fabricate hardware.
import { assertValid, fail } from "./core.ts";
import type { Project, Operation } from "./types.ts";
export function identifier(label: string) {
  const value = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return /^[a-z]/.test(value) ? value : `design_${value || "untitled"}`;
}
export function blankProject(name: string): Project {
  if (typeof name !== "string" || !name.trim())
    fail("PROJECT_NAME", "Enter a project name");
  const id = identifier(name);
  const p: Project = {
    design: {
      format: "rtl-canvas-design",
      version: 2,
      id,
      label: name.trim(),
      protocols: [],
      clock_domains: [],
      components: [],
      instances: [],
      connections: [],
      verification_boundaries: [],
      verification_specs: [],
    },
    view: {
      format: "rtl-canvas-view",
      version: 0,
      design: id,
      id: "overview",
      nodes: [],
      visible_boundaries: [],
    },
  };
  assertValid(p);
  return p;
}
export function draftBlockOperations(
  project: Project,
  input: { name: string; intent?: string; question?: string },
): Operation[] {
  if (!input.name?.trim()) fail("BLOCK_NAME", "Enter a block name");
  const unique = (stem: string, ids: string[]) => {
    let id = stem,
      n = 2;
    while (ids.includes(id)) id = stem + "_" + n++;
    return id;
  };
  const id = unique(
    identifier(input.name),
    project.design.instances.map((i) => i.id),
  );
  const component = unique(
    id + "_def",
    project.design.components.map((c) => c.id),
  );
  return [
    ...(project.design.version < 2
      ? [{ op: "upgrade", version: 2 } as const]
      : []),
    {
      op: "put",
      collection: "components",
      value: {
        id: component,
        label: input.name.trim(),
        implementation: { status: "unimplemented" },
        interfaces: [],
        ...(input.intent?.trim() ? { intent: input.intent.trim() } : {}),
        ...(input.question?.trim()
          ? { open_questions: [input.question.trim()] }
          : {}),
      },
    },
    {
      op: "put",
      collection: "instances",
      value: {
        id,
        label: input.name.trim(),
        component,
        clock_domain: null,
        interface_parameters: {},
      },
    },
    {
      op: "move",
      instance: id,
      x: 80,
      y: Math.max(0, ...project.view.nodes.map((n) => n.y)) + 180,
    },
  ];
}
