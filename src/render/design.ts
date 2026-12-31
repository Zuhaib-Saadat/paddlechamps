// The pictures on rackets from the locker. Drawn once, for both sides of the blade and for the locker itself.
import * as THREE from 'three';
import type { Design } from './looks.ts';
import { drawn } from './shape.ts';

type Pen = CanvasRenderingContext2D;
const dot = (c: Pen, x: number, y: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
/** All in a square of 100, the blade is the circle in it, the handle is below. */
const DRAW: Record<Design, (c: Pen) => void> = {
  checkers: c => { for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { c.fillStyle = (x + y) % 2 ? '#23242f' : '#ffffff'; c.fillRect(x * 16.7, y * 16.7, 17, 17); } },
  melon: c => { dot(c, 50, 50, 50, '#2f9e5b'); dot(c, 50, 50, 44, '#d9f7c4'); dot(c, 50, 50, 40, '#ff4d5e'); for (const [n, r] of [[5, 14], [9, 28]] as const) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r; c.save(); c.translate(50 + Math.cos(a) * r, 50 + Math.sin(a) * r); c.rotate(a + 1.57); c.fillStyle = '#2a1418'; c.beginPath(); c.ellipse(0, 0, 2.5, 4.6, 0, 0, 7); c.fill(); c.restore(); } },
  pizza: c => {
    dot(c, 50, 50, 50, '#c97b33'); dot(c, 50, 50, 45, '#e0432b'); dot(c, 50, 50, 42.5, '#ffd257'); c.strokeStyle = 'rgb(190 110 30 / .55)'; c.lineWidth = 1.6; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + 0.3; c.beginPath(); c.moveTo(50 - Math.cos(a) * 43, 50 - Math.sin(a) * 43); c.lineTo(50 + Math.cos(a) * 43, 50 + Math.sin(a) * 43); c.stroke(); }
    for (const [x, y] of [[33, 30], [62, 24], [76, 50], [57, 53], [30, 58], [49, 78], [72, 74]] as const) { dot(c, x, y, 8.6, '#b3261b'); dot(c, x - 0.6, y - 0.8, 7, '#e2412f'); dot(c, x - 2.6, y - 2.6, 1.5, '#ff9c7f'); } for (const [x, y, a] of [[47, 38, 0.5], [66, 39, 2.1], [42, 67, 1.2], [22, 44, 2.7], [62, 66, 0.1]] as const) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#3f8f3a'; c.beginPath(); c.ellipse(0, 0, 5.4, 2.4, 0, 0, 7); c.fill(); c.restore(); }
  },
  vinyl: c => { dot(c, 50, 50, 50, '#17181f'); c.strokeStyle = 'rgb(255 255 255 / .13)'; c.lineWidth = 0.9; for (let r = 22; r < 48; r += 3.6) { c.beginPath(); c.arc(50, 50, r, 0, 7); c.stroke(); } c.fillStyle = 'rgb(255 255 255 / .2)'; for (const a of [-0.95, 2.19]) { c.beginPath(); c.moveTo(50, 50); c.arc(50, 50, 48, a, a + 0.5); c.fill(); } dot(c, 50, 50, 17, '#ff5c9a'); dot(c, 50, 50, 11.5, '#ffd23e'); dot(c, 50, 50, 2.8, '#17181f'); },
  galaxy: c => {
    const g = c.createRadialGradient(50, 50, 3, 50, 50, 52); g.addColorStop(0, '#fff1d6'); g.addColorStop(0.12, '#ffb3e6'); g.addColorStop(0.34, '#a04dff'); g.addColorStop(0.66, '#3a23a8'); g.addColorStop(1, '#130b3d'); c.fillStyle = g; c.fillRect(0, 0, 100, 100);
    c.lineCap = 'round'; for (const turn of [0, Math.PI]) for (let i = 0; i < 46; i++) { const t = i / 46, a = turn + t * 5.2, r = 6 + t * 40; dot(c, 50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.86, 4.4 - 2.6 * t, `rgb(255 ${Math.round(190 + 50 * t)} 255 / ${0.42 - 0.26 * t})`); }
    for (let i = 0; i < 44; i++) { const a = i * 2.39996, r = 8 + 40 * Math.sqrt((i * 0.618) % 1); dot(c, 50 + Math.cos(a) * r, 50 + Math.sin(a) * r, i % 7 === 0 ? 1.9 : 0.95, i % 5 ? '#ffffff' : '#8fe3ff'); }
  },
  smile: c => { dot(c, 50, 50, 50, '#ffd23e'); for (const x of [34, 66]) { c.fillStyle = '#3a2a10'; c.beginPath(); c.ellipse(x, 40, 5.6, 9.4, 0, 0, 7); c.fill(); dot(c, x + 1.6, 36, 2, '#fff'); } c.fillStyle = '#7a1f1f'; c.beginPath(); c.moveTo(22, 55); c.quadraticCurveTo(50, 65, 78, 55); c.bezierCurveTo(74, 86, 26, 86, 22, 55); c.fill(); c.fillStyle = '#ff6f7d'; c.beginPath(); c.ellipse(50, 75, 13, 6, 0, 0, 7); c.fill(); },
  golden: c => { const g = c.createLinearGradient(12, 8, 88, 92); g.addColorStop(0, '#fff6c9'); g.addColorStop(0.3, '#ffd23e'); g.addColorStop(0.52, '#e59a12'); g.addColorStop(0.7, '#ffe27a'); g.addColorStop(1, '#c97a08'); c.fillStyle = g; c.fillRect(0, 0, 100, 100); c.strokeStyle = 'rgb(150 86 4 / .6)'; c.lineWidth = 2; c.beginPath(); c.arc(50, 50, 40, 0, 7); c.stroke(); c.fillStyle = '#fffbe6'; c.strokeStyle = '#b86f06'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11.5 : 26; c.lineTo(50 + Math.cos(a) * r, 51 + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); },
};
const made = new Map<Design, THREE.CanvasTexture>();
/** Shared by everybody who has this racket: never throw it away. */
export const design = (d: Design) => { let t = made.get(d); if (!t) { t = drawn(256, 256, c => { c.scale(2.56, 2.56); DRAW[d](c); }); made.set(d, t); } return t; };
/** The whole racket as a picture, for the locker. */
export function racketPic(r: { front: string; wood: string; design?: Design }, size = 132): string {
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size; const c = cv.getContext('2d')!, u = size / 100; c.scale(u, u); c.translate(50, 50); c.rotate(0.5); c.translate(-50, -50);
  c.fillStyle = r.wood; c.beginPath(); c.roundRect(43, 64, 14, 36, 5); c.fill(); dot(c, 50, 42, 37, r.wood); c.save(); c.beginPath(); c.arc(50, 42, 33.6, 0, 7); c.clip(); if (r.design) { c.translate(50 - 33.6, 42 - 33.6); c.scale(0.672, 0.672); DRAW[r.design](c); } else { c.fillStyle = r.front; c.fillRect(0, 0, 100, 100); } c.restore();
  if (!r.design) { c.strokeStyle = 'rgb(255 255 255 / .5)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.arc(50, 42, 24, 3.5, 4.4); c.stroke(); } return cv.toDataURL('image/png');
}
