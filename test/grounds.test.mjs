import test from "node:test";
import assert from "node:assert/strict";
import { allSeats, sections } from "../src/data/layout.js";
import {
  venue,
  defaultShow,
  keyOf,
  validKey,
  fromKey,
} from "../src/data/catalog.js";
import {
  grounds,
  placed,
  eye,
  spec,
  bank,
  cameraAt,
} from "../src/venues/cricket/grounds.js";

for (const g of Object.values(grounds)) {
  test(
    g.name +
      " · 32 distinct sample blocks, all seats and camera heights are valid",
    () => {
      const seats = allSeats("cricket");
      const pts = seats.map((s) => placed(g, s));
      assert.equal(pts.length, 2304);
      assert.equal(new Set(pts.map((s) => eye(s).join(","))).size, 2304);
      assert.equal(new Set(pts.map((s) => s.block)).size, 32);
      for (let i = 0; i < seats.length; i++) {
        const s = pts[i],
          k = bank(g, s.b, s.t);
        assert.equal(s.id, seats[i].id);
        assert.equal(s.price, seats[i].price);
        assert(eye(s).every(Number.isFinite));
        assert((s.x * s.x) / g.square ** 2 + (s.z * s.z) / g.straight ** 2 > 1);
        assert(s.y < k.desc.height && s.y > 0);
        assert(s.r + k.row0 < k.tier.n);
        assert(Math.abs(eye(s)[1] - s.y - 1.22) < 1e-6);
      }
      for (const b of sections("cricket")) {
        const { pos, look } = cameraAt(g, b);
        assert(pos.every(Number.isFinite) && look.every(Number.isFinite));
        assert(pos[1] > look[1]);
        const s = pts.filter((s) => s.block === b.number);
        assert.equal(s.length, 72);
        assert(s[60].y > s[0].y);
        assert(Math.hypot(s[1].x - s[0].x, s[1].z - s[0].z) > 0.53);
      }
    },
  );
  test(g.name + " · venue and booking key round-trip", () => {
    const show = defaultShow("cricket", g.city);
    assert(validKey(keyOf(show)));
    assert.equal(
      venue(fromKey(keyOf(show))),
      g.name + ", " + g.area + " · " + g.city,
    );
  });
}
test("Profiles retain venue-specific features and separate show IDs", () => {
  const { Mumbai: m, Delhi: d, Ahmedabad: a } = grounds;
  assert(!spec(m, 4).roof);
  assert.equal(spec(m, 12).roof, "truss");
  assert(spec(d, 0).pavilion);
  assert.equal(spec(d, 4).tiers.length, 3);
  assert.equal(spec(a, 4).roof, "ring");
  assert.equal(spec(a, 4).tiers.length, 2);
  assert(Math.abs(a.radius * Math.PI * 2 - 1000) < 2);
  assert.equal(
    new Set(
      Object.keys(grounds).map((city) => keyOf(defaultShow("cricket", city))),
    ).size,
    3,
  );
});
