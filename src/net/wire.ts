// Two ways to the other phone at once. The one through the meeting place always works, but it is long, and one lost packet there holds
// up everything behind it. The direct one is short, but it may lose things, may never open, and may close at any time.
//
// So nobody ever has to choose: everything goes both ways and the first copy counts. What matters (a hit, a point) is numbered, comes
// out in order and only once, and is repeated until the other phone says that it has it.
//
// Either way may break and come back, as it does all the time on mobile networks, and the match does not even notice: after every break
// of the long way both ends say who they are and how far they have heard. If they still know each other, only what is missing is sent
// again. Only when one of them has forgotten everything (the page was loaded again) both begin anew.
import type { Link } from './link.ts';
import { VERSION } from './online.ts';

/** A quick but careless way: packets get lost and overtake each other. */
export interface Fast {
  readonly open: boolean;
  /** The phones cannot reach each other, so a relay nearby passes everything on. */
  readonly relay: boolean;
  send(text: string): void;
  /** Something the other end needs to know to open the way. */
  signal(m: Record<string, unknown>): void;
  tick(t: number): void;
  /** Nothing is heard on it: open it anew, soon. */
  again(): void;
  close(): void;
}
/** How the two phones hear each other best right now: straight, over a relay nearby, or only through the meeting place. */
export type Way = 'direct' | 'relay' | 'server';
export interface FastHost {
  text(s: string): void;
  signal(m: object): void;
  changed(): void;
}
export type MakeFast = (lead: boolean, host: FastHost) => Fast;

/** Seconds between two tries. How many messages fit into one packet, and how many may wait at all. */
const AGAIN = 0.05,
  PACK = 40,
  MOST = 150;
/** Seconds without a word on the direct way: it counts as gone; it is opened anew. */
const QUIET = 3,
  DEAD = 6;
/** Nothing heard on it for so long: where this player stands goes over the meeting place as well. */
const NEAR = 0.35;
type Msg = Record<string, unknown>;
const obj = (x: unknown): x is Msg => typeof x === 'object' && x !== null && !Array.isArray(x);
const count = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;
const word = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => (b % 36).toString(36)).join('');

export class Wire implements Link {
  onMessage: (m: unknown) => void = () => {};
  /** The direct way has opened or closed. */
  onWay: () => void = () => {};
  /** Two ends that do not know each other (any more): everything before this is forgotten. */
  onNew: () => void = () => {};
  /** The long way was broken and is back. Nothing is lost. */
  onBack: () => void = () => {};
  /** Somebody in the stands wants to see where the players are. */
  watched = true;
  private relay: Link;
  private now: () => number;
  private make: MakeFast | null;
  private fast: Fast | null = null;
  private lead = false;
  /** This end and the one it knows. */
  private readonly id = word();
  private peer = '';
  /** The meeting in which both said hello last, and the one in which these two began to count. What belongs to another count is dropped. */
  private g = -1;
  private s = -1;
  private out = 0;
  private posed = 0;
  private open: { i: number; m: Msg }[] = [];
  private sentAt = 0;
  /** When the other phone was last heard on the direct way, on the long one, and since when it is worth waiting for a word on the direct one. */
  private heardAt = -9;
  private farAt = -9;
  private hopeAt = 0;
  /** The last measuring messages, sent three times altogether: a lost one would make the way look longer than it is. */
  private echo: { left: number; m: Msg }[] = [];
  private next = 1;
  private early = new Map<number, Msg>();
  private pose = 0;
  private ping = -1;
  private pong = -1;

  constructor(relay: Link, now: () => number, make: MakeFast | null) {
    this.relay = relay;
    this.now = now;
    this.make = make;
    relay.onMessage = x => this.relayed(x);
  }

  /** Both are on the long line, for the first time or again. One of them leads: that one opens the direct way. */
  meet(g: number, lead: boolean) {
    this.g = g;
    this.lead = lead;
    this.relay.send({ k: 'hi', v: VERSION, id: this.id, you: this.peer, next: this.next, g });
  }

  /** The other end has said hello. Both decide by the same two words, so they always decide the same. */
  private greeted(x: Msg) {
    if (x.g !== this.g || typeof x.id !== 'string' || !x.id || x.id.length > 40 || !count(x.next)) return;
    this.farAt = this.now();
    if (x.id !== this.peer || x.you !== this.id) return this.begin(x.id);
    this.confirm(x.next);
    for (const o of this.open) this.relay.send(o.m);
    if (!this.direct) this.fast?.again();
    this.onBack();
  }
  private begin(peer: string) {
    this.shut();
    this.peer = peer;
    this.s = this.g;
    this.out = this.posed = this.pose = 0;
    this.next = 1;
    this.ping = this.pong = -1;
    this.open = [];
    this.echo = [];
    this.early.clear();
    this.heardAt = -9;
    if (this.make) {
      const f: Fast = this.make(this.lead, {
        text: s => {
          if (this.fast === f) this.quick(s);
        },
        signal: m => {
          if (this.fast === f) this.relay.send({ ...m, k: 'rtc', s: this.s });
        },
        changed: () => {
          if (this.fast === f) {
            this.hopeAt = this.now();
            this.onWay();
          }
        },
      });
      this.fast = f;
    }
    this.onNew();
  }

