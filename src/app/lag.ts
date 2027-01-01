// Screens, sensors and fingers are late, by a different amount on every phone and for every person. A mistake that is always the
// same is not a mistake, but such a delay. This finds it from how early or late the swipes come, and the game then allows for it.
import { clamp } from '../core/math.ts';

export class Lag {
  /** Seconds that this player's swipes arrive late. */
  value: number;
  private errors: number[] = [];
  constructor(value = 0) {
    this.value = value;
  }

  /** How far off a swipe was, with the present value already taken into account. */
  note(e: number) {
    this.errors.push(e);
    if (this.errors.length > 18) this.errors.shift();
  }

  /** Between two points: moves a careful step towards the middle of the last swipes. */
  learn(): number {
    const l = this.errors;
    if (l.length < 7) return this.value;
    const middle = [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!,
      to = clamp(this.value + clamp(middle * 0.35, -0.012, 0.012), -0.04, 0.14),
      moved = to - this.value;
    this.errors = l.map(e => e - moved);
    this.value = to;
    return to;
  }
}
