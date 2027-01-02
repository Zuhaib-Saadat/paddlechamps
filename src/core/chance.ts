// How good a chance does a ball give whoever gets it? 0: glad to get it back at all, 1: a gift.
// Opponents ask it before they choose a shot, and the ball that was a bad idea wiggles a little. It never changes how anything flies.
// The weights come from a thousand balls that somebody answered in every possible way: how often does the best attack win (npm run balance:chance)?
import { BODY } from './constants.ts';
import { clamp, span } from './math.ts';
import { isStyle, type Grade, type ShotKind } from './shots.ts';

/** A ball as its receiver finds it at the best moment to hit it. */
export interface Offer {
  /** Height. */
  y: number;
  speed: number;
  /** Seconds left until then. */
  time: number;
  /** Metres to run. */
  far: number;
  /** Spin as it left the other racket: + topspin, - backspin. And how much it bends, either way. */
  top: number;
  side: number;
}

export function chance(o: Offer): number {
  // Metres a second it takes to get there comfortably: a walk costs nothing, a sprint spoils a good part of it.
  const run = span(Math.max(0, o.far - BODY.comfy) / Math.max(0.2, o.time - 0.3), 0.5, 2.2);
  return clamp(
    span(o.y, 1.08, 1.28) * // the height decides: only from above can a ball be hit hard and still land
      (1 - 0.5 * span(o.y, 1.45, 1.8)) * // one that has to come down first is harder to time
      (1 - 0.5 * span(o.speed, 3, 4.2)) *
      (1 - 0.45 * clamp(o.top)) *
      (1 - 0.25 * clamp(o.side)) *
      (1 - 0.5 * run),
  );
}

/** From this chance on a ball counts as weak, and how much more is allowed when the ball before it was hard to get. */
export const WEAK = { from: 0.55, full: 0.85, excuse: 0.45 } as const;

/**
 * Was it the wrong shot? 0 no, up to 1 for a gift. Only for a ball that was hit well: one that was hit too early, too late or at full
 * stretch is weak because of that, and the screen has said so already. After a fast ball more is allowed: then getting it back is enough.
 */
export function wrongShot(gift: number, shot: ShotKind, grade: Grade, stretch: number, speedBefore: number): number {
  if (shot === 'serve' || isStyle(shot) || (grade !== 'perfect' && grade !== 'good') || stretch > 0.45) return 0;
  const from = WEAK.from + WEAK.excuse * span(speedBefore, 4.4, 6.5);
  return gift < from ? 0 : 0.4 + 0.6 * span(gift, from, WEAK.full);
}
