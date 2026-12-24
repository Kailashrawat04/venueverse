import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { cinemaSeats, bands } from "../src/data/layout.js";
import { poseFor, flight, eye, rowBounds } from "../src/venues/cinema/space.js";
import { chairMesh } from "../src/venues/cinema/geometry.js";
import {
  cameraFor,
  createRenderer,
  pickSeat,
} from "../src/venues/cinema/render.js";
const seat = (id) => cinemaSeats.find((s) => s.id === id);
function close(a, b, tolerance = 1e-6) {
  assert.ok(Math.abs(a - b) < tolerance, a + " should be close to " + b);
}

test("All 144 seat centres pick the same seat as the booking map at three aspect ratios", () => {
  assert.equal(cinemaSeats.length, 144);
  for (const a of [0.8, 1.5, 2.1]) {
    const camera = cameraFor(poseFor(seat("F9"), "map", a), a);
    for (const s of cinemaSeats) {
      const v = new Vector3(s.x, s.y + 0.65, s.z).project(camera);
      assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
      assert.equal(pickSeat(camera, v.x, v.y), s);
    }
    assert.equal(pickSeat(camera, 1, 1), null);
  }
});

test("Every seated camera faces the screen in portrait and landscape", () => {
  for (const s of cinemaSeats)
    for (const a of [0.8, 1.9])
      for (const extension of [0, 1]) {
        const camera = cameraFor(poseFor(s, "view", a, extension), a);
        const v = new Vector3(0, 3.4, 0).project(camera);
        close(v.x, 0);
        close(v.y, 0);
        assert.ok(Math.abs(v.z) < 1);
        assert.deepEqual(camera.position.toArray(), eye(s, extension));
        if (s.band !== "Recliner") assert.deepEqual(eye(s, extension), eye(s));
      }
  assert.ok(eye(seat("H9"), 1)[1] < eye(seat("H9"))[1]);
});

test("Chair models have distinct profiles, valid triangle indices and finite coordinates", () => {
  const sizes = bands.map(({ name }) => {
    const m = chairMesh(name, 3);
    assert.ok(m.position.every(Number.isFinite));
    assert.ok(m.index.every((index) => index * 3 < m.position.length));
    assert.equal(m.index.length % 3, 0);
    return m.position.length;
  });
  assert.equal(new Set(sizes).size, 3);
});

test("Each recliner assembly maintains a fixed pivot radius, throughout the stroke", () => {
  const rest = chairMesh("Recliner", 3);
  assert.equal(new Set(rest.hinges.map((h) => h[4])).size, 2);
  for (const t of [0.2, 0.5, 0.75, 1]) {
    const moving = chairMesh("Recliner", 3, t);
    for (const [start, end, y, z] of rest.hinges) {
      for (let i = start; i < end; i += 3) {
        const radius = (m) =>
          Math.hypot(m.position[i + 1] - y, m.position[i + 2] - z);
        close(radius(moving), radius(rest));
      }
    }
  }
});

test("Headrest and footrest clear both recliner platforms, including full extension", () => {
  const range = (t) => {
    const zs = chairMesh("Recliner", 3, t).position.filter(
      (_, i) => i % 3 === 2,
    );
    return { min: Math.min(...zs), max: Math.max(...zs) };
  };
  const open = range(1),
    closed = range(0);
  assert.ok(open.min < closed.min - 0.22);
  assert.ok(open.max > closed.max + 0.23);
  for (const s of [seat("H9"), seat("I9")]) {
    const { front, back } = rowBounds(s.r);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const { min, max } = range(t);
      assert.ok(s.z + min > front && s.z + max < back);
    }
  }
});

test("Camera flights ease in, lift clear of rows and take the short rotation past 180 degrees", () => {
  const a = { ...poseFor(seat("I1"), "view", 1.5), heading: 3.13 };
  const b = { ...poseFor(seat("A16"), "view", 1.5), heading: -3.13 };
  close(flight(a, b, 0, 0.8).y, a.y);
  close(flight(a, b, 1, 0.8).y, b.y);
  close(flight(a, b, 0.5, 0.8).y, (a.y + b.y) / 2 + 0.8);
  close(flight(a, b, 0.5, 0.8).heading, Math.PI);
  close(flight(a, b, 0.001).x, a.x);
  close(flight(a, b, 0.999).x, b.x);
});

test("Software fallback renders distinct upright and reclined silhouettes without WebGL", () => {
  let pixels;
  const canvas = {
    getContext(type) {
      assert.equal(type, "2d");
      return {
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (pic) => (pixels = pic.data.slice()),
      };
    },
  };
  const r = createRenderer(canvas, true),
    cam = cameraFor(poseFor(seat("I3"), "model", 1.5), 1.5);
  function mask(extension) {
    r.draw(
      [{ mesh: chairMesh("Recliner", 3, extension), x: 0, y: 0, z: 0 }],
      cam,
      240,
      160,
    );
    return pixels.filter((v, i) => i % 4 === 3);
  }
  const a = mask(0),
    b = mask(1);
  assert.ok(a.filter(Boolean).length > 2000);
  assert.notDeepEqual(a, b);
  r.dispose();
});
