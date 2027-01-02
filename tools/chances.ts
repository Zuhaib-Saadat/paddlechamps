// Which balls are a gift? Hundreds of different balls are played to somebody, who tries every kind of attack on each of them. What the best
// attack wins is what the ball was worth, and `chance()` in src/core/chance.ts should agree with it.   npm run balance:chance [balls] [seed]
import { COURT, type Side } from '../src/core/constants.ts';
import { HELP } from '../src/core/help.ts';
import { Rng, clamp } from '../src/core/math.ts';
import { Match } from '../src/core/match.ts';
import { strike, swipe, tap, windows, type Meeting, type Stroke } from '../src/core/shots.ts';
import { Human, PEOPLE } from './human.ts';

/** What can be done with a ball: always into the free corner. */
const ATTACKS: [string, (free: number) => Stroke][] = [
  ['drive', f => swipe({ aim: f * 0.8, pace: 0.7 })],
  ['hard', f => swipe({ aim: f * 0.8, pace: 0.9, charge: 0.9 })],
  ['drop', f => swipe({ aim: f * 0.6, up: false, pace: 0.08 })],
  ['curve', f => swipe({ aim: f * 0.7, pace: 0.6, curve: f })],
];
export interface Tried {
  shot: string;
  says: number;
  worth: number;
  best: string;
  y: number;
  speed: number;
  time: number;
  far: number;
  top: number;
  side: number;
}
/** One ball, answered in every way, a few times each. */
function tried(r: Rng, times: number): Tried | null {
  const hitter = { x: r.range(-1, 1), z: r.range(1.35, 2.5), y: r.range(0.75, 1.3) },
    waits = r.range(-0.9, 0.9),
    a = r.next(),
    aim = r.range(-1, 1),
    s =
      a < 0.2
        ? tap()
        : a < 0.35
          ? swipe({ aim, up: false, pace: r.next() })
          : a < 0.45
            ? swipe({ aim, up: false, pace: 0.1 })
            : a < 0.55
              ? swipe({ aim, pace: 0.5, curve: r.range(-1, 1) })
              : a < 0.65
                ? swipe({ aim, pace: 0.9, charge: 0.9 })
                : swipe({ aim, pace: r.next() }),
    meet: Meeting = {
      ...hitter,
      speed: r.range(3, 6),
      top: r.range(-0.8, 0.8),
      side: 0,
      stretch: r.next() < 0.7 ? 0 : r.next(),
      across: 1,
    },
    w = windows(s, meet.stretch, 1),
    b = strike({ ...hitter, vx: 0, vy: 0, vz: 0, top: 0, side: 0 }, s, meet, r.bell() * w.good, w);
  let says = 0,
    out: Tried | null = null,
    worth = -1,
    best = '';
  for (const [name, stroke] of ATTACKS) {
    let won = 0;
    for (let i = 0; i < times; i++) {
      const help = { ease: HELP.normal.ease },
        m = new Match({ endless: true, first: 1, help: [help, help] });
      m.move(0, waits, COURT.zReady);
      m.move(1, hitter.x, hitter.z);
      for (let k = 0; k < 80; k++) m.step();
      const them = new Human(m, 1, PEOPLE[1]!, 100 + i),
        me = new Human(m, 0, { ...PEOPLE[2]!, place: 0.05, react: 0.25 }, 500 + i);
      // Always this attack, towards the side that is free.
      (me as unknown as { choose: () => Stroke }).choose = () => stroke(-m.players[1].x > 0 ? -1 : 1);
      m.place(1, { x: -hitter.x, y: hitter.y, z: -hitter.z, vx: -b.vx, vy: b.vy, vz: -b.vz, top: b.top, side: b.side }, b.plan.kind, {
        top: b.top,
        side: b.side,
      });
      m.drain();
      const inc = m.incoming[0];
      if (!inc) return null; // it does not even land
      if (!out) {
        says = m.chanceOf(0);
        out = {
          shot: b.plan.kind,
          says,
          worth: 0,
          best: '',
          y: inc.y,
          speed: inc.speed,
          time: inc.t - m.t,
          far: Math.abs(inc.x - waits),
          top: b.top,
          side: Math.abs(b.side),
        };
      }
      // Until they have played it back, or cannot.
      let back = 0,
        over = false;
      while (!over && back < 2 && m.t < 12) {
        me.step();
        them.step();
        m.step();
        for (const e of m.drain()) {
          if (e.type === 'hit' && e.side === (1 as Side)) back = 2;
          if (e.type === 'point') {
            over = true;
            if (e.winner === 0) won++;
          }
        }
      }
    }
    if (won / times > worth) {
      worth = won / times;
      best = name;
    }
  }
  return out && { ...out, worth, best };
}

if (process.argv[1]?.endsWith('chances.ts')) {
  const n = Number(process.argv[2]) || 260,
    r = new Rng(Number(process.argv[3]) || 1),
    l: Tried[] = [];
  for (let i = 0; i < n; i++) {
    const t = tried(r, 14);
    if (t) l.push(t);
  }
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length),
    pc = (v: number) => `${Math.round(v * 100)}%`.padStart(4);
  if (process.argv[4]) console.log(JSON.stringify(l));
  else {
    console.log(`${l.length} balls. What chance() says, and what the best attack really wins`);
    for (const [a, b] of [
      [0, 0.15],
      [0.15, 0.3],
      [0.3, 0.45],
      [0.45, 0.6],
      [0.6, 0.8],
      [0.8, 1.01],
    ] as const) {
      const g = l.filter(t => t.says >= a && t.says < b);
      console.log(`  ${a.toFixed(2)} to ${b.toFixed(2)}   ${pc(mean(g.map(t => t.worth)))}   ${g.length} balls`);
    }
    const mx = mean(l.map(t => t.says)),
      my = mean(l.map(t => t.worth)),
      cov = mean(l.map(t => (t.says - mx) * (t.worth - my))),
      sd = (k: 'says' | 'worth', m: number) => Math.sqrt(mean(l.map(t => (t[k] - m) ** 2)));
    console.log(`  they agree by ${clamp(cov / (sd('says', mx) * sd('worth', my) || 1), -1, 1).toFixed(2)} (1 is perfect)`);
    for (const shot of new Set(l.map(t => t.shot))) {
      const g = l.filter(t => t.shot === shot);
      console.log(
        `  ${shot.padEnd(7)} worth ${pc(mean(g.map(t => t.worth)))}, says ${mean(g.map(t => t.says)).toFixed(2)}, ${g.length} balls`,
      );
    }
  }
}
