import { grounds, placed, STEP } from "../cricket/grounds.js";
// All dimensions in metres. These are documented design estimates, not venue seat records.
const cinema = (city, name, area, short, signature, config) => ({
  city,
  name,
  area,
  short,
  signature,
  kind: "cinema",
  ...config,
});
export const cinemas = {
  Mumbai: cinema(
    "Mumbai",
    "Liberty Cinema",
    "Marine Lines",
    "Liberty",
    "An Art Deco single screen with stepped lighting, fluted wall sconces, a red curtain and a raised balcony.",
    {
      style: "deco",
      accent: "#ffc478",
      seats: "#b6344c",
      wall: "#533036",
      trim: "#f3a865",
      half: 12.3,
      end: 29,
      height: 13.7,
      screen: 16,
      screenH: 6.9,
      sill: 1.9,
      first: 10.2,
      pitch: 1.55,
      rise: 0.2,
      width: 0.83,
    },
  ),
  Delhi: cinema(
    "Delhi",
    "PVR Priya IMAX",
    "Vasant Vihar",
    "Priya",
    "A single-screen laser cinema with a wide screen, acoustic wall panels and premium reclining rows.",
    {
      style: "laser",
      accent: "#64cbff",
      seats: "#2973ae",
      wall: "#162540",
      trim: "#43c9ff",
      half: 10.9,
      end: 26,
      height: 13,
      screen: 18.6,
      screenH: 9.74,
      sill: 1.42,
      first: 9.5,
      pitch: 1.6,
      rise: 0.49,
      width: 0.93,
    },
  ),
  Ahmedabad: cinema(
    "Ahmedabad",
    "Science City IMAX",
    "Gujarat Science City",
    "Science-City",
    "A large-format science theatre with a taller picture, steep seating and surround speakers.",
    {
      style: "giant",
      accent: "#78ead8",
      seats: "#098c91",
      wall: "#122d3d",
      trim: "#53dfd4",
      half: 14.6,
      end: 32,
      height: 19,
      screen: 24,
      screenH: 15.7,
      sill: 1.3,
      first: 13.7,
      pitch: 1.78,
      rise: 0.71,
      width: 0.99,
    },
  ),
};
const stage = (city, name, area, short, signature, config) => ({
  city,
  name,
  area,
  short,
  signature,
  kind: "concert",
  ...config,
});
export const concerts = {
  Mumbai: stage(
    "Mumbai",
    "NMACC Grand Theatre",
    "Bandra Kurla Complex",
    "Grand-Theatre",
    "A curved auditorium with amber balcony fronts, private boxes and 17 lotus-inspired ceiling lights.",
    {
      style: "theatre",
      accent: "#f9ba7a",
      seats: "#bc3b52",
      radius: 43,
      depth: 1,
      step: 0.265,
      stageZ: -2,
      scale: 0.5,
    },
  ),
  Delhi: stage(
    "Delhi",
    "Jawaharlal Nehru Stadium",
    "Lodhi Road",
    "JLN-Stadium",
    "An athletics stadium with an oval track, two seating levels and a tensile canopy divided into 88 panels.",
    {
      style: "track",
      accent: "#77d5ff",
      seats: "#4388c9",
      radius: 132,
      depth: 1.28,
      step: STEP,
      stageZ: -54,
      scale: 1.94,
    },
  ),
  Ahmedabad: stage(
    "Ahmedabad",
    "Narendra Modi Stadium",
    "Motera",
    "Motera-Concert",
    "A concert conversion of the round two-tier bowl. The stage faces the opposite end across a temporary concert floor.",
    {
      style: "ring",
      accent: "#ffae70",
      seats: "#ee7735",
      radius: 159,
      depth: 1,
      step: STEP,
      stageZ: -43,
      scale: 1.81,
    },
  ),
};
export const profiles = {
  cinema: cinemas,
  concert: concerts,
  cricket: grounds,
};
export const profileFor = (kind, city, hall = 0) =>
  kind === "cinema" && hall !== 0
    ? null
    : Object.hasOwn(profiles[kind] || {}, city)
      ? profiles[kind][city]
      : null;
export function cinemaRow(g, r) {
  const balcony = g.style === "deco" && r >= 6;
  return {
    y: 0.18 + g.rise * r + (balcony ? 3.12 + 0.35 * (r - 6) : 0),
    z: g.first + g.pitch * r + (balcony ? 2 : 0) + (r > 6 ? 0.36 * (r - 6) : 0),
    balcony,
  };
}
export function concertBank(g, b, t) {
  const small = g.style === "theatre",
    a = (b > 8 ? b - 16 : b) * g.step;
  return {
    a,
    front: small ? (t ? 36.2 : 29.5) : t ? 104.8 : 82,
    base: small ? (t ? 6.1 : 0.56) : t ? 16.35 : 1.4,
    step: small ? 0.91 : 0.89,
    rise: small ? (t ? 0.47 : 0.29) : t ? 0.53 : 0.43,
    rows: small ? 6 : t ? 23 : 22,
    first: small ? 0 : t ? 7 : 6,
  };
}
export function venueSeat(g, s) {
  if (!g.kind) return placed(g, s);
  if (g.kind === "cinema") {
    const { z, y, balcony } = cinemaRow(g, s.r);
    const x = (s.c - 7.5) * g.width + (s.c < 4 ? -1.17 : s.c >= 12 ? 1.17 : 0);
    return {
      ...s,
      x,
      y,
      z,
      angle: Math.atan2(x, z) * 0.24,
      stand: balcony ? "Balcony" : s.band,
    };
  }
  const b = (Number(s.block) % 100) - 1,
    t = Number(s.block[0]) - 1;
  const stand = concertTitle(g, b, t);
  if (g.style === "ring") return { ...placed(grounds.Ahmedabad, s), stand };
  const k = concertBank(g, b, t),
    r = s.r + k.first,
    radius = k.front + (r + 0.5) * k.step;
  const a = k.a + ((5.5 - s.c) * 0.57) / radius;
  const x = Math.sin(a) * radius,
    z = Math.cos(a) * radius * g.depth;
  return {
    ...s,
    b,
    t,
    x,
    y: k.base + r * k.rise,
    z,
    angle: Math.atan2(x, z - g.stageZ),
    stand,
  };
}
export function concertTitle(g, b, t) {
  const d = b > 8 ? b - 16 : b;
  return (
    (g.style === "theatre"
      ? t
        ? "Circle"
        : "Stalls"
      : t
        ? "Upper"
        : "Lower") +
    " · " +
    (d === 0 ? "Centre" : d < 0 ? "Left " + Math.abs(d) : "Right " + d)
  );
}
export function focalPoint(g) {
  if (g.kind === "cinema") return [0, g.sill + g.screenH * 0.5, 0];
  if (g.kind === "concert") return [0, 7 * g.scale, g.stageZ];
  return [0, 0.63, 0];
}
export function blockView(g, block) {
  const mid = block.seats.reduce(
    (p, s) => [p[0] + s.x / 72, p[1] + s.y / 72, p[2] + s.z / 72],
    [0, 0.48, 0],
  );
  const a = (block.b > 8 ? block.b - 16 : block.b) * g.step;
  return {
    look: mid,
    pos: [
      mid[0] - Math.sin(a) * 8,
      mid[1] + 6.35,
      mid[2] - (Math.cos(a) * 8) / g.depth,
    ],
  };
}
