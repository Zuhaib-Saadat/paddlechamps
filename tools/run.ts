// Lets simulated people play whole runs of the endless rally and prints how far they get.
//   npm run balance:run            40 runs per person on "Normal"
//   npm run balance:run -- easy 80
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Brain, type Player } from '../src/core/brain.ts';
import { FEET, HELP, suited, type Level } from '../src/core/help.ts';
import { Match, type GameEvent } from '../src/core/match.ts';
import { Run, type RunEvent } from '../src/core/run.ts';
import { Director, RULES, type Mood, type Past, type Rules } from '../src/director.ts';
import { Road } from '../src/road.ts';
import { Human, PEOPLE, type Person } from './human.ts';
import { at, average } from './sim.ts';

export interface Trip {
  mood: Mood;
  goal: number;
  pushes: number[];
  score: number;
  beaten: number;
  returns: number;
  streak: number;
  mult: number;
  secs: number;
  ended: boolean;
  faced: number[];
  fell: number[];
  when: number[];
  balls: number;
}
export function trip(
  person: number,
  level: Level,
  seed: number,
  most = 1800,
  past: Past[] = [],
  goal = 0,
  rules: Rules = RULES,
  who: Person = PEOPLE[person]!,
  hear?: (e: GameEvent, news: RunEvent[]) => void,
): Trip {
  const h = HELP[level],
    road = new Road(seed),
    run = new Run(goal),
    boss = new Director(past, goal, seed, rules),
    m = new Match({ relay: true, first: 0, server: 1, help: [{ feet: FEET.some, ease: h.ease, style: !!who.style }, {}] }),
    me = new Human(m, 0, who, seed + 2);
  const style = (n: number): Player => suited(boss.style(road.stop(n), run), level);
  const meet = (n: number) => {
    m.players[0].help.ease = h.ease * boss.ease(n);
    o.pushes.push(boss.push(n, run));
    return new Brain(m, 1, style(n), seed + n);
  };
  const o: Trip = {
    mood: boss.mood,
    goal,
    pushes: [],
    score: 0,
    beaten: 0,
    returns: 0,
    streak: 0,
    mult: 1,
    secs: 0,
    ended: false,
    faced: [],
    fell: [],
    when: [],
    balls: 0,
  };
  let them = meet(1);
  while (!run.over && m.t < most) {
    them.step();
    me.step();
    m.step();
    for (const e of m.drain()) {
      if (e.type === 'enter') them = meet(run.beaten + 1);
      const news = run.on(e);
      hear?.(e, news);
      for (const r of news) {
        if (r.type === 'beaten') {
          boss.won();
          o.faced.push(run.beaten);
          o.when.push(m.t);
        }
        if (r.type === 'lost') {
          boss.lost();
          them.tune(style(run.beaten + 1));
          o.fell.push(run.beaten + 1);
        }
        if (r.type === 'near') them.tune(style(run.beaten + 1));
        if (r.type === 'ball') o.balls++;
      }
    }
  }
  return Object.assign(o, {
    score: run.score,
    beaten: run.beaten,
    returns: run.returns,
    streak: run.longest,
    mult: run.best,
    secs: m.t,
    ended: run.over,
  });
}

if (!isMainThread && Array.isArray((workerData as { trips?: unknown }).trips)) {
  for (const [p, l, s] of (workerData as { trips: [number, Level, number][] }).trips) parentPort!.postMessage([p, trip(p, l, s)]);
} else if (process.argv[1]?.endsWith('run.ts')) {
  const [level = 'normal', n = '40'] = process.argv.slice(2),
    jobs: [number, Level, number][] = [];
  for (let i = 0; i < Number(n); i++) PEOPLE.forEach((_, p) => jobs.push([p, level as Level, 1000 + i * 37]));
  const all: Trip[][] = PEOPLE.map(() => []),
    t0 = Date.now();
  await Promise.all(
    [0, 1].map(
      w =>
        new Promise<void>((ok, no) => {
          const k = new Worker(new URL(import.meta.url), {
            workerData: { trips: jobs.filter((_, i) => (i >> 2) % 2 === w) },
            execArgv: process.execArgv,
          });
          k.on('message', ([p, t]: [number, Trip]) => all[p]!.push(t));
          k.on('error', no);
          k.on('exit', () => ok());
        }),
    ),
  );
  console.log(`${level}, ${n} runs each, ${((Date.now() - t0) / 1000).toFixed(0)} s. low / middle / high (10%, 50%, 90%)`);
  const q = (l: number[], f = (x: number) => String(Math.round(x))) => `${f(at(l, 0.1))} / ${f(at(l, 0.5))} / ${f(at(l, 0.9))}`;
  PEOPLE.forEach((p, i) => {
    const l = all[i]!;
    console.log(
      `${p.name.padEnd(10)} beaten ${q(l.map(t => t.beaten)).padEnd(14)} minutes ${q(
        l.map(t => t.secs / 60),
        x => x.toFixed(1),
      ).padEnd(
        18,
      )} score ${q(l.map(t => t.score)).padEnd(24)} returns ${q(l.map(t => t.returns)).padEnd(16)} streak ${q(l.map(t => t.streak)).padEnd(14)} best x ${q(l.map(t => t.mult))}   balls back ${average(l.map(t => t.balls)).toFixed(1)}${l.some(t => !t.ended) ? `   STILL GOING: ${l.filter(t => !t.ended).length}` : ''}`,
    );
  });
  console.log('\nchance to beat stop n, and seconds it takes');
  for (let s = 1; s <= 24; s++)
    console.log(
      String(s).padStart(3),
      PEOPLE.map((_, i) => {
        let won = 0,
          lost = 0;
        const secs: number[] = [];
        for (const t of all[i]!) {
          won += t.faced.includes(s) ? 1 : 0;
          lost += t.fell.filter(x => x === s).length;
          const k = t.faced.indexOf(s);
          if (k >= 0) secs.push(t.when[k]! - (t.when[k - 1] ?? 0));
        }
        return won + lost < 6 ? ''.padStart(14) : `${Math.round((won / (won + lost)) * 100)}% ${average(secs).toFixed(0)}s`.padStart(14);
      }).join(''),
    );
}
