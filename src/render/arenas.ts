// The six places to play. Everything that does not move is melted into one mesh per arena, so a whole arena costs about a dozen draw calls.
// What the game camera sees: about 2.7 m to each side near you, 5.4 m at the far end, and at the back only the lowest 0.8 m.
import * as THREE from 'three';
import { Rng, clamp } from '../core/math.ts';
import { Crowd, rows, type Fan } from './crowd.ts';
import type { Light } from './stage.ts';
import type { TableLook } from './table.ts';
import { ball, box, cone, disc, drawn, merge, paint, pill, ring, tint, tube, turned, vinyl, type V3 } from './shape.ts';

export type ArenaName = 'hall' | 'forest' | 'disco' | 'beach' | 'champs' | 'orbit';
type G = THREE.BufferGeometry;
type C2 = CanvasRenderingContext2D;

export interface Arena {
  name: ArenaName;
  title: string;
  root: THREE.Group;
  light: Light;
  table: TableLook;
  dust: string;
  /** ball: where it is. tension: 0..1 how long the rally already is. beat: seconds, runs with the music. */
  update(dt: number, ballX: number, ballZ: number, tension: number, beat: number): void;
  cheer(k: number): void;
  /** The first row at the back makes room for friends, or comes back. */
  part(on: boolean): void;
  score(a: number, b: number): void;
  /** Evening: lamps on, sunbeams off. The light itself comes from places.ts. */
  dusk(on: boolean): void;
  dispose(): void;
}

const X = 3.0,
  BACK = -3.35; // the edge of the court
const rand = (seed: number) => new Rng(seed);

class Build {
  root = new THREE.Group();
  solid: G[] = [];
  crowd: Crowd | null = null;
  moving: ((dt: number, t: number, tension: number, beat: number, ballX: number, ballZ: number) => void)[] = [];
  /** Only there by day, or only in the evening. */
  day: THREE.Object3D[] = [];
  night: THREE.Object3D[] = [];
  dusky: ((on: boolean) => void)[] = [];
  private junk: { dispose(): void }[] = [];
  add(...g: G[]) {
    this.solid.push(...g);
  }
  keep<T extends { dispose(): void }>(x: T): T {
    this.junk.push(x);
    return x;
  }
  mesh(geo: G, mat: THREE.Material, o: { cast?: boolean; receive?: boolean; order?: number; at?: V3 } = {}) {
    const m = new THREE.Mesh(this.keep(geo), this.keep(mat));
    m.castShadow = o.cast ?? false;
    m.receiveShadow = o.receive ?? true;
    m.renderOrder = o.order ?? 0;
    if (o.at) m.position.set(...o.at);
    this.root.add(m);
    return m;
  }
  ground(w: number, d: number, map: THREE.Texture, o: { rough?: number; y?: number; z?: number } = {}) {
    this.keep(map);
    return this.mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.7 }),
      { at: [0, o.y ?? 0, o.z ?? -0.8] },
    );
  }
  /** A picture lying on the floor: light patches, lines, shadows of leaves. */
  decal(w: number, d: number, at: V3, map: THREE.Texture, o: { opacity?: number; add?: boolean } = {}) {
    this.keep(map);
    return this.mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        opacity: o.opacity ?? 1,
        blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      { at, receive: false, order: 1 },
    );
  }
  /** Lamps for the evening: glowing bulbs, and the light they throw on the floor. */
  lamps(at: V3[], color: string, pool: number, o: { r?: number; strength?: number } = {}) {
    const bulbs = this.mesh(
      merge(at.map(p => paint(ball(o.r ?? 0.06, 10, 8), '#ffffff', p))),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6) }),
      { receive: false },
    );
    const glow = this.keep(
      drawn(128, 128, (c, W) => {
        const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, W, W);
      }),
    );
    const pools = this.mesh(
      merge(at.map(p => new THREE.PlaneGeometry(pool, pool).rotateX(-Math.PI / 2).translate(p[0], 0.024, p[2]))),
      new THREE.MeshBasicMaterial({
        map: glow,
        color,
        transparent: true,
        depthWrite: false,
        opacity: o.strength ?? 0.5,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
      { receive: false, order: 1 },
    );
    this.night.push(bulbs, pools);
    return bulbs;
  }
  private people: { fans: Fan[]; colors: string[]; critters: boolean } | null = null;
  seat(fans: Fan[], colors: string[], critters = false) {
    this.people = { fans, colors, critters };
  }
  /** The umpire sits with the crowd, so that all of them are drawn together. */
  sit(umpire: Fan, critter: boolean) {
    const p = this.people;
    if (p && p.critters === critter) p.fans = [...p.fans, umpire];
    else {
      const alone = new Crowd([umpire], { colors: ['#ffffff'], critters: critter });
      this.root.add(alone.root);
      this.keep(alone);
      this.moving.push((dt, _t, _k, _b, x, z) => alone.update(dt, x, z, 0));
    }
    if (p) {
      this.crowd = new Crowd(p.fans, p);
      this.root.add(this.crowd.root);
    }
  }

  done(
    o: Pick<Arena, 'name' | 'title' | 'light' | 'table' | 'dust'> & { umpire: { shirt: string; hat?: string; critter?: boolean } },
  ): Arena {
    const board = umpire(this, o.umpire);
    if (this.solid.length) {
      const m = this.mesh(merge(this.solid), vinyl({ roughness: 0.72, rim: 0.16 }), { cast: true });
      m.frustumCulled = false;
    }
    let t = 0;
    const { crowd, moving, junk, root, day, night, dusky } = this,
      dusk = (on: boolean) => {
        for (const m of day) m.visible = !on;
        for (const m of night) m.visible = on;
        for (const f of dusky) f(on);
      };
    dusk(false);
    return {
      ...o,
      root,
      update(dt, bx, bz, tension, beat) {
        t += dt;
        crowd?.update(dt, bx, bz, tension);
        for (const f of moving) f(dt, t, tension, beat, bx, bz);
      },
      cheer(k) {
        crowd?.cheer(k);
      },
      part(on) {
        crowd?.part(on);
      },
      score: board.score,
      dusk,
      dispose() {
        crowd?.dispose();
        for (const j of junk) j.dispose();
        root.removeFromParent();
      },
    };
  }
}

/** Sits by the net and turns the cards of the scoreboard. */
function umpire(b: Build, o: { shirt: string; hat?: string; critter?: boolean }) {
  const x = -2.35,
    z = -0.35;
  b.add(
    paint(box(0.62, 0.05, 0.9, 0.02), '#e9e2d2', [x, 0.52, z]),
    paint(box(0.56, 0.5, 0.05, 0.02), '#39507a', [x, 0.26, z - 0.3]),
    paint(box(0.56, 0.5, 0.05, 0.02), '#39507a', [x, 0.26, z + 0.3]),
  );
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const c = cv.getContext('2d')!,
    map = b.keep(new THREE.CanvasTexture(cv));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const score = (p: number, q: number) => {
    c.fillStyle = '#20242f';
    c.fillRect(0, 0, 256, 128);
    (
      [
        [p, '#ff7a1a'],
        [q, '#1f6fd0'],
      ] as const
    ).forEach(([n, color], i) => {
      const at = 12 + i * 122;
      c.fillStyle = '#fff';
      c.beginPath();
      c.roundRect(at, 12, 110, 104, 10);
      c.fill();
      c.fillStyle = color;
      c.fillRect(at, 100, 110, 10);
      c.fillStyle = '#1b1e28';
      c.font = '800 88px "Paytone One", system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(n), at + 55, 58);
      c.fillStyle = 'rgba(0,0,0,.16)';
      c.fillRect(at, 58, 110, 3);
    });
    map.needsUpdate = true;
  };
  score(0, 0);
  const board = b.mesh(new THREE.PlaneGeometry(0.66, 0.33), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), {
    at: [x + 0.12, 0.74, z + 0.06],
  });
  board.rotation.set(-0.5, 0.38, 0, 'YXZ');
  const plate = b.mesh(paint(box(0.7, 0.37, 0.05, 0.02), '#20242f', [0, 0, -0.028]), vinyl(), { cast: true });
  plate.position.copy(board.position);
  plate.rotation.copy(board.rotation);
  b.sit(
    {
      x: x - 0.55,
      y: 0.36,
      z,
      size: 1.08,
      shirt: o.shirt,
      calm: true,
      ...(o.critter ? {} : { skin: '#e5a97c', hair: o.hat ?? '#d8d8dc' }),
    },
    !!o.critter,
  );
  b.add(paint(tube(0.05, 0.16, 0.36, 12), '#39507a', [x - 0.55, 0.18, z]));
  return { score };
}

