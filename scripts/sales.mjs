import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";

const keys = [
  "sale_day",
  "event_id",
  "city",
  "currency",
  "paid_count",
  "refund_count",
  "gross_paise",
  "refund_paise",
  "net_paise",
];
export function snapshot(lines, time = new Date().toISOString()) {
  const seen = new Set();
  const records = lines
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const row = JSON.parse(line);
      if (
        Object.keys(row).length !== keys.length ||
        !keys.every((k) => Object.hasOwn(row, k))
      )
        throw Error("Unexpected export field. Refusing to export.");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(row.sale_day) ||
        !/^[a-z0-9_-]{1,50}$/.test(row.event_id) ||
        !/^[A-Za-z ]{1,60}$/.test(row.city) ||
        row.currency !== "INR" ||
        !keys
          .slice(4)
          .every(
            (k) =>
              Number.isSafeInteger(row[k]) &&
              (k === "net_paise" || row[k] >= 0),
          ) ||
        row.gross_paise - row.refund_paise !== row.net_paise
      )
        throw Error("Invalid sales totals");
      const id = JSON.stringify(keys.slice(0, 4).map((k) => row[k]));
      if (seen.has(id)) throw Error("Duplicate sales group");
      seen.add(id);
      return JSON.stringify({ ...row, snapshot_at: time });
    });
  if (!records.length)
    throw Error("No settled activity. Existing export left unchanged.");
  return records.join("\n") + "\n";
}
export function bigQueryArgs(project, dataset) {
  if (
    typeof project !== "string" ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
    typeof dataset !== "string" ||
    !/^[a-zA-Z_][a-zA-Z0-9_]{0,127}$/.test(dataset)
  )
    throw Error(
      "Set BQ_PROJECT and BQ_DATASET to a valid project and dataset.",
    );
  return [
    "--project_id=" + project,
    "load",
    "--source_format=NEWLINE_DELIMITED_JSON",
    dataset + ".venueverse_daily_snapshots",
    ".local/analytics/sales.ndjson",
    "analytics/schema.json",
  ];
}

export function exportReport(input) {
  const data = snapshot(input);
  mkdirSync(".local/analytics", { recursive: true, mode: 0o700 });
  const file = ".local/analytics/sales.ndjson",
    tmp = file + "." + randomUUID();
  try {
    writeFileSync(tmp, data, { mode: 0o600, flag: "wx" });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
  console.log(
    "Exported",
    data.trim().split("\n").length,
    "daily groups to",
    file,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const publish = process.argv.includes("--publish");
  const args = publish
    ? bigQueryArgs(process.env.BQ_PROJECT, process.env.BQ_DATASET)
    : null;
  const local = process.argv.includes("--native");
  const query = [
    "-X",
    "-qAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    "select row_to_json(v) from payment.sales_daily v order by sale_day,city,event_id,currency",
  ];
  const data = execFileSync(
    local ? "psql" : "docker",
    local
      ? query
      : [
          "compose",
          "exec",
          "-T",
          "db",
          "psql",
          "-U",
          "payment",
          "-d",
          "venueverse",
          ...query,
        ],
    { encoding: "utf8", timeout: 60000, maxBuffer: 64 * 1024 * 1024 },
  );
  exportReport(data);
  if (args) {
    const windows = process.platform === "win32";
    // Only validated identifiers and fixed relative paths reach the Windows CLI.
    execFileSync(
      windows ? "cmd.exe" : "bq",
      windows ? ["/d", "/c", "bq.cmd", ...args] : args,
      { stdio: "inherit", timeout: 300000 },
    );
  }
}
