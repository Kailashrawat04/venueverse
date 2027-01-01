import { session, credentials, id, wait } from "./http.mjs";
import { codeFor } from "./notices.mjs";
import assert from "node:assert/strict";
const a = await session(false),
  b = await session(false),
  forgot = await session(false),
  user = credentials();
assert.equal(
  (await a.api("security/config")).local,
  true,
  "Requires local simulator",
);
await a.api("auth/signup", user);
await b.api("auth/login", user);
await a.api("security/add-start", {}, 403);
await a.api("security/verify-send", {});
const verify = await codeFor(user.email, "Verify email");
await a.api("security/verify", { code: verify });
await a.api("security/verify", { code: verify }, 400);
assert.equal((await a.api("security/devices")).verified, true);
await a.api("security/avatar", { image: "not an image" }, 400);
await a.api("security/avatar", {
  image:
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
});
const devices = await a.api("security/devices");
assert(devices.avatar.startsWith("/9j/"));
await a.api("security/revoke", {
  device: devices.sessions.find((s) => !s.current).id,
});
await b.api("bookings", null, 401);
assert.equal((await a.api("security/devices")).sessions.length, 1);
console.log(
  "PASS verified email, single-use verification, session selection and image decoding",
);
const accepted = await forgot.api("security/forgot", { email: user.email });
assert.deepEqual(
  accepted,
  await forgot.api("security/forgot", { email: credentials().email }),
);
const request = {
  email: user.email,
  code: await codeFor(user.email, "Reset password"),
  newPassword: crypto.randomUUID(),
};
await forgot.api("security/reset", request);
await forgot.api("security/reset", request, 400);
await a.api("security/devices", null, 401);
await forgot.api("auth/login", {
  email: user.email,
  password: request.newPassword,
});
assert.equal((await forgot.api("security/devices")).sessions.length, 1);
console.log("PASS recovery, revoked old sessions and rejected reuse");
const op = await session(false),
  show = id("tide", "Mumbai");
await op.api("session", { role: "operator", pin: process.env.STAFF_PIN, show });
await forgot.api("security/lockdown", { enabled: true }, 403);
await op.api("security/lockdown", { enabled: true });
try {
  await forgot.api("queue", { show }, 503);
  await forgot.hold(show, ["A1"], 503);
} finally {
  await op.api("security/lockdown", { enabled: false });
}
assert.equal((await forgot.api("queue", { show })).position, 0);
const stock = await forgot.api("shows/" + show + "/seats");
const rows = stock.inventory
  .filter((v) => v[2] === "FREE")
  .sort((a, b) => b[1] - a[1]);
const selection = rows.slice(0, 8).map((r) => r[0]);
const h = await forgot.hold(show, selection);
assert(h.amount >= 500000, "Need eight free recliner seats");
await forgot.api("checkout", { ...forgot.pay(h), amount: 1 }, 409);
await forgot.api("checkout", forgot.pay(h), 202);
const ticket = await forgot.until(h, "CONFIRMED", 45);
await forgot.hold(show, [rows[8][0]], 429);
console.log(
  "PASS emergency lockdown, queue entry, price integrity and per-show limit",
);
const before = Date.now();
const cancel = "bookings/" + ticket.ticket + "/cancel";
assert.equal((await forgot.api(cancel, {})).review, "PENDING");
const body = { id: ticket.ticket, decision: "APPROVED" };
await forgot.api("refunds", body, 403);
assert((await op.api("refunds", {})).items.some((x) => x.id === ticket.ticket));
if (process.env.VV_TEST_QR === "1") {
  const scanner = await session(false);
  await scanner.api("session", {
    role: "scanner",
    pin: process.env.GATE_PIN,
    show,
  });
  await wait(Math.max(0, 47000 - (Date.now() - before)));
  const fresh = await forgot.api("bookings/" + ticket.ticket);
  assert.notEqual(fresh.codes[0].code, ticket.codes[0].code);
  await scanner.api("scans", { show, code: ticket.codes[0].code }, 409);
  console.log(
    "PASS rotated ticket reference, expired QR rejected at admission",
  );
}
await op.api("refunds", body);
await op.api("refunds", body, 404);
await forgot.until(h, "REFUNDED", 45);
console.log(
  "PASS high-value request, independent review, one refund and final settlement",
);
