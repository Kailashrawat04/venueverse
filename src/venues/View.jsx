import React, { useRef, useEffect, useState } from "react";
import { PerspectiveCamera, Vector3 } from "three";
import { art } from "../data/catalog.js";
import { sections } from "../data/layout.js";
import { RotateCcw, Minus, Plus } from "lucide-react";

// Use the Three.js camera for projection even on devices with WebGL disabled.
export function renderView(canvas, seat, event, artwork, pan, zoom) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const concert = event.kind === "concert";
  const eye = [seat.x, seat.y + 1.28, seat.z],
    target = concert ? [0, 5, -21] : [0, 0, 0];
  const camera = new PerspectiveCamera(1, w / h, 0.04, 500);
  const vec = new Vector3();
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.rotateY(pan[0]);
  camera.rotateX(pan[1]);
  camera.fov =
    (2 *
      Math.atan(Math.tan((90 * Math.PI) / 360) / Math.min(2.16, w / h) / zoom) *
      180) /
    Math.PI;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const project = (x, y, z) => {
    vec.set(x, y, z).project(camera);
    return [((vec.x + 1) * w) / 2, ((1 - vec.y) * h) / 2, vec.z];
  };
  const gradient = (...args) => {
    const colors = args.pop(),
      g = c.createLinearGradient(...args);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  };
  function line(points, col, weight = 1, fill = false, blur = 0) {
    if (points.some((p) => p[2] > 1 || !isFinite(p[0]))) return;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.shadowBlur = blur;
    c.shadowColor = typeof col === "string" ? col : "#c699ff";
    if (fill) {
      c.closePath();
      c.fillStyle = col;
      c.fill();
    } else {
      c.strokeStyle = col;
      c.lineWidth = weight;
      c.stroke();
    }
    c.shadowBlur = 0;
  }
  function glow(x, y, size, color) {
    if (!isFinite(x + y + size)) return;
    const g = c.createRadialGradient(x, y, 0, x, y, size);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
  function dot(p, r, col) {
    if (p[2] > 1) return;
    c.fillStyle = col;
    c.beginPath();
    c.arc(p[0], p[1], r, 0, Math.PI * 2);
    c.fill();
  }
  function poster(x, y, z, width, height) {
    const at = (u, v) =>
      project(x + (u - 0.5) * width, y + (0.5 - v) * height, z);
    const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    line(corners, "#cc9dfb", 1, true, h * 0.15);
    if (!artwork?.naturalWidth || corners.some((p) => p[2] > 1)) return;
    const iw = artwork.naturalWidth,
      ih = artwork.naturalHeight;
    const crop = Math.min(iw, (ih * width) / height);
    // Vertical strips preserve the perspective of the projection from an outside aisle.
    c.save();
    c.beginPath();
    for (const [x, y] of corners) c.lineTo(x, y);
    c.closePath();
    c.clip();
    const n = Math.max(90, Math.min(500, Math.floor(w / 2.6)));
    for (let i = 0; i < n; i++) {
      const p = at(i / n, 0),
        q = at((i + 1) / n, 0),
        r = at(i / n, 1);
      c.setTransform(
        q[0] - p[0],
        q[1] - p[1],
        r[0] - p[0],
        r[1] - p[1],
        p[0],
        p[1],
      );
      c.drawImage(
        artwork,
        (iw - crop) * 0.67 + (crop * i) / n,
        0,
        crop / n,
        ih,
        0,
        0,
        1.65,
        1,
      );
    }
    c.restore();
  }
  c.fillStyle = gradient(0, 0, 0, h, ["#050818", "#333355", "#060515"]);
  c.fillRect(0, 0, w, h);
  {
    const points = (radius, y) =>
      Array.from({ length: 121 }, (_, i) =>
        project(
          Math.sin((i * Math.PI) / 60) * radius * 1.23,
          y,
          Math.cos((i * Math.PI) / 60) * radius,
        ),
      );
    function ring(radius, y, col, width) {
      let run = [];
      for (const p of points(radius, y)) {
        if (p[2] < 1) run.push(p);
        else {
          if (run.length > 1) line(run, col, width);
          run = [];
        }
      }
      if (run.length > 1) line(run, col, width);
    }
    c.fillStyle = concert ? "#211432" : "#2f823e";
    c.fillRect(0, h * 0.46, w, h);
    for (let r = 8; r < 36; r += 0.3)
      ring(
        r,
        0,
        concert ? "#221432" : Math.floor(r / 3) % 2 ? "#358b46" : "#398e4a",
        h * 0.018,
      );
    if (!concert) {
      ring(30, 0.04, "#ffffff", 2);
      ring(17, 0.05, "#ffffffaa", 1);
      line(
        [
          [-2, -11],
          [-2, 11],
          [2, 11],
          [2, -11],
        ].map(([x, z]) => project(x, 0.07, z)),
        "#e2ba7e",
        1,
        true,
      );
      for (const z of [-9, 9]) {
        line([project(-2, 0.11, z), project(2, 0.11, z)], "white", 2);
        for (let i = -1; i < 2; i++)
          line(
            [project(i * 0.19, 0, z), project(i * 0.19, 0.96, z)],
            "#f4f0df",
            2,
          );
      }
    }
    for (let r = 0; r < 16; r++)
      ring(
        34 + r * 1.15,
        2 + r * 0.84,
        r === 7 ? "#a3abff" : "#161026",
        h * 0.038,
      );
    if (concert) {
      for (let i = 0; i < 1500; i++) {
        const x = Math.sin(i * 128.17) * 23,
          z = 3 + Math.cos(i * 71.12) * 19;
        const p = project(x, 1.5 + Math.sin(i) * 0.34, z);
        dot(p, w * 0.0037, i % 8 === 0 ? "#cf86ff" : "#100825");
      }
    }
    const audience = sections(event.kind)
      .flatMap((b) => b.seats)
      .sort(
        (a, b) =>
          Math.hypot(b.x - seat.x, b.z - seat.z) -
          Math.hypot(a.x - seat.x, a.z - seat.z),
      );
    for (const s of audience) {
      const d = Math.hypot(s.x - seat.x, s.z - seat.z);
      if (d < 1.2) continue;
      const p = project(s.x, s.y + 0.9, s.z);
      if (p[2] > 1 || p[0] < -100 || p[0] > w + 100) continue;
      dot(
        p,
        (w * 0.19) / d,
        ["#8670c9", "#454ea4", "#241c50", "#353060", "#f5e5bb", "#383275"][
          (s.r * 7 + s.c) % 6
        ],
      );
    }
    ring(53, 16, "#a99bc6", 3);
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5,
        x = Math.sin(a) * 58,
        z = Math.cos(a) * 47,
        p = project(x, 20, z);
      if (p[2] > 1) continue;
      line([project(x, 14, z), p], "#858296", 2);
      glow(p[0], p[1], w * 0.09, "#abbfffaa");
      dot(p, w * 0.009, "#fff");
    }
    if (concert) {
      for (let i = -3; i <= 3; i++) {
        line(
          [
            project(i * 4, 3, -22),
            project(i * 8, 27, -26),
            project(i * 8 + 3, 27, -26),
          ],
          i % 2 ? "#fc6ff277" : "#946fff66",
          1,
          true,
        );
      }
      poster(0, 7, -23, 23, 10);
      for (const x of [-15, 15]) poster(x, 6, -22, 4, 10);
      line(
        [project(-18, 1, -20), project(18, 1, -20)],
        "#da79ff",
        6,
        false,
        10,
      );
    }
  }
  const vignette = c.createRadialGradient(
    w * 0.5,
    h * 0.45,
    w * 0.12,
    w * 0.5,
    h * 0.45,
    w * 0.61,
  );
  vignette.addColorStop(0, "transparent");
  vignette.addColorStop(1, "#040308ad");
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
}
export default function View({ seat, event, interactive = false }) {
  const ref = useRef(),
    drag = useRef(null);
  const [pan, set] = useState([0, 0]),
    [zoom, magnify] = useState(1);
  useEffect(() => {
    set([0, 0]);
    magnify(1);
  }, [seat.id]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const img = new Image();
    img.src = art(event.id);
    const refresh = () => {
      if (!el.clientWidth) return;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      el.width = el.clientWidth * scale;
      el.height = el.clientHeight * scale;
      renderView(el, seat, event, img, pan, zoom);
    };
    img.onload = refresh;
    if (img.complete) refresh();
    const obs = new ResizeObserver(refresh);
    obs.observe(el);
    return () => {
      obs.disconnect();
      img.onload = null;
    };
  }, [event, seat, pan, zoom]);
  const clamp = (val, min, max) => Math.min(max, Math.max(min, val));
  return (
    <div className={"projected" + (interactive ? " interactive" : "")}>
      <canvas
        ref={ref}
        aria-label={"View from " + seat.id}
        onPointerDown={(e) => {
          if (interactive) {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = [e.clientX, e.clientY, ...pan];
          }
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (drag.current) {
            const [x, y, a, b] = drag.current;
            set([
              clamp(a + (e.clientX - x) * 0.0018, -0.34, 0.34),
              clamp(b + (e.clientY - y) * 0.0018, -0.17, 0.17),
            ]);
          }
        }}
      />
      {interactive && (
        <div className="viewTools">
          <button
            aria-label="Zoom out"
            onClick={() => magnify(clamp(zoom - 0.2, 0.78, 1.8))}
          >
            <Minus />
          </button>
          <button
            aria-label="Reset view"
            onClick={() => {
              set([0, 0]);
              magnify(1);
            }}
          >
            <RotateCcw />
          </button>
          <button
            aria-label="Zoom in"
            onClick={() => magnify(clamp(zoom + 0.2, 0.78, 1.8))}
          >
            <Plus />
          </button>
        </div>
      )}
    </div>
  );
}
