// Phone tilt to a lean: x -1 (left) to +1 (right), y -1 (back, and a little further for the lowest balls) to +1 (forward). Pure: feed it the sensor's angles in degrees.
//
// Gravity decides. A car, a bus or a swivel chair turns the phone too, and that is not steering: a turn about the vertical only
// ever strengthens a lean that gravity confirms, and never makes one.
// Sideways has a natural middle, the phone held level, so a crooked start cannot spoil it. How far the phone is tipped back is
// different for everybody and has to be learned. Steering it like a wheel and tipping one side down both mean "sideways",
// because hands mix the two without noticing.
type Quat = [number, number, number, number];
type Vec = [number, number, number];
const DEG = 180 / Math.PI;
const sin = (d: number) => Math.sin(d / DEG),
  cos = (d: number) => Math.cos(d / DEG);
const clampTo = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const mul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const turnAbout = (axis: 1 | 2 | 3, deg: number): Quat => {
  const q: Quat = [cos(deg / 2), 0, 0, 0];
  q[axis] = sin(deg / 2);
  return q;
};
/** The attitude of the phone, from the angles in the order the standard uses: Z, X, Y. */
const attitude = (alpha: number, beta: number, gamma: number): Quat =>
  mul(mul(turnAbout(3, alpha), turnAbout(1, beta)), turnAbout(2, gamma));
/** The small turn from one attitude to the next, as degrees about the phone's own x, y and z axes. */
function between(from: Quat, to: Quat): Vec {
  const [w, x, y, z] = mul([from[0], -from[1], -from[2], -from[3]], to),
    s = Math.hypot(x, y, z),
    k = (s < 1e-6 ? 2 : (2 * Math.atan2(s, Math.abs(w))) / s) * DEG * (w < 0 ? -1 : 1);
  return [x * k, y * k, z * k];
}
/** The short way round from one angle to another. */
const apart = (from: number, to: number) => ((to - from + 540) % 360) - 180;

/** Which way is up, seen from the screen: to its right, to its top, out of the glass. angle: how far the picture is turned on the phone. */
export function upward(beta: number, gamma: number, angle: number): Vec {
  const x = -cos(beta) * sin(gamma),
    y = sin(beta),
    c = cos(angle),
    s = sin(angle);
  return [x * c - y * s, x * s + y * c, cos(beta) * cos(gamma)];
}

export interface TiltOptions {
  /** Degrees of steering for the full way to one side. */
  side: number;
  /** Degrees of tipping for the full way forward or back. */
  tip: number;
  /** Degrees around the natural grip in which nothing happens. */
  dead: number;
}

/** How far beyond the full way back the phone may be tipped: only a ball that is left to drop far behind the table needs that. */
export const FURTHER = 1.35;
/** A hand holds the phone this many degrees crooked without noticing. More is only taken for the middle when the player asks for it. */
const CROOKED = 3;
/** Turned further than this, the player is lying on their side, or the phone is. */
const LYING = 35;
/** Seconds of holding still that set the grip, how much movement counts as still, and when to stop waiting for it. */
/** A turn about the vertical makes a lean at most this many times bigger. */
const BOOST = 3;
const HOLD = 0.25,
  STILL = 3,
  WAIT = 1.2;

export class Tilt {
  o: TiltOptions;
  x = 0;
  y = 0;
  /** Raw degrees, for the debug display and the tutorial. */
  sideDeg = 0;
  tipDeg = 0;
  /** What counts as level: how far tipped back, how crooked, and how far the player's whole world is turned (0 unless lying). */
  private pitch = 0;
  private crooked = 0;
  private world = 0;
  /** How crooked it was when the grip was set. */
  private home = 0;
  /** The crooked position the player last asked for: still theirs after a pause and in the next match. */
  private wanted = 0;
  /** Degrees turned about the vertical lately. Fades: slowly while leaning, at once when level. */
  private yaw = 0;
  private last: Quat | null = null;
  private set = false;
  private asked = false;
  private first: { t: number; up: Vec }[] = [];
  private since = 0;
  private t = 0;
  private up: Vec | null = null;
  private quiet = 0;
  private eased = 0;
  private far = 0;
  private flipped = 0;
  private righted = 0;
  private steadyTill = 0;
  /** Tipped far away for seconds: that is not a lean any more, but a new way of holding the phone. */
  private regrip = false;
  constructor(o: Partial<TiltOptions> = {}) {
    this.o = { side: 17, tip: 13, dead: 1.2, ...o };
  }

