// Somebody in the stands: hears what the two phones tell each other, a little later, and has to see the same match.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain, type Player } from '../src/core/brain.ts';
import { STEP, type Side } from '../src/core/constants.ts';
import { Rng } from '../src/core/math.ts';
import { Match } from '../src/core/match.ts';
import { Duel, TO, isOver } from '../src/net/duel.ts';
import { loop, type Link } from '../src/net/link.ts';
import { hear } from '../src/net/meeting.ts';
import { Watch } from '../src/net/watch.ts';

const who = (slip: number): Player => ({
  skill: { react: 0.25, legs: 1.6, slip, read: 0.8, place: 0.5, tempo: 1, power: 0.8 },
  taste: { drive: 4, curve: 1, chop: 1, drop: 0.3, block: 0.5, lob: 0.2, hard: 0.6, smash: 2 },
  habit: { back: 0.3, serveChop: 0.4, serveCurve: 0.4 },
});

/** The two players on their phones, the meeting place in the middle, and somebody who watches from `from` seconds on. */
function evening(o: { seed: number; delay: number; jitter: number; from?: number; pauses?: number }) {
  const r = new Rng(o.seed),
    line = loop({ delay: o.delay, jitter: o.jitter, random: () => r.next() }),
    post: { at: number; f: () => void }[] = [];
  let t = 0,
    last = 0,
    go = 0,
    score: [number, number] = [0, 0],
    first: Side = 0;
  const watch = new Watch(),
    seen: string[] = [],
    points: string[] = [],
    jumps: number[] = [],
    pauses: string[] = [];
  let shown = 0,
    watching = false,
    done = 0;
  // The way to the meeting place, then on to the stands. What is sent first arrives first.
  const later = (f: () => void) => {
    last = Math.max(last, t + o.delay / 2 + 0.05 + r.next() * o.jitter);
    post.push({ at: last, f });
  };
  const phone = (link: Link, side: Side) => {
    const p = { m: null as Match | null, brain: null as Brain | null, back: null as number | null },
      tap: Link = {
        onMessage: () => {},
        close: () => {},
        send: x => {
          link.send(x);
          const copy = JSON.parse(JSON.stringify(x)) as unknown;
          later(() => {
            if (watching && shown) watch.hear(side, copy);
          });
        },
      };
    link.onMessage = x => tap.onMessage(x);
    const duel = new Duel(
      tap,
      () => t,
      { look: 'hero', hand: 1 },
      {
        start: s => {
          p.m = new Match({ first: s.server, to: TO });
          p.m.score[0] = s.score[0];
          p.m.score[1] = s.score[1];
          p.brain = new Brain(p.m, 0, who(0.16), o.seed + side);
          if (side === 0) {
            const n = ++go,
              at: [number, number] = [...s.score];
            later(() => {
              score = at;
              first = (s.n % 2) as Side;
              if (watching) {
                shown = n;
                watch.begin({ score, first, hands: [1, 1] });
              }
            });
          }
          return p.m;
        },
        held: () => {
          p.back = null;
        },
        finish: () => {
          done++;
        },
        news: () => {},
      },
    );
    return Object.assign(p, { duel });
  };
  const a = phone(line.a, 0),
    b = phone(line.b, 1);
  let joined = false;
  for (; t < 2000 && done < 2; t += STEP) {
    if (!joined && t > 0.1) {
      joined = true;
      a.duel.joined(0);
      b.duel.joined(1);
    }
    line.tick(t);
    if (!watching && t >= (o.from ?? 0)) {
      watching = true;
      if (go) {
        shown = go;
        watch.begin({ score, first, hands: [1, 1] });
      }
    }
    while (post.length && post[0]!.at <= t) {
      const w = watch.m,
        was = w.phase === 'rally' && w.hitter !== null ? { hitter: w.hitter, ...w.ball } : null;
      post.shift()!.f();
      if (was && watch.m === w && w.phase === 'rally' && w.hitter !== was.hitter)
        jumps.push(Math.hypot(w.ball.x - was.x, w.ball.y - was.y, w.ball.z - was.z));
    }
    for (const p of [a, b]) {
      const d = p.duel;
      d.beat();
      if (!d.playing && !d.mine && d.other && !d.away && !done && p.back === null) p.back = t + 1;
      if (p.back !== null && t >= p.back) {
        p.back = null;
        d.ready();
      }
      if (d.playing) {
        d.step();
        p.brain!.step();
        p.m!.step();
        for (const e of p.m!.drain()) {
          d.on(e);
          if (e.type === 'point' && p === a) {
            points.push(e.score.join());
            score = [...e.score];
          }
          if (e.type === 'over') done++;
        }
        if (d.playing && r.next() < (o.pauses ?? 0) * STEP) {
          d.hold('pause');
          p.back = t + 1.5;
        }
      }
    }
    if (shown) {
      if (watch.held) pauses.push(watch.held.why);
      else {
        watch.m.step();
        for (const e of watch.m.drain()) if (e.type === 'point') seen.push(e.score.join());
      }
    }
  }
  for (let i = 0; i < 240; i++) {
    t += STEP;
    while (post.length && post[0]!.at <= t) post.shift()!.f();
    watch.m.step();
    for (const e of watch.m.drain()) if (e.type === 'point') seen.push(e.score.join());
  }
  return { watch, seen, points, jumps, pauses, final: a.m!.score };
}

