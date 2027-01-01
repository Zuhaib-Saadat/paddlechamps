// Where the feet are, and how the body throws itself after a ball. Pure numbers, in the player's own frame: x to their right, z away from the table.
//
// Three ways to get to a ball: standing shots keep small steps, a shot on the run becomes a lunge, and a late dash becomes a dive:
// off the ground, stretched out, a landing, and up again. The legs never get longer than legs; whatever is left behind is pulled along.
import { clamp, lerp, smooth, span } from '../core/math.ts';

export interface Foot {
  x: number;
  z: number;
  y: number;
  /** Going on: where from, and how far (1: standing). */
  fx: number;
  fz: number;
  k: number;
}
export interface Body {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** 0 upright, 1 leaning in over the table as far as it goes. */
  over?: number;
}

/** How far a standing foot may be from its place under the hip, in metres. */
export const STRIDE = 0.24;
/** Seconds: thrown forward, landing, back on the feet. */
const THROW = 0.1,
  LAND = 0.28,
  UP = 0.62;
/** How far the body bends over the table, in radians: more, and the belly would go through it. */
const LEAN = 0.86;
const foot = (x: number): Foot => ({ x, z: 0, y: 0, fx: 0, fz: 0, k: 1 });

export class Footwork {
  readonly feet: [Foot, Foot] = [foot(-0.13), foot(0.13)];
  /** The body sinks a little with every step. */
  dip = 0;
  /** Set when a foot is lifted or the body lands; whoever makes dust may read and clear them. */
  stepped = false;
  landed = false;
  /** How far the body leans over, in radians, towards (dx, dz). */
  tilt = 0;
  dx = 0;
  dz = -1;
  /** How much higher (or lower) the hips are because of a dive. */
  lift = 0;
  /** 0: the feet are on the floor. 1: they fly behind the body. */
  air = 0;
  /** 0 to 1: how much of a dive is going on. */
  get power() {
    return this.t < UP ? this.k : 0;
  }
  private k = 0;
  private t = 9;
  private was = { x: 0, z: 0 };

  /** k: up to about a half it is a lunge, above that a dive. Calling it again shortly after the start may only make it bigger. */
  reach(k: number, dx: number, dz: number) {
    const d = Math.hypot(dx, dz);
    if (k < 0.12 || d < 1e-6) return;
    if (this.t >= UP) this.t = 0;
    else if (k <= this.k || this.t > 0.18) return;
    this.k = clamp(k);
    this.dx = dx / d;
    this.dz = dz / d;
  }

  update(dt: number, s: Body, scale = 1) {
    const far = Math.hypot(s.x - this.was.x, s.z - this.was.z) > 0.6;
    this.was.x = s.x;
    this.was.z = s.z;
    if (far) this.t = 9;
    this.throwBody(dt, s);
    // On tiptoe, belly over the edge, for a ball that stays short.
    const over = smooth(clamp(s.over ?? 0));
    if (over * LEAN > this.tilt) {
      this.tilt = over * LEAN;
      this.dx = 0;
      this.dz = -1;
    }
    this.lift += 0.13 * over * (1 - this.air);
    const v = Math.hypot(s.vx, s.vz),
      secs = lerp(0.15, 0.085, clamp(v / 3)),
      busy = this.feet[0].k < 1 || this.feet[1].k < 1;
    let worst: Foot | null = null,
      most = 0.06 + 0.03 * clamp(v);
    this.feet.forEach((f, i) => {
      const hx = s.x + (i ? 0.135 : -0.135) * scale,
        hz = s.z + (i ? 0.02 : -0.02);
      if (far || this.air > 0.6) {
        f.x = hx;
        f.z = hz;
        f.y = 0;
        f.k = 1;
        return;
      }
      if (f.k < 1) {
        f.k = Math.min(1, f.k + dt / secs);
        const e = smooth(f.k);
        f.x = lerp(f.fx, hx + s.vx * secs * 0.75, e);
        f.z = lerp(f.fz, hz + s.vz * secs * 0.75, e);
        f.y = f.k === 1 ? 0 : Math.sin(f.k * Math.PI) * (0.035 + 0.02 * clamp(v));
      }
      let d = Math.hypot(hx - f.x, hz - f.z);
      if (d > STRIDE * scale) {
        const p = (STRIDE * scale) / d;
        f.x = hx + (f.x - hx) * p;
        f.z = hz + (f.z - hz) * p;
        d = STRIDE * scale;
      }
      if (f.k === 1 && d > most) {
        most = d;
        worst = f;
      }
    });
    const w = worst as Foot | null;
    if (w && (!busy || most > 0.2)) {
      w.fx = w.x;
      w.fz = w.z;
      w.k = 0;
      this.stepped = true;
    }
    this.dip += ((busy ? 0.018 : 0) - this.dip) * Math.min(1, dt * 20);
  }

  private throwBody(dt: number, s: Body) {
    const before = this.t;
    this.t = Math.min(9, this.t + dt);
    const t = this.t;
    if (t >= UP) {
      this.tilt = this.lift = this.air = 0;
      return;
    }
    const { k } = this,
      dive = span(k, 0.45, 0.75),
      go = smooth(clamp(t / THROW)),
      back = smooth(span(t, LAND, UP));
    // Towards the table there is a table: the closer, the flatter the body stays above it.
    // Backwards it is a stumble, not a fall.
    const ahead = Math.abs(this.dz),
      most = lerp(1.12, this.dz < 0 ? lerp(0.62, 1.12, span(s.z, 1.7, 2.4)) : 0.6, ahead);
    this.tilt = Math.min(lerp(0.12, 1.12, k), most) * go * (1 - back);
    this.air = dive * smooth(clamp(t / 0.08)) * (1 - smooth(span(t, LAND + 0.06, UP - 0.06)));
    const down = smooth(span(t, 0.2, LAND + 0.04)) * (1 - smooth(span(t, LAND + 0.1, UP)));
    this.lift = dive * (0.15 * Math.sin(Math.PI * clamp(t / LAND)) - 0.15 * down) - 0.07 * k * (1 - dive) * go * (1 - back);
    if (dive > 0.3 && before < LAND && t >= LAND) this.landed = true;
  }
}
