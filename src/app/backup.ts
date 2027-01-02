// Progress as a code to copy: it takes everything to another phone, or brings it back when the browser has forgotten it.
import { mayMeet } from './age.ts';
import { standing } from '../profile.ts';
import { parse, store, whole, type Saved } from './save.ts';

const HEAD = 'PC1.';
/** Not against cheating, only against a code that was cut off or mistyped. */
const check = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(36);
};
const pack64 = (s: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const open64 = (s: string) =>
  new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)),
  );

/** Everything but how late the swipes of this one phone arrive, and when the player was born: a code goes through other hands. */
export function pack(s: Saved): string {
  const { lag: _, born: __, ...o } = whole(s),
    body = pack64(JSON.stringify(o));
  return `${HEAD}${body}.${check(body)}`;
}
/** What is in a code, or null. Whatever a messenger has put around or into it, spaces and line breaks, does no harm. */
export function unpack(text: string): Record<string, unknown> | null {
  const m = /PC1\.([A-Za-z0-9_-]+)\.([a-z0-9]+)/.exec(text.replace(/\s+/g, ''));
  if (!m || check(m[1]!) !== m[2]) return null;
  try {
    const o: unknown = JSON.parse(open64(m[1]!));
    return typeof o === 'object' && o !== null && !Array.isArray(o) ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
/** Goes the same way as any saved game, so that nothing odd gets through. */
export function look(text: string): { saved: Saved; level: number; coins: number; style: number } | null {
  const o = unpack(text);
  if (!o) return null;
  const saved = parse(JSON.stringify(o));
  return { saved, level: standing(saved.me.xp).n, coins: saved.me.coins, style: saved.me.style };
}
/** Takes the place of what is on this phone, also in the memory of the game: whatever it still writes down before it starts anew is the right thing. */
export function restore(text: string, into: Saved): boolean {
  const l = look(text);
  if (!l) return false;
  // Whoever is too young for playing online does not take over friends either.
  Object.assign(into, l.saved, { lag: into.lag, born: into.born }, mayMeet(into.born) ? {} : { desk: '', pals: false });
  store(into);
  return true;
}
