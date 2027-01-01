// The place where phones meet, for Cloudflare Workers. One Durable Object per lobby passes messages on between the two who play,
// one more pairs up people who look for anybody, and every player who has friends has a desk (desk.ts). Keeps nothing but the line of a lobby,
// which it forgets an hour after the last one left, and the desks, which it forgets half a year after the last visit.
import { Desk, idOf, link, type Data as DeskData, type On, type What } from './desk.ts';
import { EMOTES, TYPING } from '../src/emotes.ts';
import { PROTOCOL, unpack, waits } from '../src/net/hello.ts';
import { Bucket, CHANGES, TALK } from './limit.ts';
import { A_DAY, Passes } from './pass.ts';
import { Room, cleanChat, cleanName, type Data, type Kind } from './room.ts';

// The few things used here, so that no package is needed for their types.
interface Sock extends WebSocket {
  serializeAttachment(x: unknown): void;
  deserializeAttachment(): unknown;
}
interface Ctx {
  acceptWebSocket(ws: Sock): void;
  getWebSockets(): Sock[];
  setWebSocketAutoResponse(p: unknown): void;
  getWebSocketAutoResponseTimestamp(ws: Sock): Date | null;
  blockConcurrencyWhile(f: () => Promise<void>): void;
  storage: {
    get<T>(k: string): Promise<T | undefined>;
    put(k: string, v: unknown): Promise<void>;
    deleteAll(): Promise<void>;
    setAlarm(t: number): Promise<void>;
  };
}
interface Space {
  idFromName(s: string): unknown;
  get(id: unknown, o?: { locationHint?: string }): { fetch(r: Request | string): Promise<Response> };
}
interface Env {
  ROOMS: Space;
  QUEUE: Space;
  DESKS: Space;
  /** Addresses of the game, separated by commas. Nothing set: anybody may connect. */
  ORIGINS?: string;
  /** So many new lines a minute from one address, see wrangler.jsonc. */
  VISITS?: {
    limit(o: { key: string }): Promise<{ success: boolean }>;
  };
  /** The key for the relay, see pass.ts. Secrets: they are never written anywhere. */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
}
declare const WebSocketPair: new () => { 0: Sock; 1: Sock };
declare const WebSocketRequestResponsePair: new (a: string, b: string) => unknown;

const CODE = /^[a-z0-9]{6,16}$/,
  KEY = /^[a-f0-9]{32}$/;
/** Phones send this now and then to notice a broken line. It is answered without waking anything up. */
const PULSE = '.',
  DEAF = 9;
