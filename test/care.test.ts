// Looking after the pet: how long it rests, what it brings, and the goal of the week.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARE, REST, newCare, readCare, rests, tend, turnOver } from '../src/care.ts';
import { Profile, monday, newMe, upTo } from '../src/profile.ts';
import { PET_NAME, parse } from '../src/app/save.ts';
import { TABLE } from '../src/core/constants.ts';
import { PETS, Pet, around } from '../src/render/pets.ts';
import { PARTS, PLAIN, idOf, look, put, read, write } from '../src/wardrobe.ts';

const MIN = 60_000,
  day = (i: number) => new Date(Date.UTC(2027, 0, 4 + i)).toISOString().slice(0, 10),
  noon = (i: number) => Date.UTC(2027, 0, 4 + i, 12);
/** Looks after it so many times on that day, always waiting as long as it takes. */
const times = (c: ReturnType<typeof newCare>, i: number, n: number) =>
  Array.from({ length: n }, (_, k) => tend(c, k % 2 ? 'feed' : 'pat', noon(i) + k * 16 * MIN, day(i))!);

test('petting and feeding each rest for a quarter of an hour, one without the other', () => {
  const c = newCare(),
    t = noon(0);
  assert.equal(rests(c, 'pat', t), 0);
  assert.ok(tend(c, 'pat', t, day(0)));
  assert.equal(tend(c, 'pat', t + 1, day(0)), null);
  assert.equal(c.n, 1, 'a second time too soon counts nothing');
  assert.ok(tend(c, 'feed', t + 1, day(0)));
  assert.equal(rests(c, 'pat', t + 5 * MIN), 10 * MIN);
  assert.equal(tend(c, 'pat', t + REST - 1, day(0)), null);
  assert.ok(tend(c, 'pat', t + REST, day(0)));
  assert.equal(c.n, 3);
  assert.equal(rests(c, 'pat', t - 999 * MIN), 0, 'a clock that was put back keeps nobody waiting');
});
test('only the first five of a day bring experience, and every new day begins again', () => {
  const c = newCare(),
    l = times(c, 0, 8);
  assert.deepEqual(
    l.map(x => x.xp),
    [5, 5, 5, 5, 5, 0, 0, 0],
  );
  assert.equal(times(c, 1, 1)[0]!.xp, CARE.xp);
  assert.equal(c.n, 1);
});
test('the goal of the week grows with every week that is managed, up to five times a day, and a missed one changes nothing', () => {
  const c = newCare(),
    got: number[] = [],
    top: boolean[] = [];
  for (let w = 0; w < 7; w++) {
    const goal = turnOver(c, day(w * 7)).goal;
    got.push(goal);
    const all = [0, 1, 2, 3, 4, 5, 6].flatMap(d => times(c, w * 7 + d, goal)),
      won = all.filter(x => x.won);
    assert.equal(won.length, 1, 'once a week');
    assert.equal(won[0]!.coins, CARE.week.coins * goal);
    assert.equal(
      all.reduce((a, x) => a + x.coins, 0),
      won[0]!.coins,
    );
    top.push(won[0]!.top);
    assert.ok(c.met);
  }
  assert.deepEqual(got, [1, 2, 3, 4, 5, 5, 5]);
  assert.deepEqual(top, [false, false, false, false, true, true, true]);
  for (const d of [0, 1, 2, 3]) times(c, 49 + d, 5);
  assert.equal(c.days, 4);
  assert.equal(c.met, false);
  turnOver(c, day(56));
  assert.deepEqual([c.goal, c.days, c.met], [5, 0, false]);
  turnOver(c, day(90));
  assert.equal(c.goal, 5, 'weeks away cost nothing');
  const d = newCare();
  for (const i of [0, 2, 3, 5, 6]) times(d, i, 1);
  assert.ok(d.met, 'any five days of the week');
});
test('a week begins on Monday', () => {
  assert.equal(monday('2027-01-04'), '2027-01-04');
  assert.equal(monday('2027-01-10'), '2027-01-04');
  assert.equal(monday('2027-01-03'), '2026-12-28');
  assert.equal(monday('x'), '');
});
test('it counts for the level and for the title', () => {
  const p = new Profile({ ...newMe(), xp: upTo(3) - 5 }, () => day(0)),
    l = p.tend(5, 30, true);
  assert.deepEqual(
    l.map(x => x.type),
    ['level', 'life'],
  );
  assert.equal(p.level, 3);
  assert.equal(p.me.life.care, 1);
  assert.ok(p.me.coins >= 30);
  assert.deepEqual(p.tend(0, 0, false), []);
});
test('junk in a saved game never stops it', () => {
  for (const x of [null, 7, 'x', [], undefined, {}, { pat: 'x', goal: 0, day: 'today', days: -3, n: NaN, met: 1 }])
    assert.deepEqual(readCare(x), newCare());
  assert.equal(readCare({ goal: 99 }).goal, CARE.most);
  const c = newCare();
  times(c, 0, 2);
  assert.deepEqual(readCare(JSON.parse(JSON.stringify(c))), c);
});
test('the pet travels in the outfit, changes nobody, and an outfit from before has none', () => {
  const o = put(PLAIN, 'pet', 'hummingbird'),
    code = write(o, 1295);
  assert.equal(idOf(read(code).outfit, 'pet'), 'hummingbird');
  assert.ok(code.length <= 40);
  assert.equal(look(o), look(PLAIN));
  assert.equal(idOf(read('a' + '0'.repeat(19)).outfit, 'pet'), 'none');
  assert.equal(PARTS.pet[0], 'none');
  assert.equal(Object.keys(PARTS).at(-1), 'pet', 'new parts only at the end');
});
test('the crab and the frog are there, and every pet has a model', () => {
  assert.deepEqual([...PARTS.pet], [...PETS], 'the same list in the locker and in the 3D world');
  assert.deepEqual(
    PARTS.pet.slice(0, 8),
    ['none', 'cat', 'dog', 'bunny', 'ferret', 'parrot', 'bee', 'hummingbird'],
    'places in the list are in saved games',
  );
  for (const id of PETS.slice(1) as import('../src/render/pets.ts').PetId[]) {
    const p = new Pet(id),
      n = p.mesh.geometry.index!.count / 3;
    assert.ok(n < 2600, `${id} has ${n} triangles`);
    p.dispose();
  }
});
test('beside the table a pet stays where it is, quietly, and only leaves the ground to cheer', () => {
  for (const id of PETS.slice(1) as import('../src/render/pets.ts').PetId[]) {
    const p = new Pet(id);
    p.calm = true;
    p.size = 0.86;
    const run = (secs: number) => {
      let top = 0;
      for (let t = 0; t < secs; t += 1 / 60) {
        p.update(1 / 60, 1.56, 0.55, 2.8, null);
        top = Math.max(top, p.mesh.position.y);
        assert.ok(p.root.position.x === 1.56 && p.root.position.z === 0.55, `${id} does not move away`);
      }
      return top;
    };
    run(1.5);
    const quiet = run(2);
    assert.ok(quiet < 0.06, `${id} sits still (${quiet})`);
    assert.ok(Math.abs(p.root.rotation.y - 2.8) < 0.01, `${id} looks at us`);
    p.play('joy', 1.5);
    assert.ok(run(1.4) > 0.12, `${id} jumps for a point`);
    run(2);
    assert.ok(run(1) < 0.06, `${id} sits down again`);
    p.dispose();
  }
});
test('a pet walks around the table, never through it', () => {
  for (const [ax, az, bx, bz] of [
    [1.56, 0.55, -0.5, 1.9],
    [-0.5, 1.9, 1.56, 0.55],
    [1.56, 0.95, -0.5, 1.95],
    [1.4, 1.8, 1.56, 0.95],
    [-0.56, 2.9, 1.56, 0.55],
    [0, 1.8, 1.56, 0.55],
  ] as const) {
    const p = new Pet('dog');
    p.put(ax, az, 0);
    let t = 0;
    for (; t < 6 && Math.hypot(p.x - bx, p.z - bz) > 0.05; t += 1 / 60) {
      const to = around(p.x, p.z, bx, bz);
      p.update(1 / 60, to.x, to.z, 0, null);
      assert.ok(
        Math.abs(p.x) > TABLE.halfW + 0.15 || Math.abs(p.z) > TABLE.halfL + 0.15,
        `through the table at ${p.x.toFixed(2)} ${p.z.toFixed(2)}`,
      );
    }
    assert.ok(t < 4, `from ${ax} ${az} it arrives (${t.toFixed(1)} s)`);
    p.dispose();
  }
});
test('names of pets are kept by kind, and junk is not', () => {
  const s = parse(
    JSON.stringify({
      petNames: { cat: '  Pickle ', crab: 'x'.repeat(40), frog: '   ', dog: 7, dragon: 'Smaug', none: 'Nobody', __proto__: 'x' },
    }),
  );
  assert.deepEqual(s.petNames, { cat: 'Pickle', crab: 'x'.repeat(PET_NAME) });
  assert.deepEqual(parse('{}').petNames, {});
  for (const x of [null, 3, 'x', []]) assert.deepEqual(parse(JSON.stringify({ petNames: x })).petNames, {});
});
