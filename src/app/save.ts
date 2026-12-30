// What the phone remembers: settings, progress on the tour, and how late this player's swipes arrive.
export interface Settings {
  tilt: 'low' | 'mid' | 'high';
  /** Turn = place (like leaning) or turn = speed (like steering a car). */
  style: 'lean' | 'steer';
  feet: 'full' | 'some' | 'none';
  level: 'easy' | 'normal' | 'pro';
  ring: 'on' | 'fade' | 'off';
  swipe: 'short' | 'normal' | 'long';
  hand: 'right' | 'left';
  sound: number; music: number;
  buzz: boolean; calm: boolean;
  picture: 'auto' | 'sharp' | 'fast';
}
export const DEFAULTS: Settings = { tilt: 'mid', style: 'lean', feet: 'some', level: 'normal', ring: 'on', swipe: 'normal', hand: 'right', sound: 0.8, music: 0.5, buzz: true, calm: false, picture: 'auto' };
/** The words each setting may have. Anything else in an old or broken file is ignored. */
const WORDS: { [K in keyof Settings]?: readonly Settings[K][] } = { tilt: ['low', 'mid', 'high'], style: ['lean', 'steer'], feet: ['full', 'some', 'none'], level: ['easy', 'normal', 'pro'], ring: ['on', 'fade', 'off'], swipe: ['short', 'normal', 'long'], hand: ['right', 'left'], picture: ['auto', 'sharp', 'fast'] };
export interface Saved {
  settings: Settings;
  /** Stars per opponent, 1 to 3. Beaten means at least one. */
  stars: Record<string, number>;
  best: number; learned: boolean; lag: number; racket: string;
}
const KEY = 'pongerchamps';
const fresh = (): Saved => ({ settings: { ...DEFAULTS }, stars: {}, best: 0, learned: false, lag: 0.055, racket: 'hero' });

export function load(): Saved {
  const base = fresh();
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>, s = { ...base.settings } as Record<string, unknown>;
    // Only accept what has the right kind: a broken or old file must never stop the game.
    const num = (v: unknown, d: number, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
    for (const [k, v] of Object.entries(o.settings ?? {})) {
      if (!Object.hasOwn(s, k)) continue; const words = WORDS[k as keyof Settings] as readonly unknown[] | undefined, now = s[k];
      if (words ? words.includes(v) : typeof v === typeof now) s[k] = typeof now === 'number' ? num(v, now, 0, 1) : v;
    }
    const stars: Record<string, number> = {}; for (const [k, v] of Object.entries(o.stars ?? {})) if (typeof v === 'number') stars[k] = Math.min(3, Math.max(0, Math.round(v)));
    return { settings: s as unknown as Settings, stars, best: num(o.best, 0, 0, 1e6), learned: o.learned === true, lag: num(o.lag, base.lag, -0.04, 0.14), racket: typeof o.racket === 'string' ? o.racket : base.racket };
  } catch { return base; }
}
export function store(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: it just will not be remembered */ } }
