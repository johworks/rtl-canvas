import { draftBlockOperations, identifier } from "../src/authoring.ts";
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
history.replaceState(null, "", location.pathname + location.search);
let projectKey = new URLSearchParams(location.search).get("project") ?? "";
let workspacePath = "";
window.addEventListener("hashchange", () => {
  if (location.hash.length > 1) {
    sessionStorage.setItem("rtlcanvas-token", location.hash.slice(1));
    location.reload();
  }
});
$("brand").onclick = (e) => e.preventDefault();
import type { EvidenceView } from "../src/runs.ts";
let evidence: EvidenceView[] = [];
let runningBoundary: string | null = null;
let drawer: "runs" | "review" | "diagnostics" | null = null;
let inspectorSignature = "";
let inspectorSelection = "";
const formDrafts = new Map<
  string,
  {
    signature: string;
    dirty: boolean;
    values: { name: string; value: string; checked: boolean }[];
  }
>();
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
    headers: {
      "x-rtlcanvas-token": token,
      "x-rtlcanvas-project": projectKey,
      "Content-Type": "application/json",
    },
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
  if (result.location) {
    projectKey = result.location.key;
    workspacePath = result.location.workspace;
    history.replaceState(
      null,
      "",
      location.pathname + "?project=" + encodeURIComponent(projectKey),
    );
  }
  base = result.project;
  current = structuredClone(base);
  proposal = await freshProposal();
  formDrafts.clear();
  inspectorSignature = "";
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
    )}<text class="badge" x="16" y="${size.h - 10}">${esc(c.implementation.status.toUpperCase())} · ${esc(c.interfaces.length ? [...new Set(c.interfaces.map((port) => interfaceDomain(i, port.id) ?? "domain undecided"))].join(" / ") : (i.clock_domain ?? "domain undecided"))}</text></g>`;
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
  const focused = document.activeElement as HTMLElement | null;
  const focusAttribute = ["data-select-id", "data-boundary", "data-add"].find(
    (a) => focused?.hasAttribute(a),
  );
  const focusValue = focusAttribute
    ? focused!.getAttribute(focusAttribute)
    : null;
  $("project-name").textContent =
    current.design.label ??
    (projectKey || current.design.id).replaceAll("_", " ");
  $("empty-canvas").hidden = current.design.instances.length > 0;
  $("view-name").textContent = current.view.id;
  $("counts").textContent =
    `${current.design.instances.length} blocks · ${current.design.connections.length} connections`;
  renderNavigator();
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
  $("discard").toggleAttribute(
    "disabled",
    !proposal.operations.length && !unsubmittedEdits(),
  );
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
  $("review-count").textContent = String(proposal.operations.length);
  const diagnostics = validate(current);
  $("diagnostics-count").textContent = String(diagnostics.length);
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
    const previous = $<HTMLSelectElement>(select).value;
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
    if (
      [...$<HTMLSelectElement>(select).options].some(
        (o) => o.value === previous,
      )
    )
      $<HTMLSelectElement>(select).value = previous;
  }
  inspector();
  renderEvidence();
  renderBoundarySummary();
  draw();
  if (focusAttribute && focusValue && document.activeElement === document.body)
    document
      .querySelector<HTMLElement>(
        `[${focusAttribute}="${CSS.escape(focusValue)}"]`,
      )
      ?.focus();
}
function inspector() {
  const key = selection ? selection.kind + ":" + selection.id : "overview";
  const signature = JSON.stringify([selection, current]);
  if (signature === inspectorSignature) return;
  if (inspectorSignature) {
    formDrafts.set(inspectorSelection, {
      signature: inspectorSignature,
      dirty: inspectorDirty(),
      values: [
        ...$("inspector").querySelectorAll<HTMLInputElement>("form [name]"),
      ].map((el) => ({ name: el.name, value: el.value, checked: el.checked })),
    });
  }
  inspectorSignature = signature;
  inspectorSelection = key;
  $("inspector-kind").textContent = selection
    ? "INSPECTOR · " +
      (selection.kind === "instance" ? "BLOCK" : selection.kind.toUpperCase())
    : "INSPECTOR";
  $("clear-selection").toggleAttribute("disabled", !selection);
  buildInspector();
  const draft = formDrafts.get(key);
  if (draft?.signature === signature) {
    const fields = [
      ...$("inspector").querySelectorAll<HTMLInputElement>("form [name]"),
    ];
    draft.values.forEach((value, index) => {
      const field = fields[index];
      if (field?.name === value.name) {
        field.value = value.value;
        if (field.type === "checkbox") field.checked = value.checked;
      }
    });
  }
}
function buildInspector() {
  if (!selection) {
    $("inspector").innerHTML =
      '<h2>Design overview</h2><p class="empty">Select a block, connection, or boundary in the navigator or canvas.<br><br>Use the Library to add an existing component and Connect to wire interfaces. Runs, proposal review, and diagnostics are in the activity drawer.</p>';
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
      `<h2>${esc(i.label ?? i.id)}</h2><code>${esc(i.id)}</code><form id="node-form"><label>Display name<input name="label" value="${esc(i.label ?? i.id)}" required></label><div class="field-pair"><label>X<input name="x" type="number" value="${p.x}" required></label><label>Y<input name="y" type="number" value="${p.y}" required></label></div><button class="wide">Update block</button></form><div class="detail-row">Clock domain <b>${esc(i.clock_domain ?? "Undecided")}</b></div><div class="detail-row">Parent <b>${esc(i.parent ?? "root")}</b></div><h3>Implementation</h3><p class="muted">${c.implementation.status === "rtl" ? esc(c.implementation.module) + "<br>" + c.implementation.files.map(esc).join("<br>") : "Unimplemented intent"}</p>${c.clock_crossings?.map((x) => `<p class="muted">${esc(x.from)} → ${esc(x.to)}: async FIFO; coordinated reset. CDC signoff not claimed.</p>`).join("") ?? ""}<h3>Interfaces</h3>${c.interfaces
        .map(
          (port) =>
            `<div class="interface"><strong>${esc(port.id)} <span class="tag">${esc(current.design.protocols.find((p) => p.id === port.protocol)?.role_labels?.[port.role] ?? port.role)}</span></strong><p>${esc(port.protocol)} · ${esc(interfaceDomain(i, port.id) ?? "domain undecided")}</p><p>${esc(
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
    if (current.design.version === 2) {
      $("node-form").insertAdjacentHTML(
        "afterend",
        `<form id="intent-form"><h3>Intent</h3><label>Purpose<textarea name="intent" rows="3">${esc(c.intent ?? "")}</textarea></label><label>Open questions (one per line)<textarea name="questions" rows="3">${esc((c.open_questions ?? []).join("\n"))}</textarea></label><p class="muted">Shared by all instances of ${esc(c.label)}.</p><button class="wide">Update intent</button></form>`,
      );
      $("intent-form").onsubmit = (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget as HTMLFormElement);
        const intent = String(data.get("intent")).trim(),
          questions = String(data.get("questions"))
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean);
        const { intent: _, open_questions: __, ...rest } = c;
        void action(() =>
          stage({
            op: "put",
            collection: "components",
            value: {
              ...rest,
              ...(intent ? { intent } : {}),
              ...(questions.length ? { open_questions: questions } : {}),
            },
          }),
        );
      };
    }
    if (!c.interfaces.length)
      $("delete-node").insertAdjacentHTML(
        "beforebegin",
        '<p class="muted">No interfaces defined yet. Define their contracts through a proposal; interface authoring is the next milestone.</p>',
      );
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
              `<div class="interface"><strong>${esc(s.kind)} <span class="tag" data-spec-result="${s.kind === "simulation" ? esc(s.boundary) : ""}">${s.kind === "formal" ? "not run" : esc(boundaryStatus(s.boundary))}</span></strong><p>${esc(s.intent)}</p><p>${s.kind === "formal" ? "Formal harness not implemented" : "Simulation harness is resolved by the backend adapter"}</p><p>Assumptions: ${esc(s.assumptions?.join("; ") || "not specified")}</p></div>`,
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
          Object.fromEntries(
            Object.keys(proto.parameters).map((k) => [
              k,
              current.design.version === 2 ? null : 32,
            ]),
          ),
        ];
      }),
    );
    const domain = current.design.clock_domains[0];
    if (!domain && current.design.version < 2)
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
          clock_domain: current.design.version === 2 ? null : domain.id,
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
    showSelection();
    render();
    fit();
  });
};
$("boundaries").onclick = (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-boundary]")
    ?.dataset.boundary;
  if (id) {
    selection = { kind: "boundary", id };
    showSelection();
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
    showSelection();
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
    formDrafts.clear();
    inspectorSignature = "";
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
    setDrawer("review");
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
  showSelection();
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
  if (proposal?.operations.length || unsubmittedEdits()) {
    e.preventDefault();
    e.returnValue = "";
  }
});
function boundaryStatus(id: string) {
  if (runningBoundary === id) return "running";
  const latest = evidence.find((e) => e.boundary === id);
  if (!latest) return "not run";
  if (latest.freshness === "stale" || diff(base, current).semanticChanged)
    return "stale";
  return latest.execution === "completed" ? latest.outcome : latest.execution;
}
function renderEvidence() {
  const select = $<HTMLSelectElement>("run-boundary");
  const previous = select.value;
  select.innerHTML =
    '<option value="">Choose a simulation boundary…</option>' +
    current.design.verification_boundaries
      .filter((b) =>
        current.design.verification_specs.some(
          (s) => s.boundary === b.id && s.kind === "simulation",
        ),
      )
      .map((b) => `<option value="${esc(b.id)}">${esc(b.label)}</option>`)
      .join("");
  if ([...select.options].some((o) => o.value === previous))
    select.value = previous;
  const filter = $<HTMLSelectElement>("history-filter");
  const previousFilter = filter.value;
  // Include historical scopes even if they were removed from the current design.
  const scopeNames = new Map(
    current.design.verification_boundaries.map((b) => [b.id, b.label]),
  );
  for (const e of evidence)
    if (!scopeNames.has(e.boundary))
      scopeNames.set(e.boundary, e.boundary + " (historical)");
  filter.innerHTML =
    '<option value="">All boundaries</option>' +
    [...scopeNames]
      .map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`)
      .join("");
  if (scopeNames.has(previousFilter)) filter.value = previousFilter;
  renderRunControls();
  renderHistory();
  $("runs-count").textContent = runningBoundary
    ? "Running"
    : String(evidence.length);
  $("activity-status").textContent = runningBoundary
    ? "Running · " + runningBoundary
    : proposal.operations.length
      ? "Pending changes · review before saving"
      : "No active run";
}
function renderRunControls() {
  const boundary = $<HTMLSelectElement>("run-boundary").value;
  const bound = current.design.verification_specs.some(
    (s) =>
      s.boundary === boundary &&
      s.kind === "simulation" &&
      s.status === "bound",
  );
  $("run-test").toggleAttribute("disabled", !!runningBoundary || !bound);
  $("run-boundary").toggleAttribute("disabled", !!runningBoundary);
  $("run-backend").toggleAttribute("disabled", !!runningBoundary);
  $("cancel-run").toggleAttribute("disabled", !runningBoundary);
  $("run-help").textContent = runningBoundary
    ? "Running " +
      runningBoundary +
      ". Closing this drawer does not cancel the run."
    : bound
      ? "Runs use the saved design and require the simulation shell."
      : "This scope has no bound simulation harness. Formal execution is not implemented.";
}
function freshnessText(e: EvidenceView) {
  return e.freshness === "stale" || diff(base, current).semanticChanged
    ? "stale"
    : e.environment === "unchecked"
      ? "source-current; tool environment unchecked"
      : "current";
}
function renderHistory() {
  const filter = $<HTMLSelectElement>("history-filter").value;
  const open = new Set(
    [
      ...$("evidence").querySelectorAll<HTMLDetailsElement>("details[open]"),
    ].map((el) => el.dataset.run),
  );
  $("evidence").innerHTML =
    evidence
      .filter((e) => !filter || e.boundary === filter)
      .map((e) => {
        const status = e.execution === "completed" ? e.outcome : e.execution;
        return `<details class="run-result" data-run="${esc(e.id)}" ${open.has(e.id) ? "open" : ""}><summary><span class="tag result-${esc(status)}">${esc(status)}</span><strong>${esc(e.boundary)}</strong><span>${esc(e.options.backend)} · ${esc(freshnessText(e))}</span><time class="run-time">${esc(e.started)}</time></summary><p><code>${esc(e.id)}</code></p><p>Seed ${e.options.seed} · memory period ${e.options.period} ns · phase ${e.options.phase} ns · fault injection ${e.options.fault ? "on" : "off"}</p><p>${esc(e.error ?? e.observed_goals.join(", "))}</p>${e.artifacts
          .filter((a) => /\.(log|xml|vcd|fst)$/.test(a))
          .map(
            (a) =>
              `<button data-artifact="${esc(a)}" data-run="${e.id}">${esc(a)}</button>`,
          )
          .join("")}</details>`;
      })
      .join("") ||
    '<p class="muted">No recorded runs for this scope. Formal checks remain not run.</p>';
}
function renderBoundarySummary() {
  for (const badge of document.querySelectorAll<HTMLElement>(
    "[data-spec-result]",
  ))
    if (badge.dataset.specResult)
      badge.textContent = boundaryStatus(badge.dataset.specResult);
  const panel = $("boundary-summary");
  panel.hidden = selection?.kind !== "boundary";
  if (panel.hidden) return;
  const id = selection!.id;
  const latest = evidence.find((e) => e.boundary === id);
  const canRun = current.design.verification_specs.some(
    (s) => s.boundary === id && s.kind === "simulation" && s.status === "bound",
  );
  panel.innerHTML = `<h3>Latest result <span class="tag result-${esc(boundaryStatus(id))}">${esc(boundaryStatus(id))}</span></h3><p class="muted">${latest ? esc(latest.options.backend + " · " + freshnessText(latest)) : "No measured evidence for this boundary."}</p><button id="scope-history" class="wide">View result / History</button>${canRun ? '<button id="scope-run" class="wide">Configure simulation</button>' : ""}`;
  $("scope-history").onclick = () => openRuns(id);
  if (canRun) $("scope-run").onclick = () => openRuns(id);
}
function openRuns(id: string) {
  $<HTMLSelectElement>("history-filter").value = id;
  const select = $<HTMLSelectElement>("run-boundary");
  if (!runningBoundary)
    select.value = [...select.options].some((o) => o.value === id) ? id : "";
  renderRunControls();
  renderHistory();
  setDrawer("runs");
}
$("history-filter").onchange = renderHistory;
$("run-boundary").onchange = () => {
  $<HTMLSelectElement>("history-filter").value =
    $<HTMLSelectElement>("run-boundary").value;
  renderRunControls();
  renderHistory();
};
$("run-test").onclick = () =>
  void (async () => {
    if (runningBoundary || busy) return;
    if (proposal.operations.length) {
      message("Save or discard edits before verification.");
      return;
    }
    runningBoundary = $<HTMLSelectElement>("run-boundary").value;
    const backend = $<HTMLSelectElement>("run-backend").value;
    setDrawer("runs");
    render();
    message("Running verification… Logs and waveforms will be retained.");
    try {
      const result = await api("run", { backend, boundary: runningBoundary });
      evidence = result.evidence;
      message(`Verification ${result.run.execution}: ${result.run.outcome}`);
    } catch (error) {
      message((error as Error).message);
    } finally {
      runningBoundary = null;
      render();
    }
  })();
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
      {
        headers: {
          "x-rtlcanvas-token": token,
          "x-rtlcanvas-project": projectKey,
        },
      },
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
function setDrawer(next: typeof drawer) {
  drawer = next;
  $("workbench").dataset.drawerOpen = String(!!next);
  if (next)
    resizeDrawer(
      parseFloat($("drawer-body").style.getPropertyValue("--drawer-height")) ||
        280,
    );
  $("drawer-body").hidden = !next;
  $("close-drawer").hidden = !next;
  for (const name of ["runs", "review", "diagnostics"]) {
    $("drawer-" + name).hidden = next !== name;
    $("activity-" + name).setAttribute("aria-expanded", String(next === name));
  }
}
function closeDrawer() {
  const previous = drawer;
  setDrawer(null);
  if (previous) $("activity-" + previous).focus();
}
for (const name of ["runs", "review", "diagnostics"] as const)
  $("activity-" + name).onclick = () =>
    setDrawer(drawer === name ? null : name);
