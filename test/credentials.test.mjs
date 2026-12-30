import test from "node:test";
import assert from "node:assert/strict";
import { verifier } from "../scripts/credentials.mjs";
test("Argon2id setup uses per-credential random salts and rejects short fixtures", () => {
  const pin = "fixture-only-not-a-password";
  const first = Buffer.from(verifier(pin), "base64").toString();
  const second = Buffer.from(verifier(pin), "base64").toString();
  assert(first.startsWith("$argon2id$v=19$m=19456,t=2,p=1$"));
  assert.notEqual(first.split("$")[4], second.split("$")[4]);
  assert(!first.includes(pin));
  assert.throws(() => verifier("short"));
});
