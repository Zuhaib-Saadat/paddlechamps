// Pairs up people who look for anybody, and counts the passes for the relay.
import { unpack } from '../src/net/hello.ts';
import { A_DAY } from './pass.ts';
import { type Ctx, DEAF, PULSE, type Sock, open, say, switching } from './cloud.ts';

/** One of these also counts the passes for the relay. From outside every address begins with /queue/, so nobody can ask for these two. */
export const COUNTER = 'relay passes',
  COUNT = '/count';

/** People who would play anybody. The first two who are really there get the address of a room of their own. */
export class Queue {
  private ctx: Ctx;
  constructor(ctx: Ctx) {
    this.ctx = ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PULSE, PULSE));
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === COUNT) {
      const day = Math.floor(Date.now() / 864e5),
        c = await this.ctx.storage.get<{ day: number; n: number }>('passes'),
        n = c?.day === day ? c.n : 0;
      if (n >= A_DAY) return new Response('enough', { status: 429 });
      await this.ctx.storage.put('passes', { day, n: n + 1 });
      return new Response('ok');
    }
    const key = unpack(req).get('key')!,
      pair = new WebSocketPair(),
      ws = pair[1],
      now = Date.now();
    this.ctx.acceptWebSocket(ws);
    const others = this.ctx
      .getWebSockets()
      .filter(w => w !== ws && open(w))
      .map(w => ({ w, a: w.deserializeAttachment() as { key: string; t: number } | null }))
      .sort((x, y) => (x.a?.t ?? 0) - (y.a?.t ?? 0));
    for (const { w, a } of others) {
      if (!a || a.key === key) {
        w.close(4001, 'elsewhere');
        continue;
      }
      if (now - Math.max(a.t, this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0) > DEAF * 1000) {
        w.close(4003, 'silent');
        continue;
      }
      const code = [...crypto.getRandomValues(new Uint8Array(12))].map(b => (b % 36).toString(36)).join('');
      for (const x of [w, ws]) {
        x.serializeAttachment(null);
        say(x, { room: 'match', code });
        x.close(4000, 'match');
      }
      return switching(pair[0]);
    }
    ws.serializeAttachment({ key, t: now });
    say(ws, { room: 'looking' });
    return switching(pair[0]);
  }
  webSocketMessage() {
    /* nothing to say here */
  }
  webSocketClose(ws: Sock) {
    try {
      ws.close(1000);
    } catch {
      /* closed already */
    }
  }
}
