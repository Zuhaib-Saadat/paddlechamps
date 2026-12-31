// A match against a friend, from the first hello to the rematch: who is there, who is ready, what happens when somebody pauses
// or the line breaks. The rallies themselves are in online.ts.
//
// Both phones run the same few lines and nobody is the boss. Play starts when both have said `set`. After every interruption the point
// is played again, from a score both agree on. `e` counts the interruptions: a `set` from before the last one no longer counts.
import type { GameEvent, Match } from '../core/match.ts';
import type { Side } from '../core/constants.ts';
import type { Link } from './link.ts';
import { Online, VERSION, isTalk, read, type Heard, type Talk, type Tally } from './online.ts';

/** A match with a friend goes to this many points. */
export const TO = 7;
/** Seconds without a sign of life before the match is stopped. */
const SILENT = 4;
/** Seconds after which a ball that was never answered is played again. */
const STUCK = 6;

export const isOver = ([a, b]: readonly [number, number], to = TO) => Math.max(a, b) >= to && Math.abs(a - b) >= 2;
/** Who serves follows from the score alone, so it never has to be sent: two serves each, one each once it is close. `first` serves first. */
export const serverAt = (score: readonly [number, number], first: Side, to = TO): Side => { const s = score[0] + score[1]; return ((first + (s < 2 * (to - 1) ? Math.floor(s / 2) : s)) % 2) as Side; };

export type Why = 'pause' | 'away' | 'sync' | 'silent' | 'lost';
export interface Hooks {
  /** Both are ready. The new match for `play` has to be made right now. */
  start(o: { n: number; score: Tally; server: Side }): Match;
  /** Play has stopped. Nothing goes on until `ready` was called again. */
  held(why: Why): void;
  /** The match had already ended over there, before the line broke. */
  finish(score: Tally): void;
  /** Something about the other player has changed. */
  news(): void;
}

export class Duel {
  /** The other player, once they have said hello. */
  other: { look: string; hand: 1 | -1 } | null = null;
  /** Their version of the game does not fit this one. Positive: theirs is newer. */
  gap = 0;
  playing = false;
  /** They have stopped the match and are not back yet. */
  away = false;
  /** Seconds for there and back. */
  trip = 0.1;
  /** The match number, 0 for the first one, and its score. */
  n = 0; score: Tally = [0, 0];
  /** Seat 0 serves first in the first match, seat 1 in the second. Given out where the two meet. */
  seat: Side = 0;
  /** This phone has said that it is ready; the other one has. */
  mine: { n: number; score: Tally } | null = null; theirs: { n: number; score: Tally } | null = null;
  private e = 0; private begun = false;
  private link: Link; private now: () => number; private me: { look: string; hand: 1 | -1 }; private hooks: Hooks;
  private net: Online | null = null; private m: Match | null = null;
  private trips: number[] = []; /** Questions that are still without an answer. */ private asked: number[] = []; private heard = 0; private nextPing = 0;

  constructor(link: Link, now: () => number, me: { look: string; hand: 1 | -1 }, hooks: Hooks) {
    this.link = link; this.now = now; this.me = me; this.hooks = hooks; link.onMessage = x => this.hear(x);
  }

  private say(m: Talk | Heard) { this.link.send(m); }

  /** Both are on the line and know nothing of each other yet: a new pair, or one of them has loaded the page again. */
  joined(seat: Side) {
    this.stop('lost'); this.seat = seat; this.other = null; this.away = false; this.e++; this.mine = this.theirs = null; this.heard = this.now(); this.measure();
    this.greet(); this.hooks.news();
  }
  private greet() { this.say({ k: 'hi', v: VERSION, look: this.me.look, hand: this.me.hand, e: this.e, n: this.n, score: this.tally() }); }
  /** Another racket or the other hand, chosen while no ball is in play: the other phone hears it as another greeting. */
  dressed(me: { look: string; hand: 1 | -1 }) { this.me = me; if (this.other && !this.playing) this.greet(); }
  /** The long way is back after a break, and nothing was lost: a sign of life at once. */
  back() { this.nextPing = 0; }
  /** This phone has lost its place. */
  lost() { this.stop('lost'); this.other = null; this.mine = this.theirs = null; this.hooks.news(); }

  /** The phone is in the hand and the thumb is free. After the end of a match this asks for a rematch. */
  ready() {
    if (!this.other || this.gap || this.playing || this.mine) return;
    if (isOver(this.score)) { this.n++; this.score = [0, 0]; }
    this.mine = { n: this.n, score: this.tally() }; this.say({ k: 'set', e: this.e, ...this.mine }); this.begin();
  }
  /** Needs a moment. The point will be played again. */
  hold(why: 'pause' | 'away' | 'sync') {
    if (!this.playing && !this.mine && !this.stopped) return; this.score = this.tally(); this.e++; this.playing = false; this.mine = this.theirs = null; this.net = null; this.say({ k: 'hold', e: this.e, why });
  }

