import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
await mkdir("dist/web", { recursive: true });
await build({
  entryPoints: ["src/cli.ts"],
  outfile: "dist/cli.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
});
await build({
  entryPoints: ["web/app.ts"],
  outfile: "dist/web/app.js",
  bundle: true,
  platform: "browser",
  format: "esm",
  target: "es2023",
});
for (const name of ["index.html", "style.css"])
  await copyFile(`web/${name}`, `dist/web/${name}`);
console.log("Built CLI and local editor.");
