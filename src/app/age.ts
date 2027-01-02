// When the player was born. Everybody is asked once, at the first start, before anything else.
// The question is a neutral one, as the American children's privacy rules and Google Play want it: nothing is filled in,
// and nothing says what the answer is good for. Month and year are enough, the day would only be more than anybody needs.
// The answer stays on this phone: it is never sent, and not in the backup code.

/** Year and month, 1 to 12. */
export interface Born {
  y: number;
  m: number;
}
/** From this age on: playing online. Others see a name there, and the phone of the other player the internet address. */
export const ONLINE_FROM = 13;
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** The years on the dial, the last ones first. */
export const years = (now = new Date()) => Array.from({ length: 120 }, (_, i) => now.getFullYear() - i);

export function readBorn(x: unknown): Born | null {
  const { y, m } = (typeof x === 'object' && x !== null ? x : {}) as Partial<Born>,
    whole = (v: unknown, a: number, b: number): v is number => Number.isInteger(v) && (v as number) >= a && (v as number) <= b;
  return whole(y, 1900, 2200) && whole(m, 1, 12) ? { y, m } : null;
}
/** Full years. In the month of the birthday nobody knows whether it has been yet, so that it counts from the next month on: nobody is let in too early. */
export const ageOf = (b: Born, now = new Date()) => now.getFullYear() - b.y - (now.getMonth() + 1 > b.m ? 0 : 1);
/** Whoever has not answered yet counts as too young. */
export const mayMeet = (b: Born | null, now = new Date()) => !!b && ageOf(b, now) >= ONLINE_FROM;
