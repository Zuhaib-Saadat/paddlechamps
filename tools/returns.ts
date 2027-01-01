// How often a well-hit ball comes back, by the kind of shot: from every opponent, and from other people. For the shots for show above all:
// they are meant to be hard to get back and never hopeless.   npm run balance:style [seconds]
import { Brain } from '../src/core/brain.ts';
import { FEET, HELP } from '../src/core/help.ts';
import { Match } from '../src/core/match.ts';
import { RIVALS } from '../src/roster.ts';
import { Human, PEOPLE, showing } from './human.ts';

const KINDS = ['drive', 'curve', 'smash', 'turnaround', 'snake', 'jump'],
  secs = Number(process.argv[2]) || 300,
  SEEDS = 6;
/** For every kind: hit well, came back, came back badly. */
export function returns(them: (m: Match, seed: number) => { step(): void }, hitter = 2): Record<string, [number, number, number]> {
  const n: Record<string, [number, number, number]> = {};
  for (const k of KINDS) n[k] = [0, 0, 0];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const m = new Match({
        endless: true,
        first: (seed % 2) as 0 | 1,
        help: [
          { feet: FEET.some, ease: HELP.normal.ease, style: true },
          { feet: FEET.some, ease: HELP.normal.ease },
        ],
      }),
      a = new Human(m, 0, showing(PEOPLE[hitter]!, 0.35, 0.7, 0.5), seed * 7),
      b = them(m, seed);
    let last: string | null = null;
    while (m.t < secs) {
      a.step();
      b.step();
      m.step();
      for (const e of m.drain()) {
        if (e.type === 'hit' && e.side === 0) last = e.grade === 'perfect' || e.grade === 'good' ? e.shot : null;
        else if (e.type === 'refined' && last) last = e.shot;
        else if (e.type === 'hit') {
          const c = last ? n[last] : null;
          if (c) {
            c[0]++;
            c[1]++;
            if (e.grade === 'early' || e.grade === 'late' || e.stretch > 0.5) c[2]++;
          }
          last = null;
        } else if (e.type === 'point') {
          const c = last ? n[last] : null;
          if (c && e.winner === 0) c[0]++;
          last = null;
        }
      }
    }
  }
  return n;
}
if (process.argv[1]?.endsWith('returns.ts')) {
  console.log(
    `How many well-hit balls come back (and how many of those only just)\n${''.padEnd(11)}${KINDS.map(k => k.padEnd(15)).join('')}`,
  );
  const line = (name: string, n: Record<string, [number, number, number]>) =>
    console.log(
      name.padEnd(11) +
        KINDS.map(k => {
          const [all, back, weak] = n[k]!;
          return (all < 8 ? '-' : `${Math.round((back / all) * 100)}% (${back ? Math.round((weak / back) * 100) : 0}%)`).padEnd(15);
        }).join(''),
    );
  for (const r of RIVALS)
    line(
      r.id,
      returns((m, s) => new Brain(m, 1, r.style, s)),
    );
  for (const p of PEOPLE)
    line(
      p.name,
      returns((m, s) => new Human(m, 1, p, s * 13 + 1)),
    );
}
