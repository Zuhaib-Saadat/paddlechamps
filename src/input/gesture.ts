// Thumb to stroke. Pure: the caller passes positions in CSS pixels (as the player sees the picture) and times in seconds.
//
// A swing starts as soon as the thumb has clearly set off, so there is no waiting for the end of the swipe. While the racket is on
// its way the rest of the swipe still counts: it makes the direction exact, and shows whether the swipe is fast and whether it bends.
import { clamp, span } from '../core/math.ts';
import { swipe, type Stroke } from '../core/shots.ts';
import { Path, type Shape } from './shape.ts';

export type ThumbEvent =
  | { type: 'press'; t: number }
  /** The thumb stays put: wind up. */
  | { type: 'hold'; t: number }
  /** way: where the thumb goes, in degrees from straight up, positive to the right. */
  | { type: 'swing'; t: number; stroke: Stroke; way: number }
  | { type: 'refine'; t: number; stroke: Stroke }
  /** The swipe goes on: how far it has turned in one go by now, in degrees, positive clockwise. */
  | { type: 'bend'; t: number; turn: number }
  /** What the whole swipe has turned out to be. Exactly once after every swing, as soon as it is clear. */
  | { type: 'shape'; t: number; shape: Shape }
  /** t: when the thumb came down, up: when it was lifted. */
  | { type: 'tap'; t: number; up: number }
  /** Lifted after holding, without a swipe. */
  | { type: 'drop'; t: number };

interface Point {
  x: number;
  y: number;
  t: number;
}
interface Finger {
  down: Point;
  anchor: Point;
  path: Point[];
  held: boolean;
  swung: boolean;
  up: boolean;
  swungAt: number;
  /** The whole drawing, and null once it is known what it is. */
  drawn: Path | null;
  /** Where the drawing thumb was last seen moving. */
  still: Point;
}

export interface ThumbOptions {
  /** How far the thumb has to go before it counts as a swipe. */
  step: number;
  /** After this long without moving it is a hold. */
  hold: number;
}
const TAP_TIME = 0.3,
  TAP_MOVE = 12,
  REFINE_FOR = 0.24;
/** A drawing is over when the thumb has not got any further than this for so long, even if it stays on the glass. */
const REST = 0.14,
  REST_MOVE = 4;
/** Degrees away from straight up (or down) that aim for the corner. */
const CORNER = 46;

export class Thumb {
  o: ThumbOptions;
  private emit: (e: ThumbEvent) => void;
  private fingers = new Map<number, Finger>();
  constructor(emit: (e: ThumbEvent) => void, o: Partial<ThumbOptions> = {}) {
    this.emit = emit;
    this.o = { step: 20, hold: 0.16, ...o };
  }

  get holding(): Point | null {
    for (const f of this.fingers.values()) if (f.held && !f.swung) return f.anchor;
    return null;
  }

  down(id: number, x: number, y: number, t: number) {
    const p = { x, y, t };
    this.fingers.set(id, { down: p, anchor: p, path: [p], held: false, swung: false, up: false, swungAt: 0, drawn: new Path(), still: p });
    this.emit({ type: 'press', t });
  }

  /** Call every frame, so that a resting thumb is noticed without it moving. */
  tick(t: number) {
    for (const f of this.fingers.values()) {
      if (!f.held && !f.swung && t - f.down.t >= this.o.hold) {
        f.held = true;
        this.emit({ type: 'hold', t: f.down.t + this.o.hold });
      }
      if (f.swung && f.drawn && t - f.still.t > REST) this.done(f, f.still.t);
    }
  }

  move(id: number, x: number, y: number, t: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    const last = f.path[f.path.length - 1]!,
      p = { x, y, t };
    if (f.swung) {
      if (t - f.swungAt <= REFINE_FOR) {
        f.path.push(p);
        this.emit({ type: 'refine', t, stroke: this.read(f) });
      }
      return this.draw(f, p);
    }
    // A resting thumb creeps. Let the starting point creep along, so that only a real flick gets away from it.
    const v = Math.hypot(x - last.x, y - last.y) / Math.max(1, (t - last.t) * 1000);
    f.path.push(p);
    if (t - f.down.t > 0.1 && v < 0.18) {
      f.anchor = { x: f.anchor.x + (x - f.anchor.x) * 0.5, y: f.anchor.y + (y - f.anchor.y) * 0.5, t };
      f.path = [f.anchor, p];
    }
    if (Math.hypot(x - f.anchor.x, y - f.anchor.y) < this.o.step) return;
    f.swung = true;
    f.swungAt = t;
    // Up or down is decided here, once: the racket is already moving.
    f.up = Math.abs(heading(f.anchor, p)) <= 104;
    this.emit({ type: 'swing', t, stroke: this.read(f), way: heading(f.anchor, p) });
    f.still = p;
    for (const q of f.path) this.draw(f, q);
  }

