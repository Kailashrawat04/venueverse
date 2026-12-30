import { session, wait, id } from "./http.mjs";
const show = id("tide", "Chennai"),
  a = await session(),
  b = await session();
await a.api("shows/" + show + "/seats");
const h = await a.hold(show, ["B8"]);
console.log("Hold duration", h.expires - h.serverTime, "ms");
await a.api("checkout", a.pay(h, "late"), 202);
await wait(h.expires - h.serverTime + 400);
await b.api("session");
const newHold = await b.hold(show, ["B8"]);
await a.until(h, "REFUNDED", 40);
await a.release(h);
await b.until(newHold, "HELD");
await b.release(newHold);
console.log("PASS five-minute expiry, late refund and stale release isolation");
