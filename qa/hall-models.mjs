import { chromium } from "playwright";
import { build } from "esbuild";
import { cinemas, concerts } from "../src/venues/halls/profiles.js";
import assert from "node:assert/strict";

// Load the GLBs saved by qa/halls.mjs in a separate page, independent of the renderer.
const loader = await build({
  stdin: {
    contents:
      'import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js"; import {Box3} from "three"; window.resolver = new GLTFLoader(); window.Bounds = Box3;',
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  minify: true,
  format: "iife",
});
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
try {
  for (const g of [...Object.values(cinemas), ...Object.values(concerts)]) {
    const p = await browser.newPage();
    await p.setContent('<input type="file"/>');
    await p.addScriptTag({ content: loader.outputFiles[0].text });
    const filename =
      g.short.replaceAll(" ", "-") +
      (g.kind === "concert" ? "-arena" : "") +
      "-study.glb";
    await p.locator("input").setInputFiles(".local/halls/" + filename);
    const info = await p.evaluate(async () => {
      const bytes = await document
        .querySelector("input")
        .files[0].arrayBuffer();
      const { scene } = await window.resolver.parseAsync(bytes, "");
      const bounds = new window.Bounds().setFromObject(scene);
      let count = 0,
        mapped = 0;
      scene.traverse((n) => {
        if (n.isInstancedMesh && n.name.startsWith("Individual"))
          count += n.count;
        if (n.material?.map?.image?.width > 0) mapped++;
      });
      return {
        count,
        mapped,
        width: bounds.max.x - bounds.min.x,
        depth: bounds.max.z - bounds.min.z,
      };
    });
    assert.equal(info.count, g.kind === "cinema" ? 144 : 1584);
    assert(info.mapped >= 1);
    assert(info.width >= (g.screen || 36) && info.depth > 20);
    console.log(
      "PASS reloaded",
      filename,
      info.count,
      "chairs,",
      info.mapped,
      "textured meshes",
    );
    await p.close();
  }
} finally {
  await browser.close();
}
