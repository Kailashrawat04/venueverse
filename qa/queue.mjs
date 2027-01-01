// Run only on a local gateway configured for one admission per show.
import assert from "node:assert/strict";
import { session, id } from "./http.mjs";
if (process.env.VV_QUEUE_CAPACITY !== "1")
  throw Error("Set the gateway and this test to VV_QUEUE_CAPACITY=1");
const show = id("orbit", "Mumbai");
const a = await session(),
  b = await session(),
  c = await session();
const position = async (client, leave = false) =>
  (await client.api("queue", { show, leave })).position;
assert.equal(await position(a), 0);
assert.equal(await position(b), 1);
assert.equal(await position(c), 2);
assert.equal(await position(b), 1);
await c.hold(show, ["B3"], 429);
await position(a, true);
assert.equal(await position(c), 2);
assert.equal(await position(b), 0);
await position(b, true);
assert.equal(await position(c), 0);
await position(c, true);
console.log(
  "PASS waiting order, stable positions, hold enforcement and leaving the queue",
);
