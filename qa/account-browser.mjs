import { chromium } from "playwright";
import { origin, credentials } from "./http.mjs";
import { button, register, signIn } from "./signup.mjs";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

mkdirSync(".local", { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  viewport: { width: 1280, height: 800 },
  reducedMotion: "reduce",
});
const p = await context.newPage();
p.setDefaultTimeout(36000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const dialog = p.getByRole("dialog");
try {
  await p.goto(origin + "/?cinema=Mumbai");
  await p.locator(".matrix button:enabled").first().click();
  const selected = await p.locator(".cChosen").innerText();
  await button(p, "Continue").click();
  await dialog.getByText(/Sign in to hold/).waitFor();
  await p.screenshot({ path: ".local/login24.jpg", quality: 87 });
  const user = await register(p, credentials(), true);
  await p.getByText(/Seats held for/).waitFor();
  assert.equal(await p.locator(".cChosen").innerText(), selected);
  const cookie = (await context.cookies()).find((c) => c.name === "__Host-vv");
  assert(cookie.secure && cookie.httpOnly && cookie.sameSite === "Strict");
  assert(
    !(await p.evaluate(
      (password) =>
        JSON.stringify([localStorage, sessionStorage]).includes(password),
      user.password,
    )),
  );
  const release = p.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes("/holds/"),
  );
  await button(dialog, "Close").click();
  assert.equal((await release).status(), 200);
  console.log(
    "PASS seat selection through signup and release, private cookie and browser storage checks",
  );
  const tab = await context.newPage();
  await tab.goto(origin);
  await button(tab, "My account").waitFor();
  await button(p, "My account").click();
  await dialog.getByText(user.email).waitFor();
  await button(dialog, "Sign out").click();
  await button(p, "Sign in").waitFor();
  await button(tab, "Sign in").waitFor();
  await tab.close();
  console.log("PASS sign out clears both open tabs");
  await p.setViewportSize({ width: 390, height: 844 });
  await button(p, "My tickets").click();
  await dialog.getByText(/Sign in to view/).waitFor();
  await signIn(p, user);
  await dialog.getByRole("heading", { name: "My tickets" }).waitFor();
  await button(dialog, "Close").click();
  await button(p, "My account").click();
  await button(dialog, "Change password").click();
  const newPassword = crypto.randomUUID();
  await dialog.locator("#password").fill(user.password);
  await dialog.locator("#newPassword").fill(newPassword);
  await dialog.locator("#confirm").fill(newPassword + "x");
  await button(dialog, "Save new password").click();
  await dialog.getByRole("alert").waitFor();
  await dialog.locator("#confirm").fill(newPassword);
  await button(dialog, "Save new password").click();
  await dialog.locator("#vvEmail").waitFor();
  await signIn(p, { ...user, password: newPassword });
  await button(p, "My account").click();
  await button(dialog, "Sign out").click();
  await button(p, "Sign in").click();
  await button(dialog, "Create account").click();
  await dialog.locator("#confirm").waitFor();
  await p.screenshot({ path: ".local/signup24.jpg", quality: 87 });
  for (const width of [320, 360, 390, 768, 820, 1024, 1280]) {
    await p.setViewportSize({ width, height: 800 });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector("dialog").scrollWidth <=
            document.querySelector("dialog").clientWidth,
      ),
      "Overflow at " + width,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS mobile login resumes tickets, password mismatch, password change and re-login, 7 widths",
  );
} catch (e) {
  await p
    .screenshot({ path: ".local/failed24.jpg", quality: 84 })
    .catch(() => {});
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
