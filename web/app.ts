import {
  apply,
  boundaryMembers,
  diff,
  revision,
  validate,
  interfaceDomain,
} from "../src/core.ts";
import type {
  Project,
  Proposal,
  Operation,
  Instance,
  Endpoint,
} from "../src/types.ts";
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const esc = (x: unknown) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const token =
  location.hash.slice(1) || sessionStorage.getItem("rtlcanvas-token") || "";
if (token) sessionStorage.setItem("rtlcanvas-token", token);
history.replaceState(null, "", location.pathname);
window.addEventListener("hashchange", () => {
  if (location.hash.length > 1) {
    sessionStorage.setItem("rtlcanvas-token", location.hash.slice(1));
    location.reload();
  }
});
$("brand").onclick = (e) => e.preventDefault();
import type { EvidenceView } from "../src/runs.ts";
let evidence: EvidenceView[] = [];
let base: Project, current: Project, proposal: Proposal;
let selection: {
  kind: "instance" | "connection" | "boundary";
  id: string;
} | null = null;
let camera = { x: 0, y: 0, scale: 1 },
  busy = false;
const svg = document.getElementById("canvas") as unknown as SVGSVGElement;
const scene = document.getElementById("scene") as unknown as SVGGElement;
function message(text = "") {
  $("message").textContent = text;
}
async function api(path: string, body?: unknown) {
  const r = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "x-rtlcanvas-token": token, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await r.json();
  if (!r.ok)
    throw new Error(
      result.diagnostics
        ?.map(
          (d: { code: string; message: string }) => `${d.code}: ${d.message}`,
        )
        .join("\n") ?? result.error,
    );
  return result;
}
async function freshProposal(): Promise<Proposal> {
  return {
    format: "rtl-canvas-proposal",
    version: 0,
    id: `manual_${Date.now()}`,
    author: "local user",
    title: "Manual design edits",
    rationale: "Changes made in the local editor.",
    base: await revision(base),
    operations: [],
  };
}
async function reload() {
  const result = await api("project");
  evidence = result.evidence ?? [];
  base = result.project;
  current = structuredClone(base);
  proposal = await freshProposal();
  selection = null;
  message();
  render();
  fit();
}
async function action(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    message((e as Error).message);
  } finally {
    busy = false;
  }
}
async function stage(...ops: Operation[]) {
  const next = { ...proposal, operations: [...proposal.operations, ...ops] };
  current = await apply(base, next);
  proposal = next;
  message();
  render();
}
function position(p: Project, id: string) {
  return (
    p.view.nodes.find((n) => n.instance === id) ?? {
      instance: id,
      x: 70 + p.design.instances.findIndex((i) => i.id === id) * 260,
      y: 180,
    }
  );
}
function component(p: Project, i: Instance) {
  return p.design.components.find((c) => c.id === i.component)!;
}
function dimensions(p: Project, i: Instance) {
  return {
    w: 200,
    h: Math.max(112, 76 + component(p, i).interfaces.length * 20),
  };
}
function portPoint(p: Project, e: Endpoint) {
  const i = p.design.instances.find((i) => i.id === e.instance)!;
  const c = component(p, i),
    port = c.interfaces.find((x) => x.id === e.interface)!;
  const peers = c.interfaces.filter((x) => x.role === port.role),
    index = peers.findIndex((x) => x.id === port.id),
    pos = position(p, i.id);
  return {
    x: pos.x + (port.role === "producer" ? 200 : 0),
    y: pos.y + 72 + index * 20,
  };
}
function edge(
  p: Project,
  c: Project["design"]["connections"][number],
  cls = "",
) {
  const a = portPoint(p, c.from),
    b = portPoint(p, c.to),
    bend = Math.max(50, Math.abs(b.x - a.x) / 2);
  return `<path class="edge ${cls} ${selection?.kind === "connection" && selection.id === c.id ? "selected" : ""}" data-edge="${esc(c.id)}" d="M${a.x} ${a.y} C${a.x + bend} ${a.y},${b.x - bend} ${b.y},${b.x} ${b.y}" marker-end="url(#arrow)"><title>${esc(c.id)}: ${esc(c.from.instance)}.${esc(c.from.interface)} → ${esc(c.to.instance)}.${esc(c.to.interface)}</title></path>`;
}
function node(p: Project, i: Instance, cls = "") {
  const pos = position(p, i.id),
    c = component(p, i),
    size = dimensions(p, i);
  return `<g class="node ${cls} ${selection?.kind === "instance" && selection.id === i.id ? "selected" : ""}" data-node="${esc(i.id)}" transform="translate(${pos.x},${pos.y})" tabindex="0" role="button" aria-label="Block ${esc(i.label ?? i.id)}"><rect class="body" width="${size.w}" height="${size.h}" rx="8"/><text class="component" x="16" y="23">${esc(c.label.toUpperCase())}</text><text class="label" x="16" y="45">${esc(i.label ?? i.id)}</text>${c.interfaces
    .map((port) => {
      const index = c.interfaces
          .filter((x) => x.role === port.role)
          .findIndex((x) => x.id === port.id),
        y = 72 + index * 20,
        out = port.role === "producer";
      return `<circle class="port" cx="${out ? 200 : 0}" cy="${y}" r="4"/><text class="port-label" x="${out ? 186 : 14}" y="${y + 3}" text-anchor="${out ? "end" : "start"}">${esc(port.id)}</text>`;
    })
    .join(
      "",
    )}<text class="badge" x="16" y="${size.h - 10}">${esc(c.implementation.status.toUpperCase())} · ${esc([...new Set(c.interfaces.map((port) => interfaceDomain(i, port.id)))].join(" / "))}</text></g>`;
}
function draw() {
  const changes = diff(base, current).changes;
  scene.setAttribute(
    "transform",
    `translate(${camera.x},${camera.y}) scale(${camera.scale})`,
  );
  let content = "";
  for (const id of current.view.visible_boundaries) {
    const b = current.design.verification_boundaries.find((b) => b.id === id)!;
    const members = [...boundaryMembers(current.design, id)]
      .map((id) => current.design.instances.find((i) => i.id === id)!)
      .filter(Boolean);
    if (!members.length) continue;
    const formal = current.design.verification_specs.some(
        (s) => s.boundary === id && s.kind === "formal",
      ),
      pad = formal ? 45 : 22;
    const left =
        Math.min(...members.map((i) => position(current, i.id).x)) - pad,
      top =
        Math.min(...members.map((i) => position(current, i.id).y)) - pad - 18,
      right =
        Math.max(...members.map((i) => position(current, i.id).x + 200)) + pad,
      bottom =
        Math.max(
          ...members.map(
            (i) => position(current, i.id).y + dimensions(current, i).h,
          ),
        ) + pad;
    const status = boundaryStatus(id);
    const selected = selection?.kind === "boundary" && selection.id === id;
    const kinds = [
      ...new Set(
        current.design.verification_specs
          .filter((s) => s.boundary === id)
          .map((s) => s.kind),
      ),
    ].join(" + ");
    content += `<g class="scope-status ${selected ? "selected" : ""}" data-scope="${esc(id)}" data-status="${esc(status)}"><rect class="scope" x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="12" fill="currentColor" fill-opacity="${selected ? ".10" : ".035"}" stroke="currentColor"/><text class="scope-label" x="${left + 12}" y="${top + 17}" fill="currentColor">${esc(b.label)} · ${esc(kinds.toUpperCase())} · ${esc(status.toUpperCase())}</text></g>`;
  }
  for (const c of base.design.connections)
    if (
      !current.design.connections.some((x) => x.id === c.id) ||
      changes.some(
        (x) =>
          x.collection === "connections" &&
          x.id === c.id &&
          x.kind === "changed",
      )
    )
      content += edge(base, c, "removed");
  for (const c of current.design.connections)
    content += edge(
      current,
      c,
      changes.some((x) => x.collection === "connections" && x.id === c.id)
        ? "added"
        : "",
    );
  for (const i of base.design.instances)
    if (!current.design.instances.some((x) => x.id === i.id))
      content += node(base, i, "ghost");
  for (const i of current.design.instances)
    content += node(
      current,
      i,
      changes.find((x) => x.collection === "instances" && x.id === i.id)
        ?.kind ?? "",
    );
  scene.innerHTML = content;
}
function fit() {
  if (!current.design.instances.length) return;
  const positions = current.design.instances.map((i) =>
    position(current, i.id),
  );
  const minX = Math.min(...positions.map((p) => p.x)) - 65,
    minY = Math.min(...positions.map((p) => p.y)) - 80,
    maxX = Math.max(...positions.map((p) => p.x)) + 265,
    maxY =
      Math.max(
        ...current.design.instances.map(
          (i) => position(current, i.id).y + dimensions(current, i).h,
        ),
      ) + 60;
  camera.scale = Math.min(
    1.3,
    (svg.clientWidth - 40) / (maxX - minX),
    (svg.clientHeight - 50) / (maxY - minY),
  );
  camera.x =
    (svg.clientWidth - (maxX - minX) * camera.scale) / 2 - minX * camera.scale;
  camera.y =
    (svg.clientHeight - (maxY - minY) * camera.scale) / 2 - minY * camera.scale;
  draw();
}
function render() {
  $("project-name").textContent = current.design.id.replaceAll("_", " ");
  $("view-name").textContent = current.view.id;
  $("counts").textContent =
    `${current.design.instances.length} blocks · ${current.design.connections.length} connections`;
  $("library").innerHTML = current.design.components
    .map(
      (c) =>
        `<button class="library-item" data-add="${esc(c.id)}"><strong>▧ ${esc(c.label)} <span style="float:right">+</span></strong><small>${c.interfaces.length} interfaces · ${esc(c.implementation.status)}</small></button>`,
    )
    .join("");
  $("boundaries").innerHTML = current.design.verification_boundaries
    .map(
      (b) =>
        `<button class="scope-item ${selection?.kind === "boundary" && selection.id === b.id ? "selected" : ""}" data-boundary="${esc(b.id)}"><span class="tag result-${esc(boundaryStatus(b.id))}">${esc(boundaryStatus(b.id))}</span><strong>${esc(b.label)}</strong><small>${boundaryMembers(current.design, b.id).size} members · ${
          current.design.verification_specs
            .filter((s) => s.boundary === b.id)
            .map((s) => s.kind)
            .join(", ") || "no checks defined"
        }</small></button>`,
    )
    .join("");
  const changes = diff(base, current);
  $("save-state").textContent = proposal.operations.length
    ? "Unsaved changes"
    : "Saved locally";
  $("save").toggleAttribute("disabled", !proposal.operations.length);
  $("download").toggleAttribute("disabled", !proposal.operations.length);
  $("discard").toggleAttribute("disabled", !proposal.operations.length);
  $("review-title").textContent = proposal.operations.length
    ? proposal.title
    : "No pending changes";
  $("rationale").textContent = proposal.operations.length
    ? `${proposal.author} · ${proposal.rationale}`
    : "Manual edits and agent proposals use the same project operations.";
  $("changes").innerHTML =
    changes.changes
      .map(
        (c) =>
          `<span class="change ${c.kind}">${esc(c.kind)} ${esc(c.collection)}/${esc(c.id)}</span>`,
      )
      .join("") +
    (changes.viewChanged ? '<span class="change">Layout changed</span>' : "") +
    (proposal.operations.length &&
    !changes.semanticChanged &&
    !changes.viewChanged
      ? '<span class="change">No net changes</span>'
      : "");
  const diagnostics = validate(current);
  $("diagnostics").innerHTML = diagnostics.length
    ? diagnostics
        .map(
          (d) =>
            `<p class="${d.severity}">${esc(d.code)}: ${esc(d.message)}</p>`,
        )
        .join("")
    : "References and connections valid.<br>Verification evidence is shown per boundary.";
  for (const [select, role] of [
    ["from", "producer"],
    ["to", "consumer"],
  ]) {
    $(select).innerHTML =
      '<option value="">Choose an interface…</option>' +
      current.design.instances
        .flatMap((i) =>
          component(current, i)
            .interfaces.filter((p) => p.role === role)
            .map(
              (p) =>
                `<option value="${esc(i.id)}.${esc(p.id)}">${esc(i.label ?? i.id)}.${esc(p.id)}</option>`,
            ),
        )
        .join("");
  }
  inspector();
  renderEvidence();
  draw();
}
function inspector() {
  if (!selection) {
    $("inspector").innerHTML =
      '<h2>Design overview</h2><p class="empty">Select a block, connection, or verification scope to inspect it.<br><br>Add blocks from the library, then connect their interfaces below.</p>';
    return;
  }
  if (selection.kind === "instance") {
    const i = current.design.instances.find((i) => i.id === selection!.id);
    if (!i) {
      selection = null;
      inspector();
      return;
    }
    const c = component(current, i),
      p = position(current, i.id);
    $("inspector").innerHTML =
      `<h2>${esc(i.label ?? i.id)}</h2><code>${esc(i.id)}</code><form id="node-form"><label>Display name<input name="label" value="${esc(i.label ?? i.id)}" required></label><div class="field-pair"><label>X<input name="x" type="number" value="${p.x}" required></label><label>Y<input name="y" type="number" value="${p.y}" required></label></div><button class="wide">Update block</button></form><div class="detail-row">Clock domain <b>${esc(i.clock_domain)}</b></div><div class="detail-row">Parent <b>${esc(i.parent ?? "root")}</b></div><h3>Implementation</h3><p class="muted">${c.implementation.status === "rtl" ? esc(c.implementation.module) + "<br>" + c.implementation.files.map(esc).join("<br>") : "Unimplemented intent"}</p>${c.clock_crossings?.map((x) => `<p class="muted">${esc(x.from)} → ${esc(x.to)}: async FIFO; coordinated reset. CDC signoff not claimed.</p>`).join("") ?? ""}<h3>Interfaces</h3>${c.interfaces
        .map(
          (port) =>
            `<div class="interface"><strong>${esc(port.id)} <span class="tag">${esc(current.design.protocols.find((p) => p.id === port.protocol)?.role_labels?.[port.role] ?? port.role)}</span></strong><p>${esc(port.protocol)} · ${esc(interfaceDomain(i, port.id))}</p><p>${esc(
              [
                ...new Set(
                  current.design.protocols
                    .find((p) => p.id === port.protocol)
                    ?.signals.map((s) => s.channel)
                    .filter(Boolean),
                ),
              ].join(" / "),
            )}</p><p>${esc(
              Object.entries(i.interface_parameters[port.id] ?? {})
                .map(([k, v]) => `${k}=${v ?? "unresolved"}`)
                .join(", "),
            )}</p></div>`,
        )
        .join(
          "",
        )}<button id="delete-node" class="wide danger">Remove block</button><p class="kbd-hint">Removal also removes its connections and explicit boundary memberships.</p>`;
    $("node-form").onsubmit = (e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget as HTMLFormElement);
      void action(async () => {
        const ops: Operation[] = [];
        const label = String(data.get("label")),
          x = Number(data.get("x")),
          y = Number(data.get("y"));
        if (label !== (i.label ?? i.id))
          ops.push({
            op: "put",
            collection: "instances",
            value: { ...i, label },
          });
        if (x !== p.x || y !== p.y)
          ops.push({ op: "move", instance: i.id, x, y });
        if (ops.length) await stage(...ops);
      });
    };
    $("delete-node").onclick = () =>
      void action(async () => {
        const ops: Operation[] = current.design.connections
          .filter((c) => c.from.instance === i.id || c.to.instance === i.id)
          .map((c) => ({ op: "remove", collection: "connections", id: c.id }));
        for (const b of current.design.verification_boundaries)
          if (b.members.includes(i.id))
            ops.push({
              op: "put",
              collection: "verification_boundaries",
              value: { ...b, members: b.members.filter((id) => id !== i.id) },
            });
        ops.push({ op: "remove", collection: "instances", id: i.id });
        await stage(...ops);
      });
  } else if (selection.kind === "connection") {
    const c = current.design.connections.find((c) => c.id === selection!.id);
    if (!c) {
      selection = null;
      inspector();
      return;
    }
    const options = (role: string, e: Endpoint) =>
      current.design.instances
        .flatMap((i) =>
          component(current, i)
            .interfaces.filter((p) => p.role === role)
            .map(
              (p) =>
                `<option value="${esc(i.id)}.${esc(p.id)}" ${i.id === e.instance && p.id === e.interface ? "selected" : ""}>${esc(i.id)}.${esc(p.id)}</option>`,
            ),
        )
        .join("");
    $("inspector").innerHTML =
      `<h2>Connection</h2><code>${esc(c.id)}</code><form id="edge-form"><label>Producer<select name="from">${options("producer", c.from)}</select></label><label>Consumer<select name="to">${options("consumer", c.to)}</select></label><button class="wide">Update connection</button></form><button id="delete-edge" class="wide danger">Remove connection</button>`;
    $("edge-form").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget as HTMLFormElement);
      void action(() =>
        stage({
          op: "put",
          collection: "connections",
          value: {
            ...c,
            from: parseEndpoint(String(f.get("from"))),
            to: parseEndpoint(String(f.get("to"))),
          },
        }),
      );
    };
    $("delete-edge").onclick = () =>
      void action(() =>
        stage({ op: "remove", collection: "connections", id: c.id }),
      );
  } else {
    const b = current.design.verification_boundaries.find(
      (b) => b.id === selection!.id,
    );
    if (!b) {
      selection = null;
      inspector();
      return;
    }
    const members = boundaryMembers(current.design, b.id),
      cuts = current.design.connections.filter(
        (c) => members.has(c.from.instance) !== members.has(c.to.instance),
      );
    $("inspector").innerHTML =
      `<h2>${esc(b.label)}</h2><code>${esc(b.id)}</code><form id="boundary-form"><label>Display name<input name="label" value="${esc(b.label)}" required></label><h3>Explicit members</h3><div class="checkboxes">${current.design.instances.map((i) => `<label><input type="checkbox" name="member" value="${esc(i.id)}" ${b.members.includes(i.id) ? "checked" : ""}>${esc(i.label ?? i.id)}</label>`).join("")}</div><label><input type="checkbox" name="descendants" ${b.include_descendants ? "checked" : ""}>Include descendants</label><label><input type="checkbox" name="visible" ${current.view.visible_boundaries.includes(b.id) ? "checked" : ""}>Show on canvas</label><button class="wide">Update boundary</button></form><h3>Boundary crossings</h3>${cuts.length ? cuts.map((c) => `<p><code>${esc(c.id)}</code></p>`).join("") : '<p class="muted">No crossing connections.</p>'}<h3>Verification specifications</h3>${
        current.design.verification_specs
          .filter((s) => s.boundary === b.id)
          .map(
            (s) =>
              `<div class="interface"><strong>${esc(s.kind)} <span class="tag">${esc(boundaryStatus(s.boundary))}</span></strong><p>${esc(s.intent)}</p><p>${s.kind === "formal" ? "Formal harness not implemented" : "Simulation harness is resolved by the backend adapter"}</p><p>Assumptions: ${esc(s.assumptions?.join("; ") || "not specified")}</p></div>`,
          )
          .join("") || '<p class="muted">No checks defined.</p>'
      }`;
    $("boundary-form").onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget as HTMLFormElement);
      void action(() =>
        stage(
          {
            op: "put",
            collection: "verification_boundaries",
            value: {
              ...b,
              label: String(f.get("label")),
              members: f.getAll("member").map(String),
              include_descendants: f.has("descendants"),
            },
          },
          {
            op: "show-boundaries",
            ids: [
              ...current.view.visible_boundaries.filter((id) => id !== b.id),
              ...(f.has("visible") ? [b.id] : []),
            ],
          },
        ),
      );
    };
  }
}
function parseEndpoint(text: string): Endpoint {
  const [instance, port] = text.split(".");
  return { instance, interface: port };
}
function uniqueId(prefix: string, ids: string[]) {
  let n = 1;
  while (ids.includes(`${prefix}_${n}`)) n++;
  return `${prefix}_${n}`;
}
$("library").onclick = (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-add]")
    ?.dataset.add;
  if (!id) return;
  void action(async () => {
    const c = current.design.components.find((c) => c.id === id)!,
      instance = uniqueId(
        c.id.replace(/_def$/, ""),
        current.design.instances.map((i) => i.id),
      );
    const params = Object.fromEntries(
      c.interfaces.map((p) => {
        const proto = current.design.protocols.find(
          (x) => x.id === p.protocol,
        )!;
        return [
          p.id,
          Object.fromEntries(Object.keys(proto.parameters).map((k) => [k, 32])),
        ];
      }),
    );
    const domain = current.design.clock_domains[0];
    if (!domain)
      throw new Error(
        "Define a clock domain through a proposal before adding a block.",
      );
    await stage(
      {
        op: "put",
        collection: "instances",
        value: {
          id: instance,
          component: c.id,
          clock_domain: domain.id,
          interface_parameters: params,
        },
      },
      {
        op: "move",
        instance,
        x: 80,
        y:
          Math.max(
            70,
            ...current.design.instances.map(
              (i) => position(current, i.id).y + dimensions(current, i).h,
            ),
          ) + 90,
      },
    );
    selection = { kind: "instance", id: instance };
    render();
    fit();
  });
};
$("boundaries").onclick = (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-boundary]")
    ?.dataset.boundary;
  if (id) {
    selection = { kind: "boundary", id };
    render();
  }
};
$("new-boundary").onclick = () =>
  void action(async () => {
    const id = uniqueId(
      "scope",
      current.design.verification_boundaries.map((b) => b.id),
    );
    await stage(
      {
        op: "put",
        collection: "verification_boundaries",
        value: {
          id,
          label: "New verification boundary",
          members: selection?.kind === "instance" ? [selection.id] : [],
          include_descendants: true,
        },
      },
      { op: "show-boundaries", ids: [...current.view.visible_boundaries, id] },
    );
    selection = { kind: "boundary", id };
    render();
  });
