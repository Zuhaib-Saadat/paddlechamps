// Joins a match on this phone with the same match on another one. On both phones the owner is side 0 and stands at the bottom.
//
// Who decides? Each phone judges its own racket and every ball that flies TOWARDS its own player. So a hit you felt is never taken back.
// How is the delay hidden? A ball flying at you always has its true speed, or your timing would be worth nothing. Only the ball flying
// away from you is slowed by just as much as the answer needs to come back, usually less than a tenth.
import type { Ball } from '../core/ball.ts';
import { clamp } from '../core/math.ts';
import type { GameEvent, Match } from '../core/match.ts';
import type { Grade, ShotKind } from '../core/shots.ts';
import type { Link } from './link.ts';

export const VERSION = 1;
const SHOTS: readonly string[] = ['drive', 'curve', 'chop', 'drop', 'block', 'lob', 'power', 'smash', 'serve'] satisfies ShotKind[], GRADES: readonly string[] = ['perfect', 'good', 'early', 'late', 'miss'] satisfies Grade[];
const WHYS = ['winner', 'ace', 'missed', 'out', 'net', 'short'], MISSES = ['early', 'late', 'reach'];
type Heard = Parameters<Match['hears']>[0];
export type Extra = { k: 'hi'; v: number; look: string; hand: 1 | -1 } | { k: 'ping' | 'pong'; t: number } | { k: 'score'; me: number; you: number };

/** Turns whatever came over the line into a message, or null. Nothing from outside is trusted: wrong kinds and wild numbers are dropped. */
export function read(x: unknown): Heard | Extra | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>, num = (v: unknown, a: number, b: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b ? v : null), one = (v: unknown, l: readonly string[]) => typeof v === 'string' && l.includes(v);
  switch (o.k) {
    case 'toss': case 'catch': case 'let': return { k: o.k };
    case 'pose': { const a = num(o.x, -3, 3), z = num(o.z, 0, 5), c = num(o.charge, 0, 1); return a === null || z === null || c === null ? null : { k: 'pose', x: a, z, charge: c }; }
    case 'miss': return one(o.why, MISSES) ? { k: 'miss', why: o.why as 'early' } : null;
    case 'point': return typeof o.mine === 'boolean' && one(o.why, WHYS) ? { k: 'point', mine: o.mine, why: o.why as 'out' } : null;
    case 'hit': {
      const b = o.ball as Record<string, unknown> | null; if (typeof b !== 'object' || b === null || !one(o.shot, SHOTS) || !one(o.grade, GRADES)) return null;
      const v = [num(b.x, -4, 4), num(b.y, 0, 4), num(b.z, -1, 5), num(b.vx, -20, 20), num(b.vy, -20, 20), num(b.vz, -20, 0), num(b.top, -2, 2), num(b.side, -2, 2), num(o.charge, 0, 1), num(o.stretch, 0, 1), num(o.rally, 1, 1e6)]; if (v.includes(null)) return null;
      const [bx, y, z, vx, vy, vz, top, side, charge, stretch, rally] = v as number[]; const ball: Ball = { x: bx!, y: y!, z: z!, vx: vx!, vy: vy!, vz: vz!, top: top!, side: side! };
      return { k: 'hit', ball, shot: o.shot as ShotKind, grade: o.grade as Grade, charge: charge!, stretch: stretch!, rally: rally!, more: o.more === true };
    }
    case 'hi': { const v = num(o.v, 0, 1e6); return v === null || typeof o.look !== 'string' || (o.hand !== 1 && o.hand !== -1) ? null : { k: 'hi', v, look: o.look.slice(0, 40), hand: o.hand }; }
    case 'ping': case 'pong': { const t = num(o.t, 0, 1e12); return t === null ? null : { k: o.k, t }; }
    case 'score': { const a = num(o.me, 0, 999), b = num(o.you, 0, 999); return a === null || b === null ? null : { k: 'score', me: a, you: b }; }
    default: return null;
  }
}

