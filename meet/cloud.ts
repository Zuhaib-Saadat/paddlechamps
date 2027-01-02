// What the three kinds of objects and the way in share: the few things of Cloudflare's that are used here, so that no package is needed for
// their types, and small helpers for the lines.
import type { What } from './desk.ts';

export interface Sock extends WebSocket {
  serializeAttachment(x: unknown): void;
  deserializeAttachment(): unknown;
}

export interface Ctx {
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

export interface Env {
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

export const CODE = /^[a-z0-9]{6,16}$/,
  KEY = /^[a-f0-9]{32}$/;

/** Phones send this now and then to notice a broken line. It is answered without waking anything up. */
export const PULSE = '.',
  DEAF = 9;

/** One desk asks another one, or a lobby asks it. */
export const caller = (env: Env) => async (id: string, what: What, body: Record<string, unknown>) => {
  try {
    const r = await env.DESKS.get(env.DESKS.idFromName(id)).fetch(
      new Request(`https://desk/${what}?me=${id}`, { method: 'POST', body: JSON.stringify(body) }),
    );
    return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export const open = (ws: Sock) => ws.readyState === 1;

export const say = (ws: Sock, m: unknown) => {
  try {
    ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  } catch {
    /* it is just closing */
  }
};

export const switching = (ws: WebSocket) => new Response(null, { status: 101, webSocket: ws } as ResponseInit);
