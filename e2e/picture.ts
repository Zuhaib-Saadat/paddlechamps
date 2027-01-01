// Pictures of screens by hand, from a running copy of the game:
//   GAME=http://127.0.0.1:5196/ node --import ./tools/ts.mjs e2e/picture.ts out.png 414x900 "g.tour()" ["" | rich]
import { finish, open } from './browser.ts';
import { RICH } from './screens.ts';
const [file = 'out.png', size = '414x900', f = '', who = ''] = process.argv.slice(2),
  p = await open({ clock: true, size: size.split('x').map(Number) as [number, number], saved: who ? RICH : undefined });
await p.do(f);
await p.run(3200);
await p.page.screenshot({ path: file });
console.log(await p.audit());
await finish();
