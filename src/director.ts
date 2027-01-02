// The director of the endless rally: decides how hard the next opponents play. It reads the player's last runs, gives every run a mood,
// answers to how the run is going, and turns the way to the record into a final stretch.
//
// What it may touch: how well the opponents play, and how wide the ring is at the start of a run, which the ring shows.
// What it never touches: the ball, the table, the player's own shots. Every ball stays playable; a run is lost by missing one.
// What it is never told: anything about adverts or money. Whoever sells the rescue must not set the trap.
//
// All its numbers are plain data (RULES) with a name, and every run writes down which rules it was played under (journal.ts).
// So they can be compared, and one day be sent by a server, without touching the code.
import type { Player as Style } from './core/brain.ts';
import { Rng, clamp, lerp, span } from './core/math.ts';
import { tuned, warm, type Stop } from './road.ts';

/** open: a generous run, good for records. stiff: a hard one, and a fight around the record. */
export type Mood = 'open' | 'even' | 'stiff';
/** What it needs to know about a run that has been played. */
export interface Past {
  score: number;
  /** The record at the time, 0 if there was none. */
  goal: number;
  beaten: number;
  mood: Mood;
}

export const RULES = {
  id: 'a5', // a3: the numbers of a2 on the wider table. a4: the same, and opponents who show off. a5: who notice an easy ball, and serve in their own way
  /** Form: how many opponents this player usually beats, the latest runs counting most. `low` gets the gentlest start, `high` the hardest. */
  form: { runs: 8, fade: 0.78, low: 1.5, high: 11 },
  /** The first opponents play worse for a beginner and better for a good player. By opponent number `until` it no longer matters. */
  start: { low: -0.25, high: 0.8, until: 10 },
  mood: {
    open: { weight: 0.25, push: -0.3, ease: 1.15, stretch: 0 },
    even: { weight: 0.5, push: -0.05, ease: 1, stretch: 0.35 },
    stiff: { weight: 0.25, push: 0.1, ease: 1, stretch: 0.6 },
  },
  /** After so many bad runs in a row the next one is generous. Bad: below this part of what this player usually scores, or hardly a trace of the record.
   *  The second matters when every run goes wrong: then bad looks usual. */
  relief: { runs: 2, below: 0.6, record: 0.12 },
  /** No stiff run for a newcomer, nor after a run that ended below this part of the record. */
  newcomer: 4,
  ready: 0.25,
  /** So many runs without a record make a generous one three times as likely. */
  drought: 7,
  /** Beating one after the other without losing a ball makes them play better, step by step; a lost ball makes the same opponent ease off. */
  flow: { step: 0.07, most: 0.28, mercy: 0.25 },
  /** On the last ball and still below this part of the record they ease off, and half as much on the last but one, so that a run that began badly can still become a good one. */
  lifeline: { below: 0.75, push: 0.5 },
  /** The final stretch, in parts of the record: begins, is at its hardest, begins to let go, is over. Records below `least` have none. */
  stretch: { from: 0.75, full: 0.9, hold: 1.05, end: 1.25, least: 1500 },
  /** Far beyond the old record they get better and better, so that records grow in steps and the new one can be chased again. */
  beyond: { from: 1.1, full: 1.6, push: 0.6 },
  /** Whatever adds up, it stays between these. 1 would be a champion of the second round. */
  limits: [-0.6, 0.85],
} as const;
export type Rules = typeof RULES;

export const formOf = (past: readonly Past[], rules: Rules = RULES): number => {
  let sum = 0,
    all = 0,
    w = 1;
  for (const p of past.slice(-rules.form.runs).reverse()) {
    sum += p.beaten * w;
    all += w;
    w *= rules.form.fade;
  }
  return all ? sum / all : 0;
};
/** What this player usually scores: the middle one of the last runs. */
export const usual = (past: readonly Past[], rules: Rules = RULES): number => {
  const l = past
    .slice(-rules.form.runs)
    .map(p => p.score)
    .sort((a, b) => a - b);
  return l.length ? l[l.length >> 1]! : 0;
};
const isRecord = (p: Past) => p.score > p.goal;