for (const [name, delay, jitter] of [
  ['good lines', 0.03, 0.01],
  ['slow, uneven lines', 0.15, 0.04],
] as const)
  test(`the stands see every point, over ${name}`, () => {
    const all: number[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      const o = evening({ seed: seed * 11, delay, jitter });
      assert.ok(isOver(o.final));
      assert.deepEqual(o.seen, o.points);
      assert.equal(o.watch.m.phase, 'over');
      assert.deepEqual([...o.watch.m.score], [...o.final]);
      all.push(...o.jumps);
    }
    all.sort((x, y) => x - y);
    const usual = all[all.length >> 1]!;
    assert.ok(all.length > 40, `only ${all.length} hits`);
    assert.ok(usual > 0.001 && usual < 0.35, `the ball usually jumps ${usual.toFixed(2)} m`);
  });
test('whoever comes in the middle of a match sees the rest of it', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const o = evening({ seed: seed * 17, delay: 0.08, jitter: 0.02, from: 20 + seed * 3.7 });
    assert.ok(o.seen.length > 2 && o.seen.length < o.points.length);
    assert.deepEqual([...o.watch.m.score], [...o.final], `seed ${seed}`);
    assert.deepEqual(o.seen.slice(-2), o.points.slice(-2));
  }
});
test('a pause of the players is a pause in the stands', () => {
  let n = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const o = evening({ seed: seed * 23, delay: 0.08, jitter: 0.02, pauses: 0.02 });
    n += o.pauses.length;
    assert.deepEqual([...o.watch.m.score], [...o.final], `seed ${seed}`);
    assert.equal(o.watch.m.phase, 'over');
  }
  assert.ok(n > 100, 'nobody paused');
});
test('nonsense from the line is dropped in the stands as well', () => {
  const w = new Watch();
  w.begin({ score: [3, 2], first: 1, hands: [1, -1] });
  for (const x of [null, 5, { k: 'hit' }, { k: 'point', mine: 'yes', why: 'out' }, { k: 'score', score: [1e9, 0] }, { k: 'hi' }])
    w.hear(0, x);
  assert.deepEqual([...w.m.score], [3, 2]);
  assert.equal(w.m.phase, 'serve');
  w.begin({ score: [5, 2], first: 0, hands: [1, 1] });
  w.m.drain();
  w.hear(1, { k: 'score', score: [2, 7] });
  assert.equal(w.m.phase, 'over');
  assert.deepEqual(w.m.drain(), [{ type: 'over', winner: 0, score: [7, 2] }], 'the end is seen even if the last points were not');
  assert.deepEqual(hear({ room: 'thrown', from: 'p3', what: 'x' }), { room: 'thrown', from: 'p3', what: 0 });
  assert.deepEqual(hear({ room: 'seen', by: 9, m: 1 }), { room: 'seen', by: 0, m: 1 });
});
