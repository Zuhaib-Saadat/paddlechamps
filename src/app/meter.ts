// How well does this phone draw the game? Two computer players in the heaviest clothes play in one arena after the other, and the
// time of every picture is written down (address with ?speed or ?lab). Nothing leaves the phone: the numbers are shown to be copied.
import { HOME, type PlaceId } from '../render/places.ts';
import { PLAIN, look, put, type Outfit, type Part } from '../wardrobe.ts';

/** Milliseconds between two pictures from which on everybody sees a hang. */
const HANG = 100;
/** Seconds at the beginning of every arena that do not count: it has just been built. */
const WARM = 2;
/** So many pictures are remembered per arena. Half a minute at 120 a second needs 3,600. */
const MOST = 8000;

const dressed = (list: [Part, string][]): Outfit => list.reduce((o, [part, id]) => put(o, part, id), { ...PLAIN });
/** What costs most to draw: two players and what they wear. */
export const heavy = () => [
  look(
    dressed([
      ['hair', 'afro'],
      ['head', 'party'],
      ['neck', 'bag'],
      ['face', 'beard'],
      ['trail', 'flames'],
      ['racket', 'melon'],
      ['shirt', 'plaid'],
    ]),
  ),
  look(
    dressed([
      ['hair', 'afro'],
      ['head', 'laurel'],
      ['neck', 'bag'],
      ['face', 'beard'],
      ['trail', 'aurora'],
      ['racket', 'galaxy'],
    ]),
    true,
  ),
];
export const ROUND: readonly PlaceId[] = Object.values(HOME);

/** What the times between the pictures of one arena say. All times in milliseconds. */
export interface Weight {
  /** Pictures a second. */
  fps: number;
  /** The usual time between two pictures, and the one that only one in twenty takes longer than. */
  usual: number;
  slow: number;
  worst: number;
  /** How often everybody saw it stop. */
  hangs: number;
}
export function weigh(gaps: readonly number[]): Weight {
  if (!gaps.length) return { fps: 0, usual: 0, slow: 0, worst: 0, hangs: 0 };
  const sorted = [...gaps].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!;
  const all = gaps.reduce((a, b) => a + b, 0);
  return {
    fps: (1000 * gaps.length) / all,
    usual: at(0.5),
    slow: at(0.95),
    worst: sorted.at(-1)!,
    hangs: gaps.filter(g => g > HANG).length,
  };
}

/** One arena, as it was drawn. work: what the game itself needed for a picture, without the graphics chip. */
export interface Lap {
  place: PlaceId;
  round: number;
  gaps: Weight;
  work: Weight;
  calls: number;
  triangles: number;
  /** How sharp the picture still was at the end, 1 is full. */
  sharp: number;
}

/** What the phone says about itself. Only ever shown on its own screen. */
export interface Phone {
  name: string;
  system: string;
  browser: string;
  chip: string;
  memory: string;
  screen: string;
}

interface Battery {
  level: number;
  charging: boolean;
}
type Hints = { getHighEntropyValues?(names: string[]): Promise<Record<string, unknown>> };
type Heap = { memory?: { usedJSHeapSize: number } };

/** Megabytes that the program itself uses. Only Chrome tells. */
export const heap = (): number | null => {
  const used = (performance as unknown as Heap).memory?.usedJSHeapSize;
  return used ? Math.round(used / 1e6) : null;
};
export const battery = async (): Promise<Battery | null> => {
  try {
    const b = await (navigator as unknown as { getBattery?(): Promise<Battery> }).getBattery?.();
    return b ? { level: Math.round(b.level * 100), charging: b.charging } : null;
  } catch {
    return null;
  }
};

export async function phone(gl: WebGLRenderingContext | WebGL2RenderingContext): Promise<Phone> {
  const nav = navigator as unknown as { userAgentData?: Hints; deviceMemory?: number };
  let told: Record<string, unknown> = {};
  try {
    told = (await nav.userAgentData?.getHighEntropyValues?.(['model', 'platform', 'platformVersion', 'uaFullVersion'])) ?? {};
  } catch {
    /* then the line with the browser has to do */
  }
  const word = (x: unknown) => (typeof x === 'string' ? x : '');
  const agent = navigator.userAgent;
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  const ratio = devicePixelRatio || 1;
  return {
    name: word(told.model) || /\(([^)]*)\)/.exec(agent)?.[1] || 'unknown',
    system: `${word(told.platform)} ${word(told.platformVersion)}`.trim() || 'unknown',
    browser: word(told.uaFullVersion) || /(Chrome|Firefox|Version|SamsungBrowser)\/[\d.]+/.exec(agent)?.[0] || 'unknown',
    chip: names ? String(gl.getParameter(names.UNMASKED_RENDERER_WEBGL)) : 'unknown',
    memory: `${nav.deviceMemory ?? '?'} GB, ${navigator.hardwareConcurrency ?? '?'} cores`,
    screen: `${Math.round(screen.width * ratio)}x${Math.round(screen.height * ratio)} at ${Math.round(ratio * 100) / 100}`,
  };
}

