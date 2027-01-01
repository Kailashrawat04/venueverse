import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const name = process.argv[2];
if (!["testing", "production"].includes(name))
  throw Error("Select testing or production.");
const file = ".env." + name;
const opts = parseEnv(readFileSync(file, "utf8"));
const required =
  "VV_ORIGIN VV_ENV VV_PAYMENT VV_TLS_PATH VV_PG_VOLUME VV_BACKUP_VOLUME SECURITY_ALERT_EMAIL RESEND_API_KEY MAIL_FROM TURNSTILE_SITE_KEY TURNSTILE_SECRET STRIPE_SECRET_KEY CONTACT_KEY LOOKUP_KEY REDIS_PASSWORD".split(
    " ",
  );
for (const k of required) if (!opts[k]?.trim()) throw Error("Missing " + k);
const url = new URL(opts.VV_ORIGIN);
if (
  url.origin !== opts.VV_ORIGIN ||
  url.protocol !== "https:" ||
  url.hostname === "localhost" ||
  !url.hostname.includes(".") ||
  url.port
)
  throw Error("Use the exact HTTPS site origin.");
if (
  opts.VV_ENV !== name ||
  opts.VV_PAYMENT !== "stripe" ||
  !opts.STRIPE_SECRET_KEY.startsWith(
    name === "production" ? "sk_live_" : "sk_test_",
  )
)
  throw Error("Select the matching Stripe environment.");
if (
  opts.VV_PG_VOLUME === opts.VV_BACKUP_VOLUME ||
  ![opts.VV_PG_VOLUME, opts.VV_BACKUP_VOLUME].every((v) =>
    v.startsWith("vv-" + name + "-"),
  )
)
  throw Error("Choose two distinct environment-specific volumes.");
for (const k of ["CONTACT_KEY", "LOOKUP_KEY", "REDIS_PASSWORD"])
  if (!/^[a-f0-9]{48}$/.test(opts[k]))
    throw Error("Use a separate random 24-byte hex value for " + k);
if (opts.CONTACT_KEY === opts.LOOKUP_KEY)
  throw Error("Contact encryption and lookup need independent keys.");
const args = [
  "compose",
  "--env-file",
  file,
  "-p",
  "vv-" + name,
  "-f",
  "compose.yaml",
  "-f",
  "compose.hosted.yaml",
];
const env = { ...process.env, ...opts };
execFileSync("docker", [...args, "config", "--quiet"], {
  env,
  stdio: "inherit",
});
console.log(
  "Configuration valid. Confirm isolated encrypted storage, proxy trust, provider access and restore readiness.",
);
if (process.argv[3] === "--start") {
  execFileSync(
    "docker",
    [...args, "up", "-d", "--build", "--wait", "--wait-timeout", "600"],
    { env, stdio: "inherit" },
  );
}
