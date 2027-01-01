// Circles and S shapes as simulated thumbs draw them: small and large, squashed, crooked, begun anywhere, quick and slow, with trembling.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../src/core/math.ts';
import { Thumb, type ThumbEvent } from '../src/input/gesture.ts';
import type { Shape } from '../src/input/shape.ts';

type Spot = [number, number];
/** A path of `len` pixels that heads off at `from` degrees (0 is up, + clockwise) and turns along the way. */
const walk = (len: number, from: number, turn: (k: number) => number): Spot[] => {
  const l: Spot[] = [[0, 0]];
  let x = 0,
    y = 0;
  for (let i = 0; i < 300; i++) {
    const a = ((from + turn(i / 300)) * Math.PI) / 180;
    x += (Math.sin(a) * len) / 300;
    y -= (Math.cos(a) * len) / 300;
    l.push([x, y]);
  }
  return l;
};
const flip = (r: Rng): 1 | -1 => (r.next() < 0.5 ? -1 : 1);
interface Drawing {
  path: Spot[];
  secs: number;
  way: number;
}
function circle(r: Rng): Drawing {
  const way = flip(r),
    d = r.range(48, 170),
    flat = r.range(0.62, 1),
    lean = r.range(0, Math.PI),
    span = r.range(322, 415),
    start = r.range(0, 360),
    grow = r.range(-0.16, 0.16),
    path: Spot[] = [];
  for (let i = 0; i <= 400; i++) {
    const k = i / 400,
      a = ((start + way * span * k) * Math.PI) / 180,
      R = (d / 2) * (1 + grow * k),
      x = Math.cos(a) * R,
      y = Math.sin(a) * R * flat;
    path.push([x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)]);
  }
  return { path, secs: Math.max(0.24, (((Math.PI * d * (1 + flat)) / 2) * span) / 360 / r.range(550, 1500)), way };
}
/** Two bows, one after the other, the second one turning to `last`. */
function snake(r: Rng): Drawing {
  const last = flip(r),
    h = r.range(80, 230),
    a = r.range(110, 230),
    b = r.range(110, 230),
    mid = r.range(0.4, 0.6),
    from = r.range(-30, 30) + (r.next() < 0.2 ? 180 : 0),
    len = h * 1.35;
  const path = walk(len, from, k => (k < mid ? -last * a * (k / mid - 0.5) : -last * a * 0.5 + last * b * ((k - mid) / (1 - mid)))),
    e = path[300]!,
    q = path[260]!;
  return { path, secs: Math.max(0.22, len / r.range(500, 1500)), way: Math.abs(e[0] - q[0]) > 6 ? Math.sign(e[0] - q[0]) : 0 };
}
/** An ordinary swipe: anywhere up or down, straight or in an arc, sometimes with a little hook at the end. */
function plain(r: Rng): Drawing {
  const len = r.range(40, 260),
    to = r.next() < 0.75 ? r.range(-70, 70) : 180 + r.range(-50, 50),
    bend = r.next() < 0.5 ? r.range(-20, 20) : flip(r) * r.range(20, 110),
    hook = r.next() < 0.3 ? r.range(-40, 40) : 0;
  return {
    path: walk(len, to - bend / 2, k => bend * k + (k > 0.85 ? (hook * (k - 0.85)) / 0.15 : 0)),
    secs: Math.max(0.05, len / r.range(500, 2400)),
    way: 0,
  };
}
/** Draws it on the glass, softly begun and ended, at so many touch points a second. */
function draw(d: Drawing, hz: number, r: Rng, end: 'up' | 'rest' | 'cancel' = 'up') {
  const out: ThumbEvent[] = [],
    T = new Thumb(e => out.push(e)),
    n = Math.max(1, Math.round(d.secs * hz)),
    at = (k: number): Spot => {
      const p = d.path[Math.min(d.path.length - 1, Math.round((k - Math.sin(k * 2 * Math.PI) * 0.06) * (d.path.length - 1)))]!;
      return [200 + p[0] + r.bell() * 0.7, 600 + p[1] + r.bell() * 0.7];
    };
  let t = 3;
  T.down(1, ...at(0), t);
  for (let i = 1; i <= n; i++) {
    t = 3 + i / hz;
    T.tick(t);
    T.move(1, ...at(i / n), t);
  }
  const over = t;
  if (end === 'up') T.up(1, ...at(1), t);
  else if (end === 'cancel') T.cancel(1);
  else
    for (let i = 0; i < 40; i++) {
      t += 1 / 60;
      T.tick(t);
    }
  return { out, over, shapes: out.flatMap(e => (e.type === 'shape' ? [e] : [])), swings: out.filter(e => e.type === 'swing').length };
}
const seen = (make: (r: Rng) => Drawing, hz: number, n: number) => {
  const r = new Rng(hz + 7);
  return Array.from({ length: n }, () => {
    const d = make(r),
      o = draw(d, hz, r);
    return { d, ...o, shape: o.shapes[0]?.shape as Shape | undefined, told: o.shapes[0]?.t ?? 0 };
  });
};

