// Learning by playing: a real rally with a patient opponent, and one small goal at a time.
import type { Player as Style } from '../core/brain.ts';
import { TABLE, type Side } from '../core/constants.ts';
import type { GameEvent, Match } from '../core/match.ts';
import { DISCO, TRICK, TWIST } from '../emotes.ts';
import type { ServeKind } from '../core/serve.ts';
import { isStyle } from '../core/shots.ts';
import type { Gesture } from './store.ts';

const coach = (o: Partial<Style['taste']>, tempo = 0.74, back = 0.3): Style => ({
  skill: { react: 0.2, legs: 2, slip: 0, read: 1, place: 0.05, tempo, power: 0.2 },
  taste: { drive: 0, curve: 0, chop: 0, drop: 0, block: 0, lob: 0, hard: 0, smash: 0, ...o },
  habit: { back, serveChop: 0, serveCurve: 0 },
});
const easy = coach({ drive: 1 });

export interface Step {
  title: string;
  text: string;
  keys?: string;
  show: Gesture;
  need: number;
  /** How the coach plays. Null: they only watch, so that the next try comes at once. */
  style: Style | null;
  server: Side | null;
  /** Spots on the floor to run to, in the player's own frame. */
  spots?: [number, number][];
  /** Does this event bring the goal closer? */
  counts?: (e: GameEvent, m: Match) => boolean;
  nudge?: string;
  /** Only answers to a ball that wiggles count. */
  gift?: boolean;
  /** Every one of these serves has to land once. */
  each?: ServeKind[];
  /** What to say after a serve without a throw, where a thrown ball is wanted. */
  simple?: string;
  /** Here the ball rests: swipes are tricks, or everything there is to say is on offer. */
  says?: 'move' | 'any';
  /** Only swipes that begin in the lower part of the screen count. */
  low?: boolean;
  /** A style shot: tips for when it does not work yet, by what went wrong. */
  flair?: {
    /** Something else came of it. */ plain: string;
    /** Only for balls that bounce high enough to jump for. */
    top?: boolean;
    /** Hit in the usual place instead of the purple one. */
    high?: string;
    early: string;
    late: string;
  };
}
/** Swipes should begin below this part of the picture: there the thumb covers nothing. */
export const LOW = 0.55;
const TOO_HIGH = "Good hit! Now start lower down, so your thumb doesn't hide the ball.";
const mine = (e: GameEvent): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit' && e.side === 0;
const ok = (g: string) => g === 'perfect' || g === 'good';