/** Milliseconds from the tap on the link until the menu answered. */
export const startTime = (): number | null => {
  const at = performance.getEntriesByName(READY)[0]?.startTime;
  return at === undefined ? null : Math.round(at);
};
/** The mark the game leaves when its menu is there. */
export const READY = 'menu';

export class Meter {
  /** While it runs the game tells it about every picture. */
  on = false;
  /** At the end of the test a finger is measured as well. */
  touch: Touch | null = null;
  readonly laps: Lap[] = [];
  private place: PlaceId = ROUND[0]!;
  private round = 1;
  private skip = 0;
  private gaps: number[] = [];
  private work: number[] = [];
  private calls = 0;
  private triangles = 0;

  /** The next arena. What was drawn in its first moments does not count. */
  begin(place: PlaceId, round: number, warm = WARM) {
    this.place = place;
    this.round = round;
    this.skip = warm * 1000;
    this.gaps = [];
    this.work = [];
    this.calls = this.triangles = 0;
    this.on = true;
  }
  /** One more picture: how long after the one before, how much work it was, and what was drawn. */
  add(gap: number, work: number, calls: number, triangles: number) {
    if (!this.on) return;
    if (this.skip > 0) {
      this.skip -= gap;
      return;
    }
    if (this.gaps.length < MOST) {
      this.gaps.push(gap);
      this.work.push(work);
    }
    this.calls = Math.max(this.calls, calls);
    this.triangles = Math.max(this.triangles, triangles);
  }
  end(sharp: number): Lap {
    const { place, round, calls, triangles } = this;
    const lap = { place, round, gaps: weigh(this.gaps), work: weigh(this.work), calls, triangles, sharp };
    this.laps.push(lap);
    this.on = false;
    return lap;
  }
}

/** How long a finger on the glass waits until a picture shows what it did. */
export class Touch {
  private first: number | null = null;
  readonly waits: number[] = [];
  /** A finger has moved at this moment. Several movements may come before the next picture: the oldest one waits longest. */
  moved(at: number) {
    this.first ??= at;
  }
  drawn(at: number) {
    if (this.first === null) return;
    this.waits.push(Math.max(0, at - this.first));
    this.first = null;
  }
}

export interface Report {
  phone: Phone;
  laps: readonly Lap[];
  touch: Weight | null;
  start: number | null;
  /** Milliseconds the longest single thing took that is built while nobody is waiting for the ball. */
  chore: number;
  heap: [number | null, number | null];
  battery: [Battery | null, Battery | null];
  minutes: number;
  version: string;
}
const one = (n: number) => Math.round(n * 10) / 10;
/** The numbers as lines to copy, short enough for a message. */
export function write(r: Report): string {
  const lap = (l: Lap) =>
    `${l.place}${l.round > 1 ? ` (round ${l.round})` : ''}: ${one(l.gaps.fps)}/s, usual ${one(l.gaps.usual)} ms, slow ${one(l.gaps.slow)} ms, worst ${Math.round(l.gaps.worst)} ms, hangs ${l.gaps.hangs}, work ${one(l.work.usual)}/${one(l.work.slow)} ms, sharp ${one(l.sharp * 100)} %, ${l.calls} calls, ${Math.round(l.triangles / 1000)}k`;
  const last = Math.max(1, ...r.laps.map(l => l.round));
  const [from, to] = r.battery;
  return [
    `Paddle Champs speed test ${r.version}`,
    `${r.phone.name} | ${r.phone.system} | ${r.phone.browser}`,
    `${r.phone.chip} | ${r.phone.memory} | ${r.phone.screen}`,
    `menu after ${r.start ?? '?'} ms, longest piece of building ${Math.round(r.chore)} ms`,
    // In a long test the first and the last round say whether the phone got slower.
    ...r.laps.filter(l => l.round === 1 || l.round === last).map(lap),
    r.touch ? `finger to picture: usual ${one(r.touch.usual)} ms, slow ${one(r.touch.slow)} ms` : 'finger to picture: not tried',
    `program memory ${r.heap[0] ?? '?'} to ${r.heap[1] ?? '?'} MB in ${one(r.minutes)} minutes`,
    from && to ? `battery ${from.level} to ${to.level} %${to.charging ? ', charging' : ''}` : 'battery unknown',
  ].join('\n');
}
