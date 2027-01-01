// Friends, invitations and high scores at the meeting place, without any network: desks in memory that ask each other.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ASK, Desk, FRIENDS, KEEP, cleanCard, idOf, link, type Data, type FriendView, type Io, type On } from '../meet/desk.ts';
import { Room } from '../meet/room.ts';
import { bestRuns, hearDesk, ranking, type FriendView as Shown } from '../src/app/friends.ts';
import { look as lookInto, pack } from '../src/app/backup.ts';
import { parse } from '../src/app/save.ts';
import { Rng } from '../src/core/math.ts';

const id = (n: number) => n.toString(16).padStart(32, '0'),
  best = (score: number) => ({ score, returns: 9, streak: 8, mult: 3, beaten: 2 });
/** All desks there are. `down`: cannot be reached right now. */
class Town {
  desks = new Map<string, Desk>();
  said = new Map<string, Record<string, unknown>[]>();
  on = new Map<string, On>();
  down = new Set<string>();
  stored = new Map<string, string>();
  now = 1000;
  call: Io['call'] = async (to, what, body) =>
    this.down.has(to) ? null : this.desk(to).serve(what, JSON.parse(JSON.stringify(body)) as Record<string, unknown>, this.now);
  desk(me: string): Desk {
    let d = this.desks.get(me);
    if (!d) {
      const d2: Desk = (d = new Desk(
        me,
        {
          call: this.call,
          say: m => void (this.said.get(me) ?? this.said.set(me, []).get(me)!).push(m as Record<string, unknown>),
          save: async () => {
            if (d2.d.friends.length) this.stored.set(me, JSON.stringify(d2.d));
            else this.stored.delete(me);
          },
          on: () => this.on.get(me) ?? 'off',
        },
        this.stored.has(me) ? (JSON.parse(this.stored.get(me)!) as Data) : undefined,
      ));
      this.desks.set(me, d);
    }
    return d;
  }
  tell(me: string, m: Record<string, unknown>) {
    return this.desk(me).hear(m, this.now);
  }
  last(me: string, kind: string) {
    return (this.said.get(me) ?? []).filter(m => m.desk === kind).at(-1);
  }
  async friends(a: string, b: string) {
    assert.ok(await link(this.call, { id: a, name: 'A' + a.slice(-2) }, { id: b, name: 'B' + b.slice(-2) }));
  }
  async list(me: string) {
    await this.tell(me, { to: 'list' });
    return this.last(me, 'list')!.friends as FriendView[];
  }
}
const [A, B, C] = [id(1), id(2), id(3)];

