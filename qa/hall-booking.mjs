import { register } from "./signup.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { origin } from "./http.mjs";
import { profiles } from "../src/venues/halls/profiles.js";
const b = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const p = await b.newPage({
    ignoreHTTPSErrors: true,
    viewport: { width: 1130, height: 750 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(110000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message.slice(0, 160));
    console.error(e.message.slice(0, 160));
  });
  p.on("response", (r) => {
    if (r.url().includes("/api/") && r.status() >= 400)
      errors.push("API " + r.status());
  });
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const ready = (mode) =>
    p
      .locator('.cWorld[data-rendered="' + mode + '"][data-motion="idle"]')
      .waitFor();
  // Other functional suites may already have sold seats on the same date.
  const inventoryResponse = (event, city) =>
    p.waitForResponse(
      (r) =>
        r.url().includes("/shows/" + event + "~" + city + "~") &&
        r.url().endsWith("/seats") &&
        r.status() === 200,
    );
  let inventory = inventoryResponse("orbit", "Mumbai");
  await p.goto(origin + "/?cinema=Mumbai");
  await register(p);
  for (const kind of ["cinema", "concert"]) {
    if (kind === "concert") {
      inventory = inventoryResponse("concert", "Mumbai");
      await button("Concerts").click();
    }
    const cinema = kind === "cinema";
    for (const [i, g] of Object.values(profiles[kind]).entries()) {
      if (i === 0 && cinema) await ready("bowl");
      else {
        if (i > 0)
          inventory = inventoryResponse(cinema ? "orbit" : "concert", g.city);
        await p.locator(".cTabs button").nth(i).click();
      }
      await p.locator(".cOver h2").filter({ hasText: g.name }).waitFor();
      await ready("bowl");
      const data = await (await inventory).json();
      assert.equal(data.inventory.length, cinema ? 144 : 1584);
      const available = data.inventory.filter((row) => row[2] === "FREE");
      assert(available.length > 0);
      await p
        .locator(".livebar")
        .getByText(new RegExp("^" + available.length + " available"))
        .waitFor();
      if (i === 0)
        await p.screenshot({
          path: ".local/full-" + kind + ".jpg",
          quality: 88,
          fullPage: true,
        });
      if (cinema) {
        const id =
          available.find(([id]) => id === "F8")?.[0] || available[0][0];
        await p.locator('.matrix button[aria-label^="' + id + ',"]').click();
      } else {
        await p.locator(".cNumbers button:enabled").nth(i).click();
        await ready("block");
        await p.locator(".cMatrix button:enabled").nth(10).click();
      }
      await ready("eye");
      assert.equal(await p.locator(".cChosen div").count(), 1);
      const held = p.waitForResponse(
        (r) =>
          r.url().endsWith("/api/holds") && r.request().method() === "POST",
      );
      await p.locator(".cFoot .primary").click();
      assert.equal((await held).status(), 200);
      await p.getByText(/Seats held for/).waitFor();
      const closed = p.waitForResponse(
        (r) =>
          r.url().includes("/api/holds/") && r.request().method() === "DELETE",
      );
      await button("Close").click();
      assert.equal((await closed).status(), 200);
      console.log(
        "PASS live",
        g.name,
        "inventory, seat view, hold and release",
      );
    }
    await p.setViewportSize({ width: 390, height: 844 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      kind + " overflow",
    );
    await p.setViewportSize({ width: 1130, height: 750 });
  }
  assert.deepEqual(errors, []);
  console.log("PASS mobile widths and no API or JavaScript errors");
} finally {
  await b.close();
}
