import { session, id } from "./http.mjs";
const a = await session();
const show = id("neon", "Chennai");
await a.api("shows/" + show + "/seats");
const hold = await a.hold(show, ["D3"]);
await a.release(hold);
console.log("PASS hold and release with one replica stopped");