  /** The way to the other phone has changed: what was measured on the old one means nothing now. */
  measure() { this.trips = []; this.asked = []; this.nextPing = 0; }
  /** What to expect of the next answer: the usual delay, the last one, or that of a question which is still waiting. Whichever is the longest. */
  get lag() { return Math.max(this.trip, this.trips.at(-1) ?? 0, this.asked.length ? this.now() - this.asked[0]! : 0); }

  /** In the middle of a match that stands still. */
  private get stopped() { return this.begun && !this.playing && !isOver(this.score); }
  /** Seconds since they were last heard. */
  get silence() { return this.other ? this.now() - this.heard : 0; }
  private tally(): Tally { const s = this.playing ? this.m!.score : this.score; return [s[0], s[1]]; }
  private stop(why: Why) { if (!this.playing) return; this.score = this.tally(); this.playing = false; this.mine = null; this.net = null; this.hooks.held(why); }

  private begin() {
    const a = this.mine, b = this.theirs; if (!a || !b) return;
    // Whoever missed something catches up: the later match counts, and in it every point that either phone has seen.
    const n = Math.max(a.n, b.n), of = [a.n === n ? a.score : [0, 0], b.n === n ? [b.score[1], b.score[0]] : [0, 0]] as const;
    this.n = n; this.score = [Math.max(of[0][0]!, of[1][0]!), Math.max(of[0][1]!, of[1][1]!)]; this.mine = this.theirs = null;
    const first = (n % 2) as Side, seats: Tally = this.seat === 0 ? this.score : [this.score[1], this.score[0]], server = (serverAt(seats, first) === this.seat ? 0 : 1) as Side;
    if (isOver(this.score)) return this.hooks.finish([...this.score]);
    this.playing = this.begun = true; this.heard = this.now();
    const m = this.m = this.hooks.start({ n, score: [...this.score], server }); this.net = new Online(m, x => this.say(x), this.now); this.net.trip = this.lag;
  }

  /** Once per picture, also while nothing is played. */
  beat() {
    const t = this.now(); if (!this.other) return;
    if (t >= this.nextPing) { this.nextPing = t + (this.playing || this.mine || this.stopped ? 1 : 2); this.asked.push(t); if (this.asked.length > 20) this.asked.shift(); this.say({ k: 'ping', t }); }
    if (!this.playing) return; const m = this.m!; this.net!.trip = this.lag;
    const silent = t - this.heard > SILENT;
    if (silent || (m.phase === 'rally' && m.receiver === 1 && m.t - m.hitT > STUCK)) { this.hold('sync'); this.hooks.held(silent ? 'silent' : 'sync'); }
  }
  /** Before every step of the match. */
  step() { if (this.playing) this.net!.step(); }
  /** With every event of the match on this phone. */
  on(e: GameEvent) {
    if (!this.playing) return; this.net!.on(e);
    if (e.type === 'over') { this.score = this.tally(); this.playing = false; this.net = null; }
  }

  private hear(x: unknown) {
    const msg = read(x); if (!msg) return; this.heard = this.now();
    // Until they have said hello, everything is left over from before the line broke.
    if (!this.other && msg.k !== 'hi') return;
    if (!isTalk(msg)) {
      if (this.playing) this.net!.hear(msg);
      // A point that was decided over there just when this phone stopped.
      else if (msg.k === 'score' && this.begun && !isOver(this.score)) { this.score = [Math.max(this.score[0], msg.score[1]), Math.max(this.score[1], msg.score[0])]; if (isOver(this.score)) this.hooks.finish([...this.score]); }
      return;
    }
    switch (msg.k) {
      case 'hi': {
        this.gap = msg.v - VERSION; this.other = { look: msg.look, hand: msg.hand }; if (this.gap) return this.hooks.news();
        this.e = Math.max(this.e, msg.e); const mine = this.tally();
        if (msg.n === this.n) {
          const s: Tally = [Math.max(mine[0], msg.score[1]), Math.max(mine[1], msg.score[0])];
          if (!isOver(s)) this.score = s;
          else if (!this.begun) { this.n++; this.score = [0, 0]; } // came in when the match was over: ready for the next one
          else { const known = isOver(mine); this.score = s; if (!known) this.hooks.finish([...s]); }
        }
        return this.hooks.news();
      }
      case 'set': if (msg.e !== this.e) return; this.away = false; this.theirs = { n: msg.n, score: msg.score }; if (this.mine) this.begin(); return this.hooks.news();
      case 'hold': if (msg.e <= this.e) return; this.e = msg.e; this.theirs = null; this.away = msg.why !== 'sync'; if (this.playing) this.stop(msg.why); else if (this.mine) { this.mine = null; this.hooks.held(msg.why); } return this.hooks.news();
      case 'ping': return this.say({ k: 'pong', t: msg.t });
      case 'pong': { const d = this.now() - msg.t; while (this.asked.length && this.asked[0]! <= msg.t) this.asked.shift(); if (d >= 0 && d < 5) { this.trips.push(d); if (this.trips.length > 7) this.trips.shift(); this.trip = [...this.trips].sort((a, b) => a - b)[Math.floor(this.trips.length / 2)]!; } }
    }
  }
}
