// Plays one side. It gives the same commands as a thumb does and has the same limits as a person: it needs time to react,
// its legs are only so fast, it misjudges spin, and its timing scatters more when it is under pressure.
// It never reads the player's input. Everything it knows, a person across the table could see.
import { BODY, COURT, LEAD, STEP, TABLE, other, type Side } from './constants.ts';
import { Rng, clamp, lerp, span } from './math.ts';
import { TOSS, type Incoming, type Match } from './match.ts';
import type { ServeKind } from './serve.ts';
import { bends, flourish, leap, swipe, tap, windows, type Stroke, type Style } from './shots.ts';

export interface Skill {
  /** Seconds before it starts to move after your hit. */
  react: number;
  /** Metres per second. */
  legs: number;
  /** Chance to mistime an easy ball. Under pressure it grows to several times this. */
  slip: number;
  /** 0 is fooled by every spin, 1 reads it all. */
  read: number;
  /** 0 plays to the middle, 1 finds the corners and plays away from you. */
  place: number;
  /** Speed of its shots. */
  tempo: number;
  /** How far it winds up for a smash. */
  power: number;
  /** How often it goes all out for a ball that its normal legs would not reach, 0 to 1. Every such sprint costs breath, so it is beaten by being
   *  run from side to side and not by a single ball into the corner. Left out: never. */
  grit?: number;
  /** How often it shows off when a ball is easy, 0 to 1. That is a gamble: it goes wrong more often than anything else it does. Left out: never. */
  flair?: number;
  /** How often it notices that a ball is a gift and goes for it, 0 to 1. The dial for how dangerous it is. Left out: never. */
  nose?: number;
}
/** What somebody makes of a ball that is a gift. They all see the same chance, and each takes it in their own way. */
export type Punish = 'place' | 'quick' | 'short' | 'bend' | 'flat' | 'above' | 'smash' | 'best';
/** How much it likes each shot. Only the proportions matter. */
export interface Taste {
  drive: number;
  curve: number;
  chop: number;
  drop: number;
  block: number;
  lob: number;
  hard: number;
  smash: number;
}
export interface Habit {
  /** Where it likes to stand: 0 at the table, 1 far back. */
  back: number;
  /** Serves: chance of each kind (src/core/serve.ts). Whatever is left of 1 is the simple one. */
  serveChop: number;
  serveCurve: number;
  serveFast?: number;
  /** Remembers where you usually play and waits there. */
  learns?: boolean;
  /** Plays left, right, left, right. */
  alternates?: boolean;
}
export interface Player {
  skill: Skill;
  taste: Taste;
  habit: Habit;
  punish?: Punish;
}

const near = (a: number, b: number) => Math.abs(a - b);
/** From this far back a tap sends the ball high. */
const LOFT = 2.68;
/** How often somebody with full grit sees a smash coming, per step of the wind-up: nearly always, unless the arm goes back very late. */
const BRACE = 0.05;
/** All out: metres per second, never as fast as a player can be. What one sprint takes out of it, and what it gets back with every ball it reaches easily. */
export const SPRINT = { most: 3.3, costs: 0.24, rest: 0.08 } as const;

/** An easy ball, good enough to show off with: no faster than this when it arrives, and so many seconds left. */
const EASY = { speed: 4.2, time: 0.62 } as const;
/** From this chance on (src/core/chance.ts) a ball is a gift. */
const GIFT = 0.5;
/** How long the body turns along, and how long it crouches, before the racket moves. */
const TURNS = 0.42,
  CROUCHES = 0.46;
/** How often showing off goes wrong, on top of how often this one mistimes an easy ball anyway. */
const GAMBLE = { base: 0.05, slip: 0.8 } as const;

/** Where a ball placed on purpose goes, as a part of the way to the edge. Not right to it: a corner is meant to be reached by whoever runs. */
const CORNER = [0.48, 0.87] as const;