export const STEPS: Step[] = [
  {
    title: 'Turn to run',
    text: 'Turn the phone like a steering wheel and run into the circles.',
    keys: 'Run into the circles with A and D, or with the arrow keys.',
    show: 'turn',
    need: 3,
    style: null,
    server: null,
    spots: [
      [1.25, 1.95],
      [-1.25, 1.95],
      [0.7, 1.95],
    ],
  },
  {
    title: 'Tip to step',
    text: 'Tip the phone forward to step up to the table, and back to step away.',
    keys: 'Press W to step up to the table, and S to step away.',
    show: 'tip',
    need: 3,
    style: null,
    server: null,
    spots: [
      [0, 1.65],
      [0, 2.8],
      [0, 1.65],
    ],
  },
  {
    title: 'Swipe to hit',
    text: "Keep your thumb down here so it doesn't hide the ball. Swipe up when the ring reaches the white circle.",
    keys: 'Drag the mouse up when the ring reaches the white circle.',
    show: 'up',
    need: 4,
    style: easy,
    server: 1,
    low: true,
    counts: e => mine(e) && ok(e.grade),
    nudge: 'Watch the ring, not the ball.',
  },
  {
    title: 'Aim',
    text: 'The ball goes where you swipe. Hit two to the left and two to the right.',
    show: 'aim',
    need: 4,
    style: easy,
    server: 1,
    nudge: 'Point your swipe at the corner you want.',
  },
  {
    title: 'Chop',
    text: 'Swipe down for backspin. The ball stays low and slow, and its trail is blue.',
    show: 'down',
    need: 2,
    style: easy,
    server: 1,
    counts: e => mine(e) && (e.shot === 'chop' || e.shot === 'drop') && e.grade !== 'late',
  },
  {
    title: 'Bend it',
    text: 'Swipe up in a curve and the ball bends the same way.',
    show: 'curve',
    need: 2,
    style: easy,
    server: 1,
    counts: e => (mine(e) || (e.type === 'refined' && e.side === 0)) && e.shot === 'curve',
    nudge: 'Make it a clear curve, like a banana.',
  },
  {
    title: 'Lean in',
    text: 'This ball is short, so tip the phone forward to lean over the table. Then swipe.',
    keys: 'This ball is short, so hold W to lean over the table. Then drag.',
    show: 'tip',
    need: 2,
    style: coach({ drop: 1 }, 0.9),
    server: 1,
    counts: e => mine(e) && e.shot !== 'serve' && e.z < 1.05,
    nudge: 'Lean in a bit sooner, as soon as you see that the ball is short.',
  },
  {
    title: 'High balls',
    text: 'Stand in the circle on the floor and wait for the ball to come down. Swipe when the ring closes.',
    show: 'up',
    need: 2,
    style: coach({ lob: 1 }, 0.8, 1),
    server: 1,
    counts: (e, m) => mine(e) && ok(e.grade) && m.met,
    nudge: 'While the ring is broken into pieces, wait. Swipe when a second ring closes on it.',
  },
  {
    title: 'Smash!',
    text: 'Same high ball, but now hit it hard. Put your thumb down early and hold it. Swipe up when the gold ring closes.',
    keys: 'Same high ball, but now hit it hard. Press the mouse button early and hold it. Drag up when the gold ring closes.',
    show: 'hold',
    need: 2,
    style: coach({ lob: 1 }, 0.8, 1),
    server: 1,
    counts: e => mine(e) && e.shot === 'smash' && e.grade !== 'late' && e.grade !== 'early',
    nudge: 'Hold as soon as the ball comes, and keep holding until the ring closes.',
  },
  {
    title: 'Block',
    text: "No time to swing? Just tap. It's the safest answer to a smash.",
    show: 'tap',
    need: 2,
    style: {
      ...coach({ hard: 1, smash: 1, drive: 0.4 }, 1.02, 0.4),
      skill: { react: 0.2, legs: 2, slip: 0, read: 1, place: 0, tempo: 1, power: 0.8 },
    },
    server: 1,
    counts: e => mine(e) && (e.shot === 'block' || e.shot === 'lob'),
  },
  {
    title: 'Weak balls',
    text: 'When a ball wiggles, they picked the wrong shot. Hold, then swipe up and hit it hard. Your ball wiggles too when you get it wrong.',
    keys: 'When a ball wiggles, they picked the wrong shot. Hold, then drag up and hit it hard. Your ball wiggles too when you get it wrong.',
    show: 'hold',
    need: 2,
    style: coach({ chop: 1, block: 1 }),
    server: 1,
    gift: true,
    counts: e => mine(e) && (e.shot === 'power' || e.shot === 'smash') && ok(e.grade),
    nudge: 'Only the ones that wiggle count. Hold as soon as you see it.',
  },
  {
    title: 'Serve',
    text: 'Hold your thumb down to throw the ball up, then swipe when the ring closes.',
    keys: 'Hold the button to throw the ball up, then drag when the ring closes.',
    show: 'serve',
    need: 2,
    style: null,
    server: 0,
    counts: e => mine(e) && e.shot === 'serve' && e.serve !== 'simple',
    simple: 'A quick swipe is fine in a match. Now hold first, so the ball goes up.',
  },
  {
    title: 'Three serves',
    text: 'Throw the ball, then swipe up for a fast serve, in a curve for a swing serve, or down for a chop serve.',
    keys: 'Throw the ball, then drag up for a fast serve, in a curve for a swing serve, or down for a chop serve.',
    show: 'serve',
    need: 3,
    style: null,
    server: 0,
    each: ['fast', 'swing', 'chop'],
    simple: 'Hold your thumb down first, so the ball goes up.',
  },
  {
    title: 'Show off',
    text: 'Your thumb is free between points. Swipe up to throw your racket, then sideways to dance.',
    keys: 'Between points, drag up to throw your racket, then sideways to dance.',
    show: 'dance',
    need: 2,
    style: null,
    server: null,
    says: 'move',
    nudge: 'Now swipe sideways to dance.',
  },
  {
    title: 'Emotes',
    text: 'Tap a sticker or a phrase to send it. There are lots more behind the orange button.',
    show: 'choose',
    need: 1,
    style: null,
    server: null,
    says: 'any',
  },
];

