// The desk of one player who has friends, see desk.ts.
import { Desk, type Data as DeskData, type On, type What } from './desk.ts';
import { type Ctx, type Env, PULSE, type Sock, caller, open, say, switching } from './cloud.ts';

/** So many phones of one player, or tabs, at the same time. */
const PHONES = 5;

/** Seconds after which a phone that has gone quiet no longer counts as there. It makes itself heard every 20. */
const QUIET = 50;

interface Seat {
  here: boolean;
  busy: boolean;
  t: number;
}

/** The desk of one player who has friends, see desk.ts. */
export class Desks {
  private ctx: Ctx;
  private env: Env;
  private desk: Desk | null = null;
  private count = new WeakMap<Sock, { t: number; n: number }>();
  constructor(ctx: Ctx, env: Env) {
    this.ctx = ctx;
    this.env = env;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PULSE, PULSE));
    ctx.blockConcurrencyWhile(async () => {
      const d = await ctx.storage.get<DeskData>('desk');
      if (d) this.desk = this.make(d.me, d);
    });
  }
  private make(me: string, d?: DeskData): Desk {
    return new Desk(
      me,
      {
        call: caller(this.env),
        say: m => {
          const text = JSON.stringify(m);
          for (const w of this.ctx.getWebSockets()) if (open(w)) say(w, text);
        },
        save: () => this.save(),
        on: () => this.on(),
      },
      d,
    );
  }
  private async save() {
    const d = this.desk!;
    if (!d.d.friends.length) return this.ctx.storage.deleteAll();
    await this.ctx.storage.put('desk', d.d);
    await this.ctx.storage.setAlarm(Date.now() + 181 * 864e5);
  }
  /** Whether the player has the game in front of them on any phone. */
  private on(): On {
    const now = Date.now() / 1000;
    let on: On = 'off';
    for (const w of this.ctx.getWebSockets()) {
      const s = w.deserializeAttachment() as Seat | null;
      if (!s?.here || !open(w) || now - Math.max(s.t, (this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() ?? 0) / 1000) > QUIET)
        continue;
      if (!s.busy) return 'here';
      on = 'busy';
    }
    return on;
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url),
      what = url.pathname.slice(1),
      now = Date.now() / 1000,
      d = (this.desk ??= this.make(url.searchParams.get('me')!));
    if (what !== 'line')
      return new Response(JSON.stringify(await d.serve(what as What, (await req.json()) as Record<string, unknown>, now)));
    const pair = new WebSocketPair(),
      ws = pair[1],
      old = this.ctx.getWebSockets().filter(open);
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ here: true, busy: false, t: now } satisfies Seat);
    if (old.length >= PHONES) {
      const at = (w: Sock) => (w.deserializeAttachment() as Seat | null)?.t ?? 0;
      old
        .sort((a, b) => at(a) - at(b))
        .slice(0, old.length - PHONES + 1)
        .forEach(w => w.close(4001, 'elsewhere'));
    }
    await d.visit(now);
    return switching(pair[0]);
  }
  async webSocketMessage(ws: Sock, raw: string | ArrayBuffer) {
    const now = Date.now() / 1000,
      c = this.count.get(ws) ?? { t: now, n: 0 };
    if (now - c.t > 10) {
      c.t = now;
      c.n = 0;
    }
    c.n++;
    this.count.set(ws, c);
    if (typeof raw !== 'string' || raw.length > 1500 || c.n > 60) {
      ws.close(4002, 'too much');
      return;
    }
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(raw) as typeof m;
    } catch {
      return;
    }
    if (typeof m !== 'object' || m === null || !this.desk) return;
    const s = ws.deserializeAttachment() as Seat;
    if (m.to === 'here') return ws.serializeAttachment({ ...s, here: m.on === true, t: now });
    if (m.to === 'doing') return ws.serializeAttachment({ ...s, busy: m.busy === true, t: now });
    await this.desk.hear(m, now);
  }
  webSocketClose(ws: Sock) {
    try {
      ws.close(1000);
    } catch {
      /* closed already */
    }
  }
  async alarm() {
    const d = this.desk;
    if (!d || d.dead(Date.now() / 1000)) {
      this.desk = null;
      await this.ctx.storage.deleteAll();
    } else await this.ctx.storage.setAlarm((d.d.seen + 181 * 86400) * 1000);
  }
}