test('friends see each other with name, clothes and records, and nobody else does', async () => {
  const t = new Town();
  await t.friends(A, B);
  t.on.set(B, 'here');
  await t.tell(B, { to: 'card', card: { name: '  Ben  ', look: 'abc', best: { normal: best(500), crazy: best(1) }, mail: 'x' } });
  const [b] = await t.list(A);
  assert.deepEqual(b, { id: B, name: 'Ben', look: 'abc', best: { normal: best(500) }, on: 'here' });
  for (const what of ['card', 'ask', 'answer', 'unask', 'drop'] as const)
    assert.deepEqual(await t.call(B, what, { from: C, code: 'abcdefgh' }), { ok: false }, what);
  assert.deepEqual(await t.call(B, 'card', { from: 'x' }), { ok: false });
  assert.deepEqual(await t.call(B, 'card', { from: B }), { ok: false });
  assert.ok(!t.stored.has(C), 'whoever has no friends leaves nothing behind');
});
test('a new friend has their name from the lobby until their phone says more', async () => {
  const t = new Town();
  await t.friends(A, B);
  assert.equal((await t.list(A))[0]!.name, 'B02');
});
test('an invitation arrives, can be declined, withdrawn, and does not stand for ever', async () => {
  const t = new Town();
  await t.friends(A, B);
  await t.tell(A, { to: 'card', card: { name: 'Ann' } });
  const ask = () => (t.last(B, 'asks')?.asks as { from: string; name: string; code: string }[]) ?? [];
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  assert.equal(t.last(A, 'sent')!.on, 'off');
  assert.equal(ask().length, 0, 'nobody is asked later for something long ago');
  t.now += 5;
  t.on.set(B, 'busy');
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  assert.equal(t.last(A, 'sent')!.on, 'busy');
  assert.deepEqual([ask()[0]!.name, ask()[0]!.code, ask().length], ['Ann', 'abcdefgh', 1]);
  const n = t.said.get(B)!.length;
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  assert.equal(t.said.get(B)!.length, n, 'not again at once');
  await t.tell(B, { to: 'answer', who: A, yes: false });
  assert.equal(ask().length, 0);
  assert.equal(t.last(A, 'no')!.who, B);
  t.now += 5;
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  await t.tell(A, { to: 'withdraw', who: B });
  assert.equal(ask().length, 0);
  t.now += 5;
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  t.now += ASK.stands - 10;
  await t.desk(B).visit(t.now);
  assert.equal(ask().length, 1, 'a reload does not lose it');
  t.now += 11;
  await t.desk(B).visit(t.now);
  assert.equal(ask().length, 0);
  await t.tell(A, { to: 'invite', who: C, code: 'abcdefgh' });
  assert.equal(t.said.get(C), undefined, 'only friends can be asked');
  t.now += 5;
  await t.tell(A, { to: 'invite', who: B, code: '<script>' });
  assert.equal(ask().length, 0);
});
test('either side can end it, and a desk that could not be reached then notices later', async () => {
  const t = new Town();
  await t.friends(A, B);
  await t.friends(A, C);
  await t.tell(B, { to: 'end', who: A });
  assert.deepEqual(
    (await t.list(A)).map(f => f.id),
    [C],
  );
  assert.ok(!t.stored.has(B));
  t.down.add(A);
  await t.tell(C, { to: 'end', who: A });
  t.down.clear();
  assert.equal(t.desk(A).d.friends.length, 1);
  assert.equal((await t.list(A)).length, 0);
  assert.ok(!t.stored.has(A));
  await t.friends(A, B);
  t.down.add(B);
  const [b] = await t.list(A);
  assert.deepEqual([b!.id, b!.on], [B, 'off'], 'a friend whose desk does not answer stays a friend');
});
test('no more than fifty friends, and a friendship is on both desks or on none', async () => {
  const t = new Town();
  for (let i = 0; i < FRIENDS; i++) await t.friends(A, id(100 + i));
  assert.equal(await link(t.call, { id: A, name: 'A' }, { id: B, name: 'B' }), false);
  assert.equal(await link(t.call, { id: B, name: 'B' }, { id: A, name: 'A' }), false);
  assert.equal(t.desk(A).d.friends.length, FRIENDS);
  assert.equal(t.desk(B).d.friends.length, 0);
  assert.ok(await link(t.call, { id: A, name: 'A' }, { id: id(100), name: 'B' }), 'those who are friends already stay it');
  assert.equal(t.desk(A).d.friends.length, FRIENDS);
});
test('a desk is forgotten half a year after the last visit, and its friends notice', async () => {
  const t = new Town();
  await t.friends(A, B);
  t.now += KEEP - 10;
  await t.desk(A).visit(t.now);
  assert.ok(!t.desk(A).dead(t.now + 20));
  assert.ok(t.desk(B).dead(t.now + 20));
  t.desks.delete(B);
  t.stored.delete(B);
  assert.equal((await t.list(A)).length, 0);
});
test('whatever a phone sends, only a tidy card is kept', () => {
  for (const x of [null, 1, 'a', [], { best: [] }, { best: { easy: null } }, { best: { easy: { score: NaN } } }, { name: 5, look: {} }])
    assert.deepEqual(cleanCard(x), { name: 'Player', look: 'hero', best: {} });
  const c = cleanCard({
    name: 'x'.repeat(99),
    look: '<b>',
    best: { pro: { score: 1e99, returns: -4, streak: 2.6, mult: 'a', beaten: Infinity } },
  });
  assert.equal(c.name.length, 14);
  assert.equal(c.look, 'hero');
  assert.deepEqual(c.best.pro, { score: 1e9, returns: 0, streak: 3, mult: 0, beaten: 0 });
});
test('the number that others know says nothing about the secret one', async () => {
  const s = 'a'.repeat(32),
    i = await idOf(s);
  assert.match(i, /^[a-f0-9]{32}$/);
  assert.notEqual(i, s);
  assert.equal(i, await idOf(s));
  assert.notEqual(i, await idOf('b' + s.slice(1)));
});
test('a thousand random evenings: nobody has a friend who does not have them, once everybody has looked', async () => {
  const r = new Rng(5),
    t = new Town(),
    all = Array.from({ length: 7 }, (_, i) => id(i + 1)),
    any = () => all[Math.floor(r.next() * all.length)]!;
  for (let i = 0; i < 1000; i++) {
    const a = any(),
      b = any(),
      x = r.next();
    t.now += r.next() * 60;
    t.down = new Set(r.next() < 0.3 ? [any()] : []);
    for (const p of all) t.on.set(p, (['here', 'busy', 'off'] as const)[Math.floor(r.next() * 3)]!);
    if (x < 0.3) {
      if (a !== b) await link(t.call, { id: a, name: 'P' }, { id: b, name: 'Q' });
    } else if (x < 0.5) await t.tell(a, { to: 'end', who: b });
    else if (x < 0.7) await t.tell(a, { to: 'invite', who: b, code: 'abcdefgh' });
    else if (x < 0.8) await t.tell(a, { to: 'answer', who: b, yes: r.next() < 0.5 });
    else if (x < 0.9) t.desks.delete(a);
    else await t.list(a);
    if (i % 20 === 19) {
      t.down.clear();
      for (const p of all) await t.list(p);
      for (const p of all) for (const f of t.desk(p).d.friends) assert.ok(t.desk(f.id).knows(p), `${i}`);
    }
  }
});