$("connect-form").onsubmit = (e) => {
  e.preventDefault();
  void action(() =>
    stage({
      op: "put",
      collection: "connections",
      value: {
        id: uniqueId(
          "link",
          current.design.connections.map((c) => c.id),
        ),
        from: parseEndpoint($<HTMLSelectElement>("from").value),
        to: parseEndpoint($<HTMLSelectElement>("to").value),
      },
    }),
  );
};
$("save").onclick = () =>
  void action(async () => {
    const result = await api("apply", proposal);
    base = result.project;
    current = structuredClone(base);
    proposal = await freshProposal();
    evidence = (await api("project")).evidence ?? [];
    message("Saved to the local project.");
    render();
  });
$("reload").onclick = () =>
  void action(async () => {
    if (proposal?.operations.length)
      throw new Error("Discard or save pending changes before reloading.");
    await reload();
  });
$("discard").onclick = () =>
  void action(async () => {
    current = structuredClone(base);
    proposal = await freshProposal();
    message();
    render();
  });
$("download").onclick = () => {
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(proposal, null, 2) + "\n"], {
        type: "application/json",
      }),
    ),
    link = document.createElement("a");
  link.href = url;
  link.download = `${proposal.id}.json`;
  link.click();
  URL.revokeObjectURL(url);
};
$("proposal-file").onchange = (e) =>
  void action(async () => {
    const input = e.target as HTMLInputElement,
      file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (proposal.operations.length)
      throw new Error(
        "Save or discard pending edits before loading a proposal.",
      );
    const candidate = JSON.parse(await file.text());
    const next = await apply(base, candidate);
    await api("preview", candidate);
    proposal = candidate;
    current = next;
    message("Proposal preview loaded. Review the changes, then save to apply.");
    render();
  });
