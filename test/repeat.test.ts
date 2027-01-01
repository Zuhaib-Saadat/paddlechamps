// No shot may be a recipe: whoever plays the same again and again gets less out of it every time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LEFT,
  FRESH,
  bends,
  flourish,
  strike,
  swipe,
  tap,
  use,
  windows,
  type Meeting,
  type ShotKind,
  type Stroke,
} from '../src/core/shots.ts';
import { repeat } from '../tools/repeat.ts';

const from = (y = 1.1, z = 1.9) => ({ x: 0.1, y, z, vx: 0, vy: 0, vz: 0, top: 0, side: 0 }),
  meet = (o: Partial<Meeting> = {}): Meeting => ({ y: 1.1, z: 1.9, speed: 3.5, top: 0, side: 0, stretch: 0, across: 1, ...o });
const row = (s: Stroke, n: number, y = 1.1, z = 1.9) => {
  let u = FRESH;
  return Array.from({ length: n }, () => {
    const r = strike(from(y, z), s, meet({ y, z }), 0, windows(s, 0, 1), 1, u);
    u = use(u, r.plan.kind, r.peak);
    return r;
  });
};
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1]!;

test('no lob goes higher than the one before, however high the ball was hit', () => {
  for (const y of [0.9, 1.3, 1.8]) {
    const l = row(tap(), 7, y, 2.7);
    assert.ok(l.every(r => r.plan.kind === 'lob'));
    for (let i = 1; i < l.length; i++) assert.ok(l[i]!.peak <= l[i - 1]!.peak + 0.02, `${y}: ${l.map(r => r.peak.toFixed(2))}`);
    assert.ok(l[3]!.peak < l[0]!.peak * 0.85, `${y}: ${l.map(r => r.peak.toFixed(2))}`);
  }
});
test('a bent ball bends less every time, and another shot in between brings the spin back', () => {
  for (const s of [swipe({ curve: 1, aim: 0.5 }), flourish('turnaround', 1), flourish('snake', -1)]) {
    const l = row(s, 5).map(r => Math.abs(r.side));
    for (let i = 1; i < 4; i++) assert.ok(l[i]! < l[i - 1]! * 0.85, `${s.kind}: ${l}`);
    assert.ok(l[4]! >= l[0]! * LEFT.spin[3] - 1e-9, 'and never to nothing');
  }
  let u = FRESH;
  for (const k of ['turnaround', 'drive'] as ShotKind[]) u = use(u, k, 1);
  assert.equal(u.spin, 0, 'one around the world after every drive is always a full one');
  assert.ok(bends('snake') && !bends('jump') && !bends('drive'));
});
test('the first of every kind is what it always was', () => {
  for (const s of [tap(), swipe({ curve: 1 }), flourish('turnaround', 1), swipe({ charge: 1 })])
    assert.deepEqual(strike(from(), s, meet(), 0.02, windows(s, 0, 1)), strike(from(), s, meet(), 0.02, windows(s, 0, 1), 1, FRESH));
});
test('in a real rally a row of lobs comes down, and a row of shots around the world is answered from in front of the table', () => {
  const lob = [1, 4].map(i => repeat('lob', i, 12)),
    at = (k: number) => middle(lob.flatMap(r => r.high[k] ?? []));
  assert.ok(at(3) < at(0) * 0.8, `${at(0)} then ${at(3)}`);
  const turn = [1, 4, 7].map(i => repeat('turnaround', i, 8)),
    wide = (k: number) => middle(turn.flatMap(r => r.wide[k] ?? []));
  assert.ok(wide(0) > 1.1 && wide(3) < 0.9, `${wide(0)} then ${wide(3)} m beside the middle`);
});
