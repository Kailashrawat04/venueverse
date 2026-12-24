import { cinemaStage } from "../stage/mesh.js";
import { ceiling, halfWidth, depth, rowBounds, clamp } from "./space.js";
import { finishes } from "./finishes.js";

function batch() {
  const pos = [],
    rgb = [],
    tri = [],
    uv = [];
  function vertex(x, y, z, c, u = 0, v = 0) {
    pos.push(x, y, z);
    rgb.push(...c.map((n) => Math.round(clamp(n, 0, 255))));
    uv.push(u, v);
  }
  function quad(a, b, c, d, color = [255, 255, 255]) {
    const i = pos.length / 3;
    vertex(...a, color, 0, 0);
    vertex(...b, color, 1, 0);
    vertex(...c, color, 1, 1);
    vertex(...d, color, 0, 1);
    tri.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function finish(texture = null) {
    return {
      position: new Float32Array(pos),
      color: new Uint8Array(rgb),
      index: new Uint32Array(tri),
      uv: texture ? new Float32Array(uv) : null,
      texture,
    };
  }
  return { pos, tri, vertex, quad, finish };
}
const paint = (color, k) => color.map((c) => c * k);
export function theatre(image, overview) {
  const surfaces = finishes(image),
    w = halfWidth,
    h = ceiling,
    d = depth;
  const result = [cinemaStage()],
    walls = batch(),
    walk = batch();
  function panel(name, points) {
    const b = batch();
    b.quad(...points);
    result.push({
      ...b.finish(surfaces[name]),
      surface: name,
      sign: Math.sign(points[0][0]),
    });
  }
  panel("front", [
    [-w, h, 0],
    [w, h, 0],
    [w, 0, 0],
    [-w, 0, 0],
  ]);
  if (!overview) {
    panel("rear", [
      [w, h, d],
      [-w, h, d],
      [-w, 0, d],
      [w, 0, d],
    ]);
    panel("roof", [
      [-w, h, 0],
      [w, h, 0],
      [w, h, d],
      [-w, h, d],
    ]);
  }
  for (const sign of [-1, 1]) {
    const x = sign * w,
      top = overview ? 4.1 : h;
    panel("side", [
      [x, top, 0],
      [x, top, d],
      [x, 0, d],
      [x, 0, 0],
    ]);
    if (overview)
      walls.quad(
        [x, top, 0],
        [x + 0.17 * sign, top, 0],
        [x + 0.17 * sign, top, d],
        [x, top, d],
        [156, 95, 164],
      );
  }
  const apron = rowBounds(0).front;
  walls.quad(
    [-w, 0, 0],
    [w, 0, 0],
    [w, 0, apron],
    [-w, 0, apron],
    [28, 19, 34],
  );
  for (let r = 0; r < 9; r++) {
    const { front, back, y } = rowBounds(r);
    walk.quad([-w, y, front], [w, y, front], [w, y, back], [-w, y, back]);
    walls.quad(
      [-w, y, front],
      [w, y, front],
      [w, y - 0.5, front],
      [-w, y - 0.5, front],
      [21, 13, 25],
    );
    for (const x of [-9.55, -4.5, 4.5, 9.55]) {
      walls.quad(
        [x - 0.4, y - 0.025, front - 0.01],
        [x + 0.4, y - 0.025, front - 0.01],
        [x + 0.4, y - 0.056, front - 0.01],
        [x - 0.4, y - 0.056, front - 0.01],
        [255, 190, 114],
      );
      for (const side of [-1, 1]) {
        const a = x + side * 0.43;
        walls.quad(
          [a - 0.012, y + 0.004, front],
          [a + 0.012, y + 0.004, front],
          [a + 0.012, y + 0.004, back],
          [a - 0.012, y + 0.004, back],
          [247, 144, 73],
        );
      }
    }
  }
  result.push(walk.finish(surfaces.carpet), walls.finish());
  return result;
}

const leather = {
  Classic: [94, 28, 48],
  Premium: [96, 33, 59],
  Recliner: [126, 57, 34],
  selected: [155, 46, 255],
  hover: [200, 154, 252],
  taken: [43, 40, 52],
};
const palettes = {
  Classic: [122, 115, 143],
  Premium: [143, 131, 165],
  Recliner: [178, 118, 82],
};
const templates = new Map();
// Keep fixed and moving parts in a common coordinate system. Only the two end poses are cached.
export function chairMesh(band, level = 1, extension = 0, status = "normal") {
  const key = [band, level, status, extension].join("/");
  if (templates.has(key)) return templates.get(key);
  if (extension > 0 && extension < 1 && band === "Recliner") {
    const rest = chairMesh(band, level, 0, status),
      open = chairMesh(band, level, 1, status);
    const pos = rest.position.slice(),
      color = rest.color.slice();
    for (const [start, end, y, z, angle] of rest.hinges) {
      const cos = Math.cos(angle * extension),
        sin = Math.sin(angle * extension);
      for (let i = start; i < end; i += 3) {
        const a = pos[i + 1] - y,
          b = pos[i + 2] - z;
        pos[i + 1] = y + a * cos - b * sin;
        pos[i + 2] = z + b * cos + a * sin;
        for (let k = i; k < i + 3; k++)
          color[k] += extension * (open.color[k] - color[k]);
      }
    }
    return { ...rest, position: pos, color };
  }
  const hinges = [];
  const b = batch(),
    podium = level === 3,
    lounge = band === "Recliner",
    premium = band !== "Classic";
  const base =
    status === "available" ? palettes[band] : leather[status] || leather[band];
  const fabric = paint(base, podium ? 1.09 : status === "normal" ? 0.76 : 1.06);
  const edge = paint(fabric, 1.15),
    dark = [27, 19, 29],
    brass = [191, 132, 73],
    metal = [46, 40, 50];
  const angle = extension * (lounge ? 1 : 0),
    lean = 0.1 + angle * 0.34;
  const height = lounge ? 1.31 : premium ? 1.19 : 1.04;
  const width = lounge ? 0.8 : premium ? 0.781 : 0.725;
  // Rounded cuboids use analytic normals and baked upholstery highlights at each vertex.
  function cushion(
    x,
    y,
    z,
    w,
    h,
    d,
    r,
    col,
    tilt = 0,
    pivot = null,
    detail = level,
  ) {
    const startIndex = b.pos.length;
    const half = [w / 2, h / 2, d / 2],
      radius = Math.min(...half, r);
    const cos = Math.cos(tilt),
      sin = Math.sin(tilt);
    const steps = [0, 1, 2, 4][detail];
    const coords = half.map((length) => {
      if (!steps || !radius) return [-length, length];
      const knots = [];
      for (let i = 0; i <= steps; i++)
        knots.push(-length + (radius * i) / steps);
      if (detail >= 2) knots.push(0);
      return [
        ...knots,
        ...knots
          .slice(0, steps + 1)
          .reverse()
          .map((a) => -a),
      ];
    });
    for (let axis = 0; axis < 3; axis++)
      for (const side of [-1, 1]) {
        const a = (axis + 1) % 3,
          second = (axis + 2) % 3;
        const start = b.pos.length / 3,
          U = coords[a],
          V = coords[second];
        for (const v of V)
          for (const u of U) {
            const pt = [0, 0, 0];
            pt[axis] = side * half[axis];
            pt[a] = u;
            pt[second] = v;
            let n = [0, 0, 0];
            n[axis] = side;
            if (steps && radius) {
              n = pt.map(
                (f, i) => f - clamp(f, radius - half[i], half[i] - radius),
              );
              const length = Math.hypot(...n) || 1;
              for (let i = 0; i < 3; i++) {
                n[i] /= length;
                pt[i] =
                  clamp(pt[i], radius - half[i], half[i] - radius) +
                  radius * n[i];
              }
            }
            const [cy, cz] = pivot || [y, z],
              ay = y + pt[1] - cy,
              az = z + pt[2] - cz;
            const px = x + pt[0],
              py = cy + ay * cos - az * sin,
              pz = cz + az * cos + ay * sin;
            const nx = n[0],
              ny = cos * n[1] - sin * n[2],
              nz = sin * n[1] + cos * n[2];
            const light =
              0.37 +
              0.48 * Math.max(0, ny) +
              0.25 * Math.max(0, -nz) +
              0.11 * nx +
              0.14 * Math.min(1, py);
            const shine =
              Math.pow(Math.max(0, 0.12 * nx + 0.84 * ny - 0.52 * nz), 14) * 23;
            const rim =
              Math.max(0, 0.75 * ny + 0.65 * nz) ** 5 * (podium ? 16 : 32);
            const color = col.map(
              (value, i) => value * light + shine + rim * [0.83, 0.54, 1][i],
            );
            b.vertex(px, py, pz, color);
          }
        for (let i = 0; i < V.length - 1; i++)
          for (let j = 0; j < U.length - 1; j++) {
            const p = start + U.length * i + j,
              q = p + U.length;
            if (side > 0) b.tri.push(p, p + 1, q + 1, p, q + 1, q);
            else b.tri.push(p, q + 1, p + 1, p, q, q + 1);
          }
      }
    if (pivot?.[2] && lounge) hinges.push([startIndex, b.pos.length, ...pivot]);
  }
  function cup(x, y, z) {
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        d = a + Math.PI / 12;
      const at = (u, r) => [x + Math.sin(u) * r, y, z + Math.cos(u) * r];
      b.quad(
        at(a, 0.056),
        at(d, 0.056),
        at(d, 0.043),
        at(a, 0.043),
        paint(lounge ? brass : metal, 0.72 + 0.31 * Math.sin(a)),
      );
      b.quad(at(a, 0.043), at(d, 0.043), [x, y, z], [x, y, z], [14, 11, 20]);
    }
  }
  const pivot = [0.43, 0.25, 0.34];
  cushion(
    0,
    0.226,
    0,
    width,
    0.374,
    0.744,
    0.08,
    dark,
    0,
    null,
    level > 1 ? 1 : 0,
  );
  cushion(
    0,
    (height + 0.4) / 2,
    0.275,
    width,
    height - 0.4,
    0.235,
    0.105,
    paint(fabric, 0.87),
    lean,
    pivot,
  );
  cushion(0, 0.444, -0.094, width - 0.042, 0.165, 0.65, 0.076, fabric, -0.065);
  if (podium && lounge)
    cushion(
      0,
      0.508,
      -0.094,
      0.577,
      0.088,
      0.599,
      0.044,
      paint(fabric, 1.06),
      -0.065,
    );
  if (level > 0) {
    if (premium) {
      cushion(
        0,
        0.742,
        0.152,
        width - 0.1,
        0.493,
        0.123,
        0.06,
        fabric,
        lean,
        pivot,
      );
      if (podium && lounge) {
        for (const x of [-0.138, 0, 0.138])
          cushion(
            x,
            0.827,
            0.086,
            0.134,
            0.327,
            0.058,
            0.028,
            paint(fabric, 0.98),
            lean,
            pivot,
            2,
          );
        for (const sign of [-1, 1]) {
          for (let k = 0; k < 13; k++) {
            cushion(
              sign * 0.287,
              0.759 + k * 0.019,
              0.018,
              0.003,
              0.01,
              0.004,
              0,
              brass,
              lean,
              pivot,
              0,
            );
            cushion(
              sign * 0.275,
              0.554,
              -0.332 + k * 0.038,
              0.003,
              0.003,
              0.019,
              0,
              paint(brass, 0.72),
              -0.065,
              [0.444, -0.094],
              0,
            );
          }
        }
      }
      cushion(
        0,
        height - 0.131,
        0.12,
        width - 0.072,
        0.255,
        0.188,
        0.085,
        edge,
        lean,
        pivot,
      );
      if (level >= 2) {
        for (const s of [-1, 1])
          cushion(
            s * (width * 0.5 - 0.081),
            0.765,
            0.105,
            0.132,
            0.535,
            0.178,
            0.066,
            edge,
            lean,
            pivot,
          );
        cushion(
          0,
          0.586,
          0.063,
          width - 0.238,
          0.15,
          0.111,
          0.053,
          fabric,
          lean,
          pivot,
        );
        if (!lounge || !podium)
          for (const x of [-1, 1])
            cushion(
              x * 0.138,
              0.821,
              0.088,
              0.007,
              0.27,
              0.013,
              0.003,
              paint(fabric, 0.55),
              lean,
              pivot,
              1,
            );
        cushion(
          0,
          height - 0.19,
          0.394,
          width - 0.115,
          0.005,
          0.008,
          0.002,
          paint(fabric, 0.88),
          lean,
          pivot,
          1,
        );
      }
    }
    for (const sign of [-1, 1]) {
      const x = sign * (lounge ? 0.409 : 0.39);
      cushion(
        x,
        lounge ? 0.33 : 0.414,
        -0.022,
        lounge ? 0.145 : 0.102,
        lounge ? 0.529 : 0.32,
        lounge ? 0.79 : 0.63,
        0.046,
        lounge ? paint(fabric, 0.56) : dark,
        0,
        null,
        Math.min(level, 2),
      );
      cushion(
        x,
        0.608,
        -0.037,
        lounge ? 0.157 : 0.127,
        0.101,
        lounge ? 0.787 : 0.65,
        0.044,
        premium ? edge : metal,
        0,
        null,
        Math.min(level, 2),
      );
      if (level >= 2) {
        cup(x, 0.661, -0.261);
        if (lounge) {
          cushion(
            x,
            0.53,
            -0.42,
            0.093,
            0.043,
            0.012,
            0.005,
            brass,
            0,
            null,
            1,
          );
          cushion(
            x,
            0.532,
            -0.43,
            0.043,
            0.01,
            0.008,
            0,
            [160, 184, 255],
            0,
            null,
            0,
          );
        }
      }
    }
  }
  if (lounge) {
    const pivotFoot = [0.434, -0.386, 1.36],
      rot = angle * 1.36;
    cushion(0, 0.254, -0.404, 0.66, 0.364, 0.11, 0.054, fabric, rot, pivotFoot);
    if (level >= 2) {
      cushion(
        0,
        0.247,
        -0.465,
        0.564,
        0.303,
        0.057,
        0.026,
        edge,
        rot,
        pivotFoot,
      );
      cushion(
        0,
        0.172,
        -0.499,
        0.53,
        0.009,
        0.009,
        0.004,
        paint(fabric, 0.62),
        rot,
        pivotFoot,
        1,
      );
    }
  } else if (podium) {
    for (const x of [-0.263, 0.263])
      cushion(x, 0.076, 0.1, 0.067, 0.15, 0.36, 0.025, metal);
  }
  if (podium)
    for (const s of [-1, 1]) {
      const x = s * (lounge ? 0.483 : 0.44);
      cushion(
        x,
        0.554,
        -0.04,
        0.012,
        0.01,
        lounge ? 0.688 : 0.51,
        0.004,
        lounge ? brass : edge,
        0,
        null,
        1,
      );
      if (lounge)
        cushion(x, 0.143, -0.04, 0.009, 0.034, 0.66, 0.004, brass, 0, null, 1);
    }
  const mesh = b.finish();
  mesh.hinges = hinges;
  if (!extension || extension === 1) templates.set(key, mesh);
  return mesh;
}
