import * as T from "three";
import { xyz, STEP, standPlan, bank } from "./grounds.js";
import {
  sky,
  grass,
  sign,
  glow,
  random,
  facade,
  seatFabric,
} from "./surfaces.js";
const TAU = Math.PI * 2;
const vec = (p) => new T.Vector3(...p);
function batch(name, map) {
  const positions = [],
    colors = [],
    uv = [],
    indices = [],
    color = new T.Color();
  const quad = (
    a,
    b,
    c,
    d,
    col = "#ffffff",
    u0 = 0,
    u1 = 1,
    v0 = 0,
    v1 = 1,
  ) => {
    const j = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    color.set(col);
    for (let i = 0; i < 4; i++) colors.push(color.r, color.g, color.b);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  };
  const build = (target, extra = {}) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    const obj = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        vertexColors: true,
        map: map || null,
        side: T.DoubleSide,
        ...extra,
      }),
    );
    obj.name = name;
    target.add(obj);
    return obj;
  };
  return { quad, build };
}
function bars(name) {
  const matrices = [],
    colors = [],
    dummy = new T.Object3D(),
    up = new T.Vector3(0, 1, 0);
  function record(col) {
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
    colors.push(new T.Color(col));
  }
  function beam(p, q, w, col) {
    const a = vec(p),
      b = vec(q);
    dummy.position.lerpVectors(a, b, 0.5);
    const d = b.sub(a);
    dummy.scale.set(w, d.length(), w);
    dummy.quaternion.setFromUnitVectors(up, d.normalize());
    record(col);
  }
  function box(p, w, h, d, angle, col) {
    dummy.position.set(...p);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(w, h, d);
    record(col);
  }
  function build(group) {
    const obj = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial(),
      matrices.length,
    );
    obj.name = name;
    matrices.forEach((m, i) => {
      obj.setMatrixAt(i, m);
      obj.setColorAt(i, colors[i]);
    });
    group.add(obj);
  }
  return { beam, box, build };
}
export function createModel(g, concert = false) {
  const root = new T.Group(),
    context = new T.Group(),
    stadium = new T.Group();
  root.add(context, stadium);
  stadium.name = g.name + " · approximate 3D study";
  const big = g.city === "Ahmedabad",
    del = g.city === "Delhi";
  const point = (a, r, y) => xyz(g, a, r, y);
  const flat = batch("Terraces, fascias and stairways");
  const cloth = seatFabric();
  cloth.wrapS = cloth.wrapT = T.RepeatWrapping;
  const chairs = batch("Tier seating banks", cloth);
  const { box, beam, build } = bars("Structural steel and fixtures");
  const level = (a, r, y, w, h, d, col) => box(point(a, r, y), w, h, d, a, col);
  const lightTexture = glow();
  const textureBank = new Map();
  function board(label, bg, ink) {
    const key = label + bg + ink;
    if (!textureBank.has(key))
      textureBank.set(key, batch(label, sign(label, bg, ink)));
    return textureBank.get(key);
  }
  function lamp(p, size, strength = 0.8) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: lightTexture,
        transparent: true,
        opacity: strength,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    s.position.set(...p);
    s.scale.setScalar(size);
    context.add(s);
  }
  function band(
    a0,
    a1,
    r,
    y,
    r2,
    y2,
    col,
    builder = flat,
    count = 6,
    tiles = 1,
    reverse = false,
  ) {
    for (let i = 0; i < count; i++) {
      const k0 = i / count,
        k1 = (i + 1) / count,
        l = a0 + (a1 - a0) * k0,
        rgt = a0 + (a1 - a0) * k1;
      builder.quad(
        point(l, r, y),
        point(rgt, r, y),
        point(rgt, r2, y2),
        point(l, r2, y2),
        col,
        (reverse ? 1 - k0 : k0) * tiles,
        (reverse ? 1 - k1 : k1) * tiles,
      );
    }
  }
  function ring(r, y, r2, y2, col) {
    band(0, TAU, r, y, r2, y2, col, flat, 180);
  }
  function panel(a, r, y, width, h, col) {
    band(
      a - width / (2 * r),
      a + width / (2 * r),
      r,
      y,
      r,
      y + h,
      col,
      flat,
      3,
    );
  }
  function lettering(a, r, y, width, h, label, bg, ink = "#f7fcff") {
    band(
      a - width / (2 * r),
      a + width / (2 * r),
      r,
      y,
      r,
      y + h,
      "#ffffff",
      board(label, bg, ink),
      4,
      1,
      true,
    );
  }
  // Large enough for free orbit in a standalone export.
  if (!concert) {
    const mat = new T.MeshBasicMaterial({ map: grass(g) });
    const turf = new T.Mesh(new T.CircleGeometry(1, 180), mat);
    turf.name = "Outfield with 20.12 m wicket spacing";
    const pos = turf.geometry.attributes.position,
      uv = turf.geometry.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * (g.front + 0.25),
        z = pos.getY(i) * (g.front + 0.25) * g.depth;
      pos.setXYZ(i, x, z, 0);
      uv.setXY(i, x / 180 + 0.5, z / 180 + 0.5);
    }
    turf.rotation.x = -Math.PI / 2;
    stadium.add(turf);
    for (let end of [-1, 1]) {
      for (let i = -1; i <= 1; i++)
        box([0.11 * i, 0.356, end * 10.06], 0.036, 0.712, 0.036, 0, "#fff1bf");
      box([0, 0.727, end * 10.06], 0.28, 0.032, 0.04, 0, "#f4d7ac");
    }
    for (let i = 0; i < 144; i++) {
      const a = (i * TAU) / 144,
        b = a + TAU / 144 - 0.001;
      const at = (n, h) => [
        g.square * Math.sin(n),
        h,
        g.straight * Math.cos(n),
      ];
      beam(at(a, 0.095), at(b, 0.095), 0.19, i % 4 < 2 ? "#fbfbff" : "#5b58cf");
    }
  }
  ring(g.front - 2, 0.02, g.front + 1, 0.02, "#26363a");
  ring(g.front - 2, 0.03, g.front - 1.89, 0.03, "#edebdb");
  const accent = big ? "#ed742f" : del ? "#13bdca" : "#528eff";
  const secondary = big ? "#16376b" : del ? "#1365a2" : "#083879";
  // Directionally independent textured terraces and stairs. Close rows get physical chairs.
  const plans = standPlan(g);
  const blockSurfaces = [];
  for (const spec of plans) {
    const {
      a,
      b,
      half,
      tiers,
      pavilion,
      corner,
      roof,
      club,
      east,
      height,
      back,
    } = spec;
    const start = a - half,
      end = a + half;
    const ribbon = (r, h, r2, h2, color) =>
      band(start, end, r, h, r2, h2, color);
    const outer = back + 2.1;
    ribbon(outer, -0.18, outer, height + 1, "#2b364d");
    ribbon(g.front - 0.02, 0.02, outer, 0.02, "#222c3d");
    for (let n = 0; n < 4; n++) {
      const k = a + ((n - 1.5) * STEP) / 4;
      lettering(
        k,
        g.front - 0.88,
        0.13,
        (g.front * STEP) / 4 - 0.07,
        1.1,
        n % 2 ? "VENUEVERSE" : "IND   /   AUS",
        n % 2 ? "#272c75" : "#edf2ff",
        n % 2 ? "#f3f8ff" : "#1537a0",
      );
    }
    for (let t = 0; t < tiers.length; t++) {
      const { y, front: r0, n, rise, step } = tiers[t];
      const prev = tiers[t - 1];
      const low = prev ? prev.y + prev.n * prev.rise : 0.05;
      const ledge = del
        ? pavilion
          ? "#ebf5ff"
          : "#aacff1"
        : big
          ? "#e4d1b2"
          : "#d5e2f7";
      ribbon(r0, low, r0, y, "#242c41");
      ribbon(r0, y - 0.2, r0, y + 0.11, ledge);
      if (prev) {
        ribbon(r0 - 0.06, low + 0.13, r0 - 0.06, y - 1.24, "#0c1c38");
        for (let j = 0; j <= 16; j++)
          level(
            a + (j / 16 - 0.5) * half * 2,
            r0,
            low + (y - low) / 2,
            0.11,
            y - low,
            0.17,
            "#a3a8ae",
          );
        if (club || pavilion || big) {
          for (let j = 0; j < 8; j++) {
            const c = a + ((j - 3.5) * half) / 4;
            panel(
              c,
              r0 - 0.11,
              low + 0.37,
              (r0 * half) / 4 - 0.26,
              Math.max(0.36, y - low - 1.82),
              j % 3 ? "#375670" : "#806d65",
            );
            panel(
              c,
              r0 - 0.17,
              y - 1.53,
              (r0 * half) / 4 - 0.24,
              0.12,
              "#ffdb9e",
            );
          }
        }
        ribbon(r0 - 0.18, y - 1.15, r0 - 0.18, y - 0.27, secondary);
        for (let j = -1; j <= 1; j++)
          lettering(
            a + j * half * 0.64,
            r0 - 0.24,
            y - 1.13,
            r0 * half * 0.61,
            0.85,
            j === 0 ? g.short.toUpperCase() : "VENUEVERSE",
            secondary,
          );
        ribbon(r0 - 0.26, y - 1.27, r0 - 0.26, y - 1.15, accent);
      }
      for (let rr = 0; rr < n; rr++) {
        const r = r0 + step * rr,
          h = y + rr * rise;
        const baseColor = del
          ? t === 0
            ? "#416cbd"
            : t === 1
              ? pavilion
                ? "#f05348"
                : "#157cb7"
              : "#51bd91"
          : big
            ? "#fb752e"
            : "#428bde";
        const parts = big && t ? 16 : 4;
        ribbon(r, h, r + step, h, "#657184");
        const gap = 0.78 / (r + 0.01),
          width = (half - gap) * 2;
        for (let j = 0; j < parts; j++) {
          let tint = baseColor;
          if (big && t) {
            const v = ((b % 2) + (j + 0.5) / parts) / 2;
            const delta = Math.abs(v - 0.5) * 2;
            const edge = 0.11 + 0.78 * (1 - delta);
            const f = rr / n;
            if (f > edge + 0.025) tint = "#1b428d";
            else if (f > edge - 0.023) tint = "#ffce81";
          }
          if (big && !t && rr < 2) tint = "#f4bd7c";
          if (del && pavilion && t === 2) tint = "#55d491";
          if (del && corner) tint = rr > 5 ? "#3768ab" : "#869ace";
          if (!del && !big) {
            const wave = rr / n + 0.16 * Math.sin((b + j / parts) * 2.7);
            tint =
              wave > 0.8
                ? "#64ace9"
                : wave > 0.67
                  ? "#93c8ef"
                  : wave > 0.49
                    ? "#2988d8"
                    : wave > 0.31
                      ? "#4084c6"
                      : "#2863af";
            if (club && t === 0) tint = "#719bd3";
          }
          const q = start + gap + (width * j) / parts,
            q2 = start + gap + (width * (j + 1)) / parts;
          const tiles = Math.max(1, Math.round(((q2 - q) * r) / 0.54));
          // The fabric texture represents distant seats. Replace the centre of the live block with 3D seats.
          const pad = 3.48 / r;
          const rowBase = bank(g, b, Math.min(t, 1)).row0;
          const live = t < 2 && rr >= rowBase && rr < rowBase + 6;
          const paint = (lo, hi) => {
            if (hi - lo < 0.0001) return;
            const segs = Math.max(1, Math.ceil((hi - lo) * 24));
            const tiles = Math.max(1, Math.round(((hi - lo) * r) / 0.56));
            band(
              lo,
              hi,
              r + 0.04,
              h + 0.06,
              r + step - 0.015,
              h + rise + 0.065,
              tint,
              chairs,
              segs,
              tiles,
            );
            band(
              lo,
              hi,
              r + step - 0.015,
              h + rise + 0.065,
              r + step - 0.015,
              h,
              tint,
              chairs,
              segs,
              tiles,
            );
          };
          if (live) {
            paint(q, Math.min(q2, a - pad));
            paint(Math.max(q, a + pad), q2);
          } else paint(q, q2);
        }
        for (const angle of [start, end]) {
          const dir = angle === start ? 1 : -1;
          const sl = (rad, hi, rad2, hi2, col) =>
            band(angle, angle + dir * gap, rad, hi, rad2, hi2, col, flat, 1);
          sl(r, h + 0.018, r + step * 0.5, h + 0.018, "#afb3b1");
          sl(
            r + step * 0.5,
            h + 0.02,
            r + step * 0.5,
            h + rise * 0.5,
            "#4b5568",
          );
          sl(
            r + step * 0.5,
            h + rise * 0.5,
            r + step,
            h + rise * 0.5,
            "#a4a8aa",
          );
          sl(r + step, h + rise * 0.5, r + step, h + rise, "#505765");
        }
      }
      const rear = r0 + step * n,
        high = y + n * rise;
      ribbon(rear, high, rear, high + 0.84, "#a7b1c1");
      ribbon(rear, high + 0.84, rear + 0.12, high + 0.94, "#dce6f2");
      for (const angle of [start, end]) {
        flat.quad(
          point(angle, r0, 0.02),
          point(angle, rear, 0.02),
          point(angle, rear, high),
          point(angle, r0, y),
          "#394460",
        );
        beam(
          point(angle, r0, y + 0.74),
          point(angle, rear, high + 0.74),
          0.065,
          "#d2e9ff",
        );
        for (let i = 0; i < n; i += 3)
          level(
            angle,
            r0 + i * step,
            y + i * rise + 0.36,
            0.07,
            0.82,
            0.07,
            "#d1d9e1",
          );
      }
      for (const direction of [-1, 1]) {
        const plane = a + direction * half * 0.7;
        const rad = r0 + step * (n - 4);
        const base = high - 4 * rise;
        level(plane, rad, base + 0.89, 3.1, 1.78, 0.56, "#142134");
        level(plane, rad, base + 1.85, 3.45, 0.18, 0.72, ledge);
        level(plane, rad - 0.31, base + 1.58, 1.1, 0.16, 0.08, "#b9ffdb");
      }
      const target = batch("Block " + ((Math.min(1, t) + 1) * 100 + b + 1));
      band(start, end, r0, y + 1.01, rear, high + 1.01, "#fff", target);
      const surface = target.build(root, {
        transparent: true,
        opacity: 0,
        color: "#a88aff",
        depthWrite: false,
      });
      surface.userData.block = String((Math.min(1, t) + 1) * 100 + b + 1);
      blockSurfaces.push(surface);
    }
    const hh = height + 1;
    for (let j = 0; j < 4; j++) {
      const angle = a + ((j - 1.5) * half) / 2;
      const htop =
        roof === "ring" ? g.top : roof === "truss" ? g.top - 1 : hh + 0.4;
      level(angle, outer + 0.04, htop * 0.5, 0.54, htop, 1.15, "#8391a6");
      if (big) {
        for (const d of [-1, 1])
          beam(
            point(angle, outer + 0.6, 11),
            point(angle + d * 0.034, outer + 0.6, 24),
            0.68,
            "#a3adbf",
          );
      }
    }
    for (let h = 3.4; h < hh; h += 3.8) {
      ribbon(outer + 0.08, h, outer + 0.08, h + 0.82, "#566580");
      ribbon(
        outer + 0.1,
        h + 0.86,
        outer + 0.1,
        h + 0.95,
        big ? "#ee9e52" : "#7798cd",
      );
    }
    if (roof === "truss" || roof === "ring" || roof === "ledge") {
      const row =
        roof === "ring"
          ? g.top
          : roof === "ledge"
            ? height + 4.2
            : height + 8.7;
      const out = roof === "ring" ? g.radius : outer + 1;
      const inside =
        roof === "ring" ? 122 : roof === "ledge" ? outer - 8 : outer - 21;
      const lips = row - (big ? 3.7 : 1.3);
      const span = big ? 5 : 4;
      for (let j = 0; j < span; j++) {
        const u = a - STEP * 0.5 + (j * STEP) / span,
          v = u + STEP / span,
          mid = (u + v) / 2;
        const p1 = point(u, inside, lips),
          p2 = point(u, out, row),
          p3 = point(v, inside, lips),
          p4 = point(v, out, row);
        const ridge = point(mid, (out + inside) / 2, row + (big ? 1.65 : 0.7));
        for (const [x, z, col] of [
          [p1, p2, "#939fb5"],
          [p2, p4, "#d3d8e1"],
          [p4, p3, "#b3bcd0"],
          [p3, p1, "#c8d5e3"],
        ]) {
          flat.quad(x, z, ridge, ridge, col);
        }
        beam(p1, p2, big ? 0.19 : 0.31, "#f0f4ff");
        beam(p1, p3, 0.32, "#e3ecf8");
        beam(p2, p4, 0.48, "#a6b2c8");
        const low = point(u, inside, lips - 1.3);
        beam(low, point(v, inside, lips - 1.3), 0.18, "#889baa");
        beam(p1, low, 0.15, "#b4c2d3");
        beam(low, p2, big ? 0.12 : 0.24, "#93a6b4");
        if (!big)
          for (let t = 0; t < 6; t++) {
            const q = t / 6,
              f = (t + 1) / 6;
            beam(
              point(u, inside + q * (out - inside), lips + q * (row - lips)),
              point(
                u,
                inside + f * (out - inside),
                lips - 1.3 + f * (row - lips + 1.3),
              ),
              0.12,
              "#4c6175",
            );
          }
        if (big) {
          const anchor = point(u, out, row + 3.8);
          beam(anchor, p1, 0.099, "#d2dbee");
          beam(anchor, p2, 0.22, "#ccd6ec");
          band(
            u,
            v,
            inside - 0.29,
            lips - 1.1,
            inside - 0.29,
            lips - 0.34,
            "#ecfbff",
            flat,
            2,
          );
          lamp(point(mid, inside - 1, lips - 0.63), 13, 0.57);
        }
      }
    }
    if (pavilion || club) {
      const y = tiers[1].y - 1.6;
      for (let k = -2; k <= 2; k++) {
        level(
          a + k * half * 0.46,
          tiers[1].front - 0.35,
          y - 2.55,
          0.36,
          5.5,
          0.65,
          "#d2dbea",
        );
      }
    }
    if (del && pavilion) {
      const r = tiers[2].front - 0.34;
      for (let j = 0; j < 9; j++) {
        const x = start + (half * (j + 0.5)) / 4.5;
        level(
          x,
          r + 1,
          height - 4.36,
          (r * half) / 4.5 - 0.15,
          2.2,
          2.2,
          j % 2 ? "#263c60" : "#466981",
        );
      }
      for (let j of [-1, 1])
        level(
          a + half * j,
          back - 2,
          height / 2 + 1,
          1.5,
          height + 1.6,
          5,
          "#aabad0",
        );
    }
  }
  // A freestanding screen behind the end stand, outside the sample seats.
  for (const b of big ? [0, 8] : del ? [0, 8] : [0, 7]) {
    const s = plans[b],
      h = s.height + 1.4,
      r = s.back;
    const a = s.a;
    level(a, r, h + 2.37, 15.7, 5.7, 0.83, "#102034");
    lettering(
      a,
      r - 0.97,
      h + 0.1,
      14.9,
      2.5,
      concert ? "SOLARA" : "IND    156 / 3",
      "#152042",
      "#e8fff6",
    );
    lettering(
      a,
      r - 0.97,
      h + 2.7,
      14.9,
      1.76,
      concert ? "AFTERGLOW TOUR" : "INDIA    v    AUSTRALIA",
      "#172d7b",
      "#e2efff",
    );
  }
  if (!big)
    for (const b of del ? [1.7, 6.3, 9.7, 14.3] : [2.5, 5.5, 9.5, 13.5]) {
      const a = b * STEP,
        r = del ? g.radius + 3 : g.radius + 4;
      const h = del ? 49 : 53;
      for (let side of [-1, 1]) {
        beam(
          point(a + side * 0.013, r + 1, 0),
          point(a + side * 0.006, r, h),
          0.49,
          "#adb8cb",
        );
        for (let i = 0; i < 9; i++)
          beam(
            point(a + side * 0.01, r, (h * i) / 9),
            point(a - side * 0.01, r, (h * (i + 1)) / 9),
            0.17,
            "#b3bdd4",
          );
      }
      const width = del ? 9.5 : 13;
      level(a, r, h, width, 6.7, 0.72, "#869bac");
      for (let j = 0; j < 6; j++) {
        const n = del ? 9 : 13;
        for (let k = 0; k < n; k++)
          panel(
            a + ((k - (n - 1) / 2) * 0.975) / r,
            r - 0.68,
            h + j - 2.93,
            0.81,
            0.77,
            "#f1ffff",
          );
      }
      lamp(point(a, r - 1.5, h), 37, 0.9);
      lamp(point(a, r - 1.6, h), 19, 1);
    }
  // Ground and context are independent of the exportable venue.
  const ground = new T.Mesh(
    new T.CircleGeometry(670, 150),
    new T.MeshBasicMaterial({ color: "#1b2941" }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.24;
  context.add(ground);
  const dome = new T.Mesh(
    new T.SphereGeometry(720, 60, 48),
    new T.MeshBasicMaterial({ map: sky(), side: T.BackSide, fog: false }),
  );
  context.add(dome);
  const rand = random(27),
    city = batch("Context", facade(207)),
    roofs = batch("City roofs");
  for (let i = 0; i < 220; i++) {
    const a = rand() * TAU;
    if (g.city === "Mumbai" && Math.sin(a) < -0.74) continue;
    const r = g.radius + 22 + rand() * 220;
    const w = (8 + rand() * 15) / r,
      y = (del ? 4 : 7) + Math.pow(rand(), 1.7) * (del ? 19 : big ? 27 : 72);
    band(a, a + w, r, 0, r, y, "#bbcbf4", city, 1);
    city.quad(
      point(a + w, r, 0),
      point(a + w, r + 12, 0),
      point(a + w, r + 12, y),
      point(a + w, r, y),
      "#5a6783",
    );
    roofs.quad(
      point(a, r, y),
      point(a + w, r, y),
      point(a + w, r + 12, y),
      point(a, r + 12, y),
      "#243758",
    );
  }
  city.build(context);
  roofs.build(context);
  flat.build(stadium);
  chairs.build(stadium);
  build(stadium);
  for (const item of textureBank.values()) item.build(stadium);
  return { root, stadium, blockSurfaces };
}
