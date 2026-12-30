// Phone tilt to a lean: x -1 (left) to +1 (right), y -1 (back) to +1 (forward). Pure: feed it the sensor's angles in degrees.
//
// It measures how far the phone has turned away from the way you naturally hold it, in the directions of the SCREEN. So it does
// not matter whether you sit, lie or stand, nor which way round you hold the phone. Steering it like a wheel, tipping one side
// down and turning one side away all mean "sideways", because hands mix the three without noticing.
type Quat = [number, number, number, number];
const DEG = 180 / Math.PI;

const mul = (a: Quat, b: Quat): Quat => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
const turnAbout = (axis: 1 | 2 | 3, deg: number): Quat => { const q: Quat = [Math.cos(deg / DEG / 2), 0, 0, 0]; q[axis] = Math.sin(deg / DEG / 2); return q; };
/** The attitude of the phone, from the angles in the order the standard uses: Z, X, Y. */
export const attitude = (alpha: number, beta: number, gamma: number): Quat => mul(mul(turnAbout(3, alpha), turnAbout(1, beta)), turnAbout(2, gamma));

/** The turn from one attitude to another as degrees about the phone's own x, y and z axes. */
export function between(from: Quat, to: Quat): [number, number, number] {
  let [w, x, y, z] = mul([from[0], -from[1], -from[2], -from[3]], to);
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; }
  const s = Math.sqrt(x * x + y * y + z * z), k = s < 1e-6 ? 2 * DEG : (2 * Math.atan2(s, w)) / s * DEG;
  return [x * k, y * k, z * k];
}

function toward(a: Quat, b: Quat, k: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, m = Math.min(1, k);
  const q = a.map((v, i) => v + (b[i]! * s - v) * m) as Quat, n = Math.hypot(...q);
  return q.map(v => v / n) as Quat;
}

export interface TiltOptions {
  /** Degrees of steering for the full way to one side. */
  side: number;
  /** Degrees of tipping for the full way forward or back. */
  tip: number;
  /** Degrees around the natural grip in which nothing happens. */
  dead: number;
}

export class Tilt {
  o: TiltOptions;
  x = 0; y = 0;
  /** Raw degrees, for the debug display and the tutorial. */
  sideDeg = 0; tipDeg = 0;
  private zero: Quat | null = null;
  private n = 0;
  private start = 0;
  private t = 0;
  private stuck = 0;
  private steadyTill = 0;
  /** Turned far away for seconds: that is not a lean any more, but a new way of holding the phone. */
  private regrip = false;
  constructor(o: Partial<TiltOptions> = {}) { this.o = { side: 17, tip: 13, dead: 1.2, ...o }; }

  /** The thumb is swiping and rocks the phone that the same hand is holding. For a moment only slow movements count. */
  steady(t: number, secs: number) { this.steadyTill = Math.max(this.steadyTill, t + secs); }

  /** The next moment decides what counts as the natural grip. */
  recenter() { this.zero = null; this.n = 0; this.x = this.y = this.sideDeg = this.tipDeg = 0; this.stuck = 0; this.regrip = false; }
  get ready() { return this.zero !== null && this.n >= 10; }

  /**
   * angle: how far the picture is turned against the phone's natural upright position (0, 90, 180 or 270; 90 when the
   * top of the phone points to the player's left). t: seconds.
   */
  feed(alpha: number | null, beta: number | null, gamma: number | null, angle: number, t: number) {
    if (beta == null || gamma == null) return;
    const q = attitude(alpha ?? 0, beta, gamma), dt = Math.min(0.1, Math.max(0.001, t - this.t));
    this.t = t;
    if (!this.n) this.start = t;
    // The first quarter of a second after recentring sets the grip. Phones held still may send few samples, so time counts too.
    if (this.n < 10 && (this.n < 2 || t - this.start < 0.25)) { this.n++; this.zero = this.zero ? toward(this.zero, q, 1 / this.n) : q; return; }
    this.n = 10;
    const [side, tip] = this.measure(q, angle);
    // Look a touch ahead: makes up for the delay between moving the hands and seeing the result.
    const rocked = t < this.steadyTill, ease = Math.min(1, dt / (rocked ? 0.2 : 0.028)), vs = rocked ? 0 : (side - this.sideDeg) / dt, vt = rocked ? 0 : (tip - this.tipDeg) / dt;
    this.sideDeg = side; this.tipDeg = tip;
    const ahead = 0.02, tx = this.shape(side + clampTo(vs * ahead, 4), this.o.side), ty = this.shape(tip + clampTo(vt * ahead, 4), this.o.tip);
    this.x += (tx - this.x) * ease; this.y += (ty - this.y) * ease;

    // Hands change their grip slowly: follow that, but never pull the player away from where they are deliberately leaning.
    const lean = Math.max(Math.abs(side) / this.o.side, Math.abs(tip) / this.o.tip);
    this.stuck = lean > 1.25 ? this.stuck + dt : 0;
    if (this.stuck > 2.5) this.regrip = true; else if (lean < 0.1) this.regrip = false;
    const k = this.regrip ? dt / 0.6 : lean < 0.4 ? dt / 9 : 0;
    if (k && this.zero) this.zero = toward(this.zero, q, k);
  }

  /** Degrees to the right and forward, in the directions of the screen. */
  private measure(q: Quat, angle: number): [number, number] {
    const [rx, ry, rz] = between(this.zero!, q), c = Math.cos(angle / DEG), s = Math.sin(angle / DEG);
    // The screen's right is (c, -s) and its up is (s, c) in the phone's own axes.
    const aboutRight = rx * c - ry * s, aboutUp = rx * s + ry * c;
    return [aboutUp - rz, -aboutRight];
  }

  private shape(deg: number, full: number) {
    const a = Math.abs(deg);
    return a <= this.o.dead ? 0 : Math.sign(deg) * Math.min(1, (a - this.o.dead) / (full - this.o.dead));
  }
}
const clampTo = (v: number, m: number) => Math.max(-m, Math.min(m, v));
