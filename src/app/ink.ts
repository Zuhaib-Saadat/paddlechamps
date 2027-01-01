// What the thumb leaves on the glass: the line of the swipe, the ring that fills while holding, and the stick.
import type { Controls } from '../input/controls.ts';

export class Ink {
  private c: CanvasRenderingContext2D;
  private cv: HTMLCanvasElement;
  private pts: { x: number; y: number; t: number; start: boolean }[] = [];
  /** A shape is being drawn: the line stays longer, so that all of it can be seen. */
  slow = false;
  private life = 330;
  private dirty = false;
  private ratio = 1;
  private w = 0;
  private h = 0;
  /** Changes to the colour of the shot once it is known. */
  color = '#ffffff';
  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.c = cv.getContext('2d')!;
  }
  size(w: number, h: number) {
    this.ratio = Math.min(2, devicePixelRatio || 1);
    this.w = w;
    this.h = h;
    this.cv.width = Math.round(w * this.ratio);
    this.cv.height = Math.round(h * this.ratio);
    this.dirty = true;
  }
  add(x: number, y: number, start: boolean) {
    if (start) this.color = '#ffffff';
    this.pts.push({ x, y, t: performance.now(), start });
    if (this.pts.length > 160) this.pts.shift();
  }

  draw(now: number, k: Controls, hold: { x: number; y: number } | null, charge: number) {
    const life = (this.life += ((this.slow ? 760 : 330) - this.life) * (this.slow ? 0.5 : 0.09));
    while (this.pts.length && now - this.pts[0]!.t > life) this.pts.shift();
    const busy = this.pts.length > 1 || k.stick || hold;
    if (!busy && !this.dirty) return;
    const { c } = this;
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    this.dirty = !!busy;
    c.lineCap = c.lineJoin = 'round';
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1]!,
        b = this.pts[i]!;
      if (b.start) continue;
      const f = 1 - (now - b.t) / life;
      if (f <= 0) continue;
      c.globalAlpha = 0.28 * f;
      c.strokeStyle = '#0b1a4a';
      c.lineWidth = 17 * f + 4;
      line(c, a, b);
      c.globalAlpha = 0.9 * f;
      c.strokeStyle = this.color;
      c.lineWidth = 12 * f + 1;
      line(c, a, b);
    }
    c.globalAlpha = 1;
    if (hold) {
      // the ring is wide, so that it can be seen around the thumb
      const r = 52 + (charge >= 1 ? Math.sin(now / 45) * 2.5 : 0);
      c.lineWidth = 9;
      c.strokeStyle = 'rgba(10,24,72,.45)';
      c.beginPath();
      c.arc(hold.x, hold.y, r, 0, 7);
      c.stroke();
      c.strokeStyle = charge >= 1 ? '#ffd23e' : charge > 0.25 ? '#ff9a2e' : '#ffffff';
      c.beginPath();
      c.arc(hold.x, hold.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      c.stroke();
    }
    const s = k.stick;
    if (s) {
      c.fillStyle = 'rgba(10,24,72,.28)';
      c.beginPath();
      c.arc(s.x, s.y, 62, 0, 7);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(s.x + s.dx * 58, s.y + s.dy * 58, 25, 0, 7);
      c.fill();
    }
  }
}
const line = (c: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }) => {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
};
