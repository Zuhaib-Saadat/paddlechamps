// Everything the player does, from whatever they have: tilt and thumb on a phone, a stick when there is no sensor, keys and mouse on a computer.
import { writing } from '../app/keyboard.ts';
import { clamp } from '../core/math.ts';
import { Thumb, type ThumbEvent } from './gesture.ts';
import { FURTHER, Tilt } from './tilt.ts';

export type Moves = 'tilt' | 'stick' | 'keys';
type Asks = { requestPermission?: () => Promise<'granted' | 'denied'> };

export class Controls {
  /** x: -1 left to +1 right. y: -1 back (and up to FURTHER) to +1 forward. */
  lean = { x: 0, y: 0 };
  moves: Moves = matchMedia('(pointer: coarse)').matches ? 'stick' : 'keys';
  readonly tilt = new Tilt();
  readonly thumb: Thumb;
  /** Whether the thumb plays at the moment. Off in menus. */
  playing = false;
  /** How far down the picture the last swipe or tap began: 0 at the top, 1 at the bottom. */
  from = 1;
  stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  /** The picture is turned back by CSS because the phone turned the page: 0, 90 or 270 degrees. */
  turned: 0 | 90 | 270 = 0;
  width = 1;
  height = 1;
  /** Higher than wide, as on every phone. Computers show the wide picture. */
  tall = false;
  /** Called with every sample of a swipe, for drawing the thumb's trail. */
  onInk: (x: number, y: number, start: boolean) => void = () => {};
  onLayout: () => void = () => {};
  /** A tap on something that lies where the thumb plays, by its data-through. A swipe that begins there is a swipe like any other. */
  onPick: (what: number) => void = () => {};
  private box: HTMLElement;
  private keys = new Set<string>();
  private sensed = 0;
  /** A finger on something that lies where the thumb plays: it is not decided yet whether it taps or swipes. */
  private maybe: { id: number; x: number; y: number; t: number; what: number } | null = null;

