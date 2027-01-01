// Bendy arms and legs. All limbs of a character live in one mesh whose points are laid out anew for every picture.
// They stretch, so an arm always reaches the ball, however far away the player had to hit it.
import * as THREE from 'three';

/** Rings along a limb: the first few belong to the sleeve or the bare leg, the rest to what comes after it. */
const UPPER = 4,
  RINGS = 10,
  SIDES = 9;
const A = new THREE.Vector3(),
  T = new THREE.Vector3(),
  N = new THREE.Vector3(),
  B = new THREE.Vector3(),
  UP = new THREE.Vector3();

export interface Limb {
  from: THREE.Vector3;
  to: THREE.Vector3;
  bend: THREE.Vector3;
  r0: number;
  r1: number;
  split: number;
  cuff: number;
  hem: number;
}

export class Limbs {
  readonly mesh: THREE.Mesh;
  readonly list: Limb[];
  private pos: THREE.BufferAttribute;
  private nor: THREE.BufferAttribute;

  /** colors: upper part and lower part, with a sharp edge at `split`. cuff: above 0 the upper part is wider there (a sleeve), below 0 the lower one (a sock). short: the leg of a pair of shorts, in this colour as far down as `at`. */
  constructor(
    limbs: {
      r0: number;
      r1: number;
      colors: [THREE.ColorRepresentation, THREE.ColorRepresentation];
      split: number;
      cuff: number;
      short?: { color: THREE.ColorRepresentation; at: number };
    }[],
    mat: THREE.Material,
  ) {
    const per = RINGS * SIDES,
      n = per * limbs.length,
      geo = new THREE.BufferGeometry(),
      col = new Float32Array(n * 3),
      index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    limbs.forEach((l, k) => {
      const c = l.colors.map(x => new THREE.Color(x)),
        s = l.short && new THREE.Color(l.short.color);
      for (let i = 0; i < RINGS; i++)
        for (let j = 0; j < SIDES; j++) {
          const at = k * per + i * SIDES + j,
            paint = i < UPPER / 2 && s ? s : i < UPPER ? c[0]! : c[1]!;
          col.set([paint.r, paint.g, paint.b], at * 3);
          if (i < RINGS - 1) {
            const a = at,
              b = k * per + i * SIDES + ((j + 1) % SIDES);
            index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
          }
        }
    });
    geo.setAttribute('position', this.pos);
    geo.setAttribute('normal', this.nor);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.list = limbs.map(l => ({
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      bend: new THREE.Vector3(),
      r0: l.r0,
      r1: l.r1,
      split: l.split,
      cuff: l.cuff,
      hem: l.short?.at ?? 0,
    }));
  }

  update() {
    let at = 0;
    for (const l of this.list) {
      for (let i = 0; i < RINGS; i++) {
        const above = i < UPPER,
          cloth = above && l.hem > 0 && i < UPPER / 2,
          part = above
            ? l.hem
              ? cloth
                ? i * l.hem
                : l.hem + (i - UPPER / 2) * (1 - l.hem)
              : i / (UPPER - 1)
            : (i - UPPER) / (RINGS - 1 - UPPER),
          t = above ? l.split * part : l.split + (1 - l.split) * part,
          u = 1 - t;
        // A curve from one end to the other, pulled towards `bend`.
        A.set(0, 0, 0)
          .addScaledVector(l.from, u * u)
          .addScaledVector(l.bend, 2 * u * t)
          .addScaledVector(l.to, t * t);
        T.set(0, 0, 0)
          .addScaledVector(l.from, -2 * u)
          .addScaledVector(l.bend, 2 * u - 2 * t)
          .addScaledVector(l.to, 2 * t)
          .normalize();
        UP.set(0, 0, 1);
        if (Math.abs(T.z) > 0.9) UP.set(1, 0, 0);
        N.crossVectors(UP, T).normalize();
        B.crossVectors(T, N);
        const r =
          (l.r0 + (l.r1 - l.r0) * t) *
          (1 + (above ? Math.max(0, l.cuff) * part * part : Math.max(0, -l.cuff) * (1 - part * 0.6))) *
          (cloth ? 1.16 + 0.12 * i : 1);
        for (let j = 0; j < SIDES; j++, at++) {
          const a = (j / SIDES) * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a),
            nx = N.x * c + B.x * s,
            ny = N.y * c + B.y * s,
            nz = N.z * c + B.z * s;
          this.pos.setXYZ(at, A.x + nx * r, A.y + ny * r, A.z + nz * r);
          this.nor.setXYZ(at, nx, ny, nz);
        }
      }
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }
}
