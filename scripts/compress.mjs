import { brotliCompressSync, constants } from "node:zlib";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const root = "dist/client/assets";
let before = 0,
  after = 0;
for (const name of readdirSync(root)) {
  if (!/\.(js|css|svg|json)$/.test(name)) continue;
  const raw = readFileSync(join(root, name));
  const br = brotliCompressSync(raw, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 7 },
  });
  if (br.length >= raw.length) continue;
  writeFileSync(join(root, name + ".br"), br);
  before += raw.length;
  after += br.length;
}
console.log("Brotli assets (bytes)", { before, after });
