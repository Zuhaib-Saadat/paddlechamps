// Two phones, simulated: each runs its own match, joined by a slow and uneven line that also breaks, while both players keep pausing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain, type Player } from '../src/core/brain.ts';
import { STEP, type Side } from '../src/core/constants.ts';
import { Rng } from '../src/core/math.ts';
import { Match } from '../src/core/match.ts';
import { Duel, TO, isOver, serverAt } from '../src/net/duel.ts';
import { loop, type Link } from '../src/net/link.ts';
import { VERSION, read } from '../src/net/online.ts';

const who = (slip: number): Player => ({ skill: { react: 0.25, legs: 1.6, slip, read: 0.8, place: 0.5, tempo: 1, power: 0.8 }, taste: { drive: 4, curve: 1, chop: 1, drop: 0.3, block: 0.5, lob: 0.2, hard: 0.6, smash: 2 }, habit: { back: 0.3, serveChop: 0.4, serveCurve: 0.4 } });

/** One phone with somebody who plays, pauses now and then and always comes back. */
class Phone {
  duel: Duel; m: Match | null = null; brain: Brain | null = null; over: [number, number][] = []; points: string[] = []; gaps: number[] = []; starts: { n: number; score: string; server: Side }[] = []; holds: string[] = [];
  /** When they are ready again, or null while nothing is needed. */
  back: number | null = null; paused = false; done = false;
  private now: () => number; private seed: number; private r: Rng;
  constructor(link: Link, now: () => number, seed: number) {
    this.now = now; this.seed = seed; this.r = new Rng(seed + 99);
    this.duel = new Duel(link, now, { look: 'hero', hand: 1 }, {
      start: o => { this.starts.push({ n: o.n, score: o.score.join(), server: o.server }); this.back = null; this.paused = this.done = false; this.m = new Match({ first: o.server, to: TO }); this.m.score[0] = o.score[0]; this.m.score[1] = o.score[1]; this.brain = new Brain(this.m, 0, who(0.16), this.seed++); return this.m; },
      held: why => { this.holds.push(why); this.back = null; }, finish: s => { this.done = true; this.over.push([...s]); }, news: () => {},
    });
  }
  pause(why: 'pause' | 'away') { this.duel.hold(why); this.paused = true; this.back = this.now() + 0.5 + this.r.next() * 3; }
  /** What the game does with it: whoever is not paused gets ready as soon as the other one is there. */
  live(t: number) {
    const d = this.duel; d.beat();
    if (!d.playing && !d.mine && d.other && !d.away && !this.done && this.back === null) this.back = t + 1.2;
    if (this.back !== null && t >= this.back) { this.back = null; this.paused = false; d.ready(); }
  }
  step() {
    if (!this.duel.playing) return; const m = this.m!; this.duel.step(); this.brain!.step(); m.step();
    for (const e of m.drain()) { this.duel.on(e); if (e.type === 'point') this.points.push(e.score.join()); if (e.type === 'over') { this.done = true; this.over.push([...e.score]); } }
  }
}
interface Trouble { delay: number; jitter: number; seed: number; pauses?: number; cuts?: number; most?: number }
function play({ delay, jitter, seed, pauses = 0, cuts = 0, most = 1500 }: Trouble) {
  const r = new Rng(seed), line = loop({ delay, jitter, random: () => r.next() }); let t = 0, joinAt = 0.1;
  const a = new Phone(line.a, () => t, seed + 1), b = new Phone(line.b, () => t, seed + 2), both = [a, b];
  for (; t < most && !(a.done && b.done); t += STEP) {
    if (joinAt && t >= joinAt) { joinAt = 0; a.duel.joined(0); b.duel.joined(1); }
    const was = both.map(x => (x.duel.playing && x.m!.phase === 'rally' && x.m!.hitter === 0 ? { ...x.m!.ball } : null));
    line.tick(t);
    // Where the ball jumps to when the answer arrives.
    both.forEach((x, i) => { const w = was[i], b = x.m?.ball; if (w && b && x.duel.playing && x.m!.phase === 'rally' && x.m!.hitter === 1) x.gaps.push(Math.hypot(b.x - w.x, b.y - w.y, b.z - w.z)); });
    for (const x of both) { x.live(t); x.step(); if (!x.paused && x.m && !x.done && r.next() < pauses * STEP) x.pause(r.next() < 0.5 ? 'pause' : 'away'); }
    if (!joinAt && r.next() < cuts * STEP) { line.cut(); a.duel.lost(); b.duel.lost(); joinAt = t + 0.3 + r.next() * 2; }
  }
  return { a, b, t };
}
const mirror = (s: string) => s.split(',').reverse().join();
function agree(o: ReturnType<typeof play>, note: string) {
  const { a, b, t } = o; assert.ok(a.done && b.done, `${note}: not finished after ${t.toFixed(0)} s, ${a.duel.score} against ${b.duel.score}, playing ${a.duel.playing} ${b.duel.playing}`);
  assert.equal(a.over.at(-1)!.join(), mirror(b.over.at(-1)!.join()), note); assert.ok(isOver(a.over.at(-1)!), note); assert.equal(a.over.length, 1, note); assert.equal(b.over.length, 1, note);
}

