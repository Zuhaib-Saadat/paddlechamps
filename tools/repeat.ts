// What the same shot is worth when somebody plays nothing else, with perfect timing: how high a row of lobs goes, how far outside a bent ball
// has to be hit, and how many points it wins. No shot may be a recipe.   npm run balance:repeat [points]
import { Brain } from '../src/core/brain.ts';

import { FEET, HELP } from '../src/core/help.ts';
import { Match } from '../src/core/match.ts';
import { BODY, COURT, LEAD } from '../src/core/constants.ts';
import { flourish, swipe, tap, type Stroke } from '../src/core/shots.ts';
import { RIVALS } from '../src/roster.ts';

const MOVES = ['drive', 'lob', 'curve', 'turnaround', 'around in turn', 'snake', 'all bent', 'mixed'] as const,
  points = Number(process.argv[2]) || 40;
type Move = (typeof MOVES)[number];
/** By the number of the shot in the rally: how high it went, and how far beside the middle it was answered. */
export function repeat(move: Move, rival: number, n: number) {
  const m = new Match({
      endless: true,
      first: 0,
      help: [
        { feet: FEET.some, ease: HELP.normal.ease, style: true },
        { feet: FEET.some, ease: HELP.normal.ease },
      ],
    }),
    foe = new Brain(m, 1, RIVALS[rival]!.style, rival * 31 + 7),
    r = {
      won: 0,
      all: 0,
      rally: 0,
      high: [] as number[][],
      wide: [] as number[][],
      back: [] as [number, number][],
      shots: {} as Record<string, number>,
    };
  let k = 0,
    seen = -1,
    done = false,
    top = 0;
  while (r.all < n && m.t < n * 60) {
    const me = m.players[0],
      inc = m.incoming[0],
      t = m.t,
      i = k,
      snake = move === 'snake' || (move === 'all bent' && i % 3 === 2);
    if (m.phase === 'serve') {
      m.move(0, 0, COURT.zReady);
      if (m.server === 0 && t > m.readyT + 0.3 && m.tossT === null) m.swing(0, swipe({ pace: 0.4 }));
      k = 0;
    } else if (inc && m.receiver === 0) {
      if (seen !== m.hitT) {
        seen = m.hitT;
        done = false;
      }
      const way = (i % 2 ? 1 : -1) as 1 | -1,
        lob = move === 'lob';
      if (snake && !inc.low) m.stoop(0);
      const aim = way * 0.5,
        s: Stroke =
          snake && inc.low
            ? flourish('snake', way)
            : lob
              ? tap()
              : move === 'curve' || (move === 'all bent' && i % 3 === 0) || (move === 'mixed' && i % 3 === 1)
                ? swipe({ aim, curve: way, pace: 0.5 })
                : move === 'turnaround'
                  ? flourish('turnaround', 1)
                  : move === 'around in turn' || move === 'all bent' || (move === 'mixed' && i % 3 === 2)
                    ? flourish('turnaround', way)
                    : swipe({ aim, pace: 0.5 });
      m.move(0, inc.x - BODY.fore * me.hand, lob ? Math.max(3, inc.z + BODY.front) : inc.z + BODY.front);
      if (s.kind === 'turnaround' && inc.t - t < 0.4) m.twirl(0, way * 0.5);
      if (!done && t >= inc.t - LEAD - 1e-4) {
        done = true;
        m.swing(0, s, inc.t - LEAD);
      }
    } else m.move(0, 0, move === 'lob' ? 3 : COURT.zReady);
    foe.step();
    m.step();
    top = Math.max(top, m.hitter === 0 ? m.ball.y : 0);
    for (const e of m.drain()) {
      if (e.type === 'hit' && e.side === 0 && e.shot !== 'serve') {
        top = 0;
        k++;
        r.shots[e.shot] = (r.shots[e.shot] ?? 0) + 1;
      } else if (e.type === 'hit' && e.side === 1 && k) {
        (r.high[k - 1] ??= []).push(top);
        (r.wide[k - 1] ??= []).push(Math.abs(e.x));
        (r.back[k - 1] ??= [0, 0])[0]++;
        r.back[k - 1]![1]++;
      } else if (e.type === 'point') {
        r.all++;
        r.rally += e.rally;
        if (e.winner === 0) {
          r.won++;
          if (k) {
            (r.back[k - 1] ??= [0, 0])[1]++;
            if (top) (r.high[k - 1] ??= []).push(top);
          }
        }
        k = 0;
      }
    }
  }
  return r;
}
if (process.argv[1]?.endsWith('repeat.ts')) {
  const mid = (l?: number[]) => (l && l.length > 4 ? [...l].sort((a, b) => a - b)[l.length >> 1]!.toFixed(2) : '-').padEnd(5),
    only = process.argv[3]?.split(',');
  for (const move of MOVES) {
    if (only && !only.includes(move)) continue;
    const all = RIVALS.map((_, i) => repeat(move, i, points)),
      join = (f: (r: (typeof all)[number]) => number[][]) => Array.from({ length: 8 }, (_, k) => all.flatMap(r => f(r)[k] ?? [])),
      back = Array.from({ length: 6 }, (_, k) =>
        all.reduce((a, r) => [a[0]! + (r.back[k]?.[0] ?? 0), a[1]! + (r.back[k]?.[1] ?? 0)], [0, 0]),
      );
    console.log(
      `${move}\n  points won against each: ${all.map(r => `${Math.round((r.won / r.all) * 100)}%`.padEnd(5)).join('')}  rallies ${all.map(r => (r.rally / r.all).toFixed(0)).join(' ')}\n  height of shot 1, 2, 3 …: ${join(
        r => r.high,
      )
        .map(mid)
        .join(' ')}  highest ${Math.max(...all.flatMap(r => r.high.flat())).toFixed(2)}\n  beside the middle:       ${join(r => r.wide)
        .map(mid)
        .join(
          ' ',
        )}\n  comes back:              ${back.map(([b, n]) => (n! > 15 ? `${Math.round((b! / n!) * 100)}%` : '-').padEnd(5)).join(' ')}${move === 'lob' ? `\n  of these shots lobs:     ${Math.round((all.reduce((n, r) => n + (r.shots.lob ?? 0), 0) / all.reduce((n, r) => n + Object.values(r.shots).reduce((a, b) => a + b, 0), 0)) * 100)}%` : ''}`,
    );
  }
}
