import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { resolve, dirname, basename } from "node:path";
import {
  catalogProject,
  listProjects,
  createCatalogProject,
} from "./projects.ts";
import { randomBytes } from "node:crypto";
import { apply, diff, ProjectError, revision, validate } from "./core.ts";
import { readProject, applyToDisk } from "./store.ts";
import {
  runVerification,
  listEvidence,
  defaultRunOptions,
  artifactPath,
} from "./runs.ts";
export async function serve(directory: string, port = 4317) {
  const defaultRoot = await realpath(resolve(directory));
  const workspace = dirname(defaultRoot);
  await readProject(defaultRoot);
  const token = randomBytes(24).toString("hex");
  let activeRun: { controller: AbortController; root: string } | null = null;
  const server = createServer(async (req, res) => {
    const send = (status: number, data: unknown) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const host = `127.0.0.1:${(server.address() as { port: number }).port}`;
      if (req.headers.host !== host) {
        send(403, { error: "Invalid host" });
        return;
      }
      const url = new URL(req.url ?? "/", `http://${host}`);
      if (url.pathname.startsWith("/api/")) {
        if (req.headers["x-rtlcanvas-token"] !== token) {
          send(403, {
            error:
              "Open the URL printed by the local server to authorize this editor.",
          });
          return;
        }
        if (req.headers.origin && req.headers.origin !== `http://${host}`) {
          send(403, { error: "Invalid origin" });
          return;
        }
        if (url.pathname === "/api/projects" && req.method === "GET") {
          send(200, { workspace, projects: await listProjects(workspace) });
          return;
        }
        if (url.pathname === "/api/projects" && req.method === "POST") {
          if (!req.headers["content-type"]?.startsWith("application/json")) {
            send(415, { error: "Expected application/json" });
            return;
          }
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (Buffer.byteLength(body) > 10000) {
              send(413, { error: "Project request too large" });
              return;
            }
          }
          const data = JSON.parse(body);
          if (
            !data ||
            typeof data.name !== "string" ||
            !data.name.trim() ||
            Object.keys(data).some((k) => !["name", "template"].includes(k)) ||
            (data.template !== undefined && typeof data.template !== "string")
          ) {
            send(400, { error: "Expected a name and optional template" });
            return;
          }
          send(
            201,
            await createCatalogProject(workspace, data.name, data.template),
          );
          return;
        }
        const key = req.headers["x-rtlcanvas-project"];
        if (key !== undefined && typeof key !== "string") {
          send(400, { error: "Invalid project selection" });
          return;
        }
        const root = key ? await catalogProject(workspace, key) : defaultRoot;
        if (req.method === "GET" && url.pathname === "/api/project") {
          const project = await readProject(root);
          send(200, {
            project,
            revision: await revision(project),
            diagnostics: validate(project),
            evidence: await listEvidence(root),
            location: { key: basename(root), directory: root, workspace },
          });
          return;
        }
        if (req.method === "GET" && url.pathname === "/api/artifact") {
          const file = await artifactPath(
            root,
            url.searchParams.get("run") ?? "",
            url.searchParams.get("path") ?? "",
          );
          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Cache-Control": "no-store",
          });
          res.end(await readFile(file));
          return;
        }
        if (req.method === "POST" && url.pathname === "/api/cancel") {
          const matches = activeRun?.root === root;
          if (matches) activeRun!.controller.abort();
          send(200, { cancelled: matches });
          return;
        }
        if (req.method === "POST" && url.pathname === "/api/run") {
          if (!req.headers["content-type"]?.startsWith("application/json")) {
            send(415, { error: "Expected application/json" });
            return;
          }
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 10000) {
              send(413, { error: "Run request too large" });
              return;
            }
          }
          const requested = JSON.parse(body);
          if (
            !requested ||
            Array.isArray(requested) ||
            Object.keys(requested).some(
              (k) => !Object.hasOwn(defaultRunOptions, k),
            )
          ) {
            send(400, { error: "Unknown run option" });
            return;
          }
          // Acquire after reading the body: another request can arrive while
          // that read is awaiting chunks. No await may separate check and set.
          if (activeRun) {
            send(409, { error: "A verification run is already active" });
            return;
          }
          activeRun = { controller: new AbortController(), root };
          try {
            const run = await runVerification(
              root,
              { ...defaultRunOptions, ...requested },
              activeRun.controller.signal,
            );
            send(200, { run, evidence: await listEvidence(root) });
          } finally {
            activeRun = null;
          }
          return;
        }
        if (
          req.method === "POST" &&
          ["/api/preview", "/api/apply"].includes(url.pathname)
        ) {
          if (!req.headers["content-type"]?.startsWith("application/json")) {
            send(415, { error: "Expected application/json" });
            return;
          }
          let body = "";
          for await (const chunk of req) {
            body += chunk;
            if (Buffer.byteLength(body) > 1_000_000) {
              send(413, { error: "Proposal too large" });
              return;
            }
          }
          const proposal = JSON.parse(body),
            before = await readProject(root);
          if (url.pathname === "/api/preview") {
            const project = await apply(before, proposal);
            send(200, {
              project,
              diff: diff(before, project),
              diagnostics: validate(project),
            });
          } else {
            const result = await applyToDisk(root, proposal);
            send(200, { ...result, diagnostics: validate(result.project) });
          }
          return;
        }
        send(404, { error: "Unknown API endpoint" });
        return;
      }
      if (req.method !== "GET") {
        send(405, { error: "Method not allowed" });
        return;
      }
      const assets: Record<string, [string, string]> = {
        "/": ["index.html", "text/html"],
        "/app.js": ["app.js", "text/javascript"],
        "/style.css": ["style.css", "text/css"],
      };
      const asset = assets[url.pathname];
      if (!asset) {
        send(404, { error: "Not found" });
        return;
      }
      const data = await readFile(
        new URL(`../dist/web/${asset[0]}`, import.meta.url),
      );
      res.writeHead(200, {
        "Content-Type": asset[1],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      res.end(data);
    } catch (e) {
      send(
        e instanceof ProjectError ? 409 : e instanceof SyntaxError ? 400 : 500,
        e instanceof ProjectError
          ? { diagnostics: e.diagnostics }
          : { error: (e as Error).message },
      );
    }
  });
  await new Promise<void>((ok, no) => {
    server.once("error", no);
    server.listen(port, "127.0.0.1", ok);
  });
  const shutdown = () => {
    activeRun?.controller.abort();
    server.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  server.once("close", () => {
    process.removeListener("SIGINT", shutdown);
    process.removeListener("SIGTERM", shutdown);
  });
  const address = server.address() as { port: number };
  return { server, url: `http://127.0.0.1:${address.port}/#${token}` };
}
