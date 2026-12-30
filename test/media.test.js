import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict } from "../scripts/media.mjs";
function glb(fields = {}) {
  const doc = JSON.stringify({
    asset: { version: "2.0" },
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: 36 }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ componentType: 5126, count: 3, type: "VEC3", bufferView: 0 }],
    ...fields,
  });
  const n = Math.ceil(doc.length / 4) * 4,
    b = Buffer.alloc(28 + n + 36, 32);
  b.write("glTF");
  b.writeUInt32LE(2, 4);
  b.writeUInt32LE(b.length, 8);
  b.writeUInt32LE(n, 12);
  b.write("JSON", 16);
  b.write(doc, 20);
  b.writeUInt32LE(36, n + 20);
  b.writeUInt32LE(0x004e4942, n + 24);
  return b;
}
test("GLB intake keeps clean files for review and fails closed on scanner outage", () => {
  assert.equal(
    verdict(glb(), () => 0),
    "review",
  );
  assert.equal(
    verdict(glb(), () => 1),
    "rejected",
  );
  assert.equal(
    verdict(glb(), () => 2),
    "quarantine",
  );
  assert.equal(
    verdict(glb(), () => {
      throw Error("no scanner");
    }),
    "quarantine",
  );
});
test("No external resources, malformed chunks or oversized geometry", () => {
  for (const b of [
    Buffer.from("hello"),
    glb({ images: [{ uri: "https://example.invalid/t" }] }),
    glb({ accessors: [{ count: 400000, bufferView: 0 }] }),
  ])
    assert.equal(
      verdict(b, () => 0),
      "rejected",
    );
});