for (const [name, delay, jitter] of [['a good line', 0.02, 0.005], ['a slow, uneven line', 0.08, 0.04], ['a very slow line', 0.2, 0.08]] as const)
  test(`two phones agree on every point over ${name}`, () => {
    const gaps: number[] = [];
    for (let seed = 1; seed <= 4; seed++) { const o = play({ delay, jitter, seed: seed * 7 }); agree(o, `seed ${seed}`); assert.deepEqual(o.a.points, o.b.points.map(mirror)); assert.equal(o.a.starts.length, 1); gaps.push(...o.a.gaps, ...o.b.gaps); }
    // Hidden by the flash of the hit as long as it is small.
    gaps.sort((x, y) => x - y); const usual = gaps[Math.floor(gaps.length / 2)]!; assert.ok(gaps.length > 40); assert.ok(usual > 0.001, 'measured nothing'); assert.ok(usual < (delay > 0.1 ? 0.5 : 0.2), `usual jump ${usual.toFixed(2)} m`);
  });

test('pauses at the worst moments and broken lines never lose a point or stop the match for good', () => {
  let holds = 0, again = 0;
  for (let seed = 1; seed <= 40; seed++) { const o = play({ delay: 0.02 + (seed % 5) * 0.035, jitter: 0.02, seed: seed * 13, pauses: 0.05, cuts: 0.03, most: 3000 }); agree(o, `seed ${seed * 13}`); holds += o.a.holds.length + o.b.holds.length; again += o.a.starts.length;
    // Both begin every part of the match with the same score and the same server.
    const A = o.a.starts, B = o.b.starts; assert.equal(A.at(-1)!.score, mirror(B.at(-1)!.score)); for (const x of A) for (const y of B) if (x.score === mirror(y.score)) assert.notEqual(x.server, y.server); }
  assert.ok(holds > 100 && again > 150, `too little trouble to mean anything: ${holds} stops, ${again} starts`);
});

test('a rematch starts from nil and the other one serves first', () => {
  let t = 0; const line = loop({ delay: 0.03 }), a = new Phone(line.a, () => t, 1), b = new Phone(line.b, () => t, 2); a.duel.joined(0); b.duel.joined(1);
  const go = (secs: number, until: () => boolean) => { for (const end = t + secs; t < end && !until(); t += STEP) { line.tick(t); for (const x of [a, b]) { x.live(t); x.step(); } } };
  go(1500, () => a.done && b.done); assert.ok(a.done && b.done); assert.equal(a.starts[0]!.server, 0); assert.equal(b.starts[0]!.server, 1);
  b.duel.ready(); go(1, () => false); assert.ok(a.duel.theirs, 'the wish has not arrived'); assert.equal(a.starts.length, 1); a.duel.ready(); go(1, () => false);
  assert.equal(a.starts[1]!.n, 1); assert.equal(a.starts[1]!.score, '0,0'); assert.equal(b.starts[1]!.score, '0,0'); assert.equal(a.starts[1]!.server, 1); assert.equal(b.starts[1]!.server, 0);
});

