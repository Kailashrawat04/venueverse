import { readFileSync } from "node:fs";
import { allSeats } from "../src/data/layout.js";
import assert from "node:assert/strict";
const snapshot = JSON.parse(
  readFileSync("backend/src/main/resources/venues.json", "utf8"),
);
for (const [kind, seats] of Object.entries(snapshot.layouts)) {
  assert.deepEqual(
    seats.map((s) => [s.id, s.price, s.band]),
    allSeats(kind).map((s) => [s.id, s.price * 100, s.band]),
  );
  console.log(kind, seats.length, "seat IDs and prices match");
}
