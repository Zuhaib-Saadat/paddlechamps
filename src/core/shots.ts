// From a stroke (what the thumb or the opponent's brain asked for) to a ball in the air.
// 1. planShot: what the stroke would do if everything went right.
// 2. grade: how well it was timed.
// 3. strike: launches the ball, bent away from the plan by bad timing, stretching and the spin it came with.
// Nothing here is random: the same stroke at the same moment always gives the same ball. That is what makes it learnable.
import { newBall, stepBall, type Ball } from './ball.ts';
import { BALL, CEILING, COURT, STEP, TABLE } from './constants.ts';
import { clamp, lerp, span } from './math.ts';
import { aimAt, type Spot } from './solver.ts';

/** Shots for show: harder to do, good to look at, and full of sidespin. A turnaround is hit after a full turn of the body, a snake late and from below the table,
 *  and a jump smash in the air, at the top of the bounce. */
export type Style = 'turnaround' | 'snake' | 'jump';
export const isStyle = (kind: string): kind is Style => kind === 'turnaround' || kind === 'snake' || kind === 'jump';

export interface Stroke {
  kind: 'swipe' | 'tap' | Style;
  /** -1 the far left corner of the other half, +1 the far right one, seen by whoever hits. */
  aim: number;
  /** Swiped away from the player (topspin side) or pulled towards them (backspin side). */
  up: boolean;
  /** 0 a gentle stroke, 1 a fast flick. */
  pace: number;
  /** The bend of the swipe: -1 to the left, +1 to the right. The ball bends the same way. */
  curve: number;
  /** 0 not held, 1 fully wound up. */
  charge: number;
}
export const tap = (): Stroke => ({ kind: 'tap', aim: 0, up: true, pace: 0, curve: 0, charge: 0 });
export const swipe = (o: Partial<Stroke> = {}): Stroke => ({ kind: 'swipe', aim: 0, up: true, pace: 0.4, curve: 0, charge: 0, ...o });
/** way: the side the ball goes to and bends to. 1 right (a clockwise turn, an S that ends on the right), -1 left. */
export const flourish = (kind: Style, way: 1 | -1): Stroke => ({ kind, aim: way, up: true, pace: 0.5, curve: 0, charge: 0 });

/** The jump smash goes where the swipe points. charge: what the same swipe is worth when the ball stays too low for it. */
export const leap = (aim: number, charge = 1): Stroke => ({ kind: 'jump', aim, up: true, pace: 0.9, curve: 0, charge });

export type ShotKind = 'drive' | 'curve' | 'chop' | 'drop' | 'block' | 'lob' | 'power' | 'smash' | 'serve' | Style;
export type Grade = 'perfect' | 'good' | 'early' | 'late' | 'miss';

/** Both kinds of smash. */
export const smashes = (kind: string | null) => kind === 'smash' || kind === 'jump';

/** What the ball is like at the moment it is hit, seen by whoever hits it. */
export interface Meeting {
  /** Height of the ball. */
  y: number;
  /** Distance of the ball from the net. */
  z: number;
  /** How fast it came in, and with which spin (as it left the other racket, -1..1). */
  speed: number;
  top: number;
  side: number;
  /** 0 comfortable, 1 as far as the arm reaches. */
  stretch: number;
  /** +1 hit on the racket side, -1 across the body; tells which way a mistimed ball is pulled. */
  across: 1 | -1;
}

/** What one side has done in this rally so far. A ball has no endless supply of height and spin: whoever asks for the same again and again gets less every time.
 *  lobs: how many, and how high the first one went. spin: shots with sidespin in a row; any other shot takes two of them away. */
export interface Used {
  lobs: number;
  top: number;
  spin: number;
}
export const FRESH: Readonly<Used> = { lobs: 0, top: 0, spin: 0 };
export const bends = (kind: string | null) => kind === 'curve' || kind === 'turnaround' || kind === 'snake';
/** How much of the first height, and of the sidespin, is left for the second, third ... one. */
export const LEFT = { lob: [1, 0.88, 0.78, 0.7], lowest: 1.45, spin: [1, 0.72, 0.54, 0.42] } as const;
const left = (l: readonly number[], n: number) => l[Math.min(n, l.length - 1)]!;
export const use = (u: Readonly<Used>, kind: ShotKind, peak: number): Used => ({
  lobs: u.lobs + (kind === 'lob' ? 1 : 0),
  top: kind === 'lob' && !u.lobs ? peak : u.top,
  spin: bends(kind) ? u.spin + 1 : Math.max(0, u.spin - 2),
});

