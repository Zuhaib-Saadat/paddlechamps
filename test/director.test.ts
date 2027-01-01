import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { NONE, worth } from '../src/app/ads.ts';
import { Journal, read, sum, type Entry } from '../src/app/journal.ts';
import { Brain } from '../src/core/brain.ts';
import { FEET, HELP } from '../src/core/help.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { Run } from '../src/core/run.ts';
import { Director, RULES, formOf, moodOf, type Mood, type Past } from '../src/director.ts';
import { ROUND, Road, tuned } from '../src/road.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE } from '../tools/human.ts';

const disk = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => void disk.set(k, v),
    removeItem: (k: string) => void disk.delete(k),
  },
  configurable: true,
});
const run = (score: number, goal = 10000, beaten = 6, mood: Mood = 'even'): Past => ({ score, goal, beaten, mood });
/** A director in a certain mood, for a player with this history. */
const boss = (mood: Mood, past: Past[] = Array.from({ length: 6 }, () => run(8000)), goal = 10000) => {
  for (let seed = 1; seed < 400; seed++) {
    const d = new Director(past, goal, seed);
    if (d.mood === mood) return d;
  }
  return assert.fail(`never ${mood}`);
};
const fresh = { score: 0, balls: 3 };

test('an opponent who gives it everything returns wide balls that used to be lost, but not for ever', () => {
  const back = (grit: number) => {
    let wide = 0,
      got = 0;
    for (let seed = 1; seed < 10; seed++) {
      const style = tuned(RIVALS[0]!, 1),
        m = new Match({ endless: true, first: 0, help: [{ feet: FEET.some, ease: HELP.normal.ease }, {}] }),
        b = new Brain(m, 1, { ...style, skill: { ...style.skill, grit } }, seed),
        me = new Human(m, 0, PEOPLE[2]!, seed + 4);
      let far = false;
      for (let i = 0; i < 120 * 150; i++) {
        b.step();
        me.step();
        m.step();
        for (const e of m.drain()) {
          if (e.type === 'hit' && e.side === 0 && e.shot !== 'serve') {
            const inc = m.incoming[1];
            far = !!inc && Math.abs(inc.x - m.players[1].x) > 1;
            if (far) wide++;
          } else if (e.type === 'hit' && e.side === 1 && far) {
            got++;
            far = false;
          } else if (e.type === 'point') far = false;
        }
      }
    }
    assert.ok(wide > 40, `${wide} wide balls`);
    return got / wide;
  };
  const before = back(0),
    after = back(RIVALS[0]!.grit);
  assert.ok(after > before + 0.12, `${before} ${after}`);
  assert.ok(after < 0.95, 'a corner is still worth aiming at');
});
test('the form follows the last runs, the latest counting most', () => {
  assert.equal(formOf([]), 0);
  assert.equal(formOf([run(1), run(1)]), 6);
  const up = formOf([run(1, 1, 2), run(1, 1, 10)]),
    down = formOf([run(1, 1, 10), run(1, 1, 2)]);
  assert.ok(up > 6 && down < 6);
  assert.ok(
    Math.abs(formOf([run(1, 1, 90), ...Array.from({ length: RULES.form.runs }, () => run(1, 1, 5))]) - 5) < 1e-9,
    'old runs are forgotten',
  );
});
test('moods: a gift after bad runs and in a long drought, never two stiff ones in a row, none for newcomers', () => {
  const dice = Array.from({ length: 100 }, (_, i) => i / 100),
    share = (past: Past[], m: Mood) => dice.filter(d => moodOf(past, d) === m).length / 100,
    normal = [run(8000), run(9000), run(8500), run(12000, 11000), run(8800), run(9100)];
  assert.ok(share(normal, 'open') > 0.15 && share(normal, 'even') > 0.4 && share(normal, 'stiff') > 0.15);
  assert.equal(share([...normal, run(1000), run(2000)], 'open'), 1);
  assert.equal(share([...normal, run(9000, 10000, 6, 'stiff')], 'stiff'), 0);
  assert.equal(share([], 'stiff'), 0);
  assert.equal(share([run(100), run(120)], 'stiff'), 0);
  assert.ok(
    share(
      Array.from({ length: RULES.drought + 1 }, () => run(8000)),
      'open',
    ) >
      share(normal, 'open') * 1.6,
  );
  assert.equal(share([...normal, run(12000)], 'open'), 0, 'a new record is defended first');
});
test('a row of disasters is answered with a gift and never with a stiff run, even when disaster has become usual', () => {
  // From a real log: record 6298, then these. The fifth run came out stiff.
  const log = [run(470, 6298, 2), run(20, 6298, 0), run(182, 6298, 1, 'open'), run(200, 6298, 1)];
  for (const n of [2, 3, 4]) for (let d = 0; d < 1; d += 0.02) assert.equal(moodOf(log.slice(0, n), d), 'open');
  const after = [...log, run(1200, 6298, 3)];
  for (let d = 0; d < 1; d += 0.02) assert.notEqual(moodOf(after, d), 'stiff');
});
test('a good player meets better first opponents than a beginner, and later it is the same for both', () => {
  const low = boss(
      'even',
      Array.from({ length: 6 }, () => run(8000, 10000, 1)),
    ),
    high = boss(
      'even',
      Array.from({ length: 6 }, () => run(8000, 10000, 15)),
    );
  assert.ok(high.push(1, fresh) > low.push(1, fresh) + 0.8);
  assert.ok(Math.abs(high.push(12, fresh) - low.push(12, fresh)) < 1e-9);
  assert.ok(low.ease(1) > high.ease(1));
  assert.equal(low.ease(20), 1);
});
test('the final stretch: they fight around the record, let go after it, and hold the reins when it is far behind', () => {
  const d = boss('stiff'),
    at = (k: number) => d.push(10, { score: 10000 * k, balls: 2 });
  assert.ok(at(0.8) > at(0.7) && at(0.95) > at(0.8) + 0.2);
  assert.ok(at(1.2) < at(1));
  assert.ok(at(2) > at(1.25));
  assert.ok(d.fights);
  const o = boss('open');
  assert.equal(o.push(10, { score: 9500, balls: 3 }), o.push(10, { score: 5000, balls: 3 }), 'a generous run lets the record fall');
  assert.ok(!o.fights);
  assert.ok(!boss('even', [], 0).fights, 'no record, no fight');
});
test('a lost ball brings mercy, the last one a lifeline, and beating many in a row more resistance', () => {
  const d = boss('even'),
    was = d.push(10, fresh);
  for (let i = 0; i < 4; i++) d.won();
  const hot = d.push(10, fresh);
  assert.ok(hot > was);
  d.lost();
  assert.ok(d.push(10, fresh) < was);
  d.won();
  assert.ok(Math.abs(d.push(10, fresh) - was) < 1e-9);
  assert.ok(d.push(10, { score: 2000, balls: 1 }) < d.push(10, { score: 2000, balls: 2 }));
  assert.ok(d.push(10, { score: 2000, balls: 2 }) < d.push(10, { score: 2000, balls: 3 }));
  assert.equal(d.push(10, { score: 8000, balls: 1 }), d.push(10, { score: 8000, balls: 2 }));
});
test('it stays within its limits, only turns the opponents, and the same dice give the same run', () => {
  for (let seed = 1; seed < 60; seed++) {
    const past = Array.from({ length: seed % 12 }, (_, i) => run((i * 3701 + seed * 997) % 14000, 10000, i * 2)),
      a = new Director(past, 10000, seed),
      b = new Director(past, 10000, seed),
      road = new Road(seed);
    for (let n = 1; n < 30; n++) {
      if (n % 7 === 0) {
        a.lost();
        b.lost();
      } else {
        a.won();
        b.won();
      }
      const now = { score: n * 900, balls: 1 + (n % 3) },
        p = a.push(n, now);
      assert.equal(p, b.push(n, now));
      assert.ok(p >= RULES.limits[0] && p <= RULES.limits[1]);
      assert.ok(a.ease(n) >= 1 && a.ease(n) < 1.6);
      const s = a.style(road.stop(n), now);
      assert.deepEqual(s.taste, road.stop(n).rival.style.taste, 'they keep their character');
      assert.ok(Object.values(s.skill).every(Number.isFinite));
      assert.ok(s.skill.slip > 0.01 && s.skill.react > 0.1, 'nobody is perfect');
    }
  }
  const skill = (p: number) => tuned(RIVALS[1]!, 3, p).skill;
  assert.ok(skill(-0.5).react > skill(0).react && skill(0).react > skill(0.5).react);
  assert.ok(skill(-0.5).slip > skill(0).slip && skill(0).slip > skill(0.5).slip);
  assert.deepEqual(tuned(RIVALS[0]!, ROUND + 3, 0).taste, RIVALS[0]!.style.taste);
});
test('whoever sells the rescue must not set the trap: the difficulty knows nothing about adverts, and adverts nothing about the difficulty', () => {
  const uses = (f: string) => [...readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').matchAll(/from '(.*?)'/g)].map(m => m[1]!);
  assert.ok(!uses('director.ts').some(u => /ads|app\/|net\//.test(u)), String(uses('director.ts')));
  assert.ok(!uses('road.ts').some(u => /ads/.test(u)));
  assert.deepEqual(uses('app/ads.ts'), []);
  // Nor does anything that decides a rally know what somebody has bought, or how far they are.
  const core = readdirSync(new URL('../src/core/', import.meta.url)).map(f => `core/${f}`);
  assert.ok(core.length > 6);
  for (const f of [...core, 'director.ts', 'road.ts', 'roster.ts']) assert.ok(!uses(f).some(u => /profile|wardrobe/.test(u)), f);
  assert.ok(!uses('profile.ts').some(u => !/^\.\/core\//.test(u)), 'the profile only listens');
  assert.equal(NONE.ready(), false);
  assert.ok(!worth(100, 10000, 0) && worth(6000, 10000, 1) && worth(100, 0, 3));
});
test('one more ball: once, only after the end, and score and multiplier stay', () => {
  const r = new Run(),
    lose: GameEvent = { type: 'point', winner: 1, why: 'winner', rally: 3, by: null, score: [0, 0] };
  assert.equal(r.second(), false);
  r.on(lose);
  r.on(lose);
  r.on(lose);
  assert.ok(r.over);
  assert.ok(r.second());
  assert.ok(!r.over && r.balls === 1);
  r.on(lose);
  assert.ok(r.over);
  assert.equal(r.second(), false);
});

const entry = (o: Partial<Entry> = {}): Entry => ({
  from: 1000,
  till: 1200,
  rules: 'a1',
  level: 'normal',
  mood: 'even',
  form: 5,
  goal: 1000,
  score: 800,
  beaten: 4,
  returns: 40,
  streak: 12,
  mult: 4,
  secs: 180,
  hits: 44,
  perfect: 20,
  push: [-0.1, 0.2],
  falls: [2, 4, 4],
  end: 'over',
  second: 'none',
  ...o,
});
test('the journal survives closing the game, keeps the last 200 runs and drops what is broken', () => {
  disk.clear();
  const j = new Journal();
  assert.deepEqual(j.list, []);
  j.add(entry());
  j.add(entry({ score: 5, end: 'quit' }));
  assert.deepEqual(new Journal().list, j.list);
  for (let i = 0; i < 230; i++) j.add(entry({ from: i }));
  assert.equal(new Journal().list.length, 200);
  assert.equal(new Journal().list.at(-1)!.from, 229);
  disk.set('pongerchamps-runs', '{oops');
  assert.deepEqual(new Journal().list, []);
  assert.deepEqual(read([null, 3, {}, entry({ mood: 'evil' as Mood }), entry({ score: -1 }), entry({ push: ['x'] as never }), entry()]), [
    entry(),
  ]);
  assert.deepEqual(read('x'), []);
});
test('runs from before there were reasons for lost balls stay readable, and forgetting them empties the journal', () => {
  const e = entry({ lost: ['late 5', 'idle 1', 'out 7'] });
  assert.deepEqual(read([entry(), e]), [entry(), e]);
  assert.deepEqual(read([entry({ lost: [3] as never })]), []);
  disk.clear();
  const j = new Journal();
  j.add(e);
  j.clear();
  assert.deepEqual(new Journal().list, []);
});
test('the director sees finished runs of the same difficulty, and an old record counts as experience', () => {
  disk.clear();
  const j = new Journal(),
    best = { score: 9000, returns: 80, streak: 30, mult: 7, beaten: 10 };
  assert.deepEqual(j.past('normal', null), []);
  assert.equal(formOf(j.past('normal', best)), 7);
  j.add(entry({ level: 'easy' }));
  j.add(entry({ end: 'quit' }));
  assert.equal(j.past('normal', best).length, 1);
  j.add(entry({ beaten: 3 }));
  assert.equal(formOf(j.past('normal', best)), 3);
  const s = sum([entry(), entry({ from: 1300, till: 1500, score: 1500 }), entry({ from: 9000, till: 9100, end: 'quit' })]);
  assert.deepEqual([s.runs, s.records, s.close, s.again], [3, 0.5, 0.5, 0.5]);
});