/** Shots for show, for whoever knows the basics. */
export const FLAIR: Step[] = [
  {
    title: 'Around the world',
    text: 'Draw a circle with your thumb, either way round. Start when the ring appears and finish when it closes.',
    keys: 'Drag a circle with the mouse, either way round. Start when the ring appears and finish when it closes.',
    show: 'circle',
    need: 3,
    style: easy,
    server: 1,
    counts: e => mine(e) && e.shot === 'turnaround' && ok(e.grade),
    flair: {
      plain: 'Start as soon as the ring appears, and draw the circle all the way round.',
      early: 'Bonk! Finish the circle when the ring closes, not before.',
      late: 'A bit too late. Start as soon as the ring appears.',
    },
  },
  {
    title: 'Snake',
    text: 'This ball is slow. Step back into the purple circle, let it drop, then draw an S as the ring closes.',
    show: 'snake',
    need: 2,
    style: coach({ chop: 1 }, 0.74, 0.6),
    server: 1,
    counts: e => mine(e) && e.shot === 'snake' && ok(e.grade),
    flair: {
      plain: 'Draw an S. It bends one way, then the other.',
      high: 'Step further back. When the ring turns purple, the ball is low enough.',
      early: 'Bonk! Let the ball drop first, and finish the S when the ring closes.',
      late: 'A bit too late. Start the S sooner.',
    },
  },
  // First only the thumb, then the moment: both at once is too much.
  {
    title: 'Jump smash',
    text: 'On a high ball, tap, then press again straight away and hold to crouch. Swipe up to jump.',
    keys: 'On a high ball, click, then press again straight away and hold to crouch. Drag up to jump.',
    show: 'jump',
    need: 2,
    style: coach({ lob: 1 }, 0.8, 1),
    server: 1,
    counts: e => e.type === 'swing' && e.side === 0 && e.shot === 'jump',
    flair: {
      top: true,
      plain: 'That was a normal shot. Tap once, then press again straight away and hold.',
      early: "That's the move! Next you'll learn when to swipe.",
      late: "That's the move! Next you'll learn when to swipe.",
    },
  },
  {
    title: 'Perfect jump',
    text: "There's no ring for this one. Crouch, then swipe up when the ball is at the very top of its bounce.",
    show: 'jump',
    need: 2,
    style: coach({ lob: 1 }, 0.8, 1),
    server: 1,
    counts: e => mine(e) && e.shot === 'jump' && ok(e.grade),
    flair: {
      top: true,
      plain: "Tap first, then hold. Without the tap it's just a normal shot.",
      early: 'Too early. The ball was still going up, so wait until it stops.',
      late: 'Too late. The ball was already falling, so swipe a bit sooner.',
    },
  },
];

/** How a serve is swiped once the ball is in the air. */
const SWIPES: Record<ServeKind, Gesture> = { simple: 'up', fast: 'up', swing: 'curve', chop: 'down' };

