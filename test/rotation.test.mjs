import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rotate } from "../scripts/rotate.mjs";
test("rotate only generated service credentials, preserve storage and encryption keys", () => {
  const original = readFileSync(".env.example", "utf8").replace(
    /=$/gm,
    "=" + "a".repeat(48),
  );
  const rotated = rotate(original);
  const changed = rotated
    .split("\n")
    .filter((v, i) => v !== original.split("\n")[i])
    .map((v) => v.split("=")[0]);
  assert.deepEqual(
    changed.sort(),
    [
      "REPORT_KEY",
      "GATEWAY_KEY",
      "CATALOG_KEY",
      "WORKER_KEY",
      "METRICS_KEY",
      "STRIPE_FIXTURE_SECRET",
      "REDIS_PASSWORD",
    ].sort(),
  );
  assert.throws(() => rotate(""));
  assert.throws(() => rotate(original + "\n" + original));
});
