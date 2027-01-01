import { register } from "./signup.mjs";
import { chromium } from "playwright";
import { origin } from "./http.mjs";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const dir = "reports/browser";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const errors = [];
async function open() {
  const c = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const p = await c.newPage();
  p.setDefaultTimeout(35000);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 140));
  });
  await p.goto(origin + (process.env.ENTRY || "/"), {
    waitUntil: "domcontentloaded",
  });
  await register(p);
  return p;
}
const shot = async (p, name) =>
  p.screenshot({
    path: dir + "/" + name + ".png",
    fullPage: true,
    animations: "disabled",
  });
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
const seat = (p, id) => p.locator('button[aria-label^="' + id + ',"]').first();
let a, b;
try {
  a = await open();
  b = await open();
  await Promise.all(
    [a, b].map((p) =>
      p
        .locator(".livebar")
        .getByText(/available · IST/)
        .waitFor(),
    ),
  );
  const target = await a.evaluate(
    () =>
      Array.from(document.querySelectorAll(".matrix button:enabled"))
        .map((b) => b.getAttribute("aria-label").split(",")[0])
        .find((id) => id === "A7") ||
      document
        .querySelector(".matrix button:enabled")
        .getAttribute("aria-label")
        .split(",")[0],
  );
  await seat(a, target).click();
  await shot(a, "cinema");
  await seat(b, target).click();
  await button(a, "Continue").click();
  await a.getByText(/Seats held for/).waitFor();
  await b
    .getByText(/unavailable/)
    .first()
    .waitFor();
  await b.locator(".replacement button").first().waitFor();
  assert.equal(await seat(b, target).isDisabled(), true);
  console.log(
    "PASS isolated buyers, held seat",
    target,
    "and alternative suggestions",
  );
  await shot(b, "conflict");
  await a.reload({ waitUntil: "domcontentloaded" });
  await a.getByText(/Seats held for/).waitFor();
  await a.locator("select.vvselect").selectOption("slow");
  await button(a, "Confirm booking").click();
  await a.getByText("Payment pending").waitFor();
  await a.reload({ waitUntil: "domcontentloaded" });
  await a.getByText("Booking confirmed").waitFor();
  assert.equal((await a.getByTestId("pass").textContent()).length, 36);
  await button(a, "Cancel booking").click();
  await button(a, "Yes, cancel booking").click();
  await a.getByText("Refund completed").waitFor();
  await button(a, "Back to seats").click();
  console.log("PASS restored hold, pending payment reload, QR and refund");
  await button(a, "Cricket").click();
  await a.getByText("Select a block").first().waitFor();
  await a.getByText(/2304 available/).waitFor();
  await button(a, "Concerts").click();
  await a.getByText(/1584 available/).waitFor();
  await a.getByText("Halo", { exact: true }).first().click();
  await a.waitForTimeout(1000);
  await shot(a, "concert");
  await a.setViewportSize({ width: 390, height: 844 });
  await button(a, "Cinema").click();
  await a.waitForTimeout(1000);
  await shot(a, "mobile");
  assert.ok(
    await a.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("PASS venue tabs, concert stage and mobile width");
} catch (e) {
  if (a) {
    console.log((await a.locator("body").innerText()).slice(-680));
    await shot(a, "last");
  }
  throw e;
} finally {
  await browser.close();
}
