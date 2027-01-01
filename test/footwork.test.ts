import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Footwork, STRIDE } from '../src/render/footwork.ts';

const DT = 1 / 60;
const ready = (z = 2.4) => {
  const F = new Footwork();
  F.update(DT, { x: 0, z, vx: 0, vz: 0 });
  return F;
};
/** Runs for some time and reports the longest distance between a foot and its place under the hip. */
function run(F: Footwork, secs: number, vx: number, vz: number, at = { x: 0, z: 2.4 }) {
  let most = 0;
  for (let t = 0; t < secs; t += DT) {
    at.x += vx * DT;
    at.z += vz * DT;
    F.update(DT, { ...at, vx, vz });
    F.feet.forEach((f, i) => {
      most = Math.max(most, Math.hypot(at.x + (i ? 0.135 : -0.135) - f.x, at.z + (i ? 0.02 : -0.02) - f.z));
    });
  }
  return most;
}

test('no foot is ever left behind, however fast the player runs and whatever they swing at', () => {
  for (const [vx, vz] of [
    [3.8, 0],
    [-3.8, 0],
    [0, -1.9],
    [0, 2.7],
    [2, -2],
  ] as const)
    for (const k of [0, 0.3, 1]) {
      const F = new Footwork();
      F.update(DT, { x: 0, z: 2.4, vx: 0, vz: 0 });
      const at = { x: 0, z: 2.4 };
      run(F, 0.2, vx, vz, at);
      F.reach(k, vx, vz);
      assert.ok(run(F, 0.9, vx, vz, at) <= STRIDE + 0.001, `${vx} ${vz} ${k}`);
    }
});

test('a small reach is a lunge on the feet, a big one a dive with a landing, and both end upright', () => {
  for (const [k, dives] of [
    [0.35, false],
    [1, true],
  ] as const) {
    const F = ready();
    let air = 0,
      tilt = 0,
      landed = false;
    F.reach(k, 1, 0);
    for (let i = 0; i < 60; i++) {
      F.update(DT, { x: 0, z: 2.4, vx: 0, vz: 0 });
      air = Math.max(air, F.air);
      tilt = Math.max(tilt, F.tilt);
      landed ||= F.landed;
    }
    assert.equal(air > 0.9, dives);
    assert.equal(landed, dives);
    assert.ok(dives ? tilt > 1 : tilt > 0.2 && tilt < 0.7, String(tilt));
    assert.deepEqual([F.tilt, F.lift, F.air, F.power], [0, 0, 0, 0]);
  }
});

test('nobody dives through the table', () => {
  const lean = (z: number) => {
    const F = ready(z);
    let most = 0;
    F.reach(1, 0, -1);
    for (let i = 0; i < 40; i++) {
      F.update(DT, { x: 0, z, vx: 0, vz: 0 });
      most = Math.max(most, F.tilt);
    }
    return most;
  };
  const F = ready(1.6);
  for (let i = 0; i < 40; i++) F.update(DT, { x: 0, z: 1.6, vx: 0, vz: 0, over: 1 });
  assert.ok(F.tilt > 0.6 && F.tilt < 1 && F.lift > 0.1, 'leaning in is not falling in');
  F.update(DT, { x: 0, z: 1.6, vx: 0, vz: 0, over: 0 });
  assert.deepEqual([F.tilt, F.lift], [0, 0]);
  assert.ok(lean(1.6) < 0.65);
  assert.ok(lean(2.6) > 1);
});