/** Follows the pupil through the steps. */
export class Lesson {
  n = 0;
  done = 0;
  praise = 0;
  readonly steps: readonly Step[];
  constructor(steps: readonly Step[] = STEPS) {
    this.steps = steps;
  }
  /** Set before every swipe: did it begin low enough? */
  low = true;
  private high = false;
  private left = 0;
  private right = 0;
  private wrong = 0;
  /** What was shown off already: the racket, a dance. */
  private shown = new Set<string>();
  /** The ball from over there wiggled. */
  private gift = false;
  /** The serve that is in the air. */
  private served: ServeKind | null = null;
  /** One shot counts once: when the ball is hit, or a moment later, when the rest of the swipe has corrected it. */
  private fresh = false;
  private late = false;
  /** What to do better, after a style shot that did not work. */
  private tip: string | null = null;
  /** Could the ball that is on its way be left to drop? If not, there is nothing to say about it. */
  private droppable = false;
  private swung = false;
  get step() {
    return this.steps[this.n]!;
  }
  /** The gesture on the card: first up for the racket, then sideways for the dance. */
  get show(): Gesture {
    const next = this.step.each?.find(k => !this.shown.has(k));
    return next ? SWIPES[next] : this.step.says === 'move' && !this.shown.has('racket') ? 'trick' : this.step.show;
  }
  get spot(): [number, number] | null {
    return this.step.spots?.[this.done] ?? null;
  }
  /** Returns true when the goal of this step has just been reached. */
  on(e: GameEvent, m: Match): boolean {
    const s = this.step;
    if (this.praise > 0 || this.done >= s.need) return false;
    if (mine(e)) {
      this.fresh = e.shot !== 'serve' || s.show === 'serve';
      this.late = e.grade === 'late';
    } else if (e.type === 'refined' && !this.fresh) return false;
    if (s.flair) this.advise(s.flair, e, m);
    if (mine(e) && s.low) {
      if (!this.low) {
        this.high = true;
        return false;
      }
      this.high = false;
    }
    if (e.type === 'hit' || e.type === 'refined') this.served = e.side === 0 && e.shot === 'serve' ? (e.serve ?? null) : null;
    if (s.simple && mine(e) && e.shot === 'serve') this.tip = e.serve === 'simple' ? s.simple : null;
    let hit = false;
    if (s.each) {
      // It counts when it lands over there, and by then the whole swipe is known.
      if (e.type === 'bounce' && e.side === 1 && this.served && s.each.includes(this.served) && !this.shown.has(this.served)) {
        this.shown.add(this.served);
        hit = true;
      }
    } else if (s.show === 'aim') {
      if ((mine(e) || (e.type === 'refined' && e.side === 0)) && this.fresh && !this.late) {
        const land = m.path?.touches.find(t => t.touch.kind === 'table')?.touch,
          x = land && land.kind === 'table' ? land.x / TABLE.halfW : 0;
        if (x < -0.25 && this.left < 2) {
          this.left++;
          hit = true;
        } else if (x > 0.25 && this.right < 2) {
          this.right++;
          hit = true;
        }
      }
    } else hit = (!s.gift || this.gift) && (s.counts?.(e, m) ?? false);
    if (e.type === 'hit') this.gift = e.side === 1 && m.weak > 0;
    if (hit) {
      this.done++;
      this.wrong = 0;
      this.fresh = false;
      this.tip = null;
      return this.done >= s.need;
    }
    if (e.type === 'point' && e.winner === 1) this.wrong++;
    return false;
  }
  private advise(f: NonNullable<Step['flair']>, e: GameEvent, m: Match) {
    if (e.type === 'hit' && e.side === 1) {
      this.droppable = !!(f.top ? m.incoming[0]?.top : m.incoming[0]?.deep);
      this.swung = false;
    }
    if (e.type === 'swing' && e.side === 0) this.swung = true;
    if ((f.high || f.top) && !this.droppable) return;
    if (mine(e) && e.shot !== 'serve')
      this.tip = !isStyle(e.shot) ? (f.high && e.y > 0.75 ? f.high : f.plain) : e.grade === 'early' ? f.early : f.late;
    else if (e.type === 'whiff' && e.side === 0 && e.why !== 'reach') {
      const k = m.players[0].swing?.stroke.kind;
      this.tip = f.top && k !== 'jump' ? f.plain : e.why === 'late' ? f.late : k && isStyle(k) ? f.early : f.plain;
    } else if (e.type === 'point' && e.winner === 1 && e.by && !this.swung) this.tip = f.late;
  }
  /** The player has said or shown something while the ball rests. Returns true when the goal of this step has just been reached. */
  said(what: number, swiped: boolean): boolean {
    const s = this.step;
    if (!s.says || this.praise > 0 || this.done >= s.need) return false;
    if (s.says === 'any') {
      if (swiped) return false;
    } else {
      const k = what === TRICK ? 'racket' : what === DISCO || what === TWIST ? 'dance' : '';
      if (!k || this.shown.has(k)) return false;
      this.shown.add(k);
    }
    this.done++;
    return this.done >= s.need;
  }
  /** The player stands on the spot. */
  reach(x: number, z: number): boolean {
    const p = this.spot;
    if (!p || this.praise > 0 || Math.hypot(x - p[0], (z - p[1]) * 0.8) > 0.2) return false;
    this.done++;
    return true;
  }
  get complete() {
    return this.done >= this.step.need;
  }
  get nudge() {
    return this.tip
      ? this.tip
      : this.high
        ? TOO_HIGH
        : this.wrong >= 3 || (this.step.says === 'move' && this.shown.has('racket') && this.done < this.step.need)
          ? (this.step.nudge ?? null)
          : null;
  }
  next(): boolean {
    this.done = this.left = this.right = this.wrong = 0;
    this.shown.clear();
    this.served = null;
    this.high = false;
    this.tip = null;
    this.n++;
    return this.n < this.steps.length;
  }
}
