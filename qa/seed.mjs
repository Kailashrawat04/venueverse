import { id, session } from "./http.mjs";
const users = await Promise.all([session(false), session(false)]);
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
  "Open Sign in to create a customer account. Use separate browser profiles for staff.",
);
