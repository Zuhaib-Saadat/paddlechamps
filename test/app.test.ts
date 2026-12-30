import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Lag } from '../src/app/lag.ts';
import { Lesson, STEPS } from '../src/app/lesson.ts';
import { Brain } from '../src/core/brain.ts';
import { LEAD } from '../src/core/constants.ts';
import { FEET } from '../src/core/help.ts';
import { Rng } from '../src/core/math.ts';
import { Match, TOSS, type GameEvent } from '../src/core/match.ts';
import { swipe, tap } from '../src/core/shots.ts';
import { HAHA, TRICK, TWIST } from '../src/emotes.ts';
import { RIVALS } from '../src/roster.ts';

/** Somebody whose swipes always come `late` seconds late, give or take. */
function habit(late: number, scatter: number, points: number, seed = 3) {
  const lag = new Lag(), r = new Rng(seed), seen: number[] = [];
  for (let p = 0; p < points; p++) { for (let i = 0; i < 4; i++) lag.note(late + r.bell() * scatter - lag.value); seen.push(lag.learn()); }
  return seen;
}
test('a steady delay is found within a match and then stays put', () => {
  for (const late of [0.02, 0.06, 0.11, -0.02]) { const v = habit(late, 0.03, 40), end = v.slice(-20); assert.ok(end.every(x => Math.abs(x - late) < 0.022), `${late}: ${end.map(x => x.toFixed(3))}`); assert.ok(Math.abs(v[11]! - late) < 0.035, `after 12 points ${v[11]}`); }
});
test('plain unsteadiness is not mistaken for a delay, and nothing runs away', () => {
  assert.ok(habit(0, 0.07, 60).every(x => Math.abs(x) < 0.045)); assert.ok(habit(0.4, 0.02, 60).every(x => x <= 0.14)); assert.ok(habit(-0.4, 0.02, 60).every(x => x >= -0.04));
});

/** A pupil who does what the card says. Curves show their bend only after the ball has been hit, as with a real thumb. */
function pupil(seconds: number) {
  const m = new Match({ endless: true, server: 1, help: [{ feet: FEET.some, ease: 1.08 }, {}] }), l = new Lesson(), when: number[] = [], brains: Brain[] = []; let hit = -1, aim = 1, bend = -1, said = 0;
  const into = () => { m.onlyServer = l.step.server ?? 1; brains.length = 0; if (l.step.style) brains.push(new Brain(m, 1, l.step.style, 7 + l.n)); if (l.n) m.again(); };
  into();
  for (; m.t < seconds; ) {
    const me = m.players[0], s = l.step, inc = m.incoming[0];
    if (l.spot) m.move(0, ...l.spot); else if (inc) m.move(0, inc.x - 0.36, s.title === 'Lean in' ? 1.2 : inc.tall ? inc.z + 0.42 : 1.95); else m.move(0, 0, 1.95);
    if (m.phase === 'serve' && m.server === 0) { if (m.tossT === null) m.toss(0); else if (m.t >= m.tossT + TOSS.best - LEAD && !me.swing) m.swing(0, swipe()); }
    if (m.receiver === 0 && inc && hit !== m.hitT) {
      const smash = s.show === 'hold' && inc.high; if (smash && !me.winding && inc.t - m.t < 0.6) m.wind(0);
      if (m.t >= inc.t - LEAD) { hit = m.hitT; aim = -aim; const charge = me.winding ? me.charge : 0; m.swing(0, s.show === 'tap' ? tap() : swipe({ up: s.show !== 'down', aim: s.show === 'aim' ? aim * 0.8 : 0, pace: 0.5, charge })); if (s.show === 'curve') bend = m.t + LEAD + 0.03; }
    }
    if (bend > 0 && m.t >= bend) { bend = -1; m.refine(0, swipe({ pace: 0.5, curve: 0.9 })); }
    for (const b of brains) b.step(); m.step(); let ready = l.reach(me.x, me.z) && l.complete;
    for (const e of m.drain()) if (l.on(e, m)) ready = true;
    if (s.says && m.t > said + 1) { said = m.t; ready = l.said(s.says === 'any' ? HAHA : l.done ? TWIST : TRICK, s.says === 'move'); }
    if (ready) { when.push(Math.round(m.t)); if (!l.next()) return { when, m }; into(); }
  }
  assert.fail(`stuck in lesson ${l.n + 1}, "${l.step.title}", with ${l.done} of ${l.step.need}`);
}
test('every lesson can be finished by doing what it says, in about three minutes', () => { const { when } = pupil(240); assert.equal(when.length, STEPS.length); });
test('the first swipes only count from the lower part of the screen, and the pupil is told', () => {
  const l = new Lesson(), m = new Match({ endless: true }), hit = { type: 'hit', side: 0, shot: 'drive', grade: 'perfect' } as GameEvent; l.n = STEPS.findIndex(s => s.low); assert.ok(l.n > 0);
  l.low = false; l.on(hit, m); assert.equal(l.done, 0); assert.match(l.nudge ?? '', /lower/); l.low = true; l.on(hit, m); assert.equal(l.done, 1); assert.equal(l.nudge, null);
});

test('the tour: eight opponents with their own names, words and rackets', () => {
  assert.equal(RIVALS.length, 8); for (const pick of [(r: (typeof RIVALS)[0]) => r.id, r => r.name, r => r.says, r => r.tip, r => r.look.racket.front + r.look.racket.wood] as ((r: (typeof RIVALS)[0]) => string)[]) assert.equal(new Set(RIVALS.map(pick)).size, 8);
});