$("close-drawer").onclick = closeDrawer;
$("inspector").addEventListener("input", () =>
  $("discard").removeAttribute("disabled"),
);
$("activity").addEventListener("keydown", (e) => {
  if (e.key === "Escape" && drawer) {
    e.preventDefault();
    closeDrawer();
  }
});
function setNavigator(tab: string) {
  for (const name of ["design", "library", "checks"]) {
    $("nav-" + name).hidden = name !== tab;
    document
      .querySelector(`[data-nav="${name}"]`)!
      .setAttribute("aria-pressed", String(name === tab));
  }
}
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-nav]"))
  button.onclick = () => setNavigator(button.dataset.nav!);
$("open-library").onclick = () => setNavigator("library");
function mobilePanel(panel: string | null) {
  $("workbench").dataset.panel = panel ?? "";
  $("toggle-navigator").setAttribute(
    "aria-expanded",
    String(panel === "navigator"),
  );
  $("toggle-inspector").setAttribute(
    "aria-expanded",
    String(panel === "inspector"),
  );
}
for (const panel of ["navigator", "inspector"])
  $("toggle-" + panel).onclick = () =>
    mobilePanel($("workbench").dataset.panel === panel ? null : panel);
function showSelection() {
  $("connect-panel").hidden = true;
  $("selection-content").hidden = false;
  $("connect-toggle").setAttribute("aria-expanded", "false");
}
$("connect-toggle").onclick = () => {
  const open = $("connect-panel").hidden;
  $("connect-panel").hidden = !open;
  $("selection-content").hidden = open;
  $("connect-toggle").setAttribute("aria-expanded", String(open));
  if (open) {
    mobilePanel("inspector");
    $("from").focus();
  }
};
$("connect-close").onclick = () => {
  showSelection();
  $("connect-toggle").focus();
};
$("clear-selection").onclick = () => {
  selection = null;
  showSelection();
  render();
};
$("load-proposal").onclick = () => $("proposal-file").click();
function renderNavigator() {
  const renderChildren = (parent: string | null): string =>
    "<ul>" +
    current.design.instances
      .filter((i) => (i.parent ?? null) === parent)
      .map(
        (i) =>
          `<li><button class="nav-item ${selection?.kind === "instance" && selection.id === i.id ? "selected" : ""}" data-select-kind="instance" data-select-id="${esc(i.id)}">▧ ${esc(i.label ?? i.id)}<small>${esc(component(current, i).label)}</small></button>${renderChildren(i.id)}</li>`,
      )
      .join("") +
    "</ul>";
  $("design-tree").innerHTML = current.design.instances.length
    ? renderChildren(null)
    : '<p class="muted">No blocks yet. Add an existing component from the Library.</p>';
  $("connection-list").innerHTML =
    current.design.connections
      .map(
        (c) =>
          `<button class="nav-item ${selection?.kind === "connection" && selection.id === c.id ? "selected" : ""}" data-select-kind="connection" data-select-id="${esc(c.id)}">${esc(c.id)}<small>${esc(c.from.instance)} → ${esc(c.to.instance)}</small></button>`,
      )
      .join("") || '<p class="muted">No connections.</p>';
}
$("navigator").addEventListener("click", (e) => {
  const target = (e.target as Element).closest<HTMLElement>("[data-select-id]");
  if (!target) return;
  selection = {
    kind: target.dataset.selectKind as "instance" | "connection",
    id: target.dataset.selectId!,
  };
  showSelection();
  render();
  if (matchMedia("(max-width: 900px)").matches) mobilePanel("inspector");
});
let resizeStart: { y: number; height: number } | null = null;
function resizeDrawer(height: number) {
  const max = Math.max(160, Math.min(600, innerHeight * 0.55));
  const value = Math.round(Math.max(160, Math.min(max, height)));
  $("drawer-body").style.setProperty("--drawer-height", value + "px");
  $("workbench").style.setProperty("--drawer-height", value + "px");
  $("drawer-resize").setAttribute("aria-valuemax", String(Math.round(max)));
  $("drawer-resize").setAttribute("aria-valuenow", String(value));
}
$("drawer-resize").onpointerdown = (e) => {
  resizeStart = { y: e.clientY, height: $("drawer-body").clientHeight };
  $("drawer-resize").setPointerCapture(e.pointerId);
};
$("drawer-resize").onpointermove = (e) => {
  if (resizeStart) resizeDrawer(resizeStart.height + resizeStart.y - e.clientY);
};
$("drawer-resize").onpointerup = () => {
  resizeStart = null;
};
$("drawer-resize").onpointercancel = () => {
  resizeStart = null;
};
$("drawer-resize").onkeydown = (e) => {
  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    resizeDrawer(
      $("drawer-body").clientHeight + (e.key === "ArrowUp" ? 30 : -30),
    );
  }
};
function inspectorDirty() {
  return [
    ...$("inspector").querySelectorAll<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >("form [name]"),
  ].some((el) =>
    el instanceof HTMLSelectElement
      ? [...el.options].some((o) => o.selected !== o.defaultSelected)
      : el instanceof HTMLInputElement && el.type === "checkbox"
        ? el.checked !== el.defaultChecked
        : el.value !== el.defaultValue,
  );
}
function unsubmittedEdits() {
  if (!current) return false;
  if (inspectorDirty()) return true;
  const model = JSON.stringify(current);
  return [...formDrafts.entries()].some(
    ([key, d]) =>
      key !== inspectorSelection &&
      d.dirty &&
      JSON.stringify(JSON.parse(d.signature)[1]) === model,
  );
}
function canChangeProject() {
  if (runningBoundary)
    throw Error(
      "Wait for the active run or cancel it before changing projects.",
    );
  if (busy) throw Error("Wait for the current edit to finish.");
  if (proposal?.operations.length || unsubmittedEdits())
    throw Error(
      "Update and save your edits, or discard them in Review, before changing projects.",
    );
}
function openBlockDialog() {
  if (!current || busy) return;
  if (unsubmittedEdits()) {
    message(
      "Update or discard the current form edits before creating another block.",
    );
    return;
  }
  $<HTMLFormElement>("create-block-form").reset();
  $("block-error").textContent = "";
  $("draft-upgrade-note").textContent =
    current.design.version < 2
      ? "Creating this block stages an explicit upgrade to design version 2. Review and Save to apply it; Discard leaves the saved project unchanged."
      : "This creates an unimplemented block with an undecided clock domain. Review and Save to keep it.";
  $<HTMLDialogElement>("block-dialog").showModal();
}
$("create-block").onclick = openBlockDialog;
$("empty-create").onclick = openBlockDialog;
for (const button of document.querySelectorAll<HTMLButtonElement>(
  "[data-close]",
))
  button.onclick = () => $<HTMLDialogElement>(button.dataset.close!).close();
