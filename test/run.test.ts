import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain } from '../src/core/brain.ts';
import { FEET } from '../src/core/help.ts';
import { Match, RELAY, type GameEvent } from '../src/core/match.ts';
import { MARKS, RUN, Run, need, type RunEvent } from '../src/core/run.ts';
import type { Grade, ShotKind } from '../src/core/shots.ts';
import { PLACES } from '../src/render/places.ts';
import { ROUND, Road, late, warm } from '../src/road.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE } from '../tools/human.ts';
import { trip } from '../tools/run.ts';

const hit = (grade: Grade = 'good', shot: ShotKind = 'drive', side: 0 | 1 = 0): GameEvent => ({
  type: 'hit',
  side,
  shot,
  grade,
  e: 0,
  x: 0,
  y: 1,
  z: 1,
  speed: 4,
  top: 0,
  bend: 0,
  charge: 0,
  stretch: 0,
  rally: 2,
});
const lands = (x = 0, side: 0 | 1 = 1): GameEvent => ({ type: 'bounce', side, x, z: -1, speed: 4, top: 0, bend: 0 });
const point = (winner: 0 | 1, by: ShotKind | null = null): GameEvent => ({
  type: 'point',
  winner,
  why: 'winner',
  rally: 5,
  by,
  score: [0, 0],
});
const give = (r: Run, n = 1, g: Grade = 'good') => {
  const out: RunEvent[] = [];
  for (let i = 0; i < n; i++) out.push(...r.on(hit(g)), ...r.on(lands()));
  return out;
};

