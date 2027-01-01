// Animals that stand behind their player and cheer. Each one is a single mesh whose points are laid out anew for every picture, like the
// limbs of the players: one draw call, one shader, and every part of it can move. They look along -z, and the floor is at 0.
import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import { ball, cone, merge, paint, ring, tube, vinyl, type V3 } from './shape.ts';

export const PETS = ['none', 'cat', 'dog', 'bunny', 'ferret', 'parrot', 'bee', 'hummingbird', 'crab', 'frog'] as const;
export type PetId = Exclude<(typeof PETS)[number], 'none'>;
export type PetAct = 'none' | 'joy' | 'sad' | 'love' | 'eat' | 'hop';

/** What can move on its own, and what it hangs from. Parents come first. */
const BONES = ['body', 'head', 'eyes', 'earL', 'earR', 'tail', 'tip', 'fl', 'fr', 'bl', 'br', 'wl', 'wr'] as const;
type Bone = (typeof BONES)[number];
const PARENT: Partial<Record<Bone, Bone>> = {
  head: 'body',
  eyes: 'head',
  earL: 'head',
  earR: 'head',
  tail: 'body',
  tip: 'tail',
  fl: 'body',
  fr: 'body',
  bl: 'body',
  br: 'body',
  wl: 'body',
  wr: 'body',
};
interface Plan {
  parts: [Bone, THREE.BufferGeometry[]][];
  at: Partial<Record<Bone, V3>>;
  /** Height it flies at. 0: it walks. */
  fly: number;
  /** Beats of the wings in a second. */
  beat: number;
  /** It hops instead of running. */
  hops?: boolean;
  size: number;
  /** How high those who fly are while they eat. */
  dine?: number;
  food: THREE.BufferGeometry[];
  high: number;
}

const b = (c: string, at: V3, s: V3, w = 8, h = 6, turn: V3 = [0, 0, 0]) => paint(ball(1, w, h), c, at, s, turn);
const rod = (c: string, r: number, len: number, at: V3, turn: V3 = [0, 0, 0], n = 7) =>
  paint(new THREE.CapsuleGeometry(r, len, 3, n), c, at, 1, turn);
/** Two big shiny eyes. */
const eyes = (x: number, y: number, z: number, r: number, c = '#22191c', round = 1.15) =>
  [-1, 1].flatMap(s => [
    b(c, [s * x, y, z], [r, r * round, r * 0.6], 8, 6),
    b('#ffffff', [s * x - r * 0.3, y + r * 0.42, z - r * 0.5], [r * 0.34, r * 0.34, r * 0.2], 5, 4),
  ]);
const cheeks = (x: number, y: number, z: number, c = '#ff9d9d') => [-1, 1].map(s => b(c, [s * x, y, z], [0.022, 0.015, 0.012], 6, 4));
/** Four short legs with paws. */
const legs = (c: string, paw: string, x: number, front: number, back: number, high: number, r = 0.038): [Bone, THREE.BufferGeometry[]][] =>
  (
    [
      ['fl', -1, front],
      ['fr', 1, front],
      ['bl', -1, back],
      ['br', 1, back],
    ] as const
  ).map(([n, s, z]) => [
    n,
    [b(c, [s * x, high * 0.6, z], [r, high * 0.62, r * 1.1], 7, 6), b(paw, [s * x, 0.026, z - 0.016], [r * 1.12, 0.027, r * 1.5], 7, 5)],
  ]);
const hinges = (x: number, front: number, back: number, high: number): Partial<Record<Bone, V3>> => ({
  fl: [-x, high, front],
  fr: [x, high, front],
  bl: [-x, high, back],
  br: [x, high, back],
});
/** A flower on a stem, for those who fly. */
const flower = (c: string, high: number): THREE.BufferGeometry[] => [
  paint(tube(0.011, 0.014, high, 6), '#3f9a4e', [0, high / 2, 0]),
  b('#4fb35f', [0.05, high * 0.4, 0], [0.05, 0.012, 0.025], 7, 4, [0, 0, 0.5]),
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return b(c, [Math.sin(a) * 0.055, high + 0.005, Math.cos(a) * 0.055], [0.04, 0.014, 0.04], 7, 4);
  }),
  b('#ffd23e', [0, high + 0.012, 0], [0.032, 0.02, 0.032], 8, 5),
];

