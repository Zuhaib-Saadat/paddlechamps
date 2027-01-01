// The eight opponents: how they play, how they look, what they say. Each one is built around a single idea that teaches something.
import type { Player as Style } from './core/brain.ts';
import type { ArenaName } from './render/arenas.ts';
import type { Look } from './render/looks.ts';

export interface Rival {
  id: string; name: string; short: string; job: string; arena: ArenaName;
  /** What they say before the match, and what the player should know about them. */
  says: string; tip: string;
  won: string; lost: string;
  color: string; style: Style; look: Look;
  /** How often they go all out for a ball they could hardly reach, in the endless rally (see Skill.grit). */
  grit: number;
  /** How they play, in a few words: said while they run in during the endless rally. */
  trick: string;
}
const taste = (o: Partial<Style['taste']>): Style['taste'] => ({ drive: 0, curve: 0, chop: 0, drop: 0, block: 0, lob: 0, hard: 0, smash: 0, ...o });

/** Three stars for an opponent who made at most so many points, two stars for at most so many, one for every other win. */
export const STAR = [2, 4] as const;
export const starsFor = (theirs: number) => (theirs <= STAR[0] ? 3 : theirs <= STAR[1] ? 2 : 1);
export const RIVALS: Rival[] = [
  {
    id: 'gramps', name: 'Gramps Gently', short: 'Gramps', job: 'Retired, but very busy', arena: 'hall', color: '#6fae5c', grit: 0.7,
    says: "Go easy on me, my nap's at three.", trick: 'Plays nice and slow', tip: 'Swipe up when the ring reaches the white circle.', won: "There we go, and I'm still home in time for tea.", lost: 'I let you have that one, you looked like you needed it.',
    style: { skill: { react: 0.42, legs: 0.85, slip: 0.4, read: 0.3, place: 0.08, tempo: 0.74, power: 0.3, flair: 0.03 }, taste: taste({ drive: 5, block: 2, chop: 0.4 }), habit: { back: 0.3, serveChop: 0, serveCurve: 0 } },
    look: { skin: '#f3c6a5', hair: { style: 'ring', color: '#f1f1ee' }, eyes: 'sleepy', brows: { color: '#e9e9e6', thick: 1.5 }, shirt: '#6fae5c', shirt2: '#f7efd9', pattern: 'split', shorts: '#8c6b4a', long: true, socks: '#8c6b4a', shoes: '#c2443e', racket: { front: '#2f8f5b', back: '#c0392b', wood: '#e2b777' }, extras: { glasses: '#54402f', moustache: '#f4f4f1' }, tall: 0.95, wide: 1.06, belly: 0.55 },
  },
  {
    id: 'polly', name: 'Polly Parcel', short: 'Polly', job: 'Courier in a hurry', arena: 'hall', color: '#18b8a4', grit: 0.85,
    says: 'Sign here, and here, and over there, thanks!', trick: 'Goes left, then right', tip: 'She goes left, then right, then left again. Start turning early.', won: 'All delivered, got to run!', lost: "Okay, that one's going back. Who's next?",
    style: { skill: { react: 0.33, legs: 1.15, slip: 0.31, read: 0.45, place: 0.22, tempo: 0.8, power: 0.5, flair: 0.05 }, taste: taste({ drive: 6, block: 1, hard: 0.4, smash: 0.5 }), habit: { back: 0.35, serveChop: 0.1, serveCurve: 0.1, alternates: true } },
    look: { skin: '#c98a5e', hair: { style: 'pony', color: '#2f1d17' }, eyes: 'oval', brows: { color: '#2f1d17', thick: 0.8 }, lashes: true, freckles: true, body: 'girl', shirt: '#18b8a4', shirt2: '#ffffff', pattern: 'band', shorts: '#17394a', socks: '#ffffff', shoes: '#ff7f50', racket: { front: '#ff7f50', back: '#22242d', wood: '#d9a25f' }, extras: { cap: '#18b8a4', bag: '#ff7f50' }, tall: 1, wide: 0.92, belly: 0 },
  },
  {
    id: 'chip', name: 'Chip Chopley', short: 'Chip', job: 'Lumberjack', arena: 'forest', color: '#d2432f', grit: 0.65,
    says: 'Mind your toes.', trick: 'Chops everything', tip: 'When the trail is blue, swipe up. A tap would drop into the net.', won: 'Timber!', lost: "Huh. I'm stumped.",
    style: { skill: { react: 0.3, legs: 1.15, slip: 0.33, read: 0.6, place: 0.15, tempo: 0.81, power: 0.6, flair: 0.08 }, taste: taste({ chop: 5.5, drop: 0.7, drive: 2.4, smash: 0.6 }), habit: { back: 0.55, serveChop: 0.8, serveCurve: 0 } },
    look: { skin: '#efb48c', hair: { style: 'short', color: '#a2542a' }, eyes: 'round', brows: { color: '#8b4522', thick: 1.7 }, shirt: '#d2432f', shirt2: '#3a1a1c', pattern: 'plaid', shorts: '#35507e', long: true, socks: '#35507e', shoes: '#8a5a33', racket: { front: '#2f7d4f', back: '#22242d', wood: '#b97a3c' }, extras: { beard: '#a9562b', beanie: '#2f6f5b' }, tall: 1.07, wide: 1.24, belly: 0.25 },
  },
  {
    id: 'dizzy', name: 'Dizzy Vinyl', short: 'Dizzy', job: 'DJ at the Rooftop Disco', arena: 'disco', color: '#b45cff', grit: 0.75,
    says: "You'll like this one. It goes round and round.", trick: 'Bends every ball', tip: 'When the trail is purple, the ball bends. Run to the ring, not to the ball.', won: 'One more time for the people at the back!', lost: 'You scratched my record!',
    style: { skill: { react: 0.27, legs: 1.35, slip: 0.19, read: 0.7, place: 0.34, tempo: 0.9, power: 0.6, flair: 0.12 }, taste: taste({ curve: 7, drive: 1, chop: 0.8, smash: 0.8, block: 0.6 }), habit: { back: 0.4, serveChop: 0.05, serveCurve: 0.85 } },
    look: { skin: '#7a4a2c', hair: { style: 'afro', color: '#2a1a35' }, eyes: 'oval', brows: { color: '#1d1220', thick: 1.1 }, shirt: '#b45cff', shirt2: '#25e6c8', pattern: 'stripes', shorts: '#1f1b3a', socks: '#25e6c8', shoes: '#ffffff', racket: { front: '#b45cff', back: '#25e6c8', wood: '#e9c98f' }, extras: { shades: '#1a1430', headphones: '#25e6c8' }, tall: 1.03, wide: 0.93, belly: 0 },
  },
  {
    id: 'brick', name: 'Brick Wallace', short: 'Brick', job: 'Bricklayer on holiday', arena: 'beach', color: '#f5a11c', grit: 0.95,
    says: "I'm on holiday, but I brought my hard hat.", trick: 'Gets everything back', tip: 'He gets everything back. Send him to one side, then play to the other.', won: 'If you build it properly, it stays up.', lost: "There was a hole in my wall. I'll fix it tomorrow.",
    style: { skill: { react: 0.24, legs: 1.5, slip: 0.1, read: 0.85, place: 0.22, tempo: 0.99, power: 0.4, flair: 0.15 }, taste: taste({ block: 5, drive: 4, chop: 1 }), habit: { back: 0.45, serveChop: 0.2, serveCurve: 0.1 } },
    look: { skin: '#d99a6c', hair: { style: 'short', color: '#3a2a22' }, eyes: 'sleepy', brows: { color: '#33241d', thick: 1.8 }, shirt: '#ff8c1a', shirt2: '#fff36b', pattern: 'vest', shorts: '#2b7bb9', socks: '#e8e2d2', shoes: '#c98d4d', racket: { front: '#c0392b', back: '#22242d', wood: '#caa06a' }, extras: { hardhat: '#ffd023', moustache: '#33241d' }, tall: 1.02, wide: 1.32, belly: 0.4 },
  },
  {
    id: 'skye', name: 'Skye Lofty', short: 'Skye', job: 'Balloon pilot', arena: 'beach', color: '#4aa8ff', grit: 0.85,
    says: "It's lovely up there today, you can see my house.", trick: 'Plays it sky high', tip: 'When the ring is gold, hold your thumb down, then swipe up to smash.', won: 'Oh, is it over? I was watching a bird.', lost: 'Oh, you burst my balloon.',
    style: { skill: { react: 0.22, legs: 1.75, slip: 0.09, read: 0.85, place: 0.62, tempo: 1.04, power: 0.7, flair: 0.2 }, taste: taste({ lob: 5, drop: 2, drive: 2.4, curve: 0.8, hard: 0.5 }), habit: { back: 0.8, serveChop: 0.3, serveCurve: 0.2 } },
    look: { skin: '#fbd3b6', hair: { style: 'long', color: '#e8662b' }, eyes: 'round', brows: { color: '#b84d20', thick: 0.8 }, lashes: true, freckles: true, body: 'girl', shirt: '#5a3a28', shirt2: '#8d5f3e', pattern: 'band', shorts: '#e9d8b4', long: true, socks: '#e9d8b4', shoes: '#4d3022', racket: { front: '#4aa8ff', back: '#ffffff', wood: '#d9a25f' }, extras: { aviator: '#7b4a2b', scarf: '#fff1d6' }, tall: 1.1, wide: 0.88, belly: 0 },
  },
  {
    id: 'smashley', name: 'Smashley Thunders', short: 'Smashley', job: 'Demolition expert', arena: 'champs', color: '#ff3d6e', grit: 0.65,
    says: "Stand back, this one's going to be loud!", trick: 'Smashes every high ball', tip: 'Keep your shots low. If a smash comes anyway, tap to block it.', won: 'Boom! Somebody fetch a broom.', lost: 'Fine, you flattened me. Do that again!',
    style: { skill: { react: 0.18, legs: 1.6, slip: 0.12, read: 0.88, place: 0.58, tempo: 1.07, power: 1, flair: 0.28 }, taste: taste({ hard: 4.5, smash: 8, drive: 5, curve: 0.6, block: 0.6 }), habit: { back: 0.5, serveChop: 0.1, serveCurve: 0.25 } },
    look: { skin: '#f2bd97', hair: { style: 'spiky', color: '#ff3d8b' }, eyes: 'fierce', brows: { color: '#a81e55', thick: 1.3 }, lashes: true, body: 'girl', shirt: '#23242f', shirt2: '#ffd400', pattern: 'hoops', bottom: 'pleats', shorts: '#23242f', socks: '#ffd400', shoes: '#ff3d6e', racket: { front: '#ffd400', back: '#22242d', wood: '#8a5a33' }, extras: { headband: '#ffd400', wristband: '#ffd400' }, tall: 1.05, wide: 1.08, belly: 0 },
  },
  {
    id: 'grand', name: 'The Grand Champ', short: 'Grand Champ', job: 'Says he has never lost', arena: 'champs', color: '#e0a920', grit: 0.95,
    says: 'You may begin. I have already practised my victory wave.', trick: 'Learns where you aim', tip: 'He notices where you like to aim. Try the other corner now and then.', won: 'Naturally. You may applaud for as long as you like.', lost: 'That was very well played.',
    style: { skill: { react: 0.16, legs: 1.85, slip: 0.09, read: 0.97, place: 0.76, tempo: 1.12, power: 1, flair: 0.38 }, taste: taste({ drive: 4, curve: 2.2, chop: 1.4, drop: 0.9, block: 0.6, hard: 4, smash: 8, lob: 0.2 }), habit: { back: 0.4, serveChop: 0.35, serveCurve: 0.4, learns: true } },
    look: { skin: '#e3a981', hair: { style: 'quiff', color: '#dfe3ee' }, eyes: 'fierce', brows: { color: '#b9bfd0', thick: 1.4 }, shirt: '#ffffff', shirt2: '#e0a920', pattern: 'band', shorts: '#28306e', socks: '#ffffff', shoes: '#e0a920', racket: { front: '#e0a920', back: '#28306e', wood: '#6e3b22' }, extras: { cape: '#c2203a', medal: '#ffd84a', moustache: '#dfe3ee', laurel: '#d9b13b' }, tall: 1.12, wide: 1.08, belly: 0 },
  },
];
export const rival = (id: string) => RIVALS.find(r => r.id === id) ?? RIVALS[0]!;
