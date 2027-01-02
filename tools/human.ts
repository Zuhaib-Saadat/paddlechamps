// A simulated person with a phone in their hands. Unlike the computer opponents it is limited by what limits people:
// it sees the ball late, turns the phone with some delay and never quite to the right place, and its swipes scatter in time.
import { BODY, COURT, LEAD, STEP, TABLE, type Side } from '../src/core/constants.ts';
import { Rng, clamp, span } from '../src/core/math.ts';
import { TOSS, type Match } from '../src/core/match.ts';
import type { ServeKind } from '../src/core/serve.ts';
import { flourish, isStyle, leap, swipe, tap, type Stroke } from '../src/core/shots.ts';

export interface Person {
  name: string;
  /** Seconds until the phone starts to turn, and how long the turning takes (time constant). */
  react: number;
  turn: number;
  /** How far beside the right place they end up (metres, spread) and how their swipes scatter (seconds, spread). */
  place: number;
  spread: number;
  /** Direction of the swipe: spread, and how often they pick the free corner on purpose. */
  aim: number;
  corners: number;
  /** How often they hold for a smash when the ball is high, and choose the right answer to a spin. */
  smash: number;
  fit: number;
  /** How often they try a turnaround when there is time for one, and a snake when the ball drops low enough. Left out: never. */
  style?: { turn: number; snake: number /** A jump smash when the ball bounces high enough. */; jump?: number };
}
/** The same people when they like to show off. Drawing a circle to the end in time is less exact than setting off in time, an S even less. */
export const showing = (p: Person, turn: number, snake: number, jump = 0): Person => ({ ...p, style: { turn, snake, jump } });
const DRAWS = { turnaround: 0.48, snake: 0.42 },
  LOOSE = { turnaround: 1.4, snake: 1.55, jump: 1.7 };
/** Timing: people meet a moving thing with a spread of 30 (trained) to 90 ms (first try); swiping is less exact than tapping. One degree of tilt is 9 cm. */
export const PEOPLE: Person[] = [
  { name: 'first day', react: 0.4, turn: 0.19, place: 0.27, spread: 0.08, aim: 0.36, corners: 0.1, smash: 0.25, fit: 0.35 },
  { name: 'warmed up', react: 0.33, turn: 0.15, place: 0.19, spread: 0.058, aim: 0.27, corners: 0.35, smash: 0.6, fit: 0.65 },
  { name: 'good', react: 0.28, turn: 0.12, place: 0.12, spread: 0.042, aim: 0.2, corners: 0.6, smash: 0.85, fit: 0.85 },
  { name: 'expert', react: 0.24, turn: 0.1, place: 0.08, spread: 0.03, aim: 0.14, corners: 0.8, smash: 0.95, fit: 0.96 },
];

/** What they serve: the simple one as often as all the others together. */
const SERVES: ServeKind[] = ['simple', 'simple', 'simple', 'fast', 'swing', 'chop'];

export class Human {
  private rng: Rng;
  private seen = -9;
  private from = 0;
  private goal = { x: 0, z: COURT.zReady as number };
  private at = { x: 0, z: COURT.zReady as number };
  private plan: { off: number; done: boolean; s: Stroke } | null = null;
  private deep = -1;
  private low = false;
  private seenServe = -1;
  private served = false;
  readonly m: Match;
  readonly side: Side;
  readonly who: Person;
  constructor(m: Match, side: Side, who: Person, seed: number) {
    this.m = m;
    this.side = side;
    this.who = who;
    this.rng = new Rng(seed);
  }
  private normal() {
    const a = Math.max(1e-9, this.rng.next()),
      b = this.rng.next();
    return Math.sqrt(-2 * Math.log(a)) * Math.cos(6.28318 * b);
  }

