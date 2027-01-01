// What a player builds up over the days: experience and levels, coins and style points to spend, and three goals a day.
// It only listens to the match and adds up. It has no influence on the ball, knows no browser, and is told what day it is.
import type { GameEvent } from './core/match.ts';
import { RUN } from './core/run.ts';
import { isStyle, smashes, type Grade, type ShotKind, type Style } from './core/shots.ts';

/** What everything brings: xp for the level, coins for the locker. Style points come from style shots and from nothing else. */
export const PAY = {
  land: 1, point: 5, done: 8, won: 15,
  /** Experience for a style shot that lands. Its style points are in WORTH. */
  flair: 2,
  easy: { xp: 40, coins: 20 }, medium: { xp: 70, coins: 35 }, hard: { xp: 100, coins: 50 },
  /** Coins for a new level, for a point or an opponent beaten, and for a match that is won. */
  level: 40, beat: 1, win: 5,
} as const;
/** What a style shot has answered: the harder the ball, the more it is worth. */
export type Answered = 'easy' | 'serve' | 'fast' | 'smash';
/** From this speed on (60 km/h on the screen) a ball leaves about 0.65 seconds. */
export const FAST = 5.5;
/** Style points for a style shot that lands, and for one that is timed perfectly as well. */
export const WORTH: Readonly<Record<Answered, { good: number; perfect: number }>> = { easy: { good: 1, perfect: 2 }, serve: { good: 2, perfect: 3 }, fast: { good: 2, perfect: 3 }, smash: { good: 3, perfect: 5 } };
const kindOf = (shot: ShotKind, speed: number): Answered => (smashes(shot) ? 'smash' : shot === 'serve' ? 'serve' : speed >= FAST ? 'fast' : 'easy');
/** So many style shots in one match or one run, and the style points of the first 20 count so many times. Whoever masters them earns the most,
 *  but a run that never ends does not bring more by the minute than a match: every further one counts once. */
export const MOST = 20;
export const TIMES: readonly (readonly [shots: number, times: number])[] = [[20, 5], [15, 4], [10, 3], [5, 2]];
export const times = (shots: number) => TIMES.find(([n]) => shots >= n)?.[1] ?? 1;
/** How many more style shots until everything counts more, or null at the top. */
export const further = (shots: number) => { const l = TIMES.filter(([n]) => n > shots); return l.length ? l.at(-1)![0] - shots : null; };

// ---- levels ----------------------------------------------------------------------------------------------------------

/** Experience from level n to the next one: a little more every time, up to level 50. After that every level takes the same. */
export const step = (n: number) => 200 + 40 * (Math.min(n, 50) - 1);
export interface Standing { n: number; into: number; of: number }
export function standing(xp: number): Standing { let n = 1, left = Math.max(0, Math.floor(xp)); while (left >= step(n)) left -= step(n++); return { n, into: left, of: step(n) }; }
/** All the experience it takes to reach level n. */
export function upTo(n: number) { let xp = 0; for (let i = 1; i < n; i++) xp += step(i); return xp; }

// ---- goals -----------------------------------------------------------------------------------------------------------

