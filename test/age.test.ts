// The first question: what counts as an answer, and from when on somebody may play online.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ONLINE_FROM, ageOf, mayMeet, readBorn, years } from '../src/app/age.ts';
import { parse } from '../src/app/save.ts';

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

test('somebody is a year older from the month after the birthday on, never earlier', () => {
  const b = { y: 2014, m: 5 };
  assert.equal(ageOf(b, day(2027, 4, 30)), 12);
  assert.equal(ageOf(b, day(2027, 5, 31)), 12, 'the birthday may be today or may still come');
  assert.equal(ageOf(b, day(2027, 6, 1)), 13);
  assert.equal(ageOf({ y: 2013, m: 12 }, day(2026, 12, 31)), 12);
  assert.equal(ageOf({ y: 2013, m: 12 }, day(2027, 1, 1)), 13);
});
test('online from 13 on, and not before the question is answered', () => {
  assert.equal(ONLINE_FROM, 13);
  const now = day(2027, 1, 2);
  assert.equal(mayMeet(null, now), false);
  assert.equal(mayMeet({ y: 2014, m: 1 }, now), false);
  assert.equal(mayMeet({ y: 2013, m: 12 }, now), true);
  assert.equal(mayMeet({ y: 1950, m: 3 }, now), true);
  assert.equal(mayMeet({ y: 2027, m: 1 }, now), false);
  assert.equal(mayMeet({ y: 2040, m: 1 }, now), false, 'a clock that is wrong lets nobody in');
});
test('the dial goes from this year back to the oldest people', () => {
  const l = years(day(2027, 1, 2));
  assert.equal(l[0], 2027);
  assert.equal(l.at(-1), 1908);
  for (const y of l) assert.ok(readBorn({ y, m: 1 }));
});
test('anything that is no month and year is no answer, and the rest of the saved game stays', () => {
  for (const x of [
    undefined,
    null,
    5,
    'x',
    [],
    {},
    { y: 2000 },
    { m: 5 },
    { y: '2000', m: 5 },
    { y: 2000, m: 0 },
    { y: 2000, m: 13 },
    { y: 2000.5, m: 1 },
    { y: 1, m: 1 },
  ])
    assert.equal(readBorn(x), null, JSON.stringify(x));
  assert.deepEqual(readBorn({ y: 2000, m: 5, d: 3 }), { y: 2000, m: 5 });
  const old = parse(JSON.stringify({ learned: true, played: 5, stars: { gramps: 2 } }));
  assert.equal(old.born, null, 'somebody who played before is asked once');
  assert.equal(old.stars['gramps'], 2);
  assert.deepEqual(parse(JSON.stringify({ born: { y: 1990, m: 2 } })).born, { y: 1990, m: 2 });
});
