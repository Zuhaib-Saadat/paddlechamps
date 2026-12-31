import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../src/core/math.ts';
import { FRIEND, HERO } from '../src/render/looks.ts';
import { RIVALS } from '../src/roster.ts';
import { ITEMS, ORDER, PARTS, PLAIN, giftAt, idOf, itemOf, lock, look, nameOf, put, read, write, type Outfit, type Part } from '../src/wardrobe.ts';

const rng = new Rng(7), any = (): Outfit => Object.fromEntries(ORDER.map(p => [p, Math.floor(rng.next() * PARTS[p].length)])) as Outfit;

test('everything in the locker exists, costs what was decided, and has a name', () => {
  assert.equal(ITEMS.reduce((a, i) => a + (i.price ?? 0), 0), 18700); assert.deepEqual(ITEMS.filter(i => i.level).map(i => i.level), [3, 5, 8, 12, 16, 20, 25, 30, 40, 50]); assert.equal(new Set(ITEMS.map(i => i.id)).size, ITEMS.length, 'what was bought is remembered by its id alone');
  for (const i of ITEMS) { assert.ok((PARTS[i.part] as readonly string[]).includes(i.id), i.id); assert.ok(!!i.price !== !!i.level, i.id); } assert.equal(giftAt(3)!.id, 'stars'); assert.equal(giftAt(4), null);
  // Whatever is neither sold nor given is free, or a racket of the tour.
  const free: Part[] = ['skin', 'hair', 'tint', 'eyes', 'top', 'trim', 'legs', 'shoes', 'extra']; for (const p of ORDER) for (const id of PARTS[p]) { if (free.includes(p)) { assert.equal(itemOf(p, id), null); continue; } assert.notEqual(nameOf(p, id), id, `${p} ${id} has no name`); }
});
test('an outfit is a short code that comes back as it was, also with a level', () => {
  for (let i = 0; i < 400; i++) { const o = any(), n = Math.floor(rng.next() * 1296), c = write(o, n); assert.deepEqual(read(c), { outfit: o, level: n }); assert.match(c, /^[a-z0-9-]{1,20}$/, 'games and meeting places from before the locker let nothing else through'); } assert.deepEqual(read(write(PLAIN)), { outfit: PLAIN, level: 0 });
  assert.ok(ORDER.every(p => PARTS[p].length <= 36), 'one character for each part');
});
test('codes from older games, newer games and junk still give somebody to play against', () => {
  assert.deepEqual(read('hero'), { outfit: PLAIN, level: 0 }); assert.equal(idOf(read('polly').outfit, 'racket'), 'polly'); for (const c of ['', 'a', 'a00', 'b'.repeat(17), 'nobody', '-', 'a0000000000000000-', 'A0100200000000000']) assert.deepEqual(read(c), { outfit: PLAIN, level: 0 }, c);
  const c = write(put(PLAIN, 'head', 'cap'), 9); assert.equal(idOf(read(c.replace('-', '77-')).outfit, 'head'), 'cap', 'a newer game with more parts'); const o = read('az' + c.slice(2)).outfit; assert.equal(o.skin, PLAIN.skin, 'a skin that is not known here'); assert.equal(idOf(o, 'head'), 'cap'); assert.deepEqual(put(PLAIN, 'head', 'helicopter'), PLAIN);
});
test('the same outfit is the same person, and two who never chose anything can be told apart', () => {
  const o = put(PLAIN, 'head', 'crown'); assert.equal(look(o), look({ ...o })); assert.equal(look(PLAIN), HERO); assert.notEqual(look(PLAIN, true).shirt, HERO.shirt); assert.equal(look(PLAIN, true).shirt, FRIEND.shirt); assert.equal(look(o, true).shirt, FRIEND.shirt, 'a friend with nothing but a crown is not in my colours'); assert.equal(look(o, true).extras.crown, '#ffc928'); const red = PARTS.top.find(c => c !== idOf(PLAIN, 'top'))!; assert.equal(look(put(o, 'top', red), true).shirt, red, 'whoever has chosen a colour is seen in it');
  const polly = RIVALS.find(r => r.id === 'polly')!; assert.deepEqual(look(put(PLAIN, 'racket', 'polly')), { ...HERO, racket: polly.look.racket }); assert.deepEqual(look(put(PLAIN, 'racket', 'polly'), true), { ...FRIEND, racket: polly.look.racket }); assert.equal(look(put(PLAIN, 'racket', 'pizza')).racket.design, 'pizza');
  assert.equal(look(put(PLAIN, 'trail', 'comet')).trail, 'comet'); assert.equal(look(put(PLAIN, 'dance', 'robot')).dance, 'robot'); assert.equal(look(PLAIN).trail, undefined);
  for (let i = 0; i < 300; i++) { const l = look(any(), i % 2 > 0); assert.ok(/^#[0-9a-f]{6}$/.test(l.skin) && l.hair.color && l.racket.wood && l.shirt && !l.eyes.includes('+' as never)); }
});
test('what can be worn: free things, what was bought, what the level brings and what was won on the tour', () => {
  const me = { level: 5, own: ['cap'], stars: { gramps: 2 } }; assert.equal(lock('head', 'cap', me), null); assert.deepEqual(lock('head', 'beanie', me), { price: 200 }); assert.equal(lock('trail', 'stars', me), null); assert.deepEqual(lock('trail', 'gold', me), { level: 20 });
  assert.equal(lock('racket', 'gramps', me), null); assert.deepEqual(lock('racket', 'polly', me), { beat: 'Polly' }); assert.equal(lock('racket', 'hero', me), null); assert.equal(lock('skin', '#7a4a2c', me), null); assert.equal(lock('dance', 'cheer', me), null);
});
