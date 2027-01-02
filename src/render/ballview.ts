// The ball as you see it: larger than it is, with a shadow straight below it to judge its height by, and a trail whose colour tells the spin.
import * as THREE from 'three';
import { BALL, TABLE } from '../core/constants.ts';
import { clamp, lerp } from '../core/math.ts';
import { ball as sphere, drawn, paint, ring, merge } from './shape.ts';

export const BALL_SHOWN = 0.056;
export const SPIN = { flat: '#ffffff', top: '#ff9a2e', back: '#36c5ff', side: '#c77dff', smash: '#ffe14d' } as const;
const FLAT = new THREE.Color(SPIN.flat),
  TOP = new THREE.Color(SPIN.top),
  BACK = new THREE.Color(SPIN.back),
  SIDE = new THREE.Color(SPIN.side),
  HOT = new THREE.Color('#ff4a1c');

/** The trail's colour. Sidespin wins over top- and backspin when it is the stronger one. */
export function spinColor(top: number, side: number, to = new THREE.Color()) {
  const s = Math.abs(side),
    t = Math.abs(top);
  if (s > 0.3 && s >= t * 0.75) return to.copy(FLAT).lerp(SIDE, clamp(s * 1.5));
  return to.copy(FLAT).lerp(top >= 0 ? TOP : BACK, clamp((t - 0.12) * 1.7));
}

/** A ball that was the wrong shot wiggles a little right after it was hit, and then flies on calmly. Only the picture of the ball does: the ball
 *  itself, its shadow and the ring know nothing of it. Set `on` to false to do without. metres, swings, seconds. */
export const WIGGLE = { on: true, wide: 0.06, swings: 2.5, for: 0.3 } as const;

const MOST = 56;
/** Drawn larger the higher it is. Seen from above, the camera alone makes too little of it to tell a high ball from a low one. */
export const nearer = (y: number) => 1 + 1.45 * clamp((y - 0.95) / 1.65);
/** What the ball looks like, by multiplier. Always light and warm, never the blue or green of a table; the trail keeps telling the spin. */
const SKINS: { from: number; main: string; glow: string; k: number; paint?: (x: number, y: number, z: number) => string }[] = [
  { from: 1, main: '#ff9d33', glow: '#ff6a00', k: 0.34 },
  {
    from: 2,
    main: '#ffe14d',
    glow: '#ffa800',
    k: 0.36,
    paint: (x, y) => (Math.abs(y - 0.35 * Math.sin(x * 2.4)) < 0.13 ? '#ffffff' : '#ffd829'),
  },
  {
    from: 4,
    main: '#ff8a3c',
    glow: '#ff5a1c',
    k: 0.4,
    paint: (x, _y, z) => (Math.floor((Math.atan2(z, x) / Math.PI + 1) * 4) % 2 ? '#fff6e8' : '#ff6a2b'),
  },
  {
    from: 6,
    main: '#ff5c9a',
    glow: '#ff2f86',
    k: 0.45,
    paint: (x, y, z) => (Math.sin(x * 7) + Math.sin(y * 7) + Math.sin(z * 7) > 0.9 ? '#fff3a8' : '#ff4f97'),
  },
  {
    from: 8,
    main: '#fff3b0',
    glow: '#ffb02e',
    k: 0.6,
    paint: (x, y, z) => (Math.sin(Math.atan2(z, x) * 3 + y * 7) > 0.15 ? '#fffbe6' : '#ff7ad1'),
  },
  {
    from: 10,
    main: '#ffd84a',
    glow: '#ffb400',
    k: 0.85,
    paint: (x, y, z) => (Math.abs(x) < 0.16 || Math.abs(y) < 0.16 || Math.abs(z) < 0.16 ? '#ffffff' : '#ffcf2e'),
  },
];
export class BallView {
  readonly root = new THREE.Group();
  readonly at = new THREE.Vector3();
  private mesh: THREE.Mesh;
  private halo: THREE.Mesh;
  private blob: THREE.Mesh;
  private trail: THREE.Mesh;
  /** A line straight down to the shadow, for balls that are high up. */
  private plumb: THREE.Mesh;
  private pts: { x: number; y: number; z: number; t: number }[] = [];
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private color = new THREE.Color();
  private spin = new THREE.Vector3();
  private heat = 0;
  private t = 0;
  private squash = 0;