test('whoever loads the page again gets the score back', () => {
  let t = 0; const line = loop({ delay: 0.03 }), a = new Phone(line.a, () => t, 5); let b = new Phone(line.b, () => t, 6); a.duel.joined(0); b.duel.joined(1);
  const go = (secs: number, until = () => false) => { for (const end = t + secs; t < end && !until(); t += STEP) { line.tick(t); for (const x of [a, b]) { x.live(t); x.step(); } } };
  go(900, () => !!a.m && a.m.score[0] + a.m.score[1] >= 5); const was = a.m!.score.join(); line.cut(); a.duel.lost(); b = new Phone(line.b, () => t, 8); go(0.5); a.duel.joined(0); b.duel.joined(1); go(3);
  assert.equal(a.starts.at(-1)!.score, was); assert.equal(b.starts.at(-1)!.score, mirror(was)); go(900, () => a.done && b.done); assert.deepEqual(a.over[0], [...b.over[0]!].reverse());
});

test('a different version is noticed instead of misunderstood', () => {
  let t = 0; const line = loop({ delay: 0.03 }), a = new Phone(line.a, () => t, 5), b = new Phone(line.b, () => t, 6); a.duel.joined(0); b.duel.joined(1);
  const go = (secs: number) => { for (const end = t + secs; t < end; t += STEP) { line.tick(t); for (const x of [a, b]) { x.live(t); x.step(); } } };
  go(5); assert.ok(a.duel.playing); b.duel.hold('pause'); go(0.2); assert.ok(a.duel.away && !a.duel.playing); a.duel.joined(0); line.b.send({ k: 'hi', v: VERSION + 1, something: 'new' }); go(0.2); assert.equal(a.duel.gap, 1); a.duel.ready(); assert.equal(a.duel.mine, null);
});

test('who serves follows from the score, just as in the match itself', () => {
  for (let seed = 1; seed <= 30; seed++) { const r = new Rng(seed), first = (seed % 2) as Side, m = new Match({ first, to: TO }); while (m.phase !== 'over') { assert.equal(m.server, serverAt(m.score, first), m.score.join()); m.remote = 1; m.phase = 'rally'; m.hears({ k: 'point', mine: r.next() < 0.5, why: 'out' }); const p = m.t; while (m.t < p + 2.2 && m.score.every(x => x < 99)) m.step(); if (isOver(m.score)) break; } assert.ok(isOver(m.score)); }
});

test('an incoming ball flies at its true speed, only the one flying away is slowed', () => {
  const { a } = play({ delay: 0.08, jitter: 0.02, seed: 3, most: 60 }); assert.ok(a.m!.away < 1 && a.m!.away >= 0.6); assert.ok(a.duel.trip > 0.12 && a.duel.trip < 0.24, `measured ${a.duel.trip}`);
});

test('nonsense from the line is dropped', () => {
  const ball = { x: 0, y: 1, z: 1.5, vx: 0, vy: 1, vz: -4, top: 0, side: 0 }, hit = { k: 'hit', ball, shot: 'drive', grade: 'good', charge: 0, stretch: 0, rally: 3 }, hi = { k: 'hi', v: VERSION, look: 'hero', hand: 1, e: 0, n: 0, score: [0, 0] };
  assert.ok(read(hit)); assert.ok(read(hi));
  for (const bad of [null, 4, 'hit', [], {}, { k: 'boom' }, { ...hit, ball: null }, { ...hit, ball: { ...ball, vz: 900 } }, { ...hit, ball: { ...ball, x: NaN } }, { ...hit, ball: { ...ball, y: '1' } }, { ...hit, shot: 'laser' }, { ...hit, rally: -1 }, { k: 'pose', x: 99, z: 1, charge: 0 }, { k: 'point', mine: 1, why: 'out' }, { k: 'miss', why: 'bored' }, { ...hi, hand: 2 }, { ...hi, score: [1, 1000] }, { ...hi, e: 0.5 }, { k: 'set', e: 1, n: 0 }, { k: 'set', e: 1, n: 0, score: [0, '7'] }, { k: 'hold', e: 1, why: 'lunch' }, { k: 'score', score: [1] }]) assert.equal(read(bad), null, JSON.stringify(bad));
});
