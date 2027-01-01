import { execFileSync } from "node:child_process";

import { session } from "../qa/http.mjs";

export function docker(...args) {
  const capture = ["inspect", "ps"].includes(args[0]) || args[3] === "ps";
  return (
    execFileSync("docker", args, {
      encoding: "utf8",
      timeout: 900000,
      stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    }) || ""
  );
}

export async function probe() {
  const buyer = await session(false);
  const result = await buyer.api("shows?page=1&size=1");
  if (!Array.isArray(result.items) || result.page !== 1)
    throw Error("Show API probe failed");
  await buyer.api("session", undefined, 200, "DELETE");
}