  /** The thumb is swiping and rocks the phone that the same hand is holding. For a moment only slow movements count. */
  steady(t: number, secs: number) {
    this.steadyTill = Math.max(this.steadyTill, t + secs);
  }

  /** The next still moment decides what counts as the natural grip. asked: the player wants exactly this position, however crooked. */
  recenter(asked = false) {
    this.set = false;
    this.asked = asked;
    this.first = [];
    this.x = this.y = this.sideDeg = this.tipDeg = this.yaw = 0;
    this.far = this.flipped = this.righted = 0;
    this.regrip = false;
    this.quiet = 0;
  }
  get ready() {
    return this.set;
  }

  /**
   * angle: how far the picture is turned against the phone's natural upright position (0, 90, 180 or 270; 90 when the
   * top of the phone points to the player's left). t: seconds.
   */
  feed(alpha: number | null, beta: number | null, gamma: number | null, angle: number, t: number) {
    if (beta == null || gamma == null) return;
    const up = upward(beta, gamma, angle),
      dt = Math.min(0.1, Math.max(0.001, t - this.t));
    const q = attitude(alpha ?? 0, beta, gamma),
      d = this.last ? between(this.last, q) : [0, 0, 0];
    this.last = q;
    this.t = t;
    this.up = up;
    if (!this.set) return this.learn(up, t);

    this.yaw += d[0]! * -cos(beta) * sin(gamma) + d[1]! * sin(beta) + d[2]! * cos(beta) * cos(gamma);
    this.yaw -= this.yaw * Math.min(1, dt / (Math.abs(crook(this.righten(up)) - this.crooked) < 0.8 ? 0.25 : 8));
    const [side, tip] = this.measure(up);
    // Look a touch ahead: makes up for the delay between moving the hands and seeing the result.
    const rocked = t < this.steadyTill,
      ease = Math.min(1, dt / (rocked ? 0.2 : 0.028)),
      vs = rocked ? 0 : (side - this.sideDeg) / dt,
      vt = rocked ? 0 : (tip - this.tipDeg) / dt;
    this.sideDeg = side;
    this.tipDeg = tip;
    const ahead = 0.02,
      tx = this.shape(side + clampTo(vs * ahead, 4), this.o.side),
      ty = this.shape(tip + clampTo(vt * ahead, 4), this.o.tip, FURTHER);
    this.x += (tx - this.x) * ease;
    this.y += (ty - this.y) * ease;
    this.follow(up, side, tip, dt);
  }

  /** Once per picture. Browsers say nothing while nothing changes: a phone that is silent is held still, exactly as it was last seen. */
  tick(now: number) {
    if (!this.up) return;
    if (this.set) {
      // finish the way to where the phone was last seen
      const dt = Math.min(0.05, now - Math.max(this.eased, this.t));
      this.eased = now;
      if (now - this.t < 0.05 || dt <= 0) return;
      const k = Math.min(1, dt / 0.06);
      this.x += (this.shape(this.sideDeg, this.o.side) - this.x) * k;
      this.y += (this.shape(this.tipDeg, this.o.tip, FURTHER) - this.y) * k;
      return;
    }
    if (!this.quiet) this.quiet = now;
    if (now - this.quiet > HOLD && now - this.t > HOLD) this.settle(this.up);
  }

  /** Waits for a still moment. Phones lying still may send few samples, so time counts and not their number. */
  private learn(up: Vec, t: number) {
    if (!this.first.length) this.since = t;
    this.first.push({ t, up });
    while (this.first.length > 2 && this.first[1]!.t <= t - HOLD) this.first.shift();
    if (t - this.first[0]!.t < HOLD - 0.001) return;
    const mean = [0, 1, 2].map(i => this.first.reduce((s, f) => s + f.up[i]!, 0) / this.first.length) as Vec;
    const loose = Math.max(...this.first.map(f => Math.hypot(...f.up.map((v, i) => v - mean[i]!)))) * DEG;
    if (loose <= STILL || t - this.since >= WAIT) this.settle(mean);
  }

