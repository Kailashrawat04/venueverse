import { rowPosition } from "../venues/cinema/space.js";
export const rows = "ABCDEFGHI";
export const bands = [
  { name: "Classic", price: 250, start: 0, end: 3 },
  { name: "Premium", price: 400, start: 3, end: 7 },
  { name: "Recliner", price: 650, start: 7, end: 9 },
];
export const cinemaSeats = Array.from(rows, (row, r) =>
  Array.from({ length: 16 }, (_, c) => {
    const band = bands.find((t) => r < t.end);
    return {
      id: row + (c + 1),
      row,
      r,
      c,
      band: band.name,
      price: band.price,
      x: c - 7.5 + (c < 4 ? -1 : c >= 12 ? 1 : 0),
      ...rowPosition(r),
      angle: 0,
    };
  }),
).flat();
const stadiums = {};
export function sections(kind) {
  if (stadiums[kind]) return stadiums[kind];
  const concert = kind === "concert",
    result = [];
  for (let t = 0; t < 2; t++)
    for (let b = 0; b < 16; b++) {
      if (concert && b >= 6 && b <= 10) continue;
      const side = b % 8 >= 2 && b % 8 <= 6;
      const name =
        ["South", "East", "North", "West"][Math.floor((b + 2) / 4) % 4] +
        " Stand";
      const block = String((t + 1) * 100 + b + 1);
      const price = concert
        ? t
          ? side
            ? 1299
            : 999
          : side
            ? 2999
            : 4499
        : t
          ? side
            ? 799
            : 1250
          : side
            ? 1800
            : 2500;
      const band = (t ? "Upper" : "Lower") + " · " + name;
      const a = (b * Math.PI) / 8;
      const seats = [];
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 12; c++) {
          const row = rows[r],
            angle = a + (c - 5.5) * 0.028;
          const radius = (t ? 45 : 34) + r * 1.37;
          const x = Math.sin(angle) * radius * 1.23,
            z = Math.cos(angle) * radius;
          seats.push({
            id: block + "-" + row + (c + 1),
            row,
            r,
            c,
            band,
            price,
            block,
            x,
            y: 2 + t * 8 + r * 0.86,
            z,
            angle: Math.atan2(x, z),
          });
        }
      result.push({ name, band, price, number: block, b, t, a, seats });
    }
  stadiums[kind] = result;
  return result;
}
export const allSeats = (kind) =>
  kind === "cinema" ? cinemaSeats : sections(kind).flatMap((s) => s.seats);
export const total = (seats) => seats.reduce((sum, s) => sum + s.price, 0);
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++)
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return h >>> 0;
}
// The demo audience is reproducible on both the server and the client.
export function unavailable(key, seat) {
  if (["F8", "F9"].includes(seat.id)) return false;
  const pair = Math.floor(seat.c / 2);
  return (
    hash(key + "|" + (seat.block || "") + seat.row + pair) % 100 < 16 ||
    hash(key + ":" + seat.id) % 100 < 6
  );
}
