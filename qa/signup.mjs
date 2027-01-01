import { credentials } from "./http.mjs";

export const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).first();
export async function register(p, user = credentials(), prompted = false) {
  if (!prompted) await button(p, "Sign in").click();
  const dialog = p.getByRole("dialog");
  await button(dialog, "Create account").click();
  await dialog.getByLabel("Email address", { exact: true }).fill(user.email);
  await dialog.locator("#password").fill(user.password);
  await dialog.locator("#confirm").fill(user.password);
  await button(dialog, "Create account").click();
  await button(p, "My account").waitFor({ state: "attached" });
  return user;
}

export async function signIn(p, user) {
  const dialog = p.getByRole("dialog");
  await dialog.locator("#vvEmail").fill(user.email);
  await dialog.locator("#password").fill(user.password);
  await button(dialog, "Sign in").click();
  await button(p, "My account").waitFor({ state: "attached" });
}
