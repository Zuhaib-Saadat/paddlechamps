// Stickers: a character with a big expression, cut out with a white edge. Drawn by the game itself, so everybody has their own.
import * as THREE from 'three';
import { Effects } from './effects.ts';
import { bat } from './bat.ts';
import type { Mood } from './face.ts';
import type { Look } from './looks.ts';
import { Pet, type PetId } from './pets.ts';
import { Ponger, type Act, type Scene } from './ponger.ts';
import { Shadow } from './shadow.ts';

export interface Pose {
  mood: Mood;
  /** Drawn around the character. */
  with?: Prop;
  act?: Act;
  /** Seconds into the move. */
  at?: number;
  /** The whole body instead of head and shoulders. */
  body?: boolean;
  shades?: boolean;
  tilt?: number;
  /** The upper body, for clothes. */
  chest?: boolean;
  /** From behind: what is worn on the back. */
  behind?: boolean;
  /** Only what is worn on the legs, or only the feet. */
  low?: 'legs' | 'feet';
  /** In the middle of a turnaround, with the trail around them and without the white edge. */
  swing?: boolean;
}
export type Prop = 'joy' | 'tears' | 'hearts' | 'flames' | 'steam' | 'sweat' | 'zzz' | 'ask' | 'shock' | 'stars' | 'party' | 'notes';
const SIZE = 192,
  INNER = 184;
const still = (): Scene => ({
  t: 0,
  x: 0,
  z: 1.95,
  vx: 0,
  vz: 0,
  ball: null,
  inc: null,
  swing: null,
  charge: 0,
  winding: false,
  dizzy: false,
  over: 0,
  twirl: 0,
  serve: null,
});

export class Studio {
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
  private to: THREE.WebGLRenderTarget | null = null;
  private who: { key: string; p: Ponger } | null = null;
  private away: ReturnType<typeof setTimeout> | undefined;
  constructor(gl: THREE.WebGLRenderer, env: () => THREE.Texture | null) {
    this.gl = gl;
    const sun = new THREE.DirectionalLight('#fff4e0', 2.9),
      sky = new THREE.HemisphereLight('#ffffff', '#d9b89a', 1.5);
    sun.position.set(-2, 4, 5);
    this.scene.add(sun, sky);
    this.scene.environmentIntensity = 0.35;
    this.env = env;
  }
  private env: () => THREE.Texture | null;

