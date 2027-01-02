// Every screen at several sizes, and on phones with larger letters: nothing cut off, covered, squeezed or too small for a thumb.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { finish, open } from './browser.ts';
import { RICH, SCREENS } from './screens.ts';

after(finish);
for (const [width, height, letters] of [
  [414, 900],
  [320, 568],
  [1280, 720],
  [820, 1180],
  [414, 900, 1.3],
  [320, 568, 2],
] as [number, number, number?][])
  for (const [who, saved] of [
    ['a new player', undefined],
    ['long names and big numbers', RICH],
  ] as const)
    test(`${width}x${height}${letters ? `, letters ${letters} times as large` : ''}, ${who}`, async () => {
      const p = await open({ clock: true, size: [width, height], saved }),
        bad: string[] = [];
      await p.do(`g.controls.update = () => {}; g.controls.moves = '${width > height ? 'keys' : 'tilt'}'`); // wide windows are for computers
      if (letters) {
        await p.enlarge(letters);
        assert.equal(await p.do("return 'big' in document.documentElement.dataset"), true);
      }
      for (const [name, f] of Object.entries(SCREENS)) {
        await p.do(`g.title(); g.ui.set({ panel: null }); ${f}`);
        await p.run(3200);
        for (const x of await p.audit()) bad.push(`${name}: ${x}`);
      }
      await p.close();
      assert.deepEqual(bad, []);
    });
