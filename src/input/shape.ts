// What a swipe turns out to be when it goes on: a circle, an S, or nothing special. Pure, like gesture.ts.
//
// Only the direction of the path counts, not where it goes or how large it is: thumbs draw small and crooked. A circle keeps turning the
// same way, an S turns one way and then back. Both are known a moment before they are finished, and from the pace so far follows when
// that will be. So the racket can be on its way in time.

interface Point {
  x: number;
  y: number;
  t: number;
}
export interface Shape {
  kind: 'circle' | 'snake' | 'plain';
  /** A circle: 1 clockwise, -1 the other way. An S: the side it ends on, 1 right, -1 left. */
  way: 1 | -1;
  /** When it is finished, at the pace of the thumb. */
  end: number;
}

/** The direction is taken every so many pixels, or the trembling of a thumb would count as turning. */
const PIECE = 14;
/** Degrees back from the furthest point after which a new bend has begun. */
const BACK = 36;
/** Degrees: a circle, and each half of an S, while the thumb still moves (known early) and when it has been lifted (good enough). */
const FULL = { moving: 296, lifted: 235, whole: 352 },
  BOW = { moving: 88, lifted: 52, first: 70, whole: 150 };
/** A path of this many pixels without a bend of this many degrees will not become anything any more. */
const PLAIN = { long: 130, bend: 38 };
/** Never look further ahead than this many seconds. */
const AHEAD = 0.09;
const DEG = 180 / Math.PI;

export class Path {
  private last: Point | null = null;
  private dir: number | null = null;
  private length = 0;
  private told = false;
  /** Every bend so far in degrees, + clockwise on the screen, and when it began. The last one is still going on. */
  private bends: { turn: number; from: number }[] = [];
  /** The furthest the last bend has turned, and when. */
  private far = 0;
  private farT = 0;

  /** How far the path is turning in one go at the moment, in degrees, + clockwise. */
  get turn() {
    return this.bends[this.bends.length - 1]?.turn ?? 0;
  }

  /** Returns what it is as soon as that is clear, once. */
  add(p: Point): Shape | null {
    const l = this.last;
    if (!l) {
      this.last = p;
      this.bends = [{ turn: 0, from: p.t }];
      return null;
    }
    const dx = p.x - l.x,
      dy = p.y - l.y,
      d = Math.hypot(dx, dy);
    if (d < PIECE) return null;
    const dir = Math.atan2(dy, dx);
    this.length += d;
    this.last = p;
    if (this.dir !== null) {
      const by = Math.atan2(Math.sin(dir - this.dir), Math.cos(dir - this.dir)) * DEG,
        b = this.bends[this.bends.length - 1]!;
      b.turn += by;
      if (Math.abs(b.turn) >= Math.abs(this.far)) {
        this.far = b.turn;
        this.farT = p.t;
      } else if (Math.abs(this.far - b.turn) > BACK) {
        const back = b.turn - this.far;
        b.turn = this.far;
        this.bends.push({ turn: back, from: this.farT });
        this.far = back;
        this.farT = p.t;
      }
    }
    this.dir = dir;
    return this.told ? null : this.judge(p.t, true);
  }
  /** The thumb has left the glass: whatever it is by now, it is. */
  lift(t: number): Shape | null {
    if (this.told) return null;
    const s = this.bends.length ? this.judge(t, false) : null;
    this.told = true;
    return s ?? { kind: 'plain', way: 1, end: t };
  }

  private judge(t: number, moving: boolean): Shape | null {
    const l = this.bends,
      b = l[l.length - 1]!,
      a = l[l.length - 2],
      size = Math.abs(b.turn),
      sign = b.turn < 0 ? -1 : 1,
      state = moving ? 'moving' : 'lifted';
    const end = (whole: number) => t + (moving ? Math.min(AHEAD, (Math.max(0, whole - size) * Math.max(0.03, t - b.from)) / size) : 0);
    if (size >= FULL[state]) {
      this.told = true;
      return { kind: 'circle', way: sign, end: end(FULL.whole) };
    }
    // Which side an S ends on: where the thumb is heading, a little further round the bend.
    if (a && size >= BOW[state] && Math.abs(a.turn) >= Math.min(BOW[state], BOW.first)) {
      this.told = true;
      return { kind: 'snake', way: Math.cos((this.dir ?? 0) + (sign * 35) / DEG) < 0 ? -1 : 1, end: end(BOW.whole) };
    }
    if (moving && this.length > PLAIN.long && l.every(x => Math.abs(x.turn) < PLAIN.bend)) {
      this.told = true;
      return { kind: 'plain', way: 1, end: t };
    }
    return null;
  }
}