export class Brain {
  private rng: Rng;
  private seenHit = -9;
  private goAt = 0;
  /** How far from the net it will play this ball. Decided once: a goal that moves along with the feet would never be reached. */
  private goZ = -1;
  private guess = 0;
  /** Has made up its mind to send this one high. That needs room, so it has to be decided early. */
  private lofty = false;
  private bounceSeen = false;
  private error = 0;
  private stroke: Stroke | null = null;
  private serveAt = 0;
  /** The serve it has in mind, and how many seconds beside the best moment it will meet it. */
  private toServe: { kind: ServeKind; off: number } | null = null;
  private turn = 1;
  private lean = 0;
  /** Going all out for this ball? null: has not looked yet. */
  private dash: boolean | null = null;
  /** Shows off with this ball: which shot, and to which side. undefined: has not thought about it yet. */
  private show: { kind: Style; way: 1 | -1 } | null | undefined = null;
  /** Has seen a smash coming and is ready to block it. */
  private braced = false;
  /** Sees that this ball is a gift. null: has not looked yet. */
  private gift: boolean | null = null;
  /** The last two things it played, newest first. */
  private played: string[] = [];
  /** Who has been giving whom easy balls lately: 1 it is in charge, -1 the other one is. Only ever a small part of a decision. */
  private comfort = 0;
  /** My own ball in the air is a gift for them. */
  private gave = false;
  private ready = false;
  /** 0 fresh, 1 worn out. A new point starts fresh. */
  tired = 0;
  readonly match: Match;
  readonly side: Side;
  who: Player;

  constructor(match: Match, side: Side, who: Player, seed = 1) {
    this.match = match;
    this.side = side;
    this.who = who;
    this.rng = new Rng(seed);
    this.tune(who);
  }
  /** Plays better or worse from now on. */
  tune(who: Player) {
    this.who = who;
    this.match.legsOf[this.side] = who.skill.legs;
    this.match.players[this.side].help.tempo = who.skill.tempo;
  }

  step() {
    const m = this.match,
      me = m.players[this.side];
    if (m.phase === 'serve') {
      this.tired = 0;
      return this.serve();
    }
    if (m.phase === 'relay') return; // somebody else is taking over
    if (m.phase !== 'rally') {
      m.move(this.side, this.homeX() * 0.3, this.homeZ());
      return;
    }
    if (m.receiver !== this.side) {
      // I have just hit it: back to a good spot, a little to the side the answer will probably come to
      // Sees the arm go back for a big one: steps away from the table and gets ready for it.
      if (this.who.skill.grit && !this.braced && m.players[other(this.side)].winding && this.rng.next() < BRACE * this.who.skill.grit)
        this.braced = true;
      m.move(this.side, this.homeX(), this.braced ? 2.8 : this.homeZ());
      this.gave = m.weak > 0;
      this.stroke = null;
      m.legsOf[this.side] = this.who.skill.legs;
      return;
    }
    if (m.hitT !== this.seenHit) {
      this.seenHit = m.hitT;
      this.think();
    }
    const inc = m.incoming[this.side];
    if (m.t < this.goAt) return;
    if (!inc) return; // it is going out or into the net: leave it
    if (!this.bounceSeen && m.t >= inc.bounceT) {
      this.bounceSeen = true;
      this.guess *= 0.25;
    }
    const beside = (inc.x - me.x) * me.hand >= -0.1 ? -BODY.fore : BODY.back;
    if (this.dash === null) this.dash = this.hurry(inc, me.x, inc.t - LEAD - m.t);
    if (this.gift === null) {
      this.gift = m.chanceOf(this.side) >= GIFT && !this.dash && this.rng.next() < (this.who.skill.nose ?? 0);
      // Nobody sends a gift back as a lob.
      if (this.gift) this.lofty = false;
    }
    if (this.show === undefined) this.show = this.boast(inc, me.x);
    // The low ball is somewhere else: first look again where it will be.
    if (this.show?.kind === 'snake' && !inc.low) {
      if (!m.stoop(this.side)) this.show = null;
      else return;
    }
    if (this.goZ < 0)
      this.goZ = this.lofty
        ? LOFT
        : this.show?.kind === 'jump' && inc.top
          ? inc.top.z + BODY.front
          : inc.z + BODY.front + (inc.speed > 5.2 ? 0.25 : 0);
    m.move(this.side, inc.x + this.guess + beside * me.hand, this.goZ);
    const left = inc.t - m.t;
    if (this.show && !this.stroke && !(me.swing && m.t < me.swing.until)) this.prance(inc, left);
    if (!this.stroke && left < 0.2) {
      const s = this.show && near(inc.x, me.x) < BODY.reach * 0.9 && this.flaunt(inc);
      if (!s && me.leap) m.unwind(this.side);
      this.stroke = s || this.choose(inc);
      this.error = s ? this.gamble(inc, s) : this.slip(inc, this.stroke);
    }
    if (this.stroke) {
      if (this.stroke.charge > 0 && this.stroke.kind !== 'jump' && !me.winding && !me.swing) m.wind(this.side);
      const when = inc.t - LEAD + this.error;
      if (m.t >= when - STEP / 2 && !(me.swing && m.t < me.swing.until)) {
        // Far out of reach it does not even try, unless it is a stretch that could just work.
        if (near(inc.x, me.x) < BODY.reach + (this.who.skill.grit ? 0.8 : 0.25)) m.swing(this.side, this.stroke, when);
        this.stroke = null;
        this.goAt = Infinity;
      }
    }
  }

