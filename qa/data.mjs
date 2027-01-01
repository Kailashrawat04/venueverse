import { session, credentials, id, wait } from "./http.mjs";
import assert from "node:assert/strict";

const user = credentials();
const a = await session(false),
  b = await session(false);
const show = id("orbit", "Mumbai");
await a.api("cart", null, 401);
await a.api("sales", null, 403);
await a.api("auth/signup", user);
await b.api("auth/login", user);
const stock = await a.api("shows/" + show + "/seats");
const search = async (q) =>
  a.api("shows?city=Mumbai&kind=cinema&q=" + encodeURIComponent(q));
if (!process.env.BASE_ONLY) {
  let results;
  for (let i = 0; i < 20; i++) {
    results = await search("Byond Orbt");
    if (results.search === "elasticsearch" && results.catalogue === "mongodb")
      break;
    await wait(2000);
  }
  assert.equal(results.search, "elasticsearch");
  assert.equal(results.catalogue, "mongodb");
  assert(
    results.items.some(
      (item) => item.id === show && item.title === "Beyond Orbit",
    ),
  );
  assert.equal((await search("no_such_movie_xxyyzz")).items.length, 0);
  console.log(
    "PASS MongoDB event metadata, Elasticsearch typo search, filters and no matches",
  );
}
await a.api("sales", null, 403);
assert(process.env.STAFF_PIN, "Set the local operator PIN");
const op = await session(false);
await op.api("session", { role: "operator", pin: process.env.STAFF_PIN, show });
const report = async () => {
  const { items, days } = await op.api("sales");
  assert.equal(days, 30);
  return items
    .filter((row) => row.event_id === "orbit" && row.city === "Mumbai")
    .reduce(
      (x, r) => {
        assert.deepEqual(Object.keys(r).sort(), [
          "city",
          "currency",
          "event_id",
          "gross_paise",
          "net_paise",
          "paid_count",
          "refund_count",
          "refund_paise",
          "sale_day",
        ]);
        return [
          x[0] + r.gross_paise,
          x[1] + r.refund_paise,
          x[2] + r.net_paise,
        ];
      },
      [0, 0, 0],
    );
};
const [gross, refund, net] = await report();
const other = await session();
const free = stock.inventory.filter((row) => row[2] === "FREE");
const hold = await a.hold(show, [free.at(-1)[0]]);
assert.equal((await b.api("cart")).items[0].ticket, hold.ticket);
assert.deepEqual((await other.api("cart")).items, []);
const second = await b.hold(show, [free.at(-2)[0]]);
await a.release(hold);
assert.equal((await a.api("cart")).items[0].ticket, second.ticket);
await b.release(second);
assert.deepEqual((await a.api("cart")).items, []);
console.log(
  "PASS Redis hold across devices, owner separation, latest hold and release",
);
const sale = await a.hold(show, [free.at(-1)[0]]);
await b.api("checkout", b.pay(sale), 202);
assert.deepEqual((await a.api("cart")).items, []);
await a.until(sale, "CONFIRMED");
assert.deepEqual(await report(), [
  gross + sale.amount,
  refund,
  net + sale.amount,
]);
await b.api("bookings/" + sale.ticket + "/cancel", {});
await a.until(sale, "REFUNDED");
assert.deepEqual(await report(), [
  gross + sale.amount,
  refund + sale.amount,
  net,
]);
console.log(
  "PASS operator-only sales, paid and refunded totals in paise, no private fields",
);
