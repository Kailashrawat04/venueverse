import assert from "node:assert/strict";
import { session, id } from "./http.mjs";
import { grounds } from "../src/venues/cricket/grounds.js";

const cities = Object.keys(grounds);
const shows = cities.map((city) => id("cricket", city));
const users = await Promise.all(cities.map(() => session()));
const buyer = await session();
const seats = (show) =>
  buyer.api("shows/" + show + "/seats").then((s) => s.inventory);
const inventories = await Promise.all(shows.map(seats));
for (const inventory of inventories) assert.equal(inventory.length, 2304);
const label = inventories[0].find(([number]) =>
  inventories.every((rows) =>
    rows.some(([n, , availability]) => n === number && availability === "FREE"),
  ),
)?.[0];
assert(label, "This test needs a common available sample seat");
const held = [];
try {
  for (const [i, show] of shows.entries()) {
    const h = await users[i].hold(show, [label]);
    held.push([users[i], h]);
    await buyer.hold(show, [label], 409);
    for (const [j, s] of shows.entries()) {
      const row = (await seats(s)).find((r) => r[0] === label);
      assert.equal(row[2], j <= i ? "HELD" : "FREE", cities[j] + " " + label);
    }
  }
} finally {
  await Promise.all(held.map(([u, h]) => u.release(h)));
}
for (const show of shows)
  assert.equal((await seats(show)).find((r) => r[0] === label)[2], "FREE");
console.log(
  "PASS",
  cities.join(", "),
  "2304 seats each, independent holds, duplicate rejection and release on",
  label,
);
