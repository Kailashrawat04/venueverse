import http from "k6/http";
import { Counter, Rate, Trend } from "k6/metrics";
import { sleep } from "k6";
const profile = __ENV.PROFILE || "short";
const runs = {
  short: { vus: 4, duration: "20s" },
  normal: { vus: 100, duration: "10m" },
  spike: {
    stages: [
      { duration: "20s", target: 500 },
      { duration: "60s", target: 500 },
      { duration: "20s", target: 0 },
    ],
  },
  soak: { vus: 50, duration: "30m" },
};
const endpoint =
  __ENV.LOCAL === "1" ? "https://localhost:18443" : "https://gateway:8080";
const headers = {
  Origin: __ENV.LOCAL === "1" ? endpoint : "https://localhost:8443",
  "Content-Type": "application/json",
};
const date = new Date(Date.now() + 19800000 + 2 * 86400000)
  .toISOString()
  .slice(0, 10);
const show = __ENV.SHOW || "orbit~Pune~0~" + date + "~17:10";
const reads = new Trend("seat_read_ms", true),
  holds = new Trend("hold_ms", true),
  errors = new Rate("unexpected");
const attempted = new Counter("attempted"),
  success = new Counter("successful"),
  conflicts = new Counter("rejected"),
  failures = new Counter("unexpected_total"),
  timeouts = new Counter("timeouts"),
  pending = new Counter("unresolved");
export const options = {
  ...runs[profile],
  insecureSkipTLSVerify: true,
  noCookiesReset: true,
  summaryTrendStats: ["avg", "p(50)", "p(95)", "p(99)", "max"],
  thresholds: {
    unexpected: ["rate<0.01"],
    seat_read_ms: ["p(95)<300"],
    hold_ms: ["p(95)<750"],
  },
};
function call(method, path, body, metric) {
  const res = http.request(
    method,
    endpoint + "/api/" + path,
    body ? JSON.stringify(body) : null,
    { headers, tags: { name: path.split("/")[0] }, timeout: "10s" },
  );
  if (metric) metric.add(res.timings.duration);
  const ok = res.status >= 200 && res.status < 300,
    rejected = [409, 429].includes(res.status);
  attempted.add(1);
  success.add(+ok);
  conflicts.add(+rejected);
  failures.add(+(!ok && !rejected));
  timeouts.add(+(res.status === 0));
  errors.add(!ok && !rejected);
  return ok ? res.json() : null;
}
let last = 0;
export function setup() {
  const auth = call("GET", "session");
  if (!auth || !call("GET", "shows/" + show + "/seats"))
    throw Error("Initial snapshot failed");
}
export default function () {
  if (Date.now() - last > 120000) {
    let auth = call("GET", "session");
    if (!auth) {
      sleep(2);
      return;
    }
    if (auth.role === "guest") {
      headers["X-CSRF"] = auth.csrf;
      auth = call("POST", "auth/signup", {
        email: crypto.randomUUID() + "@example.test",
        password: crypto.randomUUID(),
      });
      if (!auth) {
        sleep(4);
        return;
      }
    }
    last = Date.now();
    headers["X-CSRF"] = auth.csrf;
    headers["X-Admission"] = auth.admission;
  }
  const p = Math.random();
  if (p < 0.8) call("GET", "shows/" + show + "/seats", null, reads);
  else {
    const seat =
      "ABCDEFGHI"[Math.floor(Math.random() * 9)] +
      (1 + Math.floor(Math.random() * 16));
    const hold = call("POST", "holds", { show, seats: [seat] }, holds);
    if (hold) {
      if (p < 0.95) call("DELETE", "holds/" + hold.ticket);
      else {
        const ref = hold.ticket;
        let state = call("POST", "checkout", {
          id: ref,
          amount: hold.amount,
          currency: "INR",
          retry: ref,
          mode: "success",
        });
        for (let n = 0; n < 12 && state?.status === "PENDING"; n++) {
          sleep(1);
          state = call("GET", "bookings/" + ref);
        }
        if (state?.status === "CONFIRMED")
          call("POST", "bookings/" + ref + "/cancel", {});
        else pending.add(1);
      }
    }
  }
  sleep(0.5 + Math.random());
}
