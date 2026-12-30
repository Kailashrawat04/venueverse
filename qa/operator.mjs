import { chromium } from "playwright";
import { origin, id, session, wait } from "./http.mjs";
import assert from "node:assert/strict";
assert(
  process.env.STAFF_PIN,
  "Load the private local test fixture before running the operator browser test",
);
const a = await session();
const show = id();
const data = await a.api("shows/" + show + "/seats");
const seat = data.inventory.find((r) => r[2] === "FREE")[0];
const held = await a.hold(show, [seat]);
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
try {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin, { waitUntil: "domcontentloaded" });
  await p
    .getByText(/available · IST/)
    .first()
    .waitFor();
  await p.getByRole("button", { name: "Staff", exact: true }).click();
  await p.getByLabel("Local staff PIN").fill(process.env.STAFF_PIN);
  await p.getByText("Operator sign in").click();
  await p.getByLabel("Seat ID").fill(seat);
  await p.getByText(seat + " · HELD", { exact: true }).waitFor();
  await p.route("**/api/operator", async (route) => {
    await wait(650);
    await route.continue();
  });
  await p.getByText("Block seat", { exact: true }).click();
  await p.getByText(seat + " · BLOCKED · Saving…", { exact: true }).waitFor();
  await p.getByText(/Seat occupied or unknown/).waitFor();
  await p.getByText(seat + " · HELD", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS optimistic operator preview reverted after HTTP 409 on a held seat",
  );
} finally {
  await browser.close();
  await a.release(held);
}
