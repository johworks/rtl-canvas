import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { apply, diff, ProjectError, revision, validate } from "./core.ts";
import { readProject, applyToDisk } from "./store.ts";
export async function serve(directory: string, port = 4317) {
  const root = resolve(directory);
  await readProject(root);
  const token = randomBytes(24).toString("hex");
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
        if (req.method === "GET" && url.pathname === "/api/project") {
          const project = await readProject(root);
          send(200, {
            project,
            revision: await revision(project),
            diagnostics: validate(project),
          });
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
  const address = server.address() as { port: number };
  return { server, url: `http://127.0.0.1:${address.port}/#${token}` };
}