  constructor(box: HTMLElement, onThumb: (e: ThumbEvent) => void) {
    this.box = box;
    this.thumb = new Thumb(e => {
      if (e.type === 'press' || e.type === 'tap') this.tilt.steady(e.t, 0.08);
      else if (e.type === 'swing') this.tilt.steady(e.t, 0.2);
      else if (e.type === 'bend') this.tilt.steady(e.t, 0.12);
      onThumb(e);
    });
    const raw = 'onpointerrawupdate' in window;
    box.addEventListener('pointerdown', this.down);
    addEventListener(raw ? 'pointerrawupdate' : 'pointermove', this.move as EventListener);
    addEventListener('pointerup', this.up);
    addEventListener('pointercancel', this.cancel);
    box.addEventListener('contextmenu', e => e.preventDefault());
    box.addEventListener(
      'touchstart',
      e => {
        if (e.cancelable && !isButton(e.target) && !canScroll(e.target)) e.preventDefault();
      },
      { passive: false },
    );
    box.addEventListener(
      'touchmove',
      e => {
        if (e.cancelable && !canScroll(e.target)) e.preventDefault();
      },
      { passive: false },
    );
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (this.playing && e.code === 'Space') {
        e.preventDefault();
        const t = e.timeStamp / 1000;
        onThumb({ type: 'press', t });
        onThumb({ type: 'tap', t, up: t });
      }
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.thumb.lose();
      this.stick = null;
      this.maybe = null;
    });
    addEventListener('resize', this.layout);
    screen.orientation?.addEventListener?.('change', () => {
      this.layout();
      this.recenter();
    });
    this.layout();
  }

  // ---- the sensor --------------------------------------------------------------------------------------------------

  /** Must be called from a tap: iPhones only ask for permission then. */
  async askSensor(): Promise<'ok' | 'denied' | 'none'> {
    const D = (window as unknown as { DeviceOrientationEvent?: Asks }).DeviceOrientationEvent;
    if (!D) return 'none';
    if (this.moves === 'tilt') return 'ok';
    if (typeof D.requestPermission === 'function') {
      try {
        if ((await D.requestPermission()) !== 'granted') return 'denied';
      } catch {
        return 'denied';
      }
    }
    addEventListener('deviceorientation', this.sense);
    // Some phones take a second or two to wake the sensor up.
    for (let i = 0; i < 50 && !this.sensed; i++) await new Promise(r => setTimeout(r, 50));
    if (!this.sensed) {
      removeEventListener('deviceorientation', this.sense);
      return 'none';
    }
    this.moves = 'tilt';
    this.recenter();
    return 'ok';
  }
  useStick() {
    removeEventListener('deviceorientation', this.sense);
    this.sensed = 0;
    this.moves = matchMedia('(pointer: coarse)').matches ? 'stick' : 'keys';
    this.lean.x = this.lean.y = 0;
  }
  /** asked: the player pressed the button and wants exactly this position. */
  recenter(asked = false) {
    this.tilt.recenter(asked);
    this.lean.x = this.lean.y = 0;
  }

  private sense = (e: DeviceOrientationEvent) => {
    if (e.beta === null || e.gamma === null) return;
    this.sensed++;
    this.tilt.feed(e.alpha, e.beta, e.gamma, (natural() + this.turned) % 360, e.timeStamp / 1000);
  };

  // ---- the screen --------------------------------------------------------------------------------------------------

  /** A phone is always played upright. If it turns the page while the player steers, the picture is turned back and stays where it is. */
  layout = () => {
    if (writing()) return; // the keyboard takes room away, but nobody has turned the phone
    const w = innerWidth,
      h = innerHeight,
      phone = matchMedia('(pointer: coarse)').matches && Math.min(w, h) < 600,
      back = phone && w > h && !screen.orientation?.type?.startsWith('portrait'); // wide and still upright: half of a split screen
    this.turned = !back ? 0 : natural() === 270 ? 90 : 270;
    this.width = back ? h : w;
    this.height = back ? w : h;
    this.tall = this.height > this.width;
    const s = this.box.style;
    s.width = `${this.width}px`;
    s.height = `${this.height}px`;
    s.transformOrigin = '0 0';
    s.transform =
      this.turned === 90 ? `translate(${w}px, 0) rotate(90deg)` : this.turned === 270 ? `translate(0, ${h}px) rotate(-90deg)` : 'none';
    const d = document.documentElement.dataset;
    d.turned = String(this.turned);
    d.shape = this.tall ? 'tall' : 'wide';
    this.onLayout();
  };
  /** From page coordinates to the player's view of the picture. */
  /** Where a touch is on the picture, however the page is turned. */
  at(e: { clientX: number; clientY: number }) {
    const w = innerWidth,
      h = innerHeight;
    return this.turned === 90
      ? { x: e.clientY, y: w - e.clientX }
      : this.turned === 270
        ? { x: h - e.clientY, y: e.clientX }
        : { x: e.clientX, y: e.clientY };
  }

  // ---- thumbs ------------------------------------------------------------------------------------------------------

  private down = (e: PointerEvent) => {
    const what = (e.target as Element | null)?.closest?.<HTMLElement>('[data-through]')?.dataset.through;
    if (!this.playing || (what === undefined && isButton(e.target)) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = this.at(e);
    if (what !== undefined) {
      this.maybe = { id: e.pointerId, x: p.x, y: p.y, t: e.timeStamp / 1000, what: Number(what) };
      return;
    }
    if (this.moves === 'stick' && !this.stick && p.x < this.width * 0.42) {
      this.stick = { id: e.pointerId, x: p.x, y: p.y, dx: 0, dy: 0 };
      return;
    }
    this.from = p.y / this.height;
    this.onInk(p.x, p.y, true);
    this.thumb.down(e.pointerId, p.x, p.y, e.timeStamp / 1000);
  };
  private move = (e: PointerEvent) => {
    if (!this.playing) return;
    if (this.stick?.id === e.pointerId) {
      const p = this.at(e),
        s = this.stick,
        m = 58,
        dx = p.x - s.x,
        dy = p.y - s.y,
        d = Math.hypot(dx, dy);
      if (d > m) {
        s.x += dx * (1 - m / d);
        s.y += dy * (1 - m / d);
      }
      s.dx = clamp((p.x - s.x) / m, -1, 1);
      s.dy = clamp((p.y - s.y) / m, -1, 1);
      return;
    }
    const m = this.maybe;
    if (m?.id === e.pointerId) {
      const p = this.at(e);
      if (Math.hypot(p.x - m.x, p.y - m.y) < Math.min(14, this.thumb.o.step)) return;
      this.maybe = null;
      this.from = m.y / this.height;
      this.onInk(m.x, m.y, true);
      this.thumb.down(m.id, m.x, m.y, m.t);
    }
    const list = e.getCoalescedEvents?.() ?? [];
    for (const c of list.length ? list : [e]) {
      const p = this.at(c);
      this.onInk(p.x, p.y, false);
      this.thumb.move(e.pointerId, p.x, p.y, c.timeStamp / 1000);
    }
  };
  private up = (e: PointerEvent) => {
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      return;
    }
    const m = this.maybe;
    if (m?.id === e.pointerId) {
      this.maybe = null;
      if (this.playing) this.onPick(m.what);
      return;
    }
    const p = this.at(e);
    this.thumb.up(e.pointerId, p.x, p.y, e.timeStamp / 1000);
  };
  private cancel = (e: PointerEvent) => {
    if (this.stick?.id === e.pointerId) {
      this.stick = null;
      return;
    }
    if (this.maybe?.id === e.pointerId) this.maybe = null;
    this.thumb.cancel(e.pointerId);
  };

  /** Once per picture. */
  update(dt: number, now: number) {
    this.thumb.tick(now);
    if (this.moves === 'tilt') {
      this.tilt.tick(now);
      this.lean.x = this.tilt.x;
      this.lean.y = this.tilt.y;
      return;
    }
    if (this.moves === 'stick') {
      const s = this.stick,
        bent = (v: number) => (Math.sign(v) * Math.max(0, Math.abs(v) - 0.08)) / 0.92;
      this.lean.x = s ? bent(s.dx) : 0;
      const y = s ? -bent(s.dy) : 0;
      this.lean.y = y < -0.8 ? -0.8 + ((y + 0.8) * (FURTHER - 0.8)) / 0.2 : y;
      return;
    }
    const k = this.keys,
      on = (...c: string[]) => (c.some(x => k.has(x)) ? 1 : 0),
      x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'),
      y = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') * FURTHER,
      go = dt * 4.5;
    this.lean.x += clamp(x - this.lean.x, -go, go);
    this.lean.y += clamp(y - this.lean.y, -go, go);
  }
}
/** How far the browser has turned the page against the phone's upright position. */
const natural = () => ((screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) + 360) % 360;
const isButton = (t: EventTarget | null) => t instanceof Element && !!t.closest('button, a, textarea, label, [data-ui]');
const canScroll = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-scroll], textarea');

/** Fullscreen and fixed upright where the browser lets us. Never fails loudly: the game also runs without. */
export async function goFullscreen() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  } catch {
    /* not allowed here */
  }
  try {
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('portrait');
  } catch {
    /* the picture is turned back by CSS instead */
  }
}

let lock: { release(): Promise<void> } | null = null;
/** Keeps the screen on while playing: tilting does not count as touching. */
export async function stayAwake(on: boolean) {
  try {
    if (!on) {
      await lock?.release();
      lock = null;
    } else if (!lock || (lock as unknown as { released?: boolean }).released)
      lock =
        (await (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request(
          'screen',
        )) ?? null;
  } catch {
    lock = null;
  }
}
