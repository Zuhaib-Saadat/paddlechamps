import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
// @ts-expect-error plain JavaScript without types
import { serve } from '../server.mjs';

const base = mkdtempSync(join(tmpdir(), 'ponger-')),
  root = join(base, 'dist'),
  server = serve(root);
let port = 0;
before(async () => {
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<title>hello</title>');
  writeFileSync(join(root, 'assets', 'a-123.js'), 'let a = 1;'.repeat(50));
  writeFileSync(join(root, 'icon.png'), Buffer.from([1, 2, 3]));
  writeFileSync(join(base, 'secret.txt'), 'secret');
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});
after(() => {
  server.close();
  server.closeAllConnections();
  rmSync(base, { recursive: true, force: true });
});
/** Sends the path exactly as given: fetch() would tidy up the dots. */
const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<{ code: number; head: Record<string, unknown>; body: Buffer }>((yes, no) => {
    const q = request({ port, host: '127.0.0.1', path, headers, method }, r => {
      const l: Buffer[] = [];
      r.on('data', d => l.push(d));
      r.on('end', () => yes({ code: r.statusCode!, head: r.headers, body: Buffer.concat(l) }));
    });
    q.on('error', no);
    q.end();
  });

test('serves the page, lets the phone use its motion sensor and always checks for a newer version', async () => {
  const r = await get('/');
  assert.equal(r.code, 200);
  assert.match(String(r.body), /hello/);
  assert.equal(r.head['cache-control'], 'no-cache');
  assert.match(String(r.head['permissions-policy']), /gyroscope=\(self\)/);
  assert.match(String(r.head['content-type']), /text\/html/);
  assert.equal((await get('/?all')).code, 200);
  assert.equal((await get('/', { 'if-none-match': String(r.head['etag']) })).code, 304);
  assert.equal((await get('/', {}, 'HEAD')).body.length, 0);
});
test('packs text, leaves pictures alone, and keeps named versions for good', async () => {
  const js = await get('/assets/a-123.js', { 'accept-encoding': 'gzip' });
  assert.equal(js.head['content-encoding'], 'gzip');
  assert.match(String(js.head['cache-control']), /immutable/);
  assert.ok(js.body.length < 200);
  const png = await get('/icon.png', { 'accept-encoding': 'gzip' });
  assert.equal(png.head['content-encoding'], undefined);
  assert.equal(png.body.length, 3);
});
test('nothing outside the folder ever leaves the house', async () => {
  for (const p of [
    '/../secret.txt',
    '/%2e%2e/secret.txt',
    '/..%2fsecret.txt',
    '/assets/../../secret.txt',
    '/assets/%2e%2e%2f%2e%2e%2fsecret.txt',
    '//secret.txt',
    '/%00',
    '/%',
    '/nothing.js',
    '/assets',
  ]) {
    const r = await get(p);
    assert.ok(r.code >= 400 && r.code < 500, `${p}: ${r.code}`);
    assert.doesNotMatch(String(r.body), /secret/);
  }
  assert.equal((await get('/', {}, 'POST')).code, 405);
});