export interface Plan {
  kind: ShotKind;
  speed: number;
  top: number;
  side: number;
  spot: Spot;
  clear: number;
}

export const HOLD = {
  /** From this much charge on it counts as a power shot. */
  counts: 0.25,
  /** The ball has to be about this high for a real smash. Below, the same swing is only a hard drive. */
  smashY: 1.27,
} as const;

const EDGE = 0.13,
  reachX = TABLE.halfW - EDGE;
/** Where they go, x and z being the spot on the other half. The jump smash goes straight to where it is aimed, and a little faster than any other. With this much sidespin the ball bends in the air and jumps aside when it lands.
 *  `from`: hit from the far side it would sweep across the whole table, so the spot moves in by this part of the way. Both are meant to be hard to get back,
 *  about as hard as a smash or a ball into the corner, and never hopeless (`npm run balance:style`). */
export const STYLES: Record<Style, { speed: number; top: number; side: number; x: number; z: number; clear: number; from: number }> = {
  turnaround: { speed: 4.6, top: 0.4, side: 1.1, x: 0.72, z: 1.0, clear: 0.08, from: 0.2 },
  snake: { speed: 4.2, top: 0.15, side: 1.25, x: 0.66, z: 0.85, clear: 0.16, from: 0.2 },
  jump: { speed: 9.6, top: 0.15, side: 0, x: 1, z: 1.0, clear: 0.035, from: 0.3 },
};

/** What no shot for show may go beyond, so that it can always be answered: how far beside the middle it passes the other player, who stands at `z`;
 *  how high the two that bend may fly; and the seconds a jump smash takes at least. Only placement and timing make it hard. */
export const FAIR = { z: COURT.zReady, out: 1.6, high: 1.6, time: 0.42, tries: 6 } as const;

export function planShot(s: Stroke, m: Meeting, contactX: number): Plan {
  if (s.kind === 'jump') {
    const o = STYLES.jump;
    return {
      kind: 'jump',
      speed: o.speed,
      top: o.top,
      side: 0,
      spot: { x: clamp(s.aim * reachX * o.x + contactX * o.from * (1 - Math.abs(s.aim)), -reachX, reachX), z: -o.z },
      clear: o.clear,
    };
  }
  if (isStyle(s.kind)) {
    const o = STYLES[s.kind],
      way = s.aim < 0 ? -1 : 1;
    return {
      kind: s.kind,
      speed: o.speed,
      top: o.top,
      side: o.side * way,
      spot: { x: clamp(o.x * way + contactX * o.from, -reachX, reachX), z: -o.z },
      clear: o.clear,
    };
  }
  // A straight swipe goes rather straight ahead; a full diagonal always finds the corner.
  const x = clamp(s.aim * reachX + contactX * 0.3 * (1 - Math.abs(s.aim)), -reachX, reachX);
  const at = (depth: number): Spot => ({ x, z: -depth });
  const bent = Math.abs(s.curve) >= 0.3 ? s.curve : 0;
  const far = span(m.z, 2.0, 2.7);
  if (s.kind === 'tap') {
    if (m.z > 2.05) return { kind: 'lob', speed: 2.75, top: 0.25, side: 0, spot: at(1.1), clear: 0.75 };
    return { kind: 'block', speed: clamp(2.3 + m.speed * 0.25, 3, 4.3), top: 0.1, side: 0, spot: at(0.85), clear: 0.09 };
  }
  if (!s.up) {
    if (s.pace < 0.22 && !s.charge)
      return { kind: 'drop', speed: lerp(2.35, 2.9, far), top: -0.6, side: bent * 0.6, spot: at(0.34), clear: 0.05 };
    return {
      kind: 'chop',
      speed: lerp(3.1, 3.7, s.pace) + 0.3 * far,
      top: -0.8 - 0.2 * s.charge,
      side: bent * 0.7,
      spot: at(lerp(0.65, 1.05, s.pace)),
      clear: 0.06,
    };
  }
  if (s.charge >= HOLD.counts) {
    const high = span(m.y, 1.0, HOLD.smashY + 0.05);
    const speed = lerp(5.4, 9.4, s.charge) * lerp(0.66, 1, high);
    return {
      kind: m.y >= HOLD.smashY ? 'smash' : 'power',
      speed,
      top: lerp(0.65, 0.2, high),
      side: bent * 0.4,
      spot: at(1.02),
      clear: 0.035,
    };
  }
  // Fast balls lend some of their speed to the reply.
  const lent = clamp((m.speed - 3.6) * 0.12, 0, 0.4);
  if (bent)
    return { kind: 'curve', speed: lerp(3.5, 4.5, s.pace) + lent, top: 0.35, side: clamp(bent * 1.15, -1, 1), spot: at(0.95), clear: 0.09 };
  return {
    kind: 'drive',
    speed: lerp(3.5, 5.3, s.pace) + lent,
    top: lerp(0.5, 0.75, s.pace),
    side: 0,
    spot: at(lerp(0.88, 1.08, s.pace)),
    clear: 0.08,
  };
}

