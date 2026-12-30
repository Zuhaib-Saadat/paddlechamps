import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newBall } from '../src/core/ball.ts';
import { CEILING, LEAD, STEP, type Side } from '../src/core/constants.ts';
import { LOCK, Match, type GameEvent, type Help } from '../src/core/match.ts';
import { swipe, tap, type Stroke } from '../src/core/shots.ts';
import { aimAt } from '../src/core/solver.ts';

/** The opponent plays a ball that lands at x (my right is +) and `depth` metres behind the net. */
function feed(m: Match, x = 0, depth = 0.95, speed = 3.7, top = 0.5, side = 0) {
  const b = Object.assign(newBall(), { x: 0, y: 1.05, z: 1.53, top, side }), L = aimAt(b, { x: -x, z: -depth }, speed, top, side, 0.08);
  m.place(1, { ...b, x: 0, z: -1.53, vx: -L.vx, vy: L.vy, vz: -L.vz }, 'drive', { top, side });
}
const newMatch = (help: Partial<Help> = {}) => new Match({ endless: true, first: 1, help: [help, {}] });
/** Steps on until it is so, but not for ever. */
function wait(m: Match, done: () => boolean) { for (let i = 0; i < 1200; i++) { if (done()) return; m.step(); } assert.fail('waited too long'); }
/** Runs until something of this type happens; gives all events up to then. */
function until(m: Match, type: GameEvent['type'], most = 6): GameEvent[] {
  const all: GameEvent[] = []; for (let i = 0; i < most / STEP; i++) { m.step(); all.push(...m.drain()); if (all.some(e => e.type === type)) return all; }
  assert.fail(`no ${type} within ${most} s, only ${all.map(e => e.type)}`);
}
const find = <T extends GameEvent['type']>(l: GameEvent[], type: T) => l.find(e => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
/** Swings `off` seconds away from the best moment. */
function hitAt(off: number, stroke: Stroke, o: { x?: number; depth?: number; speed?: number; top?: number; help?: Partial<Help>; stand?: [number, number] } = {}) {
  const m = newMatch({ feet: 0.8, ...o.help }); if (o.stand) { m.move(0, ...o.stand); for (let i = 0; i < 90; i++) m.step(); m.drain(); }
  feed(m, o.x ?? 0.3, o.depth, o.speed, o.top);
  for (let i = 0; i < 400; i++) { const inc = m.incoming[0]; if (inc && m.t >= inc.t - LEAD + off - STEP / 2) { m.swing(0, stroke, m.t); break; } m.step(); }
  const swungAt = m.t, all = until(m, 'point');
  return { m, all, hit: find(all, 'hit'), whiff: find(all, 'whiff'), point: find(all, 'point')!, swungAt, bounce: all.filter(e => e.type === 'bounce' && e.side === 1)[0] as Extract<GameEvent, { type: 'bounce' }> | undefined };
}

test('timing decides how a shot turns out', () => {
  const on = hitAt(0, swipe({ aim: 0.6 })); assert.equal(on.hit?.grade, 'perfect'); assert.ok(on.bounce, 'a perfect shot is in');
  assert.equal(hitAt(0.08, swipe()).hit?.grade, 'good'); assert.equal(hitAt(-0.13, swipe()).hit?.grade, 'early'); assert.equal(hitAt(0.14, swipe()).hit?.grade, 'late');
  for (const [off, why] of [[-0.3, 'early'], [0.21, 'late']] as const) { const r = hitAt(off, swipe()); assert.equal(r.hit, undefined); assert.equal(r.whiff?.why, why); assert.equal(r.point.winner, 1); assert.equal(r.point.why, 'missed'); }
});
test('a perfect shot goes where it was aimed; late slides outwards, early is pulled across the body', () => {
  const x = (off: number) => hitAt(off, swipe({ aim: 0 }), { x: 0.4 }).bounce!.x;
  assert.ok(x(0.13) > x(0) + 0.1, `late ${x(0.13)} on time ${x(0)}`); assert.ok(x(-0.13) < x(0) - 0.05, `early ${x(-0.13)}`);
  const right = hitAt(0, swipe({ aim: 1 })).bounce!, left = hitAt(0, swipe({ aim: -1 })).bounce!; assert.ok(right.x > 0.7 && left.x < -0.7);
});
test('aiming at the outer corner and being late sends it out; the same mistake to the middle stays in', () => {
  assert.equal(hitAt(0.14, swipe({ aim: 1 }), { x: 0.4 }).point.why, 'out'); assert.ok(hitAt(0.14, swipe({ aim: -0.2 }), { x: 0.4 }).bounce);
});
test('a wound up shot is much faster, and misses where a normal one would still have been good', () => {
  const soft = hitAt(0, swipe({ pace: 0.5 })), hard = hitAt(0, swipe({ pace: 0.5, charge: 1 })); assert.ok(hard.hit!.speed > soft.hit!.speed * 1.35, `${hard.hit!.speed} ${soft.hit!.speed}`);
  assert.ok(hitAt(0.13, swipe()).hit); assert.ok(hitAt(0.13, swipe({ charge: 1 })).whiff); assert.ok(hitAt(-0.13, swipe({ charge: 1 })).whiff);
});
test('a tap is the most forgiving stroke', () => { assert.ok(hitAt(0.18, swipe()).whiff); assert.ok(hitAt(0.18, tap()).hit); assert.equal(hitAt(0, tap()).hit!.shot, 'block'); });
test('backspin falls off a plain block into the net, but can be lifted or pushed back', () => {
  const chopped = { top: -0.85, speed: 3.3, depth: 0.8 };
  assert.match(hitAt(0.08, tap(), chopped).point.why, /net|short/); assert.ok(hitAt(0.08, swipe(), chopped).bounce); assert.ok(hitAt(0.08, swipe({ up: false }), chopped).bounce);
});
test('chopping a topspin ball makes it sit up', () => {
  const y = (s: Stroke) => { const m = newMatch({ feet: 0.8 }); feed(m, 0.3, 0.95, 3.9, 0.75); wait(m, () => m.t >= m.incoming[0]!.t - LEAD + 0.06); m.swing(0, s, m.t); until(m, 'hit'); return m.incoming[1]!.y; };
  assert.ok(y(swipe({ up: false })) > y(swipe()) + 0.1, `${y(swipe({ up: false }))} ${y(swipe())}`);
});
test('the ball is hit almost as soon as the thumb moves', () => {
  const m = newMatch({ feet: 0.8, lag: 0.055 }); feed(m, 0.3); wait(m, () => m.t >= m.incoming[0]!.t); // the thumb, delayed by finger and screen, arrives as the ball does
  const at = m.t; m.swing(0, swipe(), at); const l = until(m, 'hit'); assert.ok(m.t - at < 0.035, `${m.t - at}`); assert.equal(find(l, 'hit')!.grade, 'perfect');
});
test('the rest of the swipe still steers the ball just after contact', () => {
  const land = (then: number | null) => { const m = newMatch({ feet: 0.8 }); feed(m, 0.3); wait(m, () => m.t >= m.incoming[0]!.t - LEAD); m.swing(0, swipe({ aim: 0 }), m.t); until(m, 'hit'); m.step(); m.step(); if (then !== null) m.refine(0, swipe({ aim: then })); const l = until(m, 'bounce'); return (find(l, 'bounce')!).x; };
  assert.ok(land(0.9) > land(null) + 0.35 && land(-0.9) < land(null) - 0.35);
});
test('wide balls need footwork: out of reach from the middle, reached by moving, and the feet help a little', () => {
  const wide = { x: 0.85, speed: 3.6 };
  assert.ok(hitAt(0, swipe(), { ...wide, help: { feet: 0 }, stand: [-0.4, 1.95] }).whiff, 'standing on the wrong side'); assert.ok(hitAt(0, swipe(), { ...wide, help: { feet: 0 }, stand: [0.6, 1.95] }).hit, 'standing there');
  assert.ok(hitAt(0, swipe(), { ...wide, help: { feet: 0.4 }, stand: [0, 1.95] }).hit, 'with help from the middle');
});
test('short balls need a step forward', () => {
  const short = { depth: 0.32, speed: 2.3, top: -0.6, help: { feet: 0 } };
  assert.ok(hitAt(0, swipe({ up: false }), { ...short, stand: [0, 2.7] }).whiff); assert.ok(hitAt(0, swipe({ up: false }), { ...short, stand: [0, 1.6] }).hit);
});
test('leaning in: tipping forward reaches a short ball from the normal place, which standing back does not', () => {
  const short = { depth: 0.3, speed: 2.2, top: -0.7 }, far = (z: number) => { const m = newMatch({ feet: 0 }); for (let i = 0; i < 60; i++) m.step(); feed(m, 0.36, short.depth, short.speed, short.top); m.move(0, 0, z); let over = 0; for (let i = 0; i < 400 && m.receiver === 0 && m.incoming[0] && m.t < m.incoming[0]!.t; i++) { m.step(); over = Math.max(over, m.players[0].over); } return { over, reach: m.incoming[0]!.reach, body: m.players[0].z }; };
  const near = far(1.57), back = far(2.4); assert.ok(near.reach && near.over > 0.3, JSON.stringify(near)); assert.ok(near.body >= 1.6, 'the feet stay behind the table'); assert.ok(!back.reach && back.over < 0.01, JSON.stringify(back));
  const m = newMatch({ feet: 0.38 }); m.move(0, 0, 1.57); feed(m, 0.36, 1, 4); let over = 0; for (let i = 0; i < 200; i++) { m.step(); over = Math.max(over, m.players[0].over); } assert.equal(over, 0, 'an ordinary ball needs no leaning');
});
test('a high ball is hit on its way down, wherever the player stands, and no shot leaves the picture', () => {
  for (const z of [1.57, 1.95, 2.6]) {
    const m = newMatch({ feet: 0.38 }), b = Object.assign(newBall(), { x: 0, y: 1.05, z: 2.2, top: 0.25 }), L = aimAt(b, { x: 0, z: -0.7 }, 1.1, 0.25, 0, 0.75); m.place(1, { ...b, x: 0, z: -2.2, vx: -L.vx, vy: L.vy, vz: -L.vz }, 'lob', { top: 0.25, side: 0 }); m.move(0, 0, z);
    let top = 0; const inc = () => m.incoming[0]!; assert.ok(inc().tall); while (m.t < inc().t - STEP / 2) { m.step(); top = Math.max(top, m.ball.y); }
    assert.ok(m.ball.vy < 0, 'coming down'); assert.ok(m.ball.y < 1.6 && m.ball.y > 0.8, `at ${m.ball.y}`); assert.ok(inc().reach, `reached from ${z}`); assert.ok(top > 1.9 && top < CEILING + 0.05, `up to ${top}`);
  }
});
test('lobs are high balls and drives are not', () => {
  const tall = (speed: number, clear: number) => { const m = newMatch(), b = Object.assign(newBall(), { x: 0, y: 1.05, z: 2.2, top: 0.25 }), L = aimAt(b, { x: 0, z: -1.1 }, speed, 0.25, 0, clear); m.place(1, { ...b, x: 0, z: -2.2, vx: -L.vx, vy: L.vy, vz: -L.vz }, 'lob', { top: 0.25, side: 0 }); return m.incoming[0]!.tall; };
  assert.equal(tall(2.75, 0.75), true); assert.equal(tall(4.4, 0.08), false);
});
test('stepping back buys time', () => { const t = (z: number) => { const m = newMatch(); m.move(0, 0, z); for (let i = 0; i < 120; i++) m.step(); feed(m, 0, 1, 5); return m.incoming[0]!.t - m.t; }; assert.ok(t(2.7) > t(1.8) + 0.12, `${t(2.7)} ${t(1.8)}`); });
test('nobody hits twice, before the bounce or out of turn', () => {
  const m = newMatch({ feet: 0.8 }); feed(m, 0.3); m.swing(0, swipe(), m.t); const early = until(m, 'point'); assert.ok(!find(early, 'hit')); assert.ok(find(early, 'whiff'));
  const n = newMatch({ feet: 0.8 }); feed(n, 0.3); wait(n, () => n.t >= n.incoming[0]!.t - LEAD); n.swing(0, swipe(), n.t); until(n, 'hit'); for (let i = 0; i < 30; i++) { n.step(); n.swing(0, swipe(), n.t); } assert.equal(n.drain().filter(e => e.type === 'hit').length, 0);
});

test('serving: thrown up, caught again if nobody swings, and a quick swipe is enough', () => {
  const m = new Match(); for (let i = 0; i < 10; i++) m.step(); assert.ok(m.toss(0)); const l = until(m, 'catch'); assert.ok(!find(l, 'point')); assert.equal(m.phase, 'serve');
  for (let i = 0; i < 60; i++) m.step(); m.swing(0, swipe({ aim: 0.5 }), m.t); const s = until(m, 'point'), hit = find(s, 'hit')!; assert.equal(hit.shot, 'serve'); assert.equal(hit.grade, 'good');
  assert.deepEqual(s.filter(e => e.type === 'bounce').slice(0, 2).map(e => (e as { side: Side }).side), [0, 1]); assert.equal(find(s, 'point')!.why, 'ace'); assert.deepEqual(m.score, [1, 0]);
  const n = new Match(); n.toss(0); wait(n, () => n.t >= 0.7 - LEAD); n.swing(0, swipe(), n.t); assert.equal(find(until(n, 'hit'), 'hit')!.grade, 'perfect');
});
test('every serve is good, even a badly timed one: only slower and easier to attack', () => {
  const run = (off: number, s: Stroke) => { const m = new Match(); m.toss(0); wait(m, () => m.t >= 0.7 - LEAD + off); m.swing(0, s, m.t); const l = until(m, 'point'); return { why: find(l, 'point')!.why, speed: find(l, 'hit')!.speed }; };
  for (const s of [swipe(), swipe({ up: false, pace: 0 }), swipe({ curve: 1, aim: -1 }), swipe({ curve: -1, aim: 1, up: false, pace: 1 }), tap()]) for (const off of [-0.3, -0.1, 0, 0.1, 0.14]) assert.equal(run(off, s).why, 'ace', `${JSON.stringify(s)} at ${off}`);
  assert.ok(run(0, swipe()).speed > run(0.14, swipe()).speed);
});
test('two serves each, one each at the end, and a lead of two to win', () => {
  const m = new Match({ to: 5 }), servers: Side[] = []; let over: GameEvent | undefined;
  const winners: Side[] = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0]; // 4-4, 5-5, then two in a row
  for (const w of winners) { servers.push(m.server); (m as unknown as { phase: string; hitter: Side }).phase = 'rally'; (m as unknown as { point(w: Side, why: string): void }).point(w, 'out'); const l = m.drain(); over = find(l, 'over') ?? over; if (m.phase !== 'over') until(m, 'ready'); }
  assert.deepEqual(servers, [0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 1]); assert.ok(over && over.type === 'over' && over.winner === 0); assert.deepEqual(m.score, [7, 5]);
});
test('legs: quick, and they stop where they should', () => {
  const m = newMatch(); m.move(0, 1.2, 1.95); let far = 0; wait(m, () => m.players[0].x >= 1.1); const t = m.t; for (let i = 0; i < 200; i++) { m.step(); far = Math.max(far, m.players[0].x); }
  assert.ok(t < 0.55, `took ${t}`); assert.ok(far < 1.215, `overshot to ${far}`); assert.ok(Math.abs(m.players[0].x - 1.2) < 0.01);
});
test('the ring can be trusted: shortly before contact the best moment no longer moves, however the player runs about', () => {
  for (const run of [[-1, 1.6], [1.2, 2.9], [0, 1.6], [0.4, 2.8]] as const) {
    const m = newMatch({ feet: 0.38 }); for (let i = 0; i < 60; i++) m.step(); feed(m, 0.3, 0.9, 3.8); let fixed: number | null = null, steps = 0;
    for (let i = 0; i < 300 && m.receiver === 0; i++) {
      m.step(); const inc = m.incoming[0]; if (!inc) break; if (inc.t < m.t) break;
      if (inc.t - m.t < LOCK - STEP * 2) { fixed ??= inc.t; assert.ok(Math.abs(inc.t - fixed) < 1e-9, `moved by ${((inc.t - fixed) * 1000).toFixed(0)} ms`); steps++; m.move(0, run[0], run[1]); }
    }
    assert.ok(steps > 20, 'the ball was on its way long enough');
  }
});
