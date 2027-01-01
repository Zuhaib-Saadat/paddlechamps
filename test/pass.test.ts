// Passes for the relay: only what is needed, seldom, and never the owner's key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOOD, Passes, SAME, SORRY, readPass } from '../meet/pass.ts';
import { hear } from '../src/net/meeting.ts';

/** What Cloudflare answers, shortened. */
const ANSWER = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turns:turn.cloudflare.com:5349?transport=tcp',
        'turn:turn.cloudflare.com:443?transport=udp',
        'turn:turn.cloudflare.com:80?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u1',
      credential: 'c1',
    },
  ],
};
const KEY = { id: 'the-id', token: 'the-secret' };
function desk(o: { key?: { id?: string; token?: string }; allow?: () => boolean; answer?: () => Response | Promise<Response> } = {}) {
  const asked: { url: string; init: RequestInit }[] = [];
  let counted = 0;
  const p = new Passes(
    o.key ?? KEY,
    () => {
      counted++;
      return Promise.resolve(o.allow?.() ?? true);
    },
    (async (url: string, init: RequestInit) => {
      asked.push({ url, init });
      return o.answer?.() ?? Response.json(ANSWER, { status: 201 });
    }) as unknown as typeof fetch,
  );
  return {
    p,
    asked,
    get counted() {
      return counted;
    },
  };
}

test('a pass is asked for as Cloudflare wants it, and the phone gets nothing but the pass', async () => {
  const d = desk(),
    { ice, secs } = await d.p.get('p1', 100);
  assert.equal(secs, GOOD);
  assert.deepEqual(ice, [
    {
      urls: [
        'turn:turn.cloudflare.com:3478?transport=udp',
        'turn:turn.cloudflare.com:3478?transport=tcp',
        'turns:turn.cloudflare.com:443?transport=tcp',
      ],
      username: 'u1',
      credential: 'c1',
    },
  ]);
  const { url, init } = d.asked[0]!;
  assert.equal(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/the-id/credentials/generate-ice-servers');
  assert.equal(init.method, 'POST');
  assert.equal((init.headers as Record<string, string>).authorization, 'Bearer the-secret');
  assert.deepEqual(JSON.parse(init.body as string), { ttl: GOOD });
  const said = JSON.stringify({ room: 'ice', ice, secs });
  assert.ok(!said.includes('the-secret') && !said.includes('the-id'));
  const heard = hear(JSON.parse(said));
  assert.ok(heard?.room === 'ice');
  assert.deepEqual(heard.ice, ice);
  assert.equal(heard.secs, GOOD);
});
test('however often somebody asks, there is one pass in a while, and it is said how long it is still good for', async () => {
  const d = desk();
  await Promise.all([d.p.get('p1', 0), d.p.get('p1', 0), d.p.get('p1', 1)]);
  for (let t = 2; t < SAME; t += 60) await d.p.get('p1', t);
  assert.equal(d.asked.length, 1);
  assert.equal(d.counted, 1);
  assert.equal((await d.p.get('p1', SAME - 1)).secs, GOOD - SAME + 1);
  await d.p.get('p1', SAME);
  assert.equal(d.asked.length, 2);
  await d.p.get('p2', SAME);
  assert.equal(d.asked.length, 3);
});
test('without a key, over the daily limit or with an error there is simply no pass', async () => {
  for (const key of [{}, { id: 'x' }, { token: 'x' }, { id: '', token: '' }]) {
    const d = desk({ key });
    assert.deepEqual((await d.p.get('p1', 0)).ice, []);
    assert.equal(d.asked.length + d.counted, 0, 'nobody is asked');
  }
  const full = desk({ allow: () => false });
  assert.deepEqual((await full.p.get('p1', 0)).ice, []);
  assert.equal(full.asked.length, 0);
  assert.equal((await full.p.get('p1', 1)).why, 'limit');
  for (const [why, answer] of [
    ['403', () => new Response('no', { status: 403 })],
    ['away', () => new Response('not json', { status: 201 })],
    ['shape', () => Response.json({})],
    ['shape', () => Response.json({ iceServers: [] })],
    ['shape', () => Response.json({ iceServers: [{ urls: ['turn:x'] }] })],
    ['away', () => Promise.reject(new Error('the-secret'))],
  ] as [string, () => Response | Promise<Response>][]) {
    const d = desk({ answer }),
      r = await d.p.get('p1', 0);
    assert.deepEqual(r, { ice: [], secs: SORRY, why }, 'only a word about why, nothing of what was said');
    await d.p.get('p1', SORRY - 1);
    assert.equal(d.asked.length, 1);
    await d.p.get('p1', SORRY);
    assert.equal(d.asked.length, 2, 'later it is tried again');
  }
});
test('an answer in another shape is understood as well, rubbish is not', () => {
  assert.deepEqual(readPass({ iceServers: { urls: 'turn:other.example:3478', username: 'a', credential: 'b' } }), {
    urls: ['turn:other.example:3478'],
    username: 'a',
    credential: 'b',
  });
  for (const x of [null, 3, [], {}, { iceServers: 5 }, { iceServers: [null, 4, { username: 1 }] }]) assert.equal(readPass(x), null);
  for (const ice of [
    null,
    'x',
    [{ urls: ['javascript:alert(1)', 'turn:ok.example:3478', 'turn:<b>', 7], username: 'a', credential: 'b' }, { urls: [] }, 9],
  ]) {
    const h = hear({ room: 'ice', ice, secs: 'x' });
    assert.ok(h?.room === 'ice');
    assert.equal(h.secs, 0);
    for (const s of h.ice) assert.deepEqual(s.urls, ['turn:ok.example:3478']);
  }
});
