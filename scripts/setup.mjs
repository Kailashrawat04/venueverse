import { verifier } from "./credentials.mjs";
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env")) {
  const template = readFileSync(".env.example", "utf8");
  writeFileSync(
    ".env",
    template.replace(
      /^([A-Z_]+)=$/gm,
      (_, name) =>
        name + "=" + randomBytes(name.endsWith("PIN") ? 6 : 24).toString("hex"),
    ),
    { flag: "wx", mode: 0o600 },
  );
}
process.loadEnvFile(".env");
if (!process.env.METRICS_KEY) throw Error("Incomplete local .env");
for (const key of [
  "CONTACT_KEY",
  "LOOKUP_KEY",
  "REDIS_PASSWORD",
  "BACKUP_PASSWORD",
  "REPORT_KEY",
  "MONGO_ADMIN_PASSWORD",
  "MONGO_PASSWORD",
  "ELASTIC_PASSWORD",
  "SEARCH_PASSWORD",
]) {
  if (process.env[key]) continue;
  const value = randomBytes(24).toString("hex");
  appendFileSync(".env", "\n" + key + "=" + value + "\n", { mode: 0o600 });
  process.env[key] = value;
}
mkdirSync(".local", { recursive: true });
const local = ".local/client.env";
if (!existsSync(local)) {
  const pin = (name) => process.env[name] || randomBytes(12).toString("hex");
  writeFileSync(
    local,
    "STAFF_PIN=" +
      pin("STAFF_PIN") +
      "\nGATE_PIN=" +
      pin("GATE_PIN") +
      "\nGRAFANA_ADMIN=" +
      randomBytes(18).toString("hex") +
      "\n",
    { mode: 0o600, flag: "wx" },
  );
}
process.loadEnvFile(local);
writeFileSync(
  ".local/staff.env",
  "STAFF_HASH=" +
    verifier(process.env.STAFF_PIN) +
    "\nGATE_HASH=" +
    verifier(process.env.GATE_PIN) +
    "\n",
  { mode: 0o600 },
);
writeFileSync(
  ".local/grafana.env",
  "GF_SECURITY_ADMIN_PASSWORD=" + process.env.GRAFANA_ADMIN + "\n",
  { mode: 0o600 },
);
writeFileSync(
  ".local/prometheus.yml",
  `global:
  scrape_interval: 10s
rule_files: ['/etc/prometheus/latency.yml']
scrape_configs:
  - job_name: gateway
    scheme: https
    tls_config: { insecure_skip_verify: true }
    metrics_path: /actuator/prometheus
    http_headers:
      X-Service:
        secrets: ['${process.env.METRICS_KEY}']
    static_configs:
      - targets: ['gateway:8080']
  - job_name: venueverse
    metrics_path: /actuator/prometheus
    http_headers:
      X-Service:
        secrets: ['${process.env.METRICS_KEY}']
    static_configs:
      - targets: ['booking:8080','booking2:8080','payment:8080','worker:8080','catalog:8080']
`,
);
console.log(
  "Local configuration ready. Staff and gate PINs are in .local/client.env.",
);
