import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const TEXT = readFileSync(new URL('../src/offline/worker.js', import.meta.url), 'utf8'),
  HOME = 'https://x.test/game/';
type Net = (path: string, signal?: AbortSignal) => Promise<Response> | Response;
/** The phone's memory for copies, shared by all versions. */
class Shelf {
  all = new Map<string, Map<string, Response>>();
  keys = async () => [...this.all.keys()];
  delete = async (k: string) => this.all.delete(k);
  open = async (k: string) => {
    let m = this.all.get(k);
    if (!m) this.all.set(k, (m = new Map()));
    return { put: async (u: string, r: Response) => void m.set(u, r), match: async (u: string) => m.get(u)?.clone() };
  };
}
/** One version of the worker, as vite.config.ts builds it. */
function worker(v: string, caches: Shelf, net: Net, patience = 40) {
  const on = new Map<string, (e: unknown) => void>(),
    files = ['', `assets/index-${v}.js`, `assets/index-${v}.css`, 'icon.png'],
    self = {
      location: { href: `${HOME}sw.js` },
      addEventListener: (k: string, f: (e: unknown) => void) => on.set(k, f),
      skipWaiting() {},
      clients: { claim: async () => {} },
    };
  const fetch = async (r: Request | { url: string }, o?: { signal?: AbortSignal }) => net(r.url.slice(HOME.length), o?.signal);
  runInNewContext(
    TEXT.replace('/* files */ []', JSON.stringify(files))
      .replace("/* version */ ''", `'${v}'`)
      .replace('PATIENCE = 3000', `PATIENCE = ${patience}`),
    { self, caches, fetch, Request, Response, URL, AbortController, setTimeout, clearTimeout, Promise, Error },
  );
  const wait = (k: string) => {
    let p: Promise<unknown> = Promise.resolve();
    on.get(k)!({ waitUntil: (x: Promise<unknown>) => (p = x) });
    return p;
  };
  return {
    install: () => wait('install'),
    activate: () => wait('activate'),
    async get(path: string, method = 'GET') {
      let p: Promise<Response> | null = null;
      on.get('fetch')!({
        request: { url: path.startsWith('http') ? path : HOME + path, method },
        respondWith: (x: Promise<Response>) => (p = x),
      });
      return p ? (await (p as Promise<Response>)).text() : null;
    },
  };
}
const site =
  (v: string): Net =>
  path =>
    path === ''
      ? new Response(`page ${v} assets/index-${v}.js assets/index-${v}.css`)
      : path === 'icon.png' || path.includes(`-${v}.`)
        ? new Response(`${v} ${path}`)
        : new Response('no', { status: 404 });
const dead: Net = () => Promise.reject(new TypeError('no internet'));

test('without internet, with a silent or a broken server the game starts from its copy', async () => {
  const shelf = new Shelf();
  await worker('a', shelf, site('a')).install();
  for (const net of [
    dead,
    () => new Response('broken', { status: 500 }),
    ((_p, s) => new Promise((_y, no) => s!.addEventListener('abort', () => no(new Error('given up'))))) as Net,
  ]) {
    const w = worker('a', shelf, net);
    for (const p of ['', '?with=abcdef12', 'index.html', '#x']) assert.match((await w.get(p))!, /^page a/);
    assert.equal(await w.get('assets/index-a.js'), 'a assets/index-a.js');
  }
});
test('with internet the newest page wins, also when an older version is put back', async () => {
  const shelf = new Shelf(),
    a = worker('a', shelf, site('b'));
  await worker('a', shelf, site('a')).install();
  assert.match((await a.get(''))!, /^page b/);
  await worker('b', shelf, site('b')).install();
  await worker('b', shelf, site('b')).activate();
  assert.match((await worker('b', shelf, dead).get(''))!, /^page b/);
  await worker('a', shelf, site('a')).install();
  assert.match((await worker('a', shelf, dead).get(''))!, /^page a/, 'the copy of the version that was put back');
});
test('a page from just before an update still gets its files, and no more than two versions are kept', async () => {
  const shelf = new Shelf();
  await shelf.open('another-game');
  for (const v of ['a', 'b', 'c']) {
    const w = worker(v, shelf, site(v));
    await w.install();
    await w.activate();
  }
  assert.deepEqual(await shelf.keys(), ['another-game', 'paddlechamps-b', 'paddlechamps-c']);
  assert.equal(await worker('c', shelf, site('c')).get('assets/index-b.js'), 'b assets/index-b.js');
});
test('half a version is never kept', async () => {
  const shelf = new Shelf();
  await assert.rejects(worker('b', shelf, p => (p === '' ? site('a')(p) : site('b')(p))).install());
  await assert.rejects(worker('b', shelf, p => (p.endsWith('.css') ? dead(p) : site('b')(p))).install());
  assert.deepEqual(await shelf.keys(), []);
});
test('everything else goes past it', async () => {
  const shelf = new Shelf();
  await worker('a', shelf, site('a')).install();
  const w = worker('a', shelf, dead);
  assert.equal(await w.get('https://elsewhere.test/'), null);
  assert.equal(await w.get('sw.js'), null);
  assert.equal(await w.get('', 'POST'), null);
});