/** Low fence panels around the court, with writing. */
function panels(b: Build, o: { color: string; ink: string; edge?: string; h?: number; text?: string; glow?: boolean; fromZ?: number }) {
  const h = o.h ?? 0.44,
    n = 3,
    w = (X * 2) / n,
    map = b.keep(
      drawn(1024, 160, (c, W, H) => {
        c.fillStyle = o.color;
        c.fillRect(0, 0, W, H);
        c.fillStyle = 'rgba(255,255,255,.08)';
        for (let i = -2; i < 12; i++) {
          c.beginPath();
          c.moveTo(i * 110, H);
          c.lineTo(i * 110 + 50, H);
          c.lineTo(i * 110 + 130, 0);
          c.lineTo(i * 110 + 80, 0);
          c.fill();
        }
        c.fillStyle = o.ink;
        c.font = '400 92px "Paytone One", system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(o.text ?? 'PADDLE CHAMPS', W / 2, H / 2 + 6);
        c.fillStyle = o.edge ?? o.ink;
        c.fillRect(0, 0, W, 9);
      }),
    );
  const mat = b.keep(
    new THREE.MeshStandardMaterial({
      map,
      roughness: 0.7,
      ...(o.glow ? { emissive: new THREE.Color('#ffffff'), emissiveMap: map, emissiveIntensity: 0.55 } : {}),
    }),
  );
  const flat = b.keep(new THREE.PlaneGeometry(w - 0.05, h));
  const put = (x: number, z: number, turn: number, len = w) => {
    const m = new THREE.Mesh(flat, mat);
    m.position.set(x + Math.sin(turn) * 0.026, h / 2 + 0.03, z + Math.cos(turn) * 0.026);
    m.rotation.y = turn;
    m.scale.x = len / w;
    m.receiveShadow = true;
    b.root.add(m);
    b.add(paint(box(len - 0.03, h + 0.02, 0.045, 0.012), o.color, [x, h / 2 + 0.03, z], 1, [0, turn, 0]));
  };
  for (let i = 0; i < n; i++) put(-X + w * (i + 0.5), BACK, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(s * X, BACK + 1.0 + i * 1.98, (-s * Math.PI) / 2, 1.96);
  return map;
}

const planks = (o: { base: [number, number, number]; vary: number; n: number; len: number; seam: string; w?: number; seed?: number }) =>
  drawn(
    o.w ?? 1024,
    o.w ?? 1024,
    (c, W, H) => {
      const r = rand(o.seed ?? 5),
        h = H / o.n;
      for (let i = 0; i < o.n; i++)
        for (let x = -r.next() * o.len; x < W; x += o.len) {
          const k = 1 + (r.next() - 0.5) * o.vary,
            [R, Gr, B] = o.base;
          c.fillStyle = `rgb(${R * k},${Gr * k},${B * k})`;
          c.fillRect(x, i * h, o.len, h);
          c.strokeStyle = `rgba(60,30,10,${0.05 + r.next() * 0.05})`;
          c.lineWidth = 1.5;
          for (let g = 0; g < 3; g++) {
            const y = i * h + h * r.next();
            c.beginPath();
            c.moveTo(x, y);
            c.bezierCurveTo(x + o.len * 0.3, y + 5, x + o.len * 0.6, y - 5, x + o.len, y);
            c.stroke();
          }
          c.fillStyle = o.seam;
          c.fillRect(x, i * h, 2.5, h);
        }
      c.fillStyle = o.seam;
      for (let i = 0; i <= o.n; i++) c.fillRect(0, i * h - 1.5, W, 3);
    },
    { repeat: [1, 1] },
  );

const speckle = (c: C2, W: number, H: number, n: number, colors: string[], r0: number, r1: number, seed = 3) => {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r.pick(colors);
    c.beginPath();
    c.ellipse(r.next() * W, r.next() * H, r.range(r0, r1), r.range(r0, r1) * 0.7, r.next() * 3, 0, 7);
    c.fill();
  }
};

// ---- 1. The village hall: honey-coloured floor, sun through tall windows, tea and cake --------------------------------

function hall(): Arena {
  const b = new Build(),
    wood = planks({ base: [188, 147, 108], vary: 0.12, n: 16, len: 330, seam: 'rgba(96,62,34,.36)' });
  wood.repeat.set(4, 4);
  b.ground(16, 15, wood, { rough: 0.42 });
  b.decal(
    9.6,
    9.6,
    [0, 0.003, -0.6],
    drawn(1024, 1024, (c, W) => {
      // the lines of all the other sports played here
      const m = W / 9.6;
      c.translate(W / 2, W / 2);
      c.lineWidth = 0.05 * m;
      c.strokeStyle = 'rgba(38,92,170,.5)';
      c.beginPath();
      c.arc(0, 0, 3.9 * m, 0, 7);
      c.stroke();
      c.strokeStyle = 'rgba(255,248,230,.62)';
      c.strokeRect(-2.75 * m, -4.3 * m, 5.5 * m, 9 * m);
      c.strokeStyle = 'rgba(190,56,46,.42)';
      c.beginPath();
      c.moveTo(-4.8 * m, -2.2 * m);
      c.lineTo(4.8 * m, -2.2 * m);
      c.stroke();
    }),
  );
  b.lamps(
    [
      [-2.75, 1.0, -3.1],
      [2.75, 1.0, -3.1],
      [-2.75, 1.0, -0.9],
      [2.75, 1.0, -0.9],
      [-2.75, 1.0, 1.3],
      [2.75, 1.0, 1.3],
      [-1.4, 0.95, 3.6],
      [1.4, 0.95, 3.6],
    ],
    '#ffb45a',
    3.4,
    { r: 0.075, strength: 0.42 },
  );
  const beams = b.decal(
    9,
    8,
    [0.3, 0.005, -0.8],
    drawn(512, 512, (c, W, H) => {
      // sun through the windows
      c.filter = 'blur(5px)';
      c.fillStyle = '#ffe2a6';
      for (let i = 0; i < 3; i++)
        for (let u = 0; u < 2; u++)
          for (let v = 0; v < 3; v++) {
            const x = 40 + i * 165 + u * 52 + v * 14,
              y = 60 + v * 122;
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + 44, y);
            c.lineTo(x + 58, y + 110);
            c.lineTo(x + 14, y + 110);
            c.fill();
          }
      void W;
      void H;
    }),
    { opacity: 0.2, add: true },
  );
  b.day.push(beams);
  panels(b, { color: '#1f5f57', ink: '#f6ead0', h: 0.42 });
  // Stage front with a red curtain, benches, tea table.
  b.add(paint(box(12, 0.8, 0.12, 0.02), '#8d5a35', [0, 0.4, -5.0]), paint(box(12, 0.06, 0.8, 0.02), '#a86e42', [0, 0.82, -5.3]));
  for (let i = -18; i <= 18; i++) b.add(paint(tube(0.17, 0.19, 1.1, 10), i % 2 ? '#b8323a' : '#a62a33', [i * 0.33, 1.38, -5.55]));
  for (const s of [-1, 1])
    for (let r = 0; r < 3; r++)
      b.add(
        paint(box(0.42, 0.05, 4.9, 0.02), '#a86e42', [s * (3.62 + r * 0.66), 0.2 + r * 0.2, -0.95]),
        paint(box(0.5, 0.2 + r * 0.2, 0.08, 0.02), '#6f4a30', [s * (3.62 + r * 0.66), 0.1 + r * 0.1, -3.1]),
        paint(box(0.5, 0.2 + r * 0.2, 0.08, 0.02), '#6f4a30', [s * (3.62 + r * 0.66), 0.1 + r * 0.1, 1.2]),
      );
  const tea: V3 = [2.45, 0, -2.55];
  b.add(
    paint(box(0.86, 0.04, 0.6, 0.015), '#ffffff', [tea[0], 0.5, tea[2]]),
    paint(box(0.9, 0.2, 0.64, 0.02), '#f0d3d3', [tea[0], 0.41, tea[2]]),
  );
  for (const x of [-0.36, 0.36]) b.add(paint(tube(0.025, 0.025, 0.4, 8), '#6f4a30', [tea[0] + x, 0.2, tea[2]]));
  b.add(
    paint(
      turned(
        [
          [0.001, 0],
          [0.1, 0.01],
          [0.13, 0.08],
          [0.1, 0.17],
          [0.03, 0.2],
          [0.001, 0.2],
        ],
        18,
      ),
      '#d8dde6',
      [tea[0] - 0.24, 0.52, tea[2] - 0.06],
    ),
    paint(ring(0.05, 0.013), '#d8dde6', [tea[0] - 0.38, 0.62, tea[2] - 0.06]),
    paint(ball(0.022), '#b8323a', [tea[0] - 0.24, 0.74, tea[2] - 0.06]),
  );
  b.add(
    paint(tube(0.15, 0.15, 0.09, 24), '#f7d9a4', [tea[0] + 0.12, 0.565, tea[2]]),
    paint(tube(0.153, 0.153, 0.035, 24), '#fff6ee', [tea[0] + 0.12, 0.62, tea[2]]),
  );
  for (let i = 0; i < 7; i++)
    b.add(paint(ball(0.021, 8, 6), '#d8314a', [tea[0] + 0.12 + Math.cos(i * 0.9) * 0.1, 0.65, tea[2] + Math.sin(i * 0.9) * 0.1]));
  for (const [x, z] of [
    [0.3, 0.2],
    [-0.05, 0.2],
    [0.34, -0.2],
  ] as const)
    b.add(
      paint(
        turned(
          [
            [0.02, 0],
            [0.034, 0.012],
            [0.044, 0.055],
          ],
          14,
        ),
        '#ffffff',
        [tea[0] + x, 0.52, tea[2] + z],
      ),
      paint(disc(0.038, 14), '#9a5a2c', [tea[0] + x, 0.566, tea[2] + z]),
    );
  // The hall cat sleeps through everything.
  const cat: V3 = [-2.5, 0, -2.75];
  b.add(paint(tube(0.3, 0.32, 0.09, 24), '#c2443e', [cat[0], 0.045, cat[2]], [1, 1, 0.85]));
  const puss = b.mesh(
    merge([
      paint(ball(0.2, 18, 12), '#4b4650', [0, 0.1, 0], [1.05, 0.58, 0.85]),
      paint(ball(0.1, 14, 10), '#4b4650', [0.15, 0.12, 0.1], [1.05, 0.85, 0.95]),
      ...[-1, 1].map(s => paint(cone(0.034, 0.06, 6), '#4b4650', [0.15 + s * 0.055, 0.21, 0.09])),
      paint(ring(0.17, 0.032, 2.6, 16).rotateX(Math.PI / 2), '#5d5763', [0, 0.05, 0.02], 1, [0, -0.6, 0]),
      paint(ball(0.03, 8, 6), '#e9a0a8', [0.19, 0.12, 0.19], 0.55),
    ]),
    vinyl({ roughness: 0.9, rim: 0.4 }),
    { cast: true, at: [cat[0], 0.08, cat[2]] },
  );
  b.moving.push((_dt, t) => {
    puss.scale.y = 1 + Math.sin(t * 1.6) * 0.045;
  });
  b.seat(
    [
      ...rows({ x: 3.62, z: 0, along: 'z', from: -2.95, to: 1.0, gap: 0.56, rows: 3, back: 0.66, rise: 0.2, y: 0.23, miss: 0.14 }),
      ...rows({ x: -3.62, z: 0, along: 'z', from: -2.95, to: 1.0, gap: 0.56, rows: 3, back: -0.66, rise: 0.2, y: 0.23, miss: 0.14 }),
      ...rows({ x: 0, z: -3.95, along: 'x', from: -2.6, to: 2.6, gap: 0.62, rows: 1, back: 0, rise: 0, miss: 0.1 }).map(f => ({
        ...f,
        size: 0.88,
      })),
    ],
    ['#5b7fa8', '#a8584f', '#d8b25e', '#6f9a72', '#8a6fa0', '#d9d0bd', '#4d5e78'],
  );
  return b.done({
    name: 'hall',
    title: 'Village Hall',
    dust: '#f1d9b5',
    umpire: { shirt: '#2f3e63' },
    table: { top: '#1f6fd0', line: '#ffffff', frame: '#184f9a', leg: '#3a4256', net: '#ffffff' },
    light: { sun: '#ffe7c2', sunPower: 2.7, from: [-3.4, 6.4, 3.0], sky: '#e4ecff', ground: '#c08a5a', fill: 0.95, back: '#6f4a30' },
  });
}

