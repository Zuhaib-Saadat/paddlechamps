// One match: two players, one ball, the rules of table tennis. Draws nothing and makes no sound; it reports events.
// Both sides use the same few commands (move, wind, toss, swing, refine), whether they come from a thumb, the computer or a friend's phone.
import { copyBall, newBall, stepBall, type Ball, type Touch } from './ball.ts';
import { BALL, BODY, COURT, LEAD, REFINE, STEP, TABLE, facing, other, type Side } from './constants.ts';
import { flight, type Path, type Sample } from './flight.ts';
import { sideways } from './help.ts';
import { clamp, lerp, span } from './math.ts';
import {
  FRESH,
  HOLD,
  flourish,
  gradeOf,
  isStyle,
  planShot,
  strike,
  swipe,
  use,
  windows,
  type Grade,
  type Meeting,
  type ShotKind,
  type Stroke,
  type Style,
  type Used,
  type Windows,
} from './shots.ts';
import { chance, wrongShot } from './chance.ts';
import { launchServe, planServe, serveKind, type ServeKind } from './serve.ts';

/** What makes the game kinder for one side. */
export interface Help {
  /** How many metres the feet add by themselves to get to the ball. */
  feet: number;
  /** Multiplies the timing windows. */
  ease: number;
  /** How late this player's swipes arrive, because of the screen and the finger. */
  lag: number;
  /** Multiplies the speed of this player's shots. */
  tempo: number;
  /** This player has a thumb that can draw an S: whoever goes back for it meets a slow ball late and low, see DEEP. */
  style: boolean;
}
export const plainHelp = (o: Partial<Help> = {}): Help => ({ feet: 0, ease: 1, lag: 0, tempo: 1, style: false, ...o });

export interface Swing {
  at: number;
  contact: number;
  until: number;
  stroke: Stroke;
  w: Windows;
  e: number;
  shot: ShotKind;
  done: boolean;
  miss: 'early' | 'late' | 'reach' | null;
  /** The ball at contact, kept so that the rest of the swipe can still correct the shot. */
  from: Ball | null;
  meet: Meeting | null;
  hitAt: number;
  /** What this side had already made of height and spin before this shot. */
  used?: Readonly<Used>;
  /** A serve: was the ball thrown first, and which kind came of it. */
  thrown?: boolean;
  serve?: ServeKind;
}

/** A player in their OWN frame: x to their right, z away from the net. */
export interface Player {
  side: Side;
  hand: 1 | -1;
  x: number;
  z: number;
  vx: number;
  vz: number;
  wantX: number;
  wantZ: number;
  /** Metres the body is leaning in over the table at the moment, for a short ball. */
  over: number;
  winding: boolean;
  windAt: number;
  charge: number;
  /** How far the body has turned along with a thumb that is still drawing: 1 a full turn to the right (clockwise from above), -1 to the left. */
  twirl: number;
  /** Waits for the low ball: a computer opponent that has chosen it, or online a player whose phone says so. */
  low: boolean;
  /** Crouches for a jump smash: meets a ball that is high enough at the top of its bounce. */
  leap: boolean;
  /** Finished a shot for show long before the ball was there. Nothing can be done about this ball any more, except to stop it with the head. */
  dizzy: boolean;
  swing: Swing | null;
  help: Help;
}

/** The best moment to hit the ball that is on its way, in the receiver's own frame. */
export interface Incoming {
  t: number;
  x: number;
  y: number;
  z: number;
  speed: number;
  stretch: number;
  reach: boolean;
  high: boolean;
  /** A high ball: there is time to walk under it. */
  tall: boolean;
  /** Bounces up out of reach first: it is hit on its way down. */
  falls: boolean;
  bounceT: number;
  bounceX: number;
  bounceZ: number;
  /** It is met late, below the edge of the table. */
  low: boolean;
  /** Where and when that would be possible, as long as it still can be chosen. stand: how far from the net to be for it. */
  deep: { x: number; z: number; t: number; stand: number } | null;
  /** The top of the bounce, if that is high enough for a jump smash. */
  top: { x: number; y: number; z: number; t: number } | null;
  /** It is met there. */
  leap: boolean;
}

export type PointWhy = 'winner' | 'ace' | 'missed' | 'out' | 'net' | 'short' | 'bonk';
export type GameEvent =
  | { type: 'ready'; server: Side }
  | { type: 'toss'; side: Side }
  | { type: 'catch'; side: Side }
  | { type: 'swing'; side: Side; shot: ShotKind; charge: number }
  | {
      type: 'hit';
      side: Side;
      shot: ShotKind;
      /** Only known where the serve was hit. */
      serve?: ServeKind;
      grade: Grade;
      e: number;
      x: number;
      y: number;
      z: number;
      speed: number;
      top: number;
      bend: number;
      charge: number;
      stretch: number;
      rally: number;
    }
  /** The rest of the swipe has corrected the ball: it may even have become another kind of shot. */
  | { type: 'refined'; side: Side; shot: ShotKind; was: ShotKind; serve?: ServeKind }
  /** dizzy: a shot for show that came too early, and which way round it went. */
  | { type: 'whiff'; side: Side; why: 'early' | 'late' | 'reach'; dizzy?: { shot: Style; way: 1 | -1 } }
  /** The ball bounces off the head of somebody who is dizzy. The point follows at once. */
  | { type: 'bonk'; side: Side; x: number; y: number; z: number; speed: number }
  | { type: 'bounce'; side: Side; x: number; z: number; speed: number; top: number; bend: number }
  | { type: 'floor'; x: number; z: number; speed: number }
  | { type: 'net'; x: number; y: number; cord: boolean; speed: number }
  | { type: 'let' }
  /** Endless rally: the beaten opponent's ball goes up in the air, to be met by the next one at time t. */
  | { type: 'relay'; side: Side; t: number }
  /** The next opponent runs in. From here on `side` is somebody else. */
  | { type: 'enter'; side: Side }
  | { type: 'point'; winner: Side; why: PointWhy; rally: number; by: ShotKind | null; score: [number, number] }
  | { type: 'over'; winner: Side; score: [number, number] };

export type Phase = 'serve' | 'rally' | 'relay' | 'point' | 'over';

/** Seconds after a serve was hit in which the rest of the swipe still counts. */
const REFINE_SERVE = 0.1;
export const TOSS = { up: 2.3, y: 0.98, best: 0.7, z: 0.4, x: 0.05 } as const;
/** From this many seconds before contact on, the best moment no longer moves with the player's feet: whoever trusts the ring must be able to rely on it. */
export const LOCK = 0.34;
/** A ball that flies higher than this is a high one: nearly every lob, hardly any drive. */
const HIGH = 1.8;
/** A ball that bounces up higher than this is left to come down again. */
const FALLS = 1.62;
/** A high ball that comes down further back than this is better taken early. */
const FAR_BACK = 2.65;
/** The low ball, for the snake shot. A slow ball that has been in the air for so long can be left to drop to this height behind the table.
 *  It has to be met clearly further back than usual, and `far` is as far back as anybody reaches. */
