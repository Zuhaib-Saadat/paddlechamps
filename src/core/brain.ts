// Plays one side. It gives the same commands as a thumb does and has the same limits as a person: it needs time to react,
// its legs are only so fast, it misjudges spin, and its timing scatters more when it is under pressure.
// It never reads the player's input. Everything it knows, a person across the table could see.
import { BODY, COURT, LEAD, STEP, TABLE, other, type Side } from './constants.ts';
import { Rng, clamp, lerp, span } from './math.ts';
import type { Incoming, Match } from './match.ts';
import { swipe, tap, windows, type Stroke } from './shots.ts';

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
}
/** How much it likes each shot. Only the proportions matter. */
export interface Taste { drive: number; curve: number; chop: number; drop: number; block: number; lob: number; hard: number; smash: number }
export interface Habit {
  /** Where it likes to stand: 0 at the table, 1 far back. */
  back: number;
  /** Serves: chance of backspin and of sidespin. */
  serveChop: number; serveCurve: number;
  /** Remembers where you usually play and waits there. */
  learns?: boolean;
  /** Plays left, right, left, right. */
  alternates?: boolean;
}
export interface Player { skill: Skill; taste: Taste; habit: Habit }

const near = (a: number, b: number) => Math.abs(a - b);
/** From this far back a tap sends the ball high. */
const LOFT = 2.68;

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
  private turn = 1;
  private lean = 0;
  readonly match: Match; readonly side: Side; readonly who: Player;

  constructor(match: Match, side: Side, who: Player, seed = 1) {
    this.match = match; this.side = side; this.who = who; this.rng = new Rng(seed);
    match.legsOf[side] = who.skill.legs;
    match.players[side].help.tempo = who.skill.tempo;
  }

  step() {
    const m = this.match, me = m.players[this.side];
    if (m.phase === 'serve') return this.serve();
    if (m.phase === 'relay') return; // somebody else is taking over
    if (m.phase !== 'rally') { m.move(this.side, this.homeX() * 0.3, this.homeZ()); return; }
    if (m.receiver !== this.side) { // I have just hit it: back to a good spot, a little to the side the answer will probably come to
      m.move(this.side, this.homeX(), this.homeZ()); this.stroke = null;
      return;
    }
    if (m.hitT !== this.seenHit) { this.seenHit = m.hitT; this.think(); }
    const inc = m.incoming[this.side];
    if (m.t < this.goAt) return;
    if (!inc) return; // it is going out or into the net: leave it
    if (!this.bounceSeen && m.t >= inc.bounceT) { this.bounceSeen = true; this.guess *= 0.25; }
    const beside = (inc.x - me.x) * me.hand >= -0.1 ? -BODY.fore : BODY.back;
    if (this.goZ < 0) this.goZ = this.lofty ? LOFT : inc.z + BODY.front + (inc.speed > 5.2 ? 0.25 : 0);
    m.move(this.side, inc.x + this.guess + beside * me.hand, this.goZ);
    const left = inc.t - m.t;
    if (!this.stroke && left < 0.2) { this.stroke = this.choose(inc); this.error = this.slip(inc, this.stroke); }
    if (this.stroke) {
      if (this.stroke.charge > 0 && !me.winding && !me.swing) m.wind(this.side);
      const when = inc.t - LEAD + this.error;
      if (m.t >= when - STEP / 2 && !(me.swing && m.t < me.swing.until)) {
        // Far out of reach it does not even try, unless it is a stretch that could just work.
        if (near(inc.x, me.x) < BODY.reach + 0.25) m.swing(this.side, this.stroke, when);
        this.stroke = null; this.goAt = Infinity;
      }
    }
  }

  private homeX() {
    const m = this.match, foe = m.players[other(this.side)];
    // Stand opposite the place the ball will be hit from, and where the player usually sends it.
    return clamp(foe.x * -0.22 + (this.who.habit.learns ? this.lean * 0.35 : 0), -0.5, 0.5);
  }
  private homeZ() { return lerp(COURT.zNear + 0.2, 2.55, this.who.habit.back); }

  /** The opponent has just hit the ball. */
  private think() {
    const m = this.match, { skill } = this.who, fast = span(Math.sqrt(m.ball.vx ** 2 + m.ball.vz ** 2), 4.5, 9);
    this.goAt = m.t + skill.react * this.rng.range(0.85, 1.15);
    const bend = m.ball.side; // sees the curve only as well as it can read spin
    this.guess = (1 - skill.read) * (this.rng.bell() * 0.16 + bend * 0.4) + this.rng.bell() * 0.06 * fast;
    this.bounceSeen = false; this.stroke = null; this.goZ = -1;
    const t = this.who.taste; this.lofty = t.lob > 0 && this.rng.next() * (t.lob + t.drive + t.curve + t.chop + t.drop + t.block + t.hard) < t.lob * (1 + 0.5 * fast);
    if (m.path?.touches.length) { const land = m.path.touches.find(t => t.touch.kind === 'table'); if (land && land.touch.kind === 'table') { const x = land.touch.x * (this.side === 0 ? 1 : -1); this.lean += (clamp(x / TABLE.halfW, -1, 1) - this.lean) * 0.22; } }
  }

  /** Decides what to do with the ball that is coming, moments before hitting it. */
  private choose(inc: Incoming): Stroke {
    const m = this.match, { skill, taste, habit } = this.who, r = this.rng, me = m.players[this.side], foe = m.players[other(this.side)];
    const top = m.ball.top, chopped = top < -0.2, lively = top > 0.15, fast = span(inc.speed, 4.4, 7.5);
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
    if (this.lofty && me.z > LOFT - 0.16 && !(inc.high && taste.smash > 0)) return tap();
    let sum = 0; for (const [, v] of w) sum += v;
    let pick = r.next() * sum, kind = 'drive';
    for (const [k, v] of w) { pick -= v; if (pick <= 0) { kind = k; break; } }

    // Where to: away from the player if it is good at that, otherwise roughly the middle.
    const foeX = -foe.x / TABLE.halfW; // seen from my side, my right is their left
    let aim: number;
    if (habit.alternates) { this.turn = -this.turn; aim = this.turn * lerp(0.5, 0.95, skill.place) + r.bell() * 0.08; }
    else if (r.next() < skill.place) aim = clamp((foeX > 0 ? -1 : 1) * r.range(0.55, 1), -1, 1);
    else aim = r.bell() * lerp(0.22, 0.6, skill.place);
    aim = clamp(aim, -1, 1);

    const pace = clamp(0.35 + r.bell() * 0.22 + 0.25 * skill.place);
    switch (kind) {
      case 'block': return tap();
      case 'chop': return swipe({ aim, up: false, pace: 0.3 + 0.6 * r.next() });
      case 'drop': return swipe({ aim: aim * 0.8, up: false, pace: 0.08 });
      case 'curve': return swipe({ aim, pace, curve: (r.next() < 0.5 ? -1 : 1) * r.range(0.6, 1) });
      case 'hard': return swipe({ aim, pace: 0.9, charge: 0.55 * skill.power });
      case 'smash': return swipe({ aim, pace: 0.9, charge: clamp(0.5 + 0.5 * skill.power) });
      default: return swipe({ aim, pace });
    }
  }

  /** How far off its timing will be. Under pressure it slips more often: a fast ball, a long way to run, a misread spin, a rally that has been going on for long. */
  private slip(inc: Incoming, stroke: Stroke): number {
    const m = this.match, { skill } = this.who, r = this.rng, me = m.players[this.side];
    const stretch = span(Math.abs(inc.x - me.x), BODY.comfy, BODY.reach), w = windows(stroke, stretch, me.help.ease);
    const pressure = span(inc.speed, 4.4, 7.5) + 0.8 * stretch + 0.7 * m.heat + (1 - skill.read) * Math.min(1, Math.abs(m.ball.top) + Math.abs(m.ball.side)) * 0.6;
    if (r.next() >= skill.slip * (1 + 2.6 * pressure)) return r.bell() * w.good * 0.4;
    // Only when it is really pressed does it miss the ball altogether. Mostly it is just late and only gets the ball back somehow:
    // a floating reply that can be smashed is more fun than a gift.
    if (r.next() < pressure * 0.14) return w.ok * 1.35;
    if (r.next() < 0.8) { stroke.aim *= 0.35; stroke.curve = 0; return w.ok * r.range(0.6, 0.95); }
    return -w.ok * r.range(0.62, 0.95);
  }

  private serve() {
    const m = this.match, r = this.rng, { habit, skill } = this.who;
    if (m.server !== this.side) { m.move(this.side, 0, this.homeZ() + 0.1); return; }
    if (m.tossT === null) {
      if (this.serveAt < m.readyT) { this.serveAt = m.readyT + r.range(0.7, 1.25); m.move(this.side, r.range(-0.5, 0.5), COURT.zReady); }
      if (m.t >= this.serveAt) { m.toss(this.side); this.stroke = null; this.serveAt = 0; }
      return;
    }
    const me = m.players[this.side];
    if (me.swing && !me.swing.done) return;
    if (m.t >= m.tossT + 0.7 - LEAD) {
      const a = r.next(), aim = r.next() < skill.place ? (r.next() < 0.5 ? -1 : 1) * r.range(0.5, 1) : r.bell() * 0.3;
      m.swing(this.side, a < habit.serveChop ? swipe({ aim, up: false, pace: r.next() }) : swipe({ aim, pace: r.range(0.2, 0.9), curve: a < habit.serveChop + habit.serveCurve ? (r.next() < 0.5 ? -1 : 1) * r.range(0.6, 1) : 0 }));
    }
  }
}
