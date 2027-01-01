// Rackets: a real paddle of wood, sponge and rubber, and on top of that what makes one from the locker special: pieces that stand out from
// the rubber, its own rim and its own handle. The middle of the blade is the origin, the hitting side looks along -z, the handle is below.
import * as THREE from 'three';
import { design } from './design.ts';
import type { Design, Look } from './looks.ts';
import { ball, box, cone, cut, merge, paint, pill, ring, shades, tint, toy, tube, turned, vinyl, type V3 } from './shape.ts';

type G = THREE.BufferGeometry;
type Racket = Look['racket'];
/** The rubber, how much higher than wide the blade is, and how far the rubber stands out on both sides. */
const R = 0.117,
  TALL = 1.07,
  OUT = 0.0125;
const point = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r * TALL];

/** The blade seen from the front. foot: it runs down into the handle; otherwise it ends in a straight edge above it, like rubber does. */
function outline(r: number, foot: boolean, n = 34): THREE.Shape {
  const s = new THREE.Shape(),
    open = foot ? 0.5 : 0.62,
    from = -Math.PI / 2 + open,
    to = Math.PI * 1.5 - open;
  if (foot) {
    const [x, y] = point(from, r);
    s.moveTo(-0.016, -0.158);
    s.lineTo(0.016, -0.158);
    s.quadraticCurveTo(0.017, y - 0.014, x, y);
  } else s.moveTo(...point(from, r));
  for (let i = 1; i <= n; i++) s.lineTo(...point(from + ((to - from) * i) / n, r));
  if (foot) {
    const [, y] = point(to, r);
    s.quadraticCurveTo(-0.017, y - 0.014, -0.016, -0.158);
  }
  return s;
}
/** Rubber with soft edges, looking along +z. The picture lies flat over all of it and bends round the edge. */
function pad(r = R - 0.0008): G {
  const g = new THREE.ExtrudeGeometry(outline(r, false), {
    depth: 0.0028,
    bevelEnabled: true,
    bevelSize: 0.0034,
    bevelThickness: 0.0034,
    bevelOffset: -0.0034,
    bevelSegments: 2,
    curveSegments: 6,
  }).translate(0, 0, OUT - 0.0062);
  const p = g.attributes.position!,
    uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / R / 2, 0.5 + p.getY(i) / R / TALL / 2);
  return g;
}
const turn = (g: G) => g.rotateY(Math.PI);
/** The same on both sides. */
const both = (make: (side: number) => G[]): G[] => [...make(0), ...make(1).map(turn)];
const flat = (color: string, x: number, y: number, r: number, thick = 0.003, n = 18, squash = 1) =>
  paint(tube(r * 0.9, r, thick, n), color, [x, y, OUT + thick / 2 - 0.0004], [1, 1, squash], [Math.PI / 2, 0, 0]);
/** A drop or a bead that lies on the rubber. */
const bead = (color: string, x: number, y: number, size: V3, a = 0, w = 10, h = 7) =>
  paint(ball(1, w, h), color, [x, y, OUT], size, [0, 0, a]);
const around = (n: number, from: number, r: number, f: (x: number, y: number, a: number, i: number) => G) =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return f(Math.cos(a) * r, Math.sin(a) * r * TALL, a, i);
  });
/** Something round that runs along the edge of the blade. */
const rim = (color: string, t: number, r = R + 0.004, n = 40, z = 1) =>
  paint(new THREE.TorusGeometry(r, t, 7, n), color, [0, 0, 0], [1, TALL, z]);
const starry = (r: number, k: number, thick: number) => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5,
      q = i % 2 ? r * k : r;
    if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  return cut(s, thick, thick * 0.6);
};
const angle = (x: number, y: number) => Math.atan2(y, x);

