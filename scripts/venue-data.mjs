import { allSeats } from "../src/data/layout.js";
import { cities, events, showTimes } from "../src/data/catalog.js";
import { writeFileSync } from "node:fs";
const layouts = {},
  schedule = {};
for (const e of events) {
  layouts[e.kind] ??= allSeats(e.kind).map((s) => ({
    id: s.id,
    band: s.band,
    price: s.price * 100,
    accessible: s.r === 0 && [0, e.kind === "cinema" ? 15 : 11].includes(s.c),
  }));
  schedule[e.id] = {
    title: e.title,
    kind: e.kind,
    times: Array.from({ length: e.kind === "cinema" ? 4 : 1 }, (_, i) =>
      showTimes(e, i),
    ),
  };
}
writeFileSync(
  "backend/src/main/resources/venues.json",
  JSON.stringify({ cities: Object.keys(cities), layouts, schedule }),
);
