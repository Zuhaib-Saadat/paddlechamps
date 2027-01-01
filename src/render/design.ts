// What is printed on the rubber of the rackets from the locker. Whatever stands out from it (seeds, sprinkles, eyes) is a shape of its own, see bat.ts.
import type * as THREE from 'three';
import type { Design } from './looks.ts';
import { drawn } from './shape.ts';

type Pen = CanvasRenderingContext2D;
const dot = (c: Pen, x: number, y: number, r: number, color: string | CanvasGradient) => {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fill();
};
const fill = (c: Pen, color: string | CanvasGradient) => {
  c.fillStyle = color;
  c.fillRect(0, 0, 100, 100);
};
/** From the middle to the edge. */
const glow = (c: Pen, stops: readonly (readonly [number, string])[], x = 50, y = 50, r = 52) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [k, color] of stops) g.addColorStop(k, color);
  return g;
};
/** The same number for the same n: every phone draws the same picture. */
const some = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Small flecks, so that a surface looks like something. */
const flecks = (c: Pen, n: number, color: string, from: number, to: number, seed = 0) => {
  for (let i = 0; i < n; i++)
    dot(c, some(i + seed) * 100, some(i * 1.7 + 9 + seed) * 100, from + (to - from) * some(i * 2.3 + 4 + seed), color);
};

