// Two phones, simulated: each runs its own match, joined by a slow and uneven line.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain, type Player } from '../src/core/brain.ts';
import { STEP } from '../src/core/constants.ts';
import { Rng } from '../src/core/math.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { loop } from '../src/net/link.ts';
import { Online, read } from '../src/net/online.ts';

const who = (slip: number): Player => ({ skill: { react: 0.25, legs: 1.6, slip, read: 0.8, place: 0.5, tempo: 1, power: 0.8 }, taste: { drive: 4, curve: 1, chop: 1, drop: 0.3, block: 0.5, lob: 0.2, hard: 0.6, smash: 2 }, habit: { back: 0.3, serveChop: 0.3, serveCurve: 0.3 } });

function duel(delay: number, jitter: number, seconds: number, seed: number) {
  const r = new Rng(seed), line = loop({ delay, jitter, random: () => r.next() }); let t = 0;
  const make = (first: 0 | 1, link: typeof line.a, s: number) => { const m = new Match({ first, to: 11 }); return { m, net: new Online(m, link, () => t, { look: 'hero', hand: 1 }), brain: new Brain(m, 0, who(0.12), s), events: [] as GameEvent[], gaps: [] as number[] }; };
  const a = make(0, line.a, seed + 1), b = make(1, line.b, seed + 2);
  for (; t < seconds && (a.m.phase !== 'over' || b.m.phase !== 'over'); t += STEP) {
    line.tick(t);
    for (const x of [a, b]) { x.net.step(); x.brain.step(); const was = { ...x.m.ball }; x.m.step(); for (const e of x.m.drain()) { x.events.push(e); x.net.on(e); if (e.type === 'hit' && e.side === 1 && e.shot !== 'serve') x.gaps.push(Math.hypot(e.x - was.x, e.z - was.z)); } }
  }
  return { a, b, t };
}

for (const [name, delay, jitter] of [['a good line', 0.02, 0.005], ['a slow, uneven line', 0.08, 0.04]] as const)
  test(`two phones agree on every point over ${name}`, () => {
    const { a, b, t } = duel(delay, jitter, 1500, 7);
    assert.equal(a.m.phase, 'over', `not finished after ${t.toFixed(0)} s at ${a.m.score}`); assert.equal(b.m.phase, 'over');
    assert.deepEqual(a.m.score, [b.m.score[1], b.m.score[0]]);
    const points = (x: typeof a) => x.events.filter(e => e.type === 'point').map(e => (e.type === 'point' ? `${e.why} ${e.rally}` : ''));
    assert.deepEqual(points(a), points(b)); assert.ok(points(a).length >= 11);
    // Where the ball jumps to when the answer arrives: hidden by the flash of the hit as long as it is small.
    const gaps = [...a.gaps, ...b.gaps].sort((x, y) => x - y); assert.ok(gaps.length > 40); assert.ok(gaps[Math.floor(gaps.length / 2)]! < 0.2, `usual jump ${gaps[Math.floor(gaps.length / 2)]!.toFixed(2)} m`);
  });

test('an incoming ball flies at its true speed, only the one flying away is slowed', () => {
  const { a } = duel(0.08, 0.02, 60, 3); assert.ok(a.m.away < 1 && a.m.away >= 0.6); assert.ok(a.net.trip > 0.12 && a.net.trip < 0.24, `measured ${a.net.trip}`);
});

test('nonsense from the line is dropped', () => {
  const ball = { x: 0, y: 1, z: 1.5, vx: 0, vy: 1, vz: -4, top: 0, side: 0 }, hit = { k: 'hit', ball, shot: 'drive', grade: 'good', charge: 0, stretch: 0, rally: 3 };
  assert.ok(read(hit));
  for (const bad of [null, 4, 'hit', [], {}, { k: 'boom' }, { ...hit, ball: null }, { ...hit, ball: { ...ball, vz: 900 } }, { ...hit, ball: { ...ball, x: NaN } }, { ...hit, ball: { ...ball, y: '1' } }, { ...hit, shot: 'laser' }, { ...hit, rally: Infinity }, { k: 'pose', x: 99, z: 1, charge: 0 }, { k: 'point', mine: 1, why: 'out' }]) assert.equal(read(bad), null, JSON.stringify(bad));
});
