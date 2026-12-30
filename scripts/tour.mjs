import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const { outputFiles } = await build({
  entryPoints: ["src/venues/cricket/Standalone.jsx"],
  write: false,
  outdir: "dist/tour",
  bundle: true,
  format: "iife",
  target: "es2022",
  minify: true,
  legalComments: "inline",
  define: { "process.env.NODE_ENV": '"production"' },
});
const js = outputFiles
  .find((f) => f.path.endsWith(".js"))
  .text.replace(/<\/script/gi, "<\\/script");
const css = outputFiles.find((f) => f.path.endsWith(".css")).text;
const font = readFileSync(
  "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
).toString("base64");
const licenses = [
  "@fontsource-variable/manrope",
  "react",
  "react-dom",
  "scheduler",
  "three",
  "lucide-react",
]
  .map(
    (name) =>
      name + "\n" + readFileSync("node_modules/" + name + "/LICENSE", "utf8"),
  )
  .join("\n\n")
  .replace(/-->/g, "-- >");
const html =
  "<!--\n" +
  licenses +
  "\n-->" +
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VenueVerse · Indian cricket grounds</title><style>' +
  css +
  '@font-face{font-family:"Manrope Variable";font-weight:200 800;src:url(data:font/woff2;base64,' +
  font +
  ') format("woff2")}.offApp{width:min(94%,1420px);margin:auto;padding-bottom:24px}.offBar,.offBar strong{display:flex;align-items:center;gap:12px}.offBar{height:78px;margin-bottom:18px;border-bottom:1px solid #ffffff20}.offBar strong{font-size:22px;letter-spacing:-1px}.offBar span{color:#aba4be;font-size:14px}.offBar small{margin-left:auto;border:1px solid #a67df459;background:#bd9afa13;color:#d7bfff;border-radius:22px;padding:6px 12px}.holdInfo{color:#98e6ce;font-size:14px;margin-bottom:15px}@media(max-width:600px){.offBar span{display:none}.offBar{height:61px}.offBar strong{font-size:18px}.offBar small{font-size:11px}}</style></head><body><div id="root"></div><script>' +
  js +
  "</script></body></html>";
mkdirSync("dist/tour", { recursive: true });
writeFileSync("dist/tour/VenueVerse-Stadiums.html", html);
console.log("Offline stadiums built", html.length, "bytes");