  step() {
    const { m, who, side, at } = this,
      me = m.players[side],
      foe = m.players[side ? 0 : 1],
      r = this.rng;
    // The hands: the phone follows where they want to go.
    const k = 1 - Math.exp(-STEP / who.turn);
    at.x += (this.goal.x - at.x) * k;
    at.z += (this.goal.z - at.z) * k;
    m.move(side, at.x, at.z);

    if (m.phase === 'serve') {
      this.goal.x = 0;
      this.goal.z = COURT.zReady;
      if (m.server !== side) return;
      if (m.tossT === null) {
        this.served = false;
        this.once = 0;
        if (this.seenServe !== m.readyT) {
          this.seenServe = m.readyT;
          this.from = m.readyT + 0.6 + r.next();
        }
        if (m.t >= this.from && m.toss(side)) this.kind = this.serves ?? SERVES[Math.floor(r.next() * SERVES.length)]!;
      } else if (!this.served && (this.kind === 'simple' || m.t >= m.tossT + TOSS.best - LEAD + this.off(1))) {
        this.served = true;
        m.swing(
          side,
          swipe({
            aim: clamp(this.normal() * who.aim * 1.5, -1, 1),
            pace: r.range(0.2, 0.9),
            up: this.kind !== 'chop',
            curve: this.kind === 'swing' ? (r.next() < 0.5 ? -1 : 1) * r.range(0.4, 1) : 0,
          }),
        );
      }
      return;
    }
    if (m.receiver !== side) {
      this.plan = null;
      if (m.t - m.hitT > 0.25) {
        this.goal.x = 0;
        this.goal.z = COURT.zReady;
      }
      return;
    }
    const inc = m.incoming[side];
    if (!inc) return;
    if (m.hitT !== this.seen) {
      this.seen = m.hitT;
      this.from = m.hitT + who.react * r.range(0.8, 1.25);
      this.plan = null;
      this.wrong = [this.normal() * who.place, this.normal() * who.place * 0.8];
      this.deep = -1;
      this.low = !!who.style && !!inc.deep && r.next() < who.style.snake;
    }
    if (m.t < this.from) return;
    if (this.low) {
      // back into the circle, and wait for the ball to drop
      const d = inc.deep;
      if (!d || (d.t - m.t < DRAWS.snake && !inc.low)) this.low = false;
      else {
        this.goal.x = d.x + ((d.x - me.x) * me.hand >= -0.1 ? -BODY.fore : BODY.back) * me.hand + this.wrong[0]!;
        this.goal.z = Math.min(COURT.zDeep, d.stand + this.wrong[1]!);
        if (inc.low) this.plan ??= { s: flourish('snake', r.next() < 0.5 ? -1 : 1), off: this.off(LOOSE.snake), done: false };
        if (this.plan && !this.plan.done && m.t >= inc.t + this.plan.off - LEAD) {
          m.swing(side, this.plan.s);
          this.plan.done = true;
        }
        return;
      }
    }
    const right = (inc.x - me.x) * me.hand >= -0.1;
    this.goal.x = inc.x + (right ? -BODY.fore : BODY.back) * me.hand + this.wrong[0]!;
    if (this.deep < 0) this.deep = inc.z + BODY.front + this.wrong[1]!;
    this.goal.z = this.deep;
    if (!this.plan) {
      const s =
        who.style?.jump && inc.top && inc.top.t - m.t > 0.6 && r.next() < who.style.jump
          ? leap(clamp((r.next() < who.corners ? (-foe.x > 0 ? -1 : 1) * 0.75 : 0) + this.normal() * who.aim, -1, 1))
          : who.style && inc.t - m.t > DRAWS.turnaround + 0.08 && r.next() < who.style.turn
            ? flourish('turnaround', r.next() < who.corners ? (-foe.x > 0 ? -1 : 1) : r.next() < 0.5 ? -1 : 1)
            : this.choose();
      // Pressure shakes the hands: a fast ball, one that bends or bites, a rally that has been going on for long.
      const press = 1 + 0.5 * span(inc.speed, 4.2, 7) + 0.25 * Math.min(1, Math.abs(m.ball.side) + Math.max(0, -m.ball.top)) + 0.3 * m.heat;
      this.plan = { s, off: this.off((isStyle(s.kind) ? LOOSE[s.kind] : s.charge ? 1.15 : 1) * press), done: false };
    }
    const p = this.plan;
    if (p.done) return; // the eye follows the ring until the thumb moves
    if (p.s.kind === 'turnaround') {
      const k = (m.t - (inc.t + p.off - LEAD - DRAWS.turnaround)) / DRAWS.turnaround;
      if (k > 0) m.twirl(side, p.s.aim * Math.min(1, k));
    }
    // Two taps and a crouch: from then on there is no ring, only the ball.
    if (p.s.kind === 'jump' && !me.winding && inc.top && m.t >= inc.top.t - 0.5) m.wind(side, m.t, true);
    if (p.s.charge && p.s.kind !== 'jump' && !me.winding && m.t >= inc.t - 0.12 - 0.5 * p.s.charge && !(me.swing && m.t < me.swing.until))
      m.wind(side);
    if (m.t >= inc.t + p.off - LEAD && (p.s.kind !== 'jump' || inc.leap || !inc.top)) {
      m.swing(side, p.s.charge && p.s.kind !== 'jump' ? { ...p.s, charge: me.winding ? me.charge : 0 } : p.s);
      p.done = true;
    }
  }
  private wrong = [0, 0];
  private kind: ServeKind = 'simple';
  /** Always this serve, or any of them. */
  serves: ServeKind | null = null;
  private once = 0;
  /** One draw per swing, kept until it is used. */
  private off(k: number) {
    if (this.m.phase !== 'serve') return this.normal() * this.who.spread * k;
    if (this.once === 0) this.once = this.normal() * this.who.spread + 1e-9;
    const v = this.once;
    if (this.m.t >= (this.m.tossT ?? 0) + TOSS.best - LEAD + v) this.once = 0;
    return v;
  }

  private choose(): Stroke {
    const { m, who, side } = this,
      r = this.rng,
      inc = m.incoming[side]!,
      foe = m.players[side ? 0 : 1],
      top = m.ball.top,
      wise = r.next() < who.fit;
    const aim = clamp((r.next() < who.corners ? (-foe.x / TABLE.halfW > 0 ? -1 : 1) * 0.75 : 0) + this.normal() * who.aim, -1, 1),
      pace = clamp(0.45 + this.normal() * 0.22);
    if (inc.high && r.next() < who.smash) return swipe({ aim, pace: 0.9, charge: r.range(0.5, 1) });
    if (wise) {
      if (inc.speed > 6 && top > -0.2) return tap();
      if (top < -0.2 || r.next() < 0.75) return swipe({ aim, pace });
      return r.next() < 0.6 ? swipe({ aim, pace, curve: r.next() < 0.5 ? -0.8 : 0.8 }) : swipe({ aim, up: false, pace });
    }
    const n = r.next();
    return n < 0.66
      ? swipe({ aim, pace: clamp(pace + 0.15) })
      : n < 0.8
        ? tap()
        : n < 0.92
          ? swipe({ aim, up: false, pace })
          : swipe({ aim, pace: 0.9, charge: 0.6 });
  }
}
