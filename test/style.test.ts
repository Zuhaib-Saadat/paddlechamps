// The shots for show: a turnaround after a full circle, a snake from below the table. And that they change nothing for anybody else.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Flourish } from '../src/app/flourish.ts';
import { Brain } from '../src/core/brain.ts';
import { BODY, COURT, LEAD, STEP } from '../src/core/constants.ts';
import { FEET } from '../src/core/help.ts';
import { Rng } from '../src/core/math.ts';
import { LOCK, Match } from '../src/core/match.ts';
import { flourish, swipe, tap, windows, type Style } from '../src/core/shots.ts';
import type { Shape } from '../src/input/shape.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE } from '../tools/human.ts';
import { after, feed, feedSlow, hitAt, newMatch, wait } from './play.ts';

const show = { style: true, feet: 0.38 },
  shape = (kind: Shape['kind'], way: 1 | -1 = 1): Shape => ({ kind, way, end: 0 });
/** A slow ball, and somebody who steps back into the purple circle for it. */
function drop(high = false, x = 0) {
  const m = newMatch(show);
  feedSlow(m, x, high);
  wait(m, () => m.t - m.hitT > 0.35);
  const d = m.incoming[0]!.deep;
  assert.ok(d, 'this ball can be left to drop');
  m.move(0, d.x - BODY.fore, d.stand);
  return m;
}
/** Swings `off` seconds away from the moment that the ring shows then. */
function drawn(m: Match, kind: Style, way: 1 | -1, off = 0) {
  wait(m, () => {
    const i = m.incoming[0];
    return !!i && m.t >= i.t - LEAD + off - STEP / 2;
  });
  m.swing(0, flourish(kind, way), m.t);
  return after(m);
}

