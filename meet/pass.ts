// Passes for the relay. Many mobile networks do not let two phones reach each other. Then a relay nearby (Cloudflare's TURN servers)
// passes everything on, which is much shorter than the way over the meeting place. Only the two who play in a lobby get a pass.
//
// The relay is free up to 1,000 GB a month, thousands of hours of play, and costs money beyond that. So there are only so many passes
// a day for everybody together: nobody can run up a bill with the owner's key. Without a pass a match just takes the longer way.

export interface Ice {
  urls: string[];
  username: string;
  credential: string;
}
/** The owner's key at Cloudflare. Without it there is no relay. */
export interface TurnKey {
  id?: string;
  token?: string;
}

/** Seconds: how long a pass is good for, how long the same one is handed out again, and how long to leave it when something went wrong. */
export const GOOD = 3600,
  SAME = 1500,
  SORRY = 60;
/** Passes a day, for everybody together. */
export const A_DAY = 120;
/** By the quick way first; the last one looks like a web page, which every network lets through. */
const WAYS = [
  'turn:turn.cloudflare.com:3478?transport=udp',
  'turn:turn.cloudflare.com:3478?transport=tcp',
  'turns:turn.cloudflare.com:443?transport=tcp',
];

const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
/** Takes what is needed from Cloudflare's answer, or null. */
export function readPass(x: unknown): Ice | null {
  const l = obj(x) ? (Array.isArray(x.iceServers) ? x.iceServers : [x.iceServers]) : [];
  for (const s of l) {
    if (!obj(s) || typeof s.username !== 'string' || typeof s.credential !== 'string') continue;
    const has = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u): u is string => typeof u === 'string' && /^turns?:/.test(u)),
      urls = WAYS.filter(w => has.includes(w));
    if (has.length) return { urls: urls.length ? urls : has.slice(0, 3), username: s.username, credential: s.credential };
  }
  return null;
}

export class Passes {
  private had = new Map<string, { at: number; pass: Promise<Ice | string>; bad: boolean }>();
  private key: TurnKey;
  private allowed: () => Promise<boolean>;
  private ask: typeof fetch;
  /** `allowed` counts for everybody together. */
  constructor(key: TurnKey, allowed: () => Promise<boolean>, ask: typeof fetch = (...a) => fetch(...a)) {
    this.key = key;
    this.allowed = allowed;
    this.ask = ask;
  }
  /** A pass for this person, and for how many seconds it is good. However often somebody asks, there is only one in a while.
      why: in a word, why there is none: "limit", "away", "shape", or the number of Cloudflare's refusal. */
  async get(who: string, now: number): Promise<{ ice: Ice[]; secs: number; why?: string }> {
    if (!this.key.id || !this.key.token) return { ice: [], secs: GOOD };
    let h = this.had.get(who);
    if (!h || now - h.at >= (h.bad ? SORRY : SAME)) {
      const n = {
        at: now,
        bad: false,
        pass: this.fetch().then(p => {
          n.bad = typeof p === 'string';
          return p;
        }),
      };
      h = n;
      if (this.had.size > 40) this.had.clear();
      this.had.set(who, h);
    }
    const p = await h.pass;
    return typeof p === 'string' ? { ice: [], secs: SORRY, why: p } : { ice: [p], secs: GOOD - Math.round(now - h.at) };
  }
  private async fetch(): Promise<Ice | string> {
    try {
      if (!(await this.allowed())) return 'limit';
      const r = await this.ask(`https://rtc.live.cloudflare.com/v1/turn/keys/${this.key.id}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.key.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ttl: GOOD }),
        signal: AbortSignal.timeout(5000),
      });
      return r.ok ? (readPass(await r.json()) ?? 'shape') : String(r.status);
    } catch {
      return 'away';
    }
  }
}
