import { argon2Sync, randomBytes } from "node:crypto";

export function verifier(pin) {
  if (!pin || pin.length < 12)
    throw Error("Generate a random staff PIN of at least 12 characters.");
  const nonce = randomBytes(16);
  const hash = argon2Sync("argon2id", {
    message: Buffer.from(pin),
    nonce,
    memory: 19456,
    passes: 2,
    parallelism: 1,
    tagLength: 32,
  });
  const encode = (value) => value.toString("base64").replace(/=+$/, "");
  const phc =
    "$argon2id$v=19$m=19456,t=2,p=1$" + encode(nonce) + "$" + encode(hash);
  return Buffer.from(phc).toString("base64");
}