  /** Whether the other phone is heard on the short way. */
  get direct() {
    return !!this.fast?.open && this.now() - this.heardAt < QUIET;
  }
  get way(): Way {
    return !this.direct ? 'server' : this.fast!.relay ? 'relay' : 'direct';
  }

  send(m: unknown) {
    if (!obj(m) || this.s < 0) return;
    const t = this.now(),
      fast = !!this.fast?.open;
    // How far this end has heard goes along with the measuring, so that it is known over there also without a direct way.
    if (m.k === 'ping' || m.k === 'pong') {
      const x = { ...m, s: this.s, n: this.next };
      this.relay.send(x);
      if (fast) {
        this.echo.push({ left: 3, m: x });
        this.flush(t);
      }
      return;
    }
    // Where somebody stands is most of what there is to say. While the other phone is heard directly and nobody watches, the meeting place gets only every fifth of it, in case the direct way works in one direction only.
    if (m.k === 'pose') {
      const x = { ...m, s: this.s, i: ++this.posed };
      if (this.watched || !fast || t - this.heardAt > NEAR || this.posed % 5 === 0) this.relay.send(x);
      if (fast) this.flush(t, x);
      return;
    }
    const x = { ...m, s: this.s, i: ++this.out };
    this.relay.send(x);
    this.open.push({ i: this.out, m: x });
    if (fast) this.flush(t);
    // Never happens as long as the match stops when nobody answers. If it did, both would begin anew at the next hello.
    if (this.open.length > MOST) {
      this.open = [];
      this.peer = '';
    }
  }
  /** Once per picture. */
  tick() {
    const t = this.now(),
      f = this.fast;
    if (!f) return;
    // Nobody there at all: no use in trying.
    if (f.open || t - this.farAt < 6) f.tick(t);
    if (!f.open) return;
    if ((this.open.length || this.echo.length) && t - this.sentAt >= AGAIN) this.flush(t);
    if (t - Math.max(this.heardAt, this.hopeAt) > DEAD && t - this.farAt < QUIET) {
      this.hopeAt = t;
      f.again();
    }
  }
  /** At the next hello both begin anew, whatever they still know of each other. */
  forget() {
    this.peer = '';
  }
  close() {
    this.shut();
    this.relay.close();
  }
  /** Lets go of the direct way only. */
  shut() {
    const f = this.fast;
    this.fast = null;
    f?.close();
  }

  /** One packet: how far this end has heard, what the other phone has not confirmed yet, and whatever else there is. */
  private flush(t: number, also?: Msg) {
    this.sentAt = t;
    this.fast?.send(
      JSON.stringify([this.next, ...this.open.slice(0, PACK).map(o => o.m), ...this.echo.map(o => o.m), ...(also ? [also] : [])]),
    );
    this.echo = this.echo.filter(o => --o.left > 0);
  }
  private confirm(next: number) {
    if (this.open.length && this.open[0]!.i < next) this.open = this.open.filter(o => o.i >= next);
  }

  private relayed(x: unknown) {
    if (!obj(x)) return;
    // Another version of the game may speak a different language. Its hello is all that counts: the duel tells the player.
    if (x.k === 'hi' && x.v !== VERSION) return this.onMessage(x);
    if (x.k === 'hi' && x.i === undefined) return this.greeted(x);
    if (x.s !== this.s) return;
    this.farAt = this.now();
    if (x.k === 'rtc') this.fast?.signal(x);
    else this.take(x);
  }
  private quick(text: string) {
    let l: unknown;
    try {
      l = JSON.parse(text);
    } catch {
      return;
    }
    if (!Array.isArray(l) || l.length > 80 || !count(l[0])) return;
    const was = this.direct;
    this.heardAt = this.now();
    this.confirm(l[0]);
    let news = false;
    for (const x of l.slice(1)) {
      if (!obj(x) || x.s !== this.s) continue;
      if (x.k !== 'pose' && x.k !== 'ping' && x.k !== 'pong') news = true;
      this.take(x);
    }
    if (news) this.flush(this.now());
    if (!was) this.onWay();
  }
  /** The first copy counts, whichever way it came. */
  private take(x: Msg) {
    const i = x.i;
    if (x.k === 'ping' || x.k === 'pong') {
      if (count(x.n)) this.confirm(x.n);
      if (typeof x.t !== 'number' || x.t <= this[x.k]) return;
      this[x.k] = x.t;
      return this.onMessage(x);
    }
    if (!count(i)) return;
    if (x.k === 'pose') {
      if (i > this.pose) {
        this.pose = i;
        this.onMessage(x);
      }
      return;
    }
    if (i < this.next || i > this.next + 200) return;
    this.early.set(i, x);
    for (let m = this.early.get(this.next); m; m = this.early.get(this.next)) {
      this.early.delete(this.next++);
      this.onMessage(m);
    }
  }
}