/** What is counted during a day. Those in BEST are the best of the day, the others are added up. Only add at the end. */
export const COUNTS = ['land', 'perfect', 'won', 'games', 'tour', 'chop', 'curve', 'block', 'lob', 'drop', 'power', 'smash', 'turnaround', 'snake', 'corner', 'row', 'mult', 'run', 'jump'] as const;
export type Count = (typeof COUNTS)[number];
const BEST: ReadonlySet<Count> = new Set<Count>(['row', 'mult', 'run']);
export type Tier = 'easy' | 'medium' | 'hard';
export const TIERS: readonly Tier[] = ['easy', 'medium', 'hard'];
export interface Goal { id: string; tier: Tier; text: string; of: Count; need: number }
const goal = (tier: Tier) => (of: Count, need: number, text: string): Goal => ({ id: `${of}${need}`, tier, text, of, need });
const E = goal('easy'), M = goal('medium'), H = goal('hard');
/** Every one can be done alone, in the endless rally or on the tour. Their ids are in saved games: never change one. */
export const GOALS: readonly Goal[] = [
  E('land', 60, 'Land 60 balls'), E('perfect', 12, 'Hit 12 balls perfectly'), E('won', 5, 'Win 5 points'), E('chop', 10, 'Land 10 chops'), E('curve', 10, 'Land 10 curves'), E('block', 6, 'Land 6 blocks'),
  E('lob', 4, 'Land 4 lobs'), E('drop', 4, 'Land 4 drop shots'), E('games', 2, 'Finish 2 matches or runs'), E('turnaround', 1, 'Land a shot around the world'), E('corner', 8, 'Land 8 balls in the corners'), E('power', 4, 'Land 4 power drives'),
  M('land', 180, 'Land 180 balls'), M('perfect', 40, 'Hit 40 balls perfectly'), M('won', 12, 'Win 12 points'), M('smash', 5, 'Land 5 smashes'), M('row', 15, '15 returns in a row'), M('turnaround', 3, 'Land 3 shots around the world'),
  M('snake', 2, 'Land 2 snakes'), M('mult', 5, 'Reach ×5 in the endless rally'), M('tour', 1, 'Win a match on the tour'), M('curve', 25, 'Land 25 curves'), M('run', 4, 'Beat 4 opponents in one run'),
  H('row', 25, '25 returns in a row'), H('land', 320, 'Land 320 balls'), H('won', 25, 'Win 25 points'), H('turnaround', 6, 'Land 6 shots around the world'), H('snake', 4, 'Land 4 snakes'), H('smash', 12, 'Land 12 smashes'), H('tour', 2, 'Win 2 matches on the tour'), H('perfect', 90, 'Hit 90 balls perfectly'),
];
const byId = new Map(GOALS.map(g => [g.id, g]));
export const goalOf = (id: string) => byId.get(id);

/** Days since 1970, or null if it is no date. */
const number = (date: string): number | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date); return m ? Math.floor(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / 864e5) : null; };
/** The day it is here, in words that can be compared. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function shuffled(tier: Tier, round: number): Goal[] {
  const all = GOALS.filter(g => g.tier === tier); let x = (round * 7919 + tier.length * 104729 + 12345) >>> 0;
  for (let i = all.length - 1; i > 0; i--) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const j = Math.floor(x / 4294967296 * (i + 1)); [all[i], all[j]] = [all[j]!, all[i]!]; } return all;
}
/** The goals of one kind, today's first: each comes once before the first one comes again, and none on two days in a row. */
function order(tier: Tier, date: string): Goal[] {
  const d = number(date) ?? 0, size = GOALS.filter(g => g.tier === tier).length, round = Math.floor(d / size), all = shuffled(tier, round), at = d - round * size; if (shuffled(tier, round - 1)[size - 1] === all[0]) [all[0], all[1]] = [all[1]!, all[0]!];
  return [...all.slice(at), ...all.slice(0, at)];
}
/** The three goals of a day: the same for everybody, and never two of the same kind. If today's would be, one from the middle takes its place, not tomorrow's. */
export function goalsOf(date: string): Goal[] { const l: Goal[] = []; for (const t of TIERS) { const o = order(t, date), half = o.length >> 1; l.push([o[0]!, ...o.slice(half), ...o.slice(1, half)].find(g => !l.some(x => x.of === g.of))!); } return l; }

// ---- what is kept ----------------------------------------------------------------------------------------------------

export interface Day { date: string; goals: string[]; done: string[]; /** One of them has been exchanged for another one: once a day. */ swapped: boolean; n: Partial<Record<Count, number>> }
export interface Me { xp: number; coins: number; style: number; /** What was bought in the locker. */ own: string[]; day: Day; /** Up to which level the player has seen what it brought. */ seen: number }
const blank = (): Day => ({ date: '', goals: [], done: [], swapped: false, n: {} });
export const newMe = (): Me => ({ xp: 0, coins: 0, style: 0, own: [], day: blank(), seen: 1 });

/** Whoever has played before there were levels does not begin at nothing. At most level 5. */
export function headStart(o: { learned: boolean; stars: number; played: number }): Me {
  const xp = Math.min(upTo(5), (o.learned ? 60 : 0) + o.stars * 30 + Math.min(30, o.played) * 12), n = standing(xp).n; return { ...newMe(), xp, coins: (n - 1) * PAY.level, seen: 1 };
}

