import { Matrix4 } from "three";
// The compact preview and devices without WebGL use the same scene & projection.
// Store reciprocal depth and perspective-correct UVs in screen space.
const pixels = new WeakMap();
function textureData(texture) {
  if (!pixels.has(texture)) {
    const data = texture
      .getContext("2d")
      .getImageData(0, 0, texture.width, texture.height);
    pixels.set(texture, {
      w: texture.width,
      h: texture.height,
      data: data.data,
    });
  }
  return pixels.get(texture);
}
function sample(texture, u, v, target, p) {
  const { w, h, data: d } = texture;
  const x = Math.min(w - 1.001, Math.max(0, u * (w - 1))),
    y = Math.min(h - 1.001, Math.max(0, v * (h - 1)));
  const a = (Math.floor(y) * w + Math.floor(x)) * 4,
    b = a + w * 4,
    dx = x - Math.floor(x),
    dy = y - Math.floor(y);
  for (let i = 0; i < 3; i++) {
    target[p + i] =
      (d[a + i] * (1 - dx) + d[a + 4 + i] * dx) * (1 - dy) +
      (d[b + i] * (1 - dx) + d[b + 4 + i] * dx) * dy;
  }
}
export function software(canvas) {
  const context = canvas.getContext("2d");
  let depth,
    pic,
    width,
    height,
    texture,
    proj = new Float32Array(128);
  const near = 0.055;
  // Each horizontal span is clipped before sampling the texture.
  function triangle(i, j, k) {
    const v = proj;
    if (v[i + 1] > v[j + 1]) {
      const t = i;
      i = j;
      j = t;
    }
    if (v[j + 1] > v[k + 1]) {
      const t = j;
      j = k;
      k = t;
    }
    if (v[i + 1] > v[j + 1]) {
      const t = i;
      i = j;
      j = t;
    }
    const y1 = v[i + 1],
      y2 = v[j + 1],
      y3 = v[k + 1];
    const top = Math.max(0, Math.ceil(y1 - 0.5)),
      bottom = Math.min(height, Math.ceil(y3 - 0.5));
    if (top >= bottom) return;
    const x1 = v[i],
      x2 = v[j],
      x3 = v[k];
    const det = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
    if (
      Math.abs(det) < 0.0001 ||
      Math.max(x1, x2, x3) < 0 ||
      Math.min(x1, x2, x3) >= width
    )
      return;
    const dxJ = (y3 - y1) / det,
      dxK = (y1 - y2) / det,
      dyJ = (x1 - x3) / det,
      dyK = (x2 - x1) / det;
    const d = pic.data;
    for (let y = top; y < bottom; y++) {
      const sy = y + 0.5;
      const a = x1 + ((x3 - x1) * (sy - y1)) / (y3 - y1);
      const b =
        sy < y2
          ? x1 + ((x2 - x1) * (sy - y1)) / (y2 - y1)
          : x2 + ((x3 - x2) * (sy - y2)) / (y3 - y2);
      const start = Math.max(0, Math.ceil(Math.min(a, b) - 0.5)),
        end = Math.min(width, Math.ceil(Math.max(a, b) - 0.5));
      let J = (start + 0.5 - x1) * dxJ + (sy - y1) * dyJ,
        K = (start + 0.5 - x1) * dxK + (sy - y1) * dyK;
      for (let x = start; x < end; x++, J += dxJ, K += dxK) {
        const I = 1 - J - K,
          z = I * v[i + 2] + J * v[j + 2] + K * v[k + 2],
          f = y * width + x;
        if (z <= depth[f]) continue;
        depth[f] = z;
        const r = I * v[i + 3] + J * v[j + 3] + K * v[k + 3],
          g = I * v[i + 4] + J * v[j + 4] + K * v[k + 4],
          p = f * 4;
        if (texture) sample(texture, r / z, g / z, d, p);
        else {
          d[p] = r;
          d[p + 1] = g;
          d[p + 2] = I * v[i + 5] + J * v[j + 5] + K * v[k + 5];
        }
        d[p + 3] = 255;
      }
    }
  }
  function drawMesh({ mesh, x, y, z }, m) {
    const { position, color, uv, index } = mesh,
      count = position.length / 3;
    texture = mesh.texture ? textureData(mesh.texture) : null;
    if (proj.length < (count + 4) * 6) proj = new Float32Array((count + 4) * 6);
    function vertex(i, X, Y, Z, r, g, b) {
      const ok = Z >= near,
        w = ok ? 1 / Z : 1;
      proj[i] = ok ? ((X * w + 1) * width) / 2 : X;
      proj[i + 1] = ok ? ((1 - Y * w) * height) / 2 : Y;
      proj[i + 2] = ok ? w : Z - near;
      proj[i + 3] = texture ? r * w : r;
      proj[i + 4] = texture ? g * w : g;
      proj[i + 5] = b;
    }
    for (let p = 0; p < count; p++) {
      const i = p * 3,
        a = position[i] + x,
        b = position[i + 1] + y,
        c = position[i + 2] + z;
      vertex(
        p * 6,
        m[0] * a + m[4] * b + m[8] * c + m[12],
        m[1] * a + m[5] * b + m[9] * c + m[13],
        m[3] * a + m[7] * b + m[11] * c + m[15],
        texture ? uv[p * 2] : color[i],
        texture ? uv[p * 2 + 1] : color[i + 1],
        color[i + 2],
      );
    }
    // Reconstruct the two ends of an edge before intersecting it with the near plane.
    function cross(inside, outside, dest) {
      const z = 1 / proj[inside + 2],
        t = (z - near) / (z - near - proj[outside + 2]);
      const X = ((2 * proj[inside]) / width - 1) * z,
        Y = (1 - (2 * proj[inside + 1]) / height) * z;
      const w = texture ? z : 1;
      vertex(
        dest,
        X * (1 - t) + t * proj[outside],
        Y * (1 - t) + t * proj[outside + 1],
        near,
        proj[inside + 3] * w * (1 - t) + proj[outside + 3] * t,
        proj[inside + 4] * w * (1 - t) + proj[outside + 4] * t,
        proj[inside + 5] * (1 - t) + proj[outside + 5] * t,
      );
    }
    for (let f = 0; f < index.length; f += 3) {
      const i = index[f] * 6,
        j = index[f + 1] * 6,
        k = index[f + 2] * 6;
      if (proj[i + 2] > 0 && proj[j + 2] > 0 && proj[k + 2] > 0) {
        triangle(i, j, k);
        continue;
      }
      if (proj[i + 2] <= 0 && proj[j + 2] <= 0 && proj[k + 2] <= 0) continue;
      const points = [];
      let extra = count * 6;
      for (const [a, b] of [
        [i, j],
        [j, k],
        [k, i],
      ]) {
        const ok = proj[a + 2] > 0,
          other = proj[b + 2] > 0;
        if (ok) points.push(a);
        if (ok !== other) {
          cross(ok ? a : b, ok ? b : a, extra);
          points.push(extra);
          extra += 6;
        }
      }
      triangle(points[0], points[1], points[2]);
      if (points.length === 4) triangle(points[0], points[2], points[3]);
    }
  }
  return {
    draw(parts, camera, w, h) {
      if (width !== w || height !== h) {
        canvas.width = width = w;
        canvas.height = height = h;
        pic = context.createImageData(w, h);
        depth = new Float32Array(w * h);
      }
      pic.data.fill(0);
      depth.fill(0);
      const m = new Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      for (const part of parts) drawMesh(part, m.elements);
      context.putImageData(pic, 0, 0);
    },
    dispose() {},
  };
}
