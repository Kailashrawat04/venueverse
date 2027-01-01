import { chromium } from "playwright";
import { origin, credentials, session } from "./http.mjs";
import { register, button } from "./signup.mjs";
import { codeFor } from "./notices.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const ctx = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
const client = await ctx.newCDPSession(page);
await client.send("WebAuthn.enable");
await client.send("WebAuthn.addVirtualAuthenticator", {
  options: {
    protocol: "ctap2",
    transport: "internal",
    hasResidentKey: true,
    hasUserVerification: true,
    isUserVerified: true,
    automaticPresenceSimulation: true,
  },
});
page.setDefaultTimeout(35000);
page.on("pageerror", (e) => console.log("page error", e.message));
page.on("response", (r) => {
  if (r.url().includes("/api/security/") && r.status() >= 400)
    console.log("status", r.status(), r.url().split("/api/")[1]);
});
const dialog = page.getByRole("dialog");
try {
  await page.goto(origin + "/?cinema=Mumbai");
  const user = await register(page);
  await button(page, "My account").click();
  await button(dialog, "Security & devices").click();
  await button(dialog, "Send verification code").click();
  await dialog.getByText(/Code sent/).waitFor();
  await dialog
    .getByLabel("Email code")
    .fill(await codeFor(user.email, "Verify email"));
  await button(dialog, "Verify").click();
  await dialog.getByLabel("Current password").fill(user.password);
  await button(dialog, "Add passkey").click();
  await dialog.getByText("Passkey added.", { exact: true }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.screenshot({ path: ".local/passkey26.png" });
  await button(dialog, "My account").click();
  await button(dialog, "Sign out").click();
  await button(page, "Sign in").click();
  await button(dialog, "Sign in with a passkey").click();
  await button(page, "My account").waitFor();
  console.log(
    "PASS mobile enrollment, verified passkey assertion, sign-in and layout",
  );
  const other = await session(false);
  await other.api("auth/login", user);
  await button(page, "My account").click();
  await button(dialog, "Security & devices").click();
  await button(dialog, "Sign out other devices").click();
  await dialog.getByText("Signed out.", { exact: true }).waitFor();
  await other.api("bookings", null, 401);
  console.log("PASS remote session revocation");
  if (process.env.VV_TEST_PROVISION === "1") {
    const { execFileSync } = await import("node:child_process");
    const device = await dialog.getByText(/Added /).innerText();
    const deviceId = device.split(" · ").at(-1).trim();
    assert.match(deviceId, /^[a-f0-9-]{36}$/);
    assert.equal(process.env.PGHOST, "127.0.0.1");
    await button(dialog, "My account").click();
    await button(dialog, "Sign out").click();
    await button(page, "Sign in").waitFor();
    execFileSync("psql", [
      "-X",
      "-v",
      "device=" + deviceId,
      "-v",
      "privilege=operator",
      "-v",
      "assignment=",
      "-f",
      "infra/staff.sql",
    ]);
    await page
      .getByRole("button", { name: /^Staff$/i })
      .first()
      .click();
    await dialog.getByLabel("Staff password").fill(user.password);
    await button(dialog, "Verify staff passkey").click();
    await button(dialog, "Pause venue operations").waitFor();
    console.log("PASS individual staff password and pinned passkey");
  }
} catch (e) {
  console.log(
    (await dialog.innerText({ timeout: 1000 }).catch(() => "No dialog"))
      .replaceAll(/[a-z0-9-]+@example.test/g, "[test account]")
      .slice(-450),
  );
  throw e;
} finally {
  await browser.close();
}
