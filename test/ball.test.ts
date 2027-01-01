import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newBall, stepBall } from '../src/core/ball.ts';
import { BALL, NET_TOP, STEP, TABLE } from '../src/core/constants.ts';
import { flight } from '../src/core/flight.ts';
import { aimAt, aimServe } from '../src/core/solver.ts';

const from = (o: object) => Object.assign(newBall(), { x: 0.3, y: 1.05, z: 1.53 }, o);

test('an aimed ball lands where it was aimed, whatever the spin', () => {
  let worst = 0;
  for (const x of [-0.79, -0.3, 0, 0.5, 0.79])
    for (const z of [-0.35, -0.7, -1.05])
      for (const top of [-0.9, 0, 0.7])
        for (const side of [-1, 0, 1])
          for (const speed of [2.6, 3.9, 5.2]) {
            const b = from({ top, side }),
              L = aimAt(b, { x, z }, speed, top, side, 0.05);
            const hit = flight(Object.assign(b, { vx: L.vx, vy: L.vy, vz: L.vz }), 0).touches[0]!;
            assert.equal(hit.touch.kind, 'table', `to ${x},${z} top ${top} side ${side} speed ${speed}: ${JSON.stringify(hit.touch)}`);
            if (hit.touch.kind === 'table') worst = Math.max(worst, Math.hypot(hit.touch.x - x, hit.touch.z - z));
          }
  assert.ok(worst < 0.02, `worst miss ${worst}`);
});

test('a ball that would hit the net is played more softly and higher until it clears it', () => {
  const b = from({ y: 0.85 }),
    L = aimAt(b, { x: 0, z: -1 }, 9, 0.2, 0, 0.05);
  assert.ok(Math.hypot(L.vx, L.vz) < 9 && L.clear >= 0.05);
});

test('serves touch both halves', () => {
  for (const x of [-0.75, 0, 0.75])
    for (const z of [-0.5, -0.8, -1.1])
      for (const top of [-0.85, 0.55])
        for (const side of [-1, 0, 1]) {
          const b = Object.assign(newBall(), { x: 0.1, y: 1.07, z: 1.55 }),
            L = aimServe(b, { x, z }, top, side, 0.05, 0.85);
          const t = flight(Object.assign(b, { vx: L.vx, vy: L.vy, vz: L.vz, top, side }), 0)
            .touches.slice(0, 2)
            .map(c => c.touch);
          assert.deepEqual(
            t.map(c => (c.kind === 'table' ? c.side : c.kind)),
            [0, 1],
            `to ${x},${z} top ${top} side ${side}`,
          );
          const land = t[1] as { x: number; z: number };
          assert.ok(Math.hypot(land.x - x, land.z - z) < 0.09, `${x},${z} -> ${land.x.toFixed(2)},${land.z.toFixed(2)}`);
        }
});

test('topspin dips and shoots on, backspin floats and checks, sidespin bends to its side', () => {
  const run = (top: number, side: number) => {
    const p = flight(from({ x: 0, vz: -3.6, vy: 1.7, top, side }), 0),
      i = p.touches[0]!.i,
      before = p.samples[i - 1]!,
      after = p.samples[i + 2]!;
    return { t: p.touches[0]!.t, before, after, keep: Math.hypot(after.vx, after.vz) / Math.hypot(before.vx, before.vz), x: before.x };
  };
  const flat = run(0, 0),
    up = run(0.8, 0),
    down = run(-0.8, 0);
  assert.ok(up.t < flat.t && down.t > flat.t);
  assert.ok(up.keep > 1 && down.keep < 0.65 && flat.keep < up.keep);
  assert.ok(run(0, 1).x > 0.12 && run(0, -1).x < -0.12, 'seen by the hitter: + bends to the right');
});

test('the net: over the cord, clipping it, and into it', () => {
  const cross = (y: number) => {
    const b = Object.assign(newBall(), { y, z: 0.02, vz: -4 });
    for (let i = 0; i < 5; i++) {
      const t = stepBall(b, STEP);
      if (t) return { t, b };
    }
    return { t: null, b };
  };
  assert.equal(cross(NET_TOP + BALL.r * 1.2).t, null);
  const clip = cross(NET_TOP + BALL.r * 0.3);
  assert.ok(clip.t?.kind === 'net' && clip.t.cord);
  assert.ok(clip.b.vz < 0 && clip.b.vz > -3, 'goes over, but slowed down');
  const into = cross(TABLE.y + 0.05);
  assert.ok(into.t?.kind === 'net' && !into.t.cord);
  assert.ok(into.b.vz > 0, 'drops back');
});

test('nothing falls through the table, even at full speed', () => {
  for (let v = 3; v < 16; v += 0.7)
    for (const x of [-0.9, 0, 0.9]) {
      const b = Object.assign(newBall(), { x, y: 1.5, z: 0.6, vz: -v * 0.4, vy: -v });
      let touched = false;
      for (let i = 0; i < 60 && !touched; i++) {
        const t = stepBall(b, STEP);
        touched = t?.kind === 'table';
        assert.ok(b.y > TABLE.y, `at ${v} m/s`);
      }
      assert.ok(touched);
    }
});

test('a ball on the floor bounces a few times, then rolls and lies still without reporting anything', () => {
  const b = Object.assign(newBall(), { x: 2, y: 1, z: 2, vx: 0.8, vy: 0, vz: 0.4 });
  let bounces = 0,
    last = 0;
  for (let i = 0; i < 120 * 8; i++)
    if (stepBall(b, STEP)) {
      bounces++;
      last = i / 120;
    }
  assert.ok(bounces >= 3 && bounces <= 9, `${bounces} bounces`);
  assert.ok(last < 4, `still bouncing after ${last} s`);
  assert.ok(Math.hypot(b.vx, b.vz) < 0.02 && b.y === BALL.r);
});
