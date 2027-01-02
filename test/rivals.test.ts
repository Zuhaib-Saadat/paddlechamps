import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Brain } from '../src/core/brain.ts';
import { LEAD } from '../src/core/constants.ts';
import { FEET } from '../src/core/help.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { swipe } from '../src/core/shots.ts';
import { RIVALS } from '../src/roster.ts';
import { duel, matchChance } from '../tools/balance.ts';
import { Human, PEOPLE } from '../tools/human.ts';

const rival = (id: string) => RIVALS.find(r => r.id === id)!;
/** What an opponent plays against a good player, serves not counted. */
function habits(id: string, points = 60) {
  const m = new Match({ endless: true, first: 0, help: [{ feet: FEET.some, ease: 1.08 }, {}] }),
    them = new Brain(m, 1, rival(id).style, 11),
    me = new Human(m, 0, PEOPLE[2]!, 12),
    shots: Record<string, number> = {},
    sides: number[] = [],
    aims: number[] = [];
  let n = 0,
    done = 0,
    next = false;
  for (let i = 0; i < 120 * 60 * 40 && done < points; i++) {
    them.step();
    me.step();
    m.step();
    for (const e of m.drain()) {
      if (e.type === 'hit') {
        next = e.side === 1 && e.shot !== 'serve';
        if (next) {
          n++;
          const s = m.players[1].swing!.stroke;
          if (s.kind === 'swipe') aims.push(s.aim);
          shots[e.shot] = (shots[e.shot] ?? 0) + 1;
        }
      }
      if (e.type === 'bounce' && e.side === 0 && next) {
        sides.push(e.x);
        next = false;
      }
      if (e.type === 'point') {
        done++;
        next = false;
      }
    }
  }
  return { share: (...k: string[]) => k.reduce((s, x) => s + (shots[x] ?? 0), 0) / n, sides, aims, n };
}
test('every opponent plays in character', () => {
  const chip = habits('chip'),
    dizzy = habits('dizzy'),
    skye = habits('skye'),
    smash = habits('smashley'),
    gramps = habits('gramps'),
    polly = habits('polly');
  assert.ok(chip.share('chop', 'drop') > 0.5, `Chip chops ${chip.share('chop', 'drop')}`);
  assert.ok(dizzy.share('curve') > 0.35, `Dizzy bends ${dizzy.share('curve')}`);
  assert.ok(skye.share('lob') > 0.25, `Skye lobs ${skye.share('lob')}`);
  const hard = (h: typeof chip) => h.share('smash', 'power');
  assert.ok(
    hard(smash) > 0.22 && [chip, dizzy, skye, gramps, polly].every(o => hard(o) < hard(smash) / 3),
    `Smashley hits hard ${hard(smash)}`,
  );
  const turns = polly.aims.filter((x, i) => i && x * polly.aims[i - 1]! < 0).length / (polly.aims.length - 1);
  assert.ok(turns > 0.65, `Polly alternates ${turns}`);
  const wide = (l: number[]) => l.reduce((s, x) => s + Math.abs(x), 0) / l.length;
  assert.ok(wide(gramps.sides) < wide(polly.sides), 'Gramps plays to the middle');
});
test('the computer never reacts to a swipe before the ball is hit', () => {
  for (const id of ['smashley', 'grand']) {
    const path = (aim: number) => {
      const m = new Match({ endless: true, first: 1, help: [{ feet: 0.8 }, {}] }),
        b = new Brain(m, 1, rival(id).style, 5),
        x: number[] = [];
      let swung = false,
        before: number[] = [],
        after: number[] = [];
      for (let i = 0; i < 3000; i++) {
        const inc = m.incoming[0];
        if (inc) m.move(0, inc.x - 0.36, 1.95);
        if (inc && !swung && m.receiver === 0 && m.t >= inc.t - LEAD) {
          swung = true;
          m.swing(0, swipe({ aim }));
        }
        b.step();
        m.step();
        x.push(m.players[1].x, m.players[1].z);
        const hit = m.drain().some((e: GameEvent) => e.type === 'hit' && e.side === 0);
        if (hit) {
          before = [...x];
          x.length = 0;
          for (let k = 0; k < 60; k++) {
            b.step();
            m.step();
            x.push(m.players[1].x);
          }
          after = [...x];
          return { before, after };
        }
      }
      assert.fail('never got to hit');
    };
    const l = path(-0.9),
      r = path(0.9);
    assert.deepEqual(l.before, r.before, `${id} knew the direction too early`);
    assert.notDeepEqual(l.after, r.after, `${id} does not look at the ball`);
  }
});
test('the tour gets harder: nobody is lost at the start, and the champion is a mountain', () => {
  const win = (person: number, id: string, points = 90) => {
    const d = duel(person, id, 'normal', points, 40 + person);
    return matchChance(d.won / d.points);
  };
  assert.ok(win(0, 'gramps') > 0.3, 'somebody new can beat Gramps');
  assert.ok(win(1, 'gramps') > 0.9);
  assert.ok(win(1, 'chip') > 0.5);
  assert.ok(win(1, 'smashley') < 0.4);
  assert.ok(win(1, 'grand', 300) < 0.1);
  assert.ok(win(3, 'grand') > 0.6, 'and it can be climbed');
});
test('the chance to win a match', () => {
  assert.equal(matchChance(0.5).toFixed(6), '0.500000');
  assert.ok(Math.abs(matchChance(0.6) + matchChance(0.4) - 1) < 1e-9);
  assert.ok(matchChance(0.6) > 0.7);
});
