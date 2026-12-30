import { id, session } from "./http.mjs";
const users = await Promise.all([session(), session()]);
for (const [index, event] of [
  "orbit",
  "tide",
  "cricket",
  "concert",
].entries()) {
  const d = await users[index % 2].api("shows/" + id(event) + "/seats");
  console.log(event, d.inventory.length, "seats, version", d.version);
}
console.log(
  "Staff identities are generated on first login. Open separate profiles for each buyer.",
);
