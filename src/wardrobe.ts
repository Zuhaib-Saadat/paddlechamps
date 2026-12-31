// The locker: everything a player can wear, what it costs, and an outfit as a short code. The code lies in saved games and travels to
// friends, so the lists may only ever grow at their end. Nothing in here changes how anybody plays.
import { FRIEND, HERO, type Dance, type Design, type Extra, type HairStyle, type Look, type Pattern, type Trail } from './render/looks.ts';
import { RIVALS } from './roster.ts';

const COLORS = ['#ffffff', '#ff7a1a', '#1c3f8f', '#d2432f', '#ff5c9a', '#8b4fe0', '#1f6fd0', '#4aa8ff', '#18b8a4', '#2f9e5b', '#a5d93a', '#ffd23e', '#8a5a33', '#8b93a7', '#23242f'] as const;
const DESIGNS: readonly Design[] = ['checkers', 'melon', 'pizza', 'vinyl', 'galaxy', 'smile', 'golden'];

/** Every part of an outfit with everything it can be, in the order in which the parts stand in the code. */
export const PARTS = {
  skin: ['#f0b98d', '#fbd3b6', '#f3c6a5', '#d99a6c', '#c98a5e', '#a56a43', '#7a4a2c', '#54321f', '#8fd6a8', '#8fb8ff'],
  hair: ['tuft', 'short', 'quiff', 'bob', 'pony', 'spiky', 'afro', 'bun', 'buns', 'ring', 'curly', 'long', 'none'],
  tint: ['#7a4426', '#1f1613', '#3a2a22', '#a2542a', '#e8662b', '#f2c14e', '#f1f1ee', '#9aa3b5', '#2b2f45', '#ff3d8b', '#b45cff', '#2ea8ff', '#3ddc84'],
  eyes: ['oval', 'round', 'sleepy', 'fierce', 'oval+', 'round+', 'sleepy+', 'fierce+'],
  shirt: ['band', 'plain', 'stripes', 'hoops', 'split', 'plaid', 'vest'],
  top: COLORS, trim: COLORS, legs: COLORS, shoes: COLORS, extra: COLORS,
  head: ['headband', 'none', 'cap', 'beanie', 'headphones', 'hardhat', 'aviator', 'party', 'laurel', 'crown'],
  face: ['none', 'glasses', 'shades', 'moustache', 'beard'],
  neck: ['none', 'bowtie', 'scarf', 'bag', 'cape', 'medal'],
  racket: ['hero', 'gramps', 'polly', 'chip', 'dizzy', 'brick', 'skye', 'smashley', 'grand', ...DESIGNS],
  trail: ['plain', 'sparks', 'bubbles', 'petals', 'comet', 'flames', 'lightning', 'rainbow', 'stars', 'gold', 'aurora'],
  dance: ['cheer', 'hop', 'guitar', 'robot', 'disco', 'spin'],
} as const satisfies Record<string, readonly string[]>;
export type Part = keyof typeof PARTS;
export const ORDER = Object.keys(PARTS) as Part[];
/** What is worn: for each part its place in the list. */
export type Outfit = Record<Part, number>;
export const PLAIN: Readonly<Outfit> = { skin: 0, hair: 0, tint: 0, eyes: 0, shirt: 0, top: 1, trim: 0, legs: 2, shoes: 0, extra: 0, head: 0, face: 0, neck: 0, racket: 0, trail: 0, dance: 0 };
/** Only for what is not free: bought with style points, or given at a level. */
export interface Item { part: Part; id: string; name: string; price?: number; level?: number }
const buy = (part: Part, l: Record<string, [string, number]>): Item[] => Object.entries(l).map(([id, [name, price]]) => ({ part, id, name, price }));
export const ITEMS: readonly Item[] = [
  ...buy('trail', { sparks: ['Sparks', 250], bubbles: ['Bubbles', 400], petals: ['Petals', 600], comet: ['Comet', 900], flames: ['Flames', 1400], lightning: ['Lightning', 2000], rainbow: ['Rainbow', 3000] }),
  ...buy('racket', { checkers: ['Checkers', 200], melon: ['Watermelon', 350], pizza: ['Pizza', 500], vinyl: ['Record', 700], galaxy: ['Galaxy', 1200] }),
  ...buy('head', { cap: ['Cap', 150], beanie: ['Beanie', 200], headphones: ['Headphones', 350], hardhat: ['Hard hat', 450], aviator: ['Aviator cap', 600] }),
  ...buy('face', { glasses: ['Glasses', 150], shades: ['Shades', 250], moustache: ['Moustache', 200], beard: ['Beard', 200] }),
  ...buy('neck', { bowtie: ['Bow tie', 150], scarf: ['Scarf', 250], bag: ['Bag', 300], cape: ['Cape', 900] }),
  ...buy('shirt', { stripes: ['Stripes', 150], hoops: ['Hoops', 200], split: ['Cardigan', 250], plaid: ['Plaid', 300], vest: ['Safety vest', 350] }),
  ...buy('dance', { hop: ['Hop', 200], guitar: ['Air guitar', 400], robot: ['Robot', 500], disco: ['Disco', 700] }),
  { part: 'trail', id: 'stars', name: 'Stars', level: 3 }, { part: 'dance', id: 'spin', name: 'Pirouette', level: 5 }, { part: 'head', id: 'party', name: 'Party hat', level: 8 }, { part: 'neck', id: 'medal', name: 'Medal', level: 12 }, { part: 'racket', id: 'smile', name: 'Smiley', level: 16 },
  { part: 'trail', id: 'gold', name: 'Gold dust', level: 20 }, { part: 'head', id: 'laurel', name: 'Laurel wreath', level: 25 }, { part: 'trail', id: 'aurora', name: 'Aurora', level: 30 }, { part: 'head', id: 'crown', name: 'Crown', level: 40 }, { part: 'racket', id: 'golden', name: 'Golden racket', level: 50 },
];
const items = new Map(ITEMS.map(i => [`${i.part}/${i.id}`, i]));
export const itemOf = (part: Part, id: string) => items.get(`${part}/${id}`) ?? null;
/** What comes with a level. */
export const giftAt = (level: number) => ITEMS.find(i => i.level === level) ?? null;
const FREE: Partial<Record<Part, Record<string, string>>> = { trail: { plain: 'Plain' }, racket: { hero: 'Classic' }, head: { headband: 'Headband', none: 'Nothing' }, face: { none: 'Nothing' }, neck: { none: 'Nothing' }, shirt: { band: 'Band', plain: 'Plain' }, dance: { cheer: 'Cheer' },
  hair: { tuft: 'Tuft', short: 'Short', quiff: 'Quiff', bob: 'Bob', pony: 'Ponytail', spiky: 'Spiky', afro: 'Afro', bun: 'Bun', buns: 'Two buns', ring: 'Ring', curly: 'Curly', long: 'Long', none: 'Bald' }, eyes: { oval: 'Oval', round: 'Round', sleepy: 'Sleepy', fierce: 'Fierce', 'oval+': 'Oval, long', 'round+': 'Round, long', 'sleepy+': 'Sleepy, long', 'fierce+': 'Fierce, long' } };
