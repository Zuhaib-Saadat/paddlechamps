export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Where v lies between a and b, as 0..1. */
export const span = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
export const smooth = (k: number) => k * k * (3 - 2 * k);

/** Small seeded random source, so that a match can be replayed and tests always see the same rallies. */
export class Rng {
  private s: number;
  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next();
  }
  /** Roughly normal, spread 1, never beyond 2.6. */
  bell() {
    return clamp((this.next() + this.next() + this.next() + this.next() - 2) * 1.732, -2.6, 2.6);
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]!;
  }
}
