import {
  BufferGeometry,
  BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  DoubleSide,
  CanvasTexture,
  SRGBColorSpace,
  Group,
} from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { stageModel } from "./rig.js";
// glTF vertex colours are linear. The LED textures use sRGB.
const linear = Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : Math.pow((i / 255 + 0.055) / 1.055, 2.4),
);
export function stageGroup(stage) {
  const group = new Group();
  group.name = "VenueVerse " + stage.design.name;
  for (const data of stage.meshes) {
    const g = new BufferGeometry(),
      opts = { side: DoubleSide };
    g.setAttribute("position", new BufferAttribute(data.position.slice(), 3));
    g.setIndex(new BufferAttribute(data.index.slice(), 1));
    g.translate(0, 0, 18);
    g.computeVertexNormals();
    if (data.texture) {
      g.setAttribute("uv", new BufferAttribute(data.uv, 2));
      const tex = new CanvasTexture(data.texture);
      tex.flipY = false;
      tex.colorSpace = SRGBColorSpace;
      opts.map = tex;
    } else {
      opts.vertexColors = true;
      g.setAttribute(
        "color",
        new BufferAttribute(
          Float32Array.from(data.color, (x) => linear[x]),
          3,
        ),
      );
    }
    const obj = new Mesh(g, new MeshBasicMaterial(opts));
    obj.name = data.name;
    group.add(obj);
  }
  return group;
}
export async function binaryStage(stage) {
  const group = stageGroup(stage);
  try {
    return await new GLTFExporter().parseAsync(group, { binary: true });
  } finally {
    for (const obj of group.children) {
      obj.material.map?.dispose();
      obj.material.dispose();
      obj.geometry.dispose();
    }
  }
}
export async function downloadModel(id, image) {
  await image.decode();
  const data = await binaryStage(stageModel(id, image));
  const url = URL.createObjectURL(
    new Blob([data], { type: "model/gltf-binary" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "VenueVerse-" + id + ".glb";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