interface Kit {
  /** The rim of wood, and what the handle is made of, wrapped with and closed by. */ wood: string;
  grip: string;
  wrap?: string;
  end?: string;
  badge?: string;
  sponge?: string;
  more?: () => G[];
}
/** What everybody plays with, and the rackets of the tour. */
const plain = (r: Racket): Kit => ({ wood: r.wood, grip: r.wood, badge: r.front, end: '#8a5a33' });
const KITS: Record<Design, Kit> = {
  checkers: {
    wood: '#f4f4f1',
    grip: '#23242f',
    wrap: '#ffffff',
    end: '#e2263c',
    badge: '#e2263c',
    more: () => [rim('#e2263c', 0.0058, R + 0.0035)],
  },
  melon: {
    wood: '#2f9e5b',
    grip: '#2f9e5b',
    wrap: '#1d6b3c',
    end: '#7a5230',
    more: () => [
      tint(rim('#36ad64', 0.0125, R + 0.0015, 60), (x, y) => (Math.sin(angle(x, y) * 14 + Math.sin(angle(x, y) * 5)) > 0.25 ? 0.56 : 1)),
      ...both(() => [paint(new THREE.TorusGeometry(R - 0.0125, 0.0048, 6, 40), '#e4f8cf', [0, 0, OUT - 0.002], [1, TALL, 0.8])]),
      ...both(() => [
        ...around(5, 0.5, 0.034, (x, y, a) => bead('#2a1418', x, y, [0.0062, 0.0036, 0.0034], a, 8, 5)),
        ...around(9, 0.2, 0.071, (x, y, a) => bead('#2a1418', x, y, [0.0068, 0.0039, 0.0036], a, 8, 5)),
      ]),
      paint(new THREE.TorusGeometry(0.02, 0.0038, 6, 14, 4.4), '#2f9e5b', [0.026, -0.142, 0], 1, [0, 0.3, 1.2]),
    ],
  },
  pizza: {
    wood: '#c98238',
    grip: '#b9773a',
    wrap: '#e8b878',
    end: '#8a5228',
    more: () => [
      tint(
        paint(new THREE.TorusGeometry(R + 0.001, 0.0155, 9, 46), '#d9923f', [0, 0, 0], [1, TALL, 0.92]),
        (x, y, z) => 0.86 + 0.16 * Math.sin(angle(x, y) * 9) * Math.sin(angle(x, y) * 4 + 1) + (z > 0.008 || z < -0.008 ? 0.1 : 0),
      ),
      ...both(() => [
        ...(
          [
            [-0.036, 0.044],
            [0.03, 0.058],
            [0.061, 0.002],
            [0.012, -0.012],
            [-0.05, -0.02],
            [-0.006, -0.066],
            [0.05, -0.054],
          ] as const
        ).flatMap(([x, y], i) => [
          flat('#c5321f', x, y, 0.0185, 0.0042, 16),
          flat(i % 2 ? '#e2503a' : '#dd4632', x, y, 0.0148, 0.0052, 14),
          bead('#ff9c7f', x - 0.005, y + 0.005, [0.0026, 0.002, 0.0062], 0.6, 7, 5),
        ]),
        ...(
          [
            [-0.008, 0.026, 0.5],
            [0.044, 0.028, 2.1],
            [-0.026, -0.044, 1.2],
            [-0.068, 0.02, 2.7],
            [0.03, -0.034, 0.1],
          ] as const
        ).map(([x, y, a]) => bead('#3f8f3a', x, y, [0.0125, 0.0058, 0.0048], a, 9, 6)),
      ]),
    ],
  },
  vinyl: {
    wood: '#c9ccd6',
    grip: '#20222c',
    wrap: '#c9ccd6',
    end: '#ff5c9a',
    badge: '#ff5c9a',
    sponge: '#17181f',
    more: () =>
      both(() => [
        flat('#ff5c9a', 0, 0, 0.041, 0.003, 30),
        flat('#ffd23e', 0, 0, 0.027, 0.0046, 26),
        flat('#f4f4f1', 0, 0, 0.0065, 0.009, 14),
        paint(ring(0.0345, 0.0012, Math.PI * 2, 26), '#ffd9e8', [0, 0, OUT + 0.0026]),
      ]),
  },
  galaxy: {
    wood: '#6a4be0',
    grip: '#1c1350',
    wrap: '#8fe3ff',
    end: '#ffb3e6',
    badge: '#8fe3ff',
    sponge: '#130b3d',
    more: () => {
      const edge = rim('#ffffff', 0.0072, R + 0.003, 48),
        c = edge.attributes.color!,
        p = edge.attributes.position!,
        col = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        col.setHSL(0.72 + 0.16 * Math.sin(angle(p.getX(i), p.getY(i)) * 2), 0.85, 0.66);
        c.setXYZ(i, col.r, col.g, col.b);
      }
      return [
        edge,
        ...both(() => [
          paint(ball(0.021, 18, 12), '#ff9ad5', [0.056, -0.05, OUT + 0.001], [1, 1, 0.55]),
          bead('#ffd0ec', 0.05, -0.043, [0.009, 0.006, 0.0118], 0.6),
          paint(new THREE.TorusGeometry(0.031, 0.0026, 5, 28), '#8fe3ff', [0.056, -0.05, OUT + 0.003], [1, 0.34, 0.5], [0.1, 0, 0.42]),
          paint(ball(0.0105, 12, 8), '#7fd8ff', [-0.064, 0.058, OUT], [1, 1, 0.6]),
          paint(starry(0.0135, 0.46, 0.002), '#fff2b0', [-0.054, -0.058, OUT], 1, [0, 0, 0.3]),
          paint(starry(0.009, 0.46, 0.002), '#ffffff', [0.034, 0.074, OUT], 1, [0, 0, -0.2]),
        ]),
      ];
    },
  },
  smile: {
    wood: '#f09a12',
    grip: '#ffd23e',
    wrap: '#f09a12',
    end: '#f09a12',
    badge: '#7a1f1f',
    more: () => [
      rim('#ffb71f', 0.0098, R + 0.0015),
      ...both(() => [
        ...[-1, 1].flatMap(s => [
          bead('#2c1c0c', s * 0.036, 0.026, [0.0132, 0.0225, 0.0068], 0, 16, 10),
          bead('#ffffff', s * 0.036 + 0.0045, 0.035, [0.0046, 0.0062, 0.0088], 0, 8, 6),
          bead('#ff9a5c', s * 0.075, -0.006, [0.0145, 0.0095, 0.0026], 0, 12, 6),
        ]),
      ]),
    ],
  },
  golden: {
    wood: '#ffc928',
    grip: '#ffc928',
    wrap: '#fff1b0',
    end: '#e2263c',
    badge: '#e2263c',
    sponge: '#e59a12',
    more: () => [
      rim('#ffd75e', 0.0088, R + 0.003, 48),
      ...around(18, 0.1, R + 0.0055, (x, y) => paint(ball(0.0072, 9, 7), '#fff0b0', [x, y, 0])),
      ...both(() => [
        paint(starry(0.05, 0.47, 0.0044), '#fff3c0', [0, 0.004, OUT - 0.001]),
        paint(starry(0.03, 0.47, 0.003), '#ffc93c', [0, 0.004, OUT + 0.0052]),
        paint(new THREE.TorusGeometry(0.083, 0.0026, 6, 40), '#fff0b0', [0, 0, OUT], [1, TALL, 1]),
      ]),
    ],
  },
  donut: {
    wood: '#d99a54',
    grip: '#d99a54',
    wrap: '#ff8fc4',
    end: '#8a5228',
    more: () => [
      tint(
        paint(new THREE.TorusGeometry(R - 0.001, 0.0165, 9, 44), '#e2a45e', [0, 0, 0], [1, TALL, 0.88]),
        (x, y, z) => 1 - 0.12 * Math.abs(Math.sin(angle(x, y) * 3 + 1)) + (Math.abs(z) < 0.004 ? 0.12 : 0),
      ),
      ...both(() => [
        paint(new THREE.TorusGeometry(0.027, 0.0068, 8, 26), '#ff9fcd', [0, 0, OUT - 0.0004], [1, TALL, 0.7]),
        flat('#8a5228', 0, 0, 0.0235, 0.0012, 22, TALL),
        ...Array.from({ length: 24 }, (_, i) => {
          const a = i * 2.39996,
            r = 0.041 + 0.05 * ((i * 0.618) % 1);
          return paint(
            new THREE.CapsuleGeometry(0.0026, 0.0088, 2, 6),
            ['#ffffff', '#ffe14d', '#5fd0ff', '#8d5bff', '#6fe08a'][i % 5]!,
            [Math.cos(a) * r, Math.sin(a) * r, OUT + 0.0006],
            1,
            [0, 0, i * 1.9],
          );
        }),
      ]),
    ],
  },
  pan: {
    wood: '#3b3f4c',
    grip: '#24262f',
    wrap: '#c2433a',
    end: '#c9ccd6',
    sponge: '#2b2e38',
    more: () => [
      tint(
        paint(new THREE.TorusGeometry(R + 0.001, 0.0092, 8, 46), '#565b6b', [0, 0, 0], [1, TALL, 1.9]),
        (_x, y, z) => 0.8 + 1.6 * Math.max(0, y) + Math.abs(z) * 8,
      ),
      ...both(() => [
        ...(
          [
            [0, 0, 0.052],
            [0.034, 0.02, 0.036],
            [-0.036, 0.012, 0.034],
            [-0.012, -0.034, 0.036],
            [0.026, -0.03, 0.03],
            [0.006, 0.038, 0.032],
          ] as const
        ).map(([x, y, r]) => bead('#fffdf6', x, y, [r, r * 0.94, 0.0052], 0, 16, 6)),
        bead('#ffb81c', 0.004, 0.004, [0.0235, 0.0235, 0.0165], 0, 18, 12),
        bead('#fff0bd', -0.004, 0.013, [0.0062, 0.0042, 0.0162], 0.6, 8, 6),
      ]),
      ...[-0.128, -0.146].map(y => paint(ball(0.0052, 8, 6), '#c9ccd6', [0, y, -0.0135], [1, 1, 0.7])),
    ],
  },
  cookie: {
    wood: '#a5682f',
    grip: '#a5682f',
    wrap: '#f4e2c0',
    end: '#4a2a1a',
    more: () => [
      tint(
        paint(new THREE.TorusGeometry(R, 0.0112, 8, 48), '#c98a45', [0, 0, 0], [1, TALL, 1]),
        (x, y) => 0.92 + 0.12 * Math.sin(angle(x, y) * 13) * Math.sin(angle(x, y) * 5),
      ),
      ...both(() =>
        (
          [
            [-0.05, 0.055, 0.013],
            [0.01, 0.07, 0.011],
            [0.058, 0.044, 0.014],
            [-0.012, 0.028, 0.0145],
            [0.032, 0.008, 0.011],
            [-0.07, 0.004, 0.012],
            [0.078, -0.012, 0.011],
            [-0.032, -0.024, 0.0125],
            [0.008, -0.044, 0.0145],
            [0.05, -0.052, 0.012],
            [-0.058, -0.056, 0.0115],
            [-0.014, -0.082, 0.01],
          ] as const
        ).flatMap(([x, y, r], i) => [
          paint(new THREE.IcosahedronGeometry(r, 1), '#4b2918', [x, y, OUT - 0.001], [1, 0.86, 0.62], [0, 0, i]),
          bead('#8a573a', x - r * 0.3, y + r * 0.35, [r * 0.24, r * 0.16, r * 0.62], 0.6, 6, 5),
        ]),
      ),
    ],
  },
  daisy: {
    wood: '#ffd23e',
    grip: '#4faa4c',
    wrap: '#8fd66f',
    end: '#2f7d3a',
    more: () => [
      ...around(13, 0.12, R + 0.004, (x, y, a, i) =>
        tint(
          paint(ball(1, 10, 6), '#ffffff', [x, y, i % 2 ? 0.003 : -0.003], [0.035, 0.0265, 0.0105], [0, 0, a]),
          (px, py) => 0.84 + 0.16 * Math.min(1, Math.max(0, (Math.hypot(px, py) - 0.1) / 0.04)),
        ),
      ),
      ...both(() => [
        paint(new THREE.TorusGeometry(R - 0.024, 0.0052, 6, 36), '#f2a516', [0, 0, OUT - 0.001], [1, TALL, 0.7]),
        ...Array.from({ length: 26 }, (_, i) => {
          const a = i * 2.39996,
            r = 0.083 * Math.sqrt((i + 0.6) / 26);
          return bead(i % 3 ? '#f7b52a' : '#e08f10', Math.cos(a) * r, Math.sin(a) * r, [0.0066, 0.0066, 0.004], 0, 6, 4);
        }),
      ]),
      paint(ball(1, 12, 8), '#6cc258', [0.034, -0.156, 0], [0.027, 0.0115, 0.0055], [0, 0, 0.6]),
    ],
  },
  cat: {
    wood: '#e8862e',
    grip: '#f0a04a',
    wrap: '#fff1d9',
    end: '#ff8fa8',
    badge: '#ff8fa8',
    more: () => [
      rim('#ef9640', 0.0102, R + 0.0015),
      ...[-1, 1].flatMap(s => [
        paint(cone(0.041, 0.068, 4), '#ef9640', [s * 0.071, 0.126, 0], [1, 1, 0.36], [0, 0, -s * 0.46]),
        ...both(() => [paint(cone(0.025, 0.044, 4), '#ffb6c4', [s * 0.07, 0.122, 0.006], [1, 1, 0.34], [0, 0, -s * 0.46])]),
      ]),
      ...both(() => [
        ...[-1, 1].flatMap(s => [
          bead('#2c1c1c', s * 0.044, 0.018, [0.0125, 0.0175, 0.0062], 0, 14, 9),
          bead('#ffffff', s * 0.044 + 0.004, 0.025, [0.0042, 0.0054, 0.0082], 0, 7, 5),
          ...[-1, 0, 1].map(k =>
            paint(box(0.04, 0.0024, 0.0022, 0, 1), '#5b3a2a', [s * 0.078, -0.022 + k * 0.012, OUT + 0.0034], 1, [0, 0, s * k * 0.2]),
          ),
        ]),
        bead('#fff1d9', -0.0155, -0.03, [0.021, 0.0175, 0.0066], 0, 14, 8),
        bead('#fff1d9', 0.0155, -0.03, [0.021, 0.0175, 0.0066], 0, 14, 8),
        bead('#ff7f98', 0, -0.0175, [0.0095, 0.0068, 0.0098], 0, 12, 8),
      ]),
    ],
  },
  honey: {
    wood: '#e59a12',
    grip: '#7a4a22',
    wrap: '#ffc93c',
    end: '#ffc93c',
    sponge: '#fff0b0',
    more: () => [
      rim('#ffc93c', 0.0085, R + 0.003),
      ...(
        [
          [0, -0.1185, 0.012],
          [0.036, -0.108, 0.0085],
          [-0.044, -0.1035, 0.0098],
        ] as const
      ).map(([x, y, r]) => paint(ball(1, 10, 8), '#ffb81c', [x, y - 0.007, 0], [r, r * 1.9, r])),
      ...both(() => [
        bead('#ffcf2e', 0.03, 0.034, [0.0225, 0.0158, 0.013], 0.5, 16, 10),
        ...[-0.006, 0.0065].map(k =>
          paint(
            new THREE.TorusGeometry(0.0146, 0.0026, 6, 18),
            '#2c1c0c',
            [0.03 + Math.cos(0.5) * k, 0.034 + Math.sin(0.5) * k, OUT],
            [1, 1, 1],
            [0, Math.PI / 2 - 0.02, 0.5],
          ),
        ),
        bead('#2c1c0c', 0.0515, 0.0458, [0.0082, 0.0082, 0.0088], 0, 10, 7),
        ...[0.9, 1.7].map(a =>
          bead('#e6f6ff', 0.026 + Math.cos(a) * 0.019, 0.046 + Math.sin(a) * 0.017, [0.0165, 0.0088, 0.0082], a, 12, 7),
        ),
      ]),
    ],
  },
  bug: {
    wood: '#23242f',
    grip: '#23242f',
    wrap: '#e2263c',
    end: '#e2263c',
    more: () => [
      rim('#23242f', 0.0088, R + 0.002),
      paint(ball(1, 22, 12), '#23242f', [0, 0.121, 0], [0.056, 0.034, 0.0215]),
      ...[-1, 1].flatMap(s => [
        paint(ball(0.0125, 12, 8), '#ffffff', [s * 0.027, 0.131, -0.0145], [1, 1, 0.72]),
        paint(ball(0.0062, 8, 6), '#20222b', [s * 0.026, 0.132, -0.0228], [1, 1, 0.5]),
        paint(ball(0.0125, 12, 8), '#ffffff', [s * 0.027, 0.131, 0.0145], [1, 1, 0.72]),
        paint(ball(0.0062, 8, 6), '#20222b', [s * 0.026, 0.132, 0.0228], [1, 1, 0.5]),
        paint(pill(0.0032, 0.028, 6), '#23242f', [s * 0.028, 0.162, 0], 1, [0, 0, -s * 0.5]),
        paint(ball(0.0078, 9, 7), '#e2263c', [s * 0.037, 0.179, 0]),
      ]),
      ...both(() => [
        paint(box(0.0036, 0.176, 0.003, 0.001, 1), '#23242f', [0, -0.004, OUT]),
        ...(
          [
            [0.046, 0.05, 0.017],
            [0.062, -0.002, 0.0145],
            [0.034, -0.05, 0.0165],
          ] as const
        ).flatMap(([x, y, r]) => [flat('#23242f', x, y, r, 0.0032, 18), flat('#23242f', -x, y, r, 0.0032, 18)]),
      ]),
    ],
  },
  neon: {
    wood: '#ff2fa0',
    grip: '#14121f',
    wrap: '#25e6ff',
    end: '#ff2fa0',
    badge: '#25e6ff',
    sponge: '#25e6ff',
    more: () => [
      rim('#ff4db2', 0.0062, R + 0.005, 48),
      ...both(() => [
        paint(new THREE.TorusGeometry(0.094, 0.0024, 6, 44), '#7df2ff', [0, 0, OUT], [1, TALL, 1]),
        ...[
          [0.012, 0.062],
          [0.012, 0.008],
          [-0.034, 0.012],
          [-0.01, -0.066],
          [-0.01, -0.01],
          [0.036, -0.012],
        ].map((p, i, l) => {
          const q = l[(i + 1) % l.length]!,
            x = (p[0]! + q[0]!) / 2,
            y = (p[1]! + q[1]!) / 2,
            d = Math.hypot(q[0]! - p[0]!, q[1]! - p[1]!);
          return paint(new THREE.CapsuleGeometry(0.0036, d, 2, 7), '#fff04d', [x, y, OUT + 0.001], 1, [
            0,
            0,
            Math.atan2(q[1]! - p[1]!, q[0]! - p[0]!) - Math.PI / 2,
          ]);
        }),
      ]),
    ],
  },
  dragon: {
    wood: '#1c6e4a',
    grip: '#8a2a2a',
    wrap: '#ffc93c',
    end: '#ffc93c',
    badge: '#ffc93c',
    more: () => [
      rim('#23895b', 0.0098, R + 0.002),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI / 2 + (i - 4) * 0.36,
          r = R + 0.017,
          k = 1 - Math.abs(i - 4) * 0.09;
        return paint(
          cone(0.0145 * k, 0.04 * k, 7),
          i % 2 ? '#ffb02e' : '#ffd23e',
          [Math.cos(a) * r, Math.sin(a) * r * TALL, 0],
          [1, 1, 0.62],
          [0, 0, a - Math.PI / 2],
        );
      }),
      ...both(() => [
        paint(new THREE.TorusGeometry(0.0415, 0.0062, 7, 30), '#14563a', [0, 0, OUT - 0.0005], [1.16, 0.84, 1]),
        bead('#ffd23e', 0, 0, [0.0405, 0.0285, 0.0092], 0, 24, 12),
        bead('#ff8c1a', 0, 0, [0.0215, 0.0242, 0.0102], 0, 18, 10),
        bead('#1a0f0a', 0, 0, [0.0058, 0.0232, 0.0116], 0, 12, 9),
        bead('#ffffff', 0.0115, 0.0118, [0.0052, 0.0042, 0.0112], 0, 8, 6),
      ]),
    ],
  },
  ice: {
    wood: '#d8f4ff',
    grip: '#4aa8e8',
    wrap: '#ffffff',
    end: '#d8f4ff',
    badge: '#ffffff',
    sponge: '#ffffff',
    more: () => [
      tint(rim('#e6f9ff', 0.0082, R + 0.002, 30), (x, y) => 0.86 + 0.14 * Math.sin(angle(x, y) * 15)),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI / 2 + (i - 4) * 0.42,
          k = i % 2 ? 0.7 : 1,
          r = R + 0.004 + 0.016 * k;
        return paint(
          new THREE.OctahedronGeometry(0.0155 * k),
          i % 3 ? '#a8e4ff' : '#ffffff',
          [Math.cos(a) * r, Math.sin(a) * r * TALL, 0],
          [0.72, 1.7, 0.72],
          [0, 0, a - Math.PI / 2],
        );
      }),
      ...both(() => [
        ...Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3 + Math.PI / 2;
          return paint(
            new THREE.CapsuleGeometry(0.0032, 0.062, 2, 6),
            '#ffffff',
            [Math.cos(a) * 0.036, Math.sin(a) * 0.036, OUT + 0.0008],
            1,
            [0, 0, a - Math.PI / 2],
          );
        }),
        ...Array.from({ length: 12 }, (_, i) => {
          const a = (Math.floor(i / 2) * Math.PI) / 3 + Math.PI / 2,
            s = i % 2 ? 1 : -1,
            b = a + s * 0.85;
          return paint(
            new THREE.CapsuleGeometry(0.0026, 0.0165, 2, 6),
            '#ffffff',
            [Math.cos(a) * 0.05 + Math.cos(b) * 0.0105, Math.sin(a) * 0.05 + Math.sin(b) * 0.0105, OUT + 0.0008],
            1,
            [0, 0, b - Math.PI / 2],
          );
        }),
        paint(new THREE.OctahedronGeometry(0.0125), '#8fdcff', [0, 0, OUT], [1, 1, 0.6]),
      ]),
    ],
  },
};

