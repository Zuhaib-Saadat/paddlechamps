// How quickly levels and style points come: simulated people play runs and matches on the tour, and the real rules of profile.ts count.
//   npm run balance:xp            20 minutes a day
//   npm run balance:xp -- 45 4    45 minutes, and four times as fond of showing off
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Brain } from '../src/core/brain.ts';
import { FEET, HELP, suited } from '../src/core/help.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { GOALS, Profile, newMe, standing } from '../src/profile.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE, showing } from './human.ts';
import { trip } from './run.ts';

/** How often each of them tries a turnaround or a snake when there is a chance, and which opponent is a fair one. */
const FOND = Number(isMainThread ? (process.argv[3] ?? 1) : (workerData as unknown[])[2]),
  WHO = (
    [
      [0.0125, 0.005, 'gramps'],
      [0.04, 0.02, 'chip'],
      [0.0625, 0.04, 'smashley'],
      [0.09, 0.0625, 'grand'],
    ] as const
  ).map(([turn, snake, id]) => [Math.min(1, turn * FOND), Math.min(1, snake * FOND), id] as const);
/** Something that was played: its events, and how good it was. */
interface Play {
  mode: 'rally' | 'match';
  secs: number;
  events: (GameEvent | ['mult' | 'run', number])[];
  won: boolean;
}

function rally(i: number, seed: number): Play {
  const events: Play['events'] = [],
    [turn, snake] = WHO[i]!;
  let beaten = 0;
  const t = trip(i, 'normal', seed, 1800, [], 0, undefined, showing(PEOPLE[i]!, turn, snake), (e, news) => {
    events.push(e);
    for (const n of news) {
      if (n.type === 'mult' && n.up) events.push(['mult', n.now]);
      if (n.type === 'beaten') events.push(['run', ++beaten]);
    }
  });
  return { mode: 'rally', secs: t.secs, events, won: false };
}
function match(i: number, seed: number): Play {
  const [turn, snake, id] = WHO[i]!,
    r = RIVALS.find(x => x.id === id)!,
    h = HELP.normal,
    events: Play['events'] = [],
    m = new Match({ first: (seed % 2) as 0 | 1, help: [{ feet: FEET.some, ease: h.ease, style: true }, {}] });
  const them = new Brain(m, 1, suited(r.style, 'normal'), seed + 1),
    me = new Human(m, 0, showing(PEOPLE[i]!, turn, snake), seed + 2);
  while (m.phase !== 'over' && m.t < 1800) {
    them.step();
    me.step();
    m.step();
    for (const e of m.drain()) events.push(e);
  }
  return { mode: 'match', secs: m.t, events, won: m.score[0] > m.score[1] };
}
function count(p: Profile, x: Play) {
  p.begin();
  for (const e of x.events)
    if (Array.isArray(e)) p.best(e[0], e[1]);
    else p.on(e);
  p.finish({ won: x.won, tour: x.mode === 'match' });
  return p.haul();
}

if (!isMainThread) {
  const [i, seeds] = workerData as [number, number[], number];
  parentPort!.postMessage(seeds.flatMap(s => [rally(i, s), match(i, s)]));
} else {
  const minutes = Number(process.argv[2] ?? 20),
    seeds = Array.from({ length: 16 }, (_, k) => 500 + k * 31),
    all: Play[][] = [];
  for (const pair of [
    [0, 1],
    [2, 3],
  ])
    await Promise.all(
      pair.map(
        i =>
          new Promise<void>((ok, no) => {
            const w = new Worker(new URL(import.meta.url), { workerData: [i, seeds, FOND], execArgv: process.execArgv });
            w.on('message', (l: Play[]) => {
              all[i] = l;
            });
            w.on('error', no);
            w.on('exit', () => ok());
          }),
      ),
    );
  const name = (i: number) => PEOPLE[i]!.name.padEnd(12),
    date = (d: number) => new Date(Date.UTC(2026, 11, 31 + d)).toISOString().slice(0, 10);
  console.log('XP, coins and style points per minute of play, without goals and on a fresh day');
  for (let i = 0; i < 4; i++)
    console.log(
      name(i),
      (['rally', 'match'] as const)
        .map(mode => {
          let xp = 0,
            coins = 0,
            style = 0,
            shots = 0,
            most = 0,
            secs = 0;
          for (const x of all[i]!.filter(x => x.mode === mode)) {
            const p = new Profile({ ...newMe(), xp: 1e6 }, () => '2026-12-31');
            p.goals;
            p.me.day.done = GOALS.map(g => g.id);
            const h = count(p, x);
            xp += h.xp;
            coins += h.coins;
            style += h.style;
            shots += h.shots;
            most = Math.max(most, h.style);
            secs += x.secs;
          }
          return `${mode} ${((xp / secs) * 60).toFixed(1)} XP ${((coins / secs) * 60).toFixed(1)} coins ${((style / secs) * 60).toFixed(1)} style, ${(secs / 16 / 60).toFixed(1)} min and ${(shots / 16).toFixed(1)} style shots each, at best ${most} style`;
        })
        .join('   |   '),
    );
  console.log(`\nlevel, and all coins and style points so far, with ${minutes} minutes a day (three quarters of them really in play)`);
  for (let i = 0; i < 4; i++) {
    let today = 0,
      k = 0,
      style = 0,
      coins = 0,
      done = 0,
      turns = 0,
      snakes = 0;
    const p = new Profile(newMe(), () => date(today)),
      at: string[] = [];
    for (today = 0; today < 60; today++) {
      let left = minutes * 45;
      while (left > 0) {
        const x = all[i]![(k++ * 7 + today) % all[i]!.length]!;
        left -= x.secs;
        const h = count(p, x);
        style += h.style;
        coins += h.coins;
        done += h.goals.length;
      }
      turns += p.me.day.n.turnaround ?? 0;
      snakes += p.me.day.n.snake ?? 0;
      if ([1, 7, 30, 60].includes(today + 1)) at.push(`day ${today + 1}: level ${standing(p.me.xp).n}, ${coins} coins, ${style} style`);
    }
    console.log(
      name(i),
      at.join('   '),
      `  a day: ${(turns / 60).toFixed(0)} turnarounds and ${(snakes / 60).toFixed(0)} snakes land, ${(done / 60).toFixed(1)} goals`,
    );
  }
}
