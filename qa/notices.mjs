import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { wait } from "./http.mjs";
export async function codeFor(email, subject) {
  if (!email.endsWith("@example.test")) throw Error("Use a test mailbox");
  const dir = process.env.VV_MAIL_DIR;
  for (let i = 0; i < 30; i++) {
    const content = dir
      ? readdirSync(dir).map((f) => readFileSync(dir + "/" + f, "utf8"))
      : execFileSync(
          "docker",
          [
            "compose",
            "exec",
            "-T",
            "gateway",
            "sh",
            "-c",
            'for f in /tmp/vv-mail/*.json; do if [ -s "$f" ];then cat "$f"; echo;fi;done',
          ],
          { encoding: "utf8" },
        ).split("\n");
    for (const raw of content) {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        continue;
      }
      if (msg.to?.[0] === email && msg.subject.endsWith(subject))
        return msg.text.split("\n").at(-1);
    }
    await wait(250);
  }
  throw Error("Missing test notification");
}