const DEEP = { y: 0.6, slow: 3.1, air: 1.25, back: 0.25, near: 2.4, far: 3.6 } as const;
/** The top of the bounce, for the jump smash: as high as the arm reaches in a jump (a ball that goes higher is met on its way down), and not too far over the table or behind it. */
const TOP = { low: HOLD.smashY, high: 1.8, near: 0.7, far: 2.95 } as const;
/** Wanting to stand this close to the table means stepping in for a short ball; right at the table it means leaning in over it on purpose. */
export const LEAN_IN = 1.8,
  ON_PURPOSE = 1.63;
/** A dizzy head: how far in front of the feet it is, how high it can be to meet the ball, and how near is near enough. */
const HEAD = { front: 0.22, low: 0.66, high: 1.24, near: 0.34 } as const;
/** Seconds between the end of a point and the next serve. */
export const BREAK = 1.9;

/** The handover in the endless rally, in seconds after the winning shot: the ball rolls out, goes up, the next opponent runs in and plays it. */
export const RELAY = { up: 0.5, enter: 0.8, hit: 1.75, rest: 1.5 } as const;

export interface MatchOptions {
  /** Endless rally: whoever stands on side 1 is replaced when they lose a point, and the same ball is played on. */ relay?: boolean;
  first?: Side;
  to?: number;
  help?: [Partial<Help>, Partial<Help>];
  hands?: [1 | -1, 1 | -1];
  endless?: boolean;
  /** Always the same side serves. With `first` the other one may have the very first ball. */
  server?: Side;
}

/** So many points win a match, with two more than the other one. */
export const TO = 5;
export class Match {
  t = 0;
  phase: Phase = 'serve';
  score: [number, number] = [0, 0];
  server: Side;
  rally = 0;
  ball: Ball = newBall();
  path: Path | null = null;
  incoming: [Incoming | null, Incoming | null] = [null, null];
  players: [Player, Player];
  events: GameEvent[] = [];
  /** Who hit the ball last, and with what. */
  hitter: Side | null = null;
  lastShot: ShotKind | null = null;
  hitT = -9;
  /** The ball that was hit last had come from high up. */
  met = false;
  tossT: number | null = null;
  readyT = 0;
  readonly to: number;
  readonly endless: boolean;
  readonly relay: boolean;
  /** For lessons and the endless rally: this side always serves. */
  onlyServer: Side | null;
  /** Online: this side is played on another phone, or both are when somebody only watches. Its hits, and the fate of every ball that flies to it, are decided there. */
  remote: Side | 'both' | null = null;
  /** Online: the speed of a ball on its way to the other phone. Slowed a little, so that the answer is back when it arrives. */
  away = 1;
  /** Online: since when a ball that flew to the other phone is plainly dead, although their word on it is still on its way. -1: it lives. */
  goneT = -1;
  /** What each side has already made of height and spin in this rally. */
  used: [Readonly<Used>, Readonly<Used>] = [FRESH, FRESH];
  /** The coach of a lesson: height and spin never wear off, or a good pupil would wait in vain for the ball the lesson is about. */
  coach: Side | null = null;
  /** How much of a gift the ball in the air is, because it was the wrong shot: 0 not at all, up to 1. Only shown, it changes nothing. */
  weak = 0;
  private hops = 0;
  private bounced = 0;
  /** Which point of the path has been fixed as the best one, or -1. */
  private locked = -1;
  /** Which point of the path is the low ball, and where that is. 0: there is none, -1: not looked for yet. */
  private deep = -1;
  private deepAt: Incoming['deep'] = null;
  /** The same for the top of the bounce. */
  private high = -1;
  private serving = false;
  private servedOwn = false;
  private touchedNet = false;
  private pointT = 0;
  private spinIn: { top: number; side: number; speed: number } = { top: 0, side: 0, speed: 0 };
  private queued: Stroke | null = null;
  /** Where the ball will meet the head of whoever is dizzy, in their own frame. */
  private head: { t: number; x: number; z: number } | null = null;
  private pass: { vx: number; vy: number; vz: number; entered: boolean } | null = null;

  constructor(o: MatchOptions = {}) {
    this.onlyServer = o.server ?? null;
    this.server = o.first ?? o.server ?? 0;
    this.to = o.to ?? TO;
    this.relay = !!o.relay;
    this.endless = !!o.endless || this.relay;
    const make = (side: Side): Player => ({
      side,
      hand: o.hands?.[side] ?? 1,
      x: 0,
      z: COURT.zReady,
      vx: 0,
      vz: 0,
      wantX: 0,
      wantZ: COURT.zReady,
      over: 0,
      winding: false,
      windAt: 0,
      charge: 0,
      twirl: 0,
      low: false,
      leap: false,
      dizzy: false,
      swing: null,
      help: plainHelp(o.help?.[side]),
    });
    this.players = [make(0), make(1)];
    this.holdBall();
    this.emit({ type: 'ready', server: this.server });
  }

