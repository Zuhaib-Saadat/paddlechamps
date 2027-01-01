// Whose swipe is it? While the ball rests the thumb is free, and a swipe is a trick or a dance. As soon as there is something to do, it
// belongs to the ball. One must never be taken for the other. Everything here is told on the clock of the match.
import { RELAY, type Match } from '../core/match.ts';
import { TRICK, moveOf } from '../emotes.ts';

/** Seconds after a point in which a swipe still belongs to it: too late for the ball, but not meant as a trick. */
const LATE = 0.25;
/** A swipe that began while the ball rested stays free for so long after this player's own serve has come. */
const UNDER_WAY = 0.4;

/** `open` is always whether anything may be said at all: no menu, no pause, and not switched off. */
export class Idle {
  /** Since when the ball rests. Where the thumb was put down, and whether it was free then. */
  private since = 0;
  private at = 0;
  private free = false;
  /** The thumb rests for the serve, but it is a moment too early to throw the ball up. */
  waits = false;

  /** A match begins, or goes on after a stop. Its clock starts anew, and what was noted on the old one means nothing there. */
  begin(t = 0) {
    this.since = t;
    this.at = 0;
    this.free = this.waits = false;
  }
  /** A point is over. Online the ball may have been dead for a while before the other phone says so. */
  rest(m: Match) {
    this.since = m.goneT >= 0 ? m.goneT : m.t;
  }

  /** Seconds since the last point. */
  rested(m: Match) {
    return m.t - this.since;
  }

  /** The ball rests, and nobody waits for this player. */
  resting(m: Match): boolean {
    return (
      m.phase === 'point' ||
      m.phase === 'over' ||
      (m.phase === 'rally' && m.goneT >= 0) ||
      (m.phase === 'relay' && m.t < this.since + RELAY.hit - 0.15) ||
      (m.phase === 'serve' && m.server === 1 && m.tossT === null)
    );
  }
  /** The ball lies in this player's hand. */
  serving(m: Match): boolean {
    return m.phase === 'serve' && m.server === 0 && m.tossT === null;
  }

  press(m: Match, at: number, open: boolean) {
    this.at = at;
    this.waits = false;
    this.free = open && this.resting(m) && m.t > (m.phase === 'rally' ? m.goneT : this.since) + LATE;
  }
  /** This finger was put down while the ball rested, and it still does. If their own serve has come in the meantime, only a swipe that was already on its way counts. */
  aside(m: Match, at: number, open: boolean): boolean {
    return this.free && ((open && this.resting(m)) || (this.serving(m) && at - this.at <= UNDER_WAY));
  }
  /** With the ball still in the hand only a swipe up serves. Any other one is a dance. */
  dances(m: Match, way: number, open: boolean): boolean {
    return open && this.serving(m) && moveOf(way) !== TRICK;
  }
}
