// Every screen at several sizes: nothing cut off, covered, squeezed or too small for a thumb.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { finish, open } from './browser.ts';
import { RICH, SCREENS } from './screens.ts';

after(finish);
for (const size of [
  [414, 900],
  [320, 568],
  [1280, 720],
  [820, 1180],
] as [number, number][])
  for (const [who, saved] of [
    ['a new player', undefined],
    ['long names and big numbers', RICH],
  ] as const)
    test(`${size.join('x')}, ${who}`, async () => {
      const p = await open({ clock: true, size, saved }),
        bad: string[] = [];
      await p.do(`g.controls.update = () => {}; g.controls.moves = '${size[0] > size[1] ? 'keys' : 'tilt'}'`); // wide windows are for computers
      for (const [name, f] of Object.entries(SCREENS)) {
        await p.do(`g.title(); g.ui.set({ panel: null }); ${f}`);
        await p.run(3200);
        for (const x of await p.audit()) bad.push(`${name}: ${x}`);
      }
      await p.close();
      assert.deepEqual(bad, []);
    });
