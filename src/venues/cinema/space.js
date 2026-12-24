// Shared dimensions in metres. Increasing the last two row pitches makes room for the ottomans.
export const depth = 20.5,
  ceiling = 9.35,
  halfWidth = 10.15;
export const screen = { width: 14.6, height: 6, bottom: 1.5 };
export function rowPosition(row) {
  const extra = Math.max(0, row - 6);
  return { z: 6 + row * 1.36 + extra * 0.7, y: row * 0.335 + extra * 0.095 };
}
export function rowBounds(r) {
  const { z, y } = rowPosition(r);
  return {
    front: r === 0 ? 4.92 : rowPosition(r - 1).z + 0.76,
    back: r === 8 ? depth : z + 0.76,
    y,
  };
}
export function eye(seat, recline = 0) {
  const amount = seat.band === "Recliner" ? recline : 0;
  return [seat.x, seat.y + 1.29 - 0.13 * amount, seat.z - 0.09 + 0.24 * amount];
}
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export function poseFor(seat, mode, aspect, recline = 0) {
  const fov = (h) =>
    (2 *
      Math.atan(Math.tan((h * Math.PI) / 360) / Math.min(aspect, 2.18)) *
      180) /
    Math.PI;
  if (mode === "model")
    return {
      x: 0,
      y: 0.66,
      z: 0,
      heading: 2.62,
      tilt: 0.255,
      distance: 3.15,
      angle: Math.max(35, fov(42)),
    };
  if (mode === "map")
    return {
      x: 0,
      y: 1.92,
      z: 9.65,
      heading: 0,
      tilt: 0.813,
      distance: 31.4,
      angle: Math.max(48, fov(49)),
    };
  const [x, y, z] = eye(seat, recline);
  return {
    x,
    y,
    z,
    heading: Math.atan2(x, z),
    tilt: Math.atan2(y - 3.4, Math.hypot(z, x)),
    distance: 0,
    angle: fov(90),
  };
}
// Quintic easing and the shortest heading change avoid abrupt stops and full spins.
export function flight(from, to, fraction, arc = 0) {
  const t = clamp(fraction, 0, 1),
    s = t * t * t * (10 + t * (-15 + 6 * t)),
    p = {};
  for (const key of Object.keys(to)) p[key] = mix(from[key], to[key], s);
  const delta = to.heading - from.heading;
  p.heading = from.heading + Math.atan2(Math.sin(delta), Math.cos(delta)) * s;
  p.y += 4 * s * (1 - s) * arc;
  return p;
}