export interface Windows {
  perfect: number;
  good: number;
  ok: number;
}

/** How exact the timing has to be, in seconds before or after the best moment. */
export function windows(s: Stroke, stretch: number, ease: number): Windows {
  const k = ease * (1 - 0.25 * stretch);
  if (s.kind === 'tap') return { perfect: 0.055 * k, good: 0.125 * k, ok: 0.2 * k };
  // Nothing on the screen tells its moment. So it gets the room of an ordinary swipe.
  if (s.kind === 'jump') return { perfect: 0.045 * k, good: 0.1 * k, ok: 0.17 * k };
  if (s.charge >= HOLD.counts) {
    const n = lerp(1, 0.84, s.charge);
    return { perfect: 0.037 * k * n, good: 0.08 * k * n, ok: 0.137 * k * n };
  }
  const n = isStyle(s.kind) ? 0.9 : 1;
  return { perfect: 0.045 * k * n, good: 0.1 * k * n, ok: 0.17 * k * n };
}

/** `e` is how far off the swing was: negative too early, positive too late. */
export function gradeOf(e: number, w: Windows): Grade {
  const a = Math.abs(e);
  if (a <= w.perfect) return 'perfect';
  if (a <= w.good) return 'good';
  return a <= w.ok ? (e < 0 ? 'early' : 'late') : 'miss';
}

/** How badly the ball is hit: 0 inside the perfect window, 0.3 at the edge of good, 1 where the racket only just touches it. */
export function badness(e: number, w: Windows): number {
  const a = Math.abs(e);
  return a <= w.perfect ? 0 : a <= w.good ? 0.3 * span(a, w.perfect, w.good) : 0.3 + 0.7 * span(a, w.good, w.ok);
}

// How strongly the incoming spin shows in the reply, by kind of shot: [topspin makes it rise, backspin makes it sink, sidespin pulls it off line].
// This is the heart of the shot choice. Chops are answered by lifting them or chopping back, never by a plain block; topspin punishes a chop.
const FEELS: Record<ShotKind, [number, number, number]> = {
  drive: [0.25, 0.42, 0.7],
  curve: [0.3, 0.4, 0.5],
  chop: [1, 0.08, 0.8],
  drop: [1, 0.1, 0.8],
  block: [0.3, 1.5, 1],
  lob: [0.3, 0.3, 0.5],
  power: [0.2, 0.5, 0.5],
  smash: [0.1, 0.25, 0.3],
  serve: [0, 0, 0],
  turnaround: [0.25, 0.5, 0.6],
  snake: [0.15, 0.2, 0.4],
  jump: [0.1, 0.25, 0.3],
};

export interface Struck {
  grade: Grade;
  plan: Plan;
  /** How high it will go. */
  peak: number;
  vx: number;
  vy: number;
  vz: number;
  top: number;
  side: number;
}