for (const hz of [60, 120]) {
  test(`circles are recognised in both directions, a moment before they are finished (${hz} touch points a second)`, () => {
    const l = seen(circle, hz, 300),
      right = l.filter(x => x.shape?.kind === 'circle');
    assert.ok(right.length >= 292, `${right.length} of 300`);
    for (const x of right) assert.equal(x.shape!.way, x.d.way);
    const off = right.map(x => Math.abs(x.shape!.end - x.over)).sort((a, b) => a - b);
    assert.ok(
      off[Math.floor(off.length * 0.9)]! < 0.075,
      `the end is known to within ${(off[Math.floor(off.length * 0.9)]! * 1000).toFixed(0)} ms`,
    );
    assert.ok(right.filter(x => x.told < x.over - 0.02).length > right.length * 0.6);
  });
  test(`an S is recognised, and which side it ends on (${hz} touch points a second)`, () => {
    const l = seen(snake, hz, 300),
      right = l.filter(x => x.shape?.kind === 'snake');
    assert.ok(right.length >= 288, `${right.length} of 300`);
    const wrong = right.filter(x => x.d.way && x.shape!.way !== x.d.way).length;
    assert.ok(wrong <= 6, `${wrong} on the wrong side`);
  });
  test(`no ordinary swipe is ever taken for a circle or an S (${hz} touch points a second)`, () => {
    for (const x of seen(plain, hz, 1200))
      if (x.swings) assert.equal(x.shape?.kind, 'plain', JSON.stringify({ secs: x.d.secs, end: x.d.path[300] }));
  });
}
test('after every swing it is said exactly once what it was, however it ends', () => {
  const r = new Rng(5);
  for (const end of ['up', 'rest', 'cancel'] as const)
    for (const make of [circle, snake, plain])
      for (let i = 0; i < 40; i++) {
        const o = draw(make(r), 120, r, end);
        assert.equal(o.shapes.length, o.swings, `${make.name}, ${end}`);
        if (o.swings) assert.ok(o.out.findIndex(e => e.type === 'shape') > o.out.findIndex(e => e.type === 'swing'));
      }
});
test('the body can turn along: while a circle is drawn the bend grows to a full turn', () => {
  const d: Drawing = {
      path: Array.from({ length: 401 }, (_, i): Spot => [Math.sin((i / 400) * 2 * Math.PI) * -60, Math.cos((i / 400) * 2 * Math.PI) * 60]),
      secs: 0.5,
      way: 1,
    },
    bends = draw(d, 120, new Rng(2)).out.flatMap(e => (e.type === 'bend' ? [e.turn] : []));
  assert.ok(bends.length > 10);
  assert.ok(bends[0]! < 40);
  assert.ok(Math.max(...bends) > 290);
  for (let i = 1; i < bends.length; i++) assert.ok(bends[i]! > bends[i - 1]! - 12, 'without jumping back');
});