$("create-block-form").onsubmit = (e) => {
  e.preventDefault();
  void action(async () => {
    const data = new FormData(e.currentTarget as HTMLFormElement);
    try {
      const ops = draftBlockOperations(current, {
        name: String(data.get("name")),
        intent: String(data.get("intent")),
        question: String(data.get("question")),
      });
      await stage(...ops);
      const move = ops.find((op) => op.op === "move")!;
      if (move.op === "move")
        selection = { kind: "instance", id: move.instance };
      setNavigator("design");
      showSelection();
      render();
      fit();
      mobilePanel("inspector");
      $<HTMLDialogElement>("block-dialog").close();
    } catch (error) {
      $("block-error").textContent = (error as Error).message;
    }
  });
};
async function openProjects() {
  try {
    canChangeProject();
    $("projects-error").textContent = "";
    $<HTMLDialogElement>("projects-dialog").showModal();
    const result = await api("projects");
    workspacePath = result.workspace;
    $("workspace-path").textContent = workspacePath;
    $("project-list").innerHTML =
      result.projects
        .map(
          (p: { key: string; label: string; error?: string }) =>
            `<button class="project-entry" data-open-project="${esc(p.key)}" ${p.error ? "disabled" : ""}><strong>${esc(p.label)}</strong><small>${esc(p.key)}${p.key === projectKey ? " · current" : ""}${p.error ? " · " + esc(p.error) : ""}</small></button>`,
        )
        .join("") || '<p class="muted">No projects in this workspace yet.</p>';
    updateProjectPath();
  } catch (error) {
    message((error as Error).message);
    $("projects-error").textContent = (error as Error).message;
  }
}
function updateProjectPath() {
  const name = (
    $<HTMLFormElement>("new-project-form").elements.namedItem(
      "name",
    ) as HTMLInputElement
  ).value;
  $("new-project-path").textContent = name.trim()
    ? "Folder: " + workspacePath + "/" + identifier(name)
    : "";
}
$("new-project-form").oninput = updateProjectPath;
function navigateProject(key: string) {
  location.assign(location.pathname + "?project=" + encodeURIComponent(key));
}
$("project-menu").onclick = () => void openProjects();
$("empty-open").onclick = () => void openProjects();
$("project-list").onclick = (e) => {
  const key = (e.target as Element).closest<HTMLElement>("[data-open-project]")
    ?.dataset.openProject;
  if (!key) return;
  try {
    canChangeProject();
    navigateProject(key);
  } catch (error) {
    $("projects-error").textContent = (error as Error).message;
  }
};
$("new-project-form").onsubmit = (e) => {
  e.preventDefault();
  const form = e.currentTarget as HTMLFormElement;
  const button = form.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  )!;
  void (async () => {
    try {
      canChangeProject();
      button.disabled = true;
      const data = new FormData(form);
      const result = await api("projects", {
        name: String(data.get("name")),
        template: String(data.get("template")),
      });
      navigateProject(result.key);
    } catch (error) {
      $("projects-error").textContent = (error as Error).message;
    } finally {
      button.disabled = false;
    }
  })();
};
void action(reload);

// Preserve the world point at the viewport center when a drawer changes canvas
// size. Do not reset the user's zoom or arrangement to fit on every resize.
let canvasSize = { width: svg.clientWidth, height: svg.clientHeight };
new ResizeObserver(() => {
  $("workbench").style.setProperty(
    "--toolbar-height",
    document.querySelector<HTMLElement>(".canvas-toolbar")!.offsetHeight + "px",
  );
  const next = { width: svg.clientWidth, height: svg.clientHeight };
  camera.x += (next.width - canvasSize.width) / 2;
  camera.y += (next.height - canvasSize.height) / 2;
  canvasSize = next;
  if (current) draw();
}).observe(svg);