  private homeX() {
    const m = this.match,
      foe = m.players[other(this.side)];
    // Stand opposite the place the ball will be hit from, and where the player usually sends it.
    return clamp(foe.x * -0.22 + (this.who.habit.learns ? this.lean * 0.35 : 0), -0.5, 0.5);
  }
  private homeZ() {
    return lerp(COURT.zNear + 0.2, 2.55, this.who.habit.back);
  }

  /** The opponent has just hit the ball. */
  private think() {
    const m = this.match,
      { skill } = this.who,
      fast = span(Math.sqrt(m.ball.vx ** 2 + m.ball.vz ** 2), 4.5, 9);
    // Was my ball a present, and is theirs?
    this.comfort = clamp(this.comfort * 0.75 + (m.weak > 0 ? 0.35 : 0) - (this.gave ? 0.35 : 0), -1, 1);
    this.gift = null;
    this.ready = this.braced;
    this.braced = false;
    this.goAt = m.t + skill.react * this.rng.range(0.85, 1.15) * (this.ready ? 0.45 : 1) * (1 - 0.14 * this.again());
    const bend = m.ball.side; // sees the curve only as well as it can read spin
    this.guess = (1 - skill.read) * (this.rng.bell() * 0.16 + bend * 0.4) + this.rng.bell() * 0.06 * fast;
    this.bounceSeen = false;
    this.stroke = null;
    this.goZ = -1;
    this.dash = null;
    this.show = skill.flair ? undefined : null;
    m.legsOf[this.side] = skill.legs;
    const t = this.who.taste;
    // High balls are for getting out of trouble. Somebody who loves them plays some anyway, but hardly ever in answer to another one.
    const high = m.lastShot === 'lob' ? 0.15 : 0.9 + 0.6 * fast;
    this.lofty = t.lob > 0 && this.rng.next() * (t.lob + t.drive + t.curve + t.chop + t.drop + t.block + t.hard) < t.lob * high;
    if (m.path?.touches.length) {
      const land = m.path.touches.find(t => t.touch.kind === 'table');
      if (land && land.touch.kind === 'table') {
        const x = land.touch.x * (this.side === 0 ? 1 : -1);
        this.lean += (clamp(x / TABLE.halfW, -1, 1) - this.lean) * 0.22;
      }
    }
  }

  /** How often this trick has been seen in this rally already: 0 the first time, up to 3. Whoever knows what comes sets off sooner. */
  private again(): number {
    const m = this.match,
      u = m.used[other(this.side)];
    return m.rally < 2 ? 0 : clamp((m.lastShot === 'lob' ? u.lobs : bends(m.lastShot) ? u.spin : 1) - 1, 0, 3);
  }

  /** Can it get there at its normal speed? If not, it may go all out, if it has the breath. */
  private hurry(inc: Incoming, x: number, time: number): boolean {
    const { skill } = this.who,
      far = near(inc.x, x) - BODY.reach * 0.8,
      needs = far / Math.max(0.05, time - 0.12);
    if (this.ready && inc.speed > 4.6) this.tired = Math.min(1, this.tired + SPRINT.costs * 0.8);
    if (!skill.grit || needs <= skill.legs) {
      this.tired = Math.max(0, this.tired - SPRINT.rest);
      return false;
    }
    if (this.rng.next() >= skill.grit * (1 - this.tired)) return false;
    this.tired = Math.min(1, this.tired + SPRINT.costs);
    this.match.legsOf[this.side] = Math.max(skill.legs, Math.min(SPRINT.most, needs * 1.12));
    this.guess *= 0.3;
    return true;
  }

