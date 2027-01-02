// The short words that pop up around the table: how well a ball was hit, what it was, and why a point was lost.
import type { Extra } from '../core/run.ts';
import type { ServeKind } from '../core/serve.ts';
import type { Grade, ShotKind } from '../core/shots.ts';
import type { Answered } from '../profile.ts';
import type { Tone } from './store.ts';

export const GRADES: Record<Grade, [string, Tone]> = {
  perfect: ['Perfect!', 'gold'],
  good: ['Good', 'green'],
  early: ['Early', 'blue'],
  late: ['Late', 'orange'],
  miss: ['Miss', 'red'],
};
/** Why a style shot has brought more than usual. */
export const OFF: Record<Answered, string> = { easy: '', serve: ' off a serve', fast: ' off a fast ball', smash: ' off a smash' };
export const SHOTS: Partial<Record<ShotKind, string>> = {
  curve: 'Curve',
  chop: 'Chop',
  drop: 'Drop shot',
  block: 'Block',
  lob: 'Lob',
  power: 'Power',
  smash: 'Smash!',
  turnaround: 'Around the world',
  snake: 'Snake',
  jump: 'Jump smash',
};
/** The name of a serve. The simple one needs none. */
export const SERVES: Record<ServeKind, string> = { simple: '', fast: 'Fast serve', swing: 'Swing serve', chop: 'Chop serve' };
/** What the audience thinks of a streak. */
export const PRAISE: Record<number, string> = {
  5: 'Nice!',
  10: 'Great!',
  20: 'Lovely!',
  30: 'Brilliant!',
  50: 'Amazing!',
  75: 'Incredible!',
  100: 'Wow!',
};
export const EXTRAS: Record<Extra, string> = {
  corner: 'Corner!',
  smash: 'Smash!',
  power: 'Power!',
  turnaround: 'Around the world!',
  snake: 'Snake!',
  jump: 'Jump smash!',
};
export const points = (n: number) => n.toLocaleString('en-US');
/** What to do about a ball that was missed, by what went wrong. */
export const MISSED = {
  early: 'Wait for the ring',
  late: 'Swipe a bit sooner',
  reach: 'Run to the ball first',
  idle: 'Swipe when the ring closes',
} as const;
export const LAST_WORDS = {
  missed: ['Missed', ''],
  out: ['Out!', ''],
  net: ['Net!', ''],
  short: ['Too short!', ''],
  bonk: ['Bonk!', 'You swung too early'],
  winner: ['', ''],
  ace: ['Ace', ''],
} as const;
