// Two ways to the other phone at once. The one through the meeting place always works, but it is long, and one lost packet there holds
// up everything behind it. The direct one is short, but it may lose things, may never open, and may close at any time.
//
// So nobody ever has to choose: everything goes both ways and the first copy counts. What matters (a hit, a point) is numbered, comes
// out in order and only once, and is repeated on the direct way with every packet until the other phone says that it has it.
import type { Link } from './link.ts';

/** A quick but careless way: packets get lost and overtake each other. */
export interface Fast { readonly open: boolean; send(text: string): void; /** Something the other end needs to know to open the way. */ signal(m: Record<string, unknown>): void; tick(t: number): void; close(): void }
export interface FastHost { text(s: string): void; signal(m: object): void; changed(): void }
export type MakeFast = (lead: boolean, host: FastHost) => Fast;

/** Seconds between two tries, and after which the long way has surely brought it. */
const AGAIN = 0.05, OLD = 2.5;
type Msg = Record<string, unknown>;
const obj = (x: unknown): x is Msg => typeof x === 'object' && x !== null && !Array.isArray(x);
const count = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

export class Wire implements Link {
  onMessage: (m: unknown) => void = () => {};
  /** The direct way has opened or closed. */
  onWay: () => void = () => {};
  private relay: Link; private now: () => number; private make: MakeFast | null; private fast: Fast | null = null;
  /** Which meeting this is. What is left over from an earlier one is dropped. */
  private g = -1; private out = 0; private posed = 0; private open: { i: number; at: number; m: Msg }[] = []; private sentAt = 0; private heardAt = -9;
  /** The last measuring messages, sent three times altogether: a lost one would make the way look longer than it is. */
  private echo: { left: number; m: Msg }[] = [];
  private next = 1; private early = new Map<number, Msg>(); private pose = 0; private ping = -1; private pong = -1;

  constructor(relay: Link, now: () => number, make: MakeFast | null) { this.relay = relay; this.now = now; this.make = make; relay.onMessage = x => this.relayed(x); }

  /** Both are on the line, for the first time or again. One of them leads: that one opens the direct way. */
  meet(g: number, lead: boolean) {
    this.shut(); this.g = g; this.out = this.posed = this.pose = 0; this.next = 1; this.ping = this.pong = -1; this.open = []; this.echo = []; this.early.clear(); this.heardAt = -9; if (!this.make) return;
    const f: Fast = this.make(lead, { text: s => { if (this.fast === f) this.quick(s); }, signal: m => { if (this.fast === f) this.relay.send({ ...m, k: 'rtc', g }); }, changed: () => { if (this.fast === f) this.onWay(); } }); this.fast = f;
  }
  /** Whether the other phone is heard directly. */
  get direct() { return !!this.fast?.open && this.now() - this.heardAt < 3; }

  send(m: unknown) {
    if (!obj(m)) return; const t = this.now(), fast = this.fast?.open ? this.fast : null;
    if (m.k === 'ping' || m.k === 'pong') { const x = { ...m, g: this.g }; this.relay.send(x); if (fast) { this.echo.push({ left: 3, m: x }); this.flush(t); } return; }
    if (m.k === 'pose') { const x = { ...m, g: this.g, i: ++this.posed }; this.relay.send(x); if (fast) this.flush(t, x); return; }
    const x = { ...m, g: this.g, i: ++this.out }; this.relay.send(x); if (fast) { this.open.push({ i: this.out, at: t, m: x }); this.flush(t); }
  }
  /** Once per picture. */
  tick() { const t = this.now(); this.fast?.tick(t); if ((this.open.length || this.echo.length) && t - this.sentAt >= AGAIN) this.flush(t); }
  close() { this.shut(); this.relay.close(); }
  /** Lets go of the direct way only. */
  shut() { const f = this.fast; this.fast = null; f?.close(); }

  /** One packet: what has arrived here, everything the other phone has not confirmed yet, and whatever else there is. */
  private flush(t: number, also?: Msg) { this.open = this.open.filter(o => t - o.at < OLD); this.sentAt = t; if (this.fast?.open) this.fast.send(JSON.stringify([this.next, ...this.open.map(o => o.m), ...this.echo.map(o => o.m), ...(also ? [also] : [])])); this.echo = this.echo.filter(o => --o.left > 0); }

  private relayed(x: unknown) {
    if (!obj(x)) return; if (x.g !== undefined && x.g !== this.g) return;
    if (x.k === 'rtc') this.fast?.signal(x); else this.take(x);
  }
  private quick(text: string) {
    let l: unknown; try { l = JSON.parse(text); } catch { return; } if (!Array.isArray(l) || l.length > 80 || !count(l[0])) return;
    const was = this.direct; this.heardAt = this.now(); const has = l[0]; this.open = this.open.filter(o => o.i >= has); let news = false;
    for (const x of l.slice(1)) { if (!obj(x) || x.g !== this.g) continue; if (x.k !== 'pose' && x.k !== 'ping' && x.k !== 'pong') news = true; this.take(x); }
    if (news) this.flush(this.now()); if (!was) this.onWay();
  }
  /** The first copy counts, whichever way it came. */
  private take(x: Msg) {
    const i = x.i;
    if (x.k === 'ping' || x.k === 'pong') { if (typeof x.t !== 'number' || x.t <= this[x.k]) return; this[x.k] = x.t; return this.onMessage(x); }
    if (!count(i)) return this.onMessage(x); // from a game that does not number them yet
    if (x.k === 'pose') { if (i > this.pose) { this.pose = i; this.onMessage(x); } return; }
    if (i < this.next || i > this.next + 200) return; this.early.set(i, x);
    for (let m = this.early.get(this.next); m; m = this.early.get(this.next)) { this.early.delete(this.next++); this.onMessage(m); }
  }
}
