import assert from "node:assert/strict";
import { chromium } from "playwright";
import { origin, session, credentials, id } from "./http.mjs";
import { button, signIn } from "./signup.mjs";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const user = credentials();
const device = await session(false);
await device.api("auth/signup", user);
const show = id();
const stock = await device.api("shows/" + show + "/seats");
const label = stock.inventory.find((s) => s[2] === "FREE")[0];
const held = await device.hold(show, [label]);
const browser = await chromium.launch({
  args: ["--disable-webgl", "--disable-dev-shm-usage"],
});
const errors = [];
try {
  const p = await browser.newPage({
    ignoreHTTPSErrors: true,
    reducedMotion: "reduce",
    viewport: { width: 1250, height: 880 },
  });
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin + "/?cinema=Mumbai");
  await button(p, "Shows").click();
  await p.getByLabel("Search shows").fill("Byond Orbt");
  await p
    .locator(".showCard strong")
    .filter({ hasText: "Beyond Orbit" })
    .first()
    .waitFor();
  await p.screenshot({ path: ".local/search25.jpg", quality: 88 });
  await button(p, "Close").click();
  console.log("PASS misspelled search from Shows");
  await button(p, "Sign in").click();
  await signIn(p, user);
  await button(p, "My account").click();
  await p.getByRole("button", { name: /Resume hold/ }).click();
  await p.getByText(/Seats held for/).waitFor();
  const released = p.waitForResponse(
    (r) => r.url().endsWith(held.ticket) && r.request().method() === "DELETE",
  );
  await button(p, "Close").click();
  assert.equal((await released).status(), 200);
  assert.equal((await device.api("cart")).items.length, 0);
  console.log("PASS second browser resumed and released the original hold");
  await button(p, "My account").click();
  await button(p, "Sign out").click();
  await button(p, "Staff").click();
  await p.getByLabel("Local staff PIN").fill(process.env.STAFF_PIN);
  await button(p, "Operator sign in").click();
  await button(p, "Sales report").click();
  await p.locator(".dailySales").waitFor();
  await p.getByLabel("Sales city").selectOption("Mumbai");
  await p.locator(".vvSales").scrollIntoViewIfNeeded();
  await p
    .locator(".vvSales")
    .screenshot({ path: ".local/sales25.jpg", quality: 90 });
  assert((await p.locator(".dailySales").innerText()).includes("Mumbai"));
  assert(!(await p.locator(".dailySales").innerText()).includes("Pune"));
  assert.deepEqual(errors, []);
  console.log("PASS 30-day operator report and city filter");
} finally {
  await browser.close();
  await device.release(held);
}
