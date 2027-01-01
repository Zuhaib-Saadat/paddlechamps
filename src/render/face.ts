// Faces, drawn once per character: twelve moods in one picture, of which the head shows one.
import * as THREE from 'three';
import type { Look } from './looks.ts';

export const MOODS = ['calm', 'blink', 'focus', 'happy', 'effort', 'shock', 'sad', 'smug', 'dizzy', 'wink', 'laugh', 'sing'] as const;
export type Mood = (typeof MOODS)[number];
const CELL = 256,
  ROWS = MOODS.length / 4,
  INK = '#2b1d2a';

export class Face {
  readonly mesh: THREE.Mesh;
  private map: THREE.CanvasTexture;
  private now: Mood = 'calm';

  constructor(look: Look, r: number, squash: [number, number, number]) {
    const cv = document.createElement('canvas');
    cv.width = CELL * 4;
    cv.height = CELL * ROWS;
    const c = cv.getContext('2d')!;
    MOODS.forEach((m, i) => {
      c.save();
      c.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
      c.beginPath();
      c.rect(0, 0, CELL, CELL);
      c.clip();
      draw(c, look, m);
      c.restore();
    });
    this.map = new THREE.CanvasTexture(cv);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    this.map.repeat.set(0.25, 1 / ROWS);
    // A patch of the head's own surface, looking along -z.
    const wide = 1.9,
      high = 1.75,
      geo = new THREE.SphereGeometry(r * 1.006, 28, 22, Math.PI * 1.5 - wide / 2, wide, Math.PI / 2 + 0.06 - high / 2, high);
    geo.scale(...squash);
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: this.map,
        transparent: true,
        depthWrite: false,
        roughness: 0.6,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    this.mesh.renderOrder = 1;
    this.show('calm');
  }
  show(m: Mood) {
    if (m === this.now && this.set) return;
    this.now = m;
    this.set = true;
    const i = MOODS.indexOf(m);
    this.map.offset.set((i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / ROWS);
  }
  private set = false;
  get mood() {
    return this.now;
  }
  dispose() {
    this.map.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

function draw(c: CanvasRenderingContext2D, k: Look, m: Mood) {
  const X = 128,
    eyeY = 118,
    gap = 45,
    mouthY = 184;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const g = c.createRadialGradient(X + s * 74, 160, 2, X + s * 74, 160, 27);
    g.addColorStop(0, 'rgba(255,92,92,.34)');
    g.addColorStop(1, 'rgba(255,92,92,0)');
    c.fillStyle = g;
    c.fillRect(X + s * 74 - 30, 128, 60, 64);
  }
  if (k.freckles) {
    c.fillStyle = 'rgba(150,80,40,.5)';
    for (const s of [-1, 1])
      for (const [x, y] of [
        [60, 150],
        [74, 158],
        [82, 146],
      ])
        dot(c, X + s * x!, y!, 3);
  }

  const line = (w: number, color = INK) => {
    c.lineWidth = w;
    c.strokeStyle = color;
  };
  const curve = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(cx, cy, x1, y1);
    c.stroke();
  };

  const shades = k.extras.shades !== undefined;
  for (const s of [-1, 1]) {
    const x = X + s * gap;
    if (!shades) {
      if (m === 'dizzy') {
        // round and round, and the two eyes not even the same way
        c.fillStyle = '#fff';
        oval(c, x, eyeY, 23, 24);
        line(4);
        c.stroke();
        line(5);
        c.beginPath();
        for (let a = 0; a <= 15; a += 0.3) {
          const r = 1.5 + a * 1.2;
          c.lineTo(x + Math.cos(a * s) * r, eyeY + Math.sin(a * s) * r);
        }
        c.stroke();
      } else if (m === 'laugh' || (m === 'wink' && s < 0)) {
        line(9);
        c.beginPath();
        c.moveTo(x - s * 17, eyeY - 11);
        c.lineTo(x + s * 12, eyeY + 1);
        c.lineTo(x - s * 17, eyeY + 12);
        c.stroke();
      } else if (m === 'sing') {
        line(9);
        curve(x - 17, eyeY - 2, x, eyeY + 13, x + 17, eyeY - 2);
        if (k.lashes) {
          line(5);
          curve(x + s * 15, eyeY + 1, x + s * 20, eyeY + 4, x + s * 24, eyeY + 10);
        }
      } else if (m === 'blink') {
        line(8);
        curve(x - 16, eyeY, x, eyeY + 12, x + 16, eyeY);
      } else if (m === 'happy') {
        line(9);
        curve(x - 18, eyeY + 7, x, eyeY - 21, x + 18, eyeY + 7);
      } else if (m === 'effort') {
        line(9);
        c.beginPath();
        c.moveTo(x - s * 15, eyeY + 13);
        c.lineTo(x + s * 13, eyeY);
        c.moveTo(x + s * 13, eyeY);
        c.lineTo(x + s * 15, eyeY);
        c.stroke();
        c.beginPath();
        c.moveTo(x + s * 15, eyeY - 12);
        c.lineTo(x - s * 13, eyeY);
        c.lineTo(x + s * 15, eyeY + 12);
        c.stroke();
      } else if (m === 'shock') {
        c.fillStyle = '#fff';
        oval(c, x, eyeY, 21, 25);
        line(4);
        c.stroke();
        c.fillStyle = INK;
        dot(c, x, eyeY, 8);
      } else {
        const round = k.eyes === 'round',
          rx = round ? 17 : 14,
          ry = round ? 18 : 22;
        c.fillStyle = INK;
        oval(c, x, eyeY, rx, ry);
        c.fillStyle = '#fff';
        dot(c, x - 4, eyeY - ry * 0.42, 5.5);
        c.fillStyle = 'rgba(255,255,255,.55)';
        dot(c, x + 4, eyeY + ry * 0.4, 3);
        // Lids: cut the eye with a piece of skin.
        const lid = m === 'smug' ? 0.52 : m === 'focus' ? 0.34 : k.eyes === 'sleepy' ? 0.4 : 0;
        if (lid || k.eyes === 'fierce' || m === 'sad') {
          const slant = m === 'sad' ? 9 : k.eyes === 'fierce' || m === 'focus' ? -8 : 0,
            y = eyeY - ry + 2 * ry * lid;
          c.fillStyle = k.skin;
          c.beginPath();
          c.moveTo(x - 26, eyeY - ry - 8);
          c.lineTo(x + 26, eyeY - ry - 8);
          c.lineTo(x + 26, y + (s > 0 ? slant : -slant));
          c.lineTo(x - 26, y - (s > 0 ? slant : -slant));
          c.fill();
          line(5);
          c.beginPath();
          c.moveTo(x - 17, y - (s > 0 ? slant : -slant) * 0.65);
          c.lineTo(x + 17, y + (s > 0 ? slant : -slant) * 0.65);
          c.stroke();
        }
        if (k.lashes) {
          line(5);
          c.beginPath();
          c.moveTo(x + s * 11, eyeY - 14);
          c.lineTo(x + s * 23, eyeY - 22);
          c.moveTo(x + s * 14, eyeY - 6);
          c.lineTo(x + s * 25, eyeY - 9);
          c.stroke();
        }
      }
    }
    // Brows carry most of the expression.
    const b = {
        calm: [0, 0],
        blink: [2, 0],
        focus: [13, 11],
        happy: [-9, -4],
        effort: [13, 15],
        shock: [-17, -5],
        sad: [-3, -15],
        smug: [s > 0 ? -11 : 6, s > 0 ? -4 : 5],
        dizzy: [s > 0 ? -17 : -8, s > 0 ? -12 : 6],
        wink: [s > 0 ? -13 : 9, s > 0 ? -4 : 7],
        laugh: [-10, -5],
        sing: [-9, -10],
      }[m]!,
      by = eyeY - 39 + b[0]!;
    line(9 * k.brows.thick, k.brows.color);
    curve(x - s * 19, by + b[1]!, x, by - 8, x + s * 20, by + 3 - b[1]! * 0.5);
  }

  line(7);
  c.fillStyle = '#7d1f31';
  if (m === 'laugh') {
    c.beginPath();
    c.moveTo(X - 36, mouthY - 14);
    c.quadraticCurveTo(X, mouthY - 6, X + 36, mouthY - 14);
    c.bezierCurveTo(X + 34, mouthY + 28, X + 16, mouthY + 38, X, mouthY + 38);
    c.bezierCurveTo(X - 16, mouthY + 38, X - 34, mouthY + 28, X - 36, mouthY - 14);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#ff7f8c';
    oval(c, X, mouthY + 34, 22, 16);
    c.fillStyle = '#fff';
    c.fillRect(X - 40, mouthY - 20, 80, 16);
    c.restore();
  } else if (m === 'sing') {
    oval(c, X, mouthY + 7, 17, 21);
    c.save();
    c.clip();
    c.fillStyle = '#ff7f8c';
    oval(c, X, mouthY + 24, 14, 11);
    c.restore();
  } else if (m === 'dizzy') {
    line(7);
    c.beginPath();
    for (let i = 0; i <= 24; i++) c.lineTo(X - 27 + i * 2.25, mouthY + 5 + Math.sin(i * 0.8) * 7);
    c.stroke();
    c.fillStyle = '#ff7f8c';
    c.beginPath();
    c.roundRect(X + 6, mouthY + 6, 17, 21, 8);
    c.fill();
    line(3.5);
    c.stroke();
  } else if (m === 'wink') {
    c.beginPath();
    c.moveTo(X - 24, mouthY - 6);
    c.quadraticCurveTo(X + 4, mouthY + 2, X + 31, mouthY - 13);
    c.quadraticCurveTo(X + 25, mouthY + 21, X + 4, mouthY + 20);
    c.quadraticCurveTo(X - 17, mouthY + 17, X - 24, mouthY - 6);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(X - 28, mouthY - 14);
    c.lineTo(X + 34, mouthY - 20);
    c.lineTo(X + 32, mouthY - 3);
    c.lineTo(X - 24, mouthY + 4);
    c.fill();
    c.restore();
  } else if (m === 'happy') {
    c.beginPath();
    c.moveTo(X - 32, mouthY - 9);
    c.quadraticCurveTo(X, mouthY - 3, X + 32, mouthY - 9);
    c.quadraticCurveTo(X + 25, mouthY + 27, X, mouthY + 28);
    c.quadraticCurveTo(X - 25, mouthY + 27, X - 32, mouthY - 9);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#ff7f8c';
    oval(c, X, mouthY + 27, 18, 13);
    c.fillStyle = '#fff';
    c.fillRect(X - 34, mouthY - 14, 68, 13);
    c.restore();
  } else if (m === 'effort') {
    c.fillStyle = '#fff';
    c.beginPath();
    c.roundRect(X - 26, mouthY - 11, 52, 22, 9);
    c.fill();
    line(5);
    c.stroke();
    line(3);
    c.beginPath();
    for (const x of [-13, 0, 13]) {
      c.moveTo(X + x, mouthY - 10);
      c.lineTo(X + x, mouthY + 10);
    }
    c.moveTo(X - 25, mouthY);
    c.lineTo(X + 25, mouthY);
    c.stroke();
  } else if (m === 'shock') {
    oval(c, X, mouthY + 5, 13, 18);
  } else if (m === 'sad') curve(X - 21, mouthY + 9, X, mouthY - 11, X + 21, mouthY + 9);
  else if (m === 'smug') curve(X - 17, mouthY + 3, X + 8, mouthY + 11, X + 27, mouthY - 9);
  else if (m === 'focus') curve(X - 13, mouthY + 1, X, mouthY - 2, X + 13, mouthY + 1);
  else curve(X - 21, mouthY - 4, X, mouthY + 13, X + 21, mouthY - 4);
}
const oval = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
};
const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => oval(c, x, y, r, r);