  /** The drawing goes on. */
  private draw(f: Finger, p: Point) {
    if (!f.drawn) return;
    if (Math.hypot(p.x - f.still.x, p.y - f.still.y) >= REST_MOVE) f.still = p;
    const was = f.drawn.turn,
      shape = f.drawn.add(p);
    if (f.drawn.turn !== was) this.emit({ type: 'bend', t: p.t, turn: f.drawn.turn });
    if (shape) {
      f.drawn = null;
      this.emit({ type: 'shape', t: p.t, shape });
    }
  }
  /** Nothing more is coming: whatever it is by now, it is. */
  private done(f: Finger, t: number) {
    const shape = f.drawn?.lift(t);
    f.drawn = null;
    if (shape) this.emit({ type: 'shape', t, shape });
  }

  up(id: number, x: number, y: number, t: number) {
    const f = this.fingers.get(id);
    if (!f) return;
    this.move(id, x, y, t);
    this.fingers.delete(id);
    if (f.swung) return this.done(f, t);
    if (f.held) return this.emit({ type: 'drop', t });
    const d = Math.hypot(x - f.down.x, y - f.down.y);
    // A very short flick is still a flick.
    if (d >= this.o.step * 0.55) {
      f.up = Math.abs(heading(f.down, { x, y, t })) <= 104;
      f.anchor = f.down;
      this.emit({ type: 'swing', t, stroke: this.read(f), way: heading(f.down, { x, y, t }) });
      return this.done(f, t);
    }
    if (t - f.down.t <= TAP_TIME && d <= TAP_MOVE) this.emit({ type: 'tap', t: f.down.t, up: t });
  }

  cancel(id: number) {
    const f = this.fingers.get(id);
    this.fingers.delete(id);
    if (f?.swung) this.done(f, f.still.t);
    else if (f?.held) this.emit({ type: 'drop', t: f.path[f.path.length - 1]!.t });
  }
  clear() {
    this.fingers.clear();
  }
  /** The window has lost the thumb, and nobody will ever say that it was lifted: whatever it has wound up is let go. */
  lose() {
    for (const id of [...this.fingers.keys()]) this.cancel(id);
  }

  /** What the path of the thumb says so far. */
  private read(f: Finger): Stroke {
    const a = f.anchor,
      b = f.path[f.path.length - 1]!,
      from = heading(a, b);
    const off = f.up ? from : Math.sign(from || 1) * (180 - Math.abs(from));
    let fastest = 0;
    for (let i = 1; i < f.path.length; i++) {
      // over at least 12 ms, because single samples jump
      let j = i - 1;
      while (j > 0 && f.path[i]!.t - f.path[j]!.t < 0.012) j--;
      fastest = Math.max(
        fastest,
        Math.hypot(f.path[i]!.x - f.path[j]!.x, f.path[i]!.y - f.path[j]!.y) / Math.max(4, (f.path[i]!.t - f.path[j]!.t) * 1000),
      );
    }
    return swipe({
      aim: clamp(off / CORNER, -1, 1),
      up: f.up,
      pace: span(fastest, 0.45, 2.6),
      curve: bow(a, f.path) * (f.up ? 1 : -1) || 0,
    });
  }
}

/** Degrees from straight up, positive to the right. */
const heading = (a: Point, b: Point) => (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI;

/** How much the path bends: 0 for the slight arc every thumb draws, up to -1 (to the left) or +1 (to the right). A downward swipe is read mirrored: the ball draws the same shape, only away from you. */
function bow(a: Point, path: Point[]): number {
  const b = path[path.length - 1]!,
    dx = b.x - a.x,
    dy = b.y - a.y,
    len = Math.hypot(dx, dy);
  if (len < 42) return 0;
  let most = 0;
  for (const p of path) {
    const d = ((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
    if (Math.abs(d) > Math.abs(most)) most = d;
  }
  const k = most / len;
  return Math.sign(k) * span(Math.abs(k), 0.075, 0.2);
}
