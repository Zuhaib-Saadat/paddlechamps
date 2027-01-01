// The jump smash: two touches, a crouch, and the top of the bounce. And opponents who like to show off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Twice } from '../src/app/twice.ts';
import { Brain } from '../src/core/brain.ts';
import { LEAD, STEP } from '../src/core/constants.ts';
import { HELP, FEET, suited } from '../src/core/help.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { isStyle, leap, swipe, tap, type ShotKind } from '../src/core/shots.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE } from '../tools/human.ts';
import { after, feed, find, newMatch, until, wait } from './play.ts';

/** A ball that bounces high, but is no lob: 1.35 m. low: one that does not. */
const bounces = (m: Match, low = false) => (low ? feed(m, 0.3, 0.95, 4.4, 0.5) : feed(m, 0.3, 0.75, 2.5, 0.6, 0, 0.6, 1.9));
/** Crouches, and swipes `off` seconds away from the top. */
function jumped(off: number, aim = 0, low = false) {
  const m = newMatch({ feet: 0.8, style: true });
  bounces(m, low);
  wait(m, () => m.t - m.hitT > 0.2);
  m.wind(0, m.t, true);
  m.step();
  const top = m.incoming[0]!.top;
  wait(m, () => {
    const i = m.incoming[0];
    return !!i && m.t >= i.t - LEAD + off - STEP / 2;
  });
  m.swing(0, leap(aim), m.t);
  return { top, ...after(m) };
}

test('a jump smash at the top of the bounce is as fast as a full smash and goes where the swipe points', () => {
  for (const aim of [-0.8, 0, 0.8]) {
    const o = jumped(0, aim);
    assert.ok(o.top && o.top.y > 1.27, 'it bounces high');
    assert.equal(o.hit?.shot, 'jump');
    assert.equal(o.hit.grade, 'perfect');
    assert.ok(o.hit.speed > 8.5, `${o.hit.speed} m/s`);
    assert.ok(o.bounce, 'it lands');
    if (aim) assert.ok(o.bounce.x * aim > 0.2, `at ${o.bounce.x}`);
  }
});
test('its moment is the top of the bounce, and crouching does not move the ring for whoever lets go again', () => {
  const m = newMatch({ feet: 0.8, style: true });
  bounces(m);
  wait(m, () => m.t - m.hitT > 0.2);
  const ring = m.incoming[0]!,
    top = ring.top!;
  assert.ok(!ring.leap);
  m.wind(0, m.t, true);
  m.step();
  const inc = m.incoming[0]!;
  assert.ok(inc.leap);
  assert.equal(inc.t, top.t);
  let high = 0;
  const at = m.path!.samples.filter(s => s.t > ring.bounceT);
  for (const s of at) high = Math.max(high, s.y);
  assert.ok(Math.abs(inc.y - high) < 0.03, `${inc.y} of ${high}`);
  m.unwind(0);
  m.step();
  assert.equal(m.incoming[0]!.t, ring.t);
  assert.ok(!m.incoming[0]!.leap);
});
test('much too early makes dizzy, too late is a miss, and a low ball gets an ordinary shot', () => {
  const early = jumped(-0.19);
  assert.equal(early.whiff?.why, 'early');
  assert.ok(early.whiff.dizzy, 'dizzy');
  assert.equal(jumped(0.19).whiff?.why, 'late');
  const low = jumped(0, 0.3, true);
  assert.equal(low.top, null);
  assert.ok(low.hit && !isStyle(low.hit.shot), low.hit?.shot);
  assert.ok(low.bounce);
});