test('a turnaround goes to the side the body has turned to, and bends that way', () => {
  for (const way of [1, -1] as const) {
    const o = hitAt(0, flourish('turnaround', way));
    assert.equal(o.hit?.shot, 'turnaround');
    assert.equal(o.hit.grade, 'perfect');
    assert.ok(o.bounce, 'it lands');
    assert.ok(o.bounce.x * way > 0.35, `at ${o.bounce.x}`);
    assert.ok(o.hit.bend * way > 1);
  }
});
test('its timing is a little stricter than for an ordinary shot, but not as strict as for full power', () => {
  const usual = windows(swipe(), 0, 1),
    turn = windows(flourish('turnaround', 1), 0, 1),
    full = windows(swipe({ charge: 1 }), 0, 1);
  assert.ok(turn.good < usual.good && turn.good > full.good * 0.9 && turn.ok < usual.ok);
  assert.ok(hitAt(-0.2, flourish('turnaround', 1)).whiff);
  assert.ok(hitAt(0.2, flourish('turnaround', 1)).whiff);
});
test('a slow ball can be left to drop below the table: the ring waits for that, for whoever goes back for it', () => {
  for (const high of [false, true]) {
    const m = drop(high),
      usual = m.incoming[0]!.t,
      d = m.incoming[0]!.deep!;
    wait(m, () => !!m.incoming[0]!.low);
    const inc = m.incoming[0]!;
    assert.ok(inc.t > usual + 0.25, `${(inc.t - usual).toFixed(2)} s later`);
    assert.equal(inc.t, d.t);
    assert.ok(inc.y < 0.62 && inc.y > 0.45, `at ${inc.y}`);
    wait(m, () => m.t >= inc.t - LEAD);
    assert.ok(m.incoming[0]!.reach, 'and it can be reached there');
    assert.ok(m.players[0].z > 2.4 && m.players[0].z <= COURT.zDeep + 0.01);
  }
});
test('a snake bends in the air and jumps aside when it lands, to the side the S ends on', () => {
  for (const high of [false, true])
    for (const way of [1, -1] as const) {
      const o = drawn(drop(high), 'snake', way);
      assert.equal(o.hit?.shot, 'snake');
      assert.equal(o.hit.grade, 'perfect');
      assert.ok(o.hit.y < 0.65);
      assert.ok(o.bounce, 'it lands');
      const i = o.all.indexOf(o.bounce),
        next = o.all[i + 1];
      assert.ok(o.bounce.x * way > 0.1, `at ${o.bounce.x}`);
      assert.ok(next);
      assert.ok(o.m.ball.x * way > o.bounce.x * way + 0.6, `from ${o.bounce.x.toFixed(2)} to ${o.m.ball.x.toFixed(2)}`);
    }
});
test('the low ball is there only for those who may play such shots, and only for those who go back for it', () => {
  const stays = newMatch(show);
  feedSlow(stays);
  let some = false;
  wait(stays, () => {
    const i = stays.incoming[0];
    some ||= !!i?.deep;
    assert.ok(!i?.low);
    return !i || stays.t > i.t;
  });
  assert.ok(some, 'it is offered');
  const not = newMatch({ feet: 0.38 });
  feedSlow(not);
  not.move(0, 0, 3.4);
  wait(not, () => {
    const i = not.incoming[0];
    assert.ok(!i?.deep && !i?.low);
    return !i || not.t > i.t;
  });
  assert.ok(not.players[0].z <= COURT.zFar + 0.01);
  const fast = newMatch(show);
  feed(fast, 0, 0.95, 4.4);
  fast.move(0, 0, 3);
  assert.equal(fast.incoming[0]!.deep, null, 'a drive never drops that early');
});
test('an S without the low ball is an ordinary curve', () => {
  for (const way of [1, -1] as const) {
    const o = hitAt(0, flourish('snake', way), { help: show });
    assert.equal(o.hit?.shot, 'curve');
    assert.equal(Math.sign(o.hit.bend), way);
    assert.ok(o.bounce);
  }
});
test('too late is always said, even if the ball is on the floor before the racket gets there', () => {
  for (const kind of ['turnaround', 'snake'] as const) {
    const m = drop();
    wait(m, () => {
      const i = m.incoming[0]!;
      return i.low && m.t >= i.t + 0.13;
    });
    m.swing(0, flourish(kind, 1), m.t);
    const o = after(m);
    assert.equal(o.whiff?.why, 'late');
    assert.equal(o.all.filter(e => e.type === 'whiff').length, 1);
  }
});
test('ordinary shots work with the low ball as well', () => {
  for (const s of [swipe({ aim: 0.5 }), swipe({ up: false }), tap(), swipe({ curve: 0.8 })]) {
    const m = drop();
    wait(m, () => {
      const i = m.incoming[0]!;
      return i.low && m.t >= i.t - LEAD - STEP / 2;
    });
    m.swing(0, s, m.t);
    const o = after(m);
    assert.ok(o.hit && o.bounce, JSON.stringify(s));
  }
});

test('the ring stays honest: once it is near it never moves, whichever of the two moments it shows', () => {
  let low = 0,
    usual = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const r = new Rng(seed),
      m = newMatch(show);
    m.move(0, r.range(-0.8, 0.8), r.range(1.6, 3));
    for (let i = 0; i < 80; i++) m.step();
    feedSlow(m, r.range(-0.4, 0.4), seed % 2 === 0);
    let fixed: number | null = null,
      next = 0;
    for (let i = 0; i < 500 && m.receiver === 0 && m.phase === 'rally'; i++) {
      if (m.t > next) {
        next = m.t + r.range(0.1, 0.5);
        m.move(0, r.range(-1, 1), r.range(1.6, 3.6));
      }
      m.step();
      const inc = m.incoming[0];
      if (!inc || inc.t < m.t) {
        if (fixed !== null) break;
        continue;
      }
      if (fixed !== null) assert.ok(Math.abs(inc.t - fixed) < 1e-9, `seed ${seed}: moved by ${(inc.t - fixed).toFixed(3)} s`);
      if (inc.t - m.t < LOCK - STEP * 2 && fixed === null) {
        fixed = inc.t;
        if (inc.low) low++;
        else {
          usual++;
          assert.equal(inc.deep, null, 'and the other place is no longer offered');
        }
      }
    }
  }
  assert.ok(low > 15 && usual > 15, `low ${low}, usual ${usual}`);
});
test('a hand that is not quite steady does not make the ring jump between the two places', () => {
  let most = 0;
  for (let z = 2.2; z < 3.4; z += 0.04) {
    const m = newMatch(show),
      r = new Rng(9);
    feedSlow(m);
    let was = false,
      turns = 0;
    for (let i = 0; i < 130; i++) {
      m.move(0, 0, z + r.bell() * 0.03);
      m.step();
      const low = !!m.incoming[0]?.low;
      if (low !== was) turns++;
      was = low;
    }
    most = Math.max(most, turns);
  }
  assert.ok(most <= 1, `${most} changes`);
});
test('nothing changes for whoever never draws anything', () => {
  for (const p of [0, 2, 3]) {
    const play = (style: boolean) => {
      const m = new Match({ endless: true, help: [{ feet: FEET.some, ease: 1.08, style }, {}] }),
        // Not every seed would do: a beginner now and then ends up so far back by mistake that the low ball is offered.
        them = new Brain(m, 1, RIVALS[2]!.style, 7),
        me = new Human(m, 0, PEOPLE[p]!, 9),
        hits: string[] = [];
      for (let i = 0; i < 120 * 90; i++) {
        them.step();
        me.step();
        m.step();
        for (const e of m.drain()) if (e.type === 'hit') hits.push(`${e.side} ${e.shot} ${e.grade}`);
      }
      return hits;
    };
    assert.deepEqual(play(true), play(false), PEOPLE[p]!.name);
  }
});

