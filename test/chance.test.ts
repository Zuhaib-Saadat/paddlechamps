// A ball that is a gift, and what becomes of it: who wiggles, and who takes the chance.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain } from '../src/core/brain.ts';
import { WEAK, chance, wrongShot, type Offer } from '../src/core/chance.ts';
import { COURT, LEAD } from '../src/core/constants.ts';
import { FEET } from '../src/core/help.ts';
import { Match } from '../src/core/match.ts';
import { swipe, tap, type Stroke } from '../src/core/shots.ts';
import { RIVALS, rival } from '../src/roster.ts';
import { Human, PEOPLE } from '../tools/human.ts';
import { feed, newMatch, until, wait } from './play.ts';

const easy: Offer = { y: 1.35, speed: 2.4, time: 1.1, far: 0.2, top: 0, side: 0 };

test('high and slow is a gift, low or fast is not, and everything that makes it harder counts', () => {
  assert.ok(chance(easy) > 0.95);
  assert.equal(chance({ ...easy, y: 1 }), 0, 'too low to hit hard');
  for (const harder of [{ speed: 4.5 }, { top: 0.9 }, { side: 1 }, { far: 2.2 }, { y: 1.9 }])
    assert.ok(chance({ ...easy, ...harder }) < chance(easy) - 0.1, JSON.stringify(harder));
});

test('only the wrong shot wiggles: nothing that was badly hit, no serve, no style shot, and less after a hard ball', () => {
  assert.ok(wrongShot(0.9, 'block', 'good', 0, 3.5) > 0.9);
  assert.equal(wrongShot(WEAK.from - 0.01, 'block', 'good', 0, 3.5), 0);
  for (const g of ['early', 'late'] as const) assert.equal(wrongShot(1, 'block', g, 0, 3.5), 0, 'the screen says Early or Late already');
  assert.equal(wrongShot(1, 'block', 'good', 0.8, 3.5), 0, 'at full stretch there was no choice');
  for (const s of ['serve', 'snake', 'turnaround', 'jump'] as const) assert.equal(wrongShot(1, s, 'good', 0, 3.5), 0);
  assert.equal(wrongShot(0.9, 'lob', 'good', 0, 6.5), 0, 'after a smash a lob is the right answer');
});

test('in a match: a tap from far back at an easy ball wiggles, a drive does not', () => {
  const weak = (s: Stroke, z: number, speed: number) => {
    const m = newMatch({ feet: FEET.some });
    m.move(0, 0, z);
    for (let i = 0; i < 90; i++) m.step();
    feed(m, 0, 0.95, speed);
    wait(m, () => m.t >= m.incoming[0]!.t - LEAD);
    m.swing(0, s);
    until(m, 'hit');
    return m.weak;
  };
  assert.ok(weak(tap(), 2.9, 3.2) > 0.4);
  assert.equal(weak(swipe({ pace: 0.6 }), 1.95, 3.2), 0);
});

test('opponents take a gift, each in their own way, and never send a lob back with a lob', () => {
  const does = (id: string, nose?: number) => {
    const n: Record<string, number> = {};
    for (let seed = 1; seed <= 40; seed++) {
      const m = new Match({ endless: true, first: 0 }),
        r = rival(id),
        b = new Brain(m, 1, { ...r.style, skill: { ...r.style.skill, flair: 0, slip: 0, nose: nose ?? 1 } }, seed);
      m.move(0, 0.5, COURT.zReady);
      for (let i = 0; i < 120; i++) m.step();
      // My lob, in their frame: high, slow and in the middle.
      m.place(0, { x: 0, y: 1, z: 2.3, vx: 0, vy: 4.1, vz: -2.75, top: 0.2, side: 0 }, 'lob');
      for (let i = 0; i < 400 && m.phase === 'rally'; i++) {
        b.step();
        m.step();
        const hit = m.drain().find(e => e.type === 'hit');
        if (hit?.type === 'hit') {
          n[hit.shot] = (n[hit.shot] ?? 0) + 1;
          break;
        }
      }
    }
    return n;
  };
  const share = (n: Record<string, number>, ...k: string[]) =>
    k.reduce((s, x) => s + (n[x] ?? 0), 0) / Object.values(n).reduce((a, b) => a + b, 0);
  const all = Object.fromEntries(RIVALS.map(r => [r.id, does(r.id)]));
  const say = JSON.stringify(all);
  assert.ok(share(all.smashley!, 'smash', 'power') > 0.9, say);
  assert.ok(share(all.brick!, 'smash', 'power') > 0.9, say);
  assert.ok(share(all.chip!, 'chop', 'drop') > 0.9, say);
  assert.ok(share(all.dizzy!, 'curve') > 0.9, say);
  assert.ok(share(all.polly!, 'drive') > 0.9 && share(all.gramps!, 'drive') > 0.9, say);
  assert.ok(share(all.skye!, 'drop', 'smash', 'power') > 0.9, say);
  for (const r of RIVALS) assert.ok(share(does(r.id, 0), 'lob') < 0.3, `${r.id} lobs back even without noticing the chance`);
});

test('whoever only lobs gets less than with ordinary shots', () => {
  const won = (id: string, lobs: boolean) => {
    const m = new Match({ endless: true, first: 0, help: [{ feet: FEET.some, ease: 1.08 }, {}] }),
      them = new Brain(m, 1, rival(id).style, 11),
      me = new Human(m, 0, PEOPLE[2]!, 23);
    if (lobs) (me as unknown as { choose: () => unknown }).choose = () => tap();
    let n = 0,
      mine = 0;
    while (n < 60) {
      them.step();
      me.step();
      if (lobs && m.phase === 'rally') m.move(0, m.players[0].wantX, Math.max(2.55, (m.incoming[0]?.z ?? 0) + 0.42));
      m.step();
      for (const e of m.drain())
        if (e.type === 'point') {
          n++;
          if (e.winner === 0) mine++;
        }
    }
    return mine / n;
  };
  for (const id of ['brick', 'smashley', 'grand'])
    assert.ok(won(id, true) < won(id, false) - 0.05, `${id}: ${won(id, true)} with lobs, ${won(id, false)} without`);
});