  private settle(mean: Vec) {
    this.world = 0;
    const turned = roll(mean);
    if (Math.hypot(mean[0], mean[1]) > 0.4 && Math.abs(turned) > LYING) this.world = turned;
    const v = this.righten(mean),
      lean = crook(v);
    this.pitch = back(v);
    if (this.asked) this.wanted = this.world ? 0 : lean;
    const by = Math.abs(lean - this.wanted) < Math.abs(lean) ? this.wanted : 0;
    this.home = this.crooked = this.world ? 0 : by + clampTo(lean - by, CROOKED);
    this.set = true;
    this.first = [];
  }

  /** Hands change their grip slowly: follow that, but never pull the player away from where they are deliberately leaning. */
  private follow(up: Vec, side: number, tip: number, dt: number) {
    const v = this.righten(up),
      ls = Math.abs(side) / this.o.side,
      lt = Math.abs(tip) / this.o.tip,
      lean = Math.max(ls, lt);
    this.far = lt > 1.25 ? this.far + dt : 0;
    if (this.far > 2.5) this.regrip = true;
    else if (lt < 0.1) this.regrip = false;
    this.pitch +=
      apart(this.pitch, back(v)) * Math.min(1, this.regrip ? dt / 0.6 : lean < 0.4 ? dt / 9 : ls < 1 && lt < 1.25 ? dt / 20 : 0);
    if (lean < 0.4) this.crooked = this.home + clampTo(this.crooked + ((crook(v) - this.crooked) * dt) / 9 - this.home, CROOKED);

    // Lay down on one side, or sat up again.
    const flat = Math.hypot(up[0], up[1]) < 0.4,
      turned = roll(up);
    this.flipped = !flat && Math.abs(apart(this.world, turned)) > LYING ? this.flipped + dt : 0;
    this.righted = this.world && !flat && Math.abs(turned) < 10 ? this.righted + dt : 0;
    if (this.righted > 0.6) this.turnWorld(0);
    else if (this.flipped > 2.5) this.turnWorld(Math.abs(turned) > LYING ? turned : 0);
  }
  private turnWorld(to: number) {
    this.world = to;
    this.home = this.crooked = this.flipped = this.righted = 0;
  }

  /** Degrees to the right and forward, in the directions of the screen. */
  private measure(up: Vec): [number, number] {
    const v = this.righten(up),
      low = crook(v) - this.crooked,
      s = Math.abs(sin(this.pitch)),
      c = Math.abs(cos(this.pitch));
    // Turning like a wheel by a and tipping the side down by b lowers that side by a*s + b*c and turns the phone about the vertical by b*s - a*c.
    // Both known, a + b follows. The turn may be the car's, so it only chooses between the least and the most that this lowering can mean.
    const both = Math.sign(low) * (low * (s + c) + this.yaw * (cos(this.pitch) < 0 ? -1 : 1) * (s - c)),
      least = Math.abs(low) / Math.max(s, c),
      most = Math.abs(low) * Math.min(BOOST, 1 / Math.max(0.01, Math.min(s, c)));
    return [Math.sign(low) * Math.max(least, Math.min(most, both)), -apart(this.pitch, back(v))];
  }
  /** For somebody lying down: as if their head were up. */
  private righten(u: Vec): Vec {
    const c = cos(this.world),
      s = sin(this.world);
    return this.world ? [u[0] * c + u[1] * s, u[1] * c - u[0] * s, u[2]] : u;
  }

  private shape(deg: number, full: number, below = 1) {
    const a = Math.abs(deg);
    return a <= this.o.dead ? 0 : Math.sign(deg) * Math.min(deg < 0 ? below : 1, (a - this.o.dead) / (full - this.o.dead));
  }
}
/** How far the right side is down, how far the phone is tipped up from lying flat, and how far it is turned like a wheel. */
const crook = (u: Vec) => Math.asin(clampTo(-u[0], 1)) * DEG;
const back = (u: Vec) => Math.atan2(u[1], u[2]) * DEG;
const roll = (u: Vec) => Math.atan2(-u[0], u[1]) * DEG;
