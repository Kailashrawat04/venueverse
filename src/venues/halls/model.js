import * as T from "three";
import { texture, random, sky, glow } from "../cricket/surfaces.js";
import { createModel } from "../cricket/model.js";
import { grounds } from "../cricket/grounds.js";
import { cinemaRow, concertBank } from "./profiles.js";
import { stageGroup } from "../stage/export.js";
import { stageModel } from "../stage/rig.js";
const tau = Math.PI * 2,
  sides = [-1, 1];
const basic = (color, opts = {}) =>
  new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...opts });
function mesh(parent, geo, mat, name, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.name = name;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// Group repeated components into a few instanced meshes.
function builder(parent) {
  const batches = new Map(),
    obj = new T.Object3D(),
    up = new T.Vector3(0, 1, 0);
  function record(type, color) {
    if (!batches.has(type)) batches.set(type, []);
    obj.updateMatrix();
    batches.get(type).push([obj.matrix.clone(), new T.Color(color)]);
  }
  function box(x, y, z, w, h, d, col, rot = 0, type = "Architecture") {
    obj.position.set(x, y, z);
    obj.rotation.set(0, rot, 0);
    obj.scale.set(w, h, d);
    record(type, col);
  }
  function bar(v, w, t, color, type = "Lights") {
    const a = new T.Vector3(...v),
      b = new T.Vector3(...w),
      dir = b.clone().sub(a);
    obj.position.copy(a).lerp(b, 0.5);
    obj.scale.set(t, dir.length(), t);
    obj.quaternion.setFromUnitVectors(up, dir.normalize());
    record(type, color);
  }
  function flush() {
    for (const [type, set] of batches) {
      const mat =
        type === "Lights" ? basic("#ffffff") : new T.MeshLambertMaterial();
      const group = new T.InstancedMesh(new T.BoxGeometry(), mat, set.length);
      group.name = type;

      set.forEach(([m, c], i) => {
        group.setMatrixAt(i, m);
        group.setColorAt(i, c);
      });
      parent.add(group);
    }
  }
  return { box, bar, flush };
}
function picture(title, stage = false) {
  return texture(1200, 660, (c, w, h) => {
    const rand = random(199);
    const gr = c.createLinearGradient(0, 0, w, h);
    for (const [u, v] of [
      [0, "#071a47"],
      [0.42, "#423599"],
      [0.73, stage ? "#ec387e" : "#ea7a94"],
      [1, "#ffbe73"],
    ])
      gr.addColorStop(u, v);
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 770; i++) {
      c.fillStyle = "rgba(255,255,255," + rand() + ")";
      c.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1.5);
    }
    const orb = c.createRadialGradient(848, 202, 12, 805, 277, 283);
    orb.addColorStop(0, "#ffc67c");
    orb.addColorStop(0.7, "#ea698e");
    orb.addColorStop(1, "#533da0");
    c.fillStyle = orb;
    c.beginPath();
    c.arc(800, 289, 220, 0, tau);
    c.fill();
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = "rgba(255,229,224,.38)";
      c.lineWidth = i === 0 ? 5 : 1;
      c.beginPath();
      c.ellipse(800, 283, 495 + i * 9, 59 + i * 4, -0.29, 0, tau);
      c.stroke();
    }
    for (let j = 0; j < 4; j++) {
      c.fillStyle = ["#553a86", "#37295f", "#171638", "#080d21"][j];
      c.beginPath();
      c.moveTo(0, h);
      for (let i = 0; i <= w; i += 8)
        c.lineTo(
          i,
          462 +
            j * 47 +
            Math.sin(i * 0.011 + j) * 39 +
            Math.sin(i * 0.034 + j) * 13 -
            rand() * 13,
        );
      c.lineTo(w, h);
      c.fill();
    }
    c.fillStyle = "#fff7ff";
    c.shadowBlur = 19;
    c.shadowColor = "#14152e";
    c.font = "bold 80px sans-serif";
    c.fillText(title.toUpperCase(), 84, 323, 810);
    c.font = "bold 20px sans-serif";
    c.fillText(
      stage
        ? "A F T E R G L O W    /    L I V E"
        : "V E N U E V E R S E     /     C I N E M A",
      89,
      219,
    );
  });
}
function auditorium(g, title, model, roof) {
  const { box, flush } = builder(model),
    top = builder(roof);
  const { height: H, half: W, end: L, screen: S, screenH: h, sill, trim } = g;
  const deco = g.style === "deco",
    giant = g.style === "giant";
  const back = new T.Group();
  back.name = "Rear acoustic wall";
  roof.add(back);
  const rear = builder(back);
  rear.box(0, H / 2, L, 2 * W, H, 0.38, g.wall);
  for (let i = -4; i <= 4; i++)
    rear.box(i * 2.1, H * 0.69, L - 0.22, 1.85, 1, 0.2, "#0a101e");
  rear.box(0, H * 0.69, L - 0.39, 0.26, 0.13, 0.14, "#aaccff", 0, "Lights");
  rear.flush();
  box(0, -0.22, L / 2, 2 * W, 0.42, L + 2, "#201b2c");
  box(0, H / 2, -0.46, 2 * W + 0.4, H, 0.46, g.wall);
  box(0, sill + h / 2, -0.15, S + 0.69, h + 0.69, 0.35, "#040513");
  const panel = mesh(
    model,
    new T.PlaneGeometry(S, h),
    basic("#fff", { map: picture(title) }),
    "Projection screen",
    0,
    sill + h / 2,
    0.04,
  );
  panel.renderOrder = 1;
  box(0, 0.29, 1.08, S + 2, 0.58, 2.15, deco ? "#773931" : "#111421");
  box(0, 0.59, 2.14, S + 2, 0.055, 0.05, trim, 0, "Lights");
  for (const side of sides) {
    box(side * W, H / 2, L / 2, 0.33, H, L + 0.45, g.wall);
    for (let i = 0; i < 9; i++) {
      const span = L / 9,
        z = (i + 0.5) * span;
      box(
        side * (W - 0.21),
        H * 0.5,
        z,
        0.23,
        H * 0.86,
        span - 0.16,
        i % 2 ? g.wall : deco ? "#6c4237" : giant ? "#243451" : "#17233e",
      );
      for (let j = 0; j < (deco ? 6 : 3); j++) {
        const y = deco ? H * 0.48 : H * 0.71 + j * 0.14;
        box(
          side * (W - 0.37),
          y,
          z + (j - (deco ? 2.5 : 1)) * 0.18,
          0.07,
          deco ? 4.4 - Math.abs(j - 2.5) * 0.96 : 1.25,
          0.064,
          deco ? (j === 2 || j === 3 ? "#fff4b6" : trim) : trim,
          0,
          "Lights",
        );
      }
      if (i % 2 === 1) {
        const y = H * 0.64;
        box(
          side * (W - 0.65),
          y,
          z,
          0.52,
          1.32,
          0.89,
          "#090f1b",
          -0.22 * side,
          "Surround speakers",
        );
        for (let j = 0; j < 6; j++)
          box(
            side * (W - 0.93),
            y + 0.1 * j - 0.28,
            z,
            0.04,
            0.036,
            0.65,
            "#333946",
          );
      }
    }
    for (let j = 0; j < 4; j++) {
      box(
        side * (W - 0.46),
        H - 0.58 - j * 0.12,
        L / 2,
        0.14,
        0.061,
        L,
        trim,
        0,
        "Lights",
      );
    }
    const margin = W - S / 2;
    for (let i = 0; i < 18; i++) {
      box(
        side * (S / 2 + 0.18 + (i * (margin - 0.3)) / 18),
        H * 0.48,
        0.43 + Math.cos(i * 2) * 0.11,
        (margin - 0.23) / 18,
        H * 0.94,
        0.41,
        deco ? (i % 2 ? "#c02b41" : "#740f31") : i % 2 ? "#15213b" : "#263658",
        0,
        "Screen surround",
      );
    }
    box(side * (W - 1.04), 1.31, 5, 0.14, 2.6, 1.71, "#060a14");
    box(side * (W - 1.06), 2.84, 5, 0.19, 0.2, 0.68, "#59e4bf", 0, "Lights");
  }
  for (let i = 0; i < 4; i++)
    box(
      0,
      h + sill + 0.39 + i * 0.17,
      0.33,
      S + 0.47 + i * 0.46,
      0.064,
      0.19,
      i === 0 ? "#fff5d1" : trim,
      0,
      "Lights",
    );
  for (let i = 0; i < 9; i++) {
    const { z, y, balcony } = cinemaRow(g, i);
    const step = i >= 7 ? g.pitch + 0.36 : g.pitch;
    const front = z - step / 2;
    box(
      0,
      y / 2 - 0.04,
      z,
      W * 2 - 0.48,
      y + 0.08,
      step + 0.014,
      balcony ? "#492433" : "#2b2030",
      0,
      "Stepped seating",
    );
    box(
      0,
      y - 0.075,
      front - 0.02,
      W * 2 - 0.46,
      0.11,
      0.04,
      balcony ? "#f7a86a" : "#41394c",
    );
    if (balcony && i === 6) {
      box(0, y - 0.74, front, 2 * W - 0.42, 1.61, 0.26, "#804444");
      for (let j = 0; j < 4; j++)
        box(
          0,
          y - 0.42 - j * 0.28,
          front - 0.14,
          2 * W - 0.36,
          0.04,
          0.03,
          trim,
          0,
          "Lights",
        );
    }
    for (const side of sides) {
      for (const x of [g.width * 4 + 0.585, g.width * 8 + 1.75]) {
        box(side * x, y + 0.011, z, 0.95, 0.016, step, "#2d233e");
        box(
          side * x,
          y + 0.024,
          front + 0.03,
          0.83,
          0.026,
          0.038,
          trim,
          0,
          "Lights",
        );
      }
    }
  }
  top.box(0, H + 0.14, L / 2, 2 * W, 0.28, L, "#151121");
  for (let i = 0; i < 10; i++) {
    const d = L / 10,
      z = (i + 0.5) * d;
    top.box(0, H - 0.23, z, W * 2 - 0.8, 0.36, d - 0.23, g.wall);
    top.box(
      0,
      H - 0.43,
      z - d * 0.43,
      2 * W - 1,
      0.042,
      0.064,
      trim,
      0,
      "Lights",
    );
    for (const side of sides)
      for (let j = 0; j < 4; j++)
        top.box(
          side * (j + 0.6) * W * 0.2,
          H - 0.445,
          z,
          0.17,
          0.048,
          0.17,
          "#ffe4b2",
          0,
          "Lights",
        );
  }
  top.flush();
  flush();
}
function stageShow(g, id, model, context) {
  const poster = picture("Solara", true).image;
  const rig = stageGroup(stageModel(id, poster));
  rig.scale.setScalar(g.scale);
  rig.position.z = g.stageZ;
  model.add(rig);
  const accent = { arena: "#ff53ba", halo: "#68d5ff", festival: "#ffa644" }[id];
  const { box, bar, flush } = builder(model),
    indoor = g.style === "theatre",
    q = g.scale;
  const glowMap = glow();
  for (const side of sides) {
    for (let i = 0; i < 7; i++) {
      const x = side * (2 + i * 2.62) * q,
        y = 15 * q,
        z = g.stageZ - 5 * q;
      const start = new T.Vector3(x, y, z),
        end = new T.Vector3(
          x * 1.35,
          indoor ? 17 : 48,
          g.stageZ + q * (14 + 3 * i),
        );
      const dir = end.clone().sub(start);
      const beam = mesh(
        context,
        new T.CylinderGeometry(1.16 * q, 0.055 * q, dir.length(), 12, 1, true),
        basic(i % 2 ? accent : "#aa93ff", {
          transparent: true,
          opacity: 0.085,
          side: T.FrontSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
        "Light cone",
      );
      beam.position.copy(start).lerp(end, 0.5);
      beam.quaternion.setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      );
      const lamp = new T.Sprite(
        new T.SpriteMaterial({
          map: glowMap,
          color: i % 2 ? accent : "#bdf6ff",
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      lamp.position.copy(start);
      lamp.scale.setScalar(q * 3.7);
      context.add(lamp);
    }
  }
  const floorRadius = indoor ? 48 : 85;
  if (g.style !== "track") {
    const floor = mesh(
      model,
      new T.CircleGeometry(floorRadius, 100),
      basic("#191a2c"),
      "Event deck",
    );
    floor.rotation.x = -Math.PI / 2;
    floor.scale.y = indoor ? 1 : g.depth;
  }
  if (!indoor) {
    for (let i = -5; i <= 5; i++)
      for (let j = 0; j < 5; j++) {
        const z = g.stageZ + q * 17 + 8 * j;
        if (Math.abs(i) < 2 && j < 2) continue;
        box(i * 9, 0.08, z, 7.8, 0.12, 6.95, "#272c47");
        for (let k = -3; k <= 3; k++)
          box(
            i * 9,
            0.47,
            z + k * 0.87,
            7.74,
            0.73,
            0.3,
            k % 2 ? "#49415d" : "#3b384e",
            0,
            "Floor audience banks",
          );
      }
    for (const side of sides)
      bar(
        [side * 15, 0.11, g.stageZ + 12],
        [side * 15, 0.11, 50],
        0.09,
        accent,
      );
    const skyDome = mesh(
      context,
      new T.SphereGeometry(660, 52, 30),
      basic("#ffffff", { map: sky(), side: T.BackSide, fog: false }),
      "Evening sky",
    );
    skyDome.visible = g.style !== "ring";
  }
  flush();
}
function grandOrTrack(g, model, roof, root, blockSurfaces) {
  const small = g.style === "theatre",
    { box, bar, flush } = builder(model);
  const p = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r * g.depth];
  const facet = (a, b, r, y, R, Y, col) => {
    const pts = [p(a, r, y), p(b, r, y), p(b, R, Y), p(a, R, Y)];
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts.flat(), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    return geo;
  };
  for (let i = 0; i < 16; i++) {
    const active = i < 6 || i > 10;
    if (small && !active) continue;
    for (let t = 0; t < 2; t++) {
      const { a, step, base, rise, front, rows, first } = concertBank(g, i, t),
        half = g.step * 0.485;
      const rear = front + rows * step,
        high = base + rows * rise;
      const col = small
        ? t
          ? "#793642"
          : "#472039"
        : t
          ? "#304782"
          : "#153c66";
      for (let j = 0; j < rows; j++) {
        const r = front + j * step,
          h = base + j * rise;

        const tangent = Math.atan2(g.depth * Math.sin(a), Math.cos(a));

        const divisions = small ? 4 : 10;
        for (let n = 0; n < divisions; n++) {
          const angle = a + ((n + 0.5) / divisions - 0.5) * half * 2;
          const w =
            2 *
            (r + step) *
            Math.sin(half / divisions) *
            Math.hypot(Math.cos(angle), g.depth * Math.sin(angle));
          box(
            ...p(angle, r + step * 0.5, h - 0.27),
            w + 0.06,
            0.52,
            step * g.depth + 0.045,
            j % 2 ? col : small ? "#63394a" : "#405b89",
            Math.atan2(g.depth * Math.sin(angle), Math.cos(angle)),
            "Raked terraces",
          );
          if (
            !small &&
            (!active ||
              j < first ||
              j >= first + 6 ||
              Math.abs(angle - a) * r > 5)
          )
            box(
              ...p(angle, r + 0.48, h + 0.32),
              w - 0.21,
              0.54,
              0.38,
              (j + i) % 5 ? "#377bb2" : "#91b9d3",
              Math.atan2(g.depth * Math.sin(angle), Math.cos(angle)),
              "Seating banks",
            );
        }
        for (const sign of sides)
          box(
            ...p(a + sign * half, r + 0.43, h + 0.021),
            small ? 0.36 : 0.83,
            0.04,
            0.08,
            small ? "#ffbb64" : "#b0e5ff",
            tangent,
            "Lights",
          );
      }
      for (let n = 0; n < 8; n++) {
        const u = a - half + (n * half) / 4,
          v = u + half / 4;
        const x = p(u, front, base),
          y = p(v, front, base);
        bar(x, y, small ? 0.13 : 0.3, small ? "#ffbb62" : "#68dbff");
        for (let j = 0; j < 4; j++)
          bar(
            p(u, front, base - 0.27 - j * 0.4),
            p(v, front, base - 0.27 - j * 0.4),
            0.42,
            small ? "#744435" : "#243052",
            "Fascias",
          );
      }
      if (active) {
        const hit = mesh(
          root,
          facet(a - half, a + half, front, base + 0.96, rear, high + 0.96),
          basic("#ba8fff", { transparent: true, depthWrite: false }),
          "Section",
        );
        hit.userData.block = String(100 * (t + 1) + i + 1);
        hit.visible = false;
        blockSurfaces.push(hit);
      }
    }
  }
  if (small) {
    // Fixed orchestra seating and access aisles in front of the two sample tiers.
    for (let row = 0; row < 17; row++) {
      const r = 11 + row * 0.99;
      const n = Math.floor((r * 0.94) / 0.59);
      for (let i = -n; i <= n; i++) {
        const a = (i * 0.59) / r;
        if (
          Math.abs(Math.abs(a) - 0.41) < 0.064 ||
          Math.abs(Math.abs(a) - 0.83) < 0.04
        )
          continue;
        box(
          ...p(a, r, 0.21 + row * 0.018),
          0.51,
          0.43,
          0.51,
          "#562130",
          a,
          "Orchestra seating",
        );
        box(
          ...p(a, r + 0.18, 0.63 + row * 0.018),
          0.53,
          0.54,
          0.146,
          (i + row) % 3 ? "#ac334b" : "#8e2641",
          a,
          "Orchestra seating",
        );
      }
      for (const sign of sides)
        box(
          ...p(sign * 0.42, r, 0.025),
          0.53,
          0.046,
          0.088,
          "#fcbe6b",
          sign * 0.42,
          "Lights",
        );
    }
    const top = builder(roof);
    top.box(0, 20.3, 13, 93, 0.52, 65, "#231424");
    for (let i = 0; i < 17; i++) {
      const a = (i * tau) / 17;
      const flower = mesh(
        roof,
        new T.SphereGeometry(1, 18, 10),
        basic(i % 2 ? "#ffbb71" : "#fff1b8"),
        "Lotus panel",
        Math.sin(a) * 10,
        19.8,
        13 + Math.cos(a) * 10,
      );
      flower.scale.set(1.57, 0.34, 7.3);
      flower.rotation.y = a;
      for (let j = 0; j < 14; j++)
        top.box(
          ...[
            Math.sin(a) * (4 + j * 0.89),
            19.39,
            13 + Math.cos(a) * (4 + j * 0.89),
          ],
          0.12,
          0.16,
          0.12,
          "#fff3cd",
          0,
          "Lights",
        );
    }
    for (let i = -21; i <= 21; i++) {
      const a = i * 0.075;
      top.box(
        ...p(a, 43, 9.9),
        3.4,
        20.5,
        0.61,
        i % 2 ? "#824337" : "#563038",
        a,
      );
      top.box(...p(a, 42.66, 13.8), 0.1, 8.7, 0.16, "#ffbd79", a, "Lights");
      if (Math.abs(i) % 3 === 0)
        top.box(...p(a, 42.25, 11.8), 1.86, 2.08, 0.9, "#281c32", a, "Boxes");
    }
    top.flush();
    for (const side of sides) {
      for (let i = 0; i < 18; i++) {
        box(
          side * (12.4 + i * 1.8),
          9.7,
          -7.1 + Math.cos(i) * 0.26,
          1.97,
          19.8,
          0.76,
          i % 2 ? "#7d2c35" : "#612037",
        );
        box(
          side * (12.4 + i * 1.8),
          10.1,
          -6.58,
          0.11,
          18.7,
          0.08,
          "#ffc26a",
          0,
          "Lights",
        );
      }
      for (let i = 0; i < 3; i++)
        box(
          side * (11.4 + i * 0.4),
          6.2,
          -4.77,
          0.21,
          12.4,
          0.6,
          "#ffb464",
          0,
          "Lights",
        );
    }
    box(0, 9.8, -8.25, 93, 20, 0.52, "#411f2d");
    box(0, 15.8, -5, 26, 7.4, 1, "#713128");
    for (let i = 0; i < 5; i++)
      box(0, 12.12 + i * 0.38, -4.32, 25, 0.084, 0.23, "#ffca82", 0, "Lights");
  } else {
    const shell = builder(roof);
    for (let i = 0; i < 88; i++) {
      const a = (i * tau) / 88,
        b = ((i + 1) * tau) / 88;
      const h = 37 + 3 * Math.cos(a * 2);
      mesh(
        roof,
        facet(a, b, 95, h, 131, h + 4),
        basic(i % 2 ? "#b5c1e2" : "#e2eafc"),
        "Tensile membrane",
      );
      shell.bar(p(a, 95, h), p(a, 131, h + 4), 0.26, "#596d8c", "Ribs");
      shell.bar(p(a, 95, h - 0.22), p(b, 95, h - 0.22), 0.37, "#effaff");
      box(...p(a, 129, 22), 0.82, 46, 0.78, "#a6b7cc", a);
      box(...p(a, 127, 12), 10.6, 24, 0.92, "#243457", a);
    }
    shell.flush();
    const track = texture(1024, 1024, (c, w, h) => {
      c.fillStyle = "#272e45";
      c.fillRect(0, 0, w, h);
      for (let j = 0; j <= 9; j++) {
        c.strokeStyle = j === 0 ? "#a44943" : "#d48875";
        c.lineWidth = j === 0 ? 68 : 1.5;
        c.beginPath();
        c.roundRect(
          240 + (j - 4) * 7,
          60 + (j - 4) * 6,
          544 - (j - 4) * 14,
          904 - (j - 4) * 12,
          245,
        );
        c.stroke();
      }
    });
    const carpet = mesh(
      model,
      new T.PlaneGeometry(164, 210),
      basic("#fff", { map: track }),
      "Running track",
      0,
      -0.03,
      0,
    );
    carpet.rotation.x = -Math.PI / 2;
  }
  flush();
}
export function createHall(g, id, title) {
  const ring = g.style === "ring";
  const base = ring
    ? createModel(grounds.Ahmedabad, true)
    : { root: new T.Group(), stadium: new T.Group(), blockSurfaces: [] };
  const { root, stadium, blockSurfaces } = base,
    context = new T.Group(),
    roof = new T.Group();
  roof.name = "Overhead details";
  root.add(context);
  if (!ring) root.add(stadium);
  stadium.add(roof);
  stadium.name =
    g.name + " · " + (g.kind === "cinema" ? "Cinema" : id + " concert");
  if (g.kind === "cinema") auditorium(g, title, stadium, roof);
  else {
    stageShow(g, id, stadium, context);
    if (!ring) grandOrTrack(g, stadium, roof, root, blockSurfaces);
    else
      for (const obj of blockSurfaces)
        if (
          ![...Array(16)].some(
            (_, b) =>
              (b < 6 || b > 10) && Number(obj.userData.block) % 100 === b + 1,
          )
        )
          obj.userData.block = "";
  }
  return { ...base, roof };
}