/** Sends the ball away. `ball` and the result are in the hitter's own frame. */
export function strike(ball: Ball, s: Stroke, m: Meeting, e: number, w: Windows, boost = 1, used: Readonly<Used> = FRESH): Struck {
  const grade = gradeOf(e, w),
    clean = grade === 'perfect',
    plan = planShot(s, m, ball.x);
  const [rise, sink, pull] = FEELS[plan.kind],
    tamed = clean ? 0.4 : 1;
  // Stretching for the ball costs control, though less so with perfect timing. Whoever turns around has to stand well.
  const turned = plan.kind === 'turnaround',
    bad = clamp(badness(e, w) + m.stretch * (turned ? 0.4 : clean ? 0.1 : 0.25));
  const early = e < 0 ? bad : 0,
    late = e < 0 ? 0 : bad;

  // What makes a weak ball: hit late, at full stretch, or chopped although it came with topspin. It floats, lands in the middle
  // of the table and sits up nicely. For the other side that is the invitation to smash.
  const float = clamp(late * 0.95 + m.stretch * (clean && !turned ? 0.5 : 0.8) + Math.max(0, m.top) * rise * 0.6 * tamed);
  plan.speed *= lerp(boost * (clean ? 1.06 : 1), 1, float) * (1 - 0.4 * float); // however hard the opponent plays: a ball that is barely reached is slow
  plan.spot.z = lerp(plan.spot.z, Math.max(plan.spot.z, -0.72), float);
  plan.clear += 0.12 * float;
  plan.top *= 1 - 0.6 * float;

  // The same once more: a lob stays lower, a bent ball bends less, comes further into the middle and jumps aside less.
  const ceiling = plan.kind === 'lob' && used.lobs ? Math.max(LEFT.lowest, used.top * left(LEFT.lob, used.lobs)) : CEILING;
  if (bends(plan.kind) && used.spin) {
    const k = left(LEFT.spin, used.spin);
    plan.side *= k;
    if (isStyle(plan.kind)) plan.spot.x *= lerp(0.4, 1, k);
  }

  // Sidespin pulls it off line. Too early: the racket comes over the ball, so it dives and is pulled across the body. Too late: it slides away outwards.
  let yaw = -m.side * pull * 0.13 * tamed + m.across * (late * 0.19 - early * 0.17);
  const style = isStyle(plan.kind);
  if (plan.kind === 'jump') plan.speed = Math.min(plan.speed, (ball.z + FAIR.z) / FAIR.time);
  const out = () => {
    const L = aimAt(
        ball,
        plan.spot,
        plan.speed,
        plan.top,
        plan.side,
        plan.clear,
        style && plan.kind !== 'jump' ? Math.min(ceiling, Math.max(ball.y + 0.1, FAIR.high)) : ceiling,
      ),
      c = Math.cos(yaw),
      n = Math.sin(yaw);
    // Backspin makes it drop off the racket, unless the stroke lifts it.
    const vy = L.vy + (m.top < 0 ? m.top * sink * 1.15 * tamed : 0) - (early * early * 0.55) / Math.max(0.55, L.time);
    return { vx: L.vx * c - L.vz * n, vy, vz: L.vx * n + L.vz * c };
  };
  let v = out();
  // Bad timing may make a shot for show weaker, never wilder: where the other one stands it is always within reach of somebody who is there.
  for (let i = 0; style && i < FAIR.tries; i++) {
    const x = beside(ball, v, plan);
    if (x <= FAIR.out) break;
    const k = Math.min(0.9, (FAIR.out / x) ** 1.6);
    plan.side *= k;
    plan.spot.x *= lerp(0.5, 1, k);
    yaw *= k;
    v = out();
  }
  return { grade, plan, peak: v.vy > 0 ? ball.y + (v.vy * v.vy) / (2 * BALL.g) : ball.y, ...v, top: plan.top, side: plan.side };
}
const B = newBall();
/** How far beside the middle it passes the other player, or 0 if it never gets there. */
export function beside(from: Ball, v: { vx: number; vy: number; vz: number }, spin: { top: number; side: number }): number {
  Object.assign(B, { x: from.x, y: from.y, z: from.z, vx: v.vx, vy: v.vy, vz: v.vz, top: spin.top, side: spin.side });
  for (let i = 0; i < 400; i++) {
    const touch = stepBall(B, STEP);
    if (B.z < -FAIR.z) return Math.abs(B.x);
    if (touch?.kind === 'floor') return 0;
  }
  return 0;
}