  /** An easy ball is there to be enjoyed. That has to be decided early: turning around and going back for a low ball take their time. */
  private boast(inc: Incoming, x: number): { kind: Style; way: 1 | -1 } | null {
    const m = this.match,
      { skill, taste } = this.who,
      r = this.rng,
      time = inc.t - LEAD - m.t,
      far = near(inc.x, x) - BODY.comfy;
    if (
      this.dash ||
      this.ready ||
      this.lofty ||
      inc.speed > EASY.speed ||
      time < EASY.time ||
      far > skill.legs * (time - TURNS) ||
      r.next() >= (skill.flair ?? 0) * (1 + 0.3 * this.comfort)
    )
      return null;
    const all = taste.drive + taste.curve + taste.chop + taste.hard + taste.smash,
      bendy = (taste.curve + taste.chop) / all,
      hard = (taste.hard + taste.smash) / all;
    const foe = m.players[other(this.side)],
      way = r.next() < skill.place ? (-foe.x > 0 ? -1 : 1) : r.next() < 0.5 ? -1 : 1,
      a = r.next();
    // Those who love to smash jump for it, those who love spin let it drop. Everybody can turn around.
    return {
      kind: inc.top && inc.top.t - m.t > CROUCHES + 0.1 && a < hard * 1.2 ? 'jump' : a > 1 - bendy * 0.6 ? 'snake' : 'turnaround',
      way,
    };
  }
  /** What everybody can see coming. */
  private prance(inc: Incoming, left: number) {
    const m = this.match,
      { kind, way } = this.show!;
    if (kind === 'jump') {
      if (inc.top && !m.players[this.side].winding && m.t >= inc.top.t - CROUCHES) m.wind(this.side, m.t, true);
    } else if (kind === 'turnaround' && left < LEAD + TURNS) m.twirl(this.side, way * clamp((LEAD + TURNS - left) / TURNS));
  }
  private flaunt(inc: Incoming): Stroke | null {
    const { kind, way } = this.show!;
    if (kind === 'jump') return inc.leap ? leap(way * this.rng.range(...CORNER)) : null;
    return kind === 'snake' && !inc.low ? null : flourish(kind, way);
  }
  /** How far off the timing of a shot for show is. When it goes wrong, then mostly because it was over too early: a ball on the head. */
  private gamble(inc: Incoming, s: Stroke): number {
    const m = this.match,
      r = this.rng,
      me = m.players[this.side],
      w = windows(s, inc.stretch, me.help.ease),
      risk = GAMBLE.base + GAMBLE.slip * this.who.skill.slip + 0.1 * m.heat;
    if (r.next() >= risk) return r.bell() * w.good * 0.5;
    return r.next() < 0.6 ? -w.ok * r.range(1.08, 1.3) : r.next() < 0.3 ? w.ok * 1.2 : w.ok * r.range(0.5, 0.9);
  }

  /** A gift: everybody takes it in their own way, and always away from where the other one stands. */
  private take(inc: Incoming): Stroke {
    const r = this.rng,
      foe = this.match.players[other(this.side)],
      // Their right is my left. Whoever always changes sides does it now, too.
      free = this.who.habit.alternates ? (this.turn = -this.turn) : foe.x > 0 ? 1 : -1,
      corner = free * r.range(0.6, 0.88),
      { power } = this.who.skill,
      drop = () => swipe({ aim: free * r.range(0.3, 0.6), up: false, pace: 0.08 }),
      hard = () => swipe({ aim: corner, pace: 0.9, charge: inc.high ? clamp(0.5 + 0.5 * power) : 0.45 + 0.4 * power }),
      bend = () => swipe({ aim: corner * 0.9, pace: 0.9, curve: free * r.range(0.7, 1) });
    switch (this.who.punish) {
      case 'quick':
        return swipe({ aim: corner, pace: 0.95 });
      case 'short':
        return foe.z > 1.85 && r.next() < 0.6 ? drop() : swipe({ aim: corner, up: false, pace: 0.45 });
      case 'bend':
        return bend();
      case 'flat':
        return swipe({ aim: corner, pace: 0.9, charge: 0.45 });
      case 'above':
        return inc.high && r.next() < 0.5 ? hard() : foe.z > 1.75 ? drop() : hard();
      case 'smash':
        return hard();
      case 'best':
        // Too far back: short. Far to one side: hard to the other. Well placed: from above, or around them.
        return foe.z > 2.3 && (!inc.high || r.next() < 0.3) ? drop() : inc.high || Math.abs(foe.x) > 0.55 ? hard() : bend();
      default:
        return swipe({ aim: free * r.range(0.3, 0.55), pace: 0.35 });
    }
  }