  private skins: THREE.BufferGeometry[] = [];
  private worn = 0;
  /** Another design for another multiplier. True when it changed. */
  wear(mult: number): boolean {
    let i = 0;
    while (i < SKINS.length - 1 && mult >= SKINS[i + 1]!.from) i++;
    if (i === this.worn) return false;
    this.worn = i;
    const s = SKINS[i]!,
      m = this.mesh.material as THREE.MeshStandardMaterial;
    this.mesh.geometry = this.skins[i]!;
    m.emissive.set(s.glow);
    m.emissiveIntensity = s.k;
    return true;
  }

  constructor() {
    const skin = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.42,
      emissive: new THREE.Color('#ff6a00'),
      emissiveIntensity: 0.34,
    });
    this.skins = SKINS.map(s => {
      const g = paint(sphere(BALL_SHOWN, 32, 24), s.main);
      if (!s.paint) return merge([g, paint(ring(BALL_SHOWN * 0.985, 0.004, Math.PI * 2, 40), '#ffe9c9')]);
      const p = g.attributes.position!,
        c = g.attributes.color!;
      for (let i = 0; i < p.count; i++) {
        C1.set(s.paint(p.getX(i) / BALL_SHOWN, p.getY(i) / BALL_SHOWN, p.getZ(i) / BALL_SHOWN));
        c.setXYZ(i, C1.r, C1.g, C1.b);
      }
      return g;
    });
    this.mesh = new THREE.Mesh(this.skins[0]!, skin);
    // A darker rim, so that it stands out from every background.
    this.halo = new THREE.Mesh(
      sphere(BALL_SHOWN * 1.2, 20, 14),
      new THREE.MeshBasicMaterial({ color: '#35124a', side: THREE.BackSide, transparent: true, opacity: 0.6 }),
    );
    const soft = drawn(64, 64, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.55, 'rgba(255,255,255,.75)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    });
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#0a0f2c',
        alphaMap: soft,
        map: soft,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
    );
    this.blob.renderOrder = 3;
    const geo = new THREE.BufferGeometry(),
      index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(MOST * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(MOST * 8), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('color', this.col);
    geo.setIndex(index);
    this.trail = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
    );
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 4;
    this.plumb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 1, 6).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }),
    );
    this.plumb.renderOrder = 3;
    this.root.add(this.plumb, this.trail, this.blob, this.halo, this.mesh);
  }

  /** Forget the trail, for example when the ball is picked up for the next serve. */
  cut() {
    this.pts.length = 0;
  }
  /** A shot for show leaves a longer trail for a while: 1 just hit, 0 like any other. */
  fancy = 0;
  private gift = 0;
  private flown = 9;
  /** Just hit, and how much of a gift it is: 0 is an ordinary ball, up to 1. */
  wiggle(gift: number) {
    this.gift = gift;
    this.flown = 0;
  }
  /** The rest of the swipe has made something else of it. */
  rewiggle(gift: number) {
    this.gift = gift;
  }
  /** How hot the shot is: 0 normal, 1 a full smash. */
  burn(k: number) {
    this.heat = k;
  }
  bounce(speed: number) {
    this.squash = clamp(speed / 9, 0.15, 0.6);
  }

  update(
    dt: number,
    x: number,
    y: number,
    z: number,
    top: number,
    side: number,
    vx: number,
    vz: number,
    live: boolean,
    eye: THREE.Vector3,
  ) {
    this.t += dt;
    const shadowX = x,
      shadowZ = z;
    this.flown += dt;
    if (WIGGLE.on && live && this.gift > 0 && this.flown < WIGGLE.for) {
      const k = this.flown / WIGGLE.for,
        off = (WIGGLE.wide * (0.6 + 0.4 * this.gift) * Math.sin(k * WIGGLE.swings * 2 * Math.PI) * (1 - k)) / (Math.hypot(vx, vz) || 1);
      x += vz * off;
      z -= vx * off;
    }
    this.at.set(x, y, z);
    this.squash *= Math.exp(-dt * 26);
    this.mesh.position.set(x, y, z);
    this.halo.position.copy(this.mesh.position);
    this.mesh.scale.set(1 + this.squash * 0.35, 1 - this.squash * 0.5, 1 + this.squash * 0.35).multiplyScalar(nearer(y));
    this.halo.scale.copy(this.mesh.scale);
    // Rolls with its spin.
    const v = Math.hypot(vx, vz);
    if (v > 0.1) {
      this.spin.set(vz / v, 0, -vx / v);
      this.mesh.rotateOnWorldAxis(this.spin, (top * 26 + v * 0.8) * dt);
      this.mesh.rotateOnWorldAxis(UP, -side * 26 * dt);
    }

    const over = Math.abs(x) < TABLE.halfW + 0.02 && Math.abs(z) < TABLE.halfL + 0.02 && y > TABLE.y - 0.01,
      floor = over ? TABLE.y : 0,
      h = Math.max(0, y - BALL.r - floor);
    const size = lerp(0.125, 0.3, clamp(h / 1.6));
    this.blob.position.set(shadowX, floor + 0.004, shadowZ);
    this.blob.scale.set(size, 1, size);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = lerp(0.72, 0.26, clamp(h / 1.6));

    const line = live ? 0.6 * clamp((h - 0.55) / 0.5) : 0;
    this.plumb.visible = line > 0.01;
    this.plumb.position.set(shadowX, floor + 0.005, shadowZ);
    this.plumb.scale.y = Math.max(0.01, h);
    (this.plumb.material as THREE.MeshBasicMaterial).opacity = line;

    // Trail
    spinColor(top, side, C1);
    this.color.lerp(C1, Math.min(1, dt * 30));
    this.fancy = Math.max(0, this.fancy - dt / 1.7);
    const long = 0.17 + 0.16 * this.heat + 0.24 * Math.min(1, this.fancy * 3),
      P = this.pts;
    if (live) {
      const l = P[P.length - 1];
      if (!l || (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2 > 0.0004) P.push({ x, y, z, t: this.t });
    }
    while (P.length && (this.t - P[0]!.t > long || P.length > MOST - 1)) P.shift();
    const n = P.length + 1;
    let k = 0;
    for (let i = 0; i < n && n > 2; i++) {
      const p = i < P.length ? P[i]! : this.at,
        q = i > 0 ? P[i - 1]! : p,
        r = i < P.length - 1 ? P[i + 1]! : this.at;
      T1.set(r.x - q.x, r.y - q.y, r.z - q.z);
      T2.set(eye.x - p.x, eye.y - p.y, eye.z - p.z);
      T1.cross(T2).normalize();
      const age = i < P.length ? clamp((this.t - P[i]!.t) / long) : 0,
        w = BALL_SHOWN * nearer(p.y) * lerp(0.96, 0.1, age) * (1 + 0.4 * this.heat + 0.2 * this.fancy);
      const a = (1 - age) ** 1.3 * (0.72 + 0.25 * this.heat);
      C1.copy(this.color);
      if (this.heat > 0) C1.lerp(C2.set(SPIN.smash).lerp(HOT, clamp(age * 1.5)), this.heat);
      for (const s of [-1, 1]) {
        this.pos.setXYZ(k, p.x + T1.x * w * s, p.y + T1.y * w * s, p.z + T1.z * w * s);
        this.col.setXYZW(k, C1.r, C1.g, C1.b, a);
        k++;
      }
    }
    this.trail.geometry.setDrawRange(0, n > 2 ? (n - 1) * 6 : 0);
    this.pos.needsUpdate = true;
    this.col.needsUpdate = true;
  }
  set visible(v: boolean) {
    this.root.visible = v;
  }
}
const T1 = new THREE.Vector3(),
  T2 = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  C1 = new THREE.Color(),
  C2 = new THREE.Color();
