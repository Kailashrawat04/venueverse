import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { grounds } from "../src/venues/cricket/grounds.js";

const dir = ".local/stadiums";
await mkdir(dir, { recursive: true });
const server = process.env.ORIGIN;
const url = server
  ? server + "/?stadium=Mumbai"
  : pathToFileURL(resolve("dist/tour/VenueVerse-Tour.html")).href +
    "?stadium=Mumbai";
if (server && !/^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(server))
  throw new Error("Use a local test server");
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1380, height: 830 },
    reducedMotion: "reduce",
    ignoreHTTPSErrors: true,
    acceptDownloads: true,
  });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message.slice(0, 220));
    console.log("ERROR", errors.at(-1));
  });
  p.on("console", (m) => {
    if (m.type() === "warning" && !m.text().includes("GPU stall"))
      console.log("warn", m.text().slice(0, 160));
  });
  p.setDefaultTimeout(90000);
  const art = (name) => dir + "/" + (server ? "stack-" : "") + name + ".jpg";
  const snap = async (name, mode = "bowl") => {
    await p
      .locator('.cWorld[data-motion="idle"][data-rendered="' + mode + '"]')
      .waitFor();
    await p.mouse.move(2, 2);
    await p.screenshot({ path: art(name), quality: 89, fullPage: true });
  };
  const button = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  await p.goto(url);
  for (const [i, g] of Object.values(grounds).entries()) {
    if (i) await p.locator(".cTabs button").nth(i).click();
    await p.locator(".cOver h2").filter({ hasText: g.name }).waitFor();
    await p.locator(".cNumbers button:enabled").first().waitFor();
    await snap(g.city);
    const title = await p.locator(".cOver h2").textContent();
    assert.equal(title, g.name);
    assert.equal(await p.locator(".cNumbers button").count(), 32);
    if (!server) {
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        button("Export GLB").click(),
      ]);
      const path = dir + "/" + d.suggestedFilename();
      await d.saveAs(path);
      const glb = await readFile(path);
      assert.equal(glb.toString("ascii", 0, 4), "glTF");
      assert.equal(glb.readUInt32LE(4), 2);
      assert.equal(glb.readUInt32LE(8), glb.length);
      const doc = JSON.parse(
        glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)),
      );
      assert(doc.nodes.some((n) => n.name?.includes(g.name)));
      const chairs = doc.nodes.find(
        (n) => n.name === "Individual sample seats",
      );
      const pos =
        chairs.extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION;
      assert.equal(doc.accessors[pos].count, 2304);
      console.log(
        "PASS",
        d.suggestedFilename(),
        glb.length,
        "bytes",
        doc.meshes.length,
        "meshes, 2304 chairs",
      );
    }
    const section = i === 2 ? "203" : "109";
    if (i === 1) {
      await button("Map").click();
      await p
        .locator(".cMap")
        .getByRole("button", { name: /Block 109,/ })
        .press("Enter");
    } else await button(new RegExp("Section " + section + " ")).click();
    await snap(g.city + "-block", "block");
    assert.equal(await p.locator(".cMatrix button").count(), 72);
    await p.locator(".cMatrix button:enabled").nth(22).click();
    await snap(g.city + "-eye", "eye");
    assert.equal(await p.locator(".cChosen div").count(), 1);
    const r = await p.locator(".cWorld").boundingBox();
    await p.mouse.move(r.x + r.width * 0.4, r.y + r.height * 0.52);
    await p.mouse.down();
    await p.mouse.move(r.x + r.width * 0.57, r.y + r.height * 0.42);
    await p.mouse.up();
    await button("Reset view").click();
    if (!server) {
      await button("Hold in demo").click();
      await p.locator(".holdInfo").waitFor();
      await button("Release demo hold").click();
      await p.locator(".holdInfo").waitFor({ state: "hidden" });
    }
    console.log("PASS", g.city, "section, seating grid, seat view, controls");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await button("Back to seats").click();
  await snap("mobile", "block");
  assert(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("PASS narrow viewport, no JS exceptions");
} finally {
  await browser.close();
}
