// Lets simulated people play one run after the other, each with its own history and record, and prints what the director makes of it:
// how often a record falls, how often it is missed by little, and how the moods differ. This is the tool to try new RULES with.
//   npm run balance:career              4 careers of 24 runs per person
//   npm run balance:career -- 6 30      more of them
//   npm run balance:career -- 4 24 off  the same without a director
//   npm run balance:career -- 4 24 on 0,1   only some people
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { RULES, type Mood, type Past, type Rules } from '../src/director.ts';
import { PEOPLE } from './human.ts';
import { trip, type Trip } from './run.ts';
import { at, average } from './sim.ts';

const still = { push: 0, ease: 1, stretch: 0 };
/** A director that never does anything: what the game would be without one. */
export const OFF = {
  ...RULES,
  start: { ...RULES.start, low: 0, high: 0 },
  mood: { open: { ...RULES.mood.open, ...still }, even: { ...RULES.mood.even, ...still }, stiff: { ...RULES.mood.stiff, ...still } },
  flow: { step: 0, most: 0, mercy: 0 },
} as unknown as Rules;

export function career(person: number, runs: number, seed: number, rules: Rules = RULES): Trip[] {
  const past: Past[] = [],
    all: Trip[] = [];
  let goal = 0;
  for (let i = 0; i < runs; i++) {
    const t = trip(person, 'normal', seed + i * 101, 900, past, goal, rules);
    all.push(t);
    past.push({ score: t.score, goal, beaten: t.beaten, mood: t.mood });
    goal = Math.max(goal, t.score);
  }
  return all;
}
const NEAR = 0.75,
  isRecord = (t: Trip) => t.score > t.goal,
  close = (t: Trip) => !isRecord(t) && t.score >= t.goal * NEAR,
  pct = (l: Trip[], f: (t: Trip) => boolean) => `${Math.round((100 * l.filter(f).length) / Math.max(1, l.length))}%`;

if (!isMainThread && (workerData as { careers?: unknown }).careers) {
  const { careers, off } = workerData as { careers: [number, number, number][]; off: boolean };
  for (const [p, n, s] of careers) parentPort!.postMessage([p, career(p, n, s, off ? OFF : RULES)]);
} else if (process.argv[1]?.endsWith('career.ts')) {
  const [c = '4', n = '24', mode, only = '0,1,2,3'] = process.argv.slice(2),
    who = only.split(',').map(Number),
    jobs: [number, number, number][] = [],
    all: Trip[][][] = PEOPLE.map(() => []),
    t0 = Date.now();
  for (let i = 0; i < Number(c); i++) who.forEach(p => jobs.push([p, Number(n), 5000 + i * 7919]));
  await Promise.all(
    [0, 1].map(
      w =>
        new Promise<void>((ok, no) => {
          const k = new Worker(new URL(import.meta.url), {
            workerData: { careers: jobs.filter((_, i) => (i + Math.floor(i / who.length)) % 2 === w), off: mode === 'off' },
            execArgv: process.execArgv,
          });
          k.on('message', ([p, t]: [number, Trip[]]) => all[p]!.push(t));
          k.on('error', no);
          k.on('exit', () => ok());
        }),
    ),
  );
  console.log(`${c} careers of ${n} runs each${mode === 'off' ? ', without a director' : ''}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  PEOPLE.forEach((p, i) => {
    if (!who.includes(i)) return;
    const l = all[i]!,
      part = (a: number, b: number) => l.flatMap(x => x.slice(a, b)),
      late = part(5, 999),
      dry = l.map(x => {
        let most = 0,
          k = 0;
        for (const t of x) {
          k = isRecord(t) ? 0 : k + 1;
          most = Math.max(most, k);
        }
        return most;
      });
    const mood = (m: Mood) => {
      const q = late.filter(t => t.mood === m);
      return `${m} ${q.length}: ${at(
        q.map(t => t.score / Math.max(1, t.goal)),
        0.5,
      ).toFixed(2)} of record, records ${pct(q, isRecord)}, close ${pct(q, close)}`;
    };
    const beat = (s: number) => {
      const f = late.filter(t => t.faced.length + 1 >= s),
        w = f.filter(t => t.faced.includes(s)).length,
        lost = f.reduce((a, t) => a + t.fell.filter(x => x === s).length, 0);
      return `${Math.round((100 * w) / Math.max(1, w + lost))}%`;
    };
    console.log(
      `\n${p.name}: records in runs 2-5 ${pct(part(1, 5), isRecord)}, 6-12 ${pct(part(5, 12), isRecord)}, after ${pct(part(12, 999), isRecord)}; close ${pct(late, close)}; a record is ${at(
        l
          .flatMap(x => x.slice(3))
          .filter(isRecord)
          .map(t => t.score / Math.max(1, t.goal)),
        0.5,
      ).toFixed(2)} times the old one; longest drought ${average(dry).toFixed(0)}; beaten ${at(
        late.map(t => t.beaten),
        0.1,
      )} / ${at(
        late.map(t => t.beaten),
        0.5,
      )} / ${at(
        late.map(t => t.beaten),
        0.9,
      )}; minutes ${at(
        late.map(t => t.secs / 60),
        0.5,
      ).toFixed(1)}; best x${at(
        late.map(t => t.mult),
        0.5,
      )}\n  ${(['open', 'even', 'stiff'] as Mood[]).map(mood).join('\n  ')}\n  wins the point against opponent 1-8: ${[1, 2, 3, 4, 5, 6, 7, 8].map(beat).join(' ')}; seconds for 1-4: ${[
        0, 1, 2, 3,
      ]
        .map(k =>
          at(
            late.flatMap(t => (t.when[k] === undefined ? [] : [t.when[k]! - (t.when[k - 1] ?? 0)])),
            0.5,
          ).toFixed(0),
        )
        .join(
          ' ',
        )}; push at 1, 4, 8: ${[0, 3, 7].map(k => average(late.flatMap(t => (t.pushes[k] === undefined ? [] : [t.pushes[k]!]))).toFixed(2)).join(' ')}`,
    );
  });
}
