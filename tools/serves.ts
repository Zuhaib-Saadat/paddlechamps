// What each kind of serve is worth: two equal people, and whoever serves always serves the same kind.   npm run balance:serve [points] [people, like 0,1]
// Wanted: every kind comes back nine times in ten, whoever serves wins a little more than half the points, and no kind is clearly the best.
import { COURT, type Side } from '../src/core/constants.ts';
import { HELP } from '../src/core/help.ts';
import { Match } from '../src/core/match.ts';
import type { ServeKind } from '../src/core/serve.ts';
import { Human, PEOPLE } from './human.ts';
import { at } from './sim.ts';

const KINDS: ServeKind[] = ['simple', 'fast', 'swing', 'chop'];

export interface ServeTally {
  points: number;
  won: number;
  back: number;
  aces: number;
  /** Serves that went wrong by themselves. */
  lost: number;
  /** Seconds to the other player, how far beside the middle it arrives, its speed, and the top of the bounce. */
  time: number[];
  beside: number[];
  speed: number[];
}
export function serves(kind: ServeKind, person: number, points: number, seed = 1): ServeTally {
  const t: ServeTally = { points: 0, won: 0, back: 0, aces: 0, lost: 0, time: [], beside: [], speed: [] },
    help = { ease: HELP.normal.ease },
    m = new Match({ endless: true, first: 0, help: [help, help] }),
    people = ([0, 1] as Side[]).map(s => {
      const h = new Human(m, s, PEOPLE[person]!, seed * 10 + s);
      h.serves = kind;
      return h;
    });
  let server: Side = 0,
    n = 0;
  while (t.points < points && m.t < points * 60) {
    for (const h of people) h.step();
    m.step();
    for (const e of m.drain()) {
      if (e.type === 'hit') {
        n++;
        if (e.shot === 'serve') {
          server = e.side;
          n = 1;
          const there = m.path?.samples.find(p => (server === 0 ? -p.z : p.z) > COURT.zReady);
          t.speed.push(e.speed);
          if (there) {
            t.time.push(there.t - m.t);
            t.beside.push(Math.abs(there.x));
          }
        } else if (n === 2) t.back++;
      } else if (e.type === 'point') {
        t.points++;
        if (e.winner === server) t.won++;
        if (n === 1) {
          if (e.winner === server) t.aces++;
          else t.lost++;
        }
      }
    }
  }
  return t;
}

if (process.argv[1]?.endsWith('serves.ts')) {
  const points = Number(process.argv[2]) || 400,
    pc = (a: number, b: number) => `${Math.round((100 * a) / Math.max(1, b))}%`.padStart(4);
  console.log(`${points} points each, both players the same`);
  for (const person of (process.argv[3] ?? '0,1,2,3').split(',').map(Number)) {
    console.log(PEOPLE[person]!.name);
    for (const kind of KINDS) {
      const t = serves(kind, person, points, person + 1);
      console.log(
        `  ${kind.padEnd(8)} server wins ${pc(t.won, t.points)}   comes back ${pc(t.back, t.points)}   ace ${pc(t.aces, t.points)}   lost ${pc(t.lost, t.points)}   there after ${at(t.time, 0.1).toFixed(2)} / ${at(t.time, 0.5).toFixed(2)} s   beside ${at(t.beside, 0.5).toFixed(2)} / ${at(t.beside, 0.9).toFixed(2)} m   ${(at(t.speed, 0.5) * 3.6).toFixed(0)} km/h`,
      );
    }
  }
}
