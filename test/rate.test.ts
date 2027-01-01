import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIVELY, WARM, due, restful } from '../src/app/rate.ts';

/** Pictures in ten seconds on a screen with so many a second, after everything has been quiet for a while. */
function drawn(hz: number, u: Parameters<typeof restful>[0], still = false, quiet = 60, t = 100) {
  let n = 0,
    last = 0;
  for (let i = 1; i <= hz * 10; i++) {
    const now = (i * 1000) / hz + (i % 3) * 0.4; // never quite punctual
    if (due(now - last, restful(u, still, quiet, t))) {
      n++;
      last = now;
    }
  }
  return n / 10;
}
const at = (
  screen: 'title' | 'play' | 'locker' | 'watch' | 'speed',
  panel: 'pause' | 'settings' | null = null,
  mode: 'demo' | 'rally' | 'friend' = 'rally',
) => ({ screen, panel, mode });

test('a match gets every picture the phone can draw', () => {
  for (const hz of [60, 90, 120]) for (const s of ['play', 'watch', 'speed'] as const) assert.equal(drawn(hz, at(s)), hz);
  assert.equal(drawn(60, at('play'), true), 60, 'waiting for the serve after a pause');
  assert.equal(drawn(60, at('play', 'pause', 'friend'), true), 60, 'against people nothing is slowed down');
});
test('quiet menus need thirty a second and a pause twelve, whatever the screen can do', () => {
  for (const hz of [60, 90, 120]) {
    for (const s of ['title', 'locker'] as const) assert.ok(Math.abs(drawn(hz, at(s)) - 30) <= 1, `${hz}: ${drawn(hz, at(s))}`);
    assert.ok(Math.abs(drawn(hz, at('play', 'pause'), true) - 12) <= 1);
  }
});
test('after a touch, a change of screen and at the start everything is at full speed', () => {
  assert.equal(drawn(60, at('locker'), false, LIVELY - 0.1), 60);
  assert.equal(drawn(60, at('title'), false, 60, WARM - 1), 60);
});
