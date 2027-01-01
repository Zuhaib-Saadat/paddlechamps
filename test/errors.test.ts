import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST, add, describe, details, readSlips, type Slip } from '../src/app/errors.ts';

test('whatever is thrown can be written down', () => {
  assert.match(describe(new TypeError('no ball')), /^TypeError: no ball\n/);
  const round: Record<string, unknown> = {};
  round.me = round;
  for (const x of [null, undefined, 3, 'text', {}, round, Symbol('x'), () => 1]) assert.equal(typeof describe(x), 'string');
  assert.ok(describe(new Error('x'.repeat(5000))).length <= 900);
});
test('the same error in every picture does not push the others out', () => {
  let l: Slip[] = add([], 'first', 'title', 1);
  for (let i = 0; i < 500; i++) l = add(l, 'again', 'play', i);
  assert.deepEqual(
    l.map(s => [s.text, s.n]),
    [
      ['first', 1],
      ['again', 500],
    ],
  );
  for (let i = 0; i < 50; i++) l = add(l, `no ${i}`, 'play', i);
  assert.equal(l.length, MOST);
});
test('junk in the storage is no second error', () => {
  for (const raw of [null, '', '{', '{}', 'null', '[1, null, {"at":1}]', '[{"at":"x","text":1,"on":2,"n":3}]'])
    assert.deepEqual(readSlips(raw), []);
  const l = add([], 'a', 'b', 5);
  assert.deepEqual(readSlips(JSON.stringify(l)), l);
});
test('the details tell nobody the way into a lobby', () => {
  const text = details(add([], 'Error: x\nat f (https://game.example/?with=abcdefgh:3:4)', 'lobby', 0), 'Browser');
  assert.ok(!text.includes('abcdefgh'));
  assert.match(text, /on lobby/);
  assert.match(text, /:3:4/);
});
