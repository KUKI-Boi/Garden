import assert from "node:assert/strict";
import flowers from "./src/data/flowers.json" with { type: "json" };
import { test } from "node:test";

test("all nine new specimens have a clear approach, unique IDs and playable notes", () => {
  assert.equal(new Set(flowers.map((f) => f.id)).size, 24);
  for (const f of flowers.slice(15)) {
    const [x, , z] = f.position;
    assert.ok(clear(x, z, 0.8), f.name);
    assert.match(f.pentatonicNote, /^[CDEGA][45]$/);
    for (const other of flowers) {
      if (other === f) continue;
      assert.ok(
        Math.hypot(x - other.position[0], z - other.position[2]) > 2.46,
        f.name,
      );
    }
  }
});
import {
  createSession,
  simulate,
  mount,
  dismount,
  bikeFits,
  axleHeight,
  wheelRadius,
} from "./src/session.js";
import {
  rings,
  pathX,
  clear,
  floorHeight,
  bridgeZ,
  limit,
} from "./src/layout.js";
function bike(x = 0, z = 10) {
  const g = createSession();
  g.bike = { x, z, yaw: 0 };
  mount(g);
  g.move.y = 1;
  return g;
}
function run(g, seconds, hz = 60) {
  for (let i = 0; i < Math.round(seconds * hz); i++) simulate(g, true, 1 / hz);
}
test("steering, wheel travel and banking agree across render rates", () => {
  function turn(hz) {
    const g = bike();
    run(g, 1, hz);
    assert.ok(Math.abs(g.spin * wheelRadius - (g.player.z - 10)) < 1e-8);
    g.move.x = -1;
    run(g, 1, hz);
    assert.ok(
      g.player.yaw > 0 && g.lean > 0 && g.lean <= 0.4 && g.frontSpin < g.spin,
    );
    return [g.player, g.spin, g.steer, g.crank, g.lean];
  }
  for (const fps of [15, 30, 60, 90, 144])
    assert.deepEqual(turn(fps), turn(120));
});
test("coasting releases crank, braking stops, backing up and dismounting keep bike in place", () => {
  const g = bike();
  run(g, 2);
  const { crank, spin } = g,
    s = g.player.speed;
  g.move.y = 0;
  run(g, 0.5);
  assert.ok(g.player.speed < s && g.player.speed > 0 && g.spin < spin);
  assert.equal(g.crank, crank);
  g.brake = true;
  run(g, 1);
  assert.equal(Math.abs(g.player.speed), 0);
  g.brake = false;
  g.move.y = -1;
  run(g, 1);
  assert.ok(g.player.speed < 0);
  const parked = { ...g.bike };
  dismount(g);
  simulate(g, false, 0.1);
  assert.deepEqual(g.bike, parked);
  assert.ok(clear(g.player.x, g.player.z));
});
test("all three loops, connectors and the winding spine allow the whole bicycle through", () => {
  for (const d of rings)
    for (let a = 0; a < Math.PI * 2; a += 0.006)
      assert.ok(
        bikeFits(d * Math.sin(a), d * Math.cos(a), -Math.PI / 2 + a),
        [d, a].join(),
      );
  for (let z = -60; z < -44; z += 0.1) {
    assert.ok(bikeFits(0, z, 0));
    if (Math.abs(z + 52) < 5) assert.ok(!clear(1.49, z) && !clear(2, z));
  }
  for (let z = -43; z < 44; z += 0.1)
    assert.ok(
      bikeFits(pathX(z), z, Math.atan((pathX(z + 0.1) - pathX(z - 0.1)) / 0.2)),
      String(z),
    );
  for (let x = 23; x < 44; x += 0.1)
    for (const side of [-1, 1]) assert.ok(bikeFits(x * side, 0, Math.PI / 2));
});
test("wheels pitch uphill and downhill on the bridge without crossing the rails", () => {
  const g = bike(0, -43);
  let peak = 0,
    ascent = false,
    descent = false;
  for (let i = 0; i < 390; i++) {
    simulate(g, true, 1 / 60);
    const { y, pitch } = axleHeight(g.bike);
    assert.ok(Math.abs(y - floorHeight(g.player.x, g.player.z)) < 0.04);
    if (g.player.z > bridgeZ && pitch > 0.1) ascent = true;
    if (g.player.z < bridgeZ && pitch < -0.1) descent = true;
    peak = Math.max(peak, y);
  }
  assert.ok(ascent && descent && peak > 0.8 && g.player.z < -59);
  assert.ok(!bikeFits(1.36, bridgeZ, 0));
});
test("no tunnelling into pond, cherry trunk, workbench, gate or boundary", () => {
  for (const [x, z, edge] of [
    [29, 22, 18.7],
    [-7, 6, 4.77],
    [8, 11, 6.18],
    [5, 22, 19.25],
    [0, -60, -limit],
  ]) {
    const g = bike(x, z);
    run(g, 4, 10);
    assert.ok(
      g.player.z >= edge + 1.2 && g.player.z < edge + 1.3,
      JSON.stringify(g.player),
    );
    assert.equal(g.player.speed, 0);
  }
});

import { displays } from "./src/displays.js";
import { pathDistance, pools, shoreRadius } from "./src/layout.js";
test("planting designs leave routes and open water clear", () => {
  const counts = new Map();
  let seed = 12;
  displays(
    (id, x, z, h) => {
      assert.ok(Number.isFinite(h) && h > 0);
      assert.ok(pathDistance(x, z) >= 1.65);
      for (const [a, b, r] of pools)
        assert.ok(
          Math.hypot(x - a, z - b) >=
            shoreRadius(r, Math.atan2(x - a, z - b)) + 0.32,
        );
      counts.set(id, (counts.get(id) || 0) + 1);
    },
    () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
  );
  for (const id of [7, 8, 9, 10]) assert.ok(counts.get(id) > 50);
});