test('in a lobby both have to say yes; a no is not told and ends the asking', () => {
  const room = new Room('lobby'),
    join = (k: string) => {
      const p = room.join(k.repeat(32), k, true, 0);
      assert.ok(typeof p !== 'string');
      p.desk = id(k.charCodeAt(0));
      return p.id;
    },
    a = join('a'),
    b = join('b'),
    c = join('c');
  assert.equal(room.befriend(a, b), 'asked');
  assert.equal(room.befriend(a, b), null);
  assert.deepEqual([room.view(b).asks, room.view(a).asked, room.view(c).asks], [[a], [b], []]);
  assert.equal(room.befriend(a, a), null);
  assert.equal(room.befriend(a, 'p99'), null);
  assert.equal(room.befriend(b, a), 'both');
  room.befriended(b, a, true);
  assert.deepEqual([room.view(a).pals, room.view(b).pals, room.view(b).asks], [[b], [a], []]);
  assert.equal(room.befriend(c, a), 'asked');
  assert.ok(room.refuse(a, c));
  assert.ok(!room.refuse(a, c));
  assert.deepEqual([room.view(a).asks, room.view(c).asked], [[], [a]]);
  assert.equal(room.befriend(c, a), null);
  assert.equal(room.befriend(a, c), 'both', 'but the one who said no may think again');
  room.befriended(a, c, false);
  assert.deepEqual([room.view(a).pals, room.view(c).asked], [[b], []]);
  room.leave(b, 1);
  assert.deepEqual(room.view(a).pals, []);
  const old = new Room('lobby', JSON.parse(JSON.stringify({ kind: 'lobby', people: room.d.people.map(({ desk: _, ...p }) => p), ids: 9 })));
  assert.deepEqual(old.view(a).asks, [], 'a lobby from before there were friends');
  assert.equal(old.view(a).people[0]!.desk, '');
  const s = new Room('random');
  const p = s.join('x'.repeat(32), 'x', true, 0);
  assert.ok(typeof p !== 'string');
  p.desk = id(9);
  assert.equal(s.view(p.id).people[0]!.desk, '', 'strangers learn nothing');
});

