import assert from "node:assert/strict";
import { session, id, wait } from "./http.mjs";
const count = Number(process.env.CONTENDERS || 20);
const show = id("orbit", process.env.SMOKE_CITY || "Delhi"),
  second = id("tide", process.env.SMOKE_CITY || "Delhi");
const users = await Promise.all(Array.from({ length: count }, () => session()));
const [first, b] = users;
for (const [key, num] of [
  [show, 144],
  [second, 144],
  [id("cricket"), 2304],
  [id("concert"), 1584],
]) {
  const data = await first.api("shows/" + key + "/seats");
  assert.equal(data.inventory.length, num);
  assert.equal(new Set(data.inventory.map((x) => x[0])).size, num);
}
console.log("PASS unique cinema, cricket and concert snapshots");
const started = Date.now();
const race = await Promise.all(users.map((u) => u.hold(show, ["A7"], 0)));
console.log(
  "Race",
  race.map((x) => x.status).join(" "),
  Date.now() - started,
  "ms",
);
assert.equal(race.filter((r) => r.status === 200).length, 1);
assert.equal(race.filter((r) => r.status === 409).length, count - 1);
const win = race.findIndex((r) => r.status === 200),
  a = users[win],
  other = users[(win + 1) % count],
  h = race[win].result;
assert.equal(h.amount, 25000);
assert.ok(h.expires - h.serverTime > 290000);
await other.api("bookings/" + h.ticket, null, 404);
await other.api("holds/" + h.ticket, null, 404, "DELETE");
await other.api("checkout", a.pay(h), 404);
await other.api("holds", { show, seats: ["A3"] }, 403, "POST", {
  "X-Admission": "wrong",
});
await other.api("holds", { show, seats: ["A3"] }, 403, "POST", {
  "X-CSRF": "wrong",
});
await other.api("holds", { show, seats: ["A3"] }, 403, "POST", {
  Origin: "https://example.invalid",
});
const independent = await other.hold(second, ["A7"]);
await other.release(independent);
await other.hold(show, ["A8", "A7"], 409);
let free = await other.hold(show, ["A8"]);
await other.release(free);
console.log(
  "PASS access, admission, origin, CSRF, independent shows and atomic conflict",
);
const pay = a.pay(h);
await a.api("checkout", pay, 202);
await a.api("checkout", { ...pay, amount: 1 }, 409);
await a.api("checkout", { ...pay, mode: "decline" }, 409);
const ticket = await a.until(h, "CONFIRMED");
assert.equal((await a.api("checkout", pay)).ticket, h.ticket);
const replacement = await a.api("bookings/" + h.ticket + "/reissue", {});
assert.notEqual(ticket.codes[0].code, replacement.codes[0].code);
await other.api("scans", { show, code: replacement.codes[0].code }, 403);
console.log(
  "PASS signed simulator checkout, idempotency, reissue, scan authorization",
);
if (process.env.GATE_PIN) {
  const staff = await session(false);
  await staff.api("session", {
    show,
    role: "scanner",
    pin: process.env.GATE_PIN,
  });
  await staff.api("scans", { show, code: ticket.codes[0].code }, 409);
  await staff.api(
    "scans",
    { show: second, code: replacement.codes[0].code },
    403,
  );
  const rows = (await other.api("shows/" + show + "/seats")).inventory;
  const unclaimed = rows
    .filter((r) => r[2] === "FREE" && /^[D-I]/.test(r[0]))
    .map((r) => r[0])
    .slice(0, 2);
  assert.equal(
    unclaimed.length,
    2,
    "Need two unused seats in rows D–I for a demo admission",
  );
  const group = await other.hold(show, unclaimed);
  await other.api("checkout", other.pay(group), 202);
  const admission = await other.until(group, "CONFIRMED");
  const scan = () =>
    staff.api("scans", { show, code: admission.codes[0].code }, 0);
  const results = (await Promise.all([scan(), scan()]))
    .map((x) => x.status)
    .sort();
  assert.deepEqual(results, [200, 409]);
  await other.api("bookings/" + group.ticket + "/cancel", {}, 409);
  console.log(
    "PASS concurrent duplicate scan and cancellation after admission",
  );
}
await a.api("bookings/" + h.ticket + "/cancel", {});
await a.until(h, "REFUNDED");
const pair = await Promise.all([
  a.hold(show, ["A7", "A8"], 0),
  other.hold(show, ["A9", "A8"], 0),
]);
assert.deepEqual(pair.map((x) => x.status).sort(), [200, 409]);
let winner = pair.findIndex((x) => x.status === 200);
const owner = winner ? other : a;
await owner.release(pair[winner].result);
const decline = await b.hold(show, ["A7"]);
await b.api("checkout", b.pay(decline, "decline"), 202);
await b.until(decline, "DECLINED");
console.log("PASS complete overlapping group, refund and decline");
if (process.env.STAFF_PIN) {
  const op = await session(false);
  await op.api("session", {
    role: "operator",
    show,
    pin: process.env.STAFF_PIN,
  });
  for (const action of ["block", "unblock"]) {
    await op.api("operator", { action, show, seat: "B1" });
    if (action === "block") await a.hold(show, ["B1"], 409);
  }
  console.log(
    "PASS operator block and report",
    await op.api("operator", { action: "report", show }),
  );
}
console.log("PASS smoke");
