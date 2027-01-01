// The desk of one player: who their friends are, what those may see of them, and who asks them to play. Knows no network and no clock of
// its own, so that it can be tested; worker.ts gives it both. Nobody has a desk before they have their first friend.
//
// A phone opens its desk with a secret number. Others know only what is made out of it (`idOf`), and with that they get nothing unless they
// are on this desk's list. Friendship is written down on both desks: who is missing on one of them is soon taken off the other (`list`).
import { Bucket } from './limit.ts';
import { cleanName } from './room.ts';

export const FRIENDS = 50;
/** Seconds: how long an invitation stands, how soon the same friend may ask again, how long a desk is kept without a visit. */
export const ASK = { stands: 180, again: 2, most: 8 } as const,
  KEEP = 180 * 86400;

export interface Best {
  score: number;
  returns: number;
  streak: number;
  mult: number;
  beaten: number;
}
export const LEVELS = ['easy', 'normal', 'pro'] as const;
/** What friends get to see. */
export interface Card {
  name: string;
  /** Clothes and level, as a code that only the game understands. */
  look: string;
  best: Partial<Record<(typeof LEVELS)[number], Best>>;
}
export interface Ask {
  from: string;
  name: string;
  /** The lobby. */
  code: string;
  till: number;
}
export interface Data {
  me: string;
  card: Card;
  friends: { id: string; name: string }[];
  asks: Ask[];
  seen: number;
}
/** here: has the game open. busy: and is playing right now. */
export type On = 'here' | 'busy' | 'off';
export interface FriendView extends Card {
  id: string;
  on: On;
}
export type What = 'link' | 'drop' | 'card' | 'ask' | 'unask' | 'answer';
export interface Io {
  /** Asks another desk. null: it could not be reached. */ call(
    id: string,
    what: What,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null>;
  /** To all phones of this player. */ say(m: unknown): void;
  save(): Promise<void>;
  on(): On;
}

const ID = /^[a-f0-9]{32}$/,
  CODE = /^[a-z0-9]{6,16}$/,
  obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** What others may know of the secret number. */
export async function idOf(secret: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`friend/${secret}`));
  return [...new Uint8Array(h)]
    .slice(0, 16)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/** From a phone, so it can be anything. */
export function cleanCard(x: unknown): Card {
  const o = obj(x) ? x : {},
    n = (v: unknown, most: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(0, Math.round(v))) : 0),
    best: Card['best'] = {},
    all = obj(o.best) ? o.best : {};
  for (const l of LEVELS) {
    const b = Object.hasOwn(all, l) ? all[l] : null;
    if (obj(b) && n(b.score, 1e9) > 0)
      best[l] = {
        score: n(b.score, 1e9),
        returns: n(b.returns, 1e6),
        streak: n(b.streak, 1e6),
        mult: n(b.mult, 99),
        beaten: n(b.beaten, 1e5),
      };
  }
  return {
    name: cleanName(typeof o.name === 'string' ? o.name : ''),
    look: typeof o.look === 'string' && /^[a-z0-9-]{1,40}$/i.test(o.look) ? o.look : 'hero',
    best,
  };
}

export class Desk {
  /** Each look asks every friend's desk. The game looks every twelve seconds. */
  private looks = new Bucket(10, 0.2);
  private cards = new Bucket(20, 0.2);
  d: Data;
  private io: Io;
  private asked = new Map<string, number>();
  constructor(me: string, io: Io, d?: Data) {
    this.io = io;
    this.d = { me, card: cleanCard(null), friends: [], asks: [], seen: 0, ...d };
  }
  knows(id: unknown) {
    return this.d.friends.find(f => f.id === id);
  }
  /** Nobody needs it: it has no friends, or nobody has come for half a year. */
  dead(now: number) {
    return !this.d.friends.length || now - this.d.seen >= KEEP;
  }
  /** The player is there. Written down once a day. */
  async visit(now: number) {
    if (this.d.friends.length && now - this.d.seen > 86400) {
      this.d.seen = now;
      await this.io.save();
    }
    this.tellAsks(now);
  }
  private open(now: number) {
    return this.d.asks.filter(a => a.till > now && this.knows(a.from));
  }
  private tellAsks(now: number) {
    this.io.say({
      desk: 'asks',
      asks: this.open(now).map(a => ({ from: a.from, name: a.name, code: a.code, secs: Math.round(a.till - now) })),
    });
  }