test('the phone takes only what makes sense from the desk', async () => {
  for (const x of [null, 5, [], {}, { desk: 'x' }]) assert.equal(hearDesk(x), null);
  assert.deepEqual(
    hearDesk({
      desk: 'asks',
      asks: [{ from: 'x', code: 'abcdefgh' }, { from: A, code: '../x' }, 5, { from: A, code: 'abcdefgh', secs: 1e9, name: 'n'.repeat(50) }],
    }),
    { desk: 'asks', asks: [{ from: A, name: 'n'.repeat(14), code: 'abcdefgh', secs: 600 }] },
  );
  const t = new Town();
  await t.friends(A, B);
  await t.tell(B, { to: 'card', card: { name: 'Ben', look: 'abc', best: { normal: best(500) } } });
  await t.list(A);
  const m = hearDesk(t.last(A, 'list'));
  assert.ok(m?.desk === 'list');
  assert.deepEqual(m.friends, [{ id: B, name: 'Ben', look: 'abc', best: { normal: best(500) }, on: 'off' }]);
});
test('the ranking and the best runs', () => {
  const f = (i: string, name: string, n: number): Shown => ({ id: i, name, look: '', on: 'off', best: { normal: best(n) } }),
    me = { name: 'Me', look: '', best: { normal: best(300), pro: best(5) } };
  assert.deepEqual(
    ranking(me, [f(A, 'A', 200), f(B, 'B', 400), f(C, 'C', 0)], 'normal').map(p => p.name),
    ['B', 'Me', 'A'],
  );
  assert.deepEqual(
    ranking(me, [f(A, 'A', 9)], 'pro').map(p => p.name),
    ['Me'],
  );
  assert.deepEqual(ranking(me, [], 'easy'), []);
  const run = (score: number, level: 'normal' | 'pro' = 'normal') => ({ level, score, beaten: 1, streak: 2, till: 100 });
  assert.deepEqual(
    bestRuns([run(5), run(9), run(0), run(7, 'pro'), run(1), run(2), run(3), run(4)], best(8), 'normal').map(r => r.score),
    [9, 5, 4, 3, 2],
  );
  assert.deepEqual(
    bestRuns([run(5)], best(800), 'normal').map(r => [r.score, r.till]),
    [
      [800, 0],
      [5, 100],
    ],
    'a record from before there was a journal',
  );
  assert.deepEqual(bestRuns([], undefined, 'pro'), []);
});
test('old saves have no friends, and friends move to another phone with the backup', () => {
  const old = parse('{"stars":{"gramps":2}}');
  assert.deepEqual([old.desk, old.pals, old.stars.gramps], ['', false, 2]);
  assert.deepEqual([parse('{"desk":"<b>","pals":true}').desk, parse('{"desk":"<b>","pals":true}').pals], ['', false]);
  const s = { ...old, desk: A, pals: true },
    l = lookInto(pack(s));
  assert.deepEqual([l!.saved.desk, l!.saved.pals], [A, true]);
});

test('an invitation that came too soon after the last one still arrives, because the phone repeats it', async () => {
  const t = new Town();
  await t.friends(A, B);
  t.on.set(B, 'here');
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  await t.tell(A, { to: 'withdraw', who: B });
  const n = t.said.get(A)!.length;
  t.now += 1;
  await t.tell(A, { to: 'invite', who: B, code: 'newlobby' });
  assert.equal(t.said.get(A)!.length, n, 'nothing is said, so the phone asks again');
  t.now += 2.3;
  await t.tell(A, { to: 'invite', who: B, code: 'newlobby' });
  assert.equal(t.last(A, 'sent')!.on, 'here');
  assert.equal((t.last(B, 'asks')!.asks as { code: string }[])[0]!.code, 'newlobby');
});
test('whoever wants to be forgotten is gone everywhere, also from a desk that could not be reached just then', async () => {
  const t = new Town();
  await t.friends(A, B);
  await t.friends(A, C);
  await t.friends(B, C);
  await t.tell(A, { to: 'card', card: { name: 'Ann', look: 'abc', best: { normal: best(5) } } });
  t.on.set(B, 'here');
  await t.tell(A, { to: 'invite', who: B, code: 'abcdefgh' });
  assert.ok(t.stored.has(A));
  t.down.add(C);
  await t.tell(A, { to: 'forget' });
  assert.ok(!t.stored.has(A));
  assert.deepEqual(t.last(A, 'list')!.friends, []);
  assert.equal(t.desk(A).d.card.name, 'Player');
  assert.deepEqual(t.desk(A).d.card.best, {});
  assert.deepEqual(
    (await t.list(B)).map(f => f.id),
    [C],
  );
  assert.deepEqual(t.last(B, 'asks')!.asks, []);
  t.down.clear();
  assert.deepEqual(
    (await t.list(C)).map(f => f.id),
    [B],
  );
});