// ---- two touches ------------------------------------------------------------------------------------------------------
/** Touches the glass at the given moments before the ring: down and up. Gives whatever the match did. */
function touches(list: [down: number, up: number][], hold = false) {
  const m = newMatch({ feet: 0.8, style: true }),
    two = new Twice(),
    all: GameEvent[] = [];
  bounces(m);
  wait(m, () => m.t - m.hitT > 0.1);
  const t = m.incoming[0]!.t - LEAD;
  let i = 0,
    down = false;
  while (m.phase === 'rally' && m.t < t + 1) {
    const n = list[i];
    if (n && !down && m.t >= t + n[0]) {
      down = true;
      two.press(m.t);
      if (hold && i === list.length - 1) {
        m.wind(0, m.t, two.second);
        i = 99;
      }
    } else if (n && down && m.t >= t + n[1]) {
      down = false;
      i++;
      if (!two.tap(m, t + n[0], m.t)) m.swing(0, tap(), t + n[0]);
    }
    two.step();
    m.step();
    all.push(...m.drain());
    if (hold && i === 99) break;
  }
  return { m, hit: all.find(e => e.type === 'hit' && e.side === 0), swing: find(all, 'swing'), whiff: find(all, 'whiff') };
}
test('a tap in time is a block at that very moment, never delayed by waiting for a second one', () => {
  const o = touches([[-0.02, 0.05]]);
  assert.equal(o.hit?.type === 'hit' && o.hit.shot, 'block');
});
test('a tap that is too early stays a miss if no second one comes', () => {
  const o = touches([[-0.35, -0.3]]);
  assert.equal(o.whiff?.why, 'early');
});
test('a tap and then a thumb that stays down is the crouch; one that comes too late is not', () => {
  const quick = touches(
    [
      [-0.45, -0.4],
      [-0.3, 9],
    ],
    true,
  );
  assert.ok(quick.m.players[0].leap);
  assert.equal(quick.swing, undefined, 'the first tap was no shot');
  const slow = touches(
    [
      [-0.6, -0.55],
      [-0.15, 9],
    ],
    true,
  );
  assert.ok(!slow.m.players[0].leap);
});
test('a tap while the ball is still on its way to the other side does not spoil the next shot', () => {
  const m = newMatch({ feet: 0.8, style: true }),
    two = new Twice();
  bounces(m);
  wait(m, () => m.t >= m.incoming[0]!.t - LEAD - STEP / 2);
  m.swing(0, swipe(), m.t);
  until(m, 'hit');
  for (let i = 0; i < 40; i++) m.step();
  assert.equal(m.receiver, 1);
  two.press(m.t);
  assert.ok(two.tap(m, m.t, m.t + 0.05));
  for (let i = 0; i < 20; i++) {
    two.step();
    m.step();
  }
  bounces(m);
  m.drain();
  for (let i = 0; i < 40; i++) {
    two.step();
    m.step();
  }
  assert.ok(!m.drain().some(e => e.type === 'whiff' && e.side === 0));
});

// ---- opponents who show off -------------------------------------------------------------------------------------------
/** How often an opponent's shots are for show against somebody who gives easy balls now and then, and what else there was. */
function shows(i: number, flair?: number, secs = 160) {
  const made: Partial<Record<ShotKind, number>> = {};
  let n = 0,
    style = 0,
    bonks = 0;
  for (const seed of [1, 2]) {
    const m = new Match({ endless: true, first: 1, help: [{ feet: FEET.some, ease: HELP.normal.ease }, {}] }),
      r = RIVALS[i]!,
      them = new Brain(m, 1, { ...suited(r.style, 'normal'), skill: { ...r.style.skill, flair: flair ?? r.style.skill.flair! } }, seed),
      me = new Human(m, 0, PEOPLE[1]!, seed + 5);
    while (m.t < secs) {
      them.step();
      me.step();
      m.step();
      for (const e of m.drain()) {
        if (e.type === 'hit' && e.side === 1) {
          n++;
          made[e.shot] = (made[e.shot] ?? 0) + 1;
          if (isStyle(e.shot)) style++;
        }
        if (e.type === 'point' && e.why === 'bonk') bonks++;
      }
    }
  }
  return { share: style / n, made, bonks };
}
test('each opponent of the tour likes to show off more than the one before, and more on a harder level', () => {
  const rates = RIVALS.map(r => r.style.skill.flair!);
  rates.forEach((f, i) => assert.ok(i === 0 || f > rates[i - 1]!));
  const f = (l: 'easy' | 'normal' | 'pro') => suited(RIVALS[7]!.style, l).skill.flair!;
  assert.ok(f('easy') < f('normal') && f('normal') < f('pro') && f('pro') <= 1);
});
test('they really do it, in their own ways, and never when they are not meant to', () => {
  const champ = shows(7),
    all = shows(7, 1),
    chip = shows(2, 1),
    calm = shows(7, 0);
  assert.ok(champ.share > 0.06, `${champ.share}`);
  assert.ok(all.made.turnaround && all.made.jump, JSON.stringify(all.made));
  assert.ok(chip.made.snake, JSON.stringify(chip.made));
  assert.equal(calm.share, 0);
  assert.equal(calm.bonks, 0);
});
test('it is a gamble: whoever always shows off also gets the ball on the head now and then', () => {
  assert.ok(shows(2, 1).bonks + shows(6, 1).bonks > 0);
});