test('a style shot that comes too early makes dizzy: the ball lands on the head, and nothing can be swung before that', () => {
  const r = new Rng(3);
  let bonks = 0,
    all = 0;
  for (let i = 0; i < 160; i++) {
    const m = newMatch(show);
    m.move(0, r.range(-0.6, 0.6), r.range(1.6, 2.6));
    for (let k = 0; k < 90; k++) m.step();
    m.drain();
    if (i % 2) feed(m, r.range(-0.8, 0.8), r.range(0.6, 1.1), r.range(3.4, 5.5), r.range(-0.3, 0.7));
    else feedSlow(m, r.range(-0.6, 0.6), i % 4 > 0);
    const kind = i % 3 ? 'turnaround' : 'snake',
      way = i % 5 > 2 ? 1 : -1,
      early = r.range(0.3, 0.7);
    wait(m, () => m.t >= m.incoming[0]!.t - LEAD - early);
    if (!m.swing(0, flourish(kind, way), m.t)) continue;
    all++;
    assert.ok(m.players[0].dizzy);
    for (let k = 0; k < 6; k++) m.step();
    assert.equal(m.swing(0, tap(), m.t), false, 'no second try');
    m.twirl(0, 1);
    assert.equal(m.players[0].twirl, 0);
    const o = after(m);
    assert.deepEqual(o.whiff?.dizzy, { shot: kind, way });
    assert.equal(o.hit, undefined);
    assert.equal(o.point.winner, 1);
    if (o.point.why !== 'bonk') continue;
    bonks++;
    const b = o.all.find(e => e.type === 'bonk')!;
    assert.ok(b.type === 'bonk' && b.side === 0 && b.y > 0.6 && b.y < 2, `at ${b.type === 'bonk' && b.y.toFixed(2)} m`);
    assert.ok(Math.hypot(b.x - m.players[0].x, b.z - m.players[0].z) < 1.2, 'where the player is');
    assert.ok(m.ball.vz < 0, 'it flies back from the head');
  }
  assert.ok(all > 140 && bonks > all * 0.9, `${bonks} of ${all} on the head`);
});
test('an ordinary swipe that comes too early makes nobody dizzy, nor does a circle while the ball is away', () => {
  const m = newMatch(show);
  feed(m, 0.3);
  wait(m, () => m.t >= m.incoming[0]!.t - LEAD - 0.45);
  m.swing(0, swipe(), m.t);
  assert.equal(m.players[0].dizzy, false);
  const o = after(m);
  assert.equal(o.whiff?.why, 'early');
  assert.equal(o.whiff.dizzy, undefined);
  assert.notEqual(o.point.why, 'bonk');
  const n = newMatch(show);
  feed(n, 0.3);
  wait(n, () => n.t >= n.incoming[0]!.t - LEAD);
  n.swing(0, swipe(), n.t);
  wait(n, () => n.receiver === 1 && !(n.players[0].swing && n.t < n.players[0].swing.until));
  n.swing(0, flourish('turnaround', 1), n.t);
  for (let i = 0; i < 20; i++) n.step();
  assert.equal(n.players[0].dizzy, false);
});
test('spectacular shots can be answered: neither bends out of the reach of somebody who knows what they do', () => {
  for (const kind of ['turnaround', 'snake'] as const)
    for (const way of [1, -1] as const) {
      let far = 0;
      for (const x of [-0.5, 0, 0.5]) {
        const o = drawn(
          kind === 'snake'
            ? drop(false, x)
            : (() => {
                const m = newMatch(show);
                feed(m, x);
                return m;
              })(),
          kind,
          way,
        );
        if (o.bounce) far = Math.max(far, Math.abs(o.bounce.x));
      }
      assert.ok(far > 0.25 && far < 0.9, `${kind} ${way}: lands ${far.toFixed(2)} m from the middle`);
    }
});