// ---- 2. A deck in the forest: animals on tree stumps ---------------------------------------------------------------

function tree(x: number, z: number, h: number, r: number, green: string, seed: number): G[] {
  const k = rand(seed),
    out = [paint(tube(0.1, 0.17, h * 0.5, 9), '#7a5136', [x, h * 0.25, z])];
  for (let i = 0; i < 4; i++)
    out.push(
      tint(
        paint(cone(r * (1 - i * 0.2), h * 0.36, 11), green, [x + k.range(-0.03, 0.03), h * (0.42 + i * 0.17), z], 1, [0, k.next() * 6, 0]),
        (_x, y) => 0.8 + 0.09 * i + 0.12 * clamp((y - h * 0.3) / h),
      ),
    );
  return out;
}
function forest(): Arena {
  const b = new Build(),
    grass = drawn(
      1024,
      1024,
      (c, W, H) => {
        c.fillStyle = '#5c9c4a';
        c.fillRect(0, 0, W, H);
        speckle(c, W, H, 420, ['rgba(74,140,62,.5)', 'rgba(116,176,84,.45)', 'rgba(60,118,58,.4)'], 14, 60);
        speckle(c, W, H, 260, ['#ffe27a', '#ffffff', '#ff9db0', '#8dc66b'], 2, 4, 8);
      },
      { repeat: [2, 2] },
    );
  b.ground(18, 16, grass, { rough: 0.95, y: -0.05 });
  const deck = planks({ base: [152, 118, 90], vary: 0.17, n: 11, len: 700, seam: 'rgba(48,28,16,.75)', seed: 12 });
  deck.repeat.set(1.5, 1.9);
  b.keep(deck);
  b.mesh(new THREE.BoxGeometry(6.3, 0.12, 7.6).translate(0, -0.06, 0), new THREE.MeshStandardMaterial({ map: deck, roughness: 0.75 }), {
    at: [0, 0.006, 0.3],
  });
  for (const s of [-1, 1]) {
    b.add(paint(tube(0.09, 0.09, 7.7, 10), '#7a5136', [s * 3.14, 0.05, 0.3], 1, [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 4; i++) b.add(paint(tube(0.065, 0.075, 0.62, 10), '#8a5d3c', [s * X, 0.31, BACK + 0.1 + i * 1.8]));
    for (const y of [0.24, 0.48]) b.add(paint(tube(0.042, 0.042, 5.6, 8), '#a8744a', [s * X, y, BACK + 2.8], 1, [Math.PI / 2, 0, 0]));
  }
  b.add(paint(tube(0.09, 0.09, 6.4, 10), '#7a5136', [0, 0.05, BACK - 0.15], 1, [0, 0, Math.PI / 2]));
  for (let i = 0; i < 5; i++) b.add(paint(tube(0.065, 0.075, 0.62, 10), '#8a5d3c', [-X + i * 1.5, 0.31, BACK]));
  for (const y of [0.24, 0.48]) b.add(paint(tube(0.042, 0.042, X * 2, 8), '#a8744a', [0, y, BACK], 1, [0, 0, Math.PI / 2]));
  const sign = b.mesh(
    new THREE.PlaneGeometry(2.3, 0.4),
    new THREE.MeshStandardMaterial({
      map: b.keep(
        drawn(768, 134, (c, W, H) => {
          c.fillStyle = '#c99462';
          c.fillRect(0, 0, W, H);
          c.strokeStyle = 'rgba(90,50,20,.35)';
          c.lineWidth = 3;
          for (let y = 20; y < H; y += 26) {
            c.beginPath();
            c.moveTo(0, y);
            c.bezierCurveTo(W * 0.3, y + 9, W * 0.6, y - 9, W, y);
            c.stroke();
          }
          c.fillStyle = '#4a2a16';
          c.font = '400 78px "Paytone One", system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('PADDLE CHAMPS', W / 2, H / 2 + 5);
        }),
      ),
      roughness: 0.8,
    }),
    { at: [0, 0.37, BACK + 0.075] },
  );
  sign.castShadow = true;
  const k = rand(9);
  for (const [x, z, h] of [
    [-4.9, -2.2, 3],
    [-5.6, -4, 3.6],
    [-3.9, -5.0, 3.2],
    [-1.6, -5.4, 3.3],
    [0.9, -5.5, 3.6],
    [3.0, -5.1, 3],
    [5.0, -4.2, 3.7],
    [5.5, -2.0, 3.1],
    [-4.8, 0.2, 2.8],
    [5.0, 0.4, 3.0],
    [-6.6, -1.2, 3.8],
    [6.8, -3, 3.8],
    [-4.4, 2.4, 3],
    [4.4, 2.6, 3],
  ] as const)
    b.add(...tree(x, z, h, 0.85 + k.next() * 0.25, k.pick(['#2f7a4a', '#3b8a4d', '#276b45', '#4b9650']), Math.floor(k.next() * 999)));
  // Stumps for the audience, a wood pile, an axe, mushrooms, lanterns.
  const fans: Fan[] = [];
  for (const [x, z, y] of [
    [-3.55, -2.6, 0.3],
    [-3.7, -1.75, 0.24],
    [-3.55, -0.9, 0.3],
    [-4.2, -1.3, 0.42],
    [-3.75, 0.0, 0.26],
    [3.6, -2.7, 0.26],
    [3.7, -1.9, 0.32],
    [3.55, -1.05, 0.24],
    [4.25, -1.5, 0.44],
    [3.75, -0.1, 0.3],
    [-1.9, -3.9, 0.08],
    [-0.9, -4.0, 0.1],
    [1.0, -3.95, 0.08],
    [2.0, -3.9, 0.12],
    [-4.3, -3.1, 0.4],
    [4.35, -3.2, 0.36],
  ] as const) {
    b.add(
      paint(tube(0.2, 0.23, y, 12), '#8a5d3c', [x, y / 2, z]),
      paint(disc(0.2, 16), '#e0b887', [x, y + 0.004, z]),
      paint(ring(0.11, 0.008, 6.3, 16).rotateX(Math.PI / 2), '#b88754', [x, y + 0.004, z]),
    );
    fans.push({ x, y, z, size: 0.86 + k.next() * 0.22 });
  }
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 4 - r; i++)
      b.add(
        paint(tube(0.13, 0.13, 0.8, 12), '#8a5d3c', [2.35 + 0, 0.13 + r * 0.225, -2.95 + (i + r * 0.5) * 0.265 - 0.2], 1, [
          0,
          0,
          Math.PI / 2,
        ]),
        paint(tube(0.112, 0.112, 0.812, 12), '#e6c292', [2.35, 0.13 + r * 0.225, -2.95 + (i + r * 0.5) * 0.265 - 0.2], 1, [
          0,
          0,
          Math.PI / 2,
        ]),
      );
  b.add(
    paint(tube(0.2, 0.24, 0.3, 14), '#8a5d3c', [-2.5, 0.15, -2.8]),
    paint(disc(0.2, 16), '#e6c292', [-2.5, 0.304, -2.8]),
    paint(tube(0.022, 0.026, 0.62, 8), '#d9a25f', [-2.35, 0.52, -2.8], 1, [0, 0, -0.62]),
    paint(box(0.16, 0.1, 0.035, 0.01), '#c9d2de', [-2.5, 0.33, -2.8], 1, [0, 0, -0.62]),
    paint(box(0.05, 0.11, 0.05, 0.01), '#c2443e', [-2.44, 0.36, -2.8], 1, [0, 0, -0.62]),
  );
  for (let i = 0; i < 16; i++) {
    const s = i % 2 ? 1 : -1,
      x = s * k.range(3.35, 5),
      z = k.range(-4.6, 1.2),
      r = k.range(0.05, 0.11);
    b.add(
      paint(tube(r * 0.35, r * 0.45, r * 1.2, 8), '#fff4e2', [x, r * 0.6, z]),
      paint(new THREE.SphereGeometry(r, 12, 7, 0, 6.3, 0, 1.6), k.pick(['#e2463a', '#e8a13c']), [x, r * 1.0, z]),
    );
  }
  for (let i = 0; i < 26; i++) {
    const s = i % 2 ? 1 : -1,
      x = s * k.range(3.3, 6),
      z = k.range(-5, 1.6),
      r = k.range(0.1, 0.26);
    b.add(tint(paint(ball(r, 9, 7), k.pick(['#4a9448', '#6db35a', '#8a93a0']), [x, r * 0.35, z], [1, 0.8, 1]), (_x, y) => 0.8 + y));
  }
  const leaves = b.decal(
    11,
    11,
    [0, 0.016, -0.8],
    drawn(512, 512, (c, W, H) => {
      c.filter = 'blur(7px)';
      speckle(c, W, H, 70, ['rgba(20,40,50,.5)'], 14, 44, 21);
    }),
    { opacity: 0.55 },
  );
  b.moving.push((_dt, t) => {
    leaves.position.x = Math.sin(t * 0.5) * 0.09;
    leaves.position.z = -0.8 + Math.sin(t * 0.37) * 0.07;
  });
  // Night: lanterns on the posts, fireflies over the deck.
  b.lamps(
    [
      [-X, 0.7, BACK + 0.1],
      [X, 0.7, BACK + 0.1],
      [-X, 0.7, BACK + 1.9],
      [X, 0.7, BACK + 1.9],
      [-X, 0.7, BACK + 3.7],
      [X, 0.7, BACK + 3.7],
      [-X, 0.7, BACK + 5.5],
      [X, 0.7, BACK + 5.5],
    ],
    '#ffcf6b',
    2.6,
    { r: 0.085, strength: 0.55 },
  );
  b.day.push(leaves);
  const flies = [0, 1, 2].map(i => {
    const m = b.mesh(
      merge(
        Array.from({ length: 9 }, (_, q) =>
          paint(ball(0.018, 6, 5), '#ffffff', [k.range(-2.7, 2.7), k.range(0.15, 0.6), k.range(-3, 3.8) + q * 0]),
        ),
      ),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#d9ff7a').multiplyScalar(1.4), transparent: true }),
      { receive: false },
    );
    b.night.push(m);
    return { m, i };
  });
  b.moving.push((_dt, t) => {
    for (const { m, i } of flies) {
      m.position.set(Math.sin(t * 0.5 + i * 2) * 0.35, Math.sin(t * 0.8 + i) * 0.12, Math.cos(t * 0.4 + i * 3) * 0.35);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.7 + i * 2.1));
    }
  });
  b.seat(fans, ['#8a5a3a'], true);
  return b.done({
    name: 'forest',
    title: 'Forest Deck',
    dust: '#d8c3a3',
    umpire: { shirt: '#6d4a34', critter: true },
    table: { top: '#1d8a6b', line: '#ffffff', frame: '#7a5136', leg: '#5a3a26', net: '#ffffff' },
    light: { sun: '#fff0c4', sunPower: 2.8, from: [-3.0, 7, 2.6], sky: '#d6f0ff', ground: '#5f8a4a', fill: 0.9, back: '#3d6b45' },
  });
}

