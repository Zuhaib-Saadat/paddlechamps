// Lets simulated people of different skill play against all eight opponents and prints how often they would win a match.
//   npm run balance                 every person on "Normal"
//   npm run balance -- easy 300     another difficulty, more points per pairing
//   npm run balance -- normal 200 chip,brick    only some opponents
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Brain } from '../src/core/brain.ts';
import { Match, TO, type GameEvent } from '../src/core/match.ts';
import { FEET, HELP, suited, type Level } from '../src/core/help.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE } from './human.ts';
import { average, share } from './sim.ts';

export interface Duel {
  points: number;
  won: number;
  gap: number;
  rally: number;
  long: number;
  secs: number;
  lost: Record<string, number>;
  gained: Record<string, number>;
  perfect: number;
  clean: number;
  hits: number;
  smashes: number;
  shots: Record<string, number>;
}

export function duel(personIndex: number, rivalId: string, level: Level, points: number, seed: number): Duel {
  const r = RIVALS.find(x => x.id === rivalId)!,
    h = HELP[level],
    m = new Match({ endless: true, first: (seed % 2) as 0 | 1, help: [{ feet: FEET.some, ease: h.ease }, {}] });
  const them = new Brain(m, 1, suited(r.style, level), seed + 1),
    me = new Human(m, 0, PEOPLE[personIndex]!, seed + 2);
  const d: Duel = {
      points: 0,
      won: 0,
      gap: 0,
      rally: 0,
      long: 0,
      secs: 0,
      lost: {},
      gained: {},
      perfect: 0,
      clean: 0,
      hits: 0,
      smashes: 0,
      shots: {},
    },
    rallies: number[] = [],
    gaps: number[] = [],
    count = (o: Record<string, number>, k: string) => {
      o[k] = (o[k] ?? 0) + 1;
    };
  let last = 0;
  const see = (e: GameEvent) => {
    if (e.type === 'hit') {
      if (e.shot !== 'serve') gaps.push(m.t - last);
      last = m.t;
    }
    if (e.type === 'hit' && e.side === 0 && e.shot !== 'serve') {
      d.hits++;
      if (e.grade === 'perfect') d.perfect++;
      if (e.grade === 'good' || e.grade === 'perfect') d.clean++;
      if (e.shot === 'smash') d.smashes++;
      count(d.shots, e.shot);
    }
    if (e.type === 'point') {
      d.points++;
      rallies.push(e.rally);
      if (e.winner === 0) {
        d.won++;
        count(d.gained, e.by === 'smash' ? 'smash' : e.why);
      } else count(d.lost, e.by === 'smash' ? 'smash' : e.why);
    }
  };
  for (let i = 0; i < 120 * 60 * 90 && d.points < points; i++) {
    them.step();
    me.step();
    m.step();
    for (const e of m.drain()) see(e);
  }
  d.rally = average(rallies);
  d.gap = average(gaps);
  d.long = Math.max(...rallies);
  d.secs = m.t / d.points;
  return d;
}
/** Chance to win a match from the chance to win one point: first to 5, but two points ahead. */
export function matchChance(p: number, to = TO) {
  const q = 1 - p;
  let sum = 0,
    ways = 1; // ways: how many orders lead to `to` points against k
  for (let k = 0; k <= to - 2; k++) {
    sum += ways * p ** to * q ** k;
    ways = (ways * (to + k)) / (k + 1);
  }
  let even = 1;
  for (let k = 1; k < to; k++) even = (even * (to - 1 + k)) / k; // the ways to 4 : 4
  return sum + (even * (p * q) ** (to - 1) * p * p) / (p * p + q * q);
}

if (!isMainThread) {
  const jobs = workerData as [number, string, Level, number, number][];
  for (const j of jobs) parentPort!.postMessage([j[0], j[1], duel(...j)]);
} else if (process.argv[1]?.endsWith('balance.ts')) {
  const [level = 'normal', n = '160', only] = process.argv.slice(2),
    ids = only ? only.split(',') : RIVALS.map(r => r.id),
    all = new Map<string, Duel>(),
    jobs: [number, string, Level, number, number][] = [];
  for (const id of ids) PEOPLE.forEach((_, i) => jobs.push([i, id, level as Level, Number(n), 100 + i * 17 + ids.indexOf(id) * 5]));
  const t0 = Date.now();
  await Promise.all(
    [0, 1].map(
      w =>
        new Promise<void>((ok, no) => {
          const k = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % 2 === w), execArgv: process.execArgv });
          k.on('message', ([i, id, d]: [number, string, Duel]) => all.set(`${id}/${i}`, d));
          k.on('error', no);
          k.on('exit', () => ok());
        }),
    ),
  );
  console.log(
    `${level}, ${n} points each, ${((Date.now() - t0) / 1000).toFixed(0)} s\nchance to win a match (a point)${PEOPLE.map(p => p.name.padStart(11)).join('')}   |  rally length and seconds per point`,
  );
  for (const id of ids) {
    const l = PEOPLE.map((_, i) => all.get(`${id}/${i}`)!);
    console.log(
      `${id.padEnd(31)}${l.map(d => `${(matchChance(d.won / d.points) * 100).toFixed(0)}% (${((d.won / d.points) * 100).toFixed(0)})`.padStart(11)).join('')}   |  ${l.map(d => `${d.rally.toFixed(1)}/${d.secs.toFixed(0)}s`).join('  ')}  every ${l[1]!.gap.toFixed(2)} s`,
    );
  }
  console.log('\nhow the points end for "good"');
  for (const id of ids) {
    const d = all.get(`${id}/2`)!;
    console.log(
      `${id.padEnd(10)} won ${share(d.gained)}\n${' '.repeat(11)}lost ${share(d.lost)}\n${' '.repeat(11)}perfect ${((d.perfect / d.hits) * 100).toFixed(0)}%, clean ${((d.clean / d.hits) * 100).toFixed(0)}%, smashes per point ${(d.smashes / d.points).toFixed(2)}, longest ${d.long}`,
    );
  }
}
