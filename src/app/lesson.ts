// Learning by playing: a real rally with a patient opponent, and one small goal at a time.
import type { Player as Style } from '../core/brain.ts';
import { TABLE, type Side } from '../core/constants.ts';
import type { GameEvent, Match } from '../core/match.ts';
import type { Gesture } from './store.ts';

const coach = (o: Partial<Style['taste']>, tempo = 0.74, back = 0.3): Style => ({ skill: { react: 0.2, legs: 2, slip: 0, read: 1, place: 0.05, tempo, power: 0.2 }, taste: { drive: 0, curve: 0, chop: 0, drop: 0, block: 0, lob: 0, hard: 0, smash: 0, ...o }, habit: { back, serveChop: 0, serveCurve: 0 } });
const easy = coach({ drive: 1 });

export interface Step {
  title: string; text: string; keys?: string; show: Gesture; need: number;
  /** How the coach plays. Null: they only watch, so that the next try comes at once. */
  style: Style | null; server: Side | null;
  /** Spots on the floor to run to, in the player's own frame. */
  spots?: [number, number][];
  /** Does this event bring the goal closer? */
  counts?: (e: GameEvent, m: Match) => boolean;
  nudge?: string;
}
const mine = (e: GameEvent): e is Extract<GameEvent, { type: 'hit' }> => e.type === 'hit' && e.side === 0;
const ok = (g: string) => g === 'perfect' || g === 'good';

export const STEPS: Step[] = [
  { title: 'Turn to run', text: 'Turn the phone like a steering wheel. Run into the glowing circles.', keys: 'Run into the glowing circles with A and D (or the arrow keys).', show: 'turn', need: 3, style: null, server: null, spots: [[1.05, 1.95], [-1.05, 1.95], [0.7, 1.95]] },
  { title: 'Tip to step', text: 'Tip the phone forward to step to the table, back to step away.', keys: 'W steps to the table, S steps away from it.', show: 'tip', need: 3, style: null, server: null, spots: [[0, 1.65], [0, 2.8], [0, 1.65]] },
  { title: 'Swipe to hit', text: 'Swipe up at the moment the ring closes on the white circle.', keys: 'Drag the mouse up at the moment the ring closes on the white circle.', show: 'up', need: 4, style: easy, server: 1, counts: e => mine(e) && ok(e.grade), nudge: 'Watch the ring, not the ball.' },
  { title: 'Aim', text: 'The ball goes where you swipe. Hit two to the left and two to the right.', show: 'aim', need: 4, style: easy, server: 1, nudge: 'Swipe diagonally, towards the corner you want.' },
  { title: 'Chop', text: 'Swipe down for backspin: the ball stays low and slow, with a blue trail.', show: 'down', need: 2, style: easy, server: 1, counts: e => mine(e) && (e.shot === 'chop' || e.shot === 'drop') && e.grade !== 'late' },
  { title: 'Bend it', text: 'Swipe up in a curve. The ball bends the way you drew it.', show: 'curve', need: 2, style: easy, server: 1, counts: e => (mine(e) || (e.type === 'refined' && e.side === 0)) && e.shot === 'curve', nudge: 'Draw a clear arc, like a banana.' },
  { title: 'Smash!', text: 'High ball, golden ring: put your thumb down early, hold it, then swipe up as the ring closes.', keys: 'High ball, golden ring: press the mouse button early, hold it, then drag up as the ring closes.', show: 'hold', need: 2, style: coach({ lob: 1 }, 0.8, 1), server: 1, counts: e => mine(e) && e.shot === 'smash' && e.grade !== 'late' && e.grade !== 'early', nudge: 'Thumb down as soon as the ball comes, and keep it there.' },
  { title: 'Block', text: 'No time to swing? Just tap. It is the safest shot against a smash.', show: 'tap', need: 2, style: { ...coach({ hard: 1, smash: 1, drive: 0.4 }, 1.02, 0.4), skill: { react: 0.2, legs: 2, slip: 0, read: 1, place: 0, tempo: 1, power: 0.8 } }, server: 1, counts: e => mine(e) && (e.shot === 'block' || e.shot === 'lob') },
  { title: 'Serve', text: 'Put your thumb down to throw the ball up, then swipe as the ring closes. A quick swipe works too.', keys: 'Press to throw the ball up, then drag as the ring closes. A quick flick works too.', show: 'serve', need: 3, style: null, server: 0, counts: e => mine(e) && e.shot === 'serve' },
];

/** Follows the pupil through the steps. */
export class Lesson {
  n = 0; done = 0; praise = 0;
  private left = 0; private right = 0; private wrong = 0;
  /** One shot counts once: when the ball is hit, or a moment later, when the rest of the swipe has corrected it. */
  private fresh = false; private late = false;
  get step() { return STEPS[this.n]!; }
  get spot(): [number, number] | null { return this.step.spots?.[this.done] ?? null; }
  /** Returns true when the goal of this step has just been reached. */
  on(e: GameEvent, m: Match): boolean {
    const s = this.step; if (this.praise > 0 || this.done >= s.need) return false;
    if (mine(e)) { this.fresh = e.shot !== 'serve' || s.show === 'serve'; this.late = e.grade === 'late'; } else if (e.type === 'refined' && !this.fresh) return false;
    let hit = false;
    if (s.show === 'aim') { if ((mine(e) || (e.type === 'refined' && e.side === 0)) && this.fresh && !this.late) { const land = m.path?.touches.find(t => t.touch.kind === 'table')?.touch, x = land && land.kind === 'table' ? land.x / TABLE.halfW : 0; if (x < -0.25 && this.left < 2) { this.left++; hit = true; } else if (x > 0.25 && this.right < 2) { this.right++; hit = true; } } }
    else hit = s.counts?.(e, m) ?? false;
    if (hit) { this.done++; this.wrong = 0; this.fresh = false; return this.done >= s.need; }
    if (e.type === 'point' && e.winner === 1) this.wrong++;
    return false;
  }
  /** The player stands on the spot. */
  reach(x: number, z: number): boolean { const p = this.spot; if (!p || this.praise > 0 || Math.hypot(x - p[0], (z - p[1]) * 0.8) > 0.2) return false; this.done++; return true; }
  get complete() { return this.done >= this.step.need; }
  get nudge() { return this.wrong >= 3 ? this.step.nudge ?? null : null; }
  next(): boolean { this.done = this.left = this.right = this.wrong = 0; this.n++; return this.n < STEPS.length; }
}
