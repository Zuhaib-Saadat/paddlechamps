// A swipe meant for the ball never ends as a trick, and a trick never as a shot.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Idle } from '../src/app/idle.ts';
import type { Side } from '../src/core/constants.ts';
import { BREAK, Match } from '../src/core/match.ts';
import { swipe } from '../src/core/shots.ts';

const run = (m: Match, until: () => boolean, most = 12) => {
  for (const end = m.t + most; m.t < end && !until(); ) m.step();
  assert.ok(until(), `waited in vain, ${m.phase} at ${m.t.toFixed(1)}`);
};
const wait = (m: Match, secs: number) => {
  const end = m.t + secs;
  while (m.t < end) m.step();
};
/** What a quick swipe does at this moment: put down, and off after a tenth of a second. */
function flick(i: Idle, m: Match, way = 0): 'emote' | 'shot' {
  i.press(m, m.t, true);
  wait(m, 0.1);
  return i.aside(m, m.t, true) || i.dances(m, way, true) ? 'emote' : 'shot';
}
/** A rally that just ends: the ball flies past somebody. */
function over(m: Match, i: Idle, winner: Side) {
  m.place(winner, { x: 0, y: 1.1, z: winner ? -1.5 : 1.5, vx: 0, vy: 1.7, vz: winner ? 4 : -4, top: 0, side: 0 }, 'drive');
  run(m, () => m.phase === 'point');
  i.rest(m);
}

test('while the ball rests a swipe is an emote, and right after a point it still belongs to the ball', () => {
  const m = new Match({ first: 1 }),
    i = new Idle();
  over(m, i, 1);
  assert.equal(flick(i, m), 'shot', 'a late swing');
  wait(m, 0.3);
  for (const way of [0, 90, -90, 180]) assert.equal(flick(i, m, way), 'emote');
  assert.equal(m.phase, 'point');
});
test('after an interruption the match has a new clock, and swipes are emotes again at once', () => {
  const m = new Match({ first: 1 }),
    i = new Idle();
  m.t = 140;
  over(m, i, 0);
  // The line broke and is back. A swipe used to swing the racket until this clock had caught up with the old one.
  const n = new Match({ first: 1 });
  i.begin();
  wait(n, 0.4);
  assert.equal(n.phase, 'serve');
  assert.equal(flick(i, n), 'emote');
  over(n, i, 1);
  wait(n, 0.4);
  assert.equal(flick(i, n), 'emote');
});
test('with the ball in the hand a swipe up serves, any other one is a dance', () => {
  const m = new Match({ first: 0 }),
    i = new Idle();
  i.begin();
  wait(m, 0.6);
  assert.equal(flick(i, m, 0), 'shot');
  assert.equal(flick(i, m, 35), 'shot', 'into the corner');
  for (const way of [80, -80, 175]) assert.equal(flick(i, m, way), 'emote');
  assert.ok(m.toss(0));
  for (const way of [0, 80, -80, 175]) assert.equal(flick(i, m, way), 'shot', 'once it is in the air every swipe is a serve');
  i.press(m, m.t, true);
  assert.equal(i.dances(new Match({ first: 0 }), 90, false), false, 'nothing may be said now');
});
test('a trick that was already on its way when the own serve came is no serve, a resting thumb is no trick', () => {
  const m = new Match({ first: 0 }),
    i = new Idle();
  m.score[0] = 1;
  over(m, i, 0);
  wait(m, BREAK - 0.15);
  assert.equal(m.phase, 'point');
  i.press(m, m.t, true);
  run(m, () => m.phase === 'serve', 1);
  m.server = 0;
  assert.ok(i.aside(m, m.t, true));
  wait(m, 0.5);
  assert.equal(i.aside(m, m.t, true), false);
});
test('during a rally every swipe is a shot, also when the ball is with the other one', () => {
  const m = new Match({ first: 0 }),
    i = new Idle();
  m.swing(0, swipe());
  run(m, () => m.phase === 'rally');
  while (m.phase === 'rally') {
    assert.equal(i.resting(m), false);
    m.step();
  }
});
test('online a ball that is plainly dead over there leaves the thumb free, before the other phone has said so', () => {
  const m = new Match({ first: 0 }),
    i = new Idle();
  m.remote = 1;
  const fly = (vy: number, vz: number) => {
    m.place(0, { x: 0, y: 1.1, z: 1.5, vx: 0, vy, vz, top: 0, side: 0 }, 'drive');
  };
  fly(1.7, -4);
  let bounces = 0;
  while (m.goneT < 0) {
    m.step();
    for (const e of m.drain())
      if (e.type === 'bounce' && e.side === 1) {
        bounces++;
        if (bounces === 1) assert.equal(i.resting(m), false, 'they can still reach it');
      }
    assert.ok(m.t < 9);
  }
  assert.equal(m.phase, 'rally');
  assert.deepEqual([...m.score], [0, 0], 'who gets the point is not decided here');
  wait(m, 0.3);
  assert.equal(flick(i, m), 'emote');
  // Their word arrives, and the thumb stays free.
  i.press(m, m.t, true);
  m.hears({ k: 'point', mine: false, why: 'missed' });
  i.rest(m);
  assert.deepEqual([...m.score], [1, 0]);
  assert.equal(flick(i, m), 'emote');
  // Or they have reached it after all.
  fly(1.7, -4);
  assert.equal(m.goneT, -1);
  wait(m, 2);
  assert.ok(m.goneT > 0);
  i.press(m, m.t, true);
  m.hears({
    k: 'hit',
    ball: { x: 0, y: 1, z: 1.5, vx: 0, vy: 1.7, vz: -4, top: 0, side: 0 },
    shot: 'drive',
    grade: 'good',
    charge: 0,
    stretch: 0,
    rally: 3,
    more: false,
  });
  assert.equal(i.aside(m, m.t, true), false, 'now it is about the ball again');
  // Into the net and back on the own half: dead as well.
  fly(-1.2, -3);
  wait(m, 1.2);
  assert.ok(m.goneT > 0);
});
