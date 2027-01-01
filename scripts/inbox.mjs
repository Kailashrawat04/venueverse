import { execFileSync } from "node:child_process";
const raw = execFileSync(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "gateway",
    "sh",
    "-ec",
    `
test "$VV_ENV" = development || exit 1
if [ -d /tmp/vv-mail ]; then
  for f in $(ls -1t /tmp/vv-mail/*.json | head -10); do cat "$f"; echo; done
fi`,
  ],
  { encoding: "utf8" },
);
if (!raw) console.log("No messages in the local inbox yet.");
for (const row of raw.trim().split("\n").filter(Boolean)) {
  const msg = JSON.parse(row);
  console.log(msg.to[0] + " · " + msg.subject + "\n" + msg.text + "\n");
}
