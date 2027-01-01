import { register } from "./signup.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { origin } from "./http.mjs";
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
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  p.on("response", (r) => {
    if (r.url().includes("/api/") && r.status() >= 400)
      errors.push("API " + r.status());
  });
  await p.goto(origin + "/?stadium=Mumbai");
  await register(p);
  const wait = (mode) =>
    p
      .locator('.cWorld[data-rendered="' + mode + '"][data-motion="idle"]')
      .waitFor();
  for (let i = 0; i < 3; i++) {
    if (i) await p.locator(".cTabs button").nth(i).click();
    await wait("bowl");
    await p.locator(".cNumbers button:enabled").first().waitFor();
    assert.equal(await p.locator(".cNumbers button:enabled").count(), 32);
    const city = await p
      .locator(".cTabs [aria-pressed=true] span")
      .textContent();
    assert.equal(city, ["Mumbai", "Delhi", "Ahmedabad"][i]);
    await p
      .locator(".cNumbers button:enabled")
      .nth(i + 5)
      .click();
    await wait("block");
    await p.locator(".cMatrix button:enabled").nth(11).click();
    await wait("eye");
    await p.getByRole("button", { name: "Hold seats", exact: true }).click();
    await p.getByText(/Seats held for/).waitFor();
    const closed = p.waitForResponse(
      (r) =>
        r.url().includes("/api/holds/") && r.request().method() === "DELETE",
    );
    await p.getByRole("button", { name: "Close", exact: true }).click();
    assert.equal((await closed).status(), 200);
    console.log("PASS live", city, "inventory, seat, hold dialog and release");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator(".cTour").waitFor();
  const width = await p.evaluate(() => document.documentElement.scrollWidth);
  assert(width <= 390, "Overflow at 390 px: " + width);
  console.log("PASS live mobile width", width);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