/** What the stands get to see of the talk between the two who play. */
const SEEN = new Set(['pose', 'hit', 'miss', 'toss', 'catch', 'let', 'point', 'score', 'hold']);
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
/** What changes the lobby for everybody in it. */
const CHANGING = new Set(['watch', 'house', 'name', 'wear', 'ready', 'start', 'over', 'here', 'deaf', 'friend', 'nofriend', 'again']);
/** What a phone's line is known by. eyes: sits in the stands and wants to see the match. */
interface Tag {
  id: string;
  eyes: boolean;
}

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
/** One desk asks another one, or a lobby asks it. */
const caller = (env: Env) => async (id: string, what: What, body: Record<string, unknown>) => {
  try {
    const r = await env.DESKS.get(env.DESKS.idFromName(id)).fetch(
      new Request(`https://desk/${what}?me=${id}`, { method: 'POST', body: JSON.stringify(body) }),
    );
    return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const open = (ws: Sock) => ws.readyState === 1;
const say = (ws: Sock, m: unknown) => {
  try {
    ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  } catch {
    /* it is just closing */
  }
};
const switching = (ws: WebSocket) => new Response(null, { status: 101, webSocket: ws } as ResponseInit);

export class Rooms {
  private ctx: Ctx;
  private room!: Room;
  private known = false;
  private passes: Passes;
  private chat: { from: string; name: string; text: string; say?: number }[] = [];
  private talked = new Map<string, number>();
  private threw = new Map<string, number>();
  private felt = new Map<string, number>();
  private met = new Map<string, number>();
  private seats: { ws: Sock; id: string; eyes: boolean }[] | null = null;
  private talk = new WeakMap<Sock, Bucket>();
  private changes = new Map<string, Bucket>();
  /** What was written down last, and when; the next time for it, and when the clock will ring. */
  private wrote = '';
  private wroteAt = 0;
  private due: ReturnType<typeof setTimeout> | undefined;
  private ringsAt = Infinity;
  private desks: ReturnType<typeof caller>;
  private busy = new Set<string>();
  constructor(ctx: Ctx, env: Env) {
    this.ctx = ctx;
    this.desks = caller(env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PULSE, PULSE));
    this.passes = new Passes(
      { id: env.TURN_KEY_ID, token: env.TURN_KEY_API_TOKEN },
      async () => (await env.QUEUE.get(env.QUEUE.idFromName(COUNTER)).fetch(`https://meet${COUNT}`)).ok,
    );
    ctx.blockConcurrencyWhile(async () => {
      const d = await ctx.storage.get<Data>('room');
      if (d) {
        this.room = new Room(d.kind, d);
        this.known = true;
      }
    });
  }
  private who(ws: Sock) {
    return (ws.deserializeAttachment() as Tag | null)?.id ?? null;
  }
  private tag(ws: Sock, t: Tag | null) {
    ws.serializeAttachment(t);
    this.seats = null;
  }
  /** Everybody on the line. Kept, because it is needed for every message of a match. */
  private get line() {
    return (this.seats ??= this.ctx.getWebSockets().flatMap(ws => {
      const t = ws.deserializeAttachment() as Tag | null;
      return t ? [{ ws, ...t }] : [];
    }));
  }
  private sock(id: string) {
    return this.line.find(s => s.id === id && open(s.ws))?.ws;
  }
  private all(m: unknown) {
    const text = JSON.stringify(m);
    for (const s of this.line) if (open(s.ws)) say(s.ws, text);
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url),
      kind = url.pathname.split('/')[1] as Kind,
      q = unpack(req),
      now = Date.now() / 1000,
      pair = new WebSocketPair(),
      ws = pair[1];
    if (!this.known) {
      this.room = new Room(kind);
      this.known = true;
    }
    const p = this.room.join(q.get('key')!, cleanName(q.get('name') ?? ''), q.get('make') === '1', now, {
      look: q.get('look'),
      hand: q.get('hand'),
    });
    this.ctx.acceptWebSocket(ws);
    if (typeof p === 'string') {
      say(ws, { room: 'sorry', why: p });
      ws.close(4000, p);
      return switching(pair[0]);
    }
    const desk = q.get('desk');
    if (desk && KEY.test(desk) && kind === 'lobby') p.desk = await idOf(desk);
    // The same phone again: the old line is dead or belongs to a forgotten tab.
    for (const w of this.ctx.getWebSockets())
      if (w !== ws && this.who(w) === p.id) {
        this.tag(w, null);
        try {
          w.close(4001, 'elsewhere');
        } catch {
          /* was closed already */
        }
      }
    this.tag(ws, { id: p.id, eyes: false });
    if (this.chat.length) say(ws, { room: 'talk', all: true, chat: this.chat });
    await this.tell(now);
    return switching(pair[0]);
  }

  /** Everybody learns how things stand, and it is written down. */
  private async tell(now: number) {
    const eyes = this.eyes;
    for (const s of this.line) if (open(s.ws)) say(s.ws, { ...this.room.view(s.id), eyes });
    await this.keep(now);
  }
  /** Whether anybody watches. If not, the two who play send most of it only to each other. */
  private get eyes() {
    return this.line.some(s => s.eyes);
  }
  /** Writing costs, and there is only so much of it a day for everybody: only what has changed, and once a second at most. The clock is only ever put forward. Ringing too early does no harm. */
  private async keep(now: number) {
    const next = this.room.next(now);
    if (next < this.ringsAt - 0.5) {
      this.ringsAt = next;
      await this.ctx.storage.setAlarm(next * 1000);
    }
    const text = JSON.stringify(this.room.d);
    if (text === this.wrote) return;
    if (now - this.wroteAt < 1) {
      this.due ??= setTimeout(() => {
        this.due = undefined;
        if (this.known) void this.keep(Date.now() / 1000);
      }, 1050);
      return;
    }
    this.wroteAt = now;
    this.wrote = text;
    await this.ctx.storage.put('room', this.room.d);
  }

  async webSocketMessage(ws: Sock, raw: string | ArrayBuffer) {
    const id = this.who(ws),
      now = Date.now() / 1000;
    if (!id || typeof raw !== 'string') return;
    let c = this.talk.get(ws);
    if (!c) this.talk.set(ws, (c = new Bucket(TALK.most, TALK.perSecond)));
    if (raw.length > 6000 || !c.take(now)) {
      ws.close(4002, 'too much');
      return;
    }
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(raw) as typeof m;
    } catch {
      return;
    }
    if (typeof m !== 'object' || m === null) return;
    if ('room' in m) return; // only this place speaks like that
    // Two phones in a lobby introduce themselves to each other, see src/net/direct.ts. Nothing else needs to be long.
    if (m.k === 'rtc') {
      if (this.room.d.kind !== 'lobby') return;
    } else if (raw.length > 700) {
      ws.close(4002, 'too much');
      return;
    }
    if (!('to' in m)) {
      // First of all to the other player. The stands come after that, and nobody waits for them.
      const r = this.room.rival(id),
        w = r && this.sock(r.id);
      if (w) say(w, raw);
      if (!r || !SEEN.has(m.k as string)) return;
      let text = '';
      for (const s of this.line)
        if (s.eyes && s.id !== id && s.id !== r.id && open(s.ws))
          say(s.ws, (text ||= `{"room":"seen","by":${this.room.d.people[0]!.id === id ? 0 : 1},"m":${raw}}`));
      return;
    }
    const pair = Number(m.pair),
      num = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 200 ? (v as number) : 0);
    if (CHANGING.has(m.to as string)) {
      let b = this.changes.get(id);
      if (!b) this.changes.set(id, (b = new Bucket(CHANGES.most, CHANGES.perSecond)));
      if (!b.take(now)) return;
    }
    switch (m.to) {
      case 'chat': {
        // One of the phrases, by its number. Its text goes along for games that don't know the number yet.
        const e = EMOTES.get(m.say as number),
          said = e && e.kind !== 'move' ? e.text : '',
          typed = said ? '' : cleanChat(String(m.text ?? '')),
          text = said || typed,
          p = this.room.find(id);
        if (!p || !text || this.room.d.kind !== 'lobby' || now - (this.talked.get(id) ?? 0) < 0.7) return;
        this.talked.set(id, now);
        if (typed && !TYPING)
          return say(ws, {
            room: 'talk',
            chat: [
              {
                from: '',
                name: 'Paddle Champs',
                text: 'Nobody else can see that, because typing is off for now. Load the game again and you can pick a phrase.',
              },
            ],
          });
        const line = { from: id, name: p.name, text, ...(said ? { say: m.say as number } : {}) };
        this.chat.push(line);
        if (this.chat.length > 100) this.chat.shift();
        return this.all({ room: 'talk', chat: [line] });
      }
      case 'watch':
        if (this.room.d.kind === 'lobby') {
          const was = this.eyes;
          this.tag(ws, { id, eyes: m.on === true });
          if (this.eyes !== was) return this.tell(now);
        }
        return;
      case 'throw':
        if (this.room.d.kind !== 'lobby' || this.room.rival(id) || now - (this.threw.get(id) ?? 0) < 0.25) return;
        this.threw.set(id, now);
        return this.all({ room: 'thrown', from: id, what: num(m.what) });
      // One of the few faces, phrases and moves that every game knows. Strangers may use them too, because nothing is typed.
      case 'emote':
        if (now - (this.felt.get(id) ?? 0) < 0.4) return;
        this.felt.set(id, now);
        return this.all({ room: 'emote', from: id, what: num(m.what) });
      case 'house':
        if (this.room.furnish(id, m)) return this.tell(now);
        return;
      case 'name': {
        const p = this.room.find(id);
        if (!p) return;
        p.name = cleanName(String(m.name ?? ''));
        return this.tell(now);
      }
      case 'wear':
        if (this.room.wear(id, m)) return this.tell(now);
        return;
      case 'score':
        if (this.room.scored(id, pair, num(m.me), num(m.you))) this.all({ room: 'score', pair, score: this.room.d.score });
        return;
      case 'ready':
        this.room.ready(id, pair, m.on !== false, now);
        return this.tell(now);
      case 'start':
        this.room.started(id, pair, m);
        return this.tell(now);
      case 'over':
        this.room.over(id, pair, m.won === true, now, [num(m.me), num(m.you)], m.n);
        return this.tell(now);
      // A pass for the relay, only for the two who play in a lobby: strangers must not learn each other's address.
      case 'ice': {
        const ok = this.room.d.kind === 'lobby' && this.room.rival(id),
          p = ok ? await this.passes.get(id, now) : { ice: [], secs: 60 };
        return say(ws, { room: 'ice', ...p });
      }
      case 'here':
        if (this.room.apart(id, m.on !== true, now)) return this.tell(now);
        return;
      // Somebody hears nothing from the other player any more. Does this place still hear them? Phones are silent while another app is
      // open, and mostly their line lives on. Whoever has said so is not cut off.
      case 'deaf': {
        const r = this.room.rival(id),
          w = r && this.sock(r.id);
        if (!w || this.room.find(r.id)?.apart) return;
        const heard = this.ctx.getWebSocketAutoResponseTimestamp(w);
        if (heard && now - heard.getTime() / 1000 > DEAF) {
          this.tag(w, null);
          try {
            w.close(4003, 'silent');
          } catch {
            /* gone */
          }
          this.room.away(r.id, now);
          return this.tell(now);
        }
        return;
      }
      // Two who would like to be friends: both have to say so. The number shows that the desk is really theirs, and it is not kept.
      case 'friend': {
        const p = this.room.find(id),
          who = String(m.who),
          key = String(m.desk);
        if (!p || this.room.d.kind !== 'lobby' || !KEY.test(key)) return;
        p.desk = await idOf(key);
        const o = this.room.find(who),
          how = this.room.befriend(id, who),
          both = [id, who].sort().join();
        if (!o || !how) return;
        if (how === 'both') {
          if (this.busy.has(both) || o.desk === p.desk) return;
          this.busy.add(both);
          let ok = false;
          try {
            ok = await link(this.desks, { id: p.desk, name: p.name }, { id: o.desk!, name: o.name });
          } finally {
            this.busy.delete(both);
          }
          this.room.befriended(id, who, ok);
          if (!ok)
            for (const x of [id, who]) {
              const w = this.sock(x);
              if (w) say(w, { room: 'nofriend' });
            }
        }
        return this.tell(now);
      }
      case 'nofriend':
        if (this.room.refuse(id, String(m.who))) return this.tell(now);
        return;
      case 'again':
        if (now - (this.met.get(id) ?? 0) < 5) return;
        this.met.set(id, now);
        if (this.room.again(id)) return this.tell(now);
        return;
      case 'leave':
        this.tag(ws, null);
        this.room.leave(id, now);
        ws.close(4000, 'bye');
        return this.tell(now);
    }
  }
  async webSocketClose(ws: Sock, code: number) {
    const id = this.who(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      /* closed already */
    }
    if (!id) return;
    this.tag(ws, null);
    const now = Date.now() / 1000;
    this.room.away(id, now);
    await this.tell(now);
  }
  async webSocketError(ws: Sock) {
    await this.webSocketClose(ws, 1006);
  }
  async alarm() {
    const now = Date.now() / 1000;
    this.ringsAt = Infinity;
    if (!this.known || this.room.dead(now)) {
      this.known = false;
      this.wrote = '';
      this.changes.clear();
      await this.ctx.storage.deleteAll();
      return;
    }
    this.room.tick(now);
    await this.tell(now);
  }
}

/** One of these also counts the passes for the relay. From outside every address begins with /queue/, so nobody can ask for these two. */
const COUNTER = 'relay passes',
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
