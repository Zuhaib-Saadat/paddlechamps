// Friends, seen from this phone: who they are and whether they have the game open, who asks to play, and their records. There is a line to
// this player's desk at the meeting place (meet/desk.ts) only for those who have friends, and everything it says is checked here.
import { Meeting } from '../net/meeting.ts';
import { MEET } from './club.ts';
import { LEVELS, type Best, type Level } from './save.ts';

export type On = 'here' | 'busy' | 'off';
/** What friends get to see of this player. */
export interface Card {
  name: string;
  look: string;
  best: Partial<Record<Level, Best>>;
}
export interface FriendView extends Card {
  id: string;
  on: On;
}
/** Somebody would like to play. till: on this phone's clock, in milliseconds. */
export interface AskView {
  from: string;
  name: string;
  code: string;
  till: number;
}
/** What has become of an invitation: on its way, arrived (and whether they are playing right now), nobody there, or not now. */
export type Sent = 'wait' | On | 'no';
export interface PalsView {
  /** null: not heard yet. */ list: FriendView[] | null;
  asks: AskView[];
  up: boolean;
  sent: Readonly<Record<string, Sent>>;
}
export const NOBODY: PalsView = { list: null, asks: [], up: false, sent: {} };

const PULSE = 20000,
  LOOK = 12000,
  AGAIN = 2300,
  ID = /^[a-f0-9]{32}$/;
const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x),
  str = (x: unknown, most: number) => (typeof x === 'string' ? x.slice(0, most) : ''),
  num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : 0);
const on = (x: unknown): On => (x === 'here' || x === 'busy' ? x : 'off');
export type FromDesk =
  | { desk: 'asks'; asks: { from: string; name: string; code: string; secs: number }[] }
  | { desk: 'list'; friends: FriendView[] }
  | { desk: 'sent'; who: string; on: On }
  | { desk: 'no'; who: string; name: string }
  | { desk: 'changed' };
/** Turns what the desk says into something the game can rely on, or null. */
export function hearDesk(m: unknown): FromDesk | null {
  if (!obj(m)) return null;
  const list = (x: unknown) => (Array.isArray(x) ? x.slice(0, 60).filter(obj) : []);
  switch (m.desk) {
    case 'asks':
      return {
        desk: 'asks',
        asks: list(m.asks)
          .filter(a => ID.test(str(a.from, 40)) && /^[a-z0-9]{6,16}$/.test(str(a.code, 20)))
          .map(a => ({
            from: str(a.from, 32),
            name: str(a.name, 14) || 'Player',
            code: str(a.code, 16),
            secs: Math.min(600, num(a.secs)),
          })),
      };
    case 'list':
      return {
        desk: 'list',
        friends: list(m.friends)
          .filter(f => ID.test(str(f.id, 40)))
          .map(f => {
            const best: Card['best'] = {};
            if (obj(f.best))
              for (const l of LEVELS) {
                const b = f.best[l];
                if (obj(b))
                  best[l] = {
                    score: num(b.score),
                    returns: num(b.returns),
                    streak: num(b.streak),
                    mult: num(b.mult),
                    beaten: num(b.beaten),
                  };
              }
            return { id: str(f.id, 32), name: str(f.name, 14) || 'Player', look: str(f.look, 40), best, on: on(f.on) };
          }),
      };
    case 'sent':
      return { desk: 'sent', who: str(m.who, 32), on: on(m.on) };
    case 'no':
      return { desk: 'no', who: str(m.who, 32), name: str(m.name, 14) || 'Player' };
    case 'changed':
      return { desk: 'changed' };
    default:
      return null;
  }
}

export interface PalsHost {
  card(): Card;
  news(): void;
  /** The last friend is gone: the desk is closed. */
  alone(): void;
}

export class Pals {
  now: PalsView = NOBODY;
  private line: Meeting | null = null;
  private key = '';
  private host: PalsHost;
  private told = '';
  private busy = false;
  private looks = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  /** Who was asked into the lobby that is open now. */
  private out = new Map<string, string>();
  constructor(host: PalsHost) {
    this.host = host;
  }

  /** Opens the desk, if it is not open already. */
  open(key: string) {
    if (!MEET || !ID.test(key) || (this.line && key === this.key)) return;
    this.close();
    this.key = key;
    const l = (this.line = new Meeting(() => `${MEET}/desk/friends?key=${key}`, PULSE));
    l.onLine = up => {
      if (l !== this.line) return;
      this.put({ up });
      if (up) {
        this.told = '';
        this.show();
        l.send({ to: 'doing', busy: this.busy });
        this.look();
      }
    };
    l.onMessage = m => {
      if (l === this.line) this.hear(m);
    };
    // Another tab or phone has pushed this one out: it dials again when somebody looks at it.
    l.onRoom = () => {
      if (l === this.line) {
        this.line = null;
        this.put({ up: false });
      }
    };
  }
  close() {
    this.line?.close();
    this.line = null;
    this.now = NOBODY;
    this.host.news();
  }
  wake(key: string) {
    if (!this.line) this.open(key);
  }
  private put(o: Partial<PalsView>) {
    this.now = { ...this.now, ...o };
    this.host.news();
  }

