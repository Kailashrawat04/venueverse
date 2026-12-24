import { test } from "node:test";
import assert from "node:assert/strict";
import { api } from "../server/api.js";
import { database } from "../server/local.js";
import { keyOf, defaultShow, isoDay, validKey } from "../src/data/catalog.js";
import { allSeats, total, unavailable } from "../src/data/layout.js";
const key = keyOf(defaultShow("orbit")),
  owner = crypto.randomUUID(),
  other = crypto.randomUUID();
function setup() {
  const db = database();
  return async (op, data = {}, status = 200) => {
    const r = await api(
      new Request("http://test/api/booking", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, owner, op, ...data }),
      }),
      db,
    );
    const json = await r.json();
    assert.equal(r.status, status, JSON.stringify(json));
    return json;
  };
}
test("All venues have distinct, finite seat coordinates and prices", () => {
  for (const [kind, count] of [
    ["cinema", 144],
    ["cricket", 2304],
    ["concert", 1584],
  ]) {
    const plan = allSeats(kind);
    assert.equal(new Set(plan.map((s) => s.id)).size, count);
    assert.equal(
      new Set(plan.map((s) => [s.x, s.y, s.z].join(","))).size,
      count,
    );
    assert(
      plan.every(
        (s) => [s.x, s.y, s.z, s.price].every(Number.isFinite) && s.price > 0,
      ),
    );
  }
  assert.equal(
    total(allSeats("cinema").filter((s) => ["F8", "F9"].includes(s.id))),
    800,
  );
});
test("Conflicting group is rejected as a whole and release restores availability", async () => {
  const call = setup(),
    a = await call("hold", { seats: ["F8"] });
  await call("hold", { seats: ["F9", "F8"], owner: other }, 409);
  assert.deepEqual(await call("state"), ["F8"]);
  await call("release", { ticket: a.ticket, owner: other });
  assert.deepEqual(await call("state"), ["F8"]);
  await call("release", { ticket: a.ticket });
  assert.deepEqual(await call("state"), []);
});
test("Confirmation is idempotent and tickets are scoped to the same visitor", async () => {
  const call = setup(),
    hold = await call("hold", { seats: ["F8", "F9"] });
  const { ticket } = hold;
  await call("confirm", { ticket, owner: other }, 409);
  await call("confirm", { ticket });
  await call("confirm", { ticket });
  await call("release", { ticket });
  assert.deepEqual(await call("tickets", { owner: other }), []);
  assert.equal((await call("tickets"))[0].ticket, ticket);
  await call("hold", { seats: ["F8"], owner: other }, 409);
  await call("cancel", { ticket, owner: other });
  assert.equal((await call("tickets")).length, 1);
  await call("cancel", { ticket });
  assert.deepEqual(await call("tickets"), []);
  await call("hold", { seats: ["F8", "F9"], owner: other });
});
test("A hold expires at five minutes", async (t) => {
  const ms = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now: ms });
  const call = setup(),
    hold = await call("hold", { seats: ["F8"] });
  assert.equal(hold.expires, ms + 300000);
  t.mock.timers.tick(300001);
  assert.deepEqual(await call("state"), []);
  await call("confirm", { ticket: hold.ticket }, 409);
  await call("hold", { seats: ["F8"], owner: other });
});
test("Sold, duplicate, invalid, oversized or expired selections are rejected", async () => {
  const call = setup(),
    sold = allSeats("cinema").find((s) => unavailable(key, s)).id;
  for (const seats of [[sold], [], ["A99"], ["F9", "F9"], Array(9).fill("F9")])
    await call("hold", { seats }, 400);
  const oldKey = keyOf({ ...defaultShow("orbit"), day: isoDay(-1) });
  assert(!validKey(oldKey));
  await call("hold", { seats: ["F8"], key: oldKey }, 400);
});
test("Bookings remain independent across dates, screens and stadiums", async () => {
  const call = setup();
  await call("hold", { seats: ["F8"] });
  for (const key of [
    keyOf({ ...defaultShow("orbit"), day: isoDay(2) }),
    keyOf(defaultShow("orbit", "Mumbai", 1)),
  ]) {
    assert.deepEqual(await call("state", { key }), []);
    await call("hold", { key, seats: ["F8"] });
  }
  for (const kind of ["concert", "cricket"]) {
    const key = keyOf(defaultShow(kind)),
      s = allSeats(kind).find((s) => !unavailable(key, s));
    const { ticket } = await call("hold", { key, seats: [s.id] });
    await call("confirm", { key, ticket });
  }
  assert.equal((await call("tickets")).length, 2);
});
