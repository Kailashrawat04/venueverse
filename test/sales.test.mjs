import { test } from "node:test";
import assert from "node:assert/strict";
import { snapshot, bigQueryArgs } from "../scripts/sales.mjs";
const row = {
  sale_day: "2026-12-31",
  event_id: "orbit",
  city: "Mumbai",
  currency: "INR",
  paid_count: 0,
  refund_count: 1,
  gross_paise: 0,
  refund_paise: 29000,
  net_paise: -29000,
};
const raw = JSON.stringify(row);
test("Warehouse preserves an independent refund day in exact paise", () => {
  const data = JSON.parse(snapshot(raw));
  assert.equal(data.net_paise, -29000);
  assert.equal(Object.keys(data).length, 10);
});
test("Warehouse rejects private fields, incorrect totals, empty batches and duplicate days", () => {
  for (const input of [
    "",
    raw + "\n" + raw,
    JSON.stringify({ ...row, net_paise: 0 }),
    JSON.stringify({ ...row, email: "demo@example.test" }),
  ])
    assert.throws(() => snapshot(input));
});
test("Cloud export requires a configured destination and has no destructive flags", () => {
  assert.throws(() => bigQueryArgs(undefined, undefined));
  assert.throws(() => bigQueryArgs("local-demo", "test rows"));
  const args = bigQueryArgs("local-demo", "booking");
  assert(args.includes("booking.venueverse_daily_snapshots"));
  assert(!args.includes("--replace"));
});
