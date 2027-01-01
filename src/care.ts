// Looking after the pet: petting and feeding, a rest in between, and a goal for the week. It knows no clock: what time and what day it is comes from outside.
import { monday } from './profile.ts';

export type Tending = 'pat' | 'feed';
export interface Care {
  /** When it was petted and fed last, in milliseconds. */ pat: number;
  feed: number;
  /** How often today. */
  day: string;
  n: number;
  /** The week, by its Monday, and the days of it on which the goal was met. */
  week: string;
  days: number;
  /** So many times a day. It grows with every week that was managed. */
  goal: number;
  /** This week is done. */
  met: boolean;
}
export const REST = 15 * 60_000;
/** Experience for each of the first five times of a day. What a managed week brings, and how many days it needs. The goal never gets higher than `most`. */
export const CARE = { xp: 5, paid: 5, days: 5, most: 5, week: { xp: 40, coins: 30 } } as const;
export const newCare = (): Care => ({ pat: 0, feed: 0, day: '', n: 0, week: '', days: 0, goal: 1, met: false });

/** Milliseconds until it would like that again. A clock that was put back keeps nobody waiting for longer than one rest. */
export const rests = (c: Care, what: Tending, now: number) => {
  const gone = now - c[what];
  return gone < 0 || gone >= REST ? 0 : REST - gone;
};
/** A new day, a new week. Only a week that was managed makes the next one harder, and one that was missed changes nothing. */
export function turnOver(c: Care, today: string): Care {
  if (c.day !== today) {
    c.day = today;
    c.n = 0;
  }
  const w = monday(today);
  if (c.week !== w) {
    if (c.met) c.goal = Math.min(CARE.most, c.goal + 1);
    c.week = w;
    c.days = 0;
    c.met = false;
  }
  return c;
}
/** Once petted or fed. Null while it still has enough. day: that was what today needed; won: and with it the whole week. */
export function tend(
  c: Care,
  what: Tending,
  now: number,
  today: string,
): { xp: number; coins: number; day: boolean; won: boolean; top: boolean } | null {
  turnOver(c, today);
  if (rests(c, what, now) > 0) return null;
  c[what] = now;
  c.n++;
  const day = c.n === c.goal;
  if (day) c.days++;
  const won = day && c.days >= CARE.days && !c.met;
  if (won) c.met = true;
  return {
    xp: (c.n <= CARE.paid ? CARE.xp : 0) + (won ? CARE.week.xp : 0),
    coins: won ? CARE.week.coins * c.goal : 0,
    day,
    won,
    top: won && c.goal >= CARE.most,
  };
}
/** From a saved game: junk never stops it. */
export function readCare(x: unknown): Care {
  const c = newCare(),
    o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>,
    int = (v: unknown, max: number, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.floor(v))) : d),
    date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : '');
  return {
    pat: int(o.pat, 9e15),
    feed: int(o.feed, 9e15),
    day: date(o.day),
    n: int(o.n, 999),
    week: date(o.week),
    days: int(o.days, 7),
    goal: Math.max(1, int(o.goal, CARE.most, c.goal)),
    met: o.met === true,
  };
}