export const nameOf = (part: Part, id: string) => itemOf(part, id)?.name ?? FREE[part]?.[id] ?? RIVALS.find(r => part === 'racket' && r.id === id)?.short ?? id;

/** Why something cannot be worn yet: it has to be bought, needs a level, or its owner has to be beaten on the tour. null: it can. */
export type Lock = { price: number } | { level: number } | { beat: string } | null;
export function lock(part: Part, id: string, me: { level: number; own: readonly string[]; stars: Readonly<Record<string, number>> }): Lock {
  const i = itemOf(part, id); if (i?.price) return me.own.includes(id) ? null : { price: i.price }; if (i?.level) return me.level >= i.level ? null : { level: i.level };
  const r = part === 'racket' && RIVALS.find(x => x.id === id); return r && !me.stars[id] ? { beat: r.short } : null;
}

// ---- the code --------------------------------------------------------------------------------------------------------

/** One character for each part, and behind a dash the level, if it is to be seen. At most 20 characters: games and meeting places from before there was a locker let no more through. */
export function write(o: Outfit, level = 0): string { return `a${ORDER.map(p => o[p].toString(36)).join('')}${level > 0 ? `-${Math.min(1295, level).toString(36)}` : ''}`; }
/** Whatever it does not know, because it comes from a newer game or is junk, is the usual. Older games only tell whose racket somebody has. */
export function read(code: string): { outfit: Outfit; level: number } {
  const o: Outfit = { ...PLAIN }, m = /^a([0-9a-z]+)(?:-([0-9a-z]{1,2}))?$/.exec(code), old = (PARTS.racket as readonly string[]).indexOf(code);
  if (old >= 0) return { outfit: { ...o, racket: old }, level: 0 }; if (!m || m[1]!.length < ORDER.length) return { outfit: o, level: 0 };
  ORDER.forEach((p, i) => { const n = parseInt(m[1]![i]!, 36); if (n < PARTS[p].length) o[p] = n; }); return { outfit: o, level: m[2] ? parseInt(m[2], 36) : 0 };
}
export const idOf = (o: Outfit, part: Part): string => PARTS[part][o[part]]!;
export const put = (o: Outfit, part: Part, id: string): Outfit => { const n = (PARTS[part] as readonly string[]).indexOf(id); return n < 0 ? o : { ...o, [part]: n }; };

