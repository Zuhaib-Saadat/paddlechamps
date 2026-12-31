// What a character looks like, as plain data.
export type HairStyle = 'short' | 'quiff' | 'bob' | 'pony' | 'spiky' | 'afro' | 'bun' | 'buns' | 'ring' | 'curly' | 'long' | 'tuft' | 'none';
export type Extra = 'headband' | 'knot' | 'cap' | 'beanie' | 'hardhat' | 'headphones' | 'aviator' | 'laurel' | 'party' | 'crown' | 'glasses' | 'shades' | 'moustache' | 'beard' | 'cape' | 'scarf' | 'bowtie' | 'bag' | 'wristband' | 'medal';
export type Pattern = 'plain' | 'stripes' | 'plaid' | 'vest' | 'band' | 'split' | 'hoops';
/** Pictures on both sides of a racket, what it leaves in the air, and how somebody celebrates. All of it is only for the eye. */
export type Design = 'checkers' | 'melon' | 'pizza' | 'vinyl' | 'galaxy' | 'smile' | 'golden';
export type Trail = 'sparks' | 'bubbles' | 'petals' | 'comet' | 'flames' | 'lightning' | 'rainbow' | 'stars' | 'gold' | 'aurora';
export type Dance = 'hop' | 'guitar' | 'robot' | 'disco' | 'spin';

export interface Look {
  skin: string;
  hair: { style: HairStyle; color: string };
  eyes: 'oval' | 'round' | 'sleepy' | 'fierce';
  brows: { color: string; thick: number };
  lashes?: boolean; freckles?: boolean;
  shirt: string; shirt2: string; pattern: Pattern;
  shorts: string; long?: boolean; socks: string; shoes: string;
  racket: { front: string; back: string; wood: string; design?: Design };
  trail?: Trail; dance?: Dance;
  extras: Partial<Record<Extra, string>>;
  /** 1 is average. */
  tall: number; wide: number; belly: number;
}

export const HERO: Look = {
  skin: '#f0b98d', hair: { style: 'tuft', color: '#7a4426' }, eyes: 'oval', brows: { color: '#5a3320', thick: 1 },
  shirt: '#ff7a1a', shirt2: '#ffffff', pattern: 'band', shorts: '#1c3f8f', socks: '#ffffff', shoes: '#ffffff',
  racket: { front: '#e2263c', back: '#20222b', wood: '#d9a25f' }, extras: { headband: '#ffffff', knot: '#ffffff', wristband: '#ffffff' }, tall: 1, wide: 1, belly: 0,
};
/** Whoever plays from another phone: the same hero in other clothes, so that nobody mixes the two up. */
export const FRIEND: Look = { ...HERO, hair: { style: 'quiff', color: '#2b2f45' }, brows: { color: '#22263a', thick: 1.1 }, shirt: '#8b4fe0', shorts: '#23264a', racket: { front: '#1f8fe0', back: '#20222b', wood: '#d9a25f' }, extras: { headband: '#ffd23e', knot: '#ffd23e', wristband: '#ffd23e' } };
