import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { api } from "./api.js";
// Adapts the small subset of the D1 interface used in the shared API to local SQLite.
export function database(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY)");
  for (const file of readdirSync("drizzle")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (!db.prepare("SELECT name FROM migrations WHERE name=?").get(file)) {
      db.exec(readFileSync("drizzle/" + file, "utf8"));
      db.prepare("INSERT INTO migrations VALUES(?)").run(file);
    }
  }
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind: (...args) => ({
          run: () => ({ meta: stmt.run(...args) }),
          all: () => ({ results: stmt.all(...args) }),
        }),
      };
    },
    batch(stmts) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = stmts.map((s) => s.run());
        db.exec("COMMIT");
        return result;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
export function localServer(server) {
  const db = database("venueverse.sqlite");
  server.middlewares.use("/api/booking", async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const result = await api(
        new Request("http://localhost/api/booking", {
          method: req.method,
          headers: req.headers,
          body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
        }),
        db,
      );
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(await result.text());
    } catch (e) {
      console.error(e);
      res.writeHead(500);
      res.end();
    }
  });
}
