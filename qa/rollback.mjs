// Only the disposable GitHub Actions stack should run a real negative rollout drill.
import assert from "node:assert/strict";
import { docker, probe } from "../scripts/local-compose.mjs";
import { rollout } from "../scripts/rollout.mjs";
assert.equal(process.env.GITHUB_ACTIONS, "true");
let checks = 0;
await assert.rejects(
  rollout({
    docker,
    probe: async () => {
      await probe();
      if (++checks === 2) throw Error("Intentional CI post-deployment failure");
    },
  }),
  /Previous images restored and verified/,
);
assert.equal(checks, 3);
console.log("PASS Docker restoration after failed API probe");
