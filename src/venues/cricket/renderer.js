import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { blockView, focalPoint } from "../halls/profiles.js";
import { createHall } from "../halls/model.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createModel } from "./model.js";
import { eye, cameraAt, STEP } from "./grounds.js";
const v = (p) => new T.Vector3(...p);
const limit = T.MathUtils.clamp;
function seatsFor(layout, g) {
  const cinema = g.kind === "cinema";
  const box = (w, h, d, x, y, z, tilt = 0) =>
    new T.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
  const back = new T.Shape();
  back.moveTo(-0.228, 0.35);
  back.lineTo(-0.23, 0.748);
  back.quadraticCurveTo(-0.24, 0.888, -0.122, 0.9);
  back.lineTo(0.122, 0.9);
  back.quadraticCurveTo(0.235, 0.9, 0.23, 0.76);
  back.lineTo(0.228, 0.35);
  back.closePath();
  const shell = new T.ExtrudeGeometry(back, {
    depth: 0.047,
    steps: 1,
    bevelThickness: 0.012,
    bevelSize: 0.011,
    bevelSegments: 1,
    curveSegments: 3,
  })
    .rotateX(0.11)
    .translate(0, 0, 0.145);
  const make = (parts, material) => {
    const geo = mergeGeometries(
      parts.map((x) => (x.index ? x.toNonIndexed() : x)),
    );
    const obj = new T.InstancedMesh(geo, material, layout.length);
    const dummy = new T.Object3D();
    layout.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.angle, 0);
      if (cinema) dummy.scale.set(g.width, 1, 1);
      dummy.updateMatrix();
      obj.setMatrixAt(i, dummy.matrix);
    });
    obj.computeBoundingSphere();
    return obj;
  };
  const pad = (w, h, d, y, z, t = 0) =>
    new RoundedBoxGeometry(w, h, d, 2, 0.065).rotateX(t).translate(0, y, z);
  const seat = make(
    cinema
      ? [
          pad(0.84, 0.84, 0.19, 0.72, 0.25, 0.095),
          pad(0.79, 0.19, 0.69, 0.42, -0.076),
          pad(0.68, 0.235, 0.17, 1.025, 0.15, 0.095),
        ]
      : [shell, box(0.47, 0.088, 0.452, 0, 0.405, -0.025, 0.055)],
    new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.04 }),
  );
  const support = make(
    cinema
      ? [
          box(0.77, 0.35, 0.67, 0, 0.184, 0),
          ...[-1, 1].map((sign) =>
            box(0.095, 0.29, 0.81, sign * 0.443, 0.48, 0),
          ),
        ]
      : [
          box(0.12, 0.4, 0.13, 0, 0.19, 0.11),
          box(0.34, 0.04, 0.23, 0, 0.03, 0.11),
          box(0.042, 0.055, 0.34, 0.259, 0.592, 0.005),
          box(0.042, 0.21, 0.052, 0.259, 0.492, 0.13),
        ],
    new T.MeshLambertMaterial({ color: "#2a3342" }),
  );
  seat.name = "Individual sample seats";
  support.name = "Pedestals and arm rests";
  const targets = make(
    cinema
      ? [box(0.97, 1.06, 0.75, 0, 0.55, 0)]
      : [box(0.551, 0.922, 0.61, 0, 0.47, 0.015)],
    new T.MeshBasicMaterial(),
  );
  targets.visible = false;
  // Keep the full chair geometry in the GLB. The live overview only needs two
  // faces per distant chair. Reuse the detailed mesh for the active block.
  const far = make(
    [
      new T.PlaneGeometry(0.46, 0.52).rotateX(0.11).translate(0, 0.62, 0.21),
      new T.PlaneGeometry(0.47, 0.452)
        .rotateX(-Math.PI / 2 + 0.055)
        .translate(0, 0.45, -0.025),
    ],
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  );
  const close = [seat, support].map((src) => {
    const mesh = new T.InstancedMesh(src.geometry, src.material, 72);
    mesh.frustumCulled = false;
    mesh.count = 0;
    src.visible = false;
    return mesh;
  });
  return { seat, support, targets, far, close };
}
export function launch(
  canvas,
  g,
  layout,
  handlers,
  stage = "arena",
  title = "Beyond Orbit",
) {
  const cinema = g.kind === "cinema",
    concert = g.kind === "concert",
    theatre = g.style === "theatre",
    startAngle = cinema ? 0.19 : theatre ? 0.12 : 0.42;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.55));
  const camera = new T.PerspectiveCamera(52, 1, 0.07, 1400);
  const scene = new T.Scene();
  const { root, stadium, blockSurfaces, roof } = g.kind
    ? createHall(g, stage, title)
    : createModel(g);
  const { seat, support, targets, far, close } = seatsFor(layout, g);
  const hemi = new T.HemisphereLight(0xe1edff, 0xa5b4d8, 1.97);
  const sun = new T.DirectionalLight(0xffedd5, 1.94);
  sun.position.set(40, 91, 23);
  stadium.add(seat, support);
  scene.add(hemi, sun, root, targets, far, ...close);
  if (cinema) {
    far.visible = false;
    seat.visible = support.visible = true;
  }
  if (cinema || theatre) {
    hemi.intensity = 1.78;
    sun.intensity = 1.46;
  }
  const transform = new T.Matrix4(),
    hidden = new T.Matrix4().makeScale(0, 0, 0);
  let detailBlock = null;
  scene.background = new T.Color(g.kind ? "#0e1121" : "#101d32");
  scene.fog = new T.FogExp2(0x25304d, 0.00168);
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const color = new T.Color(),
    original = g.city === "Ahmedabad" ? "#fc762c" : "#3280cb";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let state = { mode: "bowl", blocked: new Set(), chosen: [] },
    frame = 0,
    animation = null,
    hover = null,
    alive = true,
    azimuth = startAngle,
    polar = 0.83,
    zoom = 1,
    pan = 0,
    tilt = 0,
    active = null,
    disposed = false,
    dragged = false;
  function paint() {
    for (const obj of blockSurfaces) {
      const lit =
        state.mode === "bowl" &&
        obj.userData.block === (hover?.number || state.highlight);
      obj.visible = !!lit;
      obj.material.opacity = lit ? 0.56 : 0;
      obj.material.color.set("#b48aff");
    }
    if (cinema) {
      layout.forEach((s, i) => {
        const tint = state.blocked.has(s.id)
          ? "#343441"
          : state.chosen.includes(s.id)
            ? "#b288fc"
            : hover?.id === s.id || state.highlight === s.id
              ? "#87fbe0"
              : g.seats;
        seat.setColorAt(i, color.set(tint));
      });
      seat.instanceColor.needsUpdate = true;
      schedule();
      return;
    }
    const current = state.block?.number;
    const moved = detailBlock !== current;
    let j = 0;
    layout.forEach((s, i) => {
      let tint =
        g.city === "Ahmedabad" && s.t && s.b % 2 === 0 ? "#274888" : original;
      if (concert) tint = bigColor(g, s);
      if (state.chosen.includes(s.id)) tint = "#c394ff";
      else if (state.mode === "block" && s.block === current) {
        tint = state.blocked.has(s.id)
          ? "#394252"
          : s.id === hover?.id
            ? "#ffde78"
            : "#61ebcd";
      }
      if (moved) {
        seat.getMatrixAt(i, transform);
        far.setMatrixAt(i, s.block === current ? hidden : transform);
        if (s.block === current)
          for (const mesh of close) mesh.setMatrixAt(j, transform);
      }
      far.setColorAt(i, color.set(tint));
      if (s.block === current) close[0].setColorAt(j++, color);
    });
    if (moved) {
      detailBlock = current;
      far.instanceMatrix.needsUpdate = true;
      for (const mesh of close) {
        mesh.count = j;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (j) close[0].instanceColor.needsUpdate = true;
    far.instanceColor.needsUpdate = true;
    schedule();
  }
  function schedule() {
    if (alive && !frame) frame = requestAnimationFrame(draw);
  }
  const up = new T.Vector3(0, 1, 0);
  function pose() {
    let pos, look, fov;
    const aspect = camera.aspect;
    if (state.mode === "bowl" && (cinema || theatre)) {
      const centre = cinema ? g.end * 0.46 : 18;
      const radius = (cinema ? g.end * 1.19 : 68) * Math.max(1, 1.14 / aspect);
      const a = limit(azimuth, -0.94, 0.94);
      const el = limit(polar, 0.58, 1.49);
      look = [0, cinema ? g.height * 0.26 : 4, centre];
      pos = [
        Math.sin(a) * radius * Math.cos(el),
        look[1] + Math.sin(el) * radius,
        centre + Math.cos(a) * radius * Math.cos(el),
      ];
      fov = cinema ? limit(65 / aspect, 51, 66) : limit(81 / aspect, 46, 72);
    } else if (state.mode === "bowl") {
      const r = g.radius;
      const distance =
        r * (aspect < 1.2 ? 2.55 : 2.23) * (g.style === "track" ? 1.21 : 1);
      pos = [
        Math.sin(azimuth) * distance * Math.cos(polar),
        Math.sin(polar) * distance + 9,
        Math.cos(azimuth) * distance * Math.cos(polar),
      ];
      look = [0, 0, 0];
      fov =
        aspect < 1.2 ? limit(54 / aspect, 52, 82) : limit(86 / aspect, 50, 61);
    } else if (state.mode === "block") {
      const k = concert ? blockView(g, state.block) : cameraAt(g, state.block);
      pos = k.pos;
      look = k.look;
      fov = limit(52 / aspect, 37, 76);
    } else {
      const s = state.place;
      pos = eye(s);
      look = focalPoint(g);
      // Preserve perspective between the front and back rows at the same zoom.
      fov = cinema
        ? limit(81 / aspect, 54, 89)
        : concert
          ? limit(70 / aspect, 46, 80)
          : aspect < 1
            ? 78
            : 62;
    }
    const origin = v(pos),
      aim = v(look),
      quat = new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().lookAt(origin, aim, up),
      );
    if (state.mode === "eye") {
      quat.premultiply(new T.Quaternion().setFromAxisAngle(up, pan));
      quat.multiply(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), tilt),
      );
    }
    return { origin, quat, fov: limit(fov * zoom, 22, 92) };
  }
  function setPose(p) {
    camera.position.copy(p.origin);
    camera.quaternion.copy(p.quat);
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
  }
  function go(animate = true) {
    const to = pose();
    if (!animate || reduced.matches || !active) {
      animation = null;
      setPose(to);
      active = true;
      canvas.dataset.motion = "idle";
    } else {
      const d = camera.position.distanceTo(to.origin);
      const arc = Math.min(d * 0.32, 38);
      const mid = camera.position.clone().lerp(to.origin, 0.5);
      if (state.mode === "block" && d > 38) {
        // Approach from the open side of the stands without intersecting a canopy.
        mid.x *= 0.39;
        mid.z *= 0.39;
      }
      mid.y += arc;
      animation = {
        start: performance.now(),
        duration: limit(540 + Math.sqrt(d) * 62, 480, 1510),
        from: camera.position.clone(),
        fromQ: camera.quaternion.clone(),
        fov: camera.fov,
        to,
        mid,
      };
      canvas.dataset.motion = "moving";
    }
    schedule();
  }
  function draw(now) {
    frame = 0;
    if (animation) {
      const a = animation,
        t = limit((now - a.start) / a.duration, 0, 1),
        u = t * t * t * (t * (t * 6 - 15) + 10);
      camera.position
        .copy(a.from)
        .multiplyScalar((1 - u) ** 2)
        .addScaledVector(a.mid, 2 * u * (1 - u))
        .addScaledVector(a.to.origin, u * u);
      camera.quaternion.slerpQuaternions(a.fromQ, a.to.quat, u);
      camera.fov = T.MathUtils.lerp(a.fov, a.to.fov, u);
      camera.updateProjectionMatrix();
      if (t < 1) schedule();
      else {
        animation = null;
        canvas.dataset.motion = "idle";
      }
    }
    if (roof)
      roof.visible =
        g.style === "track" || (state.mode === "eye" && !animation);
    renderer.render(scene, camera);
    canvas.dataset.rendered = state.mode;
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (w <= 0 || h <= 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    go(false);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  function hit(e) {
    if (animation || state.mode === "eye") return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    if (cinema) {
      const h = ray.intersectObject(targets, false)[0];
      return h ? layout[h.instanceId] : null;
    }
    if (state.mode === "bowl") {
      const touch = ray.intersectObjects(blockSurfaces, false)[0];
      return touch
        ? state.blocks?.find((b) => b.number === touch.object.userData.block)
        : null;
    }
    // Limit interactive targets to the visible sample on the current tier.
    const hits = ray.intersectObject(targets, false);
    for (const h of hits) {
      const s = layout[h.instanceId];
      if (s.block === state.block.number)
        return state.block.seats.find((item) => item.id === s.id);
    }
    return null;
  }
  function highlight(obj, ev) {
    const same = hover === obj;
    hover = obj;
    canvas.style.cursor = obj
      ? obj.id && state.blocked.has(obj.id)
        ? "not-allowed"
        : "pointer"
      : state.mode === "block"
        ? "default"
        : "grab";
    if (!same) paint();
    if (!obj) {
      handlers.hover(null);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    handlers.hover({
      item: obj,
      x: limit(ev.clientX - rect.left, 99, rect.width - 99),
      y: limit(ev.clientY - rect.top - 14, 82, rect.height - 12),
    });
  }
  let drag = null;
  function down(e) {
    if (!e.isPrimary || e.button !== 0 || animation) return;
    drag = { x: e.clientX, y: e.clientY, azimuth, polar, pan, tilt };
    dragged = false;
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!e.isPrimary) return;
    if (drag) {
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      if (!dragged && Math.abs(x) + Math.abs(y) < 5) return;
      dragged = true;
      if (hover) highlight(null);
      canvas.style.cursor = "grabbing";
      if (state.mode === "bowl") {
        azimuth = drag.azimuth - x * 0.006;
        if (cinema || theatre) azimuth = limit(azimuth, -0.94, 0.94);
        polar = limit(drag.polar + y * 0.005, 0.43, 1.5);
      } else if (state.mode === "eye") {
        pan = drag.pan + x * 0.005;
        tilt = limit(drag.tilt + y * 0.004, -0.83, 0.89);
      }
      go(false);
    } else if (e.pointerType !== "touch") highlight(hit(e), e);
  }
  function release(e) {
    if (!drag || !e.isPrimary) return;
    drag = null;
    if (!dragged && e.type === "pointerup") {
      const item = hit(e);
      if (item) handlers.pick(item);
    }
    highlight(null);
  }
  const listeners = {
    pointerdown: down,
    pointermove: move,
    pointerup: release,
    pointercancel: release,
    pointerleave: () => {
      if (!drag) highlight(null);
    },
    webglcontextlost: (e) => {
      e.preventDefault();
      handlers.lost();
    },
  };
  for (const [type, func] of Object.entries(listeners))
    canvas.addEventListener(type, func);
  resize();
  paint();
  return {
    update(next) {
      const change =
        next.mode !== state.mode ||
        state.block?.number !== next.block?.number ||
        state.place?.id !== next.place?.id;
      const redraw =
        change ||
        state.highlight !== next.highlight ||
        (cinema &&
          layout.some(
            (s) => state.blocked.has(s.id) !== next.blocked.has(s.id),
          )) ||
        state.chosen.join() !== next.chosen.join() ||
        (next.mode === "block" &&
          next.block.seats.some(
            (s) => state.blocked.has(s.id) !== next.blocked.has(s.id),
          ));
      state = next;
      if (!redraw) return;
      if (change) {
        zoom = 1;
        pan = 0;
        tilt = 0;
        hover = null;
        handlers.hover(null);
        go();
      }
      paint();
    },
    command(op) {
      if (op === "reset") {
        pan = tilt = 0;
        azimuth = startAngle;
        polar = 0.83;
        zoom = 1;
      }
      if (op === "in" || op === "out")
        zoom = limit(zoom * (op === "in" ? 0.86 : 1.16), 0.56, 1.42);
      if (op === "left" || op === "right") {
        const d = op === "left" ? 1 : -1;
        if (state.mode === "eye") pan += d * 0.36;
        else azimuth += d * STEP;
      }
      if (op === "up" || op === "down") {
        let d = op === "up" ? 1 : -1;
        if (state.mode === "eye") tilt = limit(tilt + 0.16 * d, -0.83, 0.89);
        else polar = limit(polar + 0.16 * d, 0.43, 1.5);
      }
      go(true);
    },
    async exportModel() {
      const { GLTFExporter } = await import(
        "three/examples/jsm/exporters/GLTFExporter.js"
      );
      const baked = stadium.clone(true);
      // Use the glTF metallic/roughness model for the simpler live Lambert materials.
      baked.traverse((n) => {
        if (n.material?.isMeshLambertMaterial)
          n.material = new T.MeshStandardMaterial({
            color: n.material.color,
            roughness: 1,
            metalness: 0,
          });
      });
      baked.userData = {
        source: "VenueVerse · independent architectural study",
        units: "metres",
        accuracy:
          "Estimated stand geometry and sample seat IDs. Not an official survey.",
      };
      const copy = baked.getObjectByName(seat.name);
      if (roof) baked.getObjectByName(roof.name).visible = true;
      copy.visible = true;
      baked.getObjectByName(support.name).visible = true;
      layout.forEach((s, i) => copy.setColorAt(i, color.set(bigColor(g, s))));
      const bytes = await new GLTFExporter().parseAsync(baked, {
        binary: true,
        onlyVisible: true,
        maxTextureSize: 2048,
      });
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "model/gltf-binary" }),
      );
      const link = document.createElement("a");
      link.download =
        g.short.replaceAll(" ", "-") +
        (concert ? "-" + stage : "") +
        "-study.glb";
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      alive = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
      for (const [type, func] of Object.entries(listeners))
        canvas.removeEventListener(type, func);
      const seen = new Set();
      scene.traverse((node) => {
        if (node.isInstancedMesh) node.dispose();
        if (node.geometry) seen.add(node.geometry);
        if (node.material) {
          seen.add(node.material);
          if (node.material.map) seen.add(node.material.map);
        }
      });
      for (const res of seen) res.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
function bigColor(g, s) {
  if (g.seats && g.style !== "ring") return g.seats;
  return g.city === "Ahmedabad"
    ? s.t && s.b % 2 === 0
      ? "#274888"
      : "#fc762c"
    : "#3280cb";
}
