// The four serves. Whoever swipes right away gets the simple one. Whoever throws the ball first and then meets it gets one of the
// three others, and which one is decided by the same swipes as in a rally: straight up, bent, or down.
import { TABLE } from './constants.ts';
import { clamp, lerp } from './math.ts';
import type { Ball } from './ball.ts';
import { beside, type Stroke } from './shots.ts';
import { aimServe, type Launch, type Spot } from './solver.ts';

export type ServeKind = 'simple' | 'fast' | 'swing' | 'chop';
/** From here on a bend is meant: every thumb draws a slight arc. */
const BENT = 0.3;

export const serveKind = (s: Stroke, thrown: boolean): ServeKind =>
  !thrown || s.kind !== 'swipe' ? 'simple' : !s.up ? 'chop' : Math.abs(s.curve) >= BENT ? 'swing' : 'fast';

export interface ServePlan {
  spot: Spot;
  top: number;
  side: number;
  /** Seconds the flight to the second bounce should take, and how far over the net. */
  soft: number;
  clear: number;
}

/** No serve passes the other player further beside the middle than this: one step more than a style shot, since there is more time. */
const OUT = 1.7;

/** weak: 0 well met .. 1 hardly met at all. Then every kind turns into the same slow, high ball. crisp: 1 at the perfect moment. */
export function planServe(kind: ServeKind, s: Stroke, weak: number, crisp: number, tempo = 1): ServePlan {
  const bent = Math.abs(s.curve) >= BENT ? s.curve : 0,
    down = s.kind === 'swipe' && !s.up,
    x = s.aim * (TABLE.halfW - 0.15) * (1 - 0.6 * weak);
  let top: number, side: number, depth: number, soft: number;
  if (kind === 'fast') {
    top = lerp(1.05, 1.3, s.pace); // topspin pulls it down: the only way to be quick and still hit the table
    side = 0;
    depth = lerp(1.05, 1.22, s.pace);
    soft = 0.4;
  } else if (kind === 'swing') {
    top = 0.35;
    side = Math.sign(bent) * lerp(1, 1.6, clamp((Math.abs(bent) - BENT) / (1 - BENT)));
    depth = lerp(0.8, 1.05, s.pace);
    soft = lerp(0.86, 0.68, s.pace);
  } else if (kind === 'chop') {
    top = -1;
    side = bent * 0.75;
    depth = lerp(0.62, 0.95, s.pace);
    soft = lerp(0.95, 0.8, s.pace);
  } else {
    top = down ? -0.85 : 0.55;
    side = bent * (down ? 0.75 : 1);
    depth = down ? lerp(0.5, 0.95, s.pace) : lerp(0.85, 1.12, s.pace);
    soft = lerp(down ? 0.95 : 0.88, down ? 0.8 : 0.66, s.pace);
  }
  return {
    spot: { x, z: -lerp(depth, 0.75, weak) },
    top: top * (1 - 0.7 * weak) * (1 + 0.15 * crisp),
    side: side * (1 - 0.6 * weak),
    soft: lerp(soft, Math.max(soft, 0.8), weak) / tempo + 0.22 * weak - 0.05 * crisp,
    clear: 0.05 + 0.14 * weak,
  };
}

/** Aims it. One that would end up out of reach bends less and goes less far into the corner: `o` is changed. */
export function launchServe(from: Ball, o: ServePlan): Launch {
  const first = aimServe(from, o.spot, o.top, o.side, o.clear, o.soft);
  let l = first;
  for (let i = 0; i < 8; i++) {
    const x = beside(from, l, o);
    if (x <= OUT) break;
    const k = Math.max(0.6, (OUT / x) ** 1.3);
    o.side *= k;
    o.spot.x *= lerp(0.5, 1, k);
    l = aimServe(from, o.spot, o.top, o.side, o.clear, o.soft, first);
  }
  return l;
}
