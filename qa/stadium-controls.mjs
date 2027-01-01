import { chromium } from "playwright";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const url =
  pathToFileURL(resolve("dist/tour/VenueVerse-Tour.html")).href +
  "?stadium=Mumbai";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1380, height: 830 },
    reducedMotion: "no-preference",
  });
  p.setDefaultTimeout(90000);
  const button = (name) => p.getByRole("button", { name });
  const done = (mode) =>
    p
      .locator('.cWorld[data-motion="idle"][data-rendered="' + mode + '"]')
      .waitFor();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  await p.goto(url);
  await done("bowl");
  const r = await p.locator(".cWorld").boundingBox();
  const point = (x, y) => [r.x + x * r.width, r.y + y * r.height];
  const section = point(0.49, 0.273);
  await p.mouse.move(...section);
  const tip = p.getByRole("tooltip");
  await tip.waitFor({ timeout: 18000 });
  assert.match(await tip.innerText(), /Block [12]\d\d/);
  const number = (await tip.innerText()).split(" ")[1];
  await p.mouse.click(...section);
  await p.locator('.cWorld[data-motion="moving"]').waitFor();
  await done("block");
  assert((await p.locator(".cOver small").innerText()).includes(number));
  console.log("PASS raycast block and animated fly-in", number);
  for (const x of [0.476, 0.524, 0.43, 0.57, 0.38, 0.62, 0.33]) {
    const seat = point(x, 0.5);
    await p.mouse.move(...seat);
    const text = await tip.innerText({ timeout: 5000 }).catch(() => "");
    if (!text.startsWith(number + "-") || text.includes("Unavailable"))
      continue;
    await p.mouse.click(...seat);
    await done("eye");
    assert(
      (await p.locator(".cOver small").innerText()).includes(
        text.split("\n")[0],
      ),
    );
    console.log(
      "PASS raycast chair and animated eye view",
      text.split("\n")[0],
    );
    break;
  }
  assert.equal(await p.locator(".cChosen div").count(), 1);
  await button("Expand view").click();
  await p.keyboard.press("Escape");
  await p.locator(".cTour:not(.expanded)").waitFor();
  await p.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes("webgl") ? null : get.call(this, type, ...args);
    };
  });
  await p.reload();
  await p.locator(".cMap").waitFor();
  await button(/Block 105,/).press("Enter");
  await p.locator(".cMatrix button:enabled").first().click();
  await button("Hold in demo").click();
  await p.locator(".holdInfo").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS expanded view, Escape and 2D-only hold with WebGL disabled",
  );
} finally {
  await browser.close();
}
