import assert from "node:assert/strict";
import { credentials, session, id, origin } from "./http.mjs";
const a = await session(false),
  b = await session(false);
const initial = await a.api("session"),
  originalCookie = a.cookie();
assert.equal(initial.role, "guest");
const show = id("tide", "Pune");
const snapshot = await a.api("shows/" + show + "/seats");
const seat = snapshot.inventory.find((r) => r[2] === "FREE")[0];
const ticket = crypto.randomUUID();
for (const [path, body, method] of [
  ["bookings"],
  ["bookings/" + ticket],
  ["holds", { show, seats: [seat] }],
  ["holds/" + ticket, null, "DELETE"],
  ["checkout", {}],
  ["bookings/" + ticket + "/cancel", {}],
  ["bookings/" + ticket + "/reissue", {}],
])
  await a.api(path, body, 401, method);
await a.api("session", { role: "buyer", show, pin: "unused" }, 403);
console.log(
  "PASS guest browsing, 7 protected customer endpoints and staff role separation",
);
const user = credentials();
await a.api("auth/signup", { ...user, role: "operator" }, 400);
await a.api("auth/signup", user, 403, "POST", { "X-CSRF": "invalid" });
await a.api("auth/signup", user, 403, "POST", { Origin: origin + "/other" });
await a.api("auth/signup", { ...user, email: "invalid" }, 400);
await a.api("auth/signup", { ...credentials(), password: "too short" }, 400);
await a.api(
  "auth/signup",
  { ...credentials(), password: "q".repeat(130) },
  400,
);
const buyer = await a.api("auth/signup", {
  ...user,
  email: user.email.toUpperCase(),
});
assert.equal(buyer.email, user.email);
assert.equal(buyer.role, "buyer");
assert.notEqual(buyer.csrf, initial.csrf);
assert.notEqual(a.cookie(), originalCookie);
assert.deepEqual(Object.keys(buyer).sort(), [
  "admission",
  "assignment",
  "csrf",
  "email",
  "remainingMs",
  "role",
]);
await a.api("bookings", null, 401, "GET", { Cookie: originalCookie });
await a.api("operator", {}, 403);
await a.api("scans", {}, 403);
await b.api("auth/signup", user, 409);
const msg = await b.api(
  "auth/login",
  { ...user, password: crypto.randomUUID() },
  401,
);
assert.deepEqual(msg, await b.api("auth/login", credentials(), 401));
console.log(
  "PASS validation, duplicate registration, generic login failure, cookie and CSRF rotation",
);
const hold = await a.hold(show, [seat]);
await a.api("checkout", a.pay(hold), 202);
await a.until(hold, "CONFIRMED");
const other = await session();
await other.api("bookings/" + hold.ticket, null, 404);
await other.api("bookings/" + hold.ticket + "/cancel", {}, 404);
await other.api("bookings/" + hold.ticket + "/reissue", {}, 404);
assert.equal((await other.api("bookings")).items.length, 0);
const old = a.cookie();
await a.api("session", null, 200, "DELETE");
await a.api("bookings", null, 401, "GET", { Cookie: old });
await a.api("session");
await a.api("auth/login", user);
assert.equal((await a.api("bookings")).items[0].ticket, hold.ticket);
await b.api("auth/login", user);
assert.equal((await b.api("bookings/" + hold.ticket)).status, "CONFIRMED");
console.log(
  "PASS ownership checks, logout invalidation and persistent ticket history on a second device",
);
const newPassword = crypto.randomUUID() + "🎟";
await a.api(
  "auth/password",
  { password: crypto.randomUUID(), newPassword },
  401,
);
await a.api("auth/password", { password: user.password, newPassword });
await b.api("bookings", null, 401);
await a.api("bookings", null, 401);
await a.api("session");
await a.api("auth/login", user, 401);
await a.api("auth/login", { ...user, password: newPassword });
await a.api("bookings/" + hold.ticket + "/cancel", {});
await a.until(hold, "REFUNDED");
console.log(
  "PASS current password required, all sessions revoked, new password accepted, ticket retained",
);
const throttleUser = credentials();
const guest = await session(false);
for (let i = 0; i < 8; i++) await guest.api("auth/login", throttleUser, 401);
await guest.api("auth/login", throttleUser, 429);
console.log("PASS per-identity login rate limit");