/** All in a square of 100. The rubber is the circle in it, and bends round its edge. */
const DRAW: Record<Design, (c: Pen) => void> = {
  checkers: c => {
    for (let y = 0; y < 6; y++)
      for (let x = 0; x < 6; x++) {
        const dark = (x + y) % 2,
          g = c.createLinearGradient(x * 16.7, y * 16.7, x * 16.7 + 16.7, y * 16.7 + 16.7);
        g.addColorStop(0, dark ? '#383b4a' : '#ffffff');
        g.addColorStop(1, dark ? '#17181f' : '#dfe3ee');
        c.fillStyle = g;
        c.fillRect(x * 16.7, y * 16.7, 17, 17);
      }
  },
  melon: c => {
    fill(
      c,
      glow(c, [
        [0, '#ff8088'],
        [0.3, '#ff5565'],
        [0.74, '#f23a50'],
        [0.83, '#ff8f8f'],
        [0.88, '#f7ffe6'],
        [1, '#cdeeb4'],
      ]),
    );
    c.strokeStyle = 'rgb(255 190 190 / .3)';
    c.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = some(i) * 6.283,
        r = 8 + some(i + 50) * 30,
        l = 3 + some(i + 90) * 6;
      c.lineWidth = 0.5 + some(i + 7) * 0.8;
      c.beginPath();
      c.moveTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
      c.lineTo(50 + Math.cos(a) * (r + l), 50 + Math.sin(a) * (r + l));
      c.stroke();
    }
    flecks(c, 60, 'rgb(180 20 50 / .16)', 0.4, 1.3);
  },
  pizza: c => {
    fill(c, '#d9412a');
    c.fillStyle = '#ffcf52';
    c.beginPath();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * 6.283,
        r = 43.4 + Math.sin(a * 9) * 1.2 + Math.sin(a * 5 + 2) * 1.3;
      c.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    c.fill();
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996,
        r = 40 * Math.sqrt(some(i + 3)),
        x = 50 + Math.cos(a) * r,
        y = 50 + Math.sin(a) * r,
        s = 3 + some(i) * 5;
      dot(
        c,
        x,
        y,
        s,
        glow(
          c,
          [
            [0, i % 3 ? 'rgb(255 236 160 / .8)' : 'rgb(236 140 40 / .55)'],
            [1, 'rgb(255 214 90 / 0)'],
          ],
          x,
          y,
          s,
        ),
      );
    }
    c.strokeStyle = 'rgb(176 92 20 / .5)';
    c.lineWidth = 1.1;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3 + 0.3;
      c.beginPath();
      c.moveTo(50 - Math.cos(a) * 43, 50 - Math.sin(a) * 43);
      c.lineTo(50 + Math.cos(a) * 43, 50 + Math.sin(a) * 43);
      c.stroke();
    }
    flecks(c, 50, 'rgb(70 110 40 / .6)', 0.25, 0.6, 5);
  },
  vinyl: c => {
    fill(c, '#15161d');
    for (let r = 19; r < 49; r += 1.15) {
      c.strokeStyle = `rgb(255 255 255 / ${Math.round(r * 10) % 7 < 1 ? 0.02 : 0.1})`;
      c.lineWidth = 0.42;
      c.beginPath();
      c.arc(50, 50, r, 0, 7);
      c.stroke();
    }
    const g = c.createConicGradient(0.6, 50, 50);
    for (const [k, a] of [
      [0, 0.32],
      [0.07, 0],
      [0.43, 0],
      [0.5, 0.32],
      [0.57, 0],
      [0.93, 0],
      [1, 0.32],
    ] as const)
      g.addColorStop(k, `rgb(255 255 255 / ${a})`);
    dot(c, 50, 50, 49, g);
  },
  galaxy: c => {
    fill(
      c,
      glow(c, [
        [0, '#4a2bd0'],
        [0.5, '#2a178a'],
        [1, '#0f0834'],
      ]),
    );
    c.globalCompositeOperation = 'lighter';
    for (const [x, y, r, color] of [
      [30, 34, 34, '170 50 200'],
      [72, 30, 30, '30 90 220'],
      [70, 70, 34, '200 40 140'],
      [26, 72, 28, '20 120 200'],
    ] as const)
      fill(
        c,
        glow(
          c,
          [
            [0, `rgb(${color} / .55)`],
            [1, `rgb(${color} / 0)`],
          ],
          x,
          y,
          r,
        ),
      );
    for (const way of [0, Math.PI])
      for (let i = 0; i < 260; i++) {
        const t = i / 260,
          a = way + t * 5.4 + 0.4,
          r = 4 + t * 40,
          off = (some(i) - 0.5) * (3 + t * 9),
          x = 50 + Math.cos(a) * (r + off),
          y = 50 + Math.sin(a) * (r + off) * 0.8,
          s = 3.4 - 2.2 * t;
        dot(
          c,
          x,
          y,
          s,
          glow(
            c,
            [
              [0, `rgb(${255 - 90 * t} ${150 + 40 * some(i + 5)} 255 / ${0.3 - 0.2 * t})`],
              [1, 'rgb(120 60 255 / 0)'],
            ],
            x,
            y,
            s,
          ),
        );
      }
    fill(
      c,
      glow(
        c,
        [
          [0, 'rgb(255 250 225 / 1)'],
          [0.35, 'rgb(255 190 230 / .6)'],
          [1, 'rgb(255 120 220 / 0)'],
        ],
        50,
        50,
        15,
      ),
    );
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 150; i++)
      dot(c, some(i) * 100, some(i + 200) * 100, 0.18 + 0.5 * some(i + 400) ** 3, i % 4 ? '#ffffff' : '#9fe6ff');
    for (const [x, y, s] of [
      [22, 24, 3.4],
      [80, 44, 2.6],
      [40, 84, 3],
      [64, 14, 2.2],
    ] as const) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 0.5;
      c.beginPath();
      c.moveTo(x - s, y);
      c.lineTo(x + s, y);
      c.moveTo(x, y - s);
      c.lineTo(x, y + s);
      c.stroke();
      dot(c, x, y, 0.9, '#fff');
    }
  },
  smile: c => {
    fill(
      c,
      glow(
        c,
        [
          [0, '#ffe768'],
          [0.6, '#ffd52e'],
          [1, '#f5a81a'],
        ],
        42,
        36,
        66,
      ),
    );
    c.fillStyle = '#7a1f1f';
    c.beginPath();
    c.moveTo(21, 56);
    c.quadraticCurveTo(50, 65, 79, 56);
    c.bezierCurveTo(74, 88, 26, 88, 21, 56);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(18, 52);
    c.quadraticCurveTo(50, 60, 82, 52);
    c.lineTo(80, 62);
    c.quadraticCurveTo(50, 71, 20, 62);
    c.fill();
    c.fillStyle = '#ff6f7d';
    c.beginPath();
    c.ellipse(50, 83, 17, 9, 0, 0, 7);
    c.fill();
    c.restore();
    c.strokeStyle = '#7a1f1f';
    c.lineWidth = 2.4;
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(50 + s * 31, 55, 4.4, s > 0 ? 3.6 : 4.0, s > 0 ? 5.4 : 5.8);
      c.stroke();
    }
  },
  golden: c => {
    const g = c.createConicGradient(0.5, 50, 50);
    for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, i % 2 ? '#ffe89a' : '#e8a91c');
    fill(c, g);
    for (let r = 6; r < 50; r += 2) {
      c.strokeStyle = 'rgb(140 84 6 / .16)';
      c.lineWidth = 0.6;
      c.beginPath();
      c.arc(50, 50, r, 0, 7);
      c.stroke();
    }
    dot(c, 50, 50, 36, 'rgb(214 140 16 / .35)');
  },
  donut: c => {
    fill(c, '#e8b06a');
    c.fillStyle = '#ff7fbc';
    c.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * 6.283,
        r = 44 + Math.sin(a * 8) * 2.3 + Math.sin(a * 5 + 1) * 1.7;
      c.lineTo(50 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    c.fill();
    c.save();
    c.clip();
    fill(
      c,
      glow(c, [
        [0, '#ff9fcd'],
        [0.55, '#ff86c1'],
        [0.86, '#f765ad'],
        [1, '#e2529a'],
      ]),
    );
    c.strokeStyle = 'rgb(255 255 255 / .5)';
    c.lineCap = 'round';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(50, 50, 36, 3.6, 4.5);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(50, 50, 36, 4.72, 4.86);
    c.stroke();
    c.restore();
  },
  pan: c => {
    fill(
      c,
      glow(
        c,
        [
          [0, '#4a4f5e'],
          [0.7, '#343845'],
          [1, '#20222b'],
        ],
        42,
        38,
        64,
      ),
    );
    for (let r = 8; r < 50; r += 1.8) {
      c.strokeStyle = 'rgb(255 255 255 / .045)';
      c.lineWidth = 0.7;
      c.beginPath();
      c.arc(50, 50, r, 0, 7);
      c.stroke();
    }
    flecks(c, 70, 'rgb(255 255 255 / .1)', 0.2, 0.5, 3);
  },
  cookie: c => {
    fill(
      c,
      glow(c, [
        [0, '#e6b26c'],
        [0.7, '#d99f58'],
        [1, '#b97a38'],
      ]),
    );
    flecks(c, 150, 'rgb(150 92 36 / .25)', 0.4, 1.6);
    flecks(c, 90, 'rgb(255 226 168 / .5)', 0.3, 1.1, 40);
    c.strokeStyle = 'rgb(122 72 26 / .45)';
    c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      let x = 50 + Math.cos(i * 2.4) * 30 * some(i + 2),
        y = 50 + Math.sin(i * 2.4) * 30 * some(i + 2),
        a = some(i) * 6.283;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(x, y);
      for (let j = 0; j < 4; j++) {
        a += (some(i * 7 + j) - 0.5) * 1.6;
        x += Math.cos(a) * 3.6;
        y += Math.sin(a) * 3.6;
        c.lineTo(x, y);
      }
      c.stroke();
    }
  },
  daisy: c => {
    fill(
      c,
      glow(c, [
        [0, '#ffc93c'],
        [0.75, '#ffb81c'],
        [0.82, '#f2f4ee'],
        [1, '#ffffff'],
      ]),
    );
    flecks(c, 240, 'rgb(190 110 0 / .28)', 0.4, 0.9);
    dot(c, 50, 50, 0, '#fff');
  },
  cat: c => {
    fill(
      c,
      glow(c, [
        [0, '#ffc176'],
        [0.55, '#f7a64e'],
        [1, '#e2822c'],
      ]),
    );
    c.fillStyle = '#c96a1e';
    for (const [x, y, w, h, a] of [
      [50, 8, 3.4, 15, 0],
      [39, 10, 3, 12, 0.22],
      [61, 10, 3, 12, -0.22],
      [7, 52, 12, 2.6, 0.1],
      [8, 62, 11, 2.4, -0.12],
      [93, 52, 12, 2.6, -0.1],
      [92, 62, 11, 2.4, 0.12],
    ] as const) {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.beginPath();
      c.ellipse(0, 0, w, h, 0, 0, 7);
      c.fill();
      c.restore();
    }
    dot(c, 50, 66, 17, 'rgb(255 241 217 / .85)');
    for (const s of [-1, 1]) dot(c, 50 + s * 30, 63, 7, 'rgb(255 130 130 / .4)');
    c.strokeStyle = '#5b3a2a';
    c.lineWidth = 1.7;
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(50, 70);
      c.quadraticCurveTo(50 + s * 4, 77, 50 + s * 10, 73);
      c.stroke();
    }
  },
  honey: c => {
    fill(c, '#f2a516');
    const s = 8.6;
    for (let y = -1; y < 9; y++)
      for (let x = -1; x < 8; x++) {
        const X = x * s * 1.732 + (y % 2 ? s * 0.866 : 0),
          Y = y * s * 1.5,
          k = some(x * 13 + y * 7);
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          c.lineTo(X + Math.cos(a) * (s - 0.9), Y + Math.sin(a) * (s - 0.9));
        }
        c.closePath();
        c.fillStyle = glow(
          c,
          k > 0.7
            ? [
                [0, '#d97f0c'],
                [1, '#b8630a'],
              ]
            : [
                [0, '#ffd65c'],
                [0.7, '#ffbe2e'],
                [1, '#f0a01a'],
              ],
          X - 2,
          Y - 2,
          s * 1.3,
        );
        c.fill();
        c.strokeStyle = '#ffe9a6';
        c.lineWidth = 1.1;
        c.stroke();
      }
  },
  bug: c => {
    fill(
      c,
      glow(
        c,
        [
          [0, '#ff5a4d'],
          [0.55, '#e52a33'],
          [1, '#a8121f'],
        ],
        38,
        34,
        72,
      ),
    );
    c.fillStyle = '#23242f';
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(100, 0);
    c.lineTo(100, 12);
    c.quadraticCurveTo(50, 26, 0, 12);
    c.fill();
    c.strokeStyle = 'rgb(255 255 255 / .35)';
    c.lineCap = 'round';
    c.lineWidth = 3.2;
    c.beginPath();
    c.arc(50, 50, 38, 3.5, 4.1);
    c.stroke();
  },
  neon: c => {
    fill(
      c,
      glow(c, [
        [0, '#33205e'],
        [0.6, '#1a1236'],
        [1, '#0c0a1a'],
      ]),
    );
    c.lineWidth = 0.6;
    c.strokeStyle = 'rgb(255 60 190 / .45)';
    for (let i = 0; i <= 10; i++) {
      c.beginPath();
      c.moveTo(i * 10, 0);
      c.lineTo(i * 10, 100);
      c.moveTo(0, i * 10);
      c.lineTo(100, i * 10);
      c.stroke();
    }
    for (const [r, color] of [
      [42.6, '70 230 255'],
      [27, '255 240 80'],
    ] as const)
      for (const [w, a] of [
        [9, 0.12],
        [5.5, 0.2],
        [3, 0.35],
      ] as const) {
        c.strokeStyle = `rgb(${color} / ${r < 30 ? 0 : a})`;
        c.lineWidth = w;
        c.beginPath();
        c.arc(50, 50, r, 0, 7);
        c.stroke();
      }
    fill(
      c,
      glow(
        c,
        [
          [0, 'rgb(255 230 80 / .5)'],
          [1, 'rgb(255 230 80 / 0)'],
        ],
        50,
        50,
        30,
      ),
    );
  },
  dragon: c => {
    fill(c, '#0f4f35');
    const s = 7.4;
    for (let y = 15; y >= -1; y--)
      for (let x = -1; x < 9; x++) {
        const X = x * s * 1.75 + (y % 2 ? s * 0.875 : 0),
          Y = y * s * 0.92,
          k = 0.8 + 0.35 * some(x * 5 + y * 11);
        c.beginPath();
        c.arc(X, Y, s, 0, Math.PI);
        c.lineTo(X, Y - s * 0.7);
        c.closePath();
        c.fillStyle = glow(
          c,
          [
            [0, `rgb(${70 * k} ${200 * k} ${120 * k})`],
            [0.7, `rgb(${34 * k} ${142 * k} ${88 * k})`],
            [1, '#125a3c'],
          ],
          X,
          Y + s * 0.3,
          s,
        );
        c.fill();
        c.strokeStyle = 'rgb(8 50 34 / .8)';
        c.lineWidth = 0.8;
        c.stroke();
      }
  },
  ice: c => {
    fill(c, '#7fd2fb');
    const P = Array.from({ length: 19 }, (_, i) => {
        const n = i < 1 ? 0 : i < 7 ? 1 : 2,
          a = n === 1 ? ((i - 1) * Math.PI) / 3 : ((i - 7) * Math.PI) / 6 + 0.26,
          r = n === 0 ? 0 : n === 1 ? 27 : 62;
        return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] as const;
      }),
      T: number[][] = [];
    for (let i = 0; i < 6; i++) {
      const a = 1 + i,
        b = 1 + ((i + 1) % 6),
        o = 7 + i * 2,
        n = 7 + ((i * 2 + 1) % 12),
        z = 7 + ((i * 2 + 11) % 12);
      T.push([0, a, b], [a, z, o], [a, o, b], [b, o, n]);
    }
    T.forEach((t, i) => {
      const [p, q, r] = t.map(n => P[n]!);
      const k = some(i * 3 + 1);
      c.fillStyle = `rgb(${90 + 130 * k} ${190 + 55 * k} 255)`;
      c.beginPath();
      c.moveTo(...p!);
      c.lineTo(...q!);
      c.lineTo(...r!);
      c.closePath();
      c.fill();
      c.strokeStyle = 'rgb(255 255 255 / .55)';
      c.lineWidth = 0.7;
      c.stroke();
    });
  },
};
/** Light from the top left and a darker edge: the same on every racket, so that no picture looks glued on. */
const shade = (c: Pen) => {
  fill(
    c,
    glow(
      c,
      [
        [0, 'rgb(255 255 255 / .2)'],
        [0.6, 'rgb(255 255 255 / .03)'],
        [1, 'rgb(255 255 255 / 0)'],
      ],
      34,
      28,
      54,
    ),
  );
  fill(
    c,
    glow(
      c,
      [
        [0, 'rgb(20 10 50 / 0)'],
        [0.78, 'rgb(20 10 50 / 0)'],
        [0.94, 'rgb(20 10 50 / .16)'],
        [1, 'rgb(20 10 50 / .4)'],
      ],
      50,
      50,
      50,
    ),
  );
};
const SIZE = 512,
  made = new Map<Design, THREE.CanvasTexture>();
/** Shared by everybody who has this racket: never throw it away. */
export const design = (d: Design) => {
  let t = made.get(d);
  if (!t) {
    t = drawn(SIZE, SIZE, c => {
      c.scale(SIZE / 100, SIZE / 100);
      DRAW[d](c);
      shade(c);
    });
    made.set(d, t);
  }
  return t;
};
