// Metres, Y up. WebGL, software and glTF all share these buffers.
export const tint = (v, k) => v.map((x) => x * k),
  pair = [-1, 1],
  tau = Math.PI * 2;
const add = (a, b) => a.map((v, i) => v + b[i]);
const unit = (v) => tint(v, 1 / (Math.hypot(...v) || 1));
const cross = ([x, y, z], [u, v, w]) => [
  y * w - z * v,
  z * u - x * w,
  x * v - y * u,
];
const uv = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
export function mesh(name, texture = null) {
  const pos = [],
    rgb = [],
    indices = [],
    coords = [];
  function quad(a, b, c, d, col = [255, 255, 255], tex = uv) {
    const base = pos.length / 3;
    const vertices = [a, b, c, d];
    for (let j = 0; j < (c === d ? 3 : 4); j++) {
      pos.push(...vertices[j]);
      for (const v of Array.isArray(col[0]) ? col[j] : col)
        rgb.push(Math.max(0, Math.min(255, Math.round(v))));
      if (texture) coords.push(...tex[j]);
    }
    indices.push(base, base + 1, base + 2);
    if (c !== d) indices.push(base, base + 2, base + 3);
  }
  function box(x, y, z, w, h, d, col, angle = 0, glow = false) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    function v(a, b, f) {
      return [
        x + (a * w * c + f * d * s) / 2,
        y + (b * h) / 2,
        z + (f * d * c - a * w * s) / 2,
      ];
    }
    const [a, b, e, f, g, k, l, m] = [
      v(-1, 1, 1),
      v(1, 1, 1),
      v(1, -1, 1),
      v(-1, -1, 1),
      v(-1, 1, -1),
      v(1, 1, -1),
      v(1, -1, -1),
      v(-1, -1, -1),
    ];
    const tone = (t) => (glow ? col : tint(col, t));
    quad(a, f, e, b, tone(0.82));
    quad(k, l, m, g, tone(0.61));
    quad(g, m, f, a, tone(0.62));
    quad(b, e, l, k, tone(0.51));
    quad(g, a, b, k, tone(1.27));
    quad(f, m, l, e, tone(0.42));
  }
  function rod(a, b, r, col, n = 5, end = r, caps = false) {
    const dir = unit(b.map((v, i) => v - a[i]));
    const i = unit(cross(dir, Math.abs(dir[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0])),
      j = cross(i, dir);
    const point = (t) => add(tint(i, Math.cos(t)), tint(j, Math.sin(t)));
    let p = point(0);
    for (let k = 1; k <= n; k++) {
      const q = point((tau * k) / n),
        va = add(a, tint(p, r)),
        vb = add(b, tint(p, end)),
        vc = add(b, tint(q, end)),
        vd = add(a, tint(q, r));
      const light = 0.68 + 0.39 * p[1] + 0.25 * p[2] - 0.17 * p[0];
      quad(va, vb, vc, vd, tint(col, light));
      if (caps) {
        quad(a, va, vd, vd, tint(col, 0.64));
        quad(b, vc, vb, vb, tint(col, 1.21));
      }
      p = q;
    }
  }
  function band(x, y, z, rx, ry, thick, col, segments = 80, flat = false) {
    function at(t, k) {
      const v = Math.sin(t) * (ry + k);
      return [
        x + Math.cos(t) * (rx + k),
        y + (flat ? 0 : v),
        z + (flat ? v : 0),
      ];
    }
    for (let i = 0; i < segments; i++) {
      const a = (tau * i) / segments,
        b = (tau * (i + 1)) / segments;
      quad(at(a, 0), at(b, 0), at(b, thick), at(a, thick), col);
    }
  }
  function finish() {
    return {
      name,
      position: new Float32Array(pos),
      color: new Uint8Array(rgb),
      index: new Uint32Array(indices),
      uv: texture ? new Float32Array(coords) : null,
      texture,
    };
  }
  return { quad, box, rod, band, finish };
}
export function cinemaStage() {
  const m = mesh("Screen apron"),
    front = [39, 28, 48],
    gold = [214, 136, 74];
  const at = (x, y, offset = 0) => [x, y, 2.22 - 0.0085 * x * x + offset];
  for (let i = 0; i < 56; i++) {
    const x = i * 0.27 - 7.56,
      u = x + 0.27;
    m.quad(
      [x, 0.56, 0.014],
      [u, 0.56, 0.014],
      at(u, 0.56),
      at(x, 0.56),
      [51, 35, 58],
    );
    m.quad(at(x, 0.56), at(u, 0.56), at(u, 0), at(x, 0), [
      front,
      front,
      [18, 12, 24],
      [18, 12, 24],
    ]);
    for (const y of [0.46, 0.1])
      m.quad(
        at(x, y, 0.007),
        at(u, y, 0.007),
        at(u, y - 0.023, 0.007),
        at(x, y - 0.023, 0.007),
        y > 0.4 ? [193, 134, 247] : [123, 82, 86],
      );
  }
  for (const sign of pair) {
    m.quad(
      [sign * 7.56, 0, 0],
      [sign * 7.56, 0.56, 0],
      at(sign * 7.56, 0.56),
      at(sign * 7.56, 0),
      front,
    );
    for (let i = 0; i < 3; i++) {
      const h = 0.14 * (3 - i);
      m.box(sign * 6.56, h / 2, 2.027 + i * 0.29, 1.81, h, 0.32, [55, 37, 61]);
      m.box(sign * 6.56, h - 0.02, 2.192 + i * 0.29, 1.81, 0.025, 0.025, gold);
    }
    for (let j = 0; j < 13; j++) {
      const x = sign * (7.73 + j * 0.13),
        z = 0.2 + 0.07 * Math.sin(j * 2.35);
      m.rod(
        [x, 0.02, z],
        [x, 8.86, 0.16],
        0.126,
        tint([105, 32, 67], 0.61 + 0.33 * Math.sin(j * 2.35)),
        10,
        0.099,
      );
    }
    m.box(sign * 7.53, 4.25, 0.1, 0.04, 7.54, 0.06, [255, 186, 123], 0, true);
  }
  for (const x of [-5.1, -2.55, 0, 2.55, 5.1]) {
    m.box(x, 0.59, 1.73, 0.32, 0.065, 0.22, [22, 17, 27]);
    m.box(x, 0.629, 1.73, 0.25, 0.012, 0.09, [204, 129, 233], 0, true);
  }
  return m.finish();
}
