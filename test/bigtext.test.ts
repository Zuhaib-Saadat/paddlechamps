// Larger letters: how far they may grow, and that what has a fixed place never does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOST, sizes } from '../src/app/bigtext.ts';

test('letters grow as the phone wants it, but never beyond what the screens have room for', () => {
  for (const [zoom, seen] of [
    [1, 1],
    [1.02, 1],
    [1.15, 1.15],
    [1.3, 1.3],
    [1.5, MOST],
    [2, MOST],
    [0.85, 1],
  ] as const) {
    const s = sizes(zoom);
    assert.ok(Math.abs(s.text * zoom - seen) < 0.03, `${zoom}: writing ends up ${s.text * zoom} times as large`);
    assert.ok(Math.abs(s.still * zoom - 1) < 0.03, `${zoom}: scores and logo stay`);
    assert.equal(s.big, seen > 1.03);
  }
});
test('a measurement that makes no sense changes nothing', () => {
  for (const zoom of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 50, 0.01])
    assert.deepEqual(sizes(zoom), { text: 1, still: 1, big: false });
});