  private emit(e: GameEvent) {
    this.events.push(e);
  }
  /** Hands over everything that has happened since the last call. */
  drain(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
  get receiver(): Side | null {
    return this.phase === 'rally' && this.hitter !== null ? other(this.hitter) : null;
  }
  /** Long rallies get faster and faster: 0 for the first shots, 1 from about the 21st on. */
  get heat() {
    return this.phase === 'rally' ? clamp((this.rally - 5) / 16) : 0;
  }
  get gamePoint(): Side | null {
    if (this.endless || this.phase === 'over') return null;
    for (const s of [0, 1] as const) if (this.score[s] >= this.to - 1 && this.score[s] > this.score[other(s)]) return s;
    return null;
  }

  // ---- commands -------------------------------------------------------------------------------------------------

  /** Where this player wants to stand, in metres in their own frame. */
  move(side: Side, x: number, z: number) {
    const p = this.players[side];
    p.wantX = clamp(x, -COURT.x, COURT.x);
    p.wantZ = clamp(z, COURT.zNear, this.incoming[side]?.deep ? COURT.zDeep : COURT.zFar);
  }

  /** Starts to wind up for a power shot. leap: crouches for a jump smash. */
  wind(side: Side, at = this.t, leap = false) {
    const p = this.players[side];
    if (p.winding || p.dizzy || (p.swing && this.t < p.swing.until)) return;
    p.winding = true;
    p.leap = leap;
    p.windAt = at;
    p.charge = 0;
  }
  unwind(side: Side) {
    const p = this.players[side];
    p.winding = p.leap = false;
    p.charge = p.twirl = 0;
  }
  /** Lets a slow ball drop below the table, for a snake. False if this one cannot be met there. (Whoever has a thumb says so with their feet, see goesBack.) */
  stoop(side: Side): boolean {
    const p = this.players[side];
    if (this.receiver !== side || this.locked >= 0) return false;
    p.low = true;
    this.deep = -1;
    this.expect();
    return (p.low = !!this.incoming[side]?.low);
  }

  /** The thumb is drawing a bend: the body turns with it. In whole turns, + to the right. */
  twirl(side: Side, turn: number) {
    const p = this.players[side];
    if (this.phase === 'rally' && !p.dizzy && !(p.swing && this.t < p.swing.until))
      p.twirl = Math.sign(turn) * clamp((Math.abs(turn) - 0.11) / 0.89);
  }

  /** Would this stroke come too early to touch the ball, or is the ball still flying to the other side? Then there is time to see what else becomes of it. */
  early(side: Side, stroke: Stroke, at = this.t): boolean {
    const { swing: sw, dizzy } = this.players[side];
    if (this.phase !== 'rally' || dizzy || (sw && this.t < sw.until)) return false;
    if (this.receiver !== side) return this.goneT < 0;
    const late = this.late(side, stroke, at);
    return late !== null && late < -1;
  }
  /** How far off this stroke would be, in parts of what still touches the ball: beyond -1 too early, beyond 1 too late. Null: there is nothing to hit. */
  late(side: Side, stroke: Stroke, at = this.t): number | null {
    const p = this.players[side],
      inc = this.receiver === side ? this.incoming[side] : null;
    if (!inc || p.dizzy || (p.swing && this.t < p.swing.until)) return null;
    return (at + LEAD - p.help.lag - inc.t) / windows(stroke, inc.stretch, p.help.ease).ok;
  }

  /** Throws the ball up for a serve. */
  toss(side: Side): boolean {
    if (this.phase !== 'serve' || side !== this.server || this.tossT !== null || this.t < this.readyT) return false;
    this.tossT = this.t;
    this.queued = null;
    this.emit({ type: 'toss', side });
    return true;
  }

  /**
   * Swings the racket. `at` is when the player really did it, which can be a moment ago.
   * What comes of it is decided here and now by the timing; the racket reaches the ball a little later.
   */
  swing(side: Side, stroke: Stroke, at = this.t): boolean {
    const p = this.players[side];
    p.winding = false;
    p.twirl = 0;
    if (this.phase === 'serve' && side === this.server) return this.serveSwing(p, stroke, at);
    if (p.dizzy || (p.swing && this.t < p.swing.until)) {
      p.charge = 0;
      return false;
    }
    const inc = this.phase === 'rally' && this.receiver === side ? this.incoming[side] : null;
    p.leap = stroke.kind === 'jump' && !!inc?.leap;
    // A ball that stays too low for a jump is hit hard from the floor.
    if (stroke.kind === 'jump' && !p.leap) stroke = swipe({ aim: stroke.aim, pace: stroke.pace, charge: stroke.charge });
    const show = isStyle(stroke.kind) ? ({ shot: stroke.kind, way: stroke.aim < 0 ? -1 : 1 } as const) : null;
    // The snake needs the low ball. With any other one an S is an ordinary curve.
    if (stroke.kind === 'snake' && !inc?.low) stroke = swipe({ aim: stroke.aim * 0.35, pace: 0.45, curve: stroke.aim * 0.85 });
    const charged = stroke.charge >= HOLD.counts && !p.leap;
    const w = windows(stroke, inc?.stretch ?? 0, p.help.ease);
    const e = inc ? at + LEAD - p.help.lag - inc.t : 0;
    const miss = !inc ? 'early' : Math.abs(e) > w.ok ? (e < 0 ? 'early' : 'late') : null;
    // Too early: the racket waits a little and reaches out to meet the ball. Too late: it goes straight for it.
    const contact = miss || !inc ? at + LEAD : Math.max(at + 0.02, inc.t + Math.min(0, e) * 0.55);
    const meet = inc ? this.meeting(p, inc.x, inc.y, inc.z) : null;
    const shot = meet
      ? planShot(stroke, meet, inc!.x).kind
      : isStyle(stroke.kind)
        ? stroke.kind
        : stroke.kind === 'tap'
          ? 'block'
          : charged
            ? 'power'
            : stroke.up
              ? 'drive'
              : 'chop';
    p.swing = {
      at,
      contact,
      until: contact + (charged ? 0.5 : isStyle(shot) ? 0.42 : 0.28),
      stroke,
      w,
      e,
      shot,
      done: false,
      miss,
      from: null,
      meet: null,
      hitAt: 0,
    };
    p.charge = 0;
    // Showing off has its price: with an ordinary swipe there may be time for another one, but not after a whole turn.
    if (show && inc && miss === 'early') {
      p.dizzy = true;
      this.dazed = show;
      this.findHead();
    }
    this.emit({ type: 'swing', side, shot, charge: stroke.charge });
    return true;
  }

  /** The swipe went on after the ball was hit: where it goes, how fast and how it bends may still change for a moment. */
  refine(side: Side, stroke: Stroke) {
    const sw = this.players[side].swing;
    if (!sw || (sw.stroke.kind !== 'swipe' && sw.stroke.kind !== 'jump') || sw.miss) return;
    const next: Stroke =
      sw.stroke.kind === 'jump'
        ? { ...sw.stroke, aim: stroke.aim }
        : { ...stroke, kind: 'swipe', up: sw.stroke.up, charge: sw.stroke.charge };
    const change = Math.abs(next.aim - sw.stroke.aim) + Math.abs(next.curve - sw.stroke.curve) + 0.5 * Math.abs(next.pace - sw.stroke.pace);
    if (change < 0.05) return;
    sw.stroke = next;
    if (this.queued) this.queued = next;
    if (sw.thrown) return this.refineServe(side, sw);
    if (
      !sw.done ||
      !sw.from ||
      !sw.meet ||
      this.hitter !== side ||
      this.phase !== 'rally' ||
      this.t - sw.hitAt > REFINE ||
      this.bounced ||
      this.serving
    )
      return;
    const b = copyBall(sw.from, newBall());
    const was = this.lastShot!,
      { plan, top, side: bend } = this.launch(b, side, sw);
    for (let i = Math.round((this.t - sw.hitAt) / STEP); i > 0; i--) if (stepBall(b, STEP)) return;
    copyBall(b, this.ball);
    this.lastShot = sw.shot = plan.kind;
    this.feel(top, bend);
    this.look();
    this.judge(gradeOf(sw.e, sw.w), sw.meet.stretch, sw.meet.speed);
    this.emit({ type: 'refined', side, shot: plan.kind, was });
  }

  /** The same for a serve. A bend takes longer to draw than the racket needs, so there is a little more time, but only until the ball touches the table. */
  private refineServe(side: Side, sw: Swing) {
    if (!sw.done || !sw.from || this.hitter !== side || this.phase !== 'rally' || this.t - sw.hitAt > REFINE_SERVE) return;
    if (!this.serving || this.servedOwn) return;
    const b = newBall();
    this.launchServe(b, this.players[side], sw);
    for (let i = Math.round((this.t - sw.hitAt) / STEP); i > 0; i--) if (stepBall(b, STEP)) return;
    copyBall(b, this.ball);
    this.feel(b.top, b.side);
    this.look();
    this.emit({ type: 'refined', side, shot: 'serve', was: 'serve', serve: sw.serve! });
  }

  /** For the network and for lessons: puts the ball in the air just as if `side` had hit it. */
  place(side: Side, ball: Ball, shot: ShotKind, spin = { top: ball.top, side: ball.side }) {
    copyBall(ball, this.ball);
    this.phase = 'rally';
    this.serving = false;
    this.servedOwn = true;
    this.tossT = null;
    this.after(side, shot, spin);
  }

  // ---- one step of time ------------------------------------------------------------------------------------------

  step() {
    this.t += STEP;
    for (const p of this.players) this.walk(p);
    if (this.phase === 'serve') this.stepServe();
    else if (this.phase === 'relay') this.stepRelay();
    else {
      for (const p of this.players) this.stepSwing(p);
      const touch = stepBall(this.ball, this.elsewhere ? STEP * this.away : STEP);
      if (touch) this.touched(touch);
      if (this.phase === 'rally' && this.head && this.t >= this.head.t) this.bonk();
      if (this.phase === 'rally') this.expect();
    }
    if (this.phase === 'point' && this.t >= this.pointT + this.rest) this.nextServe();
  }

  private get rest() {
    return this.relay ? RELAY.rest : BREAK;
  }
  /** The ball flies to somebody on another phone. */
  private get elsewhere() {
    const r = this.receiver;
    return r !== null && this.far(r);
  }
  private far(side: Side) {
    return this.remote === 'both' || this.remote === side;
  }

  /** Runs legs and winds up. A small push of help brings the feet the last bit to the ball. */
  private walk(p: Player) {
    if (p.winding) p.charge = clamp((this.t - p.windAt) / 0.62);
    let x = p.wantX,
      z = p.wantZ;
    const inc = this.incoming[p.side];
    if (this.phase === 'serve' && p.side === this.server) {
      x *= 0.6;
      z = COURT.zReady;
    } else if (inc && p.help.feet > 0 && this.t - this.hitT > 0.1 && !p.swing?.done) {
      const h = p.help.feet,
        a = inc.x - p.hand * BODY.fore,
        b = inc.x + p.hand * BODY.back;
      const best = Math.abs(a - x) <= Math.abs(b - x) + 0.12 ? a : b;
      x += clamp(best - x, -sideways(h), sideways(h));
      z += clamp(inc.z + BODY.front - z, -h * 0.8, inc.falls || inc.low || inc.leap ? Math.max(0.7, h) : h * 0.4); // a high ball leaves time to walk back under it
    }
    if (this.head && this.receiver === p.side) {
      x = this.head.x;
      z = this.head.z + HEAD.front;
    } // staggers right into its way
    x = clamp(x, -COURT.x, COURT.x);
    z = clamp(z, COURT.zNear, inc?.low ? COURT.zDeep : COURT.zFar);
    // A ball that stays short: whoever steps in also leans in over the table. The feet's help does half of it by itself.
    const lean =
      inc && !p.swing?.done
        ? Math.min(
            clamp(COURT.zNear - BODY.front - inc.z, 0, BODY.over),
            p.wantZ <= LEAN_IN || p.help.feet > 0.7 ? BODY.over : p.help.feet > 0 ? BODY.over / 2 : 0,
          ) * span(p.z, COURT.zNear + 0.4, COURT.zNear + 0.1)
        : p.swing && this.t < p.swing.until
          ? p.over
          : 0;
    p.over += clamp(lean - p.over, -2.6 * STEP, 3.4 * STEP);
    const slow = p.winding ? BODY.chargeSlow : p.swing && this.t < p.swing.until ? BODY.swingSlow : p.twirl ? BODY.twirlSlow : 1;
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.sqrt(dx * dx + dz * dz);
    // As fast as it can still brake in time, so that it arrives without overshooting.
    const v = d < 1e-4 ? 0 : Math.min(this.legs(p) * slow, d * BODY.follow, Math.sqrt(1.3 * BODY.accel * d)) / d;
    const ax = dx * v - p.vx,
      az = dz * v - p.vz,
      a = Math.sqrt(ax * ax + az * az),
      most = BODY.accel * STEP,
      k = a > most ? most / a : 1;
    p.vx += ax * k;
    p.vz += az * k;
    p.x += p.vx * STEP;
    p.z += p.vz * STEP;
    if (p.z < COURT.zNear) {
      p.z = COURT.zNear;
      p.vz = Math.max(0, p.vz);
    }
  }
  legsOf: [number, number] = [BODY.speed, BODY.speed];
  private legs(p: Player) {
    return this.phase === 'relay' ? BODY.speed : this.legsOf[p.side];
  }

  // ---- hitting ---------------------------------------------------------------------------------------------------

  private stepSwing(p: Player) {
    const sw = p.swing;
    if (!sw || sw.done || this.t < sw.contact) return;
    sw.done = true;
    if (this.far(p.side)) return;
    const inc = this.incoming[p.side];
    if (this.phase !== 'rally' || this.receiver !== p.side || !inc) return;
    const f = facing(p.side),
      bx = this.ball.x * f,
      bz = this.ball.z * f;
    const away = Math.max(
      Math.abs(bx - p.x) - BODY.reach,
      Math.abs(bz - (p.z - BODY.front)) - BODY.lunge - (bz < p.z - BODY.front ? p.over : 0),
    );
    const miss = sw.miss ?? (away > 0.14 || !this.bounced || this.ball.y < (inc.low ? 0.07 : 0.3) ? 'reach' : null);
    if (miss) {
      sw.miss = miss;
      this.emit({ type: 'whiff', side: p.side, why: miss, ...(p.dizzy && this.dazed ? { dizzy: this.dazed } : {}) });
      return;
    }
    sw.from = this.own(p.side, this.ball);
    sw.meet = this.meeting(p, bx, this.ball.y, bz);
    sw.hitAt = this.t;
    this.met = inc.tall;
    const r = this.launch(this.ball, p.side, sw);
    this.rally++;
    this.emit({
      type: 'hit',
      side: p.side,
      shot: r.plan.kind,
      grade: r.grade,
      e: sw.e,
      x: sw.from.x * f,
      y: sw.from.y,
      z: sw.from.z * f,
      speed: Math.sqrt(r.vx ** 2 + r.vz ** 2),
      top: r.top,
      bend: r.side,
      charge: sw.stroke.charge,
      stretch: sw.meet.stretch,
      rally: this.rally,
    });
    sw.shot = r.plan.kind;
    this.after(p.side, r.plan.kind, { top: r.top, side: r.side });
    this.judge(r.grade, sw.meet.stretch, sw.meet.speed);
  }

  private dazed: { shot: Style; way: 1 | -1 } | null = null;
  /** Where the ball comes past at the height of a head, behind the table and before it touches anything again. */
  private findHead() {
    this.head = null;
    const r = this.receiver;
    if (r === null || !this.path || !this.players[r].dizzy || this.far(r)) return;
    const { samples, touches } = this.path,
      f = facing(r),
      n = touches.findIndex(t => t.touch.kind === 'table' && t.touch.side === r);
    if (n < 0) return;
    for (let i = touches[n]!.i + 2; i < (touches[n + 1]?.i ?? samples.length); i++) {
      const s = samples[i]!;
      if (s.t > this.t + 0.05 && s.z * f >= COURT.zNear - HEAD.front && s.y >= HEAD.low && s.y <= HEAD.high) {
        this.head = { t: s.t, x: s.x * f, z: s.z * f };
        return;
      }
    }
  }
  private bonk() {
    const r = this.receiver!,
      p = this.players[r],
      f = facing(r),
      b = this.ball;
    this.head = null;
    if (Math.abs(b.x * f - p.x) > HEAD.near || Math.abs(b.z * f - (p.z - HEAD.front)) > HEAD.near) return; // it flies past
    this.bounceOff(r);
    this.point(other(r), 'bonk');
  }
  /** Up in the air and a little back to the table, slowly enough for everybody to see it. */
  private bounceOff(side: Side) {
    const b = this.ball,
      p = this.players[side],
      f = facing(side),
      speed = Math.sqrt(b.vx ** 2 + b.vz ** 2);
    this.emit({ type: 'bonk', side, x: b.x, y: b.y, z: b.z, speed });
    Object.assign(b, { vx: clamp(b.x - p.x * f, -0.3, 0.3) * 1.6, vy: 2.7, vz: -0.55 * f, top: 0, side: 0 });
  }

  /** Launches from sw.from into `ball` (world frame). */
  private launch(ball: Ball, side: Side, sw: Swing) {
    const f = facing(side),
      from = sw.from!,
      r = strike(
        from,
        sw.stroke,
        sw.meet!,
        sw.e,
        sw.w,
        this.players[side].help.tempo * (1 + 0.36 * this.heat),
        (sw.used ??= this.used[side]),
      );
    this.used[side] = side === this.coach ? FRESH : use(sw.used, r.plan.kind, r.peak);
    ball.x = from.x * f;
    ball.y = from.y;
    ball.z = from.z * f;
    ball.vx = r.vx * f;
    ball.vy = r.vy;
    ball.vz = r.vz * f;
    ball.top = r.top;
    ball.side = r.side;
    return r;
  }

  private own(side: Side, b: Ball): Ball {
    const f = facing(side);
    return { ...b, x: b.x * f, z: b.z * f, vx: b.vx * f, vz: b.vz * f };
  }

  private meeting(p: Player, x: number, y: number, z: number): Meeting {
    const dx = x - p.x;
    return {
      y,
      z,
      speed: this.spinIn.speed,
      top: this.spinIn.top,
      side: this.spinIn.side,
      stretch: span(Math.abs(dx), BODY.comfy, BODY.reach),
      across: dx >= 0 ? 1 : -1,
    };
  }

  /** What the reply will have to deal with. */
  private feel(top: number, side: number) {
    this.spinIn = { top: clamp(top, -1, 1), side: clamp(side, -1, 1), speed: Math.sqrt(this.ball.vx ** 2 + this.ball.vz ** 2) };
  }
  /** What the ball in the air is worth to whoever gets it, seen from where they stand now. */
  chanceOf(side: Side): number {
    const inc = this.incoming[side];
    return inc
      ? chance({
          y: inc.y,
          speed: inc.speed,
          time: inc.t - this.t,
          far: Math.abs(inc.x - this.players[side].x),
          top: this.spinIn.top,
          side: Math.abs(this.spinIn.side),
        })
      : 0;
  }
  /** How fast the ball came that was answered with the one in the air. */
  private before = 0;
  private judge(grade: Grade, stretch: number, before: number) {
    this.before = before;
    const r = this.receiver;
    this.weak = r === null || !this.lastShot ? 0 : wrongShot(this.chanceOf(r), this.lastShot, grade, stretch, before);
  }
  private after(side: Side, shot: ShotKind, spin: { top: number; side: number }) {
    this.hitter = side;
    this.lastShot = shot;
    this.hitT = this.t;
    this.bounced = this.hops = 0;
    this.goneT = -1;
    this.touchedNet = false;
    this.weak = 0;
    this.feel(spin.top, spin.side);
    this.incoming = [null, null];
    this.players[side].twirl = 0;
    this.players[side].leap = this.players[other(side)].low = false;
    this.players[0].dizzy = this.players[1].dizzy = false;
    this.look();
  }
  private look() {
    this.locked = this.deep = this.high = -1;
    this.path = flight(this.ball, this.t);
    this.pathServe = this.serving && !this.servedOwn;
    this.findHead();
    this.expect();
  }
  /** The path starts with a serve, so the server's own half comes first on it. */
  private pathServe = false;

  /** Finds the best moment for the receiver to hit the ball, from where they are standing now. */
  private expect() {
    const r = this.receiver;
    if (r === null || !this.path) return;
    const p = this.players[r],
      f = facing(r),
      { samples, touches } = this.path;
    let k = 0;
    if (this.pathServe && touches[0]?.touch.kind === 'table' && touches[0].touch.side !== r) k++;
    while (touches[k]?.touch.kind === 'net') k++;
    const first = touches[k];
    if (!first || first.touch.kind !== 'table' || first.touch.side !== r) {
      this.incoming[r] = null;
      return;
    }
    const end = touches[k + 1]?.i ?? samples.length,
      front = p.z - BODY.front - (p.wantZ <= ON_PURPOSE && Math.abs(first.touch.z) < BODY.short ? BODY.over : 0);
    const down = this.falling(first.i + 4, end, f),
      falls = down > 0;
    let crest = 0;
    for (let i = 0; i < first.i; i++) crest = Math.max(crest, samples[i]!.y);
    let best = Infinity,
      at = this.locked >= first.i + 4 && this.locked < end ? this.locked : -1;
    const fixed = at >= 0;
    if (!fixed)
      for (let i = falls ? down : first.i + 4; i < end; i++) {
        const s = samples[i]!,
          z = s.z * f;
        const low = s.y < 0.84 ? (0.84 - s.y) * 2.2 : 0;
        const cost = Math.abs(z - front) + low + (falls ? Math.abs(s.y - 1.4) * 0.2 : 0) + (s.y > 1.5 ? (s.y - 1.5) * 1.1 : 0);
        if (cost < best) {
          best = cost;
          at = i;
        }
      }
    if (at < 0) {
      this.incoming[r] = null;
      return;
    }
    // Later and lower, for whoever goes back for it. Once the usual moment would be fixed, that choice is fixed as well.
    const usual = samples[at]!.t,
      here = falls ? samples[down]!.z * f + BODY.front : COURT.zReady;
    if (this.deep < 0) {
      this.deep = p.help.style || p.low || this.far(r) ? this.drop(first.i + 4, end, f, here) : 0;
      const d = samples[this.deep]!;
      this.deepAt = this.deep ? { x: d.x * f, z: d.z * f, t: d.t, stand: Math.min(COURT.zDeep, d.z * f + BODY.front) } : null;
    }
    const deep = this.deep;
    if (deep && at !== deep && (p.low || (this.far(r) ? false : !fixed && this.goesBack(p, samples[deep]!, here, f)))) at = deep;
    const s = samples[at]!,
      x = s.x * f,
      z = s.z * f;
    if (Math.min(usual, s.t) - this.t < LOCK) this.locked = at;
    if (this.high < 0) this.high = this.peak(first.i + 4, end, f);
    const h = samples[this.high]!,
      top = this.high ? { x: h.x * f, y: h.y, z: h.z * f, t: h.t } : null;
    const dx = Math.abs(x - p.x),
      dz = z - (p.z - BODY.front);
    this.incoming[r] = {
      t: this.far(r) ? this.hitT + (s.t - this.hitT) / this.away : s.t,
      x,
      y: s.y,
      z,
      speed: Math.sqrt(s.vx ** 2 + s.vz ** 2),
      stretch: span(dx, BODY.comfy, BODY.reach),
      reach: dx <= BODY.reach && dz >= -BODY.lunge - p.over && dz <= BODY.lunge && s.y <= BODY.jump && s.y >= 0.45,
      high: s.y >= HOLD.smashY,
      tall: falls || crest > HIGH,
      falls,
      bounceT: first.t,
      bounceX: first.touch.x * f,
      bounceZ: first.touch.z * f,
      low: !!deep && at === deep,
      deep: at === deep || (this.locked < 0 && !(p.swing && this.t < p.swing.until)) ? this.deepAt : null,
      top,
      leap: false,
    };
    // Crouching for a jump, it is the top of the bounce that counts. The moment of the ring stays where it is, for whoever lets go again.
    if (top && p.leap) {
      const o = this.incoming[r]!,
        dx = Math.abs(top.x - p.x),
        dz = top.z - (p.z - BODY.front);
      Object.assign(o, top, {
        t: this.far(r) ? this.hitT + (top.t - this.hitT) / this.away : top.t,
        speed: Math.sqrt(h.vx ** 2 + h.vz ** 2),
        stretch: span(dx, BODY.comfy, BODY.reach),
        reach: dx <= BODY.reach && dz >= -BODY.lunge - p.over && dz <= BODY.lunge,
        high: true,
        low: false,
        deep: null,
        leap: true,
      });
    }
  }

  /** Where the ball is highest after its bounce, or comes down into reach again. 0 if it stays too low, or is too far away there. */
  private peak(from: number, end: number, f: number): number {
    const l = this.path!.samples;
    let k = from;
    for (let i = from; i < end; i++) if (l[i]!.y > l[k]!.y) k = i;
    while (k < end && l[k]!.y > TOP.high) k++;
    const s = l[k];
    return k < end && s && s.y >= TOP.low && s.z * f >= TOP.near && s.z * f <= TOP.far ? k : 0;
  }

  /** Where on its path a slow ball has dropped below the table, far enough behind the usual place (`here`) that nobody ends up there by chance. 0 if nowhere. */
  private drop(from: number, end: number, f: number, here: number): number {
    const l = this.path!.samples;
    for (let i = from; i < end; i++) {
      const s = l[i]!;
      if (s.vy >= 0 || s.y > DEEP.y) continue;
      const z = s.z * f;
      return s.t - this.hitT >= DEEP.air &&
        Math.sqrt(s.vx ** 2 + s.vz ** 2) < DEEP.slow &&
        z <= DEEP.far &&
        Math.min(COURT.zDeep, z + BODY.front) >= Math.max(DEEP.near, here + DEEP.back)
        ? i
        : 0;
    }
    return 0;
  }
  /** Does this player go back for the low ball? It is enough to want to stand there. Whoever has chosen it has to come forward clearly to change that, or the
   *  ring would flicker between the two places in an unsteady hand. */
  private goesBack(p: Player, low: Sample, here: number, f: number): boolean {
    const was = !!this.incoming[p.side]?.low;
    return (
      !(p.swing && this.t < p.swing.until) &&
      p.wantZ >= Math.max(DEEP.near - (was ? 0.15 : 0), lerp(here, Math.min(COURT.zDeep, low.z * f + BODY.front), was ? 0.4 : 0.6))
    );
  }

  /** A ball that bounces up out of reach is hit on its way down, never in the instant when it shoots past: that gives time to look, to run and to swing.
   *  Returns from which point of the path on, or 0 if it is an ordinary ball (or comes down too far away). */
  private falling(from: number, end: number, f: number): number {
    const l = this.path!.samples;
    let top = from;
    for (let i = from; i < end; i++) if (l[i]!.y > l[top]!.y) top = i;
    if (l[top]!.y <= FALLS) return 0;
    for (let i = top; i < end; i++)
      if (l[i]!.y <= 1.55) {
        const z = l[i]!.z * f;
        return z > 0.45 && z < FAR_BACK ? i : 0;
      }
    return 0;
  }

  // ---- serving ---------------------------------------------------------------------------------------------------

  /** Where the ball rests in the free hand before a serve, in the server's own frame. */
  private hold(p: Player) {
    return { x: p.x - p.hand * TOSS.x, z: p.z - TOSS.z };
  }
  private holdBall() {
    const p = this.players[this.server],
      f = facing(this.server),
      h = this.hold(p),
      b = this.ball;
    const up = this.tossT === null ? 0 : this.t - this.tossT;
    b.x = h.x * f;
    b.z = h.z * f;
    b.y = TOSS.y + TOSS.up * up - (BALL.g / 2) * up * up;
    b.vx = b.vz = 0;
    b.vy = this.tossT === null ? 0 : TOSS.up - BALL.g * up;
    b.top = b.side = 0;
  }

  private serveSwing(p: Player, stroke: Stroke, at: number): boolean {
    if (this.t < this.readyT || (p.swing && !p.swing.done)) return false;
    // A plain quick swipe is a perfectly fine serve: the ball is thrown up and hit by itself.
    const quick = this.tossT === null || at - this.tossT < 0.24;
    if (this.tossT === null) this.toss(p.side);
    const best = this.tossT! + TOSS.best,
      k = p.help.ease,
      w = { perfect: 0.05 * k, good: 0.13 * k, ok: 0.3 * k };
    const e = quick ? w.good * 0.8 : at + LEAD - p.help.lag - best;
    const contact = quick ? best : Math.max(at + 0.02, best + clamp(e, -0.12, 0));
    p.swing = {
      at: quick ? best - LEAD : at,
      contact,
      until: contact + 0.3,
      stroke,
      w,
      e,
      shot: 'serve',
      thrown: !quick,
      done: false,
      miss: null,
      from: null,
      meet: null,
      hitAt: 0,
    };
    this.queued = quick ? stroke : null;
    if (!quick) this.emit({ type: 'swing', side: p.side, shot: 'serve', charge: 0 });
    return true;
  }

  private stepServe() {
    const p = this.players[this.server],
      sw = p.swing;
    this.holdBall();
    if (this.tossT === null || this.far(this.server)) return;
    if (this.queued && this.t >= this.tossT + TOSS.best - LEAD) {
      this.emit({ type: 'swing', side: p.side, shot: 'serve', charge: 0 });
      this.queued = null;
    }
    if (sw && !sw.done && this.t >= sw.contact) return this.serve(p, sw);
    // Nobody hit it: it is caught again. No harm done.
    if (this.t - this.tossT > 0.82) {
      this.tossT = null;
      this.readyT = this.t + 0.25;
      this.emit({ type: 'catch', side: p.side });
    }
  }

  private serve(p: Player, sw: Swing) {
    sw.done = true;
    sw.hitAt = this.t;
    // Always struck at the same height, or a late serve, hit lower, would come out faster than a good one.
    sw.from = { ...this.own(p.side, this.ball), y: 1.07 };
    const a = Math.abs(sw.e),
      grade: Grade = a <= sw.w.perfect ? 'perfect' : a <= sw.w.good ? 'good' : sw.e < 0 ? 'early' : 'late';
    this.launchServe(this.ball, p, sw);
    const b = this.ball;
    this.phase = 'rally';
    this.serving = true;
    this.servedOwn = false;
    this.tossT = null;
    this.queued = null;
    this.rally = 1;
    this.emit({
      type: 'hit',
      side: p.side,
      shot: 'serve',
      serve: sw.serve!,
      grade,
      e: sw.e,
      x: b.x,
      y: b.y,
      z: b.z,
      speed: Math.sqrt(b.vx ** 2 + b.vz ** 2),
      top: b.top,
      bend: b.side,
      charge: 0,
      stretch: 0,
      rally: 1,
    });
    this.after(p.side, 'serve', { top: b.top, side: b.side });
  }
  /** Launches from sw.from into `ball` (world frame). */
  private launchServe(ball: Ball, p: Player, sw: Swing) {
    const a = Math.abs(sw.e),
      weak = a > sw.w.good ? clamp((a - sw.w.good) / 0.2, 0.3, 1) : 0,
      f = facing(p.side),
      from = sw.from!;
    sw.serve = serveKind(sw.stroke, !!sw.thrown);
    const o = planServe(sw.serve, sw.stroke, weak, a <= sw.w.perfect ? 1 : 0, p.help.tempo),
      L = launchServe(from, o);
    Object.assign(ball, { x: from.x * f, y: from.y, z: from.z * f, vx: L.vx * f, vy: L.vy, vz: L.vz * f, top: o.top, side: o.side });
  }

  // ---- the handover ----------------------------------------------------------------------------------------------

  /** The rally never stops: the winning ball bounces on, goes up in a high arc, and the next opponent, just running in, plays it back. */
  private stepRelay() {
    const since = this.t - this.pointT,
      b = this.ball,
      p = this.players[1],
      hitT = this.pointT + RELAY.hit;
    if (!this.pass) {
      const touch = stepBall(b, STEP);
      if (touch) this.touched(touch);
      if (since < RELAY.up) return;
      const time = RELAY.hit - since,
        x = clamp(b.x * 0.4, -0.45, 0.45),
        y = 1.05,
        z = -(COURT.zReady - BODY.front);
      this.pass = { vx: (x - b.x) / time, vy: (y - b.y) / time + (BALL.g * time) / 2, vz: (z - b.z) / time, entered: false };
      b.top = b.side = 0;
      this.incoming[1] = {
        t: hitT,
        x: -x,
        y,
        z: -z,
        speed: 3,
        stretch: 0,
        reach: true,
        high: false,
        tall: false,
        falls: false,
        bounceT: this.t,
        bounceX: -x,
        bounceZ: -z,
        low: false,
        deep: null,
        top: null,
        leap: false,
      };
      this.emit({ type: 'relay', side: 1, t: hitT });
    }
    const go = this.pass;
    b.x += go.vx * STEP;
    b.y += go.vy * STEP - (BALL.g / 2) * STEP * STEP;
    b.z += go.vz * STEP;
    go.vy -= BALL.g * STEP;
    b.vx = go.vx;
    b.vy = go.vy;
    b.vz = go.vz;
    const inc = this.incoming[1]!;
    if (!go.entered && since >= RELAY.enter) {
      go.entered = true;
      Object.assign(p, { x: b.x > 0 ? 1.35 : -1.35, z: COURT.zFar, vx: 0, vz: 0, swing: null, winding: false, charge: 0 });
      this.emit({ type: 'enter', side: 1 });
    }
    if (!go.entered) return;
    this.move(1, inc.x - p.hand * BODY.fore, inc.z + BODY.front);
    if (!p.swing && this.t >= hitT - LEAD) {
      // A friendly first ball, to where you stand.
      const stroke: Stroke = {
          kind: 'swipe',
          aim: clamp(this.players[0].x / -TABLE.halfW, -0.6, 0.6),
          up: true,
          pace: 0.3,
          curve: 0,
          charge: 0,
        },
        w = windows(stroke, 0, 1);
      p.swing = {
        at: this.t,
        contact: hitT,
        until: hitT + 0.28,
        stroke,
        w,
        e: w.perfect * 1.05,
        shot: 'drive',
        done: false,
        miss: null,
        from: null,
        meet: null,
        hitAt: 0,
      };
      this.emit({ type: 'swing', side: 1, shot: 'drive', charge: 0 });
    }
    if (this.t < hitT) return;
    const sw = p.swing!;
    sw.done = true;
    sw.hitAt = this.t;
    sw.from = this.own(1, b);
    sw.meet = { y: b.y, z: sw.from.z, speed: 3, top: 0, side: 0, stretch: 0, across: 1 };
    this.pass = null;
    this.phase = 'rally';
    this.serving = false;
    this.servedOwn = true;
    this.rally = 1;
    const r = this.launch(b, 1, sw);
    this.emit({
      type: 'hit',
      side: 1,
      shot: r.plan.kind,
      grade: r.grade,
      e: sw.e,
      x: b.x,
      y: b.y,
      z: b.z,
      speed: Math.sqrt(r.vx ** 2 + r.vz ** 2),
      top: r.top,
      bend: r.side,
      charge: 0,
      stretch: 0,
      rally: 1,
    });
    this.after(1, r.plan.kind, { top: r.top, side: r.side });
  }

  // ---- the rules -------------------------------------------------------------------------------------------------

  private touched(touch: Touch) {
    const b = this.ball;
    if (touch.kind === 'table')
      this.emit({ type: 'bounce', side: touch.side, x: touch.x, z: touch.z, speed: touch.speed, top: b.top, bend: b.side });
    else if (touch.kind === 'floor') this.emit({ type: 'floor', x: touch.x, z: touch.z, speed: touch.speed });
    else this.emit({ type: 'net', x: touch.x, y: touch.y, cord: touch.cord, speed: touch.speed });
    if (this.phase !== 'rally' || this.hitter === null) return;
    const h = this.hitter,
      r = other(h);
    // What becomes of it is decided over there. Here it is only noticed when there is nothing left to decide.
    if (this.elsewhere) {
      if (
        touch.kind !== 'net' &&
        (touch.kind === 'floor' || ++this.hops >= (this.serving ? 3 : touch.side === h ? 1 : 2)) &&
        this.goneT < 0
      )
        this.goneT = this.t;
      return;
    }
    if (touch.kind === 'net') {
      this.touchedNet = true;
      this.look();
      return;
    }
    if (touch.kind === 'floor') return this.point(this.bounced ? h : r, this.bounced ? this.wonBy() : this.touchedNet ? 'net' : 'out');
    if (touch.side === h) {
      if (this.serving && !this.servedOwn) {
        this.servedOwn = true;
        return;
      }
      return this.point(r, this.touchedNet ? 'net' : 'short');
    }
    if (this.serving && !this.servedOwn) return this.point(r, 'short');
    if (this.serving && this.touchedNet) {
      // clipped the net and still good: again, please
      return this.let();
    }
    this.serving = false;
    if (++this.bounced === 2) this.point(h, this.wonBy());
  }
  /** The point is played again: after a serve that touched the net, or because something else came in between. */
  private replay: 'let' | 'again' | null = null;
  private let() {
    this.emit({ type: 'let' });
    this.phase = 'point';
    this.pointT = this.t - this.rest + 1.1;
    this.replay = 'let';
    this.path = null;
    this.incoming = [null, null];
  }

  // ---- what the other phone says -----------------------------------------------------------------------------------

  /** Everything here is in the frame of the player who says it, just as they see it. `from`: who that is, when both are far away. */
  hears(
    m:
      | { k: 'toss' | 'catch' | 'let' }
      | { k: 'pose'; x: number; z: number; charge: number; turn?: number; low?: boolean; leap?: boolean }
      | { k: 'hit'; ball: Ball; shot: ShotKind; grade: Grade; charge: number; stretch: number; rally: number; more: boolean }
      | { k: 'miss'; why: 'early' | 'late' | 'reach'; shot?: Style; way?: 1 | -1 }
      | { k: 'point'; mine: boolean; why: PointWhy },
    from: Side | null = this.remote === 'both' ? null : this.remote,
  ) {
    const side = from;
    if (side === null || !this.far(side) || this.phase === 'over') return;
    const p = this.players[side],
      f = facing(side),
      shown = (contact: number, o: Partial<Swing>): Swing => ({
        at: contact - LEAD,
        contact,
        until: contact + 0.3,
        stroke: { kind: 'swipe', aim: 0, up: true, pace: 0.5, curve: 0, charge: 0 },
        w: { perfect: 0, good: 0, ok: 0 },
        e: 0,
        shot: 'drive',
        done: true,
        miss: null,
        from: null,
        meet: null,
        hitAt: contact,
        ...o,
      });
    // Their pause between the points can be over a moment before ours.
    if (this.phase === 'point' && (m.k === 'toss' || m.k === 'hit')) {
      if (m.k === 'hit' && m.shot !== 'serve') return;
      this.nextServe();
    }
    // Whoever has come in late cannot know whose turn it is until they see it.
    if (this.remote === 'both' && this.phase === 'serve' && (m.k === 'toss' || (m.k === 'hit' && m.shot === 'serve'))) this.server = side;
    switch (m.k) {
      case 'pose':
        p.wantX = m.x;
        p.wantZ = m.z;
        p.twirl = m.turn ?? 0;
        p.low = !!m.low;
        p.leap = !!m.leap;
        p.winding = m.charge > 0;
        if (p.winding) p.windAt = this.t - m.charge * 0.62;
        break;
      case 'toss':
        if (this.phase === 'serve' && this.server === side) {
          this.tossT = this.t;
          this.emit({ type: 'toss', side });
        }
        break;
      case 'catch':
        if (this.phase === 'serve') {
          this.tossT = null;
          this.emit({ type: 'catch', side });
        }
        break;
      case 'let':
        if (this.phase === 'rally') this.let();
        break;
      case 'miss': {
        const show = m.shot ? ({ shot: m.shot, way: m.way ?? 1 } as const) : null;
        p.dizzy = !!show;
        p.twirl = 0;
        p.swing = shown(this.t, {
          miss: m.why,
          done: false,
          ...(show ? { shot: show.shot, stroke: flourish(show.shot, show.way), until: this.t + 0.42 } : {}),
        });
        this.emit({ type: 'whiff', side, why: m.why, ...(show ? { dizzy: show } : {}) });
        break;
      }
      case 'point': {
        if (this.phase !== 'rally' && this.phase !== 'serve') break;
        if (m.why === 'bonk' && !m.mine) {
          Object.assign(this.ball, { x: p.x * f, y: clamp(this.ball.y, HEAD.low, HEAD.high), z: (p.z - HEAD.front) * f });
          this.bounceOff(side);
        }
        this.point(m.mine ? side : other(side), m.why);
        break;
      }
      case 'hit': {
        const b = m.ball,
          w = this.ball,
          serve = m.shot === 'serve';
        if (m.more && (this.hitter !== side || this.phase !== 'rally' || this.bounced)) return;
        Object.assign(w, { x: b.x * f, y: b.y, z: b.z * f, vx: b.vx * f, vy: b.vy, vz: b.vz * f, top: b.top, side: b.side });
        this.phase = 'rally';
        this.tossT = null;
        this.queued = null;
        this.serving = serve;
        this.servedOwn = false;
        this.rally = m.rally;
        p.winding = false;
        p.charge = p.twirl = 0;
        if (!m.more) {
          p.swing = shown(this.t, {
            shot: m.shot,
            from: { ...b },
            ...(isStyle(m.shot)
              ? { until: this.t + 0.42, stroke: flourish(m.shot, (m.shot === 'jump' ? b.vx : b.side) < 0 ? -1 : 1) }
              : {}),
          });
          this.emit({
            type: 'hit',
            side,
            shot: m.shot,
            grade: m.grade,
            e: 0,
            x: w.x,
            y: w.y,
            z: w.z,
            speed: Math.sqrt(w.vx ** 2 + w.vz ** 2),
            top: w.top,
            bend: w.side,
            charge: m.charge,
            stretch: m.stretch,
            rally: m.rally,
          });
        }
        const before = m.more ? this.before : this.spinIn.speed;
        this.after(side, m.shot, { top: b.top, side: b.side });
        this.judge(m.grade, m.stretch, before);
      }
    }
  }

  /** Stops the rally without a point and begins with the next serve. For lessons. */
  again() {
    if (this.phase === 'over') return;
    this.phase = 'point';
    this.pointT = this.t - this.rest;
    this.replay = 'again';
    this.path = null;
    this.incoming = [null, null];
  }

  private wonBy(): PointWhy {
    const sw = this.players[other(this.hitter!)].swing;
    if (sw?.miss && sw.at > this.hitT) return 'missed';
    return this.lastShot === 'serve' ? 'ace' : 'winner';
  }

  private point(winner: Side, why: PointWhy) {
    // A swing that was too late anyway, and now the ball is dead before the racket gets there: they still want to know.
    const loser = other(winner),
      late = this.players[loser].swing;
    if (late?.miss && !late.done && this.t < late.contact && !this.far(loser)) {
      late.done = true;
      this.emit({ type: 'whiff', side: loser, why: late.miss });
    }
    this.phase = 'point';
    this.pointT = this.t;
    this.incoming = [null, null];
    this.path = null;
    for (const p of this.players) {
      p.winding = p.low = p.leap = p.dizzy = false;
      p.charge = p.twirl = 0;
    }
    this.head = null;
    this.score[winner]++;
    this.emit({
      type: 'point',
      winner,
      why,
      rally: this.rally,
      by: winner === this.hitter ? this.lastShot : null,
      score: [this.score[0], this.score[1]],
    });
    const a = this.score[winner],
      b = this.score[other(winner)];
    if (this.relay && winner === 0) {
      this.phase = 'relay';
      this.pass = null;
      this.used = [FRESH, FRESH];
    }
    if (!this.endless && a >= this.to && a - b >= 2) {
      this.phase = 'over';
      this.emit({ type: 'over', winner, score: [this.score[0], this.score[1]] });
    }
  }

  private nextServe() {
    // Two serves each, then the other one; one each once it is close at the end.
    const sum = this.score[0] + this.score[1],
      tight = !this.endless && Math.min(this.score[0], this.score[1]) >= this.to - 1;
    if (this.onlyServer !== null && this.replay !== 'let') this.server = this.onlyServer;
    else if (!this.replay && (tight || sum % 2 === 0)) this.server = other(this.server);
    this.replay = null;
    this.phase = 'serve';
    this.used = [FRESH, FRESH];
    this.hitter = null;
    this.goneT = -1;
    this.tossT = null;
    this.queued = null;
    this.serving = false;
    this.rally = 0;
    this.readyT = this.t + 0.35;
    for (const p of this.players) {
      p.swing = null;
      p.dizzy = p.leap = false;
    }
    this.head = null;
    this.holdBall();
    this.emit({ type: 'ready', server: this.server });
  }
}
