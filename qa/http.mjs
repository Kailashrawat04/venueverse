import https from "node:https";
import assert from "node:assert/strict";
import { defaultShow, keyOf } from "../src/data/catalog.js";
export const origin = process.env.ORIGIN || "https://localhost:8443";
if (!/^https:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))
  throw Error("Use a loopback test server");
export const id = (event = "orbit", city = "Mumbai") =>
  keyOf(defaultShow(event, city)).replaceAll("/", "~");
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export function credentials() {
  return {
    email: crypto.randomUUID() + "@example.test",
    password: crypto.randomUUID(),
  };
}
let signup = Promise.resolve();
export async function session(buyer = true) {
  let cookie = "",
    auth = {};
  async function api(
    path,
    body,
    expected = 200,
    method = body ? "POST" : "GET",
    extra = {},
  ) {
    const data = body ? JSON.stringify(body) : "";
    return new Promise((resolve, reject) => {
      const req = https.request(
        origin + "/api/" + path,
        {
          method,
          rejectUnauthorized: false,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(data),
            Origin: origin,
            Cookie: cookie,
            "X-CSRF": auth.csrf || "",
            "X-Admission": auth.admission || "",
            ...extra,
          },
        },
        (res) => {
          let text = "";
          res.on("data", (b) => (text += b));
          res.on("end", () => {
            try {
              if (res.headers["set-cookie"])
                cookie = res.headers["set-cookie"][0].split(";")[0];
              const result = text ? JSON.parse(text) : {};
              if ((result.csrf || result.signedOut) && res.statusCode === 200)
                auth = result;
              if (expected !== 0)
                assert.equal(
                  res.statusCode,
                  expected,
                  path + " " + res.statusCode + " " + (result.error || ""),
                );
              resolve(expected ? result : { status: res.statusCode, result });
            } catch (e) {
              reject(e);
            }
          });
        },
      );
      req.on("error", reject);
      req.setTimeout(20000, () => req.destroy(Error("timeout")));
      req.end(data);
    });
  }
  await api("session");
  if (buyer) {
    // Serialize test registrations only. Seat requests still race in parallel.
    signup = signup.then(() => api("auth/signup", credentials()));
    await signup;
  }
  const hold = (show, seats, status) => api("holds", { show, seats }, status);
  const release = (h) => api("holds/" + h.ticket, null, 200, "DELETE");
  const pay = (h, mode = "success", retry = crypto.randomUUID()) => ({
    id: h.ticket,
    amount: h.amount,
    currency: "INR",
    retry,
    mode,
  });
  async function until(h, status, seconds = 20) {
    let b;
    for (let t = 0; t < seconds * 2; t++) {
      b = await api("bookings/" + h.ticket);
      if (b.status === status) return b;
      await wait(500);
    }
    throw Error("Expected " + status + ", saw " + b?.status);
  }
  return { api, hold, pay, until, release, cookie: () => cookie };
}
