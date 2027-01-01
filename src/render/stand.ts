// The friends who wait for their turn: they sit right behind the fence, hop when something happens, and throw emojis onto the court,
// always beside the table and never over it.
import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import { Crowd } from './crowd.ts';
import { box, drawn, merge, paint, vinyl } from './shape.ts';

/** Their place in this list goes over the line: add new ones at the end only. */
export const EMOJI = ['👏', '🔥', '😂', '😱', '❤️', '🍅', '🎉', '💐', '👑', '🧦', '🐟', '🍌'] as const;
export const TOMATO = 5;
/** One look for each place in a lobby, so that everybody knows who is who on every phone. */
const LOOKS = [
  { shirt: '#ffd23e', skin: '#c98a5e', hair: '#2c1c17' },
  { shirt: '#ff6fae', skin: '#f3c6a5', hair: '#b5472a' },
  { shirt: '#3fc97c', skin: '#6f4326', hair: '#1d1a24' },
  { shirt: '#4ab4ff', skin: '#e5a97c', hair: '#d9a441' },
  { shirt: '#ef4f4a', skin: '#fbd3b6', hair: '#5a3422' },
  { shirt: '#b48cff', skin: '#9a6138', hair: '#3a2a22' },
  { shirt: '#ffffff', skin: '#e5a97c', hair: '#8c5a30' },
  { shirt: '#ff9440', skin: '#f3c6a5', hair: '#6b3f24' },
] as const;
const look = (id: string) => LOOKS[(Math.max(1, Number(id.replace(/\D/g, '')) || 1) - 1) % LOOKS.length]!;
export const shirt = (id: string) => look(id).shirt;

/** The first ones sit where nothing on the screen is in the way. */
const PLACES = [0.35, 1.02, -0.32, 1.69, -0.99, 2.36],
  Z = -3.56,
  Y = 0.04,
  SIZE = 1.18;
const FLY = 0.85,
  LIE = 1.5,
  GONE = 0.35,
  MOST = 10;
interface Thrown {
  t: number;
  from: THREE.Vector3;
  x: number;
  z: number;
  what: number;
  landed: boolean;
}

export class Stand {
  readonly root = new THREE.Group();
  private seats: (string | null)[] = PLACES.map(() => null);
  private crowd = new Crowd(
    PLACES.map(x => ({ x, y: Y, z: Z, size: SIZE })),
    { colors: ['#ffffff'] },
  );
  private bench: THREE.Mesh;
  private pool: Thrown[] = [];
  private n = 0;
  /** All emojis in the air and on the floor, drawn in one go. */
  private emoji: THREE.InstancedMesh;
  private cells = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
  /** An emoji has come down on the floor. */
  onLand: (what: number, x: number, z: number) => void = () => {};