// ---- 3. Roof of the record shop at night: a dance floor that plays along ----------------------------------------------

function disco(): Arena {
  const b = new Build();
  const city = drawn(1024, 1024, (c, W, H) => {
    c.fillStyle = '#171233';
    c.fillRect(0, 0, W, H);
    const r = rand(4);
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(r.next() * 16) * 64,
        y = Math.floor(r.next() * 16) * 64,
        w = r.range(38, 58);
      c.fillStyle = r.pick(['#231b4d', '#2b2058', '#1d173f']);
      c.fillRect(x + 4, y + 4, w, w);
      for (let q = 0; q < 9; q++) {
        c.fillStyle = r.pick(['#ffd98a', '#ffb45c', '#8ad8ff', '#ff8ac6', '#3a2f6b', '#3a2f6b']);
        c.fillRect(x + 8 + (q % 3) * 14, y + 8 + Math.floor(q / 3) * 14, 6, 7);
      }
    }
  });
  b.keep(city);
  b.mesh(new THREE.PlaneGeometry(30, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: city }), {
    at: [0, -4, -5],
    receive: false,
  });
  const u = { t: { value: 0 }, beat: { value: 0 }, hot: { value: 0 } };
  // The floor: dark tiles that light up in waves. Calm around the table, so that the ball stays easy to see.
  const mat = b.keep(new THREE.MeshStandardMaterial({ color: '#2a2150', roughness: 0.32 }));
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { t: u.t, beat: u.beat, hot: u.hot });
    s.vertexShader =
      'varying vec3 at;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader =
      `uniform float t, beat, hot; varying vec3 at;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }\n` +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      vec2 q = at.xz / .62, id = floor(q), f = fract(q) - .5; float edge = smoothstep(.5, .455, max(abs(f.x), abs(f.y)));
      float far = smoothstep(1.4, 3.1, max(abs(at.x) * 1.0, abs(at.z + .2) * .72)), r = hash(id + floor(beat * 2.) * .13);
      vec3 hue = mix(mix(vec3(1., .16, .62), vec3(.32, .2, 1.), hash(id)), vec3(.08, .85, .9), step(.62, hash(id + 7.)));
      float wave = .5 + .5 * sin(length(id) * .9 - beat * 3.1416 * 2.), pulse = pow(1. - fract(beat), 2.);
      totalEmissiveRadiance += hue * edge * (.05 + far * (.12 + .5 * step(.6, r) * (.35 + .65 * pulse) + .4 * hot * wave)) + vec3(.35, .2, .8) * (1. - edge) * .1;
      vec2 spin = mat2(cos(t * .3), -sin(t * .3), sin(t * .3), cos(t * .3)) * at.xz; vec2 g = fract(spin * .95) - .5; totalEmissiveRadiance += vec3(.9, .85, 1.) * smoothstep(.13, .06, length(g)) * .13 * (.4 + .6 * far);
      #include <emissivemap_fragment>`,
      );
  };
  b.mesh(new THREE.BoxGeometry(10.4, 0.3, 9.6).translate(0, -0.15, 0), mat, { at: [0, 0, 0.6] });
  // Parapet with neon, speakers, the DJ's desk, plants, string of lamps.
  const neon = (geo: G, color: string, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]) => {
    const m = b.mesh(
      paint(geo, '#ffffff', at, 1, turn),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) }),
      { receive: false },
    );
    return m;
  };
  b.add(paint(box(10.6, 0.5, 0.22, 0.04), '#3b2f6e', [0, 0.25, -4.25]));
  for (const s of [-1, 1]) b.add(paint(box(0.22, 0.5, 9.4, 0.04), '#3b2f6e', [s * 5.25, 0.25, 0.5]));
  neon(tube(0.028, 0.028, 10.2, 8), '#ff3d9a', [0, 0.54, -4.25], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) neon(tube(0.028, 0.028, 9, 8), s < 0 ? '#25e6c8' : '#7a5cff', [s * 5.25, 0.54, 0.4], [Math.PI / 2, 0, 0]);
  panels(b, { color: '#2a1f5c', ink: '#ff6ac1', edge: '#25e6c8', h: 0.4, glow: true });
  const cones: THREE.Mesh[] = [];
  for (const s of [-1, 1])
    for (const [y, r] of [
      [0.32, 0.2],
      [0.82, 0.14],
    ] as const) {
      b.add(paint(box(0.62, 0.62, 0.5, 0.04), '#17142b', [s * 2.45, y, -2.92], y > 0.5 ? [0.85, 0.7, 0.9] : 1));
      cones.push(
        b.mesh(
          merge([
            paint(ring(r, 0.03, 6.3, 24), '#25e6c8'),
            paint(cone(r * 0.95, 0.1, 20), '#3d3765', [0, 0, -0.02], 1, [-Math.PI / 2, 0, 0]),
            paint(ball(r * 0.36, 12, 8), '#ff3d9a', [0, 0, 0.0], [1, 1, 0.6]),
          ]),
          vinyl({ rim: 0.2, emissive: new THREE.Color('#55307a'), emissiveIntensity: 0.4 }),
          { at: [s * 2.45, y + (y > 0.5 ? -0.02 : 0), -2.66] },
        ),
      );
    }
  b.add(paint(box(1.7, 0.62, 0.55, 0.05), '#1d1838', [0, 0.31, -3.85]));
  const decks = [-1, 1].map(s =>
    b.mesh(
      merge([
        paint(tube(0.2, 0.2, 0.02, 30), '#0d0b18'),
        paint(tube(0.07, 0.07, 0.024, 20), s < 0 ? '#ff3d9a' : '#25e6c8'),
        paint(box(0.15, 0.024, 0.02, 0), '#8d86b8', [0.11, 0.001, 0]),
      ]),
      vinyl({ rim: 0.1 }),
      { at: [s * 0.45, 0.635, -3.85] },
    ),
  );
  for (const [x, z] of [
    [-4.6, -3.6],
    [4.6, -3.6],
    [-4.7, 1.2],
    [4.7, 1.2],
  ] as const) {
    b.add(paint(tube(0.22, 0.16, 0.34, 14), '#ff7a5c', [x, 0.17, z]));
    for (let i = 0; i < 9; i++)
      b.add(
        paint(
          ball(0.3, 10, 6),
          i % 2 ? '#2f8f6b' : '#3dae7f',
          [x + Math.cos(i * 0.7) * 0.27, 0.62 + (i % 3) * 0.1, z + Math.sin(i * 0.7) * 0.27],
          [0.95, 0.12, 0.3],
          [0, -i * 0.7, 0.55],
        ),
      );
  }
  b.moving.push((dt, t, tension, beat) => {
    u.t.value = t;
    u.beat.value = beat;
    u.hot.value += (tension - u.hot.value) * dt * 2;
    const p = Math.pow(1 - (beat % 1), 3);
    for (const c of cones) c.scale.setScalar(1 + 0.09 * p);
    for (const d of decks) d.rotation.y -= dt * 3.4;
  });
  b.seat(
    [
      ...rows({ x: 3.5, z: 0, along: 'z', from: -2.9, to: 0.9, gap: 0.62, rows: 2, back: 0.7, rise: 0, miss: 0.12 }),
      ...rows({ x: -3.5, z: 0, along: 'z', from: -2.9, to: 0.9, gap: 0.62, rows: 2, back: -0.7, rise: 0, miss: 0.12 }),
      { x: 0, y: 0.1, z: -4.0 - 0.25, size: 1.05, shirt: '#ffd23e' },
      ...rows({ x: 0, z: -3.75, along: 'x', from: -2.7, to: -1.4, gap: 0.62, rows: 1, back: 0, rise: 0 }),
      ...rows({ x: 0, z: -3.75, along: 'x', from: 1.4, to: 2.7, gap: 0.62, rows: 1, back: 0, rise: 0 }),
    ],
    ['#8d5cff', '#e0559a', '#3fb8c9', '#5a57b8', '#c98b4a', '#7a6ad6'],
  );
  return b.done({
    name: 'disco',
    title: 'Rooftop Disco',
    dust: '#cbb8ff',
    umpire: { shirt: '#ff6ac1' },
    table: { top: '#2b2a8f', line: '#ffffff', frame: '#1c1a5e', leg: '#6a5cff', net: '#ffffff', glow: '#ff7ad1' },
    light: { sun: '#e9dcff', sunPower: 2.3, from: [-2.2, 7, 2.6], sky: '#a99cff', ground: '#6a3fa0', fill: 1.0, back: '#120e28' },
  });
}

