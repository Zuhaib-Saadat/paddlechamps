// No shot for show may be impossible to answer, however it is hit. Only placement and timing decide.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT } from '../src/core/constants.ts';
import { flight } from '../src/core/flight.ts';
import { FAIR, flourish, leap, strike, windows, type Meeting, type Style } from '../src/core/shots.ts';

/** Where the ball can be met, from comfortable to hardly possible. */
const HEIGHTS: Record<Style, readonly number[]> = { turnaround: [0.85, 1.25], snake: [0.35, 0.7], jump: [1.3, 1.8] };

function* every(kind: Style) {
  for (const x of [-1.5, 0, 1.5])
    for (const z of [1.1, 1.9, 2.8])
      for (const y of HEIGHTS[kind])
        for (const aim of [-1, 0, 1])
          for (const late of [-0.999, -0.5, 0, 0.5, 0.999])
            for (const side of [-1, 1])
              for (const across of [-1, 1] as const) for (const stretch of [0, 0.7]) yield { x, z, y, aim, late, side, across, stretch };
}

for (const kind of ['turnaround', 'snake', 'jump'] as const)
  test(`${kind}: from everywhere, and however badly timed, somebody in the middle can reach it`, () => {
    let lands = 0;
    for (const o of every(kind)) {
      const s = kind === 'jump' ? leap(o.aim) : flourish(kind, o.aim < 0 ? -1 : 1),
        w = windows(s, o.stretch, 1),
        m: Meeting = { y: o.y, z: o.z, speed: 5, top: 0.4, side: o.side, stretch: o.stretch, across: o.across },
        r = strike({ x: o.x, y: o.y, z: o.z, vx: 0, vy: 0, vz: 0, top: 0, side: 0 }, s, m, o.late * w.ok, w),
        f = flight({ x: o.x, y: o.y, z: o.z, vx: r.vx, vy: r.vy, vz: r.vz, top: r.top, side: r.side }, 0),
        first = f.touches.find(t => t.touch.kind === 'table');
      if (first?.touch.kind !== 'table' || first.touch.side !== 1) continue;
      const there = f.samples.find(p => p.z < -COURT.zReady);
      if (!there) continue;
      lands++;
      const note = JSON.stringify(o);
      assert.ok(Math.abs(there.x) < 1.85, `${Math.abs(there.x).toFixed(2)} m beside the middle: ${note}`);
      assert.ok(there.t > 0.4, `there after ${there.t.toFixed(2)} s: ${note}`);
      for (const p of f.samples) if (p.t > first.t && p.z > -2.6) assert.ok(p.y < 1.75, `${p.y.toFixed(2)} m high: ${note}`);
    }
    assert.ok(lands > 800, `${lands} landed`);
  });

test('a well timed one goes where it was sent, and the limits leave it alone', () => {
  const w = windows(leap(1), 0, 1),
    m = { y: 1.6, z: 1.9, speed: 4, top: 0, side: 0, stretch: 0, across: 1 } as Meeting,
    r = strike({ x: 0, y: 1.6, z: 1.9, vx: 0, vy: 0, vz: 0, top: 0, side: 0 }, leap(1), m, 0, w);
  assert.ok(r.plan.speed > 8 && r.plan.spot.x > 1, 'hard, and into the corner');
  assert.ok(FAIR.out < COURT.x + 0.8);
});