  /** Has the graphics chip learn how to draw them, in the background: otherwise the first sticker would stop the game for a moment. */
  warm(look: Look, key: string): Promise<unknown> {
    const p = this.model(look, key),
      gl = this.gl,
      was = gl.getRenderTarget();
    p.update(1 / 30, still());
    this.scene.environment = this.env();
    clearTimeout(this.away);
    gl.setRenderTarget(this.target());
    const done = gl.compileAsync(this.scene, this.cam).catch(() => {
      /* then it happens with the first sticker */
    });
    gl.setRenderTarget(was);
    return done.then(() => {
      this.later();
    });
  }
  private target() {
    return (this.to ??= new THREE.WebGLRenderTarget(INNER, INNER, {
      samples: 4,
      colorSpace: THREE.SRGBColorSpace,
      generateMipmaps: false,
    }));
  }
  private later() {
    clearTimeout(this.away);
    this.away = setTimeout(() => this.rest(), 4000);
  }
  /** One sticker as a picture for the page. It never touches the game's own picture. */
  draw(look: Look, key: string, o: Pose): string {
    const p = this.model(
        o.shades ? { ...look, extras: { ...look.extras, shades: look.extras.shades ?? '#20222b' } } : look,
        key + (o.shades ? '+' : ''),
      ),
      s = still();
    for (let i = 0; i < 24; i++) p.update(1 / 30, s);
    if (o.act) {
      p.play(o.act, 9);
      for (let t = 0; t < (o.at ?? 0.4); t += 1 / 60) p.update(1 / 60, s);
    }
    p.face.show(o.mood);
    if (o.swing) return this.streak(p, look, s);
    // Tilted around the neck, not around the feet.
    const y = look.tall,
      tilt = o.tilt ?? 0;
    p.root.rotation.z = tilt;
    p.root.position.x -= Math.sin(tilt) * 1.05 * y;
    p.unarmed(!o.body && !o.act);
    this.scene.environment = this.env();
    if (o.low) {
      const feet = o.low === 'feet',
        z = p.root.position.z;
      p.root.rotation.y = Math.PI + (feet ? 0.7 : 0.25);
      this.cam.fov = feet ? 6.6 : 9.6;
      this.cam.position.set(0, y * (feet ? 0.9 : 0.6), z + 4.4);
      this.cam.lookAt(0, y * (feet ? 0.1 : 0.24), z);
    } else if (o.behind) {
      const z = p.root.position.z;
      p.root.rotation.y = 0.5;
      this.cam.fov = 16;
      this.cam.position.set(0, y * 1.1, z + 4.4);
      this.cam.lookAt(0, y * 0.78, z);
    } else if (o.chest) {
      this.cam.fov = 27;
      this.cam.position.set(0, y * 0.98, 3.4);
      this.cam.lookAt(0, y * 0.75, 0);
    } else if (o.body) {
      const up = o.act === 'trick';
      this.cam.fov = up ? 31 : 28;
      this.cam.position.set(0, y * 1.1, 5);
      this.cam.lookAt(0, y * (up ? 1.2 : 0.92), 0);
    } else {
      this.cam.fov = o.act ? 36 : 32;
      this.cam.position.set(0, y * 1.2, 3.4);
      this.cam.lookAt(0, y * (o.act ? 1.28 : 1.13), 0);
    }
    this.cam.updateProjectionMatrix();
    const px = this.shoot();
    p.root.rotation.set(0, Math.PI + 0.1, 0);
    p.root.position.x = 0;
    p.play('none', 0);
    this.later();
    return cut(px, o);
  }
  /** An animal, a little from the side. */
  pet(id: PetId): string {
    const p = new Pet(id),
      who = this.who?.p.root,
      high = p.high + (p.flies ? 0.1 : 0.04);
    if (who) who.visible = false;
    for (let i = 0; i < 30; i++) p.update(1 / 30, 0, 0, Math.PI - 0.42, { x: 0.6, y: 0.6, z: 3 });
    const up = p.flies ? p.mesh.position.y : 0;
    this.scene.add(p.root);
    this.scene.environment = this.env();
    this.cam.fov = Math.max(high, 0.62) * 13.4;
    this.cam.position.set(0, up + high * 0.5 + 0.9, 4.6);
    this.cam.lookAt(0, up + high * 0.48, 0);
    this.cam.updateProjectionMatrix();
    const px = this.shoot();
    this.scene.remove(p.root);
    p.dispose();
    if (who) who.visible = true;
    return cut(px, { mood: 'calm', body: true, swing: true });
  }
  /** A racket on its own, a little from the side, so that one sees what stands out from it. */
  racket(r: Look['racket']): string {
    const b = bat(r),
      who = this.who?.p.root;
    if (who) who.visible = false;
    b.root.rotation.set(-0.12, Math.PI + 0.42, 0.5, 'ZXY');
    b.root.position.set(0.028, 0.05, 0);
    this.scene.add(b.root);
    this.scene.environment = this.env();
    this.cam.fov = 9.6;
    this.cam.position.set(0, 0.03, 2.5);
    this.cam.lookAt(0, 0, 0);
    this.cam.updateProjectionMatrix();
    const px = this.shoot();
    this.scene.remove(b.root);
    b.root.traverse(o => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of b.mats) m.dispose();
    if (who) who.visible = true;
    return cut(px, { mood: 'calm', body: true, swing: true });
  }
  private shoot() {
    const gl = this.gl,
      to = this.target(),
      was = gl.getRenderTarget(),
      back = gl.getClearColor(new THREE.Color()),
      alpha = gl.getClearAlpha(),
      px = new Uint8Array(INNER * INNER * 4);
    gl.setRenderTarget(to);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(this.scene, this.cam);
    gl.readRenderTargetPixels(to, 0, 0, INNER, INNER, px);
    gl.setRenderTarget(was);
    gl.setClearColor(back, alpha);
    return px;
  }
  private fx: Effects | null = null;
  /** The trail of a racket: a turnaround, seen a little from above, a moment before the ball is hit. */
  private streak(p: Ponger, look: Look, s: Scene): string {
    const fx = (this.fx ??= new Effects()),
      swing = new Shadow([['turnaround', 1]]),
      trail = look.trail;
    this.scene.add(fx.root);
    fx.amount = 1;
    this.scene.environment = this.env();
    p.unarmed(false);
    p.root.rotation.y = 0;
    this.cam.fov = 25;
    this.cam.position.set(0, 2.5, 3.6);
    this.cam.lookAt(0, 0.86, 0);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
    s.x = s.z = 0;
    let way = 0,
      x = 0,
      y = 0,
      z = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) {
      swing.step(1 / 60, s, 1);
      p.update(1 / 60, s);
      const h = p.shed;
      if (h.on && trail) {
        way += Math.hypot(h.x - x, h.y - y, h.z - z);
        x = h.x;
        y = h.y;
        z = h.z;
        if (way > 0.12) {
          way = 0;
          fx.shed(trail, x, y, z);
        }
      }
      fx.update(1 / 60, this.cam);
    }
    const px = this.shoot();
    this.scene.remove(fx.root);
    p.root.rotation.y = Math.PI + 0.1;
    fx.update(9, this.cam);
    this.later();
    return cut(px, { mood: 'calm', body: true, swing: true });
  }
  private model(look: Look, key: string): Ponger {
    if (this.who?.key !== key) {
      this.rest();
      const p = new Ponger(look);
      p.root.rotation.y = Math.PI + 0.1;
      this.scene.add(p.root);
      this.who = { key, p };
    }
    return this.who!.p;
  }
  /** Nobody is needed for a while. */
  private rest() {
    if (!this.who) return;
    this.scene.remove(this.who.p.root);
    this.who.p.dispose();
    this.who = null;
  }
}