  constructor() {
    this.bench = new THREE.Mesh(
      merge([
        paint(box(4.2, 0.07, 0.5, 0.02), '#e9e2d2', [0.68, 0.01, Z]),
        paint(box(4.2, 0.3, 0.06, 0.02), '#39507a', [0.68, 0.2, Z - 0.32]),
      ]),
      vinyl(),
    );
    this.bench.receiveShadow = true;
    const n = EMOJI.length,
      map = drawn(96 * n, 96, c => {
        c.font = '74px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        EMOJI.forEach((e, i) => c.fillText(e, 96 * i + 48, 53));
      });
    const flat = new THREE.PlaneGeometry(1, 1);
    flat.setAttribute('cell', this.cells);
    this.emoji = new THREE.InstancedMesh(
      flat,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { map: { value: map } },
        vertexShader: `attribute float cell; varying vec2 p; void main() { p = vec2((uv.x + cell) / ${n}., uv.y); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform sampler2D map; varying vec2 p; void main() { gl_FragColor = texture2D(map, p); if (gl_FragColor.a < .02) discard;
      #include <colorspace_fragment>
    }`,
      }),
      MOST,
    );
    this.emoji.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.emoji.frustumCulled = false;
    this.emoji.renderOrder = 5;
    this.emoji.visible = false;
    this.root.add(this.emoji);
    for (let i = 0; i < MOST; i++) this.pool.push({ t: 9, from: new THREE.Vector3(), x: 0, z: 0, what: 0, landed: true });
    PLACES.forEach((_, i) => this.crowd.show(i, false));
    this.root.add(this.bench, this.crowd.root);
    this.root.visible = false;
  }

  /** Who sits here now. Whoever is already there keeps their seat. Returns whether the stand is needed at all. */
  seat(ids: readonly string[]): boolean {
    this.seats.forEach((id, i) => {
      if (id && !ids.includes(id)) {
        this.seats[i] = null;
        this.crowd.show(i, false);
      }
    });
    for (const id of ids)
      if (!this.seats.includes(id)) {
        const i = this.seats.indexOf(null);
        if (i < 0) break;
        this.seats[i] = id;
        this.crowd.dress(i, look(id));
        this.crowd.show(i, true);
        this.crowd.hop(i, 0.8);
      }
    this.root.visible = ids.length > 0;
    if (!ids.length) for (const p of this.pool) p.t = 9;
    return ids.length > 0;
  }
  has(id: string) {
    return this.seats.includes(id);
  }
  /** Just above somebody's hair. */
  head(id: string, to: THREE.Vector3) {
    const i = this.seats.indexOf(id);
    return to.set(PLACES[Math.max(0, i)]!, Y + 0.83, Z);
  }
  cheer(k: number) {
    this.crowd.cheer(k);
  }
  hop(id: string) {
    const i = this.seats.indexOf(id);
    if (i >= 0) this.crowd.hop(i, 1);
  }

  /** Down onto the floor beside the table, on the side where they sit. */
  throw(id: string, what: number) {
    const i = this.seats.indexOf(id);
    if (i < 0 || !EMOJI[what]) return;
    this.crowd.hop(i, 1);
    const p = this.pool.reduce((a, b) => (b.t > a.t ? b : a)),
      side = PLACES[i]! < 0.5 ? -1 : 1,
      k = this.n++;
    p.what = what;
    p.t = 0;
    p.landed = false;
    p.from.set(PLACES[i]!, Y + 0.95, Z + 0.1);
    p.x = side * (1.72 + 0.42 * Math.abs(Math.sin(k * 12.99)));
    p.z = -2.95 + 1.25 * Math.abs(Math.sin(k * 7.23));
  }

  update(dt: number, ballX: number, ballZ: number, tension: number, camera: THREE.Camera) {
    if (!this.root.visible) return;
    this.crowd.update(dt, ballX, ballZ, tension);
    let n = 0;
    for (const p of this.pool) {
      if (p.t > FLY + LIE) continue;
      p.t += dt;
      const k = clamp(p.t / FLY),
        rest = p.t - FLY;
      if (rest > LIE) continue;
      if (rest >= 0 && !p.landed) {
        p.landed = true;
        this.onLand(p.what, p.x, p.z);
      }
      // Up in an arc, then a little bounce on the floor.
      const size = 0.52 * (rest < 0 ? 0.55 + 0.45 * k + 0.25 * Math.sin(k * Math.PI) : 1) * clamp((LIE - rest) / GONE),
        flat = rest < 0 ? 1 : 1 - 0.3 * Math.exp(-rest * 9) * Math.cos(rest * 24);
      AT.set(p.from.x + (p.x - p.from.x) * k, p.from.y + (0.24 - p.from.y) * k + 2.3 * k * (1 - k), p.from.z + (p.z - p.from.z) * k);
      this.emoji.setMatrixAt(n, M.compose(AT, camera.quaternion, S.set(size / flat, size * flat, 1)));
      this.cells.setX(n++, p.what);
    }
    this.emoji.count = n;
    this.emoji.visible = n > 0;
    if (n) this.emoji.instanceMatrix.needsUpdate = this.cells.needsUpdate = true;
  }
}
const M = new THREE.Matrix4(),
  S = new THREE.Vector3(),
  AT = new THREE.Vector3();
