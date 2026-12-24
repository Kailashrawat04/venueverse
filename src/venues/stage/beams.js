import { Vector3 } from "three";
// Lights live on an independent layer so a beam sweep doesn't redraw every mesh.
export function paintBeams(layer, camera, rig, time = 0) {
  const w = layer.width,
    h = layer.height,
    c = layer.getContext("2d");
  c.clearRect(0, 0, w, h);
  const vec = new Vector3();
  function project(x, y, z) {
    vec.set(x, y, z).project(camera);
    if (vec.z <= -1 || vec.z >= 1) return null;
    return [((vec.x + 1) * w) / 2, ((1 - vec.y) * h) / 2];
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  const center = project(0, 9, -22);
  const strength = Math.min(
    1,
    Math.max(0, camera.matrixWorld.elements[10] * 1.76),
  );
  if (!strength || !center) {
    c.restore();
    return;
  }
  const scale = Math.min(
    w * 0.09,
    (h * 1.18) /
      Math.max(0.12, Math.tan((camera.fov * Math.PI) / 360)) /
      Math.max(15, camera.position.distanceTo(new Vector3(0, 8, -22))),
  );
  function glow(x, y, r, rgb, alpha) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(" + rgb + "," + alpha * strength + ")");
    g.addColorStop(0.26, "rgba(" + rgb + "," + alpha * 0.36 * strength + ")");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  glow(...center, scale * 13, rig.design.sec.join(","), 0.105);
  for (const [i, l] of rig.lamps.entries()) {
    const { from, to, color } = l;
    const rgb = color.join(",");
    const p = project(...from),
      q = project(
        to[0] + Math.sin(time * 0.845 + i * 1.85) * 3.25,
        to[1],
        to[2] + 1.7 * Math.cos(time + i),
      );
    if (!p || !q) continue;
    const [x, y] = p,
      dx = q[0] - x,
      dy = q[1] - y,
      L = Math.hypot(dx, dy);
    if (L < 2 || L > w * 3) continue;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx));
    for (let j = 0; j < 7; j++) {
      const size = scale * (1.92 - 0.285 * j);
      const g = c.createLinearGradient(0, 0, L, 0);
      g.addColorStop(0, "rgba(" + rgb + "," + 0.133 * strength + ")");
      g.addColorStop(0.33, "rgba(" + rgb + "," + 0.053 * strength + ")");
      g.addColorStop(1, "rgba(" + rgb + ",0)");
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -size * 0.086);
      c.lineTo(L, -size);
      c.lineTo(L, size);
      c.lineTo(0, size * 0.086);
      c.closePath();
      c.fill();
    }
    c.restore();
    glow(x, y, scale * 2.1, rgb, 0.41);
    glow(x, y, scale * 0.7, rgb, 0.71);
    glow(x, y, scale * 0.32, "255,252,255", 0.89);
  }
  c.restore();
}
