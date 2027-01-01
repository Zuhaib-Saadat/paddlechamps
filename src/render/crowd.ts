// The audience. Everybody's head follows the ball, and they jump and throw up their arms when something happens.
import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import { ball, cone, merge, paint, vinyl } from './shape.ts';

export interface Fan {
  x: number;
  y: number;
  z: number;
  size?: number;
  shirt?: string;
  skin?: string;
  hair?: string;
  /** Watches, but never jumps: the umpire. */
  calm?: boolean;
}
const SKINS = ['#f3c6a5', '#e5a97c', '#c98a5e', '#9a6138', '#6f4326', '#fbd3b6'],
  HAIRS = ['#2c1c17', '#5a3422', '#8c5a30', '#d9a441', '#1d1a24', '#b5472a', '#8f8a94', '#3a2a22', '#6b3f24'];
const pick = (l: readonly string[], i: number) => l[Math.floor(Math.abs(Math.sin(i * 91.7) * 9973)) % l.length]!;

const FURS = [
  ['#d9793a', '#fff1df'],
  ['#8a5a3a', '#e8c9a0'],
  ['#9aa0aa', '#f1f1f1'],
  ['#6d4a34', '#d8b184'],
  ['#c9a26d', '#fff4de'],
] as const;

export class Crowd {
  readonly root = new THREE.Group();
  private fans: (Fan & { yaw: number; wild: number; lag: number /** Excited for reasons of their own. */; own: number; out: boolean })[];
  private body: THREE.InstancedMesh;
  private head: THREE.InstancedMesh;
  private hair: THREE.InstancedMesh;
  private arms: THREE.InstancedMesh;
  private energy = 0;
  private t = 0;

