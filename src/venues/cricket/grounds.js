// World coordinates are metres. +Z is the local south end. Stand extents, rake
// and seating are estimates, grouped around the existing 32 demo inventory blocks.
export const DEG = Math.PI / 180,
  STEP = Math.PI / 8;
export const grounds = {
  Mumbai: {
    city: "Mumbai",
    name: "Wankhede Stadium",
    area: "Churchgate",
    square: 65,
    straight: 70,
    front: 76,
    depth: 1.035,
    radius: 111,
    top: 36,
    accent: "#70c4ff",
    short: "Wankhede",
    signature:
      "Blue terraces, a cantilever canopy and open seating on the railway side.",
    stands: [
      "Grand Stand",
      "MCA Pavilion",
      "Vithal Divecha",
      "Sunil Gavaskar",
      "Sunil Gavaskar",
      "Sunil Gavaskar",
      "North Stand",
      "North Stand",
      "North Stand",
      "Sachin Tendulkar",
      "Sachin Tendulkar",
      "Sachin Tendulkar",
      "Vijay Merchant",
      "Vijay Merchant",
      "Garware Pavilion",
      "Garware Pavilion",
    ],
  },
  Delhi: {
    city: "Delhi",
    name: "Arun Jaitley Stadium",
    area: "Feroz Shah Kotla",
    square: 62,
    straight: 68,
    front: 72,
    depth: 1.047,
    radius: 105,
    top: 34,
    accent: "#66e5d9",
    short: "Arun Jaitley",
    signature:
      "An open skyline with separate tiered stands and a stepped pavilion.",
    stands: [
      "Pavilion End",
      "Pavilion End",
      "East corner",
      "East Stand",
      "East Stand",
      "East Stand",
      "East corner",
      "Stadium End",
      "Stadium End",
      "Stadium End",
      "West corner",
      "West Stand",
      "West Stand",
      "West Stand",
      "West corner",
      "Pavilion End",
    ],
  },
  Ahmedabad: {
    city: "Ahmedabad",
    name: "Narendra Modi Stadium",
    area: "Motera",
    square: 70,
    straight: 76,
    front: 83,
    depth: 1,
    radius: 159,
    top: 52,
    accent: "#ffae70",
    short: "Narendra Modi",
    signature:
      "Two continuous tiers, orange and navy chevrons and a cable-supported roof ring.",
    stands: [
      "South End",
      "South East",
      "South East",
      "East Terrace",
      "East Terrace",
      "East Terrace",
      "North East",
      "North East",
      "North End",
      "North West",
      "North West",
      "West Terrace",
      "West Terrace",
      "West Terrace",
      "South West",
      "South West",
    ],
  },
};
export const groundFor = (city) =>
  Object.hasOwn(grounds, city) ? grounds[city] : null;
export function spec(g, b) {
  const big = g.city === "Ahmedabad",
    del = g.city === "Delhi",
    m = g.city === "Mumbai";
  const d = (...vals) => vals.includes(b);
  const pavilion = del && d(15, 0, 1);
  const corner = del && d(2, 6, 10, 14);
  const east = m && d(3, 4, 5);
  const club = m && d(14, 15, 0, 1);
  const inset = pavilion ? 3 : corner ? 1 : 0;
  const gaps = del
    ? pavilion
      ? 0.011
      : corner
        ? 0.049
        : 0.006
    : m
      ? 0.008
      : 0.003;
  const nr = big ? 35 : pavilion ? 10 : corner ? 9 : club ? 13 : del ? 17 : 18;
  const nu = big ? 46 : pavilion ? 8 : corner ? 7 : east ? 15 : del ? 13 : 18;
  const step = big ? 0.81 : 0.84;
  const lower = {
    front: g.front + inset,
    y: 1.55,
    step,
    n: nr,
    rise: big ? 0.322 : 0.375,
  };
  const upper = {
    front: lower.front + nr * step + (big ? 3.8 : 1.9),
    y: big
      ? 18.8
      : pavilion
        ? 11
        : corner
          ? 6.35
          : club
            ? 14.5
            : del
              ? 11.7
              : 12.6,
    step,
    n: nu,
    rise: big ? 0.506 : 0.49,
  };
  const tiers = [lower, upper];
  if (del && !corner)
    tiers.push({
      front: upper.front + nu * step + 0.6,
      y: upper.y + nu * 0.49 + (pavilion ? 3.75 : 2.15),
      step,
      n: pavilion ? 9 : 8,
      rise: 0.54,
    });
  const last = tiers.at(-1);
  const height = last.y + last.rise * last.n;
  const roof = big ? "ring" : m && !east ? "truss" : pavilion ? "ledge" : null;
  return {
    b,
    a: b * STEP,
    half: STEP / 2 - gaps,
    tiers,
    roof,
    pavilion,
    corner,
    club,
    east,
    height,
    back: last.front + last.step * last.n,
  };
}
export function xyz(g, a, r, y) {
  return [Math.sin(a) * r, y, Math.cos(a) * r * g.depth];
}
export function bank(g, b, t) {
  const desc = spec(g, b),
    tier = desc.tiers[t];
  const row0 = Math.max(0, Math.floor((tier.n - 6) * 0.48));
  const radius = tier.front + (row0 + 3) * tier.step;
  return {
    desc,
    tier,
    row0,
    radius,
    angle: desc.a,
    height: tier.y + (row0 + 2.5) * tier.rise,
  };
}
export function placed(g, s) {
  const b = (Number(s.block) % 100) - 1,
    t = Number(s.block[0]) - 1;
  const k = bank(g, b, t);
  const r = k.row0 + s.r,
    radius = k.tier.front + (r + 0.5) * k.tier.step;
  const a = k.angle + ((5.5 - s.c) * 0.565) / radius;
  const y = k.tier.y + r * k.tier.rise;
  const [x, , z] = xyz(g, a, radius, y);
  return {
    ...s,
    b,
    t,
    angle: a,
    x,
    y,
    z,
    stand: g.stands[b],
    band: (t ? "Upper" : "Lower") + " · " + g.stands[b],
  };
}
export const eye = (s) => [s.x, s.y + 1.22, s.z];
export const cameraAt = (g, block) => {
  const k = bank(g, block.b, block.t);
  return {
    pos: xyz(g, k.angle, k.radius - 7.45, k.height + 5.85),
    look: xyz(g, k.angle, k.radius, k.height + 0.51),
  };
};
export function standPlan(g) {
  return Array.from({ length: 16 }, (_, b) => spec(g, b));
}