  /** Decides what to do with the ball that is coming, moments before hitting it. */
  private choose(inc: Incoming): Stroke {
    const s = this.pick(inc),
      what = s.kind === 'tap' ? 'block' : s.charge ? 'hard' : !s.up ? 'chop' : s.curve ? 'curve' : 'drive';
    this.played = [what, this.played[0] ?? ''];
    return s;
  }
  private pick(inc: Incoming): Stroke {
    const m = this.match,
      { skill, taste, habit } = this.who,
      r = this.rng,
      me = m.players[this.side],
      foe = m.players[other(this.side)];
    const top = m.ball.top,
      chopped = top < -0.2,
      lively = top > 0.15,
      fast = span(inc.speed, 4.4, 7.5);
    const smart = skill.read;
    const stretch = span(Math.abs(inc.x - me.x), BODY.comfy, BODY.reach);
    const w: [string, number][] = [
      ['drive', taste.drive * (chopped ? 1 - 0.4 * smart : 1)],
      ['curve', taste.curve * (stretch > 0.4 ? 0.3 : 1)],
      ['chop', taste.chop * (lively ? 1 - 0.55 * smart : 1.3)],
      ['drop', taste.drop * (foe.z > 2.2 ? 2.5 : 0.8) * (fast > 0.3 ? 0.1 : 1) * (lively ? 1 - 0.8 * smart : 1)],
      ['block', (taste.block + fast * 2.2 + stretch * 1.2) * (chopped ? 1 - 0.95 * smart : 1)],
      ['hard', taste.hard * (fast > 0.4 || stretch > 0.3 ? 0.15 : 1) * (inc.y > 1.1 ? 1.5 : 0.6)],
      ['smash', inc.high && stretch < 0.6 ? taste.smash * 6 : 0],
    ];
    // At the end of a sprint anything that comes over the net will do.
    if ((this.dash && stretch > 0.3 && r.next() < 0.5) || (this.ready && fast > 0.3)) return tap();
    if (this.gift && stretch < 0.5) return this.take(inc);
    if (this.lofty && me.z > LOFT - 0.16 && !(inc.high && taste.smash > 0)) return tap();
    // The same thing three times in a row is no surprise any more. Whoever feels in charge dares a little more.
    for (const o of w) {
      const k = o[0] === 'smash' ? 'hard' : o[0] === 'drop' ? 'chop' : o[0];
      if (k === this.played[0] && k === this.played[1]) o[1] *= 0.6;
      if (k === 'hard') o[1] *= 1 + 0.25 * this.comfort;
    }
    let sum = 0;
    for (const [, v] of w) sum += v;
    let pick = r.next() * sum,
      kind = 'drive';
    for (const [k, v] of w) {
      pick -= v;
      if (pick <= 0) {
        kind = k;
        break;
      }
    }

    // Where to: away from the player if it is good at that, otherwise roughly the middle.
    const foeX = -foe.x / TABLE.halfW; // seen from my side, my right is their left
    let aim: number;
    if (habit.alternates) {
      this.turn = -this.turn;
      aim = this.turn * lerp(0.5, 0.95, skill.place) + r.bell() * 0.08;
    } else if (r.next() < skill.place) aim = (foeX > 0 ? -1 : 1) * r.range(...CORNER);
    else aim = r.bell() * lerp(0.22, 0.6, skill.place);
    aim = clamp(aim, -1, 1);

    const pace = clamp(0.35 + r.bell() * 0.22 + 0.25 * skill.place);
    switch (kind) {
      case 'block':
        // From so far back a tap is a lob. Without need nobody plays one: the ball is pushed back instead.
        return inc.z > 2.05 && fast < 0.3 && stretch < 0.6 ? swipe({ aim, pace: 0.2 }) : tap();
      case 'chop':
        return swipe({ aim, up: false, pace: 0.3 + 0.6 * r.next() });
      case 'drop':
        return swipe({ aim: aim * 0.8, up: false, pace: 0.08 });
      case 'curve':
        return swipe({ aim, pace, curve: (r.next() < 0.5 ? -1 : 1) * r.range(0.6, 1) });
      case 'hard':
        return swipe({ aim, pace: 0.9, charge: 0.55 * skill.power });
      case 'smash':
        return swipe({ aim, pace: 0.9, charge: clamp(0.5 + 0.5 * skill.power) });
      default:
        return swipe({ aim, pace });
    }
  }

