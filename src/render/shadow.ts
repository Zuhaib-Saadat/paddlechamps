// Swings without a ball, one after the other: to look at a trail in the locker, for its pictures, and in the workshop.
import { flourish, isStyle, swipe, type ShotKind } from '../core/shots.ts';
import type { Scene } from './ponger.ts';

/** Seconds until the ball would be there, and from one swing to the next. */
const HIT = 0.62,
  TURN = 1.75;
export class Shadow {
  private t = 0;
  private from = 0;
  private i = 0;
  private list: readonly (readonly [ShotKind, 1 | -1])[];
  private ball = { x: 0, y: 1, z: 0 };
  /** way: which way round a shot for show goes. */
  constructor(list: readonly (readonly [ShotKind, 1 | -1])[]) {
    this.list = list;
  }
  /** Moves on, and puts into the scene what a player who swings would do. */
  step(dt: number, s: Scene, hand: 1 | -1) {
    this.t += dt;
    let a = this.t - this.from;
    if (a >= TURN) {
      this.from += TURN;
      a -= TURN;
      this.i++;
      s.swing = null;
    }
    const [shot, way] = this.list[this.i % this.list.length]!,
      style = isStyle(shot) && shot !== 'jump',
      low = shot === 'snake',
      b = this.ball,
      k = Math.min(1, Math.max(0, (a - 0.1) / 0.45)),
      done = a >= HIT;
    b.x = s.x + (low ? 0.5 : 0.34) * hand;
    b.y = low ? 0.6 : 1.02;
    b.z = s.z - 0.42;
    s.t = this.t;
    s.ball = done ? null : b;
    s.inc = done
      ? null
      : {
          t: this.from + HIT,
          x: b.x,
          y: b.y,
          z: b.z,
          speed: 3,
          stretch: 0,
          reach: true,
          high: false,
          tall: false,
          falls: false,
          bounceT: 0,
          bounceX: 0,
          bounceZ: 0,
          low,
          deep: null,
          top: null,
          leap: shot === 'jump',
        };
    s.twirl = style && a < 0.52 ? (low ? 0.3 * Math.sin(k * Math.PI * 2) * way : k * way) : 0;
    if (a >= 0.52 && this.swung !== this.from) {
      this.swung = this.from;
      this.sw = {
        at: this.from + 0.55,
        contact: this.from + HIT,
        until: this.from + 1.04,
        stroke: isStyle(shot) ? flourish(shot, way) : swipe({ aim: 0.5 * way, charge: 0.8, up: shot !== 'chop' }),
        w: { perfect: 0.05, good: 0.1, ok: 0.17 },
        e: 0,
        shot,
        done: false,
        miss: null,
        from: null,
        meet: null,
        hitAt: 0,
      };
    }
    if (this.sw && done && !this.sw.done) {
      this.sw.done = true;
      this.sw.from = { ...b, vx: 0, vy: 0, vz: 0, top: 0, side: 0 };
    }
    s.swing = this.swung === this.from ? this.sw : null;
  }
  private swung = -1;
  private sw: Scene['swing'] = null;
}