  private hear(x: unknown) {
    const m = hearDesk(x);
    if (!m) return;
    const v = this.now;
    switch (m.desk) {
      case 'asks': {
        const t = performance.now();
        this.put({ asks: m.asks.map(a => ({ from: a.from, name: a.name, code: a.code, till: t + a.secs * 1000 })) });
        return;
      }
      case 'list':
        if (!m.friends.length) {
          this.close();
          return this.host.alone();
        }
        return this.put({ list: m.friends });
      case 'sent':
        if (this.out.has(m.who)) this.put({ sent: { ...v.sent, [m.who]: m.on } });
        return;
      case 'no':
        if (this.out.has(m.who)) this.put({ sent: { ...v.sent, [m.who]: 'no' } });
        return;
      case 'changed':
        return this.look();
    }
  }
  /** Something about this player may have changed. */
  show() {
    if (!this.line?.up) return;
    const card = this.host.card(),
      is = JSON.stringify(card);
    if (is === this.told) return;
    this.told = is;
    this.line.send({ to: 'card', card });
  }
  doing(busy: boolean) {
    if (busy === this.busy) return;
    this.busy = busy;
    this.line?.send({ to: 'doing', busy });
  }
  look() {
    this.line?.send({ to: 'list' });
  }
  /** While a page with friends is open, it is kept up to date. Returns what ends that. */
  watch(): () => void {
    if (!this.looks++) {
      this.look();
      this.timer = setInterval(() => {
        if (!document.hidden) this.look();
      }, LOOK);
    }
    return () => {
      if (!--this.looks) clearInterval(this.timer);
    };
  }

  invite(who: string, code: string) {
    this.out.set(who, code);
    this.put({ sent: { ...this.now.sent, [who]: 'wait' } });
    this.line?.send({ to: 'invite', who, code });
    clearInterval(this.asking);
    this.asking = setInterval(() => this.insist(), AGAIN);
  }
  /** An invitation that nobody has answered for may have been lost, or came too soon after the last one: it is sent again. */
  private insist() {
    const open = [...this.out].filter(([who]) => this.now.sent[who] === 'wait');
    if (!open.length) return clearInterval(this.asking);
    for (const [who, code] of open) this.line?.send({ to: 'invite', who, code });
  }
  private asking: ReturnType<typeof setInterval> | undefined;
  /** The lobby is closed: nobody should come to it any more. */
  withdraw() {
    for (const who of this.out.keys()) this.line?.send({ to: 'withdraw', who });
    this.out.clear();
    if (Object.keys(this.now.sent).length) this.put({ sent: {} });
  }
  answer(from: string, yes: boolean) {
    this.line?.send({ to: 'answer', who: from, yes });
    this.put({ asks: this.now.asks.filter(a => a.from !== from) });
  }
  /** Takes everything about this player off the meeting place. Done once it says that nobody is on the list any more, see `alone`. */
  forget() {
    this.line?.send({ to: 'forget' });
  }
  end(who: string) {
    this.line?.send({ to: 'end', who });
    this.put({ list: this.now.list?.filter(f => f.id !== who) ?? null });
  }
}

/** The ranking of this player and their friends on one difficulty, the best one first. */
export function ranking(me: Card, friends: readonly FriendView[], level: Level): { id: string; name: string; best: Best }[] {
  return [{ id: '', ...me }, ...friends]
    .flatMap(p => {
      const b = p.best[level];
      return b && b.score > 0 ? [{ id: p.id, name: p.name, best: b }] : [];
    })
    .sort((a, b) => b.best.score - a.best.score);
}
/** This player's best runs on one difficulty. A record from before runs were written down stands there without a day. */
export function bestRuns(
  list: readonly { level: Level; score: number; beaten: number; streak: number; till: number }[],
  record: Best | undefined,
  level: Level,
  most = 5,
): { score: number; beaten: number; streak: number; till: number }[] {
  const l = list.filter(r => r.level === level && r.score > 0).map(({ score, beaten, streak, till }) => ({ score, beaten, streak, till }));
  if (record && record.score > Math.max(0, ...l.map(r => r.score)))
    l.push({ score: record.score, beaten: record.beaten, streak: record.streak, till: 0 });
  return l.sort((a, b) => b.score - a.score).slice(0, most);
}