test('only a ball that lands scores, and only once', () => {
  const r = new Run();
  r.on(hit());
  assert.equal(r.score, 0);
  r.on(lands(0, 0));
  assert.equal(r.score, 0);
  r.on(lands());
  assert.equal(r.score, RUN.hit.good);
  r.on(lands());
  assert.equal(r.returns, 1);
  r.on(hit('good', 'drive', 1));
  r.on(lands());
  assert.equal(r.returns, 1, 'their ball on their own half is not mine');
});
test('the serve that begins a run is no return: nothing is counted before the first ball comes back', () => {
  const r = new Run();
  r.on(hit('perfect', 'serve'));
  r.on(lands(0.9));
  assert.deepEqual([r.returns, r.streak, r.score, r.fed], [0, 0, 0, 0]);
  r.on(hit());
  r.on(lands());
  assert.deepEqual([r.returns, r.streak], [1, 1]);
});
test('a run begins with my serve, and later ones come from the other side', () => {
  for (let seed = 1; seed < 7; seed++) {
    const m = new Match({ relay: true, first: 0, server: 1, help: [{ feet: FEET.some, ease: 1.3 }, {}] }),
      me = new Human(m, 0, PEOPLE[0]!, seed),
      serves: number[] = [];
    let them = new Brain(m, 1, RIVALS[0]!.style, seed),
      again = false;
    assert.equal(m.server, 0);
    while (m.t < 400 && serves.length < 4) {
      them.step();
      me.step();
      m.step();
      for (const e of m.drain()) {
        if (e.type === 'hit' && e.shot === 'serve') {
          assert.equal(e.side, serves.length === 0 || again ? (serves.at(-1) ?? 0) : 1);
          serves.push(e.side);
          again = false;
        }
        if (e.type === 'let') again = true;
        if (e.type === 'enter') them = new Brain(m, 1, RIVALS[0]!.style, seed + 50);
      }
    }
    assert.ok(serves.length >= 3, `seed ${seed}: ${serves.length} serves in ${m.t.toFixed(0)} s`);
  }
});
test('timing, corners and smashes are worth more, and the multiplier multiplies them', () => {
  const a = new Run(),
    b = new Run(),
    c = new Run();
  a.on(hit('late'));
  a.on(lands());
  b.on(hit('perfect'));
  b.on(lands());
  c.on(hit('perfect', 'smash'));
  c.on(lands());
  assert.ok(a.score < b.score && b.score < c.score);
  const d = new Run();
  d.on(hit('good'));
  d.on(lands(RUN.cornerX + 0.01));
  assert.equal(d.score, RUN.hit.good + RUN.corner);
  const e = new Run(),
    ev = give(e, need(1));
  assert.equal(e.mult, 2);
  assert.ok(ev.some(x => x.type === 'mult' && x.now === 2 && x.up));
  const was = e.score;
  give(e);
  assert.equal(e.score - was, RUN.hit.good * 2);
  give(e, 200, 'perfect');
  assert.equal(e.mult, RUN.top);
  assert.equal(e.fed, 1);
});
test('style shots bring extra points when they are clean, times the multiplier, and nothing when they are not', () => {
  for (const shot of ['turnaround', 'snake'] as const) {
    const r = new Run();
    r.on(hit('good', shot));
    const ev = r.on(lands(RUN.cornerX + 0.1));
    assert.equal(r.score, RUN.hit.good + RUN[shot]);
    assert.ok(ev.some(e => e.type === 'gain' && e.extra === shot));
    const l = new Run();
    l.on(hit('late', shot));
    l.on(lands());
    assert.equal(l.score, RUN.hit.late);
    const m = new Run();
    give(m, need(1));
    const was = m.score;
    m.on(hit('good', shot));
    m.on(lands());
    assert.equal(m.score - was, (RUN.hit.good + RUN[shot]) * 2);
  }
});
test('a lost ball ends the streak and halves the multiplier; beating somebody keeps both', () => {
  const r = new Run();
  give(r, 40, 'perfect');
  const m = r.mult,
    s = r.streak;
  assert.ok(m >= 4);
  r.on(point(0));
  assert.equal(r.streak, s);
  assert.ok(r.mult >= m);
  assert.equal(r.beaten, 1);
  const now = r.mult;
  r.on(hit());
  r.on(point(1));
  assert.equal(r.streak, 0);
  assert.equal(r.longest, s);
  assert.equal(r.mult, Math.floor(now / 2));
  assert.equal(r.balls, 2);
  r.on(point(1));
  const end = r.on(point(1));
  assert.ok(end.some(e => e.type === 'end'));
  const score = r.score;
  give(r, 3);
  assert.equal(r.score, score, 'nothing counts afterwards');
});
test('streaks are celebrated once each', () => {
  const r = new Run(),
    seen = give(r, 150).flatMap(e => (e.type === 'streak' ? [e.n] : []));
  assert.deepEqual(seen, [...MARKS.map(m => m[0]), 150]);
});
test('every fifth opponent gives a lost ball back, but never more than three', () => {
  const r = new Run();
  for (let i = 0; i < 5; i++) r.on(point(0));
  assert.equal(r.balls, 3);
  r.on(point(1));
  for (let i = 0; i < 4; i++) r.on(point(0));
  assert.equal(r.balls, 2);
  assert.ok(r.on(point(0)).some(e => e.type === 'ball'));
  assert.equal(r.balls, 3);
});
test('the way to the record is told step by step, and the record only counts when it is really beaten', () => {
  const r = new Run(1000),
    told: [number, number][] = [];
  for (let i = 0; i < 80; i++) for (const e of give(r)) if (e.type === 'near') told.push([e.k, r.score]);
  assert.deepEqual(
    told.map(t => t[0]),
    [0.75, 0.9, 1],
  );
  assert.ok(told[0]![1] >= 750 && told[1]![1] >= 900 && told[2]![1] > 1000);
  assert.ok(!give(new Run(0), 60).some(e => e.type === 'near'), 'no record yet: nothing to chase');
});

