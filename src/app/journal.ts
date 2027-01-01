// Writes down every run of the endless rally, on this phone only. The director reads the player's form from it, and it is the raw
// material for judging the difficulty: which rules a run was played under, how it went, and whether another one followed.
// Nothing is sent anywhere. Should that change one day, the player has to be asked first.
import type { Mood, Past } from '../director.ts';
import type { Best, Level } from './save.ts';

export interface Entry {
  /** Seconds since 1970: begun, ended. */
  from: number;
  till: number;
  /** Name of the rules it was played under. */
  rules: string;
  level: Level;
  mood: Mood;
  form: number;
  goal: number;
  score: number;
  beaten: number;
  returns: number;
  streak: number;
  mult: number;
  /** Seconds of play, hits and how many of them were perfect. */
  secs: number;
  hits: number;
  perfect: number;
  /** How much better or worse each opponent played than normal, and against which ones a ball was lost. */
  push: number[];
  falls: number[];
  /** How each of those balls was lost, and after how many shots: "late 5". idle: no swing at all. Runs from before rules a2 do not have it. */
  lost?: string[];
  /** Played to the end, or given up. */
  end: 'over' | 'quit';
  /** One more ball: not offered, declined, taken. */
  second: 'none' | 'no' | 'yes';
}
const KEY = 'pongerchamps-runs',
  MOST = 200,
  MOODS: readonly unknown[] = ['open', 'even', 'stiff'];

/** Accepts only what is whole: a broken line is left out and never stops the game. */
export function read(x: unknown): Entry[] {
  if (!Array.isArray(x)) return [];
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0,
    list = (v: unknown) => Array.isArray(v) && v.every(n => typeof n === 'number' && Number.isFinite(n));
  return x
    .filter(
      (e): e is Entry =>
        !!e &&
        typeof e === 'object' &&
        [e.from, e.till, e.form, e.goal, e.score, e.beaten, e.returns, e.streak, e.mult, e.secs, e.hits, e.perfect].every(num) &&
        list(e.push) &&
        list(e.falls) &&
        MOODS.includes(e.mood) &&
        ['easy', 'normal', 'pro'].includes(e.level) &&
        ['over', 'quit'].includes(e.end) &&
        ['none', 'no', 'yes'].includes(e.second) &&
        typeof e.rules === 'string' &&
        (e.lost === undefined || (Array.isArray(e.lost) && e.lost.every((w: unknown) => typeof w === 'string'))),
    )
    .slice(-MOST);
}

export class Journal {
  list: Entry[] = [];
  constructor() {
    try {
      this.list = read(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
    } catch {
      /* starts empty */
    }
  }
  add(e: Entry) {
    this.list = [...this.list, e].slice(-MOST);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.list));
    } catch {
      /* private mode */
    }
  }

  clear() {
    this.list = [];
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* private mode */
    }
  }

  /** The finished runs on one difficulty, for the director. Whoever has a record from before there was a journal is not a beginner. */
  past(level: Level, record: Best | null): Past[] {
    const l = this.list.filter(e => e.level === level && e.end === 'over');
    if (l.length || !record) return l;
    return [{ score: record.score * 0.6, goal: record.score, beaten: record.beaten * 0.7, mood: 'even' }];
  }
}

/** The questions the numbers should answer. */
export function sum(l: readonly Entry[]) {
  const over = l.filter(e => e.end === 'over'),
    chased = over.filter(e => e.goal > 0),
    part = (n: number, of: number) => (of ? n / of : 0),
    secs = over.map(e => e.secs).sort((a, b) => a - b);
  return {
    runs: l.length,
    quit: part(l.length - over.length, l.length),
    secs: secs[secs.length >> 1] ?? 0,
    records: part(chased.filter(e => e.score > e.goal).length, chased.length),
    close: part(chased.filter(e => e.score <= e.goal && e.score >= e.goal * 0.75).length, chased.length),
    /** After how many runs another one was begun within a quarter of an hour. */
    again: part(l.filter((e, i) => l[i + 1] && l[i + 1]!.from - e.till < 900).length, Math.max(0, l.length - 1)),
  };
}
