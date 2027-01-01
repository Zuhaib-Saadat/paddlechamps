// Is the published game there, and can a lobby be opened? Run every 30 minutes by .github/workflows/watch.yml, and by hand:
//   node --import ./tools/ts.mjs tools/alive.ts [address of the game]
import { pack } from '../src/net/hello.ts';

const GAME = process.argv[2] ?? 'https://zuhaib-saadat.github.io/paddlechamps/',
  TRIES = 3,
  PAUSE = 20000;
const get = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url} answers ${r.status}`);
  return r.text();
};

async function look(): Promise<string> {
  const page = await get(GAME),
    file = page.match(/assets\/index-[\w-]+\.js/)?.[0];
  if (!file) throw new Error('the page has no program in it');
  const code = await get(new URL(file, GAME).href),
    place = code.match(/https?:\/\/(?:[a-z0-9.-]+\.workers\.dev|127\.0\.0\.1:\d+)/)?.[0];
  if (!place) return 'The page and its program are there. It was built without online play.';
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''),
    [url, protocols] = pack(`${place}/lobby/watchman?key=${key}&make=1&name=Watchman`),
    t = Date.now();
  // Node lets a program say where it comes from; the meeting place only answers the game's own address.
  const ws = new WebSocket(url.replace(/^http/, 'ws'), { protocols, headers: { origin: new URL(GAME).origin } } as unknown as string[]);
  try {
    await new Promise<void>((yes, no) => {
      const late = setTimeout(() => no(new Error('the meeting place says nothing for 15 seconds')), 15000);
      ws.onmessage = e => {
        const m = JSON.parse(String(e.data)) as { room?: string };
        if (m.room === 'state') {
          clearTimeout(late);
          yes();
        }
      };
      ws.onerror = ws.onclose = () => {
        clearTimeout(late);
        no(new Error('the meeting place does not open a lobby'));
      };
    });
  } finally {
    ws.onclose = null;
    ws.close();
  }
  return `The page is there and a lobby opened after ${Date.now() - t} ms.`;
}

for (let i = 1; ; i++) {
  try {
    console.log(await look());
    process.exit(0);
  } catch (e) {
    console.log(`Try ${i}: ${(e as Error).message}`);
    if (i === TRIES) process.exit(1);
    await new Promise(r => setTimeout(r, PAUSE));
  }
}
