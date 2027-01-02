import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Thumb, type ThumbEvent } from '../src/input/gesture.ts';
import type { Stroke } from '../src/core/shots.ts';

/** A thumb that rests for `wait` seconds and then moves along a path in `time` seconds, sampled at 120 Hz with a little jitter. */
function draw(path: (k: number) => [number, number], time: number, wait = 0, jitter = 0.6) {
  const out: ThumbEvent[] = [],
    T = new Thumb(e => out.push(e)),
    dt = 1 / 120;
  let t = 5,
    s = 7;
  const j = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 * jitter - jitter;
  const [x0, y0] = path(0);
  T.down(1, 700 + x0, 250 + y0, t);
  for (let w = 0; w < wait; w += dt) {
    t += dt;
    T.tick(t);
    T.move(1, 700 + x0 + j() * 2, 250 + y0 + j() * 2, t);
  }
  const n = Math.max(1, Math.round(time / dt));
  let x = 700 + x0,
    y = 250 + y0;
  for (let i = 1; i <= n; i++) {
    const [px, py] = path(i / n);
    t += dt;
    x = 700 + px + j();
    y = 250 + py + j();
    T.tick(t);
    T.move(1, x, y, t);
  }
  T.up(1, x, y, t + 0.004);
  return out;
}
const straight =
  (deg: number, len: number) =>
  (k: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * len * k, -Math.cos((deg * Math.PI) / 180) * len * k];
const arc =
  (deg: number, len: number, turn: number) =>
  (k: number): [number, number] => {
    // heads off at deg-turn/2 and arrives at deg+turn/2
    let x = 0,
      y = 0;
    for (let i = 0; i < 40 * k; i++) {
      const a = ((deg - turn / 2 + (turn * i) / 40) * Math.PI) / 180;
      x += (Math.sin(a) * len) / 40;
      y -= (Math.cos(a) * len) / 40;
    }
    return [x, y];
  };
const last = (l: ThumbEvent[]): Stroke => {
  const s = [...l].reverse().find(e => e.type === 'swing' || e.type === 'refine');
  assert.ok(s && 'stroke' in s, 'no swing in ' + l.map(e => e.type));
  return s.stroke;
};
const kinds = (l: ThumbEvent[]) => [...new Set(l.map(e => e.type))].join(' ');

test('direction of the swipe is the direction of the shot', () => {
  for (const [deg, want] of [
    [0, 0],
    [-23, -0.5],
    [23, 0.5],
    [-46, -1],
    [60, 1],
    [90, 1],
    [-90, -1],
  ] as const) {
    const s = last(draw(straight(deg, 120), 0.11));
    assert.equal(s.up, true, `${deg}`);
    assert.ok(Math.abs(s.aim - want) < 0.1, `${deg}: aim ${s.aim}`);
    assert.ok(Math.abs(s.curve) < 0.3, `${deg}: curve ${s.curve}`);
  }
});
test('pulling the thumb back is a backspin stroke, also at an angle', () => {
  for (const [deg, want] of [
    [180, 0],
    [157, 0.5],
    [-157, -0.5],
    [134, 1],
    [-134, -1],
  ] as const) {
    const s = last(draw(straight(deg, 100), 0.12));
    assert.equal(s.up, false, `${deg}`);
    assert.ok(Math.abs(s.aim - want) < 0.12, `${deg}: aim ${s.aim}`);
  }
});
test('the swing starts before the swipe is over', () => {
  const l = draw(straight(0, 160), 0.16),
    i = l.findIndex(e => e.type === 'swing');
  assert.ok(l[i]!.t - 5 < 0.05, `after ${l[i]!.t - 5}`);
  assert.ok(l.slice(i + 1).some(e => e.type === 'refine'));
});
test('fast and gentle strokes are told apart', () => {
  assert.ok(last(draw(straight(0, 200), 0.07)).pace > 0.8);
  assert.ok(last(draw(straight(0, 60), 0.14)).pace < 0.2);
  const mid = last(draw(straight(0, 120), 0.1)).pace;
  assert.ok(mid > 0.2 && mid < 0.6, String(mid));
});
test('a bent swipe bends the ball the same way; the natural arc of a thumb does not', () => {
  assert.ok(last(draw(arc(0, 170, 100), 0.17)).curve > 0.5);
  assert.ok(last(draw(arc(0, 170, -100), 0.17)).curve < -0.5);
  for (const turn of [-30, -18, 18, 30]) {
    const c = last(draw(arc(10, 140, turn), 0.13)).curve;
    assert.ok(Math.abs(c) < 0.3, `${turn}: ${c}`);
  }
  assert.ok(last(draw(arc(180, 150, 100), 0.17)).curve < -0.3 || last(draw(arc(180, 150, 100), 0.17)).curve > 0.3);
});
test('holding first winds up, and the flick is measured from where the thumb rested', () => {
  const l = draw(straight(-30, 110), 0.09, 0.6),
    s = last(l);
  assert.equal(kinds(l), 'press hold swing refine bend shape');
  assert.ok(Math.abs(s.aim + 30 / 46) < 0.14, String(s.aim));
  const lift = draw(() => [0, 0], 0.01, 0.6);
  assert.equal(kinds(lift), 'press hold drop');
});
test('tap, tiny flick and nothing in between', () => {
  const T = draw(() => [0, 0], 0.05);
  assert.equal(kinds(T), 'press tap');
  assert.equal(T.at(-1)!.t, 5, 'a tap counts from when the finger landed');
  assert.equal(kinds(draw(straight(0, 15), 0.03, 0, 0.1)), 'press swing shape');
});
test('a trembling thumb never swings by itself', () => {
  assert.equal(kinds(draw(() => [0, 0], 0.01, 3, 1.6)), 'press hold drop');
  const creep = draw(k => [k * 45, k * -20], 3, 0.3, 0.3);
  assert.equal(kinds(creep), 'press hold drop', 'creeping slowly is not a swipe');
});
test('a window that loses the thumb lets go of what it has wound up, and the next touch starts anew', () => {
  const out: ThumbEvent[] = [],
    T = new Thumb(e => out.push(e));
  T.down(1, 700, 250, 5);
  for (let t = 5; t < 5.6; t += 1 / 120) T.tick(t);
  T.lose();
  assert.equal(kinds(out), 'press hold drop');
  T.up(1, 700, 100, 6);
  assert.equal(kinds(out), 'press hold drop', 'the lost thumb says nothing any more');
});
