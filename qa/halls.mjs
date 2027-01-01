import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { profiles } from "../src/venues/halls/profiles.js";
const dir = ".local/halls";
await mkdir(dir, { recursive: true });
const b = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const url = pathToFileURL(resolve("dist/tour/VenueVerse-Tour.html")).href;
try {
  const p = await b.newPage({
    viewport: { width: 1360, height: 820 },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  p.setDefaultTimeout(75000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 170));
  });
  p.on("console", (m) => {
    if (/unavailable|failed|error|Invalid|NaN/i.test(m.text()))
      console.log(m.text().slice(0, 160));
  });
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push("Unexpected remote asset");
  });
  const button = (name) => p.getByRole("button", { name, exact: true });
  const ready = (mode) =>
    p
      .locator('.cWorld[data-motion="idle"][data-rendered="' + mode + '"]')
      .waitFor();
  const snap = async (name, mode = "bowl") => {
    await ready(mode);
    await p.mouse.move(2, 2);
    await p.screenshot({
      path: dir + "/" + name + ".jpg",
      quality: 90,
      fullPage: true,
    });
    console.log("Captured", name);
  };
  await p.goto(url);
  for (const kind of ["cinema", "concert"]) {
    const cinema = kind === "cinema";
    await p
      .locator(".vvMode button")
      .nth(cinema ? 0 : 1)
      .click();
    for (const [i, g] of Object.values(profiles[kind]).entries()) {
      await p.locator(".cTabs button").nth(i).click();
      const file = kind + "-" + g.city;
      await p.locator(".cOver h2").filter({ hasText: g.name }).waitFor();
      await snap(file);
      if (!process.env.SHOTS_ONLY) {
        const [download] = await Promise.all([
          p.waitForEvent("download"),
          button("Export GLB").click(),
        ]);
        const path = dir + "/" + download.suggestedFilename();
        await download.saveAs(path);
        const glb = await readFile(path);
        assert.equal(glb.toString("ascii", 0, 4), "glTF");
        assert.equal(glb.readUInt32LE(8), glb.length);
        const doc = JSON.parse(
          glb.toString("utf8", 20, 20 + glb.readUInt32LE(12)),
        );
        const chairs = doc.nodes.find(
          (n) => n.name === "Individual sample seats",
        );
        assert.equal(
          doc.accessors[
            chairs.extensions.EXT_mesh_gpu_instancing.attributes.TRANSLATION
          ].count,
          cinema ? 144 : 1584,
        );
        assert(doc.nodes.some((n) => n.name?.includes(g.name)));
        console.log("PASS", download.suggestedFilename(), glb.length);
      }
      if (cinema) {
        assert.equal(await p.locator(".matrix button").count(), 144);
        await p.locator('.matrix button[aria-label^="F8,"]').click();
      } else {
        assert.equal(await p.locator(".cNumbers button").count(), 22);
        await p
          .getByRole("button", {
            name: i === 1 ? /Section 205 / : /Section 101 /,
          })
          .click();
        await ready("block");
        assert.equal(await p.locator(".cMatrix button").count(), 72);
        if (i === 0) await snap("concert-section", "block");
        await p.locator(".cMatrix button:enabled").nth(22).click();
      }
      await snap(file + "-eye", "eye");
      await button("Hold in demo").click();
      await p.locator(".holdInfo").waitFor();
      await button("Release demo hold").click();
      await p.locator(".holdInfo").waitFor({ state: "hidden" });
      console.log("PASS", file, "seat view, hold and release");
    }
  }
  for (const stage of ["Halo", "Festival"]) {
    await button(stage).click();
    await snap(stage);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  for (const [kind, num] of [
    ["concert", 1],
    ["cinema", 0],
    ["cricket", 2],
  ]) {
    await p.locator(".vvMode button").nth(num).click();
    await snap(kind + "-mobile");
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      kind + " overflow",
    );
  }
  assert.deepEqual(errors, []);
  console.log("PASS all three categories offline, no JS exceptions");
} finally {
  await b.close();
}
