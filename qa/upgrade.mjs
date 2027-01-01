import assert from "node:assert/strict";
import https from "node:https";
import { brotliDecompressSync } from "node:zlib";
import { session, id, origin } from "./http.mjs";

function get(path, encoding) {
  return new Promise((resolve, reject) => {
    const r = https.get(
      origin + path,
      { rejectUnauthorized: false, headers: { "Accept-Encoding": encoding } },
      (res) => {
        const chunks = [];
        res.on("data", (b) => chunks.push(b));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    r.setTimeout(12000, () => r.destroy(Error("Probe timed out")));
    r.on("error", reject);
  });
}
const doc = await get("/", "identity");
const asset = doc.body.toString().match(/src="(\/assets\/[^"]+\.js)"/)[1];
const raw = await get(asset, "br;q=0, identity");
const packed = await get(asset, "gzip, br");
assert.equal(packed.status, 200);
assert.equal(packed.headers["content-encoding"], "br");
assert.match(packed.headers.vary, /Accept-Encoding/i);
assert.equal(raw.headers["content-encoding"], undefined);
assert.deepEqual(brotliDecompressSync(packed.body), raw.body);
assert(packed.body.length < raw.body.length);
const cookie = await get("/api/session", "identity");
assert.match(
  cookie.headers["set-cookie"][0],
  /^__Host-vv=.*; Path=\/; Secure; HttpOnly; SameSite=Strict/,
);
assert.match(cookie.headers["x-trace-id"], /^[a-f0-9]{32}$/);
assert.equal((await get("/actuator/prometheus", "identity")).status, 403);
console.log(
  "PASS Brotli asset round trip, opt-out, secure cookie, trace ID and metrics access",
);
const a = await session(),
  b = await session(),
  show = id("neon", "Pune");
const seats = async () => a.api("shows/" + show + "/seats");
const first = await seats();
const both = await Promise.all([seats(), seats()]);
assert.deepEqual(both[1].inventory, first.inventory);
const free = first.inventory.filter((r) => r[2] === "FREE").map((r) => r[0]);
assert(free.length >= 2);
const city =
  "shows?city=Pune&kind=cinema&day=" + show.split("~")[3] + "&size=1";
await a.api("shows/" + id("orbit", "Pune") + "/seats");
const page = await a.api(city + "&page=1");
assert.equal(page.items.length, 1);
assert(page.hasMore);
assert.notEqual(page.items[0].id, (await a.api(city + "&page=2")).items[0].id);
const match = await a.api(city + "&q=neon%20district");
assert.equal(match.items[0].free, free.length);
assert.equal(match.items[0].id, show);
assert.equal(
  (await a.api(city + "&q=" + encodeURIComponent("can't find this title")))
    .items.length,
  0,
);
await a.api("shows?page=0", undefined, 400);
await a.api("bookings?size=51", undefined, 400);
await a.api("operator", { show, action: "report" }, 403);
await (
  await session(false)
).api("session", { role: "operator", show, pin: "invalid-key" }, 403);
console.log(
  "PASS paged summaries, literal title search, invalid bounds, role and password rejection",
);

const key = crypto.randomUUID();
const place = (seat) =>
  a.api("holds", { show, seats: [seat] }, 200, "POST", {
    "Idempotency-Key": key,
  });
const [hold, duplicate] = await Promise.all([place(free[0]), place(free[0])]);
assert.equal(hold.ticket, duplicate.ticket);
await a.api("holds", { show, seats: [free[1]] }, 409, "POST", {
  "Idempotency-Key": key,
});
const state = (map, seat) => map.inventory.find((row) => row[0] === seat)[2];
assert.equal(state(await seats(), free[0]), "HELD");
assert.equal((await a.api(city + "&q=neon")).items[0].free, free.length - 1);
await a.release(hold);
assert.equal(state(await seats(), free[0]), "FREE");
console.log(
  "PASS concurrent hold deduplication, key mismatch rejection, inventory change and release",
);
const bookings = [];
for (const seat of free.slice(0, 2)) {
  const h = await a.hold(show, [seat]);
  await a.api("checkout", a.pay(h), 202);
  bookings.push(await a.until(h, "CONFIRMED"));
}
for (const [idx, order] of bookings.reverse().entries()) {
  const result = await a.api("bookings?size=1&page=" + (idx + 1));
  assert.equal(result.hasMore, idx === 0);
  assert.deepEqual(result.items[0].codes, order.codes);
  assert.equal(result.items[0].ticket, order.ticket);
}
assert.deepEqual((await b.api("bookings")).items, []);
for (const order of bookings) {
  await a.api("bookings/" + order.ticket + "/cancel", {});
  await a.until(order, "REFUNDED");
}
console.log("PASS paged ticket codes, isolation, cancellation and refunds");