test('the rally goes on: the beaten opponent leaves, the next one plays the same ball', () => {
  let swaps = 0;
  for (let seed = 1; seed < 9; seed++) {
    const m = new Match({ relay: true, first: 0, server: 1, help: [{ feet: FEET.some, ease: 1.3 }, {}] }),
      me = new Human(m, 0, PEOPLE[3]!, seed),
      style = RIVALS[0]!.style;
    let them = new Brain(m, 1, style, seed),
      wonAt = -1,
      hitAt = -1,
      last = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 120 * 90; i++) {
      last = { x: m.ball.x, y: m.ball.y, z: m.ball.z };
      const p = m.phase;
      them.step();
      me.step();
      m.step();
      const far = Math.hypot(m.ball.x - last.x, m.ball.y - last.y, m.ball.z - last.z);
      if (p !== 'serve' && p !== 'point' && m.phase !== 'serve') assert.ok(far < 0.2, `the ball jumped ${far.toFixed(2)} m in ${p}`);
      for (const e of m.drain()) {
        if (e.type === 'point') {
          assert.equal(m.phase, e.winner === 0 ? 'relay' : 'point');
          wonAt = e.winner === 0 ? m.t : -1;
        }
        if (e.type === 'enter') them = new Brain(m, 1, style, seed + ++swaps);
        if (e.type === 'ready') assert.ok(wonAt < 0, 'no new serve after a point won');
        if (e.type === 'hit' && wonAt > 0) {
          assert.equal(e.side, 1);
          assert.ok(Math.abs(m.t - wonAt - RELAY.hit) < 0.02);
          assert.equal(m.rally, 1);
          hitAt = m.t;
          wonAt = -1;
          const w = m.players[1];
          assert.ok(Math.hypot(m.ball.x + w.x, m.ball.z + w.z) < 1.1, 'the next one is really there');
        }
        if (e.type === 'bounce' && hitAt > 0) {
          assert.equal(e.side, 0, 'the first ball of the next one always comes over');
          hitAt = -1;
        }
      }
    }
  }
  assert.ok(swaps > 20, `only ${swaps} handovers`);
});

test('the way: eight different opponents a round, a new place each time, the champion last', () => {
  for (let seed = 1; seed < 60; seed++) {
    const r = new Road(seed, seed % 2 === 0),
      stops = Array.from({ length: 40 }, (_, i) => r.stop(i + 1));
    stops.forEach((s, i) => {
      assert.equal(s.n, i + 1);
      if (i) {
        assert.notEqual(
          PLACES[s.place].arena,
          PLACES[stops[i - 1]!.place].arena,
          `seed ${seed}, stop ${i + 1}: ${s.place} after ${stops[i - 1]!.place}`,
        );
        assert.notEqual(s.rival, stops[i - 1]!.rival);
      }
    });
    for (let k = 0; k < 5; k++) {
      const lap = stops.slice(k * ROUND, (k + 1) * ROUND);
      assert.equal(new Set(lap.map(s => s.rival.id)).size, 8);
      assert.equal(lap[7]!.rival.id, 'grand');
      assert.equal(lap[7]!.place, 'dome');
      assert.equal(new Set(lap.map(s => s.place)).size, 8);
    }
    assert.equal(stops[8]!.place, 'orbit');
    assert.ok(!stops.slice(0, 8).some(s => s.place === 'orbit'));
    if (seed % 2 === 0) assert.deepEqual([stops[0]!.rival.id, stops[0]!.place], ['gramps', 'hall']);
    assert.deepEqual(new Road(seed, seed % 2 === 0).stop(17), stops[16]);
  }
});
test('later rounds only ever get harder, and warming up ends', () => {
  const s = RIVALS[0]!.style.skill;
  for (let n = ROUND + 1; n < 60; n++) {
    const a = late(s, n),
      b = late(s, n + 1);
    assert.ok(b.react <= a.react && b.legs >= a.legs && b.slip <= a.slip && b.place >= a.place && b.tempo > a.tempo);
  }
  assert.ok(warm(1) > warm(3));
  assert.equal(warm(6), 1);
  assert.equal(warm(30), 1);
});
test('a run is worth starting for everybody and comes to an end for everybody', () => {
  const mid = (p: number, k: (t: ReturnType<typeof trip>) => number, n = 9) =>
    Array.from({ length: n }, (_, i) => k(trip(p, 'normal', 50 + i * 31))).sort((a, b) => a - b)[n >> 1]!;
  const beaten = [0, 1, 2].map(p => mid(p, t => t.beaten));
  assert.ok(beaten[0]! >= 1 && beaten[1]! > beaten[0]! && beaten[2]! > beaten[1]!, String(beaten));
  assert.ok(trip(3, 'normal', 77, 2400).ended);
});
