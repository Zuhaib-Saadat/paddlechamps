// Plays matches without a screen and counts what happens in them. Used by the balance tool and by tests.
import { STEP, type Side } from '../src/core/constants.ts';
import { Brain, type Player } from '../src/core/brain.ts';
import { Match, type GameEvent, type Help } from '../src/core/match.ts';

export interface Tally {
  points: number;
  won: [number, number];
  rallies: number[];
  why: Record<string, number>;
  by: Record<string, number>;
  whiffs: Record<string, number>;
  shots: Record<string, number>;
  grades: Record<string, number>;
  gaps: number[];
  heights: number[];
  high: number;
  met: number;
  seconds: number;
}
export const newTally = (): Tally => ({
  points: 0,
  won: [0, 0],
  rallies: [],
  why: {},
  by: {},
  whiffs: {},
  shots: {},
  grades: {},
  gaps: [],
  heights: [],
  high: 0,
  met: 0,
  seconds: 0,
});
const count = (o: Record<string, number>, k: string) => {
  o[k] = (o[k] ?? 0) + 1;
};

/** Two brains against each other. `watch` is the side whose shots are counted. */
export function play(
  a: Player,
  b: Player,
  points: number,
  seed: number,
  help: [Partial<Help>, Partial<Help>] = [{}, {}],
  tally = newTally(),
  watch: Side | null = null,
): Tally {
  const m = new Match({ help, endless: true, first: (seed % 2) as Side }),
    brains = [new Brain(m, 0, a, seed * 2 + 1), new Brain(m, 1, b, seed * 2 + 2)];
  let last = 0;
  for (let i = 0; i < 120 * 60 * 40 && tally.points < points; i++) {
    for (const x of brains) x.step();
    const inc = m.receiver !== null ? m.incoming[m.receiver] : null,
      was = m.receiver;
    m.step();
    tally.seconds += STEP;
    for (const e of m.drain()) see(e);
    function see(e: GameEvent) {
      if (e.type === 'hit') {
        if (watch === null || e.side === watch) {
          count(tally.shots, e.shot);
          if (e.shot !== 'serve') count(tally.grades, e.grade);
        }
        if (e.shot !== 'serve') {
          tally.gaps.push(m.t - last);
          tally.heights.push(e.y);
          tally.met++;
          if (inc?.high && was === e.side) tally.high++;
        }
        last = m.t;
      }
      if (e.type === 'whiff') count(tally.whiffs, e.why);
      if (e.type === 'point') {
        tally.points++;
        tally.won[e.winner]++;
        tally.rallies.push(e.rally);
        count(tally.why, e.why);
        count(tally.by, e.by ?? 'their mistake');
      }
    }
  }
  return tally;
}

export const average = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
export const at = (l: number[], q: number) => [...l].sort((a, b) => a - b)[Math.floor(q * (l.length - 1))] ?? 0;
export const share = (o: Record<string, number>) => {
  const sum = Object.values(o).reduce((a, b) => a + b, 0);
  return Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${Math.round((v / sum) * 100)}%`)
    .join(', ');
};
export const report = (name: string, t: Tally) =>
  console.log(
    `${name}\n  ${t.points} points, side 0 wins ${((t.won[0] / t.points) * 100).toFixed(0)}%, rally ${average(t.rallies).toFixed(1)} shots (median ${at(t.rallies, 0.5)}, best ${Math.max(...t.rallies)}), ${(t.seconds / t.points).toFixed(1)} s per point\n  ends: ${share(t.why)} (whiffs: ${share(t.whiffs)})\n  won with: ${share(t.by)}\n  shots: ${share(t.shots)}\n  timing: ${share(t.grades)}\n  between hits ${at(t.gaps, 0.1).toFixed(2)} / ${at(t.gaps, 0.5).toFixed(2)} / ${at(t.gaps, 0.9).toFixed(2)} s, contact height ${at(t.heights, 0.1).toFixed(2)} / ${at(t.heights, 0.5).toFixed(2)} / ${at(t.heights, 0.9).toFixed(2)}, smashable ${((t.high / t.met) * 100).toFixed(0)}%`,
  );
