import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { allSeats, sections } from "../src/data/layout.js";
import { cameraFor } from "../src/venues/cinema/render.js";
import { designs, concertPose } from "../src/venues/stage/designs.js";
import { constructStage } from "../src/venues/stage/rig.js";
import { cinemaStage } from "../src/venues/stage/mesh.js";
import { pickBlock } from "../src/venues/stage/arena.js";
import { rowBounds, screen } from "../src/venues/cinema/space.js";

test("All concert seat centres resolve to their booking block on wide and narrow screens", () => {
  const blocks = sections("concert");
  assert.equal(blocks.length, 22);
  for (const a of [0.8, 1.5, 2.1]) {
    const cam = cameraFor(concertPose(null, "map", a), a);
    for (const block of blocks)
      for (const s of block.seats) {
        const v = new Vector3(s.x, s.y + 0.64, s.z).project(cam);
        assert.ok(Math.abs(v.x) < 1 && Math.abs(v.y) < 1);
        assert.equal(pickBlock(cam, v.x, v.y), block);
      }
    assert.equal(pickBlock(cam, 0, 0), null);
  }
});
test("All 1,584 seated cameras face the performance area", () => {
  const seats = allSeats("concert");
  assert.equal(seats.length, 1584);
  for (const seat of seats) {
    const camera = cameraFor(concertPose(seat, "view", 1.5), 1.5);
    const p = new Vector3(0, 6.65, -22).project(camera);
    assert.ok(Math.hypot(p.x, p.y) < 1e-6 && p.z < 1 && p.z > 0);
  }
});
test("Concert rigs have unique footprints, two mapped displays, aligned buffers and valid indices", () => {
  const counts = new Set();
  assert.equal(designs.length, 3);
  assert.equal(new Set(designs.map((d) => d.footprint)).size, 3);
  for (const d of designs) {
    const rig = constructStage(d, {}, {});
    assert.equal(rig.lamps.length, 14);
    assert.equal(rig.meshes.length, 7);
    assert.equal(rig.meshes.filter((m) => m.texture).length, 2);
    let triangles = 0;
    for (const m of rig.meshes) {
      assert.equal(m.color.length, m.position.length);
      assert.ok(m.position.every(Number.isFinite));
      assert.ok(m.index.every((i) => i * 3 < m.position.length));
      assert.equal(m.index.length % 3, 0);
      if (m.texture) {
        assert.equal(m.uv.length * 3, m.position.length * 2);
        assert.ok(m.uv.every((v) => v >= 0 && v <= 1));
      }
      triangles += m.index.length / 3;
    }
    counts.add(triangles);
  }
  assert.equal(counts.size, 3);
});
test("Cinema apron and curtains leave the first row and projection surface clear", () => {
  const { position: p } = cinemaStage();
  for (let i = 0; i < p.length; i += 3) {
    assert.ok(p[i + 2] < rowBounds(0).front);
    assert.ok(p[i + 1] < screen.bottom || Math.abs(p[i]) > screen.width / 2);
  }
});
