// What a player can say without typing: faces, short phrases, and moves with the whole body. Only these, so strangers may use them too.
// The numbers go over the line to other phones, and somebody there may have an older game: never change one, only add new ones.
import type { Mood } from './render/face.ts';
import type { Act } from './render/ponger.ts';

export interface Emote { kind: 'face' | 'word' | 'move'; text: string; act?: Act; /** Seconds. */ len?: number; mood?: Mood }
const FACES: [string, Mood, Act?][] = [['😂', 'happy', 'hop'], ['😎', 'smug'], ['😱', 'shock', 'hop'], ['😭', 'sad', 'sulk'], ['❤️', 'happy', 'hop'], ['🔥', 'effort', 'pump']];
const WORDS: [string, Mood?, Act?][] = [
  ['Hello!', 'happy', 'wave'], ['Good luck!', 'happy', 'bow'], ["Let's go!", 'effort', 'pump'], ['Yes!', 'happy', 'pump'], ['Too easy!', 'smug', 'shrug'], ['Lucky me!', 'happy', 'shrug'],
  ['Nice shot!', 'happy'], ['Oops!', 'shock', 'shrug'], ['So close!', 'sad'], ['What a rally!', 'happy', 'hop'], ['Good game!', 'happy', 'bow'], ['Again!', 'effort', 'pump'], ['Thanks!', 'happy', 'bow'],
  ['Wow!', 'shock', 'hop'], ['My turn now!', 'effort'], ['Well played!', 'happy', 'bow'], ['Phew!', 'shock'], ['You got me!', 'happy', 'shrug'], ["We'll see!", 'smug'], ['Nice try!', 'happy'], ['Next, please!', 'smug', 'wave'],
];
const MOVES: [Act, number, Mood][] = [['trick', 1.3, 'effort'], ['disco', 2, 'happy'], ['twist', 2, 'happy'], ['bow', 1.4, 'happy']];
const WORD = 20, MOVE = 90;

export const EMOTES: ReadonlyMap<number, Emote> = new Map<number, Emote>([
  ...FACES.map(([text, mood, act], i) => [i, { kind: 'face', text, mood, ...(act ? { act } : {}) }] as [number, Emote]),
  ...WORDS.map(([text, mood, act], i) => [WORD + i, { kind: 'word', text, ...(mood ? { mood } : {}), ...(act ? { act } : {}) }] as [number, Emote]),
  ...MOVES.map(([act, len, mood], i) => [MOVE + i, { kind: 'move', text: '', act, len, mood }] as [number, Emote]),
]);
/** The faces on offer, always the same ones in the same place. */
export const FACE_ROW: readonly number[] = FACES.map((_, i) => i);
export const TRICK = MOVE, DISCO = MOVE + 1, TWIST = MOVE + 2, BOW = MOVE + 3;
const word = (s: string) => { const i = WORDS.findIndex(w => w[0] === s); if (i < 0) throw new Error(s); return WORD + i; }, words = (...l: string[]) => l.map(word) as readonly number[];

/** A swipe while the ball rests. way: degrees from straight up, positive to the right. */
export const moveOf = (way: number) => { const a = Math.abs(way); return a <= 48 ? TRICK : a >= 135 ? BOW : way > 0 ? DISCO : TWIST; };

export type Moment = 'start' | 'won' | 'lost' | 'fault' | 'long' | 'next' | 'victory' | 'defeat';
/** Three phrases that fit what has just happened: one tap has to be enough, there are only two seconds. */
export const PHRASES: Record<Moment, readonly number[]> = {
  start: words('Hello!', 'Good luck!', "Let's go!"), won: words('Yes!', 'Too easy!', 'Nice try!'), lost: words('Nice shot!', 'Wow!', 'My turn now!'), fault: words('Oops!', 'So close!', 'My turn now!'),
  long: words('What a rally!', 'Phew!', 'Wow!'), next: words('Next, please!', 'Too easy!', 'Phew!'), victory: words('Good game!', 'Well played!', 'Again!'), defeat: words('Good game!', 'You got me!', 'Again!'),
};

/** What the computer's players answer. */
const ANSWERS: Record<number, readonly number[]> = {
  0: [0, 1], 1: [0, word("We'll see!")], 2: [1, 0], 3: [4, word('Nice try!')], 4: [4], 5: [5, 1],
  [word('Hello!')]: words('Hello!'), [word('Good luck!')]: words('Good luck!', 'Thanks!'), [word("Let's go!")]: [5, word("Let's go!")], [word('Yes!')]: [3, word('My turn now!')], [word('Too easy!')]: words("We'll see!", 'My turn now!'), [word('Lucky me!')]: [0],
  [word('Nice shot!')]: [word('Thanks!'), 1], [word('Oops!')]: [0, word('Lucky me!')], [word('So close!')]: [word('Phew!'), 1], [word('What a rally!')]: [5, word('Phew!')], [word('Good game!')]: words('Good game!', 'Well played!'), [word('Again!')]: [5, word("Let's go!")], [word('Wow!')]: [1, word('Thanks!')],
  [word('My turn now!')]: words("We'll see!"), [word('Well played!')]: words('Thanks!', 'Good game!'), [word('Phew!')]: [0, word('Phew!')], [word('You got me!')]: [1, word('Good game!')], [word('Nice try!')]: [3, word("We'll see!")],
  [TRICK]: [TRICK, word('Wow!'), 2], [DISCO]: [DISCO, 0, 5], [TWIST]: [TWIST, 0], [BOW]: [BOW],
};
/** roll: 0 to 1. Now and then they say nothing. */
export function answer(what: number, roll: number): number | null { const l = ANSWERS[what], i = l ? Math.floor(roll * 1.25 * l.length) : -1; return l?.[i] ?? null; }
