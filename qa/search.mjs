import { chromium } from "playwright";
import assert from "node:assert/strict";
import { origin } from "./http.mjs";
import { mkdirSync } from "node:fs";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const p = await ctx.newPage();
  const paths = [];
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("request", (r) => {
    if (r.url().includes("/api/shows?")) paths.push(r.url());
  });
  await p.goto(origin, { waitUntil: "domcontentloaded" });
  await p
    .getByText(/available · IST/)
    .first()
    .waitFor();
  await p.getByRole("button", { name: "Shows", exact: true }).click();
  await p.locator(".showCard").first().waitFor();
  assert.equal(paths.length, 1);
  const box = p.getByLabel("Search shows");
  await box.pressSequentially("nobody", { delay: 25 });
  await p.getByText("No matching shows").waitFor();
  assert.equal(paths.length, 2);
  await p.getByText("Clear filters").click();
  await p.locator(".showCard").first().waitFor();
  await box.fill("golden");
  await p.locator(".vvSkeleton").waitFor();
  await p.getByText("A Golden Tide", { exact: true }).waitFor();
  await p.waitForFunction(
    () => document.querySelector(".showCard img")?.naturalWidth > 0,
  );
  assert.equal(await p.locator(".showCard").count(), 1);
  assert(
    await p.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth,
    ),
  );
  mkdirSync("reports/browser", { recursive: true });
  await p.screenshot({
    path: "reports/browser/search.png",
    animations: "disabled",
  });
  await p.locator(".showCard").first().click();
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p
    .getByText(/available · IST/)
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS 390px show picker, debounce, skeleton, empty state, filters and selection",
  );
} finally {
  await browser.close();
}
