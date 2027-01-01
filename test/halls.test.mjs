import test from "node:test";
import assert from "node:assert/strict";
import { allSeats, sections } from "../src/data/layout.js";
import { defaultShow, keyOf, fromKey, venue } from "../src/data/catalog.js";
import {
  cinemas,
  concerts,
  cinemaRow,
  venueSeat,
  blockView,
  focalPoint,
  profileFor,
} from "../src/venues/halls/profiles.js";
import { eye } from "../src/venues/cricket/grounds.js";

for (const g of [...Object.values(cinemas), ...Object.values(concerts)]) {
  test(g.name + " · inventory IDs, camera coordinates and pricing", () => {
    const cinema = g.kind === "cinema";
    const original = allSeats(g.kind);
    const mapped = original.map((s) => venueSeat(g, s));
    assert.equal(mapped.length, cinema ? 144 : 1584);
    assert.equal(
      new Set(mapped.map((s) => eye(s).join(","))).size,
      mapped.length,
    );
    const look = focalPoint(g);
    assert(look.every(Number.isFinite));
    mapped.forEach((s, i) => {
      assert.equal(s.id, original[i].id);
      assert.equal(s.price, original[i].price);
      assert(eye(s).every(Number.isFinite));
      assert(Math.abs(eye(s)[1] - s.y - 1.22) < 1e-7);
      if (cinema) {
        assert(Math.abs(s.x) + 0.5 < g.half && s.z > 0 && s.z < g.end);
        assert(eye(s)[1] < g.height);
        if (s.r) assert(s.z > mapped[i - 16].z && s.y > mapped[i - 16].y);
      } else {
        assert(Math.hypot(s.x, s.z - look[2]) > 20);
        const forward =
          (s.x - look[0]) * Math.sin(s.angle) +
          (s.z - look[2]) * Math.cos(s.angle);
        assert(forward > 0);
      }
    });
    if (!cinema) {
      const blocks = sections("concert");
      assert.equal(blocks.length, 22);
      for (const b of blocks) {
        const seats = mapped.filter((s) => s.block === b.number);
        const camera = blockView(g, { ...b, seats });
        assert.equal(seats.length, 72);
        assert(
          camera.pos.every(Number.isFinite) &&
            camera.look.every(Number.isFinite),
        );
        assert(camera.pos[1] > camera.look[1]);
      }
    }
    const show = defaultShow(cinema ? "orbit" : "concert", g.city);
    assert.equal(
      venue(fromKey(keyOf(show))),
      g.name + ", " + g.area + " · " + g.city,
    );
  });
}
test("Venue studies keep other screens and legacy cities available", () => {
  assert.equal(profileFor("cinema", "Mumbai", 1), null);
  assert.equal(profileFor("concert", "Pune"), null);
  assert(cinemaRow(cinemas.Mumbai, 6).balcony);
  assert(!cinemaRow(cinemas.Delhi, 6).balcony);
  assert.equal(
    new Set(
      ["Mumbai", "Delhi", "Ahmedabad"].flatMap((city) =>
        ["orbit", "concert", "cricket"].map((e) => keyOf(defaultShow(e, city))),
      ),
    ).size,
    9,
  );
});