// ---- putting it on ---------------------------------------------------------------------------------------------------

const made = new Map<string, Look>();
/** What somebody in this outfit looks like. The same outfit gives the very same look, so that nobody is built twice.
 *  other: whoever has chosen no colours for their shirt wears purple instead of orange here, so that nobody mixes the two up. */
export function look(o: Outfit, other = false): Look {
  const key = write(o) + (other ? '!' : ''), old = made.get(key); if (old) return old; if (made.size > 80) made.clear();
  const is = <P extends Part>(p: P) => PARTS[p][o[p]] as (typeof PARTS)[P][number], plain = ORDER.every(p => p === 'racket' || p === 'trail' || p === 'dance' || o[p] === PLAIN[p]);
  const r = is('racket'), foe = RIVALS.find(x => x.id === r), design = (DESIGNS as readonly string[]).includes(r) ? (r as Design) : null, racket = foe ? foe.look.racket : design ? { ...WOOD[design], design } : other && plain ? FRIEND.racket : HERO.racket;
  const flair = { ...(is('trail') === 'plain' ? {} : { trail: is('trail') as Trail }), ...(is('dance') === 'cheer' ? {} : { dance: is('dance') as Dance }) }; let l: Look;
  if (plain) l = other ? { ...FRIEND, racket, ...flair } : foe || design || o.trail || o.dance ? { ...HERO, racket, ...flair } : HERO;
  else {
    const dyed = other && o.top === PLAIN.top && o.trim === PLAIN.trim, hair = is('tint'), extra = is('extra'), extras: Partial<Record<Extra, string>> = { wristband: extra }, head = is('head'), face = is('face'), neck = is('neck'), [eyes, lashes] = [is('eyes').replace('+', ''), is('eyes').endsWith('+')];
    if (head === 'headband') { extras.headband = extra; if (is('hair') !== 'pony') extras.knot = extra; } else if (head !== 'none') extras[head] = ({ hardhat: '#ffd023', aviator: '#7b4a2b', laurel: '#d9b13b', crown: '#ffc928' } as Record<string, string>)[head] ?? extra;
    if (face !== 'none') extras[face] = face === 'glasses' ? '#3a3f55' : face === 'shades' ? '#20222b' : hair; if (neck !== 'none') extras[neck] = neck === 'medal' ? '#ffd84a' : extra;
    l = { skin: is('skin'), hair: { style: is('hair') as HairStyle, color: hair }, eyes: eyes as Look['eyes'], brows: { color: hair, thick: 1 }, ...(lashes ? { lashes: true } : {}), shirt: dyed ? FRIEND.shirt : is('top'), shirt2: is('trim'), pattern: is('shirt') as Pattern, shorts: dyed && o.legs === PLAIN.legs ? FRIEND.shorts : is('legs'), socks: '#ffffff', shoes: is('shoes'), racket, extras, tall: 1, wide: 1, belly: 0, ...flair };
  }
  made.set(key, l); return l;
}
/** The rubber under the picture, seen at its edge, and the wood. */
const WOOD: Record<Design, { front: string; back: string; wood: string }> = {
  checkers: { front: '#ffffff', back: '#23242f', wood: '#d9a25f' }, melon: { front: '#ff4d5e', back: '#ff4d5e', wood: '#2f9e5b' }, pizza: { front: '#ffc94d', back: '#ffc94d', wood: '#d08a3c' }, vinyl: { front: '#17181f', back: '#17181f', wood: '#2a2c38' },
  galaxy: { front: '#2a1a6b', back: '#2a1a6b', wood: '#8b6fe8' }, smile: { front: '#ffd23e', back: '#ffd23e', wood: '#d9a25f' }, golden: { front: '#ffc928', back: '#ffc928', wood: '#e8a91c' },
};