$("arrange").onclick = () =>
  void action(async () => {
    await stage(
      ...current.design.instances.map(
        (i, index): Operation => ({
          op: "move",
          instance: i.id,
          x: 80 + (index % 4) * 280,
          y: 160 + Math.floor(index / 4) * 230,
        }),
      ),
    );
    fit();
  });
$("fit").onclick = fit;
function zoom(
  factor: number,
  x = svg.clientWidth / 2,
  y = svg.clientHeight / 2,
) {
  const scale = Math.min(3, Math.max(0.15, camera.scale * factor)),
    ratio = scale / camera.scale;
  camera.x = x - (x - camera.x) * ratio;
  camera.y = y - (y - camera.y) * ratio;
  camera.scale = scale;
  draw();
}
$("zoom-in").onclick = () => zoom(1.2);
$("zoom-out").onclick = () => zoom(1 / 1.2);
svg.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const r = svg.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1.08 : 1 / 1.08, e.clientX - r.left, e.clientY - r.top);
  },
  { passive: false },
);
let drag: {
  id?: string;
  startX: number;
  startY: number;
  oldX: number;
  oldY: number;
  moved: boolean;
  original: Project;
} | null = null;
svg.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || busy) return;
  const target = e.target as Element,
    nodeEl = target.closest("[data-node]"),
    edgeEl = target.closest("[data-edge]");
  if (edgeEl) {
    selection = { kind: "connection", id: edgeEl.getAttribute("data-edge")! };
    render();
    return;
  }
  if (nodeEl) {
    const id = nodeEl.getAttribute("data-node")!;
    if (!current.design.instances.some((i) => i.id === id)) return;
    selection = { kind: "instance", id };
    const p = position(current, id);
    drag = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      oldX: p.x,
      oldY: p.y,
      moved: false,
      original: structuredClone(current),
    };
    render();
  } else {
    const scope = target.closest("[data-scope]");
    selection = scope
      ? { kind: "boundary", id: scope.getAttribute("data-scope")! }
      : null;
    drag = {
      startX: e.clientX,
      startY: e.clientY,
      oldX: camera.x,
      oldY: camera.y,
      moved: false,
      original: current,
    };
    render();
  }
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.startX,
    dy = e.clientY - drag.startY;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  if (drag.id) {
    const x = Math.round(drag.oldX + dx / camera.scale),
      y = Math.round(drag.oldY + dy / camera.scale);
    current.view.nodes = current.view.nodes.filter(
      (n) => n.instance !== drag!.id,
    );
    current.view.nodes.push({ instance: drag.id, x, y });
  } else {
    camera.x = drag.oldX + dx;
    camera.y = drag.oldY + dy;
  }
  draw();
});
svg.addEventListener("pointerup", () => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.id) {
    const p = position(current, d.id);
    current = d.original;
    if (d.moved)
      void action(() => stage({ op: "move", instance: d.id!, x: p.x, y: p.y }));
    else render();
  }
});
svg.addEventListener("pointercancel", () => {
  if (drag?.id) current = drag.original;
  drag = null;
  render();
});
svg.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    const id = (e.target as Element)
      .closest("[data-node]")
      ?.getAttribute("data-node");
    if (id) {
      e.preventDefault();
      selection = { kind: "instance", id };
      render();
    }
  }
});
window.addEventListener("beforeunload", (e) => {
  if (proposal?.operations.length) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function boundaryStatus(id: string) {
  const latest = evidence.find((e) => e.boundary === id);
  if (!latest) return "not run";
  if (latest.freshness === "stale" || diff(base, current).semanticChanged)
    return "stale";
  return latest.execution === "completed" ? latest.outcome : latest.execution;
}
function renderEvidence() {
  const select = $("run-boundary") as HTMLSelectElement;
  const previous = selection?.kind === "boundary" ? selection.id : select.value;
  select.innerHTML = current.design.verification_boundaries
    .filter((b) =>
      current.design.verification_specs.some(
        (s) => s.boundary === b.id && s.kind === "simulation",
      ),
    )
    .map((b) => `<option value="${esc(b.id)}">${esc(b.label)}</option>`)
    .join("");
  if ([...select.options].some((o) => o.value === previous))
    select.value = previous;
  $("evidence").innerHTML =
    evidence
      .slice(0, 12)
      .map(
        (e) =>
          `<details class="run-result"><summary>${esc(e.boundary)} · ${esc(e.execution === "completed" ? e.outcome : e.execution)} · ${esc(e.options.backend)}</summary><p>${esc(e.options.backend)} · ${esc(e.freshness === "stale" || diff(base, current).semanticChanged ? "stale" : e.environment === "unchecked" ? "source-current; tool environment unchecked" : "current")} · ${esc(e.started)}</p><p>${esc(e.error ?? e.observed_goals.join(", "))}</p>${e.artifacts
            .filter((a) => /\.(log|xml|vcd|fst)$/.test(a))
            .map(
              (a) =>
                `<button data-artifact="${esc(a)}" data-run="${e.id}">${esc(a)}</button>`,
            )
            .join("")}</details>`,
      )
      .join("") ||
    '<p class="muted">No measured evidence. Formal checks remain not run.</p>';
}
$("run-test").onclick = () =>
  void action(async () => {
    if (proposal.operations.length)
      throw new Error("Save or discard edits before verification.");
    $("run-test").setAttribute("disabled", "");
    $("cancel-run").removeAttribute("disabled");
    message("Running verification… Logs and waveforms will be retained.");
    try {
      const result = await api("run", {
        backend: ($("run-backend") as HTMLSelectElement).value,
        boundary: ($("run-boundary") as HTMLSelectElement).value,
      });
      evidence = result.evidence;
      message(`Verification ${result.run.execution}: ${result.run.outcome}`);
      render();
    } finally {
      $("run-test").removeAttribute("disabled");
      $("cancel-run").setAttribute("disabled", "");
    }
  });
$("cancel-run").onclick = () => {
  void api("cancel", {}).catch((e) => message(e.message));
};
$("evidence").onclick = async (event) => {
  const button = (event.target as Element).closest<HTMLElement>(
    "[data-artifact]",
  );
  if (!button) return;
  try {
    const response = await fetch(
      `/api/artifact?run=${encodeURIComponent(button.dataset.run!)}&path=${encodeURIComponent(button.dataset.artifact!)}`,
      { headers: { "x-rtlcanvas-token": token } },
    );
    if (!response.ok) throw new Error(await response.text());
    const url = URL.createObjectURL(await response.blob()),
      link = document.createElement("a");
    link.href = url;
    link.download = button.dataset.artifact!.split("/").at(-1)!;
    link.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    message((e as Error).message);
  }
};
void action(reload);
