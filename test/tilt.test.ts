// Turns a phone in space the way hands do, converts that to the sensor's angles, and checks what the game makes of it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Tilt } from '../src/input/tilt.ts';

type M = number[][];
const R = Math.PI / 180;
const mul = (a: M, b: M): M => a.map(r => [0, 1, 2].map(j => r[0]! * b[0]![j]! + r[1]! * b[1]![j]! + r[2]! * b[2]![j]!));
const rot = (axis: 'x' | 'y' | 'z', deg: number): M => { const c = Math.cos(deg * R), s = Math.sin(deg * R); return { x: [[1, 0, 0], [0, c, -s], [0, s, c]], y: [[c, 0, s], [0, 1, 0], [-s, 0, c]], z: [[c, -s, 0], [s, c, 0], [0, 0, 1]] }[axis]; };

/**
 * turns are given in the directions of the PICTURE (x right, y up, z out of the glass); grip: 0 flat on the table, 90 upright.
 * angle 90: held in landscape with the top of the phone to the left; 270: to the right; 0: upright, but the picture may still be turned.
 */
function sensor(grip: number, angle: number, turns: ['x' | 'y' | 'z', number][]): [number, number, number] {
  let m = mul(rot('z', 130), rot('x', grip));
  for (const [axis, deg] of turns) m = mul(m, rot(axis, deg));
  m = mul(m, rot('z', angle)); // from the picture's axes to the phone's own
  const b = Math.asin(Math.max(-1, Math.min(1, m[2]![1]!))), up = m[2]![2]! >= 0, k = up ? 1 : -1;
  return [Math.atan2(-m[0]![1]! * k, m[1]![1]! * k) / R, (up ? b : (b >= 0 ? Math.PI : -Math.PI) - b) / R, Math.atan2(-m[2]![0]! * k, m[2]![2]! * k) / R];
}
function hold(angle: number, grip: number, turns: ['x' | 'y' | 'z', number][], frames = 40, T = new Tilt()) {
  let t = 0;
  for (let i = 0; i < 30; i++) T.feed(...sensor(grip, angle, []), angle, t += 1 / 60);
  for (let i = 0; i < 8; i++) T.feed(...sensor(grip, angle, turns.map(([a, d]) => [a, d * (i + 1) / 8])), angle, t += 1 / 60);
  for (let i = 0; i < frames; i++) T.feed(...sensor(grip, angle, turns), angle, t += 1 / 60);
  return T;
}

for (const angle of [90, 270, 0]) for (const grip of [8, 30, 50, 70, 85]) test(`steering and tipping, phone at ${grip} degrees, picture turned by ${angle}`, () => {
  assert.ok(hold(angle, grip, [['z', -17]]).x > 0.93, 'clockwise like a wheel is right');
  assert.ok(hold(angle, grip, [['z', 17]]).x < -0.93, 'counterclockwise is left');
  assert.ok(hold(angle, grip, [['y', 17]]).x > 0.93, 'right side down is right');
  assert.ok(hold(angle, grip, [['x', -13]]).y > 0.93, 'top edge away is forward');
  assert.ok(hold(angle, grip, [['x', 13]]).y < -0.93, 'top edge closer is back');
  assert.ok(Math.abs(hold(angle, grip, [['z', -17]]).y) < 0.1, 'steering does not walk forward');
  assert.ok(Math.abs(hold(angle, grip, [['x', -13]]).x) < 0.1, 'tipping does not walk sideways');
});

test('half a turn is about half the way, and small tremors do nothing', () => {
  const T = hold(90, 45, [['z', -8.5]]);
  assert.ok(T.x > 0.38 && T.x < 0.55, String(T.x));
  let t = 9, most = 0; const S = hold(90, 45, []);
  for (let i = 0; i < 600; i++) { S.feed(...sensor(45, 90, [['z', Math.sin(i * 0.9) * 0.9], ['x', Math.cos(i * 1.3) * 0.9]]), 90, t += 1 / 60); most = Math.max(most, Math.abs(S.x), Math.abs(S.y)); }
  assert.ok(most < 0.06, `tremble moved the player by ${most}`);
});

test('it reacts within four frames', () => {
  const T = new Tilt(); let t = 0;
  for (let i = 0; i < 30; i++) T.feed(...sensor(45, 90, []), 90, t += 1 / 60);
  for (let i = 0; i < 4; i++) T.feed(...sensor(45, 90, [['z', -17]]), 90, t += 1 / 60);
  assert.ok(T.x > 0.8, String(T.x));
});

test('a slowly changing grip is followed, a deliberate lean is not', () => {
  const T = hold(90, 45, []); let t = 9;
  for (let i = 0; i < 60 * 60; i++) T.feed(...sensor(45 + i / 180, 90, []), 90, t += 1 / 60); // 20 degrees in a minute
  assert.ok(Math.abs(T.y) < 0.35, `after a slow drift ${T.y}`);
  assert.ok(hold(90, 45, [['z', -14]], 60 * 6).x > 0.7, 'leaning for six seconds still counts');
  assert.ok(Math.abs(hold(90, 45, [['z', -40]], 60 * 6).x) < 0.2, 'a phone that stays turned far away is a new grip');
});

test('a phone lying still that sends hardly any samples still learns its grip', () => {
  const T = new Tilt();
  T.feed(...sensor(45, 90, []), 90, 1); T.feed(...sensor(45, 90, []), 90, 1.4);
  for (let i = 1; i <= 8; i++) T.feed(...sensor(45, 90, [['z', -17]]), 90, 3 + i / 60);
  assert.ok(T.x > 0.8, String(T.x));
});

test('a thumb that rocks the phone while swiping hardly moves the player', () => {
  const rock = (steady: boolean) => {
    const T = hold(0, 50, []); let t = 9, most = 0; T.feed(...sensor(50, 0, []), 0, t);
    if (steady) T.steady(t, 0.2);
    for (let i = 1; i <= 24; i++) { const k = i <= 9 ? Math.sin(i / 9 * Math.PI) : 0; T.feed(...sensor(50, 0, [['x', -7 * k], ['z', 6 * k]]), 0, t += 1 / 60); most = Math.max(most, Math.abs(T.x), Math.abs(T.y)); }
    return most;
  };
  const free = rock(false), steady = rock(true);
  assert.ok(steady < 0.22 && steady < free * 0.45, `${steady} against ${free}`);
});

test('steering during a swipe arrives a moment later, but it arrives', () => {
  const T = hold(0, 50, []); let t = 9; T.feed(...sensor(50, 0, []), 0, t); T.steady(t, 0.2);
  for (let i = 0; i < 18; i++) T.feed(...sensor(50, 0, [['z', -17]]), 0, t += 1 / 60);
  assert.ok(T.x > 0.9, String(T.x));
});
