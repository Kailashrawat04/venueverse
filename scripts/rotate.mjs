import { randomBytes } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  copyFileSync,
  constants,
} from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const rotateKeys = [
  "REPORT_KEY",
  "GATEWAY_KEY",
  "CATALOG_KEY",
  "WORKER_KEY",
  "METRICS_KEY",
  "STRIPE_FIXTURE_SECRET",
  "REDIS_PASSWORD",
];
export function rotate(text) {
  for (const name of rotateKeys) {
    const re = new RegExp("^" + name + "=[a-f0-9]{32,}\\r?$", "gm");
    if ((text.match(re) || []).length !== 1)
      throw Error("Check the generated value for " + name);
    text = text.replace(re, name + "=" + randomBytes(24).toString("hex"));
  }
  return text;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  if (process.argv[2] !== "--offline")
    throw Error("Stop the local stack, then use npm run rotate -- --offline.");
  if (!existsSync(".local/client.env")) throw Error("Run setup first.");
  const old = readFileSync(".env", "utf8");
  if (
    /^VV_ENV=(?!development\s*$)/m.test(old) ||
    (process.env.VV_ENV && process.env.VV_ENV !== "development")
  )
    throw Error("Use the hosted secrets manager.");
  const backup = ".local/previous-" + Date.now() + ".env";
  const next = rotate(old);
  const temp = ".env.rotating";
  copyFileSync(".env", backup, constants.COPYFILE_EXCL);
  writeFileSync(temp, next, { mode: 0o600, flag: "wx" });
  renameSync(temp, ".env");
  console.log(
    "Rotated seven local service credentials. Restart the stack. Old settings are in " +
      backup +
      ". Remove the backup after verification.",
  );
}