/** In a saved game the coins stand where the style points stood before there were coins: the same prices, and a tab with an older game cannot
 *  spoil anything. The style points of today lie beside it (`points`). Whoever has none yet gets a tenth of what they had, on top. */
export const flat = ({ coins, style, ...me }: Me) => ({ me: { ...me, style: coins }, points: style });
/** From a saved game: only what has the right kind. */
export function readMe(x: unknown, points?: unknown): Me | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null; const o = x as Record<string, unknown>, whole = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.floor(v))) : 0), words = (v: unknown, most: number) => (Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === 'string' && s.length < 24))].slice(0, most) : []);
  const d = (typeof o.day === 'object' && o.day !== null ? o.day : {}) as Record<string, unknown>, day = blank(), n = (typeof d.n === 'object' && d.n !== null ? d.n : {}) as Record<string, unknown>;
  if (typeof d.date === 'string' && number(d.date) !== null) {
    day.date = d.date; day.goals = words(d.goals, 3).filter(g => byId.has(g)); day.done = words(d.done, 4).filter(g => byId.has(g)); day.swapped = d.swapped === true;
    for (const k of COUNTS) { const v = whole(n[k], 1e6); if (v) day.n[k] = v; } if (day.goals.length !== 3) day.goals = goalsOf(day.date).map(g => g.id);
  }
  const xp = whole(o.xp, 1e7), coins = whole(o.style, 1e6); return { xp, coins, style: points === undefined ? Math.floor(coins / 10) : whole(points, 1e6), own: words(o.own, 200), day, seen: Math.max(1, Math.min(standing(xp).n, whole(o.seen, 1e4))) };
}

// ---- listening to a match --------------------------------------------------------------------------------------------

export type Gain = { type: 'style'; /** Style points that this shot has brought, with everything that now counts more. */ n: number; shot: Style; /** The ball it has answered. */ off: Answered; /** The how manieth style shot of this match, and how many times they count. */ shots: number; times: number; /** They count more from this one on. */ up: boolean } | { type: 'goal'; goal: Goal } | { type: 'level'; n: number };
/** What a match or a run has brought, for the card at its end. */
export interface Haul { from: Standing; to: Standing; xp: number; coins: number; style: number; /** Style shots that have landed, what they are worth by themselves, and how many times they count. */ shots: number; raw: number; times: number; goals: Goal[] }

export class Profile {
  me: Me;
  /** What day it is. Set from outside before anything is counted. */
  private today: () => string;
  private shot: { kind: ShotKind; grade: Grade; off: Answered } | null = null; /** The ball that is on its way to this player. */ private ball: Answered = 'easy';
  private row = 0; private landed = 0; private out: Gain[] = []; /** Since the match or the run began. */ private got = 0; private coins = 0; private style = 0; private shots = 0; private raw = 0; /** Of those after the first 20. */ private more = 0; private met: Goal[] = [];
  constructor(me: Me, today: () => string) { this.me = me; this.today = today; }

  get level() { return standing(this.me.xp).n; }
  /** The three of today, how far each one is, and whether it is done. */
  get goals(): { goal: Goal; n: number; done: boolean }[] { const d = this.day(); return d.goals.map(id => { const g = byId.get(id)!, done = d.done.includes(id); return { goal: g, n: done ? g.need : Math.min(g.need, d.n[g.of] ?? 0), done }; }); }

  /** At midnight there are new goals. A clock that jumps back by a day (somebody has travelled) changes nothing. */
  private day(): Day {
    const d = this.me.day, date = this.today(), a = number(d.date), b = number(date); if (b === null || d.date === date || (a !== null && b < a && a - b < 2)) return d;
    return (this.me.day = { ...blank(), date, goals: goalsOf(date).map(g => g.id) });
  }

  /** Another goal of the same kind instead of this one, once a day. Never one that is reached already. */
  swap(id: string): boolean {
    const d = this.day(), i = d.goals.indexOf(id), g = byId.get(id); if (i < 0 || !g || d.swapped || d.done.includes(id)) return false;
    const l = order(g.tier, d.date), at = l.indexOf(g), others = d.goals.filter(x => x !== id).map(x => byId.get(x)!.of), next = [...l.slice(at + 1), ...l.slice(0, at)].find(x => !others.includes(x.of) && x.of !== g.of && (d.n[x.of] ?? 0) < x.need);
    if (!next) return false; d.goals[i] = next.id; d.swapped = true; return true;
  }

