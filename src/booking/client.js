const owner = localStorage.getItem("vv:visitor") || crypto.randomUUID();
localStorage.setItem("vv:visitor", owner);
export async function request(op, data = {}) {
  const r = await fetch("/api/booking", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, owner, op }),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !result)
    throw new Error(
      result?.error || "Could not connect to the box office. Please try again.",
    );
  return result;
}
export function release(ticket) {
  return fetch("/api/booking", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ owner, op: "release", ticket }),
  });
}