  constructor(fans: Fan[], o: { colors: string[]; critters?: boolean }) {
    // In a big crowd each one is only a few pixels high.
    const n = fans.length,
      many = n > 80,
      mat = vinyl({ roughness: 0.75, rim: 0.22 });
    this.fans = fans.map((f, i) => ({
      ...f,
      yaw: 0,
      own: 0,
      out: false,
      wild: 0.6 + 0.7 * Math.abs(Math.sin(i * 12.9)),
      lag: 5 + 6 * Math.abs(Math.sin(i * 7.7)),
    }));
    const body = paint(
      new THREE.LatheGeometry(
        [
          [0.001, 0],
          [0.13, 0.01],
          [0.156, 0.09],
          [0.15, 0.19],
          [0.118, 0.28],
          [0.06, 0.34],
          [0.001, 0.35],
        ].map(p => new THREE.Vector2(p[0], p[1])),
        12,
      ),
      '#fff',
    );
    const eyes = [-1, 1].map(s => paint(ball(0.024, many ? 5 : 6, many ? 3 : 4), '#241a26', [s * 0.066, 0.02, -0.162], [0.8, 1.15, 0.6]));
    const head = o.critters
      ? merge([
          paint(ball(0.17, 14, 10), '#fff', [0, 0, 0], [1.05, 0.92, 1]),
          paint(ball(0.075, 12, 8), '#ffffff', [0, -0.05, -0.145], [1, 0.75, 0.9]),
          paint(ball(0.026, 8, 6), '#241a26', [0, -0.025, -0.21]),
          ...eyes.map(e => e.translate(0, 0.03, 0.005)),
        ])
      : merge([paint(ball(0.17, many ? 10 : 12, many ? 7 : 8), '#fff', [0, 0, 0], [1, 0.95, 0.96]), ...eyes]);
    const hair = o.critters
      ? merge([-1, 1].map(s => paint(cone(0.062, 0.13, 8), '#fff', [s * 0.1, 0.17, 0.01], [1, 1, 0.55], [0, 0, -s * 0.25])))
      : merge([
          paint(new THREE.SphereGeometry(0.18, many ? 10 : 12, many ? 4 : 5, 0, Math.PI * 2, 0, 1.55).rotateX(0.55), '#fff'),
          ...(
            [
              [-0.09, 0.13, -0.09, 0.06],
              [0.03, 0.155, -0.095, 0.068],
              [0.11, 0.12, -0.07, 0.055],
              [-0.02, 0.17, 0.02, 0.09],
              [0, 0.02, 0.15, 0.09],
              [-0.12, 0.04, 0.08, 0.075],
              [0.12, 0.04, 0.08, 0.075],
            ] as const
          ).map(([x, y, z, r]) => paint(ball(r, many ? 5 : 7, many ? 3 : 4), '#fff', [x, y, z])),
        ]);
    const make = (g: THREE.BufferGeometry, k: number) => {
      const m = new THREE.InstancedMesh(g, mat, k);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    this.body = make(body, n);
    this.head = make(head, n);
    this.hair = make(hair, n);
    this.arms = make(paint(new THREE.CapsuleGeometry(0.036, 0.17, 2, 6), '#fff'), n * 2);
    fans.forEach((f, i) => {
      const fur = FURS[Math.floor(Math.abs(Math.sin(i * 3.3) * 997)) % FURS.length]!;
      const skin = f.skin ?? (o.critters ? fur[0] : pick(SKINS, i + 1)),
        shirt = f.shirt ?? (o.critters ? fur[0] : pick(o.colors, i + 5));
      this.body.setColorAt(i, C.set(shirt));
      this.head.setColorAt(i, C.set(skin));
      this.hair.setColorAt(i, C.set(f.hair ?? (o.critters ? fur[0] : pick(HAIRS, i + 11))));
      for (const s of [0, 1]) this.arms.setColorAt(i * 2 + s, C.set(o.critters ? fur[0] : skin));
    });
  }

  /** Single ones, for friends with a seat of their own. */
  show(i: number, on: boolean) {
    this.fans[i]!.out = !on;
  }
  hop(i: number, k: number) {
    this.fans[i]!.own = k;
  }
  dress(i: number, o: { shirt: string; skin: string; hair: string }) {
    this.body.setColorAt(i, C.set(o.shirt));
    this.head.setColorAt(i, C.set(o.skin));
    this.hair.setColorAt(i, C.set(o.hair));
    for (const s of [0, 1]) this.arms.setColorAt(i * 2 + s, C.set(o.skin));
    for (const m of [this.body, this.head, this.hair, this.arms]) m.instanceColor!.needsUpdate = true;
  }
  /** Those right behind the fence make room for somebody else, or come back. */
  part(on: boolean) {
    for (const f of this.fans) if (f.z < -3.4 && f.z > -4.1 && Math.abs(f.x) < 3.2) f.out = on;
  }

  /** k 0..1: something exciting happened. */
  cheer(k: number) {
    this.energy = Math.max(this.energy, k);
  }

  update(dt: number, ballX: number, ballZ: number, tension: number) {
    this.t += dt;
    this.energy *= Math.exp(-dt * 0.9);
    if (this.energy < 0.02) this.energy = 0;
    this.fans.forEach((f, i) => {
      if (f.own > 0) f.own = Math.max(0, f.own - dt * 0.9);
      const e = f.calm ? 0 : clamp(Math.max(this.energy, f.own) * f.wild),
        beat = this.t * (6.5 + f.lag * 0.35) + i * 1.7,
        up = e > 0.06 ? Math.abs(Math.sin(beat)) * 0.16 * e : Math.sin(this.t * 1.7 + i) * 0.006 * (1 + 2 * tension),
        s = f.out ? 0 : (f.size ?? 1);
      const want = clamp(-Math.atan2(ballX - f.x, -(ballZ - f.z)), -9, 9),
        mid = -Math.atan2(-f.x, f.z); // bodies look at the table, heads at the ball
      let d = want - f.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      f.yaw += d * Math.min(1, dt * f.lag);
      E.set(0, mid, Math.sin(beat * 0.5) * 0.1 * e);
      Q.setFromEuler(E);
      this.body.setMatrixAt(i, M.compose(P.set(f.x, f.y + up, f.z), Q, S.set(s, s, s)));
      E.set(0.12 * e, f.yaw, 0);
      Q.setFromEuler(E);
      P.set(f.x, f.y + up + 0.47 * s, f.z);
      this.head.setMatrixAt(i, M.compose(P, Q, S));
      this.hair.setMatrixAt(i, M);
      for (const k of [0, 1]) {
        const side = k ? 1 : -1,
          lift = clamp((e - 0.12 + 0.2 * Math.sin(beat + k)) * 2.2),
          out = 0.15 + 0.03 * lift;
        E.set(0, mid, side * (-0.35 - lift * 2.3));
        Q.setFromEuler(E);
        OFF.set(side * out, 0.2 + 0.25 * lift, -0.02)
          .applyAxisAngle(UP, mid)
          .multiplyScalar(s);
        this.arms.setMatrixAt(i * 2 + k, M.compose(P.set(f.x + OFF.x, f.y + up + OFF.y, f.z + OFF.z), Q, S));
      }
    });
    for (const m of [this.body, this.head, this.hair, this.arms]) m.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    for (const m of [this.body, this.head, this.hair, this.arms]) {
      m.geometry.dispose();
      m.dispose();
    }
    (this.body.material as THREE.Material).dispose();
  }
}
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(0, 0, 0, 'YXZ'),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  OFF = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  C = new THREE.Color();

/** Fans in rows behind each other, rising like on a stand. dir: the way the rows go back. */
export function rows(o: {
  x: number;
  z: number;
  along: 'x' | 'z';
  from: number;
  to: number;
  gap: number;
  rows: number;
  back: number;
  rise: number;
  y?: number;
  miss?: number;
}): Fan[] {
  const out: Fan[] = [];
  let k = 0;
  for (let r = 0; r < o.rows; r++)
    for (let a = o.from + ((r % 2) * o.gap) / 2; a <= o.to + 1e-6; a += o.gap) {
      k++;
      const seed = Math.abs(Math.sin((k + o.x * 3 + o.z) * 45.1));
      if (seed < (o.miss ?? 0)) continue;
      const j = (seed - 0.5) * 0.12,
        y = (o.y ?? 0) + r * o.rise;
      out.push(
        o.along === 'x'
          ? { x: a + j, y, z: o.z + r * o.back, size: 0.9 + seed * 0.2 }
          : { x: o.x + r * o.back, y, z: a + j, size: 0.9 + seed * 0.2 },
      );
    }
  return out;
}