export class Online {
  /** Seconds for there and back. */
  trip = 0.1;
  /** Seconds since the other phone was last heard. */
  silence = 0;
  onHello: (h: Extract<Extra, { k: 'hi' }>) => void = () => {};
  private m: Match; private link: Link; private now: () => number;
  private trips: number[] = []; private heard: number; private nextPose = 0; private nextPing = 0; private lastPose = '';

  constructor(match: Match, link: Link, now: () => number, me: { look: string; hand: 1 | -1 }) {
    this.m = match; this.link = link; this.now = now; this.heard = now(); match.remote = 1; match.legsOf[1] = 7; // the other player's feet follow their messages closely
    link.onMessage = x => this.hear(x); link.send({ k: 'hi', v: VERSION, look: me.look, hand: me.hand });
  }

  /** Before every step of the match. */
  step() {
    const t = this.now(), p = this.m.players[0]; this.silence = t - this.heard;
    if (t >= this.nextPose) { this.nextPose = t + 0.05; const lead = 0.06, x = +(p.x + p.vx * lead).toFixed(3), z = +(p.z + p.vz * lead).toFixed(3), msg = { k: 'pose', x, z, charge: p.winding ? +clamp(p.charge, 0.01, 1).toFixed(2) : 0 }, text = JSON.stringify(msg); if (text !== this.lastPose) { this.lastPose = text; this.link.send(msg); } }
    if (t >= this.nextPing) { this.nextPing = t + 1; this.link.send({ k: 'ping', t }); }
  }

  /** With every event of the match on this phone. */
  on(e: GameEvent) {
    const m = this.m;
    switch (e.type) {
      case 'toss': case 'catch': if (e.side === 0) this.link.send({ k: e.type }); break;
      case 'whiff': if (e.side === 0) this.link.send({ k: 'miss', why: e.why }); break;
      case 'hit': if (e.side === 0) { this.link.send({ k: 'hit', ball: { ...m.ball }, shot: e.shot, grade: e.grade, charge: e.charge, stretch: e.stretch, rally: e.rally, more: false }); this.last = e; this.slow(); } break;
      case 'refined': if (e.side === 0 && this.last) { const l = this.last; this.link.send({ k: 'hit', ball: { ...m.ball }, shot: e.shot, grade: l.grade, charge: l.charge, stretch: l.stretch, rally: l.rally, more: true }); this.slow(); } break;
      // Only what was decided here: a ball that flew to this player.
      case 'let': if (m.hitter === 1) this.link.send({ k: 'let' }); break;
      case 'point': if (m.hitter === 1) { this.link.send({ k: 'point', mine: e.winner === 0, why: e.why }); this.link.send({ k: 'score', me: e.score[0], you: e.score[1] }); } break;
      default: break;
    }
  }
  private last: Extract<GameEvent, { type: 'hit' }> | null = null;

  /** Stretches the flight of the ball that has just left, by the time the answer will need. */
  private slow() { const m = this.m; m.away = 1; const inc = m.incoming[1], fly = inc ? Math.max(0.3, inc.t - m.t) : 0.9; m.away = clamp(fly / (fly + this.trip), 0.6, 1); }

  private hear(x: unknown) {
    const msg = read(x); if (!msg) return; this.heard = this.now();
    switch (msg.k) {
      case 'hi': this.onHello(msg); break;
      case 'ping': this.link.send({ k: 'pong', t: msg.t }); break;
      case 'pong': { const d = this.now() - msg.t; if (d >= 0 && d < 5) { this.trips.push(d); if (this.trips.length > 7) this.trips.shift(); this.trip = [...this.trips].sort((a, b) => a - b)[Math.floor(this.trips.length / 2)]!; } break; }
      case 'score': this.m.score[0] = msg.you; this.m.score[1] = msg.me; break;
      default: this.m.hears(msg);
    }
  }
}