// ---- 4. The beach: parasols from above, a brick sandcastle and a crab that keeps the score of nothing ------------------

function beach(): Arena {
  const b = new Build(),
    sand = drawn(
      1024,
      1024,
      (c, W, H) => {
        c.fillStyle = '#efcf95';
        c.fillRect(0, 0, W, H);
        speckle(c, W, H, 200, ['rgba(226,184,120,.35)', 'rgba(255,232,186,.4)'], 20, 90, 6);
        c.strokeStyle = 'rgba(205,160,98,.25)';
        c.lineWidth = 5;
        for (let y = 10; y < H; y += 34) {
          c.beginPath();
          for (let x = 0; x <= W; x += 32) c.lineTo(x, y + Math.sin(x * 0.0245 + y) * 9);
          c.stroke();
        }
        speckle(c, W, H, 420, ['rgba(160,118,70,.35)', 'rgba(255,248,226,.8)'], 1.5, 3, 2);
      },
      { repeat: [2, 2] },
    );
  b.ground(20, 18, sand, { rough: 0.95, y: -0.02 });
  const u = { t: { value: 0 }, dye: { value: new THREE.Color('#ffffff') } };
  b.dusky.push(on => u.dye.value.set(on ? '#ff9d8a' : '#ffffff'));
  const sea = b.mesh(
    new THREE.PlaneGeometry(24, 9).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: u,
      vertexShader:
        'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float t; uniform vec3 dye; varying vec3 at;
    float n(vec2 p) { return sin(p.x * 1.7 + sin(p.y * 1.3 + t * .4)) * sin(p.y * 2.1 + sin(p.x * 1.1 - t * .5)); }
    void main() { float shore = -4.15 + .22 * sin(at.x * .8) + .1 * sin(at.x * 2.1 + t * .3) + .2 * sin(t * .9), d = shore - at.z; if (d < 0.) discard;
      vec3 c = mix(vec3(.5, .9, .86), vec3(.1, .56, .8), smoothstep(0., 2.6, d)); float w = n(at.xz * 2.2) * .5 + .5; c += vec3(.16) * smoothstep(.82, .95, w);
      float foam = smoothstep(.17, .1, d) + smoothstep(.09, .02, abs(d - .52 - .16 * sin(t * .9 + at.x))) * .7; c = mix(c, vec3(1.), clamp(foam, 0., 1.)); gl_FragColor = vec4(c * dye, mix(.55, .96, smoothstep(0., .5, d)));
      #include <colorspace_fragment>
    }`,
    }),
    { at: [0, 0.012, -7], receive: false },
  );
  sea.renderOrder = 1;
  b.moving.push((_dt, t) => {
    u.t.value = t;
  });
  // The court: a boardwalk mat with rope around it.
  const mat = planks({ base: [214, 176, 128], vary: 0.12, n: 13, len: 1024, seam: 'rgba(120,80,40,.5)', seed: 31 });
  mat.repeat.set(1, 1.3);
  b.keep(mat);
  b.mesh(new THREE.BoxGeometry(5.7, 0.05, 7.2).translate(0, -0.02, 0), new THREE.MeshStandardMaterial({ map: mat, roughness: 0.85 }), {
    at: [0, 0.006, 0.35],
  });
  const boards = ['#ff6b5e', '#2fc6c0', '#ffd23e', '#4aa8ff', '#ff9ac0', '#8adf7a'];
  for (let i = 0; i < 7; i++) {
    const x = -X + 0.42 + i * 0.86;
    b.add(
      paint(ball(1, 16, 10), boards[i % 6]!, [x, 0.27, BACK - 0.02], [0.24, 0.44, 0.035], [-0.12, 0, 0.04 * Math.sin(i * 5)]),
      paint(ball(1, 12, 8), '#ffffff', [x, 0.27, BACK + 0.012], [0.045, 0.4, 0.03], [-0.12, 0, 0.04 * Math.sin(i * 5)]),
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      b.add(
        paint(tube(0.045, 0.055, 0.56, 10), '#fff6e2', [s * X, 0.28, BACK + 0.35 + i * 1.72]),
        paint(ball(0.07, 12, 8), i % 2 ? '#ff6b5e' : '#2fc6c0', [s * X, 0.6, BACK + 0.35 + i * 1.72]),
      );
    for (let i = 0; i < 3; i++)
      for (let q = 0; q <= 8; q++) {
        const v = q / 8;
        b.add(paint(ball(0.026, 6, 5), '#e9d2a2', [s * X, 0.5 - 0.17 * 4 * v * (1 - v), BACK + 0.35 + (i + v) * 1.72], [1, 1, 4.2]));
      }
  }
  const parasol = (x: number, z: number, r: number, a: string, c: string, h = 1.15) => {
    const n = 12;
    for (let i = 0; i < n; i++)
      b.add(paint(new THREE.ConeGeometry(r, r * 0.42, 4, 1, false, (i / n) * Math.PI * 2, (Math.PI * 2) / n), i % 2 ? a : c, [x, h, z]));
    b.add(paint(tube(0.025, 0.025, h, 8), '#ffffff', [x, h / 2, z]), paint(ball(0.05, 10, 8), a, [x, h + r * 0.22, z]));
  };
  parasol(-4.35, -2.6, 0.95, '#ff6b5e', '#fff6e8', 1.0);
  parasol(4.45, -2.3, 1.0, '#2fc6c0', '#fff6e8', 1.0);
  parasol(-4.6, -0.2, 0.85, '#ffd23e', '#fff6e8', 0.95);
  parasol(4.8, 0.1, 0.9, '#4aa8ff', '#fff6e8', 0.95);
  const towel = (x: number, z: number, a: string, c: string, turn: number) => {
    for (let i = 0; i < 6; i++)
      b.add(
        paint(
          box(0.62, 0.02, 0.2, 0.004),
          i % 2 ? a : c,
          [x + Math.sin(turn) * (i - 2.5) * 0.2, 0.012, z + Math.cos(turn) * (i - 2.5) * 0.2],
          1,
          [0, turn, 0],
        ),
      );
  };
  towel(-3.75, -3.35, '#4aa8ff', '#ffffff', 0.3);
  towel(3.7, -3.3, '#ff6b5e', '#ffe9b8', -0.35);
  b.lamps(
    [0, 1, 2, 3].flatMap(i => [-X, X].map(x => [x, 0.72, BACK + 0.35 + i * 1.72] as V3)),
    '#ffb066',
    2.2,
    { r: 0.07, strength: 0.4 },
  );
  // Brick's sandcastle, laid in proper brickwork.
  const S: V3 = [2.35, 0, -2.75];
  const sandy = (y: number) => new THREE.Color('#e2b46f').multiplyScalar(0.9 + 0.12 * Math.sin(y * 91));
  for (let r = 0; r < 5; r++)
    for (let i = 0; i < 6; i++)
      for (const [dx, dz, turn] of [
        [(i - 2.5 + (r % 2) * 0.5) * 0.115, 0.3, 0],
        [0.34, (i - 2.5 + (r % 2) * 0.5) * 0.11, Math.PI / 2],
        [-0.34, (i - 2.5 + (r % 2) * 0.5) * 0.11, Math.PI / 2],
      ] as const)
        b.add(paint(box(0.106, 0.052, 0.07, 0.008, 1), sandy(r * 3 + i), [S[0] + dx, 0.03 + r * 0.058, S[2] + dz], 1, [0, turn, 0]));
  for (const [dx, dz] of [
    [-0.34, 0.3],
    [0.34, 0.3],
    [0, -0.05],
  ] as const)
    b.add(
      paint(tube(0.11, 0.13, dz < 0 ? 0.52 : 0.38, 12), '#e8bd7c', [S[0] + dx, dz < 0 ? 0.26 : 0.19, S[2] + dz]),
      paint(cone(0.13, 0.15, 12), '#d99a55', [S[0] + dx, dz < 0 ? 0.59 : 0.45, S[2] + dz]),
    );
  b.add(
    paint(tube(0.008, 0.008, 0.24, 6), '#ffffff', [S[0], 0.74, S[2] - 0.05]),
    paint(box(0.13, 0.08, 0.008, 0), '#ff6b5e', [S[0] + 0.07, 0.82, S[2] - 0.05]),
  );
  const beachball = b.mesh(
    merge(
      [0, 1, 2, 3, 4, 5].map(i =>
        paint(
          new THREE.SphereGeometry(0.19, 6, 14, (i * Math.PI) / 3, Math.PI / 3),
          ['#ff6b5e', '#ffffff', '#4aa8ff', '#ffffff', '#ffd23e', '#ffffff'][i]!,
        ),
      ),
    ),
    vinyl({ rim: 0.3 }),
    { cast: true, at: [-2.4, 0.19, -2.7] },
  );
  b.moving.push((_dt, t) => {
    beachball.rotation.set(0.5, t * 0.2, 0.4 + Math.sin(t * 0.6) * 0.2);
  });
  const palm = (x: number, z: number, h: number, lean: number) => {
    for (let i = 0; i < 7; i++)
      b.add(
        paint(tube(0.085 - i * 0.005, 0.1 - i * 0.005, h / 7 + 0.02, 9), i % 2 ? '#a87a4e' : '#94683f', [
          x + lean * (i / 7) ** 2,
          (h * (i + 0.5)) / 7,
          z,
        ]),
      );
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698;
      b.add(
        tint(
          paint(
            ball(1, 12, 6),
            i % 2 ? '#3f9f5a' : '#56b866',
            [x + lean + Math.cos(a) * 0.62, h - 0.02, z + Math.sin(a) * 0.62],
            [0.72, 0.05, 0.17],
            [0, -a, -0.32],
          ),
          (px, _y, pz) => 0.75 + (0.35 * Math.hypot(px - x - lean, pz - z)) / 1.3,
        ),
      );
    }
    for (let i = 0; i < 3; i++)
      b.add(paint(ball(0.09, 10, 8), '#7a4f2d', [x + lean + Math.cos(i * 2.1) * 0.12, h - 0.12, z + Math.sin(i * 2.1) * 0.12]));
  };
  palm(-5.4, -3.6, 1.5, 0.35);
  palm(5.6, -3.7, 1.6, -0.35);
  palm(-4.1, 1.7, 1.9, -0.3);
  palm(4.3, 1.8, 1.9, 0.3);
  const crab = b.mesh(
    merge([
      paint(ball(0.1, 14, 10), '#ff5a45', [0, 0.07, 0], [1.25, 0.65, 0.9]),
      ...[-1, 1].flatMap(s => [
        paint(ball(0.045, 10, 8), '#ff5a45', [s * 0.16, 0.08, 0.08], [1, 0.8, 1.2]),
        paint(tube(0.008, 0.008, 0.07, 6), '#ff5a45', [s * 0.035, 0.15, 0.03]),
        paint(ball(0.021, 8, 6), '#ffffff', [s * 0.035, 0.185, 0.03]),
        paint(ball(0.011, 6, 5), '#1b1420', [s * 0.035, 0.187, 0.048]),
        ...[-1, 0, 1].map(i => paint(tube(0.009, 0.012, 0.11, 5), '#e2452f', [s * 0.14, 0.035, i * 0.05 - 0.02], 1, [0, 0, s * 0.9])),
      ]),
    ]),
    vinyl(),
    { cast: true },
  );
  let cx = -1.2,
    dir = 1,
    wait = 1;
  b.moving.push((dt, t) => {
    wait -= dt;
    if (wait < 0) {
      cx += dir * dt * 0.55;
      if (cx > 1.6 || cx < -1.6 || wait < -1.4) {
        wait = 0.7 + Math.abs(Math.sin(t * 9)) * 1.4;
        if (Math.sin(t * 5) > -0.2 || Math.abs(cx) > 1.5) dir = cx > 0 ? -1 : 1;
      }
    }
    crab.position.set(cx, wait < 0 ? Math.abs(Math.sin(t * 26)) * 0.012 : 0, -3.05);
    crab.rotation.z = wait < 0 ? Math.sin(t * 26) * 0.07 : 0;
  });
  b.seat(
    [
      ...rows({ x: 3.6, z: 0, along: 'z', from: -2.6, to: 0.9, gap: 0.68, rows: 2, back: 0.75, rise: 0, miss: 0.2 }),
      ...rows({ x: -3.6, z: 0, along: 'z', from: -2.6, to: 0.9, gap: 0.68, rows: 2, back: -0.75, rise: 0, miss: 0.2 }),
      ...rows({ x: 0, z: -3.85, along: 'x', from: -2.2, to: 2.2, gap: 0.8, rows: 1, back: 0, rise: 0, miss: 0.15 }),
    ],
    ['#ff8a7a', '#5ccfc9', '#ffe07a', '#7abfff', '#ffb3cf', '#ffffff'],
  );
  return b.done({
    name: 'beach',
    title: 'Pier Beach',
    dust: '#fff0cf',
    umpire: { shirt: '#ff6b5e', hat: '#f0cf7a' },
    table: { top: '#1489c9', line: '#ffffff', frame: '#0f6a9d', leg: '#f3efe4', net: '#ffffff' },
    light: { sun: '#fff4d6', sunPower: 3.0, from: [-2.6, 7.4, 2.4], sky: '#d9f3ff', ground: '#e8c48a', fill: 1.0, back: '#5fc3dd' },
  });
}

// ---- 5. The Champs Dome: red floor, full stands, lights and flashes ----------------------------------------------------

function champs(): Arena {
  const b = new Build(),
    red = drawn(1024, 1024, (c, W, H) => {
      c.fillStyle = '#b5283f';
      c.fillRect(0, 0, W, H);
      const m = W / 12;
      c.translate(W / 2, W / 2);
      speckle(c, W, H, 0, ['#000'], 1, 2);
      c.fillStyle = '#a4213a';
      c.fillRect(-3.0 * m, -3.6 * m, 6.0 * m, 7.6 * m);
      c.strokeStyle = 'rgba(255,255,255,.8)';
      c.lineWidth = 0.05 * m;
      c.strokeRect(-2.85 * m, -3.0 * m, 5.7 * m, 7.0 * m);
      c.fillStyle = 'rgba(255,255,255,.9)';
      c.font = `400 ${0.62 * m}px "Paytone One", system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const s of [-1, 1]) {
        c.save();
        c.translate(s * 2.05 * m, 0.9 * m);
        c.rotate((-s * Math.PI) / 2);
        c.fillText(s < 0 ? 'PADDLE' : 'CHAMPS', 0, 0);
        c.restore();
      }
    });
  b.ground(12, 12, red, { rough: 0.6, z: 0 });
  b.mesh(new THREE.PlaneGeometry(26, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1d2350', roughness: 0.9 }), {
    at: [0, -0.01, -3],
  });
  const led = panels(b, { color: '#141a44', ink: '#ffd84a', edge: '#ff3d6e', h: 0.46, glow: true });
  led.wrapS = THREE.RepeatWrapping;
  for (const s of [-1, 1])
    for (let r = 0; r < 4; r++)
      b.add(paint(box(0.66, 0.24 * (r + 1), 7.6, 0.02), r % 2 ? '#2a3170' : '#323a82', [s * (3.72 + r * 0.66), 0.12 * (r + 1), -0.9]));
  for (let r = 0; r < 3; r++)
    b.add(paint(box(6.6, 0.1 * (r + 1), 0.6, 0.02), r % 2 ? '#2a3170' : '#323a82', [0, 0.05 * (r + 1), -3.95 - r * 0.6]));
  // The cup, waiting on its pedestal.
  const C: V3 = [2.4, 0, -2.75];
  b.add(paint(box(0.5, 0.42, 0.5, 0.03), '#f4f1ea', [C[0], 0.21, C[2]]), paint(box(0.56, 0.05, 0.56, 0.02), '#e0a920', [C[0], 0.44, C[2]]));
  const cup = b.mesh(
    merge([
      paint(
        turned(
          [
            [0.001, 0],
            [0.12, 0.005],
            [0.13, 0.03],
            [0.05, 0.07],
            [0.03, 0.14],
            [0.06, 0.2],
            [0.14, 0.27],
            [0.175, 0.4],
            [0.18, 0.46],
            [0.165, 0.46],
            [0.13, 0.34],
            [0.001, 0.26],
          ],
          30,
        ),
        '#ffcf3e',
      ),
      ...[-1, 1].map(s =>
        paint(
          ring(0.085, 0.018, Math.PI * 1.25, 18),
          '#ffcf3e',
          [s * 0.19, 0.36, 0],
          [0.9, 1.1, 1],
          [0, 0, s > 0 ? -Math.PI * 0.62 : Math.PI * 0.37],
        ),
      ),
      paint(ball(0.05), '#ff9a2e', [0, 0.5, 0]),
    ]),
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.75,
      roughness: 0.22,
      emissive: new THREE.Color('#7a4a00'),
      emissiveIntensity: 0.5,
    }),
    { cast: true, at: [C[0], 0.465, C[2]] },
  );
  // Beams of light over the stands.
  const beam = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    forceSinglePass: true, // light only adds up, so the order of front and back makes no difference
    uniforms: { k: { value: 0.2 } },
    vertexShader: 'varying float h; void main() { h = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float k; varying float h; void main() { gl_FragColor = vec4(vec3(.75, .8, 1.) * pow(h, 1.6) * k, 1.); }',
  });
  const beams = [-1, 1].flatMap(s =>
    [-3.4, -1.0].map(z => {
      const m = b.mesh(new THREE.ConeGeometry(0.75, 4.4, 20, 1, true).translate(0, -2.2, 0), beam, {
        receive: false,
        order: 9,
        at: [s * 4.4, 4.4, z],
      });
      return m;
    }),
  );
  b.moving.push((dt, t, tension) => {
    led.offset.x = (led.offset.x + dt * (0.035 + 0.1 * tension)) % 1;
    cup.rotation.y = t * 0.7;
    beams.forEach((m, i) => {
      m.rotation.set(0.25 * Math.sin(t * 0.6 + i), 0, 0.32 * Math.sin(t * 0.8 + i * 2.1));
    });
    beam.uniforms.k!.value = 0.13 + 0.16 * tension;
  });
  const stand = [
    ...rows({ x: 3.72, z: 0, along: 'z', from: -3.9, to: 1.3, gap: 0.5, rows: 4, back: 0.66, rise: 0.24, y: 0.24 }),
    ...rows({ x: -3.72, z: 0, along: 'z', from: -3.9, to: 1.3, gap: 0.5, rows: 4, back: -0.66, rise: 0.24, y: 0.24 }),
    ...rows({ x: 0, z: -3.95, along: 'x', from: -3.0, to: 3.0, gap: 0.5, rows: 3, back: -0.6, rise: 0.1, y: 0.1 }),
  ];
  // Camera flashes in the stands.
  const flashes = stand.length
    ? [0, 1, 2, 3].map(() => {
        const m = b.mesh(
          new THREE.PlaneGeometry(0.5, 0.5),
          new THREE.MeshBasicMaterial({
            map: b.keep(
              drawn(64, 64, c => {
                const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
                g.addColorStop(0, '#fff');
                g.addColorStop(0.25, 'rgba(255,255,255,.8)');
                g.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = g;
                c.fillRect(0, 0, 64, 64);
              }),
            ),
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
          { receive: false, order: 10 },
        );
        m.visible = false;
        m.rotation.x = -0.75;
        return { m, t: Math.random() * 2 };
      })
    : [];
  b.moving.push((dt, _t, tension) => {
    for (const f of flashes) {
      f.t -= dt;
      f.m.visible = f.t < 0.09 && f.t > 0;
      if (f.t < 0) {
        f.t = 0.2 + Math.random() * (3.2 - 2.4 * tension);
        const s = stand[Math.floor(Math.random() * stand.length)]!;
        f.m.position.set(s.x, s.y + 0.55, s.z);
      }
    }
  });
  b.seat(stand, ['#4a57b0', '#7a4fa8', '#b0486a', '#3f7fb5', '#c98b4a', '#4f9a8a', '#8b93b8']);
  return b.done({
    name: 'champs',
    title: 'The Champs Dome',
    dust: '#ffd3da',
    umpire: { shirt: '#20242f' },
    table: { top: '#1c5fd6', line: '#ffffff', frame: '#15357e', leg: '#e8ecf6', net: '#ffffff' },
    light: { sun: '#ffffff', sunPower: 2.8, from: [-2.4, 7.6, 2.4], sky: '#cdd6ff', ground: '#8a3a56', fill: 0.85, back: '#0e1230' },
  });
}

// ---- 6. Orbit Station: only in the endless rally, for those who get past the Dome. Windows in the floor, the Earth below ---------

function orbit(): Arena {
  const b = new Build(),
    W = 13,
    D = 13;
  // The windows are holes in the floor, so that the Earth really moves when the camera does.
  const holes: [number, number, number][] = [
    [-1.75, 3.35, 0.72],
    [0, 3.75, 0.72],
    [1.75, 3.35, 0.72],
    [-2.05, 1.35, 0.5],
    [2.05, 1.35, 0.5],
    [-2.0, -0.6, 0.42],
    [2.0, -0.6, 0.42],
    [-1.5, -2.75, 0.36],
    [1.5, -2.75, 0.36],
    [0, -2.95, 0.26],
  ];
  const deck = drawn(1300, 1300, (c, w) => {
    const m = w / W,
      at = (x: number, z: number) => [(x + W / 2) * m, (z + D / 2) * m] as const,
      r = rand(15);
    c.fillStyle = '#7886b4';
    c.fillRect(0, 0, w, w);
    for (let x = 0; x < 13; x++)
      for (let z = 0; z < 13; z++) {
        const k = r.next();
        c.fillStyle = k < 0.5 ? '#8593c0' : k < 0.85 ? '#7785b4' : '#6a78a8';
        c.beginPath();
        c.roundRect(x * m + 3, z * m + 3, m - 6, m - 6, 9);
        c.fill();
        c.fillStyle = 'rgba(40,52,96,.3)';
        for (const [p, q] of [
          [12, 12],
          [m - 12, 12],
          [12, m - 12],
          [m - 12, m - 12],
        ] as const) {
          c.beginPath();
          c.arc(x * m + p, z * m + q, 2.6, 0, 7);
          c.fill();
        }
      }
    c.strokeStyle = '#ff8a3c';
    c.lineWidth = 7;
    const [ax, az] = at(-2.75, -3.05),
      [bx, bz] = at(2.75, 4.6);
    c.beginPath();
    c.roundRect(ax, az, bx - ax, bz - az, 60);
    c.stroke();
    for (const [x, z, R] of holes) {
      const [p, q] = at(x, z);
      c.fillStyle = '#5a679a';
      c.beginPath();
      c.arc(p, q, (R + 0.09) * m, 0, 7);
      c.fill();
      c.strokeStyle = '#e8edfb';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(p, q, (R + 0.045) * m, 0, 7);
      c.stroke();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(p, q, R * m, 0, 7);
      c.fill();
      c.globalCompositeOperation = 'source-over';
    }
  });
  b.keep(deck);
  b.mesh(
    new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: deck, roughness: 0.45, alphaTest: 0.5 }),
  );
  const glass = b.mesh(
    merge(holes.map(([x, z, R]) => paint(disc(R, 32), '#9fd0ff', [x, -0.012, z]))),
    new THREE.MeshStandardMaterial({ color: '#8fc4ff', transparent: true, opacity: 0.14, roughness: 0.08, depthWrite: false }),
    { order: 2 },
  );
  glass.castShadow = false;
  const stars = b.keep(
    drawn(
      1024,
      1024,
      (c, w, h) => {
        c.fillStyle = '#070b22';
        c.fillRect(0, 0, w, h);
        speckle(c, w, h, 26, ['rgba(110,80,200,.09)', 'rgba(60,120,220,.09)'], 60, 170, 4);
        speckle(c, w, h, 700, ['#ffffff', '#bfd4ff', '#ffe2b8'], 0.8, 2.6, 6);
      },
      { repeat: [2, 2] },
    ),
  );
  b.mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: stars }), {
    at: [0, -16, -6],
    receive: false,
  });
  const land = b.keep(
    drawn(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#e9f4ff');
      g.addColorStop(0.14, '#2f86d8');
      g.addColorStop(0.5, '#2a9be0');
      g.addColorStop(0.86, '#2f86d8');
      g.addColorStop(1, '#e9f4ff');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      const r = rand(22);
      for (let i = 0; i < 44; i++) {
        const x = r.next() * w,
          y = h * r.range(0.12, 0.88),
          col = r.pick(['#4fae5c', '#6fbf62', '#d2ba70', '#3f9a58']);
        for (let q = 0; q < 12; q++) {
          c.fillStyle = q > 8 ? '#8fce74' : col;
          c.beginPath();
          c.ellipse(x + r.range(-34, 34), y + r.range(-24, 24), r.range(6, 22), r.range(4, 15), r.next() * 3, 0, 7);
          c.fill();
        }
      }
      c.filter = 'blur(1.5px)';
      for (let i = 0; i < 130; i++) {
        c.fillStyle = 'rgba(255,255,255,.7)';
        c.beginPath();
        c.ellipse(r.next() * w, h * r.range(0.08, 0.92), r.range(8, 34), r.range(2, 6), r.range(-0.3, 0.3), 0, 7);
        c.fill();
      }
    }),
  );
  const earth = b.mesh(new THREE.SphereGeometry(5.6, 48, 32), new THREE.MeshBasicMaterial({ map: land, color: '#c2d0ee' }), {
    at: [1.6, -9.6, -1.0],
    receive: false,
  });
  earth.rotation.z = 0.35;
  b.mesh(
    new THREE.SphereGeometry(5.95, 32, 20),
    new THREE.MeshBasicMaterial({
      color: '#5fb4ff',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    { at: [1.6, -9.6, -1.0], receive: false },
  );
  panels(b, { color: '#222c5e', ink: '#7fe9ff', edge: '#ff8a3c', h: 0.42, glow: true });
  // Consoles, a solar wing on each side, tanks, a satellite, a toolbox that has floated away.
  for (const s of [-1, 1]) {
    b.add(
      paint(box(0.7, 0.62, 0.55, 0.08), '#e9edf8', [s * 2.45, 0.31, -2.95]),
      paint(box(0.56, 0.05, 0.36, 0.02), '#25305f', [s * 2.45, 0.63, -2.92]),
    );
    for (let i = 0; i < 6; i++)
      b.add(
        paint(ball(0.026, 8, 6), ['#ff5f5f', '#ffd23e', '#5dffa0'][i % 3]!, [
          s * 2.45 + ((i % 3) - 1) * 0.14,
          0.665,
          -3.0 + (i > 2 ? 0.14 : 0),
        ]),
      );
    for (let i = 0; i < 4; i++)
      b.add(
        paint(box(0.86, 0.03, 0.62, 0.01), i % 2 ? '#2b4fb8' : '#3560cf', [s * 5.4, 0.5, -3.4 + i * 0.7], 1, [0, 0, s * 0.35]),
        paint(tube(0.03, 0.03, 0.5, 8), '#cdd6ee', [s * 5.4, 0.25, -3.4 + i * 0.7]),
      );
    for (const z of [-4.3, 2.2])
      b.add(paint(pill(0.24, 0.5, 14), '#f3f5fc', [s * 4.8, 0.5, z]), paint(tube(0.245, 0.245, 0.1, 18), '#ff8a3c', [s * 4.8, 0.5, z]));
  }
  const sat = b.mesh(
    merge([
      paint(box(0.26, 0.26, 0.26, 0.04), '#ffd23e'),
      ...[-1, 1].flatMap(s => [
        paint(box(0.42, 0.02, 0.24, 0.006), '#3560cf', [s * 0.4, 0, 0]),
        paint(tube(0.012, 0.012, 0.2, 6), '#cdd6ee', [s * 0.17, 0, 0], 1, [0, 0, Math.PI / 2]),
      ]),
      paint(cone(0.1, 0.08, 16), '#f3f5fc', [0, 0.17, 0], 1, [Math.PI, 0, 0]),
    ]),
    vinyl({ rim: 0.4 }),
    { cast: true },
  );
  b.moving.push((_dt, t) => {
    earth.rotation.y = t * 0.035;
    sat.position.set(Math.sin(t * 0.16) * 2.2, 0.85 + Math.sin(t * 0.7) * 0.06, -4.6);
    sat.rotation.set(0.3, t * 0.4, 0.2);
  });
  b.seat(
    [
      ...rows({ x: 3.55, z: 0, along: 'z', from: -2.7, to: 1.1, gap: 0.6, rows: 2, back: 0.68, rise: 0.1, miss: 0.14 }),
      ...rows({ x: -3.55, z: 0, along: 'z', from: -2.7, to: 1.1, gap: 0.6, rows: 2, back: -0.68, rise: 0.1, miss: 0.14 }),
      ...rows({ x: 0, z: -3.9, along: 'x', from: -2.0, to: 2.0, gap: 0.62, rows: 1, back: 0, rise: 0, miss: 0.1 }),
    ],
    ['#f3f5fc', '#ff8a3c', '#e4e9f7', '#7fc8ff', '#ffffff'],
  );
  return b.done({
    name: 'orbit',
    title: 'Orbit Station',
    dust: '#dfe8ff',
    umpire: { shirt: '#ff8a3c', hat: '#f3f5fc' },
    table: { top: '#23307f', line: '#ffffff', frame: '#e9edf8', leg: '#8b97bd', net: '#ffffff', glow: '#5fd9ff' },
    light: { sun: '#fff6ea', sunPower: 2.7, from: [-3.2, 6.6, 2.2], sky: '#bcd4ff', ground: '#4a5ea8', fill: 0.9, back: '#070b22' },
  });
}

const MAKE: Record<ArenaName, () => Arena> = { hall, forest, disco, beach, champs, orbit };
export const makeArena = (name: ArenaName): Arena => MAKE[name]();
export const ARENAS: Record<ArenaName, string> = {
  hall: 'Village Hall',
  forest: 'Forest Deck',
  disco: 'Rooftop Disco',
  beach: 'Pier Beach',
  champs: 'The Champs Dome',
  orbit: 'Orbit Station',
};