/** The mood of the next run: chance, but with a memory. */
export function moodOf(past: readonly Past[], dice: number, rules: Rules = RULES): Mood {
  const last = past.at(-1),
    { runs } = rules.relief,
    mid = usual(past, rules),
    bad = (p: Past) => (past.length > runs && p.score < mid * rules.relief.below) || p.score < p.goal * rules.relief.record;
  if (past.length >= runs && past.slice(-runs).every(bad)) return 'open';
  let dry = 0;
  for (let i = past.length - 1; i >= 0 && !isRecord(past[i]!); i--) dry++;
  const w = {
    open: rules.mood.open.weight * (dry >= rules.drought ? 3 : 1),
    even: rules.mood.even.weight,
    stiff:
      past.length < rules.newcomer || last?.mood === 'stiff' || (last && last.score < last.goal * rules.ready)
        ? 0
        : rules.mood.stiff.weight,
  };
  if (last && isRecord(last) && last.goal > 0) w.open = 0; // a new record wants to be defended first
  let pick = dice * (w.open + w.even + w.stiff);
  return (pick -= w.open) < 0 ? 'open' : (pick -= w.even) < 0 ? 'even' : 'stiff';
}

/** How the run stands. */
export interface Now {
  score: number;
  balls: number;
}

export class Director {
  readonly mood: Mood;
  readonly form: number;
  readonly goal: number;
  readonly rules: Rules;
  /** Opponents beaten since the last ball was lost, and whether this one has just won a point. */
  private flow = 0;
  private mercy = false;
  constructor(past: readonly Past[], goal: number, seed: number, rules: Rules = RULES) {
    this.rules = rules;
    this.goal = goal;
    this.form = formOf(past, rules);
    this.mood = moodOf(past, new Rng(seed).next(), rules);
  }

  won() {
    this.flow++;
    this.mercy = false;
  }
  lost() {
    this.flow = 0;
    this.mercy = true;
  }

  /** 0 to 1: how far into the final stretch this score is. */
  stretch(score: number): number {
    const s = this.rules.stretch,
      k = this.goal >= s.least ? score / this.goal : 0;
    return k < s.from ? 0 : k < s.full ? lerp(0.3, 1, span(k, s.from, s.full)) : 1 - span(k, s.hold, s.end);
  }
  private beyond(score: number): number {
    const b = this.rules.beyond;
    return this.goal >= this.rules.stretch.least ? b.push * span(score / this.goal, b.from, b.full) : 0;
  }
  /** Do the opponents fight for this record? Then it is said on the screen. */
  get fights() {
    return this.rules.mood[this.mood].stretch > 0 && this.goal >= this.rules.stretch.least;
  }
  /** 0 a beginner, 1 somebody who gets far. */
  private get skill() {
    return span(this.form, this.rules.form.low, this.rules.form.high);
  }

  private lifeline(now: Now): number {
    const l = this.rules.lifeline;
    return now.balls <= 2 && this.goal > 0
      ? (now.balls <= 1 ? l.push : l.push / 2) * (1 - span(now.score / this.goal, l.below * 0.8, l.below))
      : 0;
  }

  /** How much better (above 0) or worse (below) opponent n plays than they normally would. */
  push(n: number, now: Now): number {
    const r = this.rules,
      m = r.mood[this.mood],
      start = lerp(r.start.low, r.start.high, this.skill) * (1 - span(n, 1, r.start.until)),
      flow = Math.min(r.flow.most, r.flow.step * Math.max(0, this.flow - 1));
    return clamp(
      start +
        m.push +
        flow -
        (this.mercy ? r.flow.mercy : 0) -
        this.lifeline(now) +
        m.stretch * this.stretch(now.score) +
        this.beyond(now.score),
      r.limits[0],
      r.limits[1],
    );
  }
  style(stop: Stop, now: Now): Style {
    return tuned(stop.rival, stop.n, this.push(stop.n, now));
  }
  /** Multiplies the timing windows. The warm-up is shorter for those who no longer need it. */
  ease(n: number): number {
    return lerp(1, warm(n), 1 - 0.7 * this.skill) * lerp(this.rules.mood[this.mood].ease, 1, span(n, 8, 16));
  }
}
