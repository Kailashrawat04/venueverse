import { Raycaster, Vector3 } from "three";
import { sections } from "../../data/layout.js";
import { mesh, tint, pair, tau } from "./mesh.js";
import { stageModel } from "./rig.js";
const blocks = sections("concert");
const point = (r, a, y) => [1.23 * Math.sin(a) * r, y, Math.cos(a) * r];
const wedge = (m, start, end, r, R, y, Y, color) =>
  m.quad(
    point(r, start, y),
    point(r, end, y),
    point(R, end, Y),
    point(R, start, Y),
    color,
  );
const tiers = new Map();
function tier(block, highlight = false) {
  const key = block.number + (highlight ? "on" : "");
  if (tiers.has(key)) return tiers.get(key);
  const { a, t } = block,
    m = mesh("Block " + block.number);
  for (let j = 0; j < 6; j++) {
    const r = (t ? 45 : 34) + j * 1.37,
      y = 2 + 8 * t + j * 0.86;
    const color = highlight
      ? [169, 111, 250]
      : t
        ? [59, 62, 105]
        : [73, 51, 104];
    for (let k = -3; k < 3; k++) {
      const start = a + k * 0.061,
        end = start + 0.061;
      wedge(m, start, end, r - 0.65, r + 0.72, y, y, color);
      wedge(
        m,
        start,
        end,
        r - 0.65,
        r - 0.65,
        y,
        y - (j === 0 ? 2.1 : 0.86),
        tint(color, 0.5),
      );
      if (j === 0)
        wedge(
          m,
          start,
          end,
          r - 0.69,
          r - 0.69,
          y - 0.14,
          y - 0.23,
          highlight ? [255, 208, 247] : [142, 95, 234],
        );
      if (j === 5)
        wedge(m, start, end, r + 0.72, r + 0.72, y, 0, tint(color, 0.37));
    }
    for (const s of pair) {
      const v = a + 0.183 * s;
      m.quad(
        point(r - 0.65, v, y),
        point(r + 0.72, v, y),
        point(r + 0.72, v, 0),
        point(r - 0.65, v, 0),
        tint(color, 0.45),
      );
    }
  }
  const data = m.finish();
  tiers.set(key, data);
  return data;
}
const floors = new Map();
function floor(design, map) {
  const key = design.id + map;
  if (floors.has(key)) return floors.get(key);
  const m = mesh("Arena floor");
  const base = [15, 12, 25],
    { prim, sec } = design;
  for (let i = 0; i < 100; i++) {
    const a = (tau * i) / 100,
      b = (tau * (i + 1)) / 100;
    const p = [0, -0.02, -15];
    m.quad(point(35, a, -0.02), point(35, b, -0.02), p, p, [
      base,
      base,
      tint(sec, 0.29),
      tint(sec, 0.29),
    ]);
    wedge(m, a, b, 34.7, 45, -0.03, -0.03, [17, 14, 27]);
    if (!map) {
      wedge(m, a, b, 56, 56, 0, 17, [17, 12, 32]);
      for (const y of [8, 15.7, 16.3])
        wedge(
          m,
          a,
          b,
          55.7,
          55.7,
          y,
          y + 0.174,
          tint(y === 8 ? prim : sec, 0.63),
        );
      wedge(m, a, b, 56, 49, 17, 18, [25, 19, 42]);
      if (i % 2 === 0)
        wedge(m, a, a + 0.016, 49, 50, 17.95, 17.85, [238, 204, 255]);
    }
  }
  // Leave open lanes around the runway and catwalks.
  let state = 7158;
  const rnd = () => (state = Math.imul(16807, state) >>> 0) / 4294967296;
  if (!map)
    for (let i = 0; i < 3400; i++) {
      const x = rnd() * 59 - 29.5,
        z = rnd() * 45 - 15;
      if ((x / 38) ** 2 + (z / 31) ** 2 > 0.94 || (Math.abs(x) > 22 && z < 0))
        continue;
      const gap =
        design.id === "halo"
          ? Math.hypot(x, z + 7) < 7.43 || (Math.abs(x) < 3.4 && z < -7)
          : design.id === "festival"
            ? Math.abs(Math.abs(x) - (9.7 - z * 0.29)) < 3.65 && z < -4
            : Math.abs(x) < (z < -6.8 ? 3.37 : 7.53) && z < -1;
      if (gap) continue;
      const y = 1.4 + rnd() * 0.45,
        shade = rnd(),
        col = tint(prim, 0.042 + 0.07 * shade);
      m.quad(
        [x - 0.29, 0, z],
        [x + 0.29, 0, z],
        [x + 0.21, y - 0.31, z],
        [x - 0.21, y - 0.31, z],
        col,
      );
      m.quad(
        [x - 0.15, y - 0.33, z],
        [x + 0.15, y - 0.33, z],
        [x + 0.11, y, z],
        [x - 0.11, y, z],
        tint(col, 1.52),
      );
      m.quad(
        [x, 0, z - 0.27],
        [x, 0, z + 0.27],
        [x, y - 0.31, z + 0.22],
        [x, y - 0.31, z - 0.22],
        col,
      );
      m.quad(
        [x, y - 0.33, z - 0.15],
        [x, y - 0.33, z + 0.15],
        [x, y, z + 0.11],
        [x, y, z - 0.11],
        tint(col, 1.42),
      );
      if (shade > 0.79)
        m.box(
          x + 0.24,
          y + rnd() * 0.27,
          z,
          0.128,
          0.17,
          0.09,
          shade > 0.93 ? [254, 230, 255] : shade > 0.9 ? prim : sec,
          0,
          true,
        );
    }
  const data = m.finish();
  floors.set(key, data);
  return data;
}
function seats(blocked, chosen, map) {
  const m = mesh("Audience seats");
  const picked = new Set(chosen);
  for (const block of blocks)
    for (const s of block.seats) {
      const y = s.y + 0.72,
        a = s.angle,
        x = s.x,
        z = s.z,
        dx = 0.49 * Math.cos(a),
        dz = -0.49 * Math.sin(a);
      const colour = map
        ? picked.has(s.id)
          ? [248, 121, 242]
          : blocked.has(s.id)
            ? [26, 22, 39]
            : block.t
              ? [114, 134, 206]
              : [139, 98, 206]
        : (s.r * 11 + s.c * 5 + block.b) % 17 === 1
          ? [244, 187, 254]
          : [52, 34, 77];
      m.quad(
        [x - dx, y, z - dz],
        [x + dx, y, z + dz],
        [x + dx, y - 0.61, z + dz],
        [x - dx, y - 0.61, z - dz],
        colour,
      );
      m.quad(
        [x - dx, y, z - dz],
        [x + dx, y, z + dz],
        [x + dx + dz, y + 0.08, z + dz - dx],
        [x - dx + dz, y + 0.08, z - dz - dx],
        tint(colour, 1.15),
      );
    }
  return m.finish();
}
export function pickBlock(camera, x, y) {
  const ray = new Raycaster();
  ray.setFromCamera({ x, y }, camera);
  const p = new Vector3();
  let best = null,
    distance = Infinity;
  for (const b of blocks) {
    const radius = b.t ? 45 : 34,
      level = 2 + 8 * b.t;
    for (let r = 0; r < 6; r++) {
      const t =
        (level + 0.64 + r * 0.86 - ray.ray.origin.y) / ray.ray.direction.y;
      if (t <= 0 || t >= distance) continue;
      ray.ray.at(t, p);
      if (Math.abs(Math.hypot(p.x / 1.23, p.z) - radius - r * 1.37) > 0.87)
        continue;
      const d = Math.atan2(p.x / 1.23, p.z) - b.a;
      if (Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.185) {
        best = b;
        distance = t;
      }
    }
  }
  return best;
}
const part = (mesh) => ({ mesh, x: 0, y: 0, z: 0 });
export function concertScene(image, id, mode) {
  const rig = stageModel(id, image),
    map = mode === "map";
  const base = rig.meshes.map(part);
  if (mode !== "model") base.push(part(floor(rig.design, map)));
  let chairs, prevKey;
  function scene(
    camera,
    target,
    extension,
    chosen = [],
    blocked = new Set(),
    hover,
  ) {
    if (mode === "model") return base;
    const key = map ? chosen.join() + "|" + [...blocked].sort().join() : "";
    if (!chairs || key !== prevKey) {
      chairs = part(seats(blocked, chosen, map));
      prevKey = key;
    }
    return [...base, chairs, ...blocks.map((b) => part(tier(b, hover === b)))];
  }
  scene.rig = rig;
  return scene;
}
