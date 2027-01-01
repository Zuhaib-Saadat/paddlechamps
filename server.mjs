// Serves the built game (dist/). No dependencies. Listens on this machine only; put something with https in front of it,
// because phones share their motion sensor with secure pages only.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const PORT = Number(process.env.PORT ?? 8095),
  HOST = process.env.HOST ?? '127.0.0.1';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};
const PACK = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt']);

/** A web server for one folder. */
export const serve = ROOT =>
  createServer(async (req, res) => {
    const end = (code, text) => {
      res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(text);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') return end(405, 'only GET');
    let path;
    try {
      path = decodeURIComponent(new URL(`http://x${req.url}`).pathname);
    } catch {
      return end(400, 'bad address');
    }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + sep) || path.includes('\0')) return end(403, 'no');
    let info;
    try {
      info = await stat(file);
    } catch {
      return end(404, 'not found');
    }
    if (!info.isFile()) return end(404, 'not found');
    const ext = extname(file),
      tag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
    // Files in assets/ carry a fingerprint in their name and never change; everything else is checked every time.
    const head = {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      etag: tag,
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'permissions-policy': 'accelerometer=(self), gyroscope=(self), camera=(), microphone=(), geolocation=()',
    };
    if (req.headers['if-none-match'] === tag) {
      res.writeHead(304, head);
      return res.end();
    }
    const pack = PACK.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    res.writeHead(200, pack ? { ...head, 'content-encoding': 'gzip', vary: 'accept-encoding' } : { ...head, 'content-length': info.size });
    if (req.method === 'HEAD') return res.end();
    const from = createReadStream(file);
    from.on('error', () => res.destroy());
    if (pack) from.pipe(createGzip()).pipe(res);
    else from.pipe(res);
  });
if (process.argv[1] === fileURLToPath(import.meta.url))
  serve(join(fileURLToPath(new URL('.', import.meta.url)), 'dist')).listen(PORT, HOST, () =>
    console.log(`Paddle Champs on http://${HOST}:${PORT}/`),
  );