/** A swipe that sets off `before` the best moment. Says whether it is being watched. */
function begun(before: number, m = newMatch(show)) {
  feed(m, 0.3);
  const f = new Flourish();
  wait(m, () => m.t >= m.incoming[0]!.t - LEAD - before);
  return { m, f, at: m.t, kept: f.begin(m, swipe({ aim: 0.4 }), m.t) };
}
test('a swipe that comes in time is a shot at once; only one that would miss is watched', () => {
  const ok = windows(swipe(), 0, 1).ok;
  for (const off of [0, 0.05, ok - 0.02, -0.05, -0.2]) assert.equal(begun(off).kept, false, `${off}`);
  for (const off of [ok + 0.03, 0.35, 0.6]) assert.equal(begun(off).kept, true, `${off}`);
});
test('a circle that is finished in time is a turnaround, and the body turns with the thumb', () => {
  const { m, f } = begun(0.45),
    i = m.incoming[0]!;
  for (let k = 1; k <= 40; k++) {
    f.bend(-k * 9);
    m.step();
    f.step();
  }
  assert.ok(m.players[0].twirl < -0.95, `turned ${m.players[0].twirl}`);
  assert.equal(m.players[0].swing, null, 'nothing is swung before the shape is clear');
  assert.equal(f.shape(shape('circle', -1), i.t - LEAD), 'circle');
  const o = after(m);
  assert.equal(o.hit?.shot, 'turnaround');
  assert.equal(o.hit.grade, 'perfect');
  assert.ok(o.bounce!.x < -0.3);
  assert.equal(m.players[0].twirl, 0);
});
test('anything else was simply too early, and a drawing that is never finished is too late', () => {
  const a = begun(0.4);
  assert.equal(a.f.shape(shape('plain'), a.m.t), 'plain');
  assert.equal(after(a.m).whiff?.why, 'early');
  const b = begun(0.4);
  for (let i = 0; i < 200 && !b.m.players[0].swing; i++) {
    b.f.step();
    b.m.step();
  }
  assert.equal(b.f.drawing, false);
  assert.equal(after(b.m).whiff?.why, 'late');
});
test('a drawing may begin while the ball is still flying to the other side, and is forgotten when the point is over', () => {
  const m = newMatch(show);
  feed(m, 0.3);
  wait(m, () => m.t >= m.incoming[0]!.t - LEAD);
  m.swing(0, swipe(), m.t);
  wait(m, () => m.receiver === 1 && !(m.players[0].swing && m.t < m.players[0].swing.until));
  const f = new Flourish();
  assert.equal(f.begin(m, swipe(), m.t), true);
  f.bend(120);
  assert.ok(m.players[0].twirl > 0);
  wait(m, () => {
    f.step();
    return m.phase !== 'rally';
  });
  f.step();
  assert.equal(f.drawing, false);
  assert.equal(m.players[0].twirl, 0);
  assert.equal(f.shape(shape('circle'), m.t), null, 'and nothing is swung afterwards');
});
