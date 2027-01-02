// The way through the endless rally: who comes when and where, and how good they normally are. Decided by a seed, so that every
// run is a little different. How much better or worse they play for this player and in this run is up to the director (director.ts).
import type { Player as Style, Skill } from './core/brain.ts';
import { Rng, clamp, lerp } from './core/math.ts';
import { PLACES, type PlaceId } from './render/places.ts';
import { rival, type Rival } from './roster.ts';

export interface Stop {
  n: number;
  rival: Rival;
  place: PlaceId;
}

/** They come in groups, from easy to hard, mixed inside each group. The champion always closes the round. */
const GROUPS = [['gramps', 'polly'], ['chip', 'dizzy'], ['brick', 'skye', 'smashley'], ['grand']] as const;
export const ROUND = 8;
/** The first round ends in the Dome; the second begins somewhere nobody has seen before. */
const FIRST: PlaceId[] = ['hall', 'forest', 'beach', 'disco', 'sunset', 'moonlight', 'evening'];

/** In the first round they play as on the tour, but the first ones take it easier: everybody should get going. */
const early = (s: Skill, n: number): Skill => {
  const k = clamp((n - 1) / 5);
  return { ...s, slip: s.slip * lerp(1, 0.9, k), tempo: s.tempo * lerp(0.94, 1, k), place: Math.max(s.place, 0.24) };
};
/** After that nobody is easy any more: they keep their character, but play like champions, and better each time. */
export function late(s: Skill, n: number): Skill {
  const k = n - ROUND,
    up = 1 - Math.exp(-k / 14);
  return {
    react: lerp(0.18, 0.12, up),
    legs: lerp(1.75, 2.6, up),
    slip: Math.max(0.012, 0.1 * 0.91 ** k),
    read: lerp(0.9, 1, up),
    place: lerp(0.55, 0.92, up),
    tempo: 1.02 + 0.02 * k,
    power: Math.max(s.power, lerp(0.6, 1, up)),
    grit: lerp(0.85, 1, up),
    flair: Math.max(s.flair ?? 0, lerp(0.28, 0.5, up)),
    nose: lerp(0.9, 1, up),
  };
}
/** Somebody who takes it easy: slower, less exact, less of a runner. */
const lazy = (s: Skill): Skill => ({
  ...s,
  react: s.react + 0.1,
  legs: s.legs * 0.85,
  slip: Math.min(0.75, s.slip * 1.3 + 0.1),
  place: s.place * 0.4,
  tempo: s.tempo * 0.88,
  grit: (s.grit ?? 0) * 0.5,
  flair: (s.flair ?? 0) * 0.5,
  nose: (s.nose ?? 0) * 0.5,
});
/** Opponent n of the way. push: 0 as they normally are, up to 1 like a champion of the second round, down to -1 taking it easy. Their taste, and so their character, stays. */
export function tuned(r: Rival, n: number, push = 0): Style {
  const base: Skill = n <= ROUND ? { ...early(r.style.skill, n), grit: r.grit } : late(r.style.skill, n),
    to = push > 0 ? late(r.style.skill, Math.max(n, ROUND) + 10) : lazy(base),
    k = Math.min(1, Math.abs(push));
  return {
    ...r.style,
    skill: {
      react: lerp(base.react, to.react, k),
      legs: lerp(base.legs, to.legs, k),
      slip: lerp(base.slip, to.slip, k),
      read: lerp(base.read, to.read, k),
      place: lerp(base.place, to.place, k),
      tempo: lerp(base.tempo, to.tempo, k),
      power: lerp(base.power, to.power, k),
      grit: lerp(base.grit ?? 0, to.grit ?? 0, k),
      flair: lerp(base.flair ?? 0, to.flair ?? 0, k),
      nose: lerp(base.nose ?? 0, to.nose ?? 0, k),
    },
  };
}

/** Warming up: the ring is more forgiving at first and has its normal width from the sixth opponent on. */
export const warm = (n: number) => lerp(1.3, 1, clamp((n - 1) / 5));

export class Road {
  private rng: Rng;
  private stops: Stop[] = [];
  private gentle: boolean;
  /** gentle: the very first run always begins with Gramps in the village hall. */
  constructor(seed: number, gentle = false) {
    this.rng = new Rng(seed);
    this.gentle = gentle;
  }
  /** Stop number n, counted from 1. */
  stop(n: number): Stop {
    while (this.stops.length < n) this.round();
    return this.stops[n - 1]!;
  }

  private mix<T>(l: readonly T[]): T[] {
    const a = [...l];
    for (let i = a.length - 1; i > 0; i--) {
      const k = Math.floor(this.rng.next() * (i + 1));
      [a[i], a[k]] = [a[k]!, a[i]!];
    }
    return a;
  }
  private round() {
    const lap = this.stops.length / ROUND,
      who = GROUPS.flatMap((g, i) => (lap === 0 && i === 0 && this.gentle ? [...g] : this.mix(g)));
    const where: PlaceId[] =
      lap === 0 && this.gentle
        ? ['hall', ...this.mix(FIRST.slice(1))]
        : lap === 0
          ? this.mix(FIRST)
          : ['orbit', ...this.mix(FIRST).slice(0, ROUND - 2)];
    // The same building twice in a row would not feel like a new place.
    const same = (a: PlaceId | undefined, b: PlaceId | undefined) => !!a && !!b && PLACES[a].arena === PLACES[b].arena;
    for (let i = 1; i < where.length; i++)
      if (same(where[i - 1], where[i])) {
        const k = where.findIndex(
          (_, q) =>
            q > 0 &&
            q !== i &&
            !same(where[q], where[i - 1]) &&
            !same(where[q], where[i + 1]) &&
            !same(where[i], where[q - 1]) &&
            !same(where[i], where[q + 1]),
        );
        if (k > 0) [where[i], where[k]] = [where[k]!, where[i]!];
      }
    where.push('dome');
    who.forEach((id, i) => {
      const n = this.stops.length + 1,
        r = rival(id);
      this.stops.push({ n, rival: r, place: where[i]! });
    });
  }
}
