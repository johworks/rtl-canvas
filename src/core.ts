import checks from "./validators.cjs";
import type {
  Project,
  Design,
  View,
  Proposal,
  Revision,
  Diagnostic,
  Collection,
  Entity,
  Endpoint,
} from "./types.ts";
export const collections: Collection[] = [
  "protocols",
  "clock_domains",
  "components",
  "instances",
  "connections",
  "verification_boundaries",
  "verification_specs",
];
export class ProjectError extends Error {
  diagnostics: Diagnostic[];
  constructor(diagnostics: Diagnostic[]) {
    super(diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n"));
    this.diagnostics = diagnostics;
  }
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
export async function digest(value: unknown) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(canonical(value)),
      ),
    ),
  )
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export async function revision(p: Project): Promise<Revision> {
  return { design: await digest(p.design), view: await digest(p.view) };
}
function shape(kind: keyof typeof checks, value: unknown): Diagnostic[] {
  const check = checks[kind];
  if (check(value)) return [];
  return (check.errors ?? []).map((e) => ({
    severity: "error",
    code: "SCHEMA",
    path: `/${kind}${e.instancePath}`,
    message: `${e.message} ${JSON.stringify(e.params)}`,
  }));
}
export function boundaryMembers(d: Design, id: string): Set<string> {
  const b = d.verification_boundaries.find((b) => b.id === id);
  const members = new Set(b?.members ?? []);
  if (b?.include_descendants) {
    let changed = true;
    while (changed) {
      changed = false;
      for (const i of d.instances)
        if (i.parent && members.has(i.parent) && !members.has(i.id)) {
          members.add(i.id);
          changed = true;
        }
    }
  }
  return members;
}
export function validate(project: {
  design: unknown;
  view: unknown;
}): Diagnostic[] {
  const errors = [
    ...shape("design", project.design),
    ...shape("view", project.view),
  ];
  if (errors.length) return errors;
  const d = project.design as Design,
    v = project.view as View;
  const add = (
    code: string,
    path: string,
    message: string,
    severity: "error" | "warning" = "error",
  ) => errors.push({ severity, code, path, message });
  const unique = (items: { id: string }[], path: string) => {
    const seen = new Set<string>();
    for (const x of items) {
      if (seen.has(x.id)) add("DUPLICATE_ID", path, `Duplicate ID ${x.id}`);
      seen.add(x.id);
    }
  };
  for (const c of collections) unique(d[c], `/design/${c}`);
  const protocols = new Map(d.protocols.map((p) => [p.id, p])),
    components = new Map(d.components.map((c) => [c.id, c])),
    instances = new Map(d.instances.map((i) => [i.id, i]));
  for (const p of d.protocols) {
    unique(p.signals, `/protocols/${p.id}/signals`);
    for (const s of p.signals) {
      if (typeof s.width === "string" && !Object.hasOwn(p.parameters, s.width))
        add(
          "WIDTH_PARAMETER",
          `/protocols/${p.id}`,
          `Unknown width parameter ${s.width}`,
        );
      if (s.producer_direction === s.consumer_direction)
        add(
          "SIGNAL_DIRECTION",
          `/protocols/${p.id}`,
          `${s.id} must have opposite endpoint directions`,
        );
    }
  }
  for (const c of d.components) {
    unique(c.interfaces, `/components/${c.id}/interfaces`);
    for (const i of c.interfaces)
      if (!protocols.has(i.protocol))
        add(
          "PROTOCOL_REF",
          `/components/${c.id}`,
          `Unknown protocol ${i.protocol}`,
        );
  }
  for (const i of d.instances) {
    const path = `/instances/${i.id}`,
      c = components.get(i.component);
    if (!c) add("COMPONENT_REF", path, `Unknown component ${i.component}`);
    if (!d.clock_domains.some((x) => x.id === i.clock_domain))
      add("DOMAIN_REF", path, `Unknown clock domain ${i.clock_domain}`);
    if (i.parent && !instances.has(i.parent))
      add("PARENT_REF", path, `Unknown parent ${i.parent}`);
    const seen = new Set([i.id]);
    let parent = i.parent;
    while (parent && instances.has(parent)) {
      if (seen.has(parent)) {
        add("HIERARCHY_CYCLE", path, "Hierarchy contains a cycle");
        break;
      }
      seen.add(parent);
      parent = instances.get(parent)?.parent;
    }
    for (const key of Object.keys(i.interface_parameters))
      if (!c?.interfaces.some((x) => x.id === key))
        add("INTERFACE_REF", path, `Parameters for unknown interface ${key}`);
    for (const port of c?.interfaces ?? []) {
      const p = protocols.get(port.protocol);
      if (!p) continue;
      const params = i.interface_parameters[port.id] ?? {};
      for (const key of Object.keys(params))
        if (!Object.hasOwn(p.parameters, key))
          add("PARAMETER_UNKNOWN", path, `Unknown parameter ${port.id}.${key}`);
      for (const key of Object.keys(p.parameters))
        if (!Object.hasOwn(params, key))
          add(
            "PARAMETER_MISSING",
            path,
            `Missing ${port.id}.${key}; use null for unresolved intent`,
          );
        else if (params[key] === null)
          add(
            "UNRESOLVED_WIDTH",
            path,
            `${port.id}.${key} is unresolved`,
            "warning",
          );
    }
  }
  const endpoint = (e: Endpoint, path: string) => {
    const i = instances.get(e.instance),
      port = components
        .get(i?.component ?? "")
        ?.interfaces.find((x) => x.id === e.interface);
    if (!i || !port) {
      add(
        "ENDPOINT_REF",
        path,
        `Unknown endpoint ${e.instance}.${e.interface}`,
      );
      return;
    }
    return { i, port };
  };
  const occupied = new Set<string>();
  for (const c of d.connections) {
    const path = `/connections/${c.id}`;
    const a = endpoint(c.from, path),
      b = endpoint(c.to, path);
    if (!a || !b) continue;
    if (a.port.role !== "producer" || b.port.role !== "consumer")
      add("ROLE_MISMATCH", path, "Connect a producer to a consumer");
    if (a.port.protocol !== b.port.protocol)
      add("PROTOCOL_MISMATCH", path, "Endpoint protocols differ");
    if (a.i.clock_domain !== b.i.clock_domain)
      add(
        "DOMAIN_CROSSING",
        path,
        "Direct cross-domain connections are unsupported; use an explicit bridge in a later format",
      );
    for (const e of [c.from, c.to]) {
      const key = `${e.instance}.${e.interface}`;
      if (occupied.has(key))
        add(
          "MULTIPLE_CONNECTIONS",
          path,
          `${key} is already connected; v0 interfaces are point-to-point`,
        );
      occupied.add(key);
    }
    const p = protocols.get(a.port.protocol);
    for (const key of Object.keys(p?.parameters ?? {})) {
      const x = a.i.interface_parameters[a.port.id]?.[key],
        y = b.i.interface_parameters[b.port.id]?.[key];
      if (typeof x === "number" && typeof y === "number" && x !== y)
        add("WIDTH_MISMATCH", path, `${key}: ${x} does not match ${y}`);
    }
  }
  for (const b of d.verification_boundaries)
    for (const id of b.members)
      if (!instances.has(id))
        add(
          "BOUNDARY_MEMBER",
          `/verification_boundaries/${b.id}`,
          `Unknown member ${id}`,
        );
  for (const s of d.verification_specs)
    if (!d.verification_boundaries.some((b) => b.id === s.boundary))
      add(
        "BOUNDARY_REF",
        `/verification_specs/${s.id}`,
        `Unknown boundary ${s.boundary}`,
      );
  if (v.design !== d.id)
    add("VIEW_DESIGN", "/view/design", "View belongs to a different design");
  unique(
    v.nodes.map((n) => ({ id: n.instance })),
    "/view/nodes",
  );
  for (const n of v.nodes)
    if (!instances.has(n.instance))
      add("VIEW_INSTANCE", "/view/nodes", `Unknown instance ${n.instance}`);
  for (const id of v.visible_boundaries)
    if (!d.verification_boundaries.some((b) => b.id === id))
      add(
        "VIEW_BOUNDARY",
        "/view/visible_boundaries",
        `Unknown boundary ${id}`,
      );
  return errors;
}
export function assertValid(p: Project) {
  const errors = validate(p).filter((d) => d.severity === "error");
  if (errors.length) throw new ProjectError(errors);
}
export function fail(code: string, message: string): never {
  throw new ProjectError([{ severity: "error", code, path: "", message }]);
}
export async function apply(
  project: Project,
  input: unknown,
): Promise<Project> {
  assertValid(project);
  const errors = shape("proposal", input);
  if (errors.length) throw new ProjectError(errors);
  const proposal = input as Proposal;
  const rev = await revision(project);
  if (canonical(rev) !== canonical(proposal.base))
    fail(
      "STALE_BASE",
      "The project changed since this proposal was created. Reload and review a new proposal.",
    );
  const next = structuredClone(project);
  for (const op of proposal.operations) {
    if (op.op === "put") {
      const list = next.design[op.collection] as Entity[];
      const index = list.findIndex((x) => x.id === op.value.id);
      if (index < 0) list.push(op.value);
      else list[index] = op.value;
    }
    if (op.op === "remove") {
      const list = next.design[op.collection] as Entity[],
        index = list.findIndex((x) => x.id === op.id);
      if (index < 0)
        fail("MISSING_OBJECT", `Cannot remove ${op.collection}/${op.id}`);
      list.splice(index, 1);
      if (op.collection === "instances")
        next.view.nodes = next.view.nodes.filter((n) => n.instance !== op.id);
      if (op.collection === "verification_boundaries")
        next.view.visible_boundaries = next.view.visible_boundaries.filter(
          (id) => id !== op.id,
        );
    }
    if (op.op === "move") {
      const node = next.view.nodes.find((n) => n.instance === op.instance);
      if (node) {
        node.x = op.x;
        node.y = op.y;
      } else next.view.nodes.push({ instance: op.instance, x: op.x, y: op.y });
    }
    if (op.op === "show-boundaries") next.view.visible_boundaries = op.ids;
  }
  assertValid(next);
  return structuredClone(next);
}
export function diff(before: Project, after: Project) {
  const changes: {
    collection: string;
    id: string;
    kind: "added" | "removed" | "changed";
  }[] = [];
  for (const c of collections) {
    const a = new Map((before.design[c] as Entity[]).map((x) => [x.id, x])),
      b = new Map((after.design[c] as Entity[]).map((x) => [x.id, x]));
    for (const id of [...new Set([...a.keys(), ...b.keys()])].sort())
      if (canonical(a.get(id)) !== canonical(b.get(id)))
        changes.push({
          collection: c,
          id,
          kind: !a.has(id) ? "added" : !b.has(id) ? "removed" : "changed",
        });
  }
  return {
    semanticChanged: canonical(before.design) !== canonical(after.design),
    viewChanged: canonical(before.view) !== canonical(after.view),
    changes,
  };
}
