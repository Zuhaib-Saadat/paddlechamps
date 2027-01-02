// The place where phones meet, for Cloudflare Workers. One Durable Object per lobby passes messages on between the two who play,
// one more pairs up people who look for anybody, and every player who has friends has a desk (desk.ts). Keeps nothing but the line of a lobby,
// which it forgets an hour after the last one left, and the desks, which it forgets half a year after the last visit.
import { PROTOCOL, unpack, waits } from '../src/net/hello.ts';
import { CODE, KEY, type Env } from './cloud.ts';
import { idOf } from './desk.ts';

export { Desks } from './desks.ts';
export { Queue } from './queue.ts';
export { Rooms } from './rooms.ts';

/** Phones that reach Cloudflare at one of these airports (South Asia and the Gulf) would now and then get a room in Europe. Singapore is
 *  nearer. A room stays where it was opened first, and this is only a wish. */
const SOUTH = new Set(
  'KHI LHE ISB DEL BOM MAA BLR HYD CCU AMD COK NAG KNU CNN IXC PAT CMB MLE DAC CGP JSR KTM PBH DXB AUH FJR DOH MCT KWI BAH RUH JED DMM BGW BSR NJF EBL ISU KIK XNH'.split(
    ' ',
  ),
);

const near = (r: Request) => {
  const at = (r as { cf?: { colo?: unknown } }).cf?.colo;
  return typeof at === 'string' && SOUTH.has(at) ? { locationHint: 'apac-se' } : {};
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const r = await answer(req, env),
      ws = (r as { webSocket?: unknown }).webSocket;
    if (r.status !== 101 || !waits(req)) return r;
    return new Response(null, { status: 101, webSocket: ws, headers: { 'sec-websocket-protocol': PROTOCOL } } as ResponseInit);
  },
};

async function answer(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url),
    [, what, code, more] = url.pathname.split('/'),
    key = unpack(req).get('key') ?? '';
  if (url.pathname === '/') return new Response('Paddle Champs: the phones meet here.\n');
  if (!code || more !== undefined || !CODE.test(code) || !KEY.test(key)) return new Response('not found', { status: 404 });
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('websocket only', { status: 426 });
  const from = env.ORIGINS?.split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  if (from?.length && !from.includes((req.headers.get('origin') ?? '').toLowerCase())) return new Response('no', { status: 403 });
  // One visitor alone must not use up what is there for everybody. The address is only counted, for a minute, and never kept.
  if (env.VISITS && !(await env.VISITS.limit({ key: req.headers.get('cf-connecting-ip') ?? 'nobody' })).success)
    return new Response('too often', { status: 429 });
  if (what === 'lobby' || what === 'random') return env.ROOMS.get(env.ROOMS.idFromName(`${what}/${code}`), near(req)).fetch(req);
  if (what === 'queue') return env.QUEUE.get(env.QUEUE.idFromName(code), near(req)).fetch(req);
  // Only whoever knows the secret number gets to a desk, and nothing from outside can ask for anything else there.
  if (what === 'desk') {
    const id = await idOf(key);
    return env.DESKS.get(env.DESKS.idFromName(id), near(req)).fetch(new Request(`https://desk/line?me=${id}`, req));
  }
  return new Response('not found', { status: 404 });
}