  /** How far off its timing will be. Under pressure it slips more often: a fast ball, a long way to run, a misread spin, a rally that has been going on for long. */
  private slip(inc: Incoming, stroke: Stroke): number {
    const m = this.match,
      { skill } = this.who,
      r = this.rng,
      me = m.players[this.side];
    const stretch = span(Math.abs(inc.x - me.x), BODY.comfy, BODY.reach),
      w = windows(stroke, stretch, me.help.ease);
    const pressure =
      span(inc.speed, 4.4, 7.5) +
      0.8 * stretch +
      0.7 * m.heat +
      (1 - skill.read) * Math.min(1, Math.abs(m.ball.top) + Math.abs(m.ball.side)) * 0.6;
    // After a sprint it just gets the ball back: mostly a floating one, begging to be smashed. Rarely it goes wrong, more often when out of breath.
    if (this.dash) {
      const a = r.next();
      if (a < 0.05 + 0.2 * this.tired) return w.ok * 1.3;
      if (a < 0.55) {
        stroke.aim *= 0.5;
        stroke.curve = 0;
        return w.ok * r.range(0.5, 0.85);
      }
      return r.bell() * w.good;
    }
    if (r.next() >= skill.slip * (1 + 2.6 * pressure)) return r.bell() * w.good * 0.4;
    // Only when it is really pressed does it miss the ball altogether. Mostly it is just late and only gets the ball back somehow:
    // a floating reply that can be smashed is more fun than a gift.
    if (r.next() < pressure * 0.14 * (this.ready ? 0.45 + this.tired : 1)) return w.ok * 1.35;
    if (r.next() < 0.8) {
      stroke.aim *= 0.35;
      stroke.curve = 0;
      return w.ok * r.range(0.6, 0.95);
    }
    return -w.ok * r.range(0.62, 0.95);
  }

  /** Somebody opposite is still busy: the serve waits this many seconds more. */
  linger(secs: number) {
    if (this.serveAt) this.serveAt = Math.max(this.serveAt, this.match.t + secs);
  }
  private serve() {
    const m = this.match,
      r = this.rng,
      { skill } = this.who;
    if (m.server !== this.side) {
      m.move(this.side, 0, this.homeZ() + 0.1);
      return;
    }
    if (m.tossT === null) {
      if (this.serveAt < m.readyT) {
        this.serveAt = m.readyT + r.range(0.7, 1.25);
        m.move(this.side, r.range(-0.5, 0.5), COURT.zReady);
      }
      if (m.t >= this.serveAt) {
        m.toss(this.side);
        this.stroke = null;
        this.serveAt = 0;
        this.toServe = null;
      }
      return;
    }
    const me = m.players[this.side];
    if (me.swing && !me.swing.done) return;
    this.toServe ??= this.pickServe();
    const { kind, off } = this.toServe;
    if (kind !== 'simple' && m.t < m.tossT + TOSS.best - LEAD + off) return;
    this.toServe = null;
    const aim = r.next() < skill.place ? (r.next() < 0.5 ? -1 : 1) * r.range(...CORNER) : r.bell() * 0.3,
      way = r.next() < 0.5 ? -1 : 1;
    m.swing(
      this.side,
      kind === 'chop'
        ? swipe({ aim, up: false, pace: r.next() })
        : swipe({ aim, pace: r.range(0.2, 0.9), curve: kind === 'swing' ? way * r.range(0.45, 1) : 0 }),
    );
  }
  /** Which serve it will be, and how well it is met: like a thumb, most of the time nearly right, and now and then clearly not. */
  private pickServe(): { kind: ServeKind; off: number } {
    const r = this.rng,
      { habit, skill } = this.who,
      a = r.next(),
      curve = habit.serveChop + habit.serveCurve,
      kind = a < habit.serveChop ? 'chop' : a < curve ? 'swing' : a < curve + (habit.serveFast ?? 0) ? 'fast' : 'simple';
    return { kind, off: r.next() < 0.5 * skill.slip ? (r.next() < 0.4 ? -1 : 1) * r.range(0.14, 0.26) : r.bell() * 0.07 };
  }
}
