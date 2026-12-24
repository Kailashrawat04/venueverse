import { build } from "esbuild";
import { sourceZip } from "./source.mjs";
import {
  readdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
} from "node:fs";
import { extname } from "node:path";
const root = "dist/client";
const mime = {
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".webp": "image/webp",
  ".zip": "application/zip",
};
writeFileSync(root + "/venueverse-source.zip", sourceZip());
const assets = {};
for (const name of readdirSync(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (name.isDirectory()) continue;
  const path = name.parentPath + "/" + name.name;
  const url = path.replaceAll("\\", "/").slice(root.length);
  assets[url === "/index.html" ? "/" : url] = [
    mime[extname(path)] || "application/octet-stream",
    readFileSync(path).toString("base64"),
  ];
}
await build({
  entryPoints: ["server/worker.js"],
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  outfile: "dist/server/index.js",
  minify: true,
  plugins: [
    {
      name: "embed-assets",
      setup(ctx) {
        ctx.onResolve({ filter: /^virtual:assets$/ }, () => ({
          path: "assets",
          namespace: "embedded",
        }));
        ctx.onLoad({ filter: /.*/, namespace: "embedded" }, () => ({
          contents: JSON.stringify(assets),
          loader: "json",
        }));
      },
    },
  ],
});
if (existsSync(".openai/hosting.json")) {
  mkdirSync("dist/.openai", { recursive: true });
  copyFileSync(".openai/hosting.json", "dist/.openai/hosting.json");
}