const PLANS: Record<PetId, () => Plan> = {
  cat: () => {
    const fur = '#f0913a',
      dark = '#c9661c',
      cream = '#fff0dc';
    return {
      fly: 0,
      beat: 0,
      size: 1.2,
      high: 0.56,
      at: {
        body: [0, 0.14, 0.06],
        head: [0, 0.27, -0.06],
        eyes: [0, 0.372, -0.22],
        earL: [-0.085, 0.44, -0.09],
        earR: [0.085, 0.44, -0.09],
        tail: [0, 0.24, 0.21],
        tip: [0, 0.37, 0.29],
        ...hinges(0.068, -0.03, 0.15, 0.13),
      },
      parts: [
        [
          'body',
          [
            b(fur, [0, 0.2, 0.06], [0.12, 0.108, 0.168], 13, 9),
            b(cream, [0, 0.19, -0.065], [0.085, 0.085, 0.06], 9, 6),
            ...[0, 1, 2].map(i => b(dark, [0, 0.287 - i * 0.005, 0.02 + i * 0.065], [0.075, 0.026, 0.018], 7, 4)),
          ],
        ],
        [
          'head',
          [
            b(fur, [0, 0.36, -0.1], [0.152, 0.132, 0.132], 14, 10),
            b(cream, [-0.03, 0.32, -0.212], [0.043, 0.035, 0.033], 8, 6),
            b(cream, [0.03, 0.32, -0.212], [0.043, 0.035, 0.033], 8, 6),
            b('#ff8fa0', [0, 0.345, -0.243], [0.016, 0.012, 0.012], 6, 4),
            ...[-1, 0, 1].map(i => b(dark, [i * 0.036, 0.474 - Math.abs(i) * 0.006, -0.132], [0.0115, 0.026, 0.05], 6, 4, [0.35, 0, 0])),
            ...cheeks(0.105, 0.33, -0.19),
          ],
        ],
        ['eyes', eyes(0.066, 0.376, -0.218, 0.028)],
        ...(
          [
            ['earL', -1],
            ['earR', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            paint(cone(0.052, 0.1, 7), fur, [s * 0.092, 0.483, -0.085], [1, 1, 0.6], [0, 0, -s * 0.24]),
            paint(cone(0.032, 0.07, 6), '#ffb0ae', [s * 0.09, 0.475, -0.106], [1, 1, 0.5], [0, 0, -s * 0.24]),
          ],
        ]),
        ['tail', [rod(fur, 0.026, 0.12, [0, 0.302, 0.254], [0.6, 0, 0])]],
        ['tip', [rod(fur, 0.026, 0.09, [0, 0.43, 0.292], [-0.1, 0, 0]), b(cream, [0, 0.497, 0.287], [0.029, 0.034, 0.029], 7, 5)]],
        ...legs(fur, cream, 0.068, -0.03, 0.15, 0.13),
      ],
      food: [
        b('#5ab4e6', [0, 0.035, 0], [0.085, 0.034, 0.045], 10, 7),
        paint(cone(0.045, 0.06, 5), '#3f93c9', [0.1, 0.035, 0], [1, 1, 0.5], [0, 0, Math.PI / 2]),
        b('#ffffff', [-0.055, 0.052, -0.03], [0.011, 0.011, 0.008], 5, 4),
        b('#dff3ff', [-0.01, 0.022, -0.02], [0.06, 0.018, 0.03], 7, 4),
      ],
    };
  },
  dog: () => {
    const fur = '#e9b36a',
      ear = '#9a5b30',
      cream = '#fff3e0';
    return {
      fly: 0,
      beat: 0,
      size: 1.28,
      high: 0.52,
      at: {
        body: [0, 0.15, 0.06],
        head: [0, 0.28, -0.06],
        eyes: [0, 0.385, -0.21],
        earL: [-0.13, 0.44, -0.08],
        earR: [0.13, 0.44, -0.08],
        tail: [0, 0.26, 0.21],
        tip: [0, 0.33, 0.27],
        ...hinges(0.074, -0.03, 0.15, 0.14),
      },
      parts: [
        [
          'body',
          [
            b(fur, [0, 0.212, 0.06], [0.128, 0.114, 0.17], 13, 9),
            b(cream, [0, 0.2, -0.07], [0.09, 0.09, 0.06], 9, 6),
            paint(ring(0.088, 0.017, Math.PI * 2, 14), '#e2403c', [0, 0.27, -0.065], [1, 1, 1], [Math.PI / 2 - 0.5, 0, 0]),
            b('#ffd23e', [0, 0.232, -0.156], [0.02, 0.022, 0.01], 7, 4),
          ],
        ],
        [
          'head',
          [
            b(fur, [0, 0.37, -0.1], [0.146, 0.132, 0.13], 14, 10),
            b(cream, [0, 0.325, -0.216], [0.066, 0.048, 0.062], 10, 7),
            b('#2a2024', [0, 0.354, -0.272], [0.025, 0.018, 0.016], 7, 5),
            b('#ff7f93', [0, 0.279, -0.246], [0.022, 0.028, 0.009], 7, 5, [0.25, 0, 0]),
            b(ear, [0.068, 0.4, -0.172], [0.05, 0.052, 0.046], 9, 6),
            b(cream, [0, 0.45, -0.17], [0.018, 0.06, 0.04], 6, 5, [0.5, 0, 0]),
          ],
        ],
        ['eyes', eyes(0.062, 0.386, -0.216, 0.025)],
        ...(
          [
            ['earL', -1],
            ['earR', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [b(ear, [s * 0.152, 0.365, -0.075], [0.03, 0.094, 0.053], 8, 7, [0, 0, s * 0.2])],
        ]),
        ['tail', [rod(fur, 0.027, 0.07, [0, 0.3, 0.24], [0.6, 0, 0])]],
        ['tip', [b(cream, [0, 0.365, 0.283], [0.031, 0.05, 0.031], 7, 6, [0.3, 0, 0])]],
        ...legs(fur, cream, 0.074, -0.03, 0.15, 0.14, 0.041),
      ],
      food: [
        rod('#fff6e6', 0.02, 0.1, [0, 0.03, 0], [0, 0, Math.PI / 2]),
        ...[-1, 1].flatMap(s => [-1, 1].map(t => b('#fff6e6', [s * 0.072, 0.032, t * 0.018], [0.025, 0.025, 0.022], 7, 5))),
      ],
    };
  },
  bunny: () => {
    const fur = '#f6f0ec',
      pink = '#ffb3c4',
      grey = '#dcd2cf';
    return {
      fly: 0,
      beat: 0,
      size: 1.12,
      high: 0.68,
      hops: true,
      at: {
        body: [0, 0.1, 0.08],
        head: [0, 0.25, -0.04],
        eyes: [0, 0.345, -0.18],
        earL: [-0.05, 0.44, -0.06],
        earR: [0.05, 0.44, -0.06],
        tail: [0, 0.16, 0.2],
        tip: [0, 0.16, 0.2],
        ...hinges(0.06, -0.05, 0.12, 0.11),
      },
      parts: [
        ['body', [b(fur, [0, 0.175, 0.07], [0.125, 0.125, 0.145], 13, 9), b('#ffffff', [0, 0.17, -0.04], [0.085, 0.09, 0.055], 9, 6)]],
        [
          'head',
          [
            b(fur, [0, 0.335, -0.075], [0.138, 0.125, 0.125], 14, 10),
            b('#ffffff', [-0.026, 0.297, -0.183], [0.037, 0.031, 0.03], 8, 6),
            b('#ffffff', [0.026, 0.297, -0.183], [0.037, 0.031, 0.03], 8, 6),
            b('#ff86a2', [0, 0.322, -0.209], [0.015, 0.011, 0.011], 6, 4),
            b('#ffffff', [0, 0.27, -0.192], [0.016, 0.019, 0.008], 6, 4),
            ...cheeks(0.097, 0.307, -0.158, pink),
          ],
        ],
        ['eyes', eyes(0.065, 0.352, -0.184, 0.027, '#3a2028')],
        ...(
          [
            ['earL', -1],
            ['earR', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(fur, [s * 0.06, 0.55, -0.055], [0.036, 0.13, 0.024], 9, 8, [0, 0, -s * 0.12]),
            b(pink, [s * 0.06, 0.548, -0.073], [0.02, 0.1, 0.012], 7, 6, [0, 0, -s * 0.12]),
          ],
        ]),
        ['tail', [b('#ffffff', [0, 0.17, 0.222], [0.052, 0.052, 0.048], 9, 7)]],
        ['fl', [b(fur, [-0.06, 0.05, -0.065], [0.034, 0.055, 0.04], 7, 5)]],
        ['fr', [b(fur, [0.06, 0.05, -0.065], [0.034, 0.055, 0.04], 7, 5)]],
        ['bl', [b(fur, [-0.09, 0.09, 0.1], [0.05, 0.075, 0.08], 8, 6), b(grey, [-0.095, 0.026, 0.05], [0.037, 0.026, 0.085], 8, 5)]],
        ['br', [b(fur, [0.09, 0.09, 0.1], [0.05, 0.075, 0.08], 8, 6), b(grey, [0.095, 0.026, 0.05], [0.037, 0.026, 0.085], 8, 5)]],
      ],
      food: [
        paint(cone(0.034, 0.16, 9), '#ff8a2e', [0.01, 0.036, 0], [1, 1, 1], [0, 0, Math.PI / 2]),
        ...[-1, 0, 1].map(i =>
          b('#4fb35f', [-0.1, 0.045 + Math.abs(i) * 0.004, i * 0.022], [0.045, 0.011, 0.013], 6, 4, [0, i * 0.5, -0.25]),
        ),
      ],
    };
  },
  ferret: () => {
    const fur = '#b8895c',
      dark = '#6a4630',
      cream = '#fbeeda';
    return {
      fly: 0,
      beat: 0,
      size: 1.3,
      high: 0.42,
      at: {
        body: [0, 0.12, 0.08],
        head: [0, 0.2, -0.13],
        eyes: [0, 0.3, -0.27],
        earL: [-0.065, 0.335, -0.135],
        earR: [0.065, 0.335, -0.135],
        tail: [0, 0.18, 0.27],
        tip: [0, 0.21, 0.4],
        ...hinges(0.062, -0.09, 0.2, 0.09),
      },
      parts: [
        [
          'body',
          [
            b(fur, [0, 0.158, 0.17], [0.092, 0.085, 0.14], 11, 8),
            b(fur, [0, 0.168, 0.02], [0.088, 0.084, 0.15], 11, 8),
            b(cream, [0, 0.16, -0.085], [0.07, 0.075, 0.07], 9, 6),
          ],
        ],
        [
          'head',
          [
            b(fur, [0, 0.276, -0.165], [0.098, 0.084, 0.115], 13, 9),
            b(dark, [0, 0.293, -0.217], [0.09, 0.034, 0.072], 11, 7),
            b(cream, [0, 0.25, -0.272], [0.047, 0.036, 0.078], 9, 7),
            b(cream, [0, 0.338, -0.21], [0.056, 0.022, 0.05], 8, 5),
            b('#ff8fa0', [0, 0.262, -0.347], [0.014, 0.011, 0.011], 6, 4),
          ],
        ],
        ['eyes', eyes(0.047, 0.296, -0.272, 0.021, '#1c1416')],
        ...(
          [
            ['earL', -1],
            ['earR', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(fur, [s * 0.071, 0.345, -0.135], [0.026, 0.026, 0.015], 8, 6),
            b('#ffe9d6', [s * 0.071, 0.345, -0.147], [0.016, 0.016, 0.008], 6, 4),
          ],
        ]),
        ['tail', [b(fur, [0, 0.185, 0.35], [0.034, 0.034, 0.098], 8, 6, [-0.2, 0, 0])]],
        ['tip', [b(dark, [0, 0.225, 0.485], [0.03, 0.03, 0.095], 8, 6, [-0.25, 0, 0])]],
        ...legs(dark, dark, 0.062, -0.09, 0.2, 0.09, 0.032),
      ],
      food: [
        b('#e2354a', [-0.035, 0.036, 0], [0.036, 0.036, 0.036], 9, 7),
        b('#e2354a', [0.035, 0.034, 0.012], [0.034, 0.034, 0.034], 9, 7),
        rod('#4b8f3c', 0.006, 0.08, [-0.02, 0.095, 0.004], [0, 0, -0.35], 5),
        rod('#4b8f3c', 0.006, 0.08, [0.02, 0.093, 0.008], [0, 0, 0.35], 5),
        b('#5fb84e', [0.03, 0.135, 0], [0.036, 0.01, 0.02], 6, 4, [0, 0, 0.3]),
      ],
    };
  },
  parrot: () => {
    const red = '#e8382f',
      blue = '#1f74d8',
      gold = '#ffcb2e';
    return {
      fly: 0.62,
      beat: 3.4,
      dine: 0.11,
      size: 1.05,
      high: 0.5,
      at: {
        body: [0, 0.2, 0.02],
        head: [0, 0.31, -0.02],
        eyes: [0, 0.39, -0.12],
        earL: [0, 0.47, 0],
        earR: [0, 0.47, 0],
        tail: [0, 0.12, 0.08],
        tip: [0, 0.02, 0.16],
        wl: [-0.085, 0.27, 0.01],
        wr: [0.085, 0.27, 0.01],
        fl: [-0.04, 0.1, 0],
        fr: [0.04, 0.1, 0],
      },
      parts: [
        [
          'body',
          [
            b(red, [0, 0.21, 0.01], [0.103, 0.145, 0.102], 13, 9, [-0.3, 0, 0]),
            b('#ff6a4d', [0, 0.2, -0.055], [0.07, 0.1, 0.05], 9, 6, [-0.3, 0, 0]),
          ],
        ],
        [
          'head',
          [
            b(red, [0, 0.385, -0.035], [0.115, 0.108, 0.108], 13, 9),
            b('#fff6ea', [-0.066, 0.382, -0.098], [0.044, 0.048, 0.034], 8, 6),
            b('#fff6ea', [0.066, 0.382, -0.098], [0.044, 0.048, 0.034], 8, 6),
            b('#ffe2b0', [0, 0.376, -0.152], [0.036, 0.042, 0.046], 9, 6),
            paint(cone(0.03, 0.065, 7), '#3a3038', [0, 0.332, -0.178], [1, 1, 0.9], [Math.PI - 0.35, 0, 0]),
            b('#3a3038', [0, 0.335, -0.135], [0.023, 0.017, 0.022], 6, 4),
          ],
        ],
        ['eyes', eyes(0.07, 0.392, -0.126, 0.021)],
        [
          'earL',
          [-1, 0, 1].map(i =>
            b(i ? red : gold, [i * 0.022, 0.5, 0.005 + Math.abs(i) * 0.012], [0.014, 0.042, 0.016], 6, 5, [0.45, 0, -i * 0.4]),
          ),
        ],
        [
          'tail',
          [
            b(blue, [0, 0.06, 0.125], [0.036, 0.1, 0.016], 8, 6, [-0.75, 0, 0]),
            b(red, [0, 0.03, 0.145], [0.022, 0.13, 0.014], 8, 6, [-0.7, 0, 0]),
          ],
        ],
        ...(
          [
            ['wl', -1],
            ['wr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(red, [s * 0.135, 0.275, 0.015], [0.07, 0.02, 0.075], 9, 5),
            b(gold, [s * 0.205, 0.272, 0.03], [0.07, 0.016, 0.072], 9, 5),
            b(blue, [s * 0.285, 0.268, 0.045], [0.088, 0.013, 0.06], 9, 5),
          ],
        ]),
        ...(
          [
            ['fl', -1],
            ['fr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [n, [b('#8c8078', [s * 0.042, 0.075, -0.005], [0.017, 0.028, 0.024], 6, 4)]]),
      ],
      food: flower('#ff7ac0', 0.44)
        .slice(0, 1)
        .concat([
          b('#d9a05b', [0, 0.47, 0], [0.05, 0.05, 0.05], 9, 7),
          b('#b47b3c', [0, 0.515, 0], [0.03, 0.014, 0.03], 7, 4),
          ...[0, 1, 2, 3, 4].map(i =>
            b(
              '#3a3038',
              [Math.sin(i * 1.26) * 0.047, 0.47 + (i % 2 ? 0.014 : -0.012), Math.cos(i * 1.26) * 0.047],
              [0.009, 0.015, 0.009],
              5,
              4,
            ),
          ),
        ]),
    };
  },
  bee: () => {
    const gold = '#ffc825',
      black = '#2b2224',
      wing = '#e6f6ff';
    return {
      fly: 0.66,
      beat: 9,
      dine: 0.43,
      size: 1.1,
      high: 0.42,
      at: {
        body: [0, 0.18, 0.04],
        head: [0, 0.2, -0.05],
        eyes: [0, 0.225, -0.17],
        earL: [-0.03, 0.3, -0.1],
        earR: [0.03, 0.3, -0.1],
        tail: [0, 0.17, 0.2],
        tip: [0, 0.17, 0.2],
        wl: [-0.035, 0.28, 0.05],
        wr: [0.035, 0.28, 0.05],
        fl: [-0.05, 0.1, 0],
        fr: [0.05, 0.1, 0],
      },
      parts: [
        [
          'body',
          [
            b(gold, [0, 0.19, 0.03], [0.112, 0.108, 0.06], 12, 7),
            b(black, [0, 0.188, 0.075], [0.118, 0.114, 0.042], 12, 7),
            b(gold, [0, 0.185, 0.12], [0.11, 0.106, 0.042], 12, 7),
            b(black, [0, 0.182, 0.162], [0.09, 0.087, 0.038], 11, 7),
            b(gold, [0, 0.18, 0.195], [0.062, 0.06, 0.036], 9, 6),
            paint(cone(0.015, 0.05, 6), black, [0, 0.18, 0.247], 1, [Math.PI / 2, 0, 0]),
          ],
        ],
        [
          'head',
          [
            b('#ffd75a', [0, 0.215, -0.085], [0.118, 0.11, 0.1], 13, 9),
            ...cheeks(0.08, 0.183, -0.158),
            b('#a33b3b', [0, 0.178, -0.18], [0.018, 0.009, 0.008], 6, 4),
          ],
        ],
        ['eyes', eyes(0.055, 0.226, -0.171, 0.029)],
        ...(
          [
            ['earL', -1],
            ['earR', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            rod(black, 0.0075, 0.075, [s * 0.045, 0.342, -0.115], [-0.3, 0, -s * 0.35], 5),
            b(black, [s * 0.062, 0.388, -0.132], [0.018, 0.018, 0.018], 7, 5),
          ],
        ]),
        ...(
          [
            ['wl', -1],
            ['wr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(wing, [s * 0.145, 0.292, 0.055], [0.115, 0.01, 0.066], 10, 5, [0, s * 0.25, 0]),
            b(wing, [s * 0.11, 0.287, 0.125], [0.075, 0.009, 0.045], 9, 5, [0, -s * 0.35, 0]),
          ],
        ]),
        ...(
          [
            ['fl', -1],
            ['fr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [b(black, [s * 0.05, 0.08, 0.02], [0.013, 0.03, 0.013], 6, 4), b(black, [s * 0.05, 0.078, 0.09], [0.013, 0.03, 0.013], 6, 4)],
        ]),
      ],
      food: flower('#ff7ac0', 0.62),
    };
  },
  hummingbird: () => {
    const green = '#18b48c',
      deep = '#0d7f7a',
      pink = '#f0358f',
      white = '#f4fff8';
    return {
      fly: 0.72,
      beat: 8,
      dine: 0.37,
      size: 1.05,
      high: 0.46,
      at: {
        body: [0, 0.18, 0.02],
        head: [0, 0.28, -0.03],
        eyes: [0, 0.335, -0.11],
        earL: [0, 0.4, 0],
        earR: [0, 0.4, 0],
        tail: [0, 0.09, 0.075],
        tip: [0, 0.02, 0.1],
        wl: [-0.06, 0.245, 0.02],
        wr: [0.06, 0.245, 0.02],
        fl: [-0.03, 0.08, 0],
        fr: [0.03, 0.08, 0],
      },
      parts: [
        [
          'body',
          [
            b(green, [0, 0.18, 0.025], [0.078, 0.125, 0.078], 12, 9, [-0.42, 0, 0]),
            b(white, [0, 0.165, -0.02], [0.056, 0.095, 0.045], 9, 6, [-0.42, 0, 0]),
            b(pink, [0, 0.25, -0.05], [0.064, 0.045, 0.045], 9, 6),
          ],
        ],
        [
          'head',
          [
            b(green, [0, 0.33, -0.04], [0.097, 0.09, 0.09], 13, 9),
            b('#7df0c8', [0, 0.385, -0.055], [0.055, 0.03, 0.055], 8, 5),
            b(pink, [0, 0.285, -0.086], [0.055, 0.035, 0.035], 8, 5),
            paint(cone(0.014, 0.17, 7), '#3a3440', [0, 0.318, -0.2], 1, [-Math.PI / 2 - 0.06, 0, 0]),
          ],
        ],
        ['eyes', eyes(0.058, 0.337, -0.107, 0.024)],
        ['tail', [-1, 0, 1].map(i => b(i ? deep : green, [i * 0.03, 0.035, 0.105], [0.022, 0.075, 0.011], 7, 5, [-0.5, 0, i * 0.35]))],
        ...(
          [
            ['wl', -1],
            ['wr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(green, [s * 0.1, 0.248, 0.02], [0.055, 0.016, 0.046], 8, 5),
            b(deep, [s * 0.185, 0.247, 0.034], [0.1, 0.01, 0.038], 9, 5, [0, s * 0.16, 0]),
          ],
        ]),
        ...(
          [
            ['fl', -1],
            ['fr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [n, [b('#4a4450', [s * 0.025, 0.065, 0.01], [0.009, 0.02, 0.012], 5, 4)]]),
      ],
      food: flower('#ff5a4d', 0.66),
    };
  },
  crab: () => {
    const shell = '#f2553a',
      dark = '#c93a26',
      light = '#ffc9a3';
    return {
      fly: 0,
      beat: 0,
      size: 1.2,
      high: 0.4,
      at: {
        body: [0, 0.13, 0],
        head: [0, 0.22, -0.06],
        eyes: [0, 0.345, -0.09],
        wl: [-0.16, 0.17, -0.06],
        wr: [0.16, 0.17, -0.06],
        fl: [-0.13, 0.12, -0.02],
        fr: [0.13, 0.12, -0.02],
        bl: [-0.13, 0.12, 0.06],
        br: [0.13, 0.12, 0.06],
      },
      parts: [
        [
          'body',
          [
            b(shell, [0, 0.165, 0], [0.19, 0.098, 0.135], 15, 9),
            b(light, [0, 0.132, -0.022], [0.165, 0.07, 0.122], 13, 7),
            ...(
              [
                [-0.08, 0.245, 0.03],
                [0.07, 0.25, 0.045],
                [0, 0.262, -0.02],
              ] as V3[]
            ).map((at, i) => b(dark, at, [0.026 - i * 0.004, 0.009, 0.022], 7, 4)),
            ...cheeks(0.098, 0.172, -0.113, '#ff8f8f'),
            paint(ring(0.032, 0.0065, Math.PI * 0.8, 9), '#7c2018', [0, 0.198, -0.131], 1, [0.1, 0, -Math.PI * 0.9]),
          ],
        ],
        [
          'head',
          [-1, 1].flatMap(s => [
            rod(shell, 0.017, 0.075, [s * 0.058, 0.272, -0.07], [-0.12, 0, -s * 0.1], 6),
            b('#ffffff', [s * 0.064, 0.345, -0.08], [0.043, 0.045, 0.04], 9, 7),
          ]),
        ],
        ['eyes', eyes(0.064, 0.347, -0.108, 0.026)],
        ...(
          [
            ['wl', -1],
            ['wr', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            rod(shell, 0.024, 0.07, [s * 0.2, 0.18, -0.09], [0, s * 0.5, -s * 1.15], 6),
            b(shell, [s * 0.255, 0.235, -0.13], [0.058, 0.066, 0.042], 10, 7, [0, 0, -s * 0.3]),
            paint(cone(0.034, 0.1, 7), shell, [s * 0.285, 0.315, -0.13], [1, 1, 0.75], [0, 0, s * 0.28]),
            paint(cone(0.024, 0.075, 6), dark, [s * 0.235, 0.305, -0.13], [1, 1, 0.75], [0, 0, -s * 0.32]),
          ],
        ]),
        ...(
          [
            ['fl', -1, -0.03],
            ['fr', 1, -0.03],
            ['bl', -1, 0.065],
            ['br', 1, 0.065],
          ] as const
        ).map(([n, s, z]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [0, 1].flatMap(i => [
            rod(shell, 0.017, 0.055, [s * 0.185, 0.105, z + i * 0.045], [0, 0, s * 1.0], 5),
            paint(cone(0.016, 0.09, 5), dark, [s * 0.235, 0.045, z + i * 0.05], 1, [Math.PI, 0, -s * 0.28]),
          ]),
        ]),
      ],
      food: [-1, 0, 1].map(i =>
        b(i ? '#3fa65a' : '#57c274', [i * 0.035, 0.055 + (i ? 0 : 0.014), i * 0.012], [0.019, 0.062, 0.01], 7, 6, [0.2 * i, 0, -i * 0.45]),
      ),
    };
  },
  frog: () => {
    const green = '#63c145',
      deep = '#3f9a35',
      cream = '#f3f7c6';
    return {
      fly: 0,
      beat: 0,
      size: 1.15,
      high: 0.44,
      hops: true,
      at: { body: [0, 0.08, 0.06], head: [0, 0.2, -0.02], eyes: [0, 0.37, -0.1], ...hinges(0.09, -0.07, 0.1, 0.11) },
      parts: [
        [
          'body',
          [
            b(green, [0, 0.145, 0.05], [0.135, 0.115, 0.145], 13, 9),
            b(cream, [0, 0.125, -0.035], [0.1, 0.09, 0.085], 10, 7),
            ...(
              [
                [-0.05, 0.245, 0.09],
                [0.055, 0.235, 0.12],
                [0.01, 0.215, 0.165],
              ] as V3[]
            ).map(at => b(deep, at, [0.024, 0.012, 0.024], 7, 4)),
          ],
        ],
        [
          'head',
          [
            b(green, [0, 0.27, -0.055], [0.158, 0.098, 0.125], 15, 9),
            b(cream, [0, 0.236, -0.08], [0.137, 0.062, 0.108], 12, 7),
            ...[-1, 1].flatMap(s => [
              b(green, [s * 0.082, 0.35, -0.055], [0.055, 0.055, 0.05], 10, 7),
              b('#ffffff', [s * 0.083, 0.358, -0.085], [0.041, 0.042, 0.03], 9, 6),
              b('#2f5f28', [s * 0.016, 0.303, -0.172], [0.005, 0.004, 0.005], 5, 3),
            ]),
            ...[-3, -2, -1, 0, 1, 2, 3].map(i => {
              const a = i * 0.3;
              return b(
                '#2f5f28',
                [Math.sin(a) * 0.161, 0.262 + a * a * 0.018, -0.056 - Math.cos(a) * 0.128],
                [0.029, 0.0065, 0.007],
                6,
                4,
                [0, -a, i * 0.07],
              );
            }),
            ...cheeks(0.113, 0.283, -0.138),
          ],
        ],
        ['eyes', eyes(0.083, 0.36, -0.109, 0.024, '#1f2a1c')],
        ['fl', [b(green, [-0.1, 0.07, -0.07], [0.029, 0.066, 0.031], 7, 6), b(deep, [-0.105, 0.016, -0.095], [0.04, 0.015, 0.045], 8, 4)]],
        ['fr', [b(green, [0.1, 0.07, -0.07], [0.029, 0.066, 0.031], 7, 6), b(deep, [0.105, 0.016, -0.095], [0.04, 0.015, 0.045], 8, 4)]],
        ...(
          [
            ['bl', -1],
            ['br', 1],
          ] as const
        ).map(([n, s]): [Bone, THREE.BufferGeometry[]] => [
          n,
          [
            b(green, [s * 0.14, 0.09, 0.09], [0.05, 0.072, 0.09], 9, 7, [-0.3, 0, 0]),
            b(deep, [s * 0.165, 0.018, 0.04], [0.045, 0.017, 0.088], 8, 5, [0, -s * 0.3, 0]),
          ],
        ]),
      ],
      food: [
        b('#3a3440', [0, 0.05, 0], [0.032, 0.026, 0.045], 8, 6),
        ...[-1, 1].flatMap(s => [
          b('#e23b3b', [s * 0.016, 0.06, -0.038], [0.014, 0.014, 0.012], 6, 5),
          b('#e8f4ff', [s * 0.045, 0.078, 0.022], [0.045, 0.006, 0.024], 7, 4, [0, s * 0.6, s * 0.35]),
        ]),
      ],
    };
  },
};

interface Joint {
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  y: number;
}
const E = new THREE.Euler(),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  BACK = new THREE.Matrix4();
const turnTo = (a: number, to: number, k: number) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * k;

/** Beside the table a pet keeps this far from its middle, and behind it this far. */
const LANE = 1.58,
  BEHIND = 1.72;
/** The next place to walk to on the way from x, z to tx, tz: around the corners of the table, never through it. */
export function around(x: number, z: number, tx: number, tz: number, out = { x: 0, z: 0 }) {
  const beside = Math.abs(z) < BEHIND - 0.1,
    there = Math.abs(tz) < BEHIND - 0.1;
  out.x = tx;
  out.z = tz;
  if (beside && !there) {
    out.x = (x < 0 ? -1 : 1) * LANE;
    out.z = Math.sign(tz) * (BEHIND + 0.1);
  } else if (!beside && there && Math.abs(x - tx) > 0.2) out.z = Math.sign(z) * Math.max(BEHIND, Math.abs(z));
  return out;
}

export class Pet {
  readonly id: PetId;
  readonly root = new THREE.Group();
  readonly mesh: THREE.Mesh;
  readonly food: THREE.Mesh;
  private readonly tall: number;
  x = 0;
  z = 0;
  private yaw = 0;
  private y = 0;
  private speed = 0;
  private going = false;
  private step = 0;
  private time = Math.random() * 20;
  private blink = 2;
  private twitch = 3;
  private act: { kind: PetAct; t: number; len: number } = { kind: 'none', t: 0, len: 0 };
  private glance = { yaw: 0, pitch: 0 };
  private placed = false;
  private perch = 0;
  private plan: Plan;
  private mat = vinyl({ roughness: 0.66 });
  private rest: Float32Array;
  private restN: Float32Array;
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;
  /** Which points belong to which bone: they lie one after the other. */
  private spans: { bone: number; from: number; to: number }[] = [];
  private joints: Joint[] = BONES.map(() => ({ rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1, y: 0 }));
  private mats = BONES.map(() => new THREE.Matrix4());

  constructor(id: PetId) {
    this.id = id;
    const plan = (this.plan = PLANS[id]());
    plan.parts.sort((a, z) => Number(a[0] === 'eyes') - Number(z[0] === 'eyes'));
    const list: THREE.BufferGeometry[] = [];
    let at = 0;
    this.tall = plan.high * plan.size;
    for (const [bone, l] of plan.parts) {
      const n = l.reduce((a, g) => a + g.attributes.position!.count, 0);
      this.spans.push({ bone: BONES.indexOf(bone), from: at, to: at + n });
      at += n;
      list.push(...l);
    }
    const g = merge(list),
      solid = plan.parts.filter(p => p[0] !== 'eyes').reduce((a, p) => a + p[1].reduce((n, x) => n + x.index!.count, 0), 0);
    this.rest = (g.attributes.position!.array as Float32Array).slice();
    this.restN = (g.attributes.normal!.array as Float32Array).slice();
    this.pos = (g.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.nor = (g.attributes.normal as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.scale.setScalar(plan.size);
    this.mesh.onBeforeShadow = () => g.setDrawRange(0, solid);
    this.mesh.onAfterShadow = () => g.setDrawRange(0, Infinity);
    this.food = new THREE.Mesh(merge(plan.food), this.mat);
    this.food.castShadow = true;
    this.food.visible = false;
    this.root.add(this.mesh, this.food);
  }
  get high() {
    return this.tall * this.size;
  }
  play(kind: PetAct, len: number) {
    this.act.kind = kind;
    this.act.t = 0;
    this.act.len = len;
  }
  get acting(): PetAct {
    return this.act.kind;
  }
  /** Whether it is at home in the air. */
  get flies() {
    return this.plan.fly > 0;
  }
  /** How large it is drawn, 1 being the size it was modelled for. */
  size = 1;
  /** It sits quietly: no flying and no looking around, until there is something to cheer about. */
  calm = false;
  /** It is simply there, without walking. */
  put(x: number, z: number, yaw: number) {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.speed = 0;
    this.going = false;
    this.placed = true;
  }
  forget() {
    this.placed = false;
    this.play('none', 0);
  }

  /** x, z: where it wants to be, yaw: which way it looks there. ball: what it watches, in the same frame. */
  update(dt: number, x: number, z: number, yaw: number, ball: { x: number; y: number; z: number } | null) {
    if (!this.placed) this.put(x, z, yaw);
    this.time += dt;
    const p = this.plan,
      a = this.act,
      T = this.time,
      fly = p.fly > 0;
    if (a.kind !== 'none' && (a.t += dt) > a.len) a.kind = 'none';
    // --- where it is ---
    const dx = x - this.x,
      dz = z - this.z,
      d = Math.hypot(dx, dz);
    if (d > (this.going ? 0.04 : 0.2)) this.going = true;
    else this.going = false;
    const want = this.going ? Math.min(3.4, d * 5) : 0;
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * 12));
    if (d > 1e-3) {
      const s = Math.min(d, this.speed * dt);
      this.x += (dx / d) * s;
      this.z += (dz / d) * s;
    }
    this.yaw = turnTo(
      this.yaw,
      this.speed > 0.7 && !fly ? Math.atan2(-dx, -dz) + (this.id === 'crab' ? Math.PI / 2 : 0) : yaw,
      1 - Math.exp(-dt * 11),
    );
    const run = clamp(this.speed / 1.6),
      busy = a.kind === 'joy' || a.kind === 'hop' || run > 0.1,
      sits = this.calm && !busy;
    this.perch += ((fly && sits ? 1 : 0) - this.perch) * (1 - Math.exp(-dt * 7));
    const perch = this.perch;
    this.step += this.speed * dt * (p.hops ? 7 : 15);
    // --- what it does ---
    const J = this.joints;
    for (const j of J) {
      j.rx = j.ry = j.rz = j.y = 0;
      j.sx = j.sy = j.sz = 1;
    }
    const [body, head, eye, el, er, tail, tip, fl, fr, bl, br, wl, wr] = J as [
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
      Joint,
    ];
    const u = a.kind === 'none' ? 0 : Math.min(1, a.t * 6, (a.len - a.t) * 5),
      is = (k: PetAct) => (a.kind === k ? u : 0),
      joy = is('joy'),
      sad = is('sad'),
      love = is('love'),
      eat = is('eat'),
      hop = is('hop');
    let up = 0,
      spin = 0,
      wag = Math.sin(T * 2.3) * 0.22,
      rate = 1;
    body.sy = 1 + Math.sin(T * 2.8) * 0.014;
    body.sx = body.sz = 1 - Math.sin(T * 2.8) * 0.008;
    // Legs, in pairs across; the bunny with both at once.
    const s = Math.sin(this.step);
    if (p.hops) {
      const k = Math.abs(Math.sin(this.step * 0.5)) * run;
      up += k * 0.13;
      bl.rx = br.rx = -k * 0.9;
      fl.rx = fr.rx = k * 0.7;
      body.rx += (k - 0.5 * run) * 0.25;
    } else {
      fl.rx = br.rx = s * 0.75 * run;
      fr.rx = bl.rx = -s * 0.75 * run;
      up += Math.abs(Math.cos(this.step)) * 0.025 * run;
      body.rz = s * 0.05 * run;
      if (this.id === 'ferret') {
        body.sz = 1 + Math.cos(this.step * 2) * 0.09 * run;
        up += Math.abs(s) * 0.05 * run;
      }
    }
    if (joy || hop) {
      const k = Math.abs(Math.sin(a.t * 7.4)),
        h = hop ? 0.16 * hop : 0.3 * joy;
      up += k * h * (fly ? 0.7 : 1);
      body.sy *= 1 + (k - 0.35) * 0.14 * (joy || hop);
      fl.rx = fr.rx = -k * 0.9 * u;
      bl.rx = br.rx = k * 0.7 * u;
      wag = Math.sin(a.t * 24) * 0.75;
      el.rz = -k * 0.25;
      er.rz = k * 0.25;
      head.rx += 0.25 * u;
      rate = 1.5;
      if (joy && a.t > 0.42 && a.t < 1.27) spin = ((a.t - 0.42) / 0.85) * Math.PI * 2;
      if (joy && a.len > 9 && a.t % 2.6 > 1.7) spin = (((a.t % 2.6) - 1.7) / 0.9) * Math.PI * 2;
    }
    if (sad) {
      head.rx -= 0.5 * sad;
      head.y -= 0.02 * sad;
      body.y -= 0.012 * sad;
      el.rz += 0.6 * sad * (this.id === 'dog' ? -0.2 : 1);
      er.rz -= 0.6 * sad * (this.id === 'dog' ? -0.2 : 1);
      el.rx = er.rx = -0.3 * sad;
      wag *= 1 - sad;
      tail.rx -= 0.5 * sad;
      eye.sy = 1 - 0.35 * sad;
      up -= fly ? 0.16 * sad : 0;
      rate = 0.75;
    }
    if (love) {
      eye.sy = 1 - 0.86 * love;
      head.rz += Math.sin(a.t * 3.6) * 0.3 * love;
      head.rx += 0.16 * love;
      body.rz += Math.sin(a.t * 3.6 - 0.6) * 0.09 * love;
      wag = Math.sin(a.t * (this.id === 'dog' ? 22 : 8)) * 0.6;
      el.rx = er.rx = -0.22 * love;
      body.sy *= 1 - 0.05 * Math.abs(Math.sin(a.t * 3.6)) * love;
    }
    if (eat) {
      const n = Math.abs(Math.sin(a.t * 6.2));
      if (fly) {
        body.rx -= (0.12 + 0.12 * n) * eat;
      } else {
        head.rx -= (0.62 + 0.26 * n) * eat;
        head.y -= 0.075 * eat;
        body.rx -= 0.1 * eat;
      }
      wag = Math.sin(a.t * 15) * 0.5;
    }
    // --- the head follows the ball, and the eyes blink ---
    let gy = 0,
      gp = 0;
    if (ball && !love && !eat && !sad) {
      const bx = ball.x - this.x,
        bz = ball.z - this.z;
      gy = clamp(
        Math.atan2(Math.sin(Math.atan2(-bx, -bz) - this.yaw - spin), Math.cos(Math.atan2(-bx, -bz) - this.yaw - spin)),
        -1.15,
        1.15,
      );
      gp = clamp(Math.atan2(ball.y - this.y - 0.35, Math.max(0.3, Math.hypot(bx, bz))), -0.5, 0.65);
    }
    const k = 1 - Math.exp(-dt * 9),
      g = this.glance;
    g.yaw += (gy - g.yaw) * k;
    g.pitch += (gp - g.pitch) * k;
    head.ry += g.yaw * 0.85;
    head.rx += g.pitch * 0.7;
    body.ry += g.yaw * 0.12;
    this.blink -= dt;
    if (this.blink < -0.11) this.blink = 1.4 + Math.random() * 3;
    if (this.blink < 0) eye.sy = Math.min(eye.sy, 0.12);
    this.twitch -= dt;
    if (this.twitch < -0.3) this.twitch = 1.5 + Math.random() * 4;
    if (this.twitch < 0) {
      const q = Math.sin((this.twitch / 0.3) * Math.PI * 3) * 0.16;
      el.rz += q;
      er.rx += q;
    }
    // --- claws: up in the air for a point, and to the mouth with whatever there is to eat ---
    if (this.id === 'crab') {
      const c = Math.sin(a.t * 15) * 0.3,
        r = 0.06 * Math.sin(T * 1.7) + (joy || hop) * (0.62 + c) - 0.35 * sad;
      wl.rz = -r;
      wr.rz = r;
      wl.ry = -(0.7 + 0.25 * Math.sin(a.t * 12)) * eat;
      wr.ry = (0.7 - 0.25 * Math.sin(a.t * 12)) * eat;
      head.rx *= 0.45;
      head.ry *= 0.5;
      fl.rz = bl.rz = Math.max(0, s) * 0.4 * run;
      fr.rz = br.rz = -Math.max(0, -s) * 0.4 * run;
      fl.rx = fr.rx = bl.rx = br.rx = 0;
    }
    // --- tail and wings ---
    if (fly) {
      const w = Math.sin(T * p.beat * rate * 6.283),
        wide = this.id === 'parrot' ? 0.75 : 0.62,
        fold = this.id === 'bee' ? -0.5 : 1.15,
        r = (w * wide + 0.12) * (1 - perch) - fold * perch;
      wl.rz = -r;
      wr.rz = r;
      up += ((this.id === 'parrot' ? -w * 0.018 : 0) + Math.sin(T * 2.1) * 0.035) * (1 - perch);
      tail.rx += Math.sin(T * 2.1 + 1) * 0.1;
      tail.ry = wag * 0.4;
      fl.rx = fr.rx = 0.4 + run * 0.5;
      body.rx -= run * 0.3;
      body.rz += clamp(-dx, -0.35, 0.35) * run;
    } else {
      tail.ry = wag;
      tip.ry = wag * 0.8;
      tail.rx += run * 0.3;
    }
    this.y += ((fly ? (p.fly + eat * (p.dine! - p.fly)) * (1 - perch) + 0.03 * perch : 0) - this.y) * (1 - Math.exp(-dt * 5));
    this.pose();
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw + spin;
    this.mesh.scale.setScalar(p.size * this.size);
    this.mesh.position.set(0, this.y + Math.max(fly ? -0.2 * (1 - perch) : 0, up) * this.size, eat && !fly ? -0.02 : 0);
    // --- what there is to eat: smaller with every bite, and flowers stay whole ---
    const f = this.food;
    f.visible = a.kind === 'eat';
    if (f.visible) {
      const blossom = this.id === 'bee' || this.id === 'hummingbird';
      f.position.set(
        0,
        0,
        -(fly ? (this.id === 'hummingbird' ? 0.36 : 0.27) : this.id === 'ferret' ? 0.43 : 0.36) *
          (fly ? this.size : (p.size * this.size) / 1.2),
      );
      f.scale.setScalar(
        this.size *
          Math.max(
            0.02,
            Math.min(1, a.t * 7) * (blossom ? Math.min(1, (a.len - a.t) * 5) : 1 - Math.floor(clamp(a.t / (a.len - 0.35)) * 5) / 5),
          ),
      );
      f.rotation.y = fly ? 0 : 0.5;
    }
  }

  private pose() {
    const at = this.plan.at;
    BONES.forEach((n, i) => {
      const j = this.joints[i]!,
        [px, py, pz] = at[n] ?? ZERO,
        m = this.mats[i]!;
      m.compose(P.set(px, py + j.y, pz), Q.setFromEuler(E.set(j.rx, j.ry, j.rz)), S.set(j.sx, j.sy, j.sz)).multiply(
        BACK.makeTranslation(-px, -py, -pz),
      );
      const up = PARENT[n];
      if (up) m.premultiply(this.mats[BONES.indexOf(up)]!);
    });
    const r = this.rest,
      n = this.restN,
      o = this.pos.array as Float32Array,
      q = this.nor.array as Float32Array;
    for (const s of this.spans) {
      const e = this.mats[s.bone]!.elements as unknown as number[],
        [a, b, c, , d, f, g, , h, i, k, , l, m, w] = e as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ];
      for (let v = s.from * 3; v < s.to * 3; v += 3) {
        const x = r[v]!,
          y = r[v + 1]!,
          z = r[v + 2]!,
          nx = n[v]!,
          ny = n[v + 1]!,
          nz = n[v + 2]!;
        o[v] = a * x + d * y + h * z + l;
        o[v + 1] = b * x + f * y + i * z + m;
        o[v + 2] = c * x + g * y + k * z + w;
        q[v] = a * nx + d * ny + h * nz;
        q[v + 1] = b * nx + f * ny + i * nz;
        q[v + 2] = c * nx + g * ny + k * nz;
      }
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.food.geometry.dispose();
    this.mat.dispose();
  }
}
const ZERO: V3 = [0, 0, 0];
