import { getEvent, validKey, fromKey } from "../src/data/catalog.js";
import { allSeats, unavailable } from "../src/data/layout.js";

export async function api(request, db) {
  const reply = (data, status = 200) =>
    Response.json(data, { status, headers: { "cache-control": "no-store" } });
  const bad = (error, status = 400) => reply({ error }, status);
  if (
    request.method !== "POST" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return bad("Use a JSON request.", 405);
  const { op, key, seats, owner, ticket } =
    (await request.json().catch(() => null)) ?? {};
  const uuid = (v) => typeof v === "string" && /^[a-f0-9-]{36}$/.test(v);
  if (!uuid(owner)) return bad("Your browser ID is missing.");
  const now = Date.now();
  const query = (sql, ...bindings) => db.prepare(sql).bind(...bindings);
  if (op === "tickets") {
    const { results } = await query(
      "SELECT * FROM reservations WHERE owner=? AND expires IS NULL ORDER BY created DESC, seat_id ASC",
      owner,
    ).all();
    const orders = new Map();
    for (const r of results) {
      if (!orders.has(r.ticket))
        orders.set(r.ticket, {
          ticket: r.ticket,
          key: r.show_id,
          seats: [],
          created: r.created,
        });
      orders.get(r.ticket).seats.push(r.seat_id);
    }
    return reply([...orders.values()]);
  }
  if (op === "release" || op === "cancel") {
    if (!uuid(ticket)) return bad("Invalid ticket.");
    await query(
      "DELETE FROM reservations WHERE owner=? AND ticket=? AND expires IS " +
        (op === "cancel" ? "NULL" : "NOT NULL"),
      owner,
      ticket,
    ).run();
    return reply({ ok: true });
  }
  if (!validKey(key))
    return bad("This show is no longer available. Pick another time.");
  if (op === "state") {
    const { results } = await query(
      "SELECT seat_id FROM reservations WHERE show_id=? AND (expires IS NULL OR expires>?)",
      key,
      now,
    ).all();
    return reply(results.map((s) => s.seat_id));
  }
  if (op === "hold") {
    if (
      !Array.isArray(seats) ||
      !seats.length ||
      seats.length > 8 ||
      new Set(seats).size !== seats.length
    )
      return bad("Select 1 to 8 different seats.");
    const plan = allSeats(getEvent(fromKey(key).id).kind);
    if (
      !seats.every((id) =>
        plan.some((s) => id === s.id && !unavailable(key, s)),
      )
    )
      return bad("Check your selected seats.");
    const ref = crypto.randomUUID(),
      expires = now + 300000;
    // One transaction across the entire group. A conflict reserves zero seats.
    const statements = [
      query("DELETE FROM reservations WHERE expires<=?", now),
      query(
        "INSERT INTO reservations (show_id,seat_id,owner,ticket,expires,created) SELECT ?, value, ?, ?, ?, ? FROM json_each(?) WHERE NOT EXISTS (SELECT 1 FROM reservations WHERE show_id=? AND seat_id IN (SELECT value FROM json_each(?)))",
        key,
        owner,
        ref,
        expires,
        now,
        JSON.stringify(seats),
        key,
        JSON.stringify(seats),
      ),
    ];
    const [, write] = await db.batch(statements);
    if (write.meta.changes !== seats.length)
      return bad("A seat was just taken. Please check your selection.", 409);
    return reply({ ticket: ref, expires, key, seats });
  }
  if (op === "confirm" && uuid(ticket)) {
    const write = await query(
      "UPDATE reservations SET expires=NULL WHERE show_id=? AND owner=? AND ticket=? AND expires>?",
      key,
      owner,
      ticket,
      now,
    ).run();
    if (!write.meta.changes) {
      const existing = await query(
        "SELECT ticket FROM reservations WHERE show_id=? AND owner=? AND ticket=? AND expires IS NULL",
        key,
        owner,
        ticket,
      ).all();
      if (!existing.results.length)
        return bad("Your hold expired. Please select your seats again.", 409);
    }
    return reply({ ok: true });
  }
  return bad("Unknown action.");
}
