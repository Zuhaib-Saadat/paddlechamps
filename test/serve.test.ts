// The four serves: which swipe makes which, that they always land, and that each is good for something else.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURT, LEAD, type Side } from '../src/core/constants.ts';
import { Match, TOSS, type GameEvent } from '../src/core/match.ts';
import { swipe, tap, type Stroke } from '../src/core/shots.ts';
import type { ServeKind } from '../src/core/serve.ts';
import { find, until } from './play.ts';

type Hit = Extract<GameEvent, { type: 'hit' }>;
/** Serves, and gives the match at the moment the ball has been hit. off: seconds beside the best moment, or null to swipe right away. */
function serve(stroke: Stroke, off: number | null = 0, x = 0, side: Side = 0) {
  const m = new Match({ endless: true, first: side });
  m.move(side, x, COURT.zReady);
  while (m.t < m.readyT + 0.6) m.step();
  if (off === null) m.swing(side, stroke);
  else {
    m.toss(side);
    while (m.t < m.tossT! + TOSS.best - LEAD + off) m.step();
    m.swing(side, stroke);
  }
  const e = find(until(m, 'hit', 2), 'hit') as Hit;
  return { m, e };
}
const there = (m: Match) => m.path!.samples.find(s => s.z < -COURT.zReady)!;

test('a swipe right away is the simple serve, a thrown ball makes one of the three others', () => {
  const kinds: [Stroke, ServeKind][] = [
    [swipe(), 'fast'],
    [swipe({ aim: 0.9, curve: 0.2 }), 'fast'],
    [swipe({ curve: 0.7 }), 'swing'],
    [swipe({ curve: -0.7 }), 'swing'],
    [swipe({ up: false }), 'chop'],
  ];
  for (const [s, kind] of kinds) {
    assert.equal(serve(s).e.serve, kind);
    assert.equal(serve(s, null).e.serve, 'simple');
  }
  assert.equal(serve(tap()).e.serve, 'simple');
});

test('every serve lands, from everywhere and however badly it is met', () => {
  for (const s of [{}, { curve: 1 }, { curve: -0.4 }, { up: false }, { up: false, curve: 1 }])
    for (const pace of [0, 0.5, 1])
      for (const aim of [-1, 0, 1])
        for (const x of [-1, 1])
          for (const off of [null, -0.3, -0.1, 0, 0.1]) {
            const stroke = swipe({ ...s, pace, aim }),
              { m } = serve(stroke, off, x),
              [a, b] = m.path!.touches.filter(t => t.touch.kind !== 'net').map(t => t.touch),
              note = JSON.stringify({ ...s, pace, aim, x, off });
            assert.ok(a?.kind === 'table' && a.side === 0, `own half first: ${note}`);
            assert.ok(b?.kind === 'table' && b.side === 1, `then the other one: ${note}`);
            assert.ok(Math.abs(there(m)?.x ?? 0) < 1.85, `${there(m)?.x.toFixed(2)} m beside the middle: ${note}`);
          }
});

test('the fast one is there first, the swing one bends with the swipe, the chop one is short and bites', () => {
  const time = (s: Stroke, off: number | null = 0) => {
    const { m } = serve(s, off);
    return there(m).t - m.t;
  };
  assert.ok(time(swipe({ pace: 0.5 })) < time(swipe({ pace: 0.5 }), null) - 0.12);
  const beside = (curve: number) => there(serve(swipe({ curve })).m).x;
  assert.ok(beside(0.9) > beside(0.4) && beside(0.4) > 0.15, 'to the right');
  assert.ok(beside(-0.9) < -0.4, 'and to the left');
  const { m, e } = serve(swipe({ up: false }));
  assert.ok(e.top < -0.8, 'backspin');
  const deep = (m: Match) => m.path!.samples[m.path!.touches.filter(t => t.touch.kind === 'table')[1]!.i]!.z;
  assert.ok(deep(m) > -0.95, 'short');
  assert.ok(deep(serve(swipe()).m) < -1.05, 'the fast one is deep');
});

test('badly met it is a slow ball, whichever it was going to be', () => {
  for (const s of [swipe(), swipe({ curve: 0.8 }), swipe({ up: false })]) {
    const good = serve(s).e,
      late = serve(s, 0.12),
      early = serve(s, -0.33);
    assert.equal(early.e.grade, 'early');
    assert.ok(Math.abs(early.e.top) + Math.abs(early.e.bend) < 0.7 * (Math.abs(good.top) + Math.abs(good.bend)));
    assert.equal(late.e.serve, good.serve);
  }
});

test('the rest of the swipe still counts: a bend that shows late makes it a swing serve, on the other phone too', () => {
  const { m, e } = serve(swipe()),
    far = new Match({ endless: true, first: 1 }),
    mine = () => ({ ...m.ball });
  far.remote = 1;
  while (far.t < far.readyT + 0.6) far.step();
  const tell = (more: boolean) =>
    far.hears({ k: 'hit', ball: mine(), shot: 'serve', grade: 'good', charge: 0, stretch: 0, rally: 1, more });
  assert.equal(e.serve, 'fast');
  tell(false);
  for (let i = 0; i < 8; i++) {
    m.step();
    far.step();
  }
  m.refine(0, swipe({ curve: 0.9 }));
  const r = find(m.drain(), 'refined')!;
  assert.equal(r.serve, 'swing');
  tell(true);
  assert.ok(Math.abs(m.ball.x + far.ball.x) < 1e-9);
  assert.ok(far.incoming[0], 'it can be answered over there');
  const bounce = find(until(far, 'point', 4), 'point')!;
  assert.equal(bounce.why, 'ace', 'nobody played it, but it was a good serve');
  // Later than that the ball is on its way, and nothing changes it any more.
  const late = serve(swipe());
  for (let i = 0; i < 20; i++) late.m.step();
  late.m.drain();
  late.m.refine(0, swipe({ curve: 0.9 }));
  assert.equal(find(late.m.drain(), 'refined'), undefined);
});
