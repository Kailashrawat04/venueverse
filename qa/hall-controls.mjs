import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const file = pathToFileURL(resolve("dist/tour/VenueVerse-Tour.html")).href;
const b = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const p = await b.newPage({
    viewport: { width: 1360, height: 820 },
    reducedMotion: "no-preference",
  });
  p.setDefaultTimeout(90000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  const done = (mode) =>
    p
      .locator('.cWorld[data-rendered="' + mode + '"][data-motion="idle"]')
      .waitFor();
  const tab = (name) => p.getByRole("button", { name, exact: true }).click();
  const pick = async (candidates, mode) => {
    const rect = await p.locator(".cWorld").boundingBox();
    for (const [x, y] of candidates) {
      const pos = [rect.x + x * rect.width, rect.y + y * rect.height];
      await p.mouse.move(...pos);
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      const tip = await p.locator(".cTip").allTextContents();
      if (!tip.length || tip[0].includes("Unavailable")) continue;
      const id = await p.locator(".cTip strong").textContent();
      await p.mouse.click(...pos);
      await done(mode);
      if (mode === "eye")
        assert.equal(await p.locator(".cMeta h2").textContent(), id);
      console.log("PASS 3D pick", id, mode);
      return;
    }
    throw new Error("No active 3D hit " + mode);
  };
  await p.goto(file);
  await done("bowl");
  await pick(
    [
      [0.46, 0.64],
      [0.47, 0.7],
      [0.41, 0.61],
      [0.54, 0.59],
      [0.48, 0.66],
      [0.55, 0.69],
      [0.5, 0.6],
    ],
    "eye",
  );
  await tab("Concerts");
  await done("bowl");
  await pick(
    [
      [0.5, 0.68],
      [0.5, 0.71],
      [0.56, 0.76],
      [0.53, 0.64],
      [0.52, 0.6],
      [0.5, 0.8],
      [0.6, 0.66],
      [0.43, 0.72],
      [0.44, 0.77],
    ],
    "block",
  );
  await pick(
    [
      [0.47, 0.5],
      [0.53, 0.5],
      [0.42, 0.5],
      [0.59, 0.5],
      [0.38, 0.48],
    ],
    "eye",
  );
  await p.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type.startsWith("webgl")
        ? null
        : original.call(this, type, ...rest);
    };
  });
  await p.goto(file + "?cinema=Delhi");
  await p.locator(".vvFullGrid").waitFor();
  await p.locator('.vvFullGrid button[aria-label^="F8,"]').click();
  await tab("Hold in demo");
  await tab("Release demo hold");
  await tab("Concerts");
  await p
    .locator(".cMap")
    .getByRole("button", { name: /Block 102,/ })
    .press("Enter");
  await p.locator(".cMatrix button:enabled").first().click();
  await tab("Hold in demo");
  await tab("Release demo hold");
  console.log("PASS Cinema and concert fallback booking without WebGL");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
