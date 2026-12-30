// Faces, phrases and moves: their numbers go over the line, so an old game and a new one have to mean the same.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOW, DISCO, EMOTES, FACE_ROW, PHRASES, TRICK, TWIST, answer, moveOf } from '../src/emotes.ts';
import { Thumb, type ThumbEvent } from '../src/input/gesture.ts';
import { hear } from '../src/net/meeting.ts';

test('a number means the same for ever', () => {
  const is = (n: number) => EMOTES.get(n)?.text; assert.deepEqual([0, 1, 2, 3, 4, 5].map(is), ['😂', '😎', '😱', '😭', '❤️', '🔥']);
  assert.deepEqual([20, 23, 26, 27, 30, 31, 32, 38, 40].map(is), ['Hello!', 'Yes!', 'Nice shot!', 'Oops!', 'Good game!', 'Again!', 'Thanks!', "We'll see!", 'Next, please!']); assert.deepEqual([TRICK, DISCO, TWIST, BOW], [90, 91, 92, 93]); assert.deepEqual([90, 91, 92, 93].map(n => EMOTES.get(n)!.act), ['trick', 'disco', 'twist', 'bow']);
  for (const n of EMOTES.keys()) assert.ok(Number.isInteger(n) && n >= 0 && n < 100, 'the meeting place passes on nothing above 99');
});
test('there is something to say at every moment, and it is short', () => { for (const l of [...Object.values(PHRASES), FACE_ROW]) for (const n of l) { const e = EMOTES.get(n)!; assert.ok(e && e.kind !== 'move'); assert.ok(e.text.length <= 14); } for (const l of Object.values(PHRASES)) { assert.equal(new Set(l).size, 3); assert.ok(l.reduce((a, n) => a + EMOTES.get(n)!.text.length, 0) <= 36, 'three have to fit side by side'); } });
test('the computer answers with something that exists, or with nothing', () => { for (const n of [...EMOTES.keys(), 77, -1, NaN]) for (let r = 0; r < 1; r += 0.05) { const a = answer(n, r); assert.ok(a === null || EMOTES.has(a), `${n} ${r}`); } assert.equal(answer(TRICK, 0), TRICK); assert.equal(answer(TRICK, 0.99), null); });
test('a swipe up throws the racket, sideways are the two dances, down is a bow', () => {
  assert.deepEqual([0, 30, -40, 90, 60, -90, -120, 180, -170].map(moveOf), [TRICK, TRICK, TRICK, DISCO, DISCO, TWIST, TWIST, BOW, BOW]);
  const way = (dx: number, dy: number) => { const l: ThumbEvent[] = [], t = new Thumb(e => l.push(e)); t.down(1, 200, 600, 0); for (let i = 1; i <= 6; i++) t.move(1, 200 + dx * i / 6, 600 + dy * i / 6, i * 0.012); t.up(1, 200 + dx, 600 + dy, 0.08); const s = l.find(e => e.type === 'swing'); assert.ok(s?.type === 'swing'); return moveOf(s.way); };
  assert.deepEqual([way(0, -120), way(140, -20), way(-140, 30), way(10, 120)], [TRICK, DISCO, TWIST, BOW]);
});
test('what others send is a number, nothing else', () => { assert.deepEqual(hear({ room: 'emote', from: 'p2', what: 91 }), { room: 'emote', from: 'p2', what: 91 }); assert.deepEqual(hear({ room: 'emote', from: 'p2', what: 'You smell' }), { room: 'emote', from: 'p2', what: 0 }); });
