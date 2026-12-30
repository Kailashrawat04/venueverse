import assert from "node:assert/strict";
import test from "node:test";
import { rollout, units } from "../scripts/rollout.mjs";

for (const failure of [
  "none",
  "build",
  "readiness",
  "api",
  "recovery",
  "backup",
  "scaled",
]) {
  test("Local deployment path · " + failure, async () => {
    let starts = 0,
      probes = 0,
      restored = 0,
      copies = 0,
      builds = 0;
    function docker(...args) {
      if (args[0] === "ps") return failure === "scaled" ? "abc" : "";
      if (args[0] === "inspect")
        return "sha256:" + "c".repeat(64) + " vv-" + args.at(-1);
      if (args[0] === "image") {
        if (args[2].startsWith("sha256")) copies++;
        else restored++;
        return "";
      }
      const [, , , op] = args;
      if (op === "ps") return String(units.indexOf(args.at(-1)) + 1).repeat(64);
      if (op === "exec" && failure === "backup") throw Error("Backup failed");
      if (op === "build") {
        builds++;
        if (failure === "build") throw Error("Build failed");
      }
      if (op === "up") {
        starts++;
        if ((failure === "readiness" && starts === 1) || failure === "recovery")
          throw Error("Launch failed");
      }
      return "";
    }
    function probe() {
      probes++;
      if (failure === "api" && probes === 2) throw Error("Bad response");
    }
    const run = rollout({ docker, probe, stamp: 29 });
    if (failure === "none") {
      assert.equal((await run).length, units.length);
      assert.deepEqual([starts, probes, restored], [1, 2, 0]);
    } else if (["backup", "scaled"].includes(failure)) {
      await assert.rejects(run);
      assert.deepEqual([starts, copies, builds], [0, 0, 0]);
    } else {
      await assert.rejects(
        run,
        failure === "recovery" ? /could not be verified/ : /restored/,
      );
      assert.equal(copies, units.length);
      assert.equal(restored, units.length);
      assert.equal(starts, failure === "build" ? 0 : 2);
      if (failure === "api") assert.equal(probes, 3);
    }
  });
}
