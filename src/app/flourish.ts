// A swipe that sets off too early for the ball may be the beginning of something better: a circle or an S. So nothing is decided yet.
// The body turns along with the thumb, and as soon as the shape is clear (src/input/shape.ts) it is a style shot, or it was too early.
//
// Ordinary shots are never held up by this. A swipe that comes in time for the ball is a shot at that very moment.
import type { Match } from '../core/match.ts';
import { flourish, type Stroke } from '../core/shots.ts';
import type { Shape } from '../input/shape.ts';

export class Flourish {
  /** The swipe that is being watched, and the ball it is meant for: the moment when that was hit, or null while it is still on its way over there. */
  private kept: { m: Match; ball: number | null; stroke: Stroke; at: number; turn: number } | null = null;

  get drawing() {
    return this.kept !== null;
  }
  /** A swipe has set off. True if it is too early to touch the ball: then this takes care of it. Times are on the clock of the match. */
  begin(m: Match, stroke: Stroke, at: number): boolean {
    this.drop();
    if (!m.early(0, stroke, at)) return false;
    m.unwind(0);
    this.kept = { m, ball: m.receiver === 0 ? m.hitT : null, stroke, at, turn: 0 };
    return true;
  }
  /** The swipe goes on and shows better where it was meant to go. */
  refine(stroke: Stroke): boolean {
    const k = this.live();
    if (k) k.stroke = { ...stroke, charge: k.stroke.charge };
    return !!k;
  }
  /** turn: degrees, + clockwise. With the low ball the player stays down instead of turning. */
  bend(turn: number) {
    const k = this.live();
    if (!k) return;
    k.turn = turn;
    k.m.twirl(0, turn / 360);
  }
  /** Now it is clear what it was. A shape that is not quite finished yet counts from the moment when it will be. */
  shape(s: Shape, end: number): Shape['kind'] | null {
    const k = this.live();
    if (!k) return null;
    this.kept = null;
    if (s.kind === 'plain') k.m.swing(0, k.stroke, k.at);
    else k.m.swing(0, flourish(s.kind === 'circle' ? 'turnaround' : 'snake', s.way), end);
    return s.kind;
  }
  /** Before every step of the match: the ball does not wait until a drawing is finished. */
  step() {
    const k = this.live();
    if (!k) return;
    const s = flourish(k.m.incoming[0]?.low ? 'snake' : 'turnaround', k.turn < 0 ? -1 : 1),
      late = k.m.late(0, s);
    if (late !== null && late > 1) {
      this.kept = null;
      k.m.swing(0, s);
    }
  }
  /** Forget it: a pause, another match. */
  drop() {
    if (this.kept) {
      this.kept.m.twirl(0, 0);
      this.kept = null;
    }
  }
  private live() {
    const k = this.kept;
    if (!k) return null;
    if (k.ball === null && k.m.receiver === 0) k.ball = k.m.hitT;
    if (k.m.phase !== 'rally' || (k.ball !== null && (k.m.receiver !== 0 || k.m.hitT !== k.ball))) this.drop();
    return this.kept;
  }
}
