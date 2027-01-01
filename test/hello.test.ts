import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pack, unpack, waits } from '../src/net/hello.ts';

const key = '0123456789abcdef'.repeat(2),
  req = (url: string, protocols?: string[]) => ({
    url,
    headers: new Headers(protocols ? { 'sec-websocket-protocol': protocols.join(', ') } : {}),
  });
test('nothing private stands in the address, and everything arrives', () => {
  for (const name of ['Ann', 'Zoë 😀', '>>>???', '李小龍', 'a&b=c']) {
    const [url, p] = pack(`https://x.test/lobby/abcdefgh?key=${key}&make=1&name=${encodeURIComponent(name)}&look=hero.12`);
    assert.equal(url, 'https://x.test/lobby/abcdefgh');
    for (const s of p) assert.match(s, /^[A-Za-z0-9._-]+$/, 'only characters that are allowed there');
    const q = unpack(req(url, p));
    assert.equal(q.get('key'), key);
    assert.equal(q.get('name'), name);
    assert.equal(q.get('look'), 'hero.12');
    assert.ok(waits(req(url, p)));
  }
});
test('a game from before puts it in the address and is still understood', () => {
  const r = req(`https://x.test/lobby/abcdefgh?key=${key}&name=Ben`);
  assert.equal(unpack(r).get('name'), 'Ben');
  assert.equal(waits(r), false);
});
test('rubbish does no harm', () => {
  for (const p of ['hello.', 'hello.%%%', 'hello.a', `hello.${'a'.repeat(5000)}`, 'x'])
    assert.equal(unpack(req('https://x.test/', [p])).get('key'), null, p);
});
