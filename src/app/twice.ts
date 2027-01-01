// Two taps, the second one held, are the crouch for a jump smash. So the first tap may have to wait a moment to see whether it stays alone.
//
// Only a tap that comes too early for the ball waits: it would have been a miss anyway. A tap in time is a block at that very moment.
import type { Match } from '../core/match.ts';
import { tap } from '../core/shots.ts';

/** Seconds from lifting the thumb until it has to be back on the glass. */
export const GAP = 0.3;

export class Twice {
  private kept: { m: Match; at: number; up: number /** The ball was still flying to the other side. */; away: boolean } | null = null;
  /** The thumb that is on the glass now has come down for the second time. */
  second = false;

  /** A tap, from `at` to `up` on the clock of the match. True if it waits for another one. */
  tap(m: Match, at: number, up: number): boolean {
    this.flush();
    if (!m.early(0, tap(), at)) return false;
    this.kept = { m, at, up, away: m.receiver !== 0 };
    return true;
  }
  press(at: number) {
    const k = this.kept;
    this.second = !!k && at - k.up <= GAP;
    if (this.second) this.kept = null;
    else this.flush();
  }
  /** Before every step of the match: the ball does not wait for a second tap. */
  step() {
    const k = this.kept;
    if (!k) return;
    const late = k.away ? null : k.m.late(0, tap());
    if (k.m.t > k.up + GAP || (late !== null && late > -1)) this.flush();
  }
  drop() {
    this.kept = null;
    this.second = false;
  }
  /** It stays alone: it was a tap that came too early, and counts from when it was. */
  private flush() {
    const k = this.kept;
    this.kept = null;
    if (k && k.m.phase === 'rally' && k.away === (k.m.receiver !== 0)) k.m.swing(0, tap(), k.at);
  }
}
