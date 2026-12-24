import { mesh, pair, tint, tau } from "./mesh.js";
import { designById, led } from "./designs.js";
const steel = [104, 98, 127],
  black = [24, 22, 34],
  dark = [40, 36, 55],
  chrome = [199, 194, 222];
const rigs = new WeakMap();
export function stageModel(id, image) {
  if (!rigs.has(image)) rigs.set(image, new Map());
  const cache = rigs.get(image);
  if (!cache.has(id)) {
    const design = designById(id);
    cache.set(
      id,
      constructStage(design, led(design, image), led(design, image, true)),
    );
  }
  return cache.get(id);
}
export function constructStage(design, video, portrait) {
  const { prim, sec, width } = design;
  const halo = design.id === "halo",
    festival = design.id === "festival";
  const main = mesh("Deck and catwalks"),
    rig = mesh("Truss and supports"),
    audio = mesh("PA and backline"),
    gear = mesh("Drum kit and microphones"),
    light = mesh("Lighting fixtures");
  const displays = mesh("Video wall", video),
    sides = mesh("Relay screens", portrait);
  const lamps = [];
  function truss(x, y, X, Y, z, g = 0.62) {
    const L = Math.hypot(X - x, Y - y),
      segments = Math.ceil(L / 1.46),
      dx = -(Y - y) / L,
      dy = (X - x) / L;
    const point = (i, side, depth = 0) => [
      x + ((X - x) * i) / segments + (dx * side * g) / 2,
      y + ((Y - y) * i) / segments + (dy * side * g) / 2,
      z + depth * g * 0.45,
    ];
    for (const d of pair) {
      for (const s of pair)
        rig.rod(point(0, s, d), point(segments, s, d), 0.059, steel, 5);
      for (let i = 0; i < segments; i++) {
        const s = i % 2 ? 1 : -1;
        rig.rod(point(i, s, d), point(i + 1, -s, d), 0.036, chrome, 4);
        rig.rod(point(i, d, 1), point(i, d, -1), 0.036, steel, 4);
      }
    }
  }
  function deck(x, z, w, d, angle = 0) {
    main.box(x, 0.945, z, w, 1.89, d, black, angle);
    main.box(x, 1.9, z, w + 0.02, 0.17, d + 0.02, [53, 42, 74], angle);
    main.box(x, 1.73, z, w + 0.04, 0.105, d + 0.04, prim, angle, true);
    main.box(x, 1.49, z, w + 0.03, 0.045, d + 0.03, sec, angle, true);
    const at = (u, v) => [
      x + u * Math.cos(angle) + v * Math.sin(angle),
      z + v * Math.cos(angle) - u * Math.sin(angle),
    ];
    const cols = Math.ceil(w / 0.76),
      rows = Math.ceil(d / 0.82);
    function panelPoint(i, j) {
      const [a, b] = at(w * (i / cols - 0.5), d * (j / rows - 0.5));
      return [a, 1.987, b];
    }
    function tone(i, j) {
      const edge = Math.pow(Math.abs((2 * i) / cols - 1), 4),
        beam = Math.cos(i * 1.32) ** 8;
      return [23, 19, 39].map(
        (n, k) =>
          n +
          prim[k] * (0.08 * edge + 0.24 * beam * (1 - j / rows) ** 2) +
          sec[k] * (0.097 + 0.13 * Math.sin(i * 0.33 + j * 0.37) ** 2),
      );
    }
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        main.quad(
          panelPoint(i, j),
          panelPoint(i + 1, j),
          panelPoint(i + 1, j + 1),
          panelPoint(i, j + 1),
          [tone(i, j), tone(i + 1, j), tone(i + 1, j + 1), tone(i, j + 1)],
        );
      }
    for (const s of pair) {
      const [a, b] = at(s * (w / 2 - 0.16), 0);
      main.box(a, 1.996, b, 0.087, 0.016, d - 0.3, prim, angle, true);
      const [e, f] = at(0, s * (d / 2 - 0.16));
      main.box(e, 1.996, f, w - 0.26, 0.016, 0.087, sec, angle, true);
    }
    for (let i = 1; i < w; i += 1.81) {
      const [a, b] = at(i - w / 2, d / 2 + 0.015);
      main.box(a, 0.83, b, 0.05, 1.18, 0.05, dark, angle);
    }
  }
  deck(0, -23, width, 10);
  if (halo) {
    deck(0, -15.23, 4.45, 5.69);
    const disc = (y, h, r, col) =>
      main.rod([0, y, -7], [0, y + h, -7], r, col, 82, r, true);
    disc(0.01, 1.84, 6.17, black);
    disc(1.68, 0.12, 6.21, prim);
    disc(1.85, 0.14, 6.16, [29, 29, 59]);
    for (let r of [3.2, 5.6, 5.94])
      main.band(0, 2, -7, r, r, 0.085, r > 5 ? prim : sec, 90, true);
  } else if (festival) {
    for (const s of pair) deck(s * 13.13, -11.82, 4.5, 13.68, -s * 0.279);
  } else {
    deck(0, -11.85, 4.5, 12.4);
    deck(0, -3.7, 12.9, 4.1);
  }
  main.box(0, 2.31, -23.55, 6.3, 0.64, 3.64, dark);
  for (let i = 0; i < 3; i++) {
    main.box(0, 2.08 + i * 0.18, -21.15 - i * 0.21, 5, 0.18, 0.28, black);
    main.box(0, 2.15 + i * 0.18, -21 - i * 0.21, 5, 0.045, 0.03, prim, 0, true);
  }
  for (const sign of pair) {
    for (let i = 0; i < 9; i++) {
      const z = -17.85 + i * 0.31,
        h = (9 - i) * 0.21,
        x = sign * (festival ? 8 : width / 2 - 1.41);
      main.box(x, h / 2, z, 1.92, h, 0.31, dark);
      main.box(x, h - 0.035, z + 0.156, 1.91, 0.035, 0.028, sec, 0, true);
    }
    for (const x of [6, 8, 10, 12, 14, 16]) {
      if (festival && x > 11) continue;
      main.box(x * sign, 2.032, -18.6, 0.48, 0.06, 0.22, prim, 0, true);
    }
  }
  // Crop each panel to a single image plane to keep the title aligned.
  function panel(x, y, z, w, h, angle, relay = false, u = 0, v = 1) {
    const top = festival && !relay ? 1 - h / 13 : 0;
    const target = relay ? sides : displays,
      dx = Math.cos(angle),
      dz = -Math.sin(angle);
    const at = (a, b) => [
      x + (dx * a * w) / 2,
      y + (b * h) / 2,
      z + (dz * a * w) / 2,
    ];
    rig.box(
      x + dz * 0.23,
      y,
      z - dx * 0.23,
      w + 0.2,
      h + 0.22,
      0.42,
      black,
      angle,
    );
    target.quad(at(-1, 1), at(1, 1), at(1, -1), at(-1, -1), undefined, [
      [u, top],
      [v, top],
      [v, 1],
      [u, 1],
    ]);
    for (const s of pair) {
      const p = at(s, 0);
      light.box(p[0], y, p[2], 0.064, h, 0.09, relay ? sec : prim, angle, true);
      const px = x + s * w * 0.39 * dx + dz * 0.65,
        pz = z + s * w * 0.39 * dz - dx * 0.65;
      rig.box(
        px,
        1 + (y + h / 2) * 0.5,
        pz,
        0.23,
        y + h / 2 - 2,
        0.32,
        steel,
        angle,
      );
    }
  }
  if (halo) {
    const x = 0,
      y = 9.6,
      z = -25.55,
      r = 6.48;
    const uv = (t) => [0.5 + 0.5 * Math.cos(t), 0.5 - 0.5 * Math.sin(t)];
    const edge = (t) => [x + r * Math.cos(t), y + r * Math.sin(t), z];
    const centre = [x, y, z];
    for (let i = 0; i < 112; i++) {
      const a = (tau * i) / 112,
        b = (tau * (i + 1)) / 112;
      displays.quad(edge(a), edge(b), centre, centre, undefined, [
        uv(a),
        uv(b),
        [0.5, 0.5],
        [0.5, 0.5],
      ]);
    }
    rig.rod(
      [0, y, z - 0.72],
      [0, y, z - 0.05],
      r + 0.16,
      black,
      96,
      r + 0.16,
      true,
    );
    for (let r of [6.61, 6.91, 7.55, 7.85]) {
      light.band(0, y, z + 0.1, r, r, 0.115, r < 7 ? prim : sec, 112);
      rig.band(0, y, z - 0.1, r - 0.07, r - 0.07, 0.25, steel, 112);
    }
    for (const s of pair) {
      truss(s * 4, 2, s * 4, 14, z - 1);
      for (let i = 0; i < 4; i++) {
        const x = (8.8 + i * 1.22) * s,
          h = 11 - i * 1.8;
        rig.box(x, 2 + h / 2, -25, 0.93, h, 0.5, dark);
        for (const q of pair)
          light.box(
            x + q * 0.31,
            2 + h / 2,
            -24.72,
            0.09,
            h,
            0.08,
            i % 2 ? prim : sec,
            0,
            true,
          );
      }
    }
  } else if (festival) {
    for (let i = -3; i <= 3; i++) {
      const n = Math.abs(i),
        h = 13 - n * 1.4;
      panel(
        i * 3.26,
        2.75 + h / 2,
        -25.8 + n * 0.36,
        3.13,
        h,
        -i * 0.047,
        false,
        (i + 3) / 7,
        (i + 4) / 7,
      );
    }
    for (const s of pair) {
      truss(0, 17.55, s * 12.48, 12.6, -25.2);
      truss(s * 12.48, 12.6, s * 20.1, 16.3, -25.2);
      for (let n = 0; n < 3; n++) {
        light.rod(
          [0, 17.86 + n * 0.38, -25],
          [s * 12.48, 12.91 + n * 0.38, -25],
          0.095,
          prim,
        );
        light.rod(
          [s * 12.48, 12.91 + n * 0.38, -25],
          [s * 20.1, 16.61 + n * 0.38, -25],
          0.095,
          sec,
        );
      }
    }
  } else {
    panel(0, 8.32, -25.54, 21.4, 10.9, 0);
    for (let i = 0; i < 3; i++) {
      truss(-12, 14.54, 12, 14.54, -25.65 + i * 2.82);
      light.box(
        0,
        14.2,
        -25.28 + i * 2.82,
        23.7,
        0.07,
        0.073,
        i % 2 ? sec : prim,
        0,
        true,
      );
    }
    for (const s of pair)
      rig.rod(
        [s * 11.95, 14.5, -25.65],
        [s * 11.95, 14.5, -20.01],
        0.14,
        steel,
      );
  }
  for (const s of pair) {
    const x = s * (width / 2 - 2.88),
      high = festival ? 13.5 : halo ? 9.95 : 12;
    panel(
      x,
      2.47 + high * 0.5,
      -22.58,
      halo ? 4.2 : 4.69,
      high,
      s * 0.34,
      true,
    );
    for (const inner of [true, false]) {
      const X = s * (inner ? (halo ? 12.18 : 12) : width / 2 - 0.21),
        Y = inner ? (halo ? 13.5 : festival ? 12.6 : 14.53) : high + 3.15;
      truss(X, 2, X, Y, -23.7);
      if (!inner) {
        truss(X, Y, x - s * 2.7, Y, -23.7);
        rig.rod([x - s * 2.7, Y, -23.7], [x - s * 2.7, 2, -23.7], 0.146, steel);
      }
      light.box(
        X,
        (2 + Y) * 0.5,
        -23.34,
        0.083,
        Y - 2,
        0.07,
        inner ? prim : sec,
        0,
        true,
      );
    }
    // Flown line arrays curve downward toward the front rows.
    const sx = s * (halo ? 11.1 : 12.07),
      top = halo ? 12.6 : festival ? 12.17 : 14.02;
    rig.rod([sx, top, -23.74], [sx, top, -20.7], 0.099, steel);
    for (const d of pair)
      rig.rod(
        [sx + d * 0.57, top, -20.84],
        [sx + d * 0.57, top - 1, -20.84],
        0.032,
        chrome,
        4,
      );
    for (let i = 0; i < 9; i++) {
      const y = top - 1.29 - i * 0.438,
        z = -20.97 - Math.pow(i / 8, 2) * 0.79;
      audio.box(sx, y, z, 1.58, 0.4, 0.87, [14, 14, 22]);
      audio.box(sx, y, z + 0.448, 1.44, 0.314, 0.03, [39, 34, 52]);
      for (const d of pair)
        audio.box(sx + d * 0.59, y, z + 0.472, 0.045, 0.31, 0.045, steel);
      audio.box(
        sx,
        y - 0.08,
        z + 0.477,
        0.115,
        0.042,
        0.02,
        [210, 207, 232],
        0,
        true,
      );
    }
    for (const offset of [3.7, 6.7, 9.5]) {
      audio.box(s * offset, 2.25, -19.22, 1.28, 0.48, 0.92, black, s * 0.16);
      audio.box(s * offset, 2.5, -19.22, 1.15, 0.04, 0.8, dark, s * 0.16);
    }
    for (let n = 0; n < 3; n++) {
      const x = s * (4.65 + n * 1.31);
      audio.box(x, 2.86, -24.66, 1.19, 1.69, 0.83, black);
      audio.box(x, 2.89, -24.217, 1.04, 1.45, 0.056, [50, 39, 63]);
      audio.box(x, 3.55, -24.17, 0.88, 0.06, 0.05, sec, 0, true);
      for (let y of [2.52, 3.15])
        audio.rod(
          [x, y, -24.21],
          [x, y, -24.14],
          0.29,
          [24, 20, 29],
          14,
          0.29,
          true,
        );
    }
  }
  for (const [x, y, z, r] of [
    [0, 3.27, -22.51, 0.625],
    [-0.43, 3.99, -22.91, 0.334],
    [0.34, 4.02, -22.93, 0.32],
    [1.02, 3.22, -23.2, 0.422],
    [-1.01, 3.55, -22.97, 0.36],
  ]) {
    gear.rod([x, y, z - 0.68], [x, y, z], r, prim, 20, r, true);
    gear.rod([x, y, z], [x, y, z + 0.06], r, chrome, 20, r, true);
    gear.rod(
      [x, y, z + 0.06],
      [x, y, z + 0.08],
      r * 0.91,
      black,
      20,
      r * 0.91,
      true,
    );
    if (x) gear.rod([x, 2.64, z - 0.3], [x, y, z - 0.3], 0.035, steel);
  }
  for (const x of [-1.8, -0.99, 0.78, 1.76]) {
    const h = 4.67 + 0.33 * Math.sin(x * 5);
    gear.rod([x, 2.66, -23.4], [x, h + 0.11, -23.4], 0.028, chrome);
    gear.rod(
      [x, h, -23.4],
      [x, h + 0.11, -23.4],
      0.52,
      [231, 155, 77],
      19,
      0.08,
      true,
    );
  }
  for (const x of [-5, 0, 5]) {
    const z = x ? -20.21 : -18.57;
    gear.rod([x, 2, z], [x, 3.69, z], 0.033, chrome);
    gear.rod([x, 2, z], [x, 2.05, z], 0.28, black, 12, 0.28, true);
    gear.rod(
      [x, 3.69, z - 0.15],
      [x, 3.81, z + 0.23],
      0.066,
      black,
      10,
      0.112,
      true,
    );
  }
  function fixture(x, y, z, col, dx, dy, dz) {
    light.box(x, y, z, 0.57, 0.48, 0.57, black);
    light.rod(
      [x, y, z + 0.15],
      [x, y + 0.03, z + 0.36],
      0.251,
      col,
      12,
      0.218,
      true,
    );
    lamps.push({
      from: [x, y, z + 0.38],
      to: [x + dx, y + dy, z + dz],
      color: col,
    });
  }
  for (const s of pair) {
    for (let i = 0; i < 4; i++) {
      const x = (i + 0.5) * (halo ? 1.5 : 2.72),
        y = halo
          ? 9.6 + Math.sqrt(7.8 ** 2 - x * x)
          : festival
            ? 17.6 - x * 0.392
            : 13.83;
      fixture(
        x * s,
        y,
        halo ? -25.22 : festival ? -24.6 : -19.88,
        i % 2 ? prim : sec,
        s * (i * 3.5 - 4),
        11 + i * 1.5,
        -3,
      );
    }
    for (const i of [0, 1, 2]) {
      fixture(
        s * (7.83 + i * 1.47),
        2.31,
        -20.65,
        i % 2 ? prim : sec,
        s * (i * 5.4 - 7),
        11 + i * 1.8,
        1.9,
      );
    }
  }
  return {
    meshes: [main, rig, audio, gear, light, displays, sides].map((b) =>
      b.finish(),
    ),
    lamps,
    design,
  };
}
