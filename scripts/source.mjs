import { zipSync } from "fflate";
import { readFileSync, readdirSync, statSync } from "node:fs";
// Include only project source. Exclude databases, site metadata, credentials and build output.
export function sourceZip() {
  const files = {};
  function add(path) {
    if (statSync(path).isDirectory()) {
      for (const file of readdirSync(path)) add(path + "/" + file);
    } else files["venueverse/" + path] = readFileSync(path);
  }
  [
    ".env.example",
    ".dockerignore",
    ".gitattributes",
    "compose.yaml",
    "compose.scale.yaml",
    "compose.data.yaml",
    "compose.hosted.yaml",
    "docs/DEPLOYMENT.md",
    "docs/results/2.6",
    "analytics",
    "tsconfig.json",
    "backend/pom.xml",
    "backend/src",
    "infra",
    "qa",
    "index.html",
    "README.md",
    "HANDOFF.md",
    "docs/HANDOFF-2.0.md",
    "docs/HANDOFF-2.1.md",
    "docs/STADIUMS.md",
    "docs/CINEMA-CONCERTS.md",
    "docs/HANDOFF-2.2.md",
    "docs/results/2.3",
    "docs/results/2.4",
    "docs/results/2.5",
    "docs/DATA.md",
    "docs/HANDOFF-2.4.md",
    "docs/HANDOFF-2.5.md",
    "docs/SECURITY.md",
    "docs/HANDOFF-2.3.md",
    "docs/ARCHITECTURE.md",
    "docs/OPERATIONS.md",
    "docs/openapi.json",
    "docs/ORIGINAL.md",
    "docs/event.schema.json",
    ".github/workflows/verify.yml",
    ".gitignore",
    "package.json",
    "package-lock.json",
    "vite.config.js",
    "drizzle.config.ts",
    "drizzle",
    "db",
    "test",
    "scripts",
    "src",
    "server",
    "public",
  ].forEach(add);
  return zipSync(files, { level: 6 });
}
export function downloads(server) {
  server.middlewares.use("/venueverse-source.zip", (_, res) => {
    res.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="venueverse-source.zip"',
    });
    res.end(sourceZip());
  });
}
