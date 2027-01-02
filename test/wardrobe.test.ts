import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rng } from '../src/core/math.ts';
import { FRIEND, HERO } from '../src/render/looks.ts';
import { RIVALS, inWords, isKnown, starsFor } from '../src/roster.ts';
import {
  ITEMS,
  ORDER,
  PARTS,
  PLAIN,
  become,
  earnedBy,
  giftsAt,
  idOf,
  itemOf,
  later,
  lock,
  look,
  nameOf,
  put,
  read,
  write,
  type Outfit,
  type Part,
  basic,
} from '../src/wardrobe.ts';

const rng = new Rng(7),
  any = (): Outfit => Object.fromEntries(ORDER.map(p => [p, Math.floor(rng.next() * PARTS[p].length)])) as Outfit;

test('everything in the locker exists, costs what was decided, and has a name', () => {
  assert.equal(
    ITEMS.reduce((a, i) => a + (i.coins ?? 0), 0),
    35200,
  );
  assert.equal(
    ITEMS.filter(i => i.part !== 'plate' && !i.coins && i.style).reduce((a, i) => a + i.style!, 0),
    5700,
    'showpieces: only for style points',
  );
  assert.equal(
    ITEMS.filter(i => i.part === 'plate').reduce((a, i) => a + (i.style ?? 0), 0),
    3880,
    'titles',
  );
  assert.deepEqual(
    ITEMS.filter(i => i.level && i.part !== 'plate').map(i => i.level),
    [3, 5, 8, 12, 16, 20, 25, 30, 40, 50],
  );
  assert.deepEqual(
    ITEMS.filter(i => i.level && i.part === 'plate').map(i => i.level),
    [5, 10, 15, 20, 30, 50, 75],
  );
  assert.equal(new Set(ITEMS.map(i => i.id)).size, ITEMS.length, 'what was bought is remembered by its id alone');
  for (const i of ITEMS) {
    assert.ok((PARTS[i.part] as readonly string[]).includes(i.id), i.id);
    assert.ok(i.after ? !i.level : !!i.style !== !!i.level, i.id);
    assert.ok(i.part !== 'plate' || !i.coins, 'titles are never for coins');
    if (i.coins) assert.equal(i.style, i.coins / 2, i.id);
  }
  assert.deepEqual(
    giftsAt(3).map(i => i.id),
    ['stars'],
  );
  assert.deepEqual(giftsAt(4), []);
  assert.deepEqual(
    giftsAt(5).map(i => i.id),
    ['spin', 'warmedup'],
  );
  // Whatever is neither sold nor given is free, or a racket of the tour.
  const free: Part[] = ['skin', 'hair', 'tint', 'eyes', 'top', 'trim', 'legs', 'shoes', 'extra'];
  assert.ok((['skin', 'top', 'trim', 'legs', 'shoes', 'extra'] as Part[]).every(p => PARTS[p].every(id => itemOf(p, id) === null)));
  for (const p of ORDER)
    for (const id of PARTS[p]) {
      if (free.includes(p)) {
        assert.equal(itemOf(p, id), null);
        continue;
      }
      assert.notEqual(nameOf(p, id), id, `${p} ${id} has no name`);
    }
});
test('an outfit is a short code that comes back as it was, also with a level', () => {
  for (let i = 0; i < 400; i++) {
    const o = any(),
      n = Math.floor(rng.next() * 1296),
      c = write(o, n);
    assert.deepEqual(read(c), { outfit: o, level: n });
    assert.match(c, /^[a-z0-9-]{1,40}$/, 'meeting places let nothing else through');
    assert.equal(read(c.slice(0, 20)).outfit.racket, o.racket, 'an older game cuts it short and still knows most of it');
  }
  assert.deepEqual(read(write(PLAIN)), { outfit: PLAIN, level: 0 });
  assert.ok(
    ORDER.every(p => PARTS[p].length <= 36),
    'one character for each part',
  );
});
test('codes from older games, newer games and junk still give somebody to play against', () => {
  assert.deepEqual(read('hero'), { outfit: PLAIN, level: 0 });
  assert.equal(idOf(read('polly').outfit, 'racket'), 'polly');
  for (const c of ['', 'a', 'a00', 'b'.repeat(17), 'nobody', '-', 'a0000000000000000-', 'A0100200000000000'])
    assert.deepEqual(read(c), { outfit: PLAIN, level: 0 }, c);
  const c = write(put(PLAIN, 'head', 'cap'), 9);
  assert.equal(idOf(read(c.replace('-', '77-')).outfit, 'head'), 'cap', 'a newer game with more parts');
  const o = read('az' + c.slice(2)).outfit;
  assert.equal(o.skin, PLAIN.skin, 'a skin that is not known here');
  assert.equal(idOf(o, 'head'), 'cap');
  assert.deepEqual(put(PLAIN, 'head', 'helicopter'), PLAIN);
});
test('the same outfit is the same person, and two who never chose anything can be told apart', () => {
  const o = put(PLAIN, 'head', 'crown');
  assert.equal(look(o), look({ ...o }));
  assert.equal(look(PLAIN), HERO);
  assert.notEqual(look(PLAIN, true).shirt, HERO.shirt);
  assert.equal(look(PLAIN, true).shirt, FRIEND.shirt);
  assert.deepEqual(look(PLAIN, true).hair, HERO.hair, 'only the colours are others');
  assert.equal(look(o, true).shirt, FRIEND.shirt);
  assert.equal(look(o, true).extras.crown, '#ffc928');
  const red = PARTS.top.find(c => c !== idOf(PLAIN, 'top'))!;
  assert.equal(look(put(o, 'top', red), true).shirt, red, 'whoever has chosen a colour is seen in it');
  const polly = RIVALS.find(r => r.id === 'polly')!;
  assert.deepEqual(look(put(PLAIN, 'racket', 'polly')), { ...HERO, racket: polly.look.racket });
  assert.deepEqual(look(put(PLAIN, 'racket', 'polly'), true), { ...FRIEND, racket: polly.look.racket });
  assert.equal(look(put(PLAIN, 'racket', 'pizza')).racket.design, 'pizza');
  assert.equal(look(put(PLAIN, 'trail', 'comet')).trail, 'comet');
  assert.equal(look(put(PLAIN, 'dance', 'robot')).dance, 'robot');
  assert.equal(look(PLAIN).trail, undefined);
  for (let i = 0; i < 300; i++) {
    const l = look(any(), i % 2 > 0);
    assert.ok(/^#[0-9a-f]{6}$/.test(l.skin) && l.hair.color && l.racket.wood && l.shirt && !l.eyes.includes('+' as never));
  }
});
test('two in the same orange shirt: the one who came later is purple on every phone', () => {
  const p = (id: string, o: Outfit = PLAIN) => ({ id, look: write(o) }),
    red = put(PLAIN, 'top', '#d2432f');
  assert.equal(later(p('p1'), p('p2')), 'p2');
  assert.equal(later(p('p2'), p('p1')), 'p2', 'whoever is asked first');
  assert.equal(later(p('p10'), p('p9')), 'p10');
  assert.equal(later(p('p1'), p('p2', red)), null);
  assert.equal(later(p('p1', red), p('p2', red)), null, 'a colour that somebody has chosen stays');
  assert.equal(later(p('p1'), p('p2', put(PLAIN, 'shirt', 'hearts'))), 'p2', 'the same orange with another pattern');
  assert.equal(later(p('p1')), null);
  assert.equal(later(p('p1'), { id: 'p2', look: 'hero' }), 'p2');
});
test('a boy or a girl: only what still is the usual changes, and nothing is lost on the way back', () => {
  const g = become(PLAIN, 'girl');
  assert.deepEqual(
    [idOf(g, 'body'), idOf(g, 'hair'), idOf(g, 'eyes'), idOf(g, 'bottom')],
    ['girl', 'pigtails', 'oval', 'shorts'],
    'no skirt and no lashes unless somebody picks them',
  );
  assert.deepEqual(become(g, 'boy'), PLAIN);
  assert.deepEqual(become(g, 'girl'), g);
  const own = put(put(PLAIN, 'hair', 'mohawk'), 'bottom', 'trousers'),
    h = become(own, 'girl');
  assert.deepEqual([idOf(h, 'hair'), idOf(h, 'bottom'), idOf(h, 'eyes')], ['mohawk', 'trousers', 'oval']);
  const earlier = put(put(g, 'eyes', 'oval+'), 'bottom', 'skirt');
  assert.deepEqual(read(write(earlier)).outfit, earlier, 'a girl from before keeps her outfit');
  assert.equal(look(g).body, 'girl');
  assert.equal(look(PLAIN).body, undefined);
  const before = 'a1200030450100000';
  assert.equal(before.length, 17);
  const o = read(before).outfit;
  assert.deepEqual([idOf(o, 'body'), idOf(o, 'bottom'), idOf(o, 'feet')], ['boy', 'shorts', 'trainers'], 'an outfit from before');
  assert.equal(o.skin, 1);
});
test('what can be worn: free things, what was bought, what the level brings and what was won on the tour', () => {
  const me = { level: 5, own: ['cap'], stars: { gramps: 2, grand: 2 }, life: { jump: 19 } };
  assert.equal(lock('head', 'cap', me), null);
  assert.deepEqual(lock('head', 'beanie', me), { coins: 200, style: 100 });
  assert.deepEqual(lock('racket', 'dragon', me), { coins: null, style: 1500 });
  assert.equal(lock('body', 'girl', me), null);
  assert.equal(lock('bottom', 'skirt', me), null);
  assert.equal(lock('trail', 'stars', me), null);
  assert.deepEqual(lock('trail', 'gold', me), { level: 20 });
  assert.equal(lock('racket', 'gramps', me), null);
  assert.deepEqual(lock('racket', 'polly', me), { beat: 'Polly' });
  assert.equal(lock('racket', 'hero', me), null);
  assert.equal(lock('skin', '#7a4a2c', me), null);
  assert.equal(lock('dance', 'cheer', me), null);
  // A title can be free, for sale, for a level, or only after something has been done.
  assert.equal(lock('plate', 'rookie', me), null);
  assert.deepEqual(lock('plate', 'neonheart', me), { coins: null, style: 160 });
  assert.equal(lock('plate', 'warmedup', me), null);
  assert.deepEqual(lock('plate', 'tablehog', me), { level: 10 });
  const air = itemOf('plate', 'airtime')!.after!;
  assert.deepEqual(lock('plate', 'airtime', me), { deed: air, n: 19, then: 600 });
  assert.deepEqual(lock('plate', 'airtime', { ...me, life: { jump: 20 } }), { coins: null, style: 600 });
  assert.equal(lock('plate', 'airtime', { ...me, own: ['airtime'] }), null, 'bought is bought');
  assert.deepEqual(lock('plate', 'giantslayer', me), { deed: itemOf('plate', 'giantslayer')!.after!, n: 2, then: null });
  assert.equal(lock('plate', 'giantslayer', { ...me, stars: { grand: 3 } }), null);
  assert.deepEqual(
    earnedBy('jump', 19, 20).map(i => i.id),
    ['airtime'],
  );
  assert.deepEqual(earnedBy('jump', 20, 21), []);
  assert.equal(new Set(ITEMS.map(i => i.id)).size, ITEMS.length, 'what was bought is kept by its id alone');
  assert.ok(PARTS.plate.length <= 36);
  assert.equal(look(put(PLAIN, 'plate', 'dragonlord')), look(PLAIN), 'a title changes nobody');
});
test('an opponent nobody has met yet stays a secret, in the locker too', () => {
  const names = RIVALS.flatMap(r => [r.short, r.name]);
  // Somebody who has just begun, and somebody who is half way through.
  for (const [stars, met] of [
    [{}, 1],
    [{ gramps: 1, polly: 3, chip: 2 }, 4],
    [{ gramps: 1, polly: 3, chip: 2, dizzy: 1, brick: 1, skye: 1, smashley: 1 }, 8],
  ] as const)
    RIVALS.forEach((r, i) => {
      const open = i < met,
        l = lock('racket', r.id, { level: 1, own: [], stars, life: {} });
      assert.equal(isKnown(r.id, stars), open);
      assert.equal(nameOf('racket', r.id, stars), open ? r.short : '???');
      assert.equal(inWords(r.id, stars), open ? r.short : `opponent ${i + 1}`);
      assert.deepEqual(l, r.id in stars ? null : { beat: open ? r.short : `opponent ${i + 1}` });
    });
  assert.equal(nameOf('racket', 'grand'), '???', 'whoever forgets to say who has been met gives nothing away');
  // Whoever has won against somebody out of turn, in a save from long ago, knows them.
  assert.ok(isKnown('skye', { skye: 1 }));
  for (const i of ITEMS) for (const n of names) assert.ok(!`${i.name} ${i.after?.text}`.includes(n), `${i.id} gives away ${n}`);
  // In the endless rally everybody hears these two, whoever they know.
  for (const r of RIVALS) for (const n of names) assert.ok(!`${r.won} ${r.trick}`.includes(n), `${r.short} talks about ${n}`);
});
test('the default look takes everything off, but not who somebody is', () => {
  for (const body of ['boy', 'girl']) {
    let o = put(put(PLAIN, 'body', body), 'hair', 'mohawk');
    for (const [p, id] of [
      ['racket', 'pizza'],
      ['trail', 'gold'],
      ['dance', 'robot'],
      ['head', 'crown'],
      ['plate', 'century'],
      ['pet', 'frog'],
    ] as const)
      o = put(o, p, id);
    const b = basic(o);
    assert.deepEqual([idOf(b, 'body'), idOf(b, 'plate'), idOf(b, 'pet')], [body, 'century', 'frog']);
    assert.deepEqual(
      [idOf(b, 'racket'), idOf(b, 'trail'), idOf(b, 'dance'), idOf(b, 'head')],
      ['hero', 'plain', 'cheer', idOf(PLAIN, 'head')],
    );
    assert.notEqual(idOf(b, 'hair'), 'mohawk');
    assert.deepEqual(read(write(o)).outfit, o, 'and back again');
  }
});
test('stars: three for at most one point against, two for at most three', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 12].map(starsFor), [3, 3, 2, 2, 1, 1]);
});
