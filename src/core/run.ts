// The score of the endless rally: points, multiplier, streak, balls and the record to beat.
// It only listens to the match and reports what changed; it has no influence on the ball.
import { TABLE } from './constants.ts';
import type { GameEvent } from './match.ts';
import { isStyle, smashes, type Grade, type ShotKind, type Style } from './shots.ts';

export const RUN = {
  balls: 3,
  top: 10,
  /** Points for a ball that lands on the other side, by how well it was timed. */
  hit: { perfect: 20, good: 12, early: 8, late: 8, miss: 0 } as Record<Grade, number>,
  /** On top of that. A corner is the outer fifth of the table. */
  smash: 20,
  power: 10,
  corner: 10,
  cornerX: TABLE.halfW * 0.72,
  turnaround: 30,
  snake: 45,
  jump: 45,
  /** For beating an opponent, and how much more for each one before. */
  beaten: 100,
  more: 25,
  bySmash: 50,
  /** Every so many opponents a lost ball comes back. */
  back: 5,
} as const;
/** How much the multiplier has to be fed to get from m to m + 1. A good return feeds it 1, a perfect one 2. */
export const need = (m: number) => 4 + 3 * m;
/** Returns in a row that are celebrated, and what they are worth. After the last one: every further 50. */
export const MARKS: readonly [number, number][] = [
  [5, 0],
  [10, 100],
  [20, 250],
  [30, 500],
  [50, 1000],
  [75, 2000],
  [100, 3000],
];
const mark = (n: number) => MARKS.find(([k]) => k === n)?.[1] ?? (n > 100 && n % 50 === 0 ? 3000 : null);
/** How close to the record: said once each. */
export const NEAR = [0.75, 0.9, 1] as const;

export type Extra = 'corner' | 'smash' | 'power' | Style;
export type RunEvent =
  /** A return has landed. x, z: where. */
  | { type: 'gain'; points: number; extra: Extra | null; x: number; z: number }
  | { type: 'mult'; now: number; up: boolean }
  | { type: 'streak'; n: number; bonus: number }
  | { type: 'beaten'; n: number; points: number }
  | { type: 'ball'; balls: number }
  | { type: 'lost'; balls: number; streak: number }
  /** 0.75 and 0.9 of the record, or 1: it is broken. */
  | { type: 'near'; k: (typeof NEAR)[number] }
  | { type: 'end' };

export class Run {
  score = 0;
  balls: number = RUN.balls;
  returns = 0;
  beaten = 0;
  streak = 0;
  longest = 0;
  mult = 1;
  best = 1;
  /** 0..1: how far it is to the next multiplier. */
  get fed() {
    return this.mult >= RUN.top ? 1 : this.food / need(this.mult);
  }
  get over() {
    return this.balls <= 0;
  }
  /** The record to beat, or 0 when there is none yet. */
  readonly goal: number;
  /** One more ball after the last one was lost: once per run. */
  used = false;
  second(): boolean {
    if (!this.over || this.used) return false;
    this.used = true;
    this.balls = 1;
    return true;
  }
  private food = 0;
  private told = 0;
  private shot: { kind: ShotKind; grade: Grade } | null = null;
  private out: RunEvent[] = [];
  constructor(goal = 0) {
    this.goal = goal;
  }

  on(e: GameEvent): RunEvent[] {
    this.out = [];
    if (this.over) return this.out;
    switch (e.type) {
      case 'hit':
        // The run begins with a serve. That is no return yet.
        this.shot = e.side === 0 && e.shot !== 'serve' ? { kind: e.shot, grade: e.grade } : null;
        break;
      case 'refined':
        if (e.side === 0 && this.shot) this.shot.kind = e.shot;
        break;
      // Only a ball that lands counts. The first bounce over there, not the second.
      case 'bounce':
        if (e.side === 1 && this.shot) {
          this.landed(this.shot, e.x, e.z);
          this.shot = null;
        }
        break;
      case 'point':
        this.shot = null;
        if (e.winner === 0) this.won(e.by);
        else this.lost();
        break;
      default:
        break;
    }
    return this.out;
  }

  private add(points: number) {
    this.score += points;
    if (!this.goal) return;
    // Two steps at once are told as the bigger one.
    let k = this.told;
    while (k < NEAR.length && (NEAR[k] === 1 ? this.score > this.goal : this.score >= this.goal * NEAR[k]!)) k++;
    if (k > this.told) {
      this.told = k;
      this.out.push({ type: 'near', k: NEAR[k - 1]! });
    }
  }
  private feed(n: number) {
    if (this.mult >= RUN.top) return;
    this.food += n;
    if (this.food < need(this.mult)) return;
    this.food -= need(this.mult);
    this.mult++;
    if (this.mult === RUN.top) this.food = 0;
    this.best = Math.max(this.best, this.mult);
    this.out.push({ type: 'mult', now: this.mult, up: true });
  }
  private landed(s: { kind: ShotKind; grade: Grade }, x: number, z: number) {
    this.returns++;
    this.streak++;
    this.longest = Math.max(this.longest, this.streak);
    const clean = s.grade === 'perfect' || s.grade === 'good',
      corner = Math.abs(x) >= RUN.cornerX,
      extra: Extra | null =
        clean && (s.kind === 'smash' || isStyle(s.kind)) ? s.kind : corner ? 'corner' : clean && s.kind === 'power' ? 'power' : null;
    const points = (RUN.hit[s.grade] + (extra ? RUN[extra] : 0)) * this.mult;
    this.out.push({ type: 'gain', points, extra, x, z });
    this.add(points);
    const bonus = mark(this.streak);
    if (bonus !== null) {
      this.out.push({ type: 'streak', n: this.streak, bonus });
      if (bonus) this.add(bonus);
    }
    this.feed((s.grade === 'perfect' ? 2 : s.grade === 'good' ? 1 : 0) + (extra ? 1 : 0));
  }
  private won(by: ShotKind | null) {
    const points = (RUN.beaten + RUN.more * this.beaten + (smashes(by) ? RUN.bySmash : 0)) * this.mult;
    this.beaten++;
    this.out.push({ type: 'beaten', n: this.beaten, points });
    this.add(points);
    this.feed(2);
    if (this.beaten % RUN.back === 0 && this.balls < RUN.balls) {
      this.balls++;
      this.out.push({ type: 'ball', balls: this.balls });
    }
  }
  private lost() {
    this.balls--;
    const streak = this.streak;
    this.streak = 0;
    this.food = 0;
    if (this.mult > 1) {
      this.mult = Math.max(1, Math.floor(this.mult / 2));
      this.out.push({ type: 'mult', now: this.mult, up: false });
    }
    this.out.push({ type: 'lost', balls: this.balls, streak });
    if (this.over) this.out.push({ type: 'end' });
  }
}