/** All the pieces of a racket that are only painted, and the two rubbers with a picture, if it has one. */
function build(r: Racket): { parts: G[]; pads: G | null } {
  const k = r.design ? KITS[r.design] : plain(r),
    shade = new THREE.Color(k.wood).multiplyScalar(0.62).getStyle(),
    parts: G[] = [];
  // Three layers of wood, the middle one darker, and the sponge below the rubber.
  const ply = (size: number, depth: number, color: string) =>
    paint(new THREE.ExtrudeGeometry(outline(size, true), { depth, bevelEnabled: false, curveSegments: 5 }), color, [0, 0, -depth / 2]);
  parts.push(shades(ply(R + 0.0045, 0.0078, k.wood), true), ply(R + 0.0049, 0.0022, shade));
  parts.push(
    ...both(() => [
      paint(
        new THREE.ExtrudeGeometry(outline(R - 0.0002, false, 30), { depth: 0.0026, bevelEnabled: false }),
        k.sponge ?? '#f6e6b8',
        [0, 0, 0.0038],
      ),
    ]),
  );
  if (!r.design) {
    const front = pad(),
      back = pad();
    parts.push(paint(turn(front), r.front), paint(back, r.back));
  }
  // The handle: round, a little wider at its end, a darker line along both sides, or something wound around it.
  parts.push(
    tint(
      paint(
        turned(
          [
            [0.0128, -0.122],
            [0.0148, -0.14],
            [0.0148, -0.17],
            [0.015, -0.2],
            [0.0182, -0.24],
            [0.0176, -0.2475],
            [0.0008, -0.2485],
          ],
          16,
        ),
        k.grip,
        [0, 0, 0],
        [1.16, 1, 0.94],
      ),
      (x, y, z) => (!k.wrap && Math.abs(z) < 0.0035 && Math.abs(x) > 0.01 ? 0.62 : 0.94 + 0.06 * Math.sin(y * 90 + x * 160)),
    ),
  );
  if (k.wrap)
    for (let i = 0; i < 6; i++)
      parts.push(
        paint(
          new THREE.TorusGeometry(0.0142 + (i > 3 ? (i - 3) * 0.0009 : 0), 0.0019, 5, 16),
          k.wrap,
          [0, -0.145 - i * 0.0165, 0],
          [1.16, 0.94, 2.6],
          [Math.PI / 2 + 0.24, 0, 0],
        ),
      );
  parts.push(paint(tube(0.0186, 0.0172, 0.0085, 16), k.end ?? shade, [0, -0.2475, 0], [1.16, 1, 0.94]));
  if (k.badge) parts.push(...both(() => [paint(ball(1, 12, 8), k.badge!, [0, -0.1375, 0.0128], [0.0082, 0.0082, 0.0032])]));
  if (k.more) parts.push(...k.more());
  return { parts, pads: r.design ? merge([turn(pad()), pad()]) : null };
}

/** How warm the racket glows while the thumb is held is up to its owner (`emissiveIntensity` of both materials). */
export interface Bat {
  root: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
}
export function bat(r: Racket): Bat {
  const root = new THREE.Group(),
    gold = r.design === 'golden',
    glow = { emissive: new THREE.Color('#ffb02e'), emissiveIntensity: 0 },
    { parts, pads } = build(r);
  const rubber = vinyl({ roughness: gold ? 0.26 : 0.5, metalness: gold ? 0.5 : 0, rim: 0.2, ...glow }),
    mats = [rubber];
  root.add(toy(parts, rubber, { lean: true }));
  if (pads) {
    const m = vinyl({
        map: design(r.design!),
        vertexColors: false,
        roughness: gold ? 0.28 : r.design === 'ice' || r.design === 'donut' || r.design === 'vinyl' ? 0.3 : 0.5,
        metalness: gold ? 0.5 : 0,
        rim: 0.2,
        ...glow,
      }),
      pic = new THREE.Mesh(pads, m);
    pic.receiveShadow = true;
    mats.push(m);
    root.add(pic);
  }
  return { root, mats };
}