const sheet = (n: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const;
};
/** Cuts the figure out, puts the white edge around it and adds the drawn things. */
function cut(px: Uint8Array, o: Pose): string {
  const [fig, f] = sheet(INNER),
    img = f.createImageData(INNER, INNER);
  for (let y = 0; y < INNER; y++)
    for (let x = 0; x < INNER; x++) {
      const a = ((INNER - 1 - y) * INNER + x) * 4,
        b = (y * INNER + x) * 4,
        k = px[a + 3]! ? 255 / px[a + 3]! : 0;
      for (let i = 0; i < 3; i++) img.data[b + i] = Math.min(255, px[a + i]! * k);
      img.data[b + 3] = px[a + 3]!;
    }
  f.putImageData(img, 0, 0);
  // Figure and drawings together get one edge.
  const [all, g] = sheet(SIZE),
    m = (SIZE - INNER) / 2;
  if (o.with) PROPS[o.with]?.(g, false);
  g.drawImage(fig, m, m);
  if (o.with) PROPS[o.with]?.(g, true);
  // Head and shoulders end in a soft round shape at the bottom, not in a straight cut.
  if (!o.body) {
    g.globalCompositeOperation = 'destination-in';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(SIZE, 0);
    g.lineTo(SIZE, 128);
    g.bezierCurveTo(SIZE - 6, 176, 142, SIZE - 8, SIZE / 2, SIZE - 8);
    g.bezierCurveTo(50, SIZE - 8, 6, 176, 0, 128);
    g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  if (o.swing) return all.toDataURL('image/webp', 0.9);
  const [white, w] = sheet(SIZE);
  for (let i = 0; i < 20; i++) w.drawImage(all, Math.cos((i * Math.PI) / 10) * 5.4, Math.sin((i * Math.PI) / 10) * 5.4);
  w.globalCompositeOperation = 'source-in';
  w.fillStyle = '#fff';
  w.fillRect(0, 0, SIZE, SIZE);
  w.globalCompositeOperation = 'source-over';
  w.drawImage(all, 0, 0);
  return white.toDataURL('image/webp', 0.9);
}

type Pen = CanvasRenderingContext2D;
const drop = (c: Pen, x: number, y: number, r: number, turn = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = '#4fc3ff';
  c.beginPath();
  c.moveTo(0, -r * 1.7);
  c.bezierCurveTo(r * 0.4, -r * 0.9, r, -r * 0.3, r, r * 0.2);
  c.arc(0, r * 0.2, r, 0, Math.PI);
  c.bezierCurveTo(-r, -r * 0.3, -r * 0.4, -r * 0.9, 0, -r * 1.7);
  c.fill();
  c.fillStyle = 'rgb(255 255 255 / .75)';
  c.beginPath();
  c.ellipse(-r * 0.35, r * 0.25, r * 0.2, r * 0.38, 0.3, 0, 7);
  c.fill();
  c.restore();
};
const heart = (c: Pen, x: number, y: number, r: number, turn = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.fillStyle = '#ff3d6e';
  c.beginPath();
  c.moveTo(0, r);
  c.bezierCurveTo(-r * 1.7, -r * 0.2, -r * 0.8, -r * 1.3, 0, -r * 0.4);
  c.bezierCurveTo(r * 0.8, -r * 1.3, r * 1.7, -r * 0.2, 0, r);
  c.fill();
  c.fillStyle = 'rgb(255 255 255 / .7)';
  c.beginPath();
  c.ellipse(-r * 0.5, -r * 0.35, r * 0.2, r * 0.13, -0.7, 0, 7);
  c.fill();
  c.restore();
};
const star = (c: Pen, x: number, y: number, r: number, color = '#ffd23e', turn = 0) => {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / 5,
      k = i % 2 ? r * 0.46 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.fill();
};
const word = (c: Pen, t: string, x: number, y: number, size: number, color: string, turn = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.font = `400 ${size}px "Paytone One", system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(t, 0, 0);
  c.restore();
};
const flame = (c: Pen, x: number, y: number, r: number, color: string) => {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r * 2);
  c.bezierCurveTo(x + r * 1.3, y - r * 0.8, x + r, y + r * 0.4, x, y + r * 0.5);
  c.bezierCurveTo(x - r, y + r * 0.4, x - r * 1.1, y - r * 0.7, x, y - r * 2);
  c.fill();
};
const puff = (c: Pen, x: number, y: number, r: number, color: string) => {
  c.fillStyle = color;
  for (const [a, b, k] of [
    [0, 0, 1],
    [0.9, 0.25, 0.7],
    [-0.85, 0.3, 0.66],
    [0.1, -0.7, 0.62],
  ]) {
    c.beginPath();
    c.arc(x + a! * r, y + b! * r, r * k!, 0, 7);
    c.fill();
  }
};
const note = (c: Pen, x: number, y: number, r: number, color: string) => {
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = r * 0.34;
  c.beginPath();
  c.ellipse(x, y, r * 0.62, r * 0.46, -0.4, 0, 7);
  c.fill();
  c.beginPath();
  c.moveTo(x + r * 0.48, y - r * 0.1);
  c.lineTo(x + r * 0.48, y - r * 1.9);
  c.quadraticCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.35, y - r * 1.1);
  c.stroke();
};
/** front: after the figure, otherwise behind it. */
const PROPS: Record<Prop, (c: Pen, front: boolean) => void> = {
  joy: (c, f) => {
    if (f) {
      drop(c, 36, 138, 12, 0.7);
      drop(c, 160, 136, 12, -0.7);
    }
  },
  tears: (c, f) => {
    if (!f) return;
    c.fillStyle = 'rgb(79 195 255 / .92)';
    for (const [x, k] of [
      [74, -1],
      [128, 1],
    ] as const) {
      c.beginPath();
      c.moveTo(x - 9, 144);
      c.bezierCurveTo(x - 10 + k * 4, 156, x - 13 + k * 7, 168, x - 14 + k * 8, 186);
      c.lineTo(x + 14 + k * 8, 186);
      c.bezierCurveTo(x + 13 + k * 7, 168, x + 10 + k * 4, 156, x + 9, 144);
      c.fill();
    }
  },
  hearts: (c, f) => {
    if (f) {
      heart(c, 30, 50, 17, -0.3);
      heart(c, 164, 38, 13, 0.3);
      heart(c, 168, 88, 9, 0.15);
    }
  },
  flames: (c, f) => {
    if (f) return;
    for (const [x, y, r] of [
      [34, 112, 30],
      [70, 76, 34],
      [122, 74, 34],
      [160, 110, 30],
    ])
      flame(c, x!, y!, r!, '#ff5a1f');
    for (const [x, y, r] of [
      [38, 112, 18],
      [72, 72, 21],
      [120, 70, 21],
      [156, 112, 18],
    ])
      flame(c, x!, y!, r!, '#ffc22e');
  },
  steam: (c, f) => {
    if (!f) {
      puff(c, 22, 84, 13, '#dfe7f7');
      puff(c, 170, 84, 13, '#dfe7f7');
      return;
    }
    c.strokeStyle = '#ff2f4e';
    c.lineWidth = 6.5;
    c.lineCap = 'round';
    const x = 140,
      y = 48;
    for (const [a, b] of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ]) {
      c.beginPath();
      c.moveTo(x + a! * 4.5, y + b! * 14);
      c.quadraticCurveTo(x + a! * 4.5, y + b! * 4.5, x + a! * 14, y + b! * 4.5);
      c.stroke();
    }
  },
  sweat: (c, f) => {
    if (f) {
      drop(c, 144, 64, 13, -0.2);
      drop(c, 34, 90, 8, 0.3);
      puff(c, 160, 140, 10, '#dfe7f7');
    }
  },
  zzz: (c, f) => {
    if (f) {
      word(c, 'Z', 134, 54, 36, '#7a5cff', 0.15);
      word(c, 'Z', 158, 28, 27, '#7a5cff', 0.25);
      word(c, 'Z', 112, 78, 22, '#7a5cff', 0.05);
    }
  },
  ask: (c, f) => {
    if (f) {
      word(c, '?', 156, 48, 58, '#ff7a1a', 0.2);
      word(c, '?', 30, 62, 34, '#1f8fe0', -0.25);
    }
  },
  shock: (c, f) => {
    if (f) return;
    c.strokeStyle = '#ffd23e';
    c.lineWidth = 9;
    c.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {
      const a = -Math.PI / 2 + i * 0.36,
        r = i % 2 ? 80 : 88;
      c.beginPath();
      c.moveTo(96 + Math.cos(a) * 66, 96 + Math.sin(a) * 66);
      c.lineTo(96 + Math.cos(a) * r, 96 + Math.sin(a) * r);
      c.stroke();
    }
  },
  stars: (c, f) => {
    for (const [x, y, r, front] of [
      [42, 48, 14, 1],
      [96, 22, 12, 0],
      [150, 48, 14, 1],
      [118, 62, 11, 1],
      [72, 64, 10, 1],
    ])
      if (!!front === f) star(c, x!, y!, r!, '#ffd23e', x! * 0.02);
  },
  party: (c, f) => {
    const C = ['#ff5470', '#ffd23e', '#3ddc84', '#36c5ff', '#c77dff', '#ff7a1a'];
    [
      [22, 44],
      [40, 20],
      [66, 14],
      [128, 12],
      [156, 26],
      [174, 56],
      [20, 82],
      [176, 92],
      [100, 10],
      [28, 118],
      [168, 124],
    ].forEach(([x, y], i) => {
      if ((i % 3 === 0) !== f) return;
      c.save();
      c.translate(x!, y!);
      c.rotate(i * 1.3);
      c.fillStyle = C[i % 6]!;
      c.fillRect(-6, -4, 12, 8);
      c.restore();
    });
  },
  notes: (c, f) => {
    if (f) {
      note(c, 28, 62, 13, '#7a5cff');
      note(c, 160, 44, 11, '#ff5470');
    }
  },
};