  /** What another desk or a lobby asks of this one. */
  async serve(what: What, b: Record<string, unknown>, now: number): Promise<Record<string, unknown>> {
    const d = this.d,
      from = String(b.from ?? '');
    if (!ID.test(from) || from === d.me) return { ok: false };
    if (what === 'link') {
      if (!this.knows(from)) {
        if (d.friends.length >= FRIENDS) return { ok: false, full: true };
        d.friends.push({ id: from, name: cleanName(String(b.name ?? '')) });
      }
      d.seen = now;
      await this.io.save();
      return { ok: true };
    }
    const f = this.knows(from);
    if (!f) return { ok: false };
    switch (what) {
      case 'card':
        return { ok: true, card: d.card, on: this.io.on() };
      case 'drop':
        d.friends = d.friends.filter(x => x !== f);
        d.asks = d.asks.filter(a => a.from !== from);
        await this.io.save();
        this.tellAsks(now);
        this.io.say({ desk: 'changed' });
        return { ok: true };
      case 'ask': {
        const code = String(b.code ?? '');
        if (!CODE.test(code)) return { ok: false };
        const on = this.io.on();
        if (on === 'off') return { ok: true, on };
        d.asks = [
          ...this.open(now).filter(a => a.from !== from),
          { from, name: cleanName(String(b.name ?? '')), code, till: now + ASK.stands },
        ].slice(-ASK.most);
        await this.io.save();
        this.tellAsks(now);
        return { ok: true, on };
      }
      case 'unask':
        if (d.asks.some(a => a.from === from)) {
          d.asks = d.asks.filter(a => a.from !== from);
          await this.io.save();
          this.tellAsks(now);
        }
        return { ok: true };
      case 'answer':
        this.io.say({ desk: 'no', who: from, name: f.name });
        return { ok: true };
    }
  }

  /** What the player's own phone says. */
  async hear(m: Record<string, unknown>, now: number): Promise<void> {
    const d = this.d,
      who = String(m.who ?? ''),
      f = this.knows(who);
    switch (m.to) {
      case 'card': {
        if (!d.friends.length) return;
        const c = cleanCard(m.card);
        if (JSON.stringify(c) === JSON.stringify(d.card) || !this.cards.take(now)) return;
        d.card = c;
        return this.io.save();
      }
      case 'list':
        return this.looks.take(now) ? this.list() : undefined;
      case 'invite': {
        const code = String(m.code ?? '');
        if (!f || !CODE.test(code)) return;
        if (now - (this.asked.get(who) ?? -99) < ASK.again) return;
        this.asked.set(who, now);
        const r = await this.io.call(who, 'ask', { from: d.me, name: d.card.name, code });
        return this.io.say({ desk: 'sent', who, on: r?.ok ? r.on : 'off' });
      }
      case 'withdraw':
        if (f) await this.io.call(who, 'unask', { from: d.me });
        return;
      case 'answer':
        if (!d.asks.some(a => a.from === who)) return;
        d.asks = d.asks.filter(a => a.from !== who);
        await this.io.save();
        this.tellAsks(now);
        if (m.yes !== true && f) await this.io.call(who, 'answer', { from: d.me });
        return;
      // Everything that is known here about this player goes, and they disappear from every friend's list.
      case 'forget': {
        const all = d.friends;
        d.friends = [];
        d.asks = [];
        d.card = cleanCard(null);
        await this.io.save();
        await Promise.all(all.map(x => this.io.call(x.id, 'drop', { from: d.me })));
        this.tellAsks(now);
        return this.io.say({ desk: 'list', me: d.me, friends: [] });
      }
      case 'end':
        if (!f) return;
        d.friends = d.friends.filter(x => x !== f);
        d.asks = d.asks.filter(a => a.from !== who);
        await this.io.save();
        await this.io.call(who, 'drop', { from: d.me });
        this.tellAsks(now);
        return this.list();
    }
  }
  /** Everybody on the list is asked what they look like now. Who no longer knows this player is no friend any more. */
  private async list() {
    const d = this.d,
      all = await Promise.all(d.friends.map(async f => ({ f, r: await this.io.call(f.id, 'card', { from: d.me }) })));
    let changed = false;
    const friends = all.flatMap(({ f, r }): FriendView[] => {
      if (r && r.ok !== true) {
        d.friends = d.friends.filter(x => x.id !== f.id);
        changed = true;
        return [];
      }
      if (!r) return [{ id: f.id, name: f.name, look: 'hero', best: {}, on: 'off' }];
      const c = cleanCard(r.card);
      if (c.name === NOBODY) c.name = f.name;
      if (c.name !== f.name) {
        f.name = c.name;
        changed = true;
      }
      return [{ id: f.id, ...c, on: r.on === 'here' || r.on === 'busy' ? r.on : 'off' }];
    });
    if (changed) await this.io.save();
    this.io.say({ desk: 'list', me: d.me, friends });
  }
}
/** The name of somebody whose phone has not told anything yet: until then the one from the lobby counts. */
const NOBODY = cleanName('');
/** Writes a friendship down on both desks, or on none. */
export async function link(call: Io['call'], a: { id: string; name: string }, b: { id: string; name: string }): Promise<boolean> {
  const one = await call(a.id, 'link', { from: b.id, name: b.name });
  if (!one?.ok) return false;
  const two = await call(b.id, 'link', { from: a.id, name: a.name });
  if (two?.ok) return true;
  await call(a.id, 'drop', { from: b.id });
  return false;
}
