// Local operator intake. No file is opened in a renderer or put in the public webroot.
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  lstatSync,
  readFileSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
export function inspect(bytes) {
  if (
    bytes.length > 8 * 1024 * 1024 ||
    bytes.length < 28 ||
    bytes.toString("ascii", 0, 4) !== "glTF" ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length
  )
    throw Error("Invalid GLB");
  const n = bytes.readUInt32LE(12);
  if (
    n > 524288 ||
    n % 4 ||
    bytes.toString("ascii", 16, 20) !== "JSON" ||
    n + 28 > bytes.length
  )
    throw Error("Invalid document");
  const json = JSON.parse(bytes.toString("utf8", 20, 20 + n));
  if (
    json.asset?.version !== "2.0" ||
    json.extensionsRequired?.length ||
    json.animations?.length ||
    json.skins?.length
  )
    throw Error("Static glTF 2 only");
  if (
    JSON.stringify(json).includes('"uri":') ||
    json.buffers?.length !== 1 ||
    json.images?.length
  )
    throw Error("Only local buffers without image resources are accepted");
  if (
    !json.meshes?.length ||
    json.meshes.length > 64 ||
    !json.nodes?.length ||
    json.nodes.length > 256
  )
    throw Error("Scene over budget");
  const length = bytes.readUInt32LE(n + 20);
  if (
    bytes.readUInt32LE(n + 24) !== 0x004e4942 ||
    length + n + 28 !== bytes.length ||
    json.buffers[0].byteLength !== length
  )
    throw Error("Invalid binary");
  for (const view of json.bufferViews ?? []) {
    const start = view.byteOffset ?? 0;
    if (
      view.buffer !== 0 ||
      !Number.isSafeInteger(start) ||
      start < 0 ||
      !Number.isSafeInteger(view.byteLength) ||
      view.byteLength <= 0 ||
      start + view.byteLength > length
    )
      throw Error("Out of bounds buffer");
  }
  let count = 0;
  for (const a of json.accessors ?? []) {
    if (
      a.sparse ||
      !Number.isSafeInteger(a.count) ||
      a.count <= 0 ||
      !json.bufferViews?.[a.bufferView]
    )
      throw Error("Invalid data");
    count += a.count;
  }
  if (!count || count > 350000) throw Error("Geometry over budget");
  return true;
}
export function verdict(bytes, scan) {
  try {
    inspect(bytes);
  } catch {
    return "rejected";
  }
  try {
    const status = scan();
    return status === 0 ? "review" : status === 1 ? "rejected" : "quarantine";
  } catch {
    return "quarantine";
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const file = process.argv[2],
    info = lstatSync(file);
  if (!info.isFile() || info.size > 8388608 || !file.endsWith(".glb"))
    throw Error("Only small GLB files");
  const bytes = readFileSync(file),
    ref = randomUUID();
  for (const folder of ["review", "rejected", "quarantine"])
    mkdirSync(".local/" + folder, { recursive: true, mode: 0o700 });
  const inbox = ".local/quarantine/" + ref;
  writeFileSync(inbox, bytes, { flag: "wx", mode: 0o600 });
  const result = verdict(
    bytes,
    () =>
      spawnSync("clamscan", ["--no-summary", inbox], { timeout: 20000 }).status,
  );
  if (result !== "quarantine")
    renameSync(inbox, ".local/" + result + "/" + ref);
  console.log(ref, result);
  if (result !== "review") process.exitCode = 1;
}