  /** A match or a run begins. */
  begin() { this.shot = null; this.ball = 'easy'; this.row = this.landed = this.coins = this.style = this.shots = this.raw = this.more = this.got = 0; this.met = []; }
  haul(): Haul { const xp = this.me.xp; return { from: standing(xp - this.got), to: standing(xp), xp: this.got, coins: this.coins, style: this.style, shots: this.shots, raw: this.raw + this.more, times: times(this.shots), goals: this.met }; }

  /** With every event of a match that this player plays, as side 0. */
  on(e: GameEvent): Gain[] {
    this.out = [];
    switch (e.type) {
      case 'hit': if (e.side === 0) this.shot = { kind: e.shot, grade: e.grade, off: this.ball }; else { this.shot = null; this.ball = kindOf(e.shot, e.speed); } break;
      case 'refined': if (e.side === 0 && this.shot) this.shot.kind = e.shot; break;
      // The first bounce over there, not the second.
      case 'bounce': if (e.side === 1 && this.shot) { this.lands(this.shot, e.x); this.shot = null; } break;
      case 'point': this.shot = null; if (e.winner !== 0) { this.row = 0; break; } this.count('won'); this.pay(PAY.beat); this.gain(PAY.point); break;
      default: break;
    }
    return this.out;
  }
  /** The match or the run is over. Whoever gives it away has not landed much, and gets as little. */
  finish(o: { won: boolean; tour?: boolean }): Gain[] { this.out = []; if (this.landed >= 5) { this.count('games'); if (o.won && o.tour) this.count('tour'); if (o.won) this.pay(PAY.win); } this.gain(Math.min(this.landed, o.won ? PAY.won : PAY.done)); return this.out; }
  /** The best of the day: the multiplier, or the opponents beaten in one run. */
  best(what: 'mult' | 'run', n: number): Gain[] { this.out = []; this.count(what, n); return this.out; }

  private lands(s: { kind: ShotKind; grade: Grade; off: Answered }, x: number) {
    const k = s.kind; this.landed++; this.gain(PAY.land); if (isStyle(k)) { this.gain(PAY.flair); this.flair(k, s.off, s.grade === 'perfect'); }
    this.count('land'); if (s.grade === 'perfect') this.count('perfect'); if (Math.abs(x) >= RUN.cornerX) this.count('corner');
    if (k !== 'serve') { this.count('row', ++this.row); if (k !== 'drive') this.count(k); }
  }
  /** As soon as they count more, all those of this match do: what is missing comes with this shot. */
  private flair(shot: Style, off: Answered, perfect: boolean) {
    const was = times(this.shots), now = times(++this.shots); const one = WORTH[off][perfect ? 'perfect' : 'good']; if (this.shots > MOST) this.more += one; else this.raw += one; const n = this.raw * now + this.more - this.style; this.style += n; this.me.style += n; this.out.push({ type: 'style', n, shot, off, shots: this.shots, times: now, up: now > was });
  }
  private pay(coins: number) { this.me.coins += coins; this.coins += coins; }
  private count(k: Count, n = 1) {
    const d = this.day(); d.n[k] = BEST.has(k) ? Math.max(d.n[k] ?? 0, n) : (d.n[k] ?? 0) + n;
    for (const id of d.goals) { const g = byId.get(id)!; if (g.of !== k || d.n[k]! < g.need || d.done.includes(id)) continue; d.done.push(id); this.met.push(g); this.pay(PAY[g.tier].coins); this.out.push({ type: 'goal', goal: g }); this.gain(PAY[g.tier].xp); }
  }
  private gain(xp: number) { const a = this.level; this.me.xp += xp; this.got += xp; for (let n = a + 1, b = this.level; n <= b; n++) { this.pay(PAY.level); this.out.push({ type: 'level', n }); } }

  /** Buys something with coins or with style points, if there is enough of them. */
  buy(id: string, price: number, by: 'coins' | 'style'): boolean { if (this.me.own.includes(id) || !(price > 0) || this.me[by] < price) return false; this.me[by] -= price; this.me.own.push(id); return true; }
}
