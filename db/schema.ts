import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  index,
} from "drizzle-orm/sqlite-core";

export const seats = sqliteTable(
  "reservations",
  {
    show: text("show_id").notNull(),
    seat: text("seat_id").notNull(),
    owner: text("owner").notNull(),
    ticket: text("ticket").notNull(),
    expires: integer("expires"),
    created: integer("created").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.show, t.seat] }),
    index("owner_idx").on(t.owner, t.ticket),
  ],
);
