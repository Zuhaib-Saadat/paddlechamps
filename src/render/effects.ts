// Sparks, rings, puffs and confetti. Everything lives in a few fixed pools, so nothing is created while playing.
import * as THREE from 'three';
import { TABLE } from '../core/constants.ts';
import type { Trail } from './looks.ts';
import { drawn } from './shape.ts';

const PARTS = 260,
  RINGS = 14;
interface Part {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
  size: number;
  grow: number;
  g: number;
  drag: number;
  spin: number;
  kind: number;
  flat: boolean;
  on: boolean;
}

/** Pictures in the atlas: 0 soft dot, 1 sparkle, 2 cloud, 3 paper, 4 streak, 5 disc, 6 bubble, 7 petal, 8 heart. */
const atlas = () =>
  drawn(576 * 4, 64 * 4, c => {
    c.scale(4, 4); // drawn in cells of 64, four times as fine, because the flashes get large
    const at = (i: number, f: () => void) => {
      c.save();
      c.translate(i * 64 + 32, 32);
      f();
      c.restore();
    };
    c.fillStyle = '#fff';
    at(0, () => {
      const g = c.createRadialGradient(0, 0, 2, 0, 0, 29);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.45, 'rgba(255,255,255,.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(-32, -32, 64, 64);
    });
    at(1, () => {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 9 : 29,
          a = (i * Math.PI) / 4;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.fill();
    });
    at(2, () => {
      for (const [x, y, r] of [
        [-9, 4, 14],
        [8, 5, 15],
        [0, -7, 15],
        [0, 6, 15],
      ] as const) {
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      }
    });
    at(3, () => c.fillRect(-15, -22, 30, 44));
    at(4, () => {
      c.beginPath();
      c.ellipse(0, 0, 4.5, 29, 0, 0, 7);
      c.fill();
    });
    at(5, () => {
      c.beginPath();
      c.arc(0, 0, 20, 0, 7);
      c.fill();
    });
    at(6, () => {
      const g = c.createRadialGradient(0, 0, 14, 0, 0, 27);
      g.addColorStop(0, 'rgba(255,255,255,.08)');
      g.addColorStop(0.8, 'rgba(255,255,255,.4)');
      g.addColorStop(1, '#fff');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 27, 0, 7);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(-10, -11, 4.6, 8, 0.8, 0, 7);
      c.fill();
      c.beginPath();
      c.arc(11, 12, 3, 0, 7);
      c.fill();
    });
    at(7, () => {
      c.beginPath();
      c.moveTo(0, 28);
      c.bezierCurveTo(-27, 10, -21, -26, -4, -26);
      c.lineTo(0, -18);
      c.lineTo(4, -26);
      c.bezierCurveTo(21, -26, 27, 10, 0, 28);
      c.fill();
    });
    at(8, () => {
      c.beginPath();
      c.moveTo(0, 25);
      c.bezierCurveTo(-34, 2, -24, -27, -8, -23);
      c.bezierCurveTo(-3, -22, 0, -18, 0, -14);
      c.bezierCurveTo(0, -18, 3, -22, 8, -23);
      c.bezierCurveTo(24, -27, 34, 2, 0, 25);
      c.fill();
    });
  });

export class Effects {
  readonly root = new THREE.Group();
  private parts: Part[] = Array.from({ length: PARTS }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    t: 0,
    life: 1,
    size: 1,
    grow: 0,
    g: 0,
    drag: 0,
    spin: 0,
    kind: 0,
    flat: false,
    on: false,
  }));
  private next = 0;
  private mesh: THREE.InstancedMesh;
  private data: THREE.InstancedBufferAttribute;
  private rings: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; life: number; from: number; to: number }[] = [];
  private ringNext = 0;
  /** 1 full, less for the calm setting. */
  amount = 1;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.data = new THREE.InstancedBufferAttribute(new Float32Array(PARTS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('info', this.data); // which picture, and how solid
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas() } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader:
        'attribute vec2 info; varying vec2 u; varying float a; varying vec3 c; void main() { u = vec2((uv.x + info.x) / 9., uv.y); a = info.y; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader:
        'uniform sampler2D map; varying vec2 u; varying float a; varying vec3 c; void main() { float k = texture2D(map, u).a * a; if (k < .01) discard; gl_FragColor = vec4(c, k);\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, PARTS);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PARTS * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.mesh);
    for (let i = 0; i < RINGS; i++) {
      const m = new THREE.ShaderMaterial({
        uniforms: { k: { value: 0 }, color: { value: new THREE.Color() }, thick: { value: 0.2 }, power: { value: 1 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        vertexShader:
          'varying vec2 p; void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform float k, thick, power; uniform vec3 color; varying vec2 p; void main() { float r = length(p), e = fwidth(r), w = thick * (1. - k); float a = smoothstep(1., 1. - e * 2., r) * smoothstep(1. - w - e * 2. - .02, 1. - w, r) * (1. - k * k) * power; if (a < .01) discard; gl_FragColor = vec4(color, a);\n#include <colorspace_fragment>\n}',
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.root.add(mesh);
      this.rings.push({ mesh, t: 0, life: 0, from: 0, to: 1 });
    }
  }

  private add(o: Partial<Part> & { x: number; y: number; z: number }, color: THREE.ColorRepresentation) {
    const i = this.next;
    this.next = (i + 1) % PARTS;
    Object.assign(
      this.parts[i]!,
      { vx: 0, vy: 0, vz: 0, t: 0, life: 0.5, size: 0.06, grow: 0, g: 0, drag: 0, spin: 0, kind: 0, flat: false, on: true },
      o,
    );
    C.set(color);
    this.mesh.instanceColor!.setXYZ(i, C.r, C.g, C.b);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** A ring that spreads: flat on the ground, or facing `dir`. */
  ring(
    x: number,
    y: number,
    z: number,
    to: number,
    life: number,
    color: THREE.ColorRepresentation,
    o: { from?: number; thick?: number; power?: number; dir?: THREE.Vector3 } = {},
  ) {
    const r = this.rings[this.ringNext]!;
    this.ringNext = (this.ringNext + 1) % RINGS;
    Object.assign(r, { t: 0, life, from: o.from ?? 0.2 * to, to });
    r.mesh.position.set(x, y, z);
    r.mesh.quaternion.setFromUnitVectors(FWD, o.dir ?? UP);
    const u = r.mesh.material.uniforms;
    u.color!.value.set(color);
    u.thick!.value = o.thick ?? 0.3;
    u.power!.value = o.power ?? 0.9;
    r.mesh.visible = true;
  }

  bounce(x: number, z: number, speed: number, color: THREE.ColorRepresentation) {
    const k = Math.min(1, speed / 9);
    this.ring(x, TABLE.y + 0.006, z, 0.13 + 0.17 * k, 0.3, color, { thick: 0.34, power: 0.85 });
    if (k > 0.65) this.sparks(x, TABLE.y + 0.03, z, 7, 1.6, color);
  }
  sparks(x: number, y: number, z: number, n: number, speed: number, color: THREE.ColorRepresentation, kind = 0) {
    for (let i = 0; i < Math.round(n * this.amount); i++) {
      const a = Math.random() * 6.283,
        u = Math.random() * 1.3 - 0.3,
        v = speed * (0.5 + Math.random() * 0.7),
        h = Math.sqrt(Math.max(0, 1 - u * u));
      this.add(
        {
          x,
          y,
          z,
          vx: Math.cos(a) * h * v,
          vy: u * v + 0.4,
          vz: Math.sin(a) * h * v,
          life: 0.22 + Math.random() * 0.22,
          size: 0.035 + Math.random() * 0.04,
          grow: -0.9,
          g: 3,
          drag: 5,
          kind,
        },
        color,
      );
    }
  }
  /** The racket meets the ball. dir: where the ball goes. */
  contact(x: number, y: number, z: number, grade: string, color: THREE.ColorRepresentation, power: number, dir: THREE.Vector3) {
    if (grade === 'perfect') {
      this.add({ x, y, z, life: 0.16, size: 0.5 + 0.35 * power, grow: 0.6, spin: 2.5, kind: 1 }, '#fff3b8');
      for (let i = 0; i < 9 * this.amount; i++) {
        const a = (i / 9) * 6.283 + Math.random() * 0.4,
          v = 2.2 + Math.random() * 1.2;
        this.add(
          {
            x,
            y,
            z,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            vz: dir.z * 0.6,
            life: 0.3 + Math.random() * 0.14,
            size: 0.095,
            grow: -0.6,
            drag: 6,
            spin: 5,
            kind: 1,
          },
          i % 3 ? '#ffd23e' : '#ffffff',
        );
      }
      this.ring(x, y, z, 0.32 + 0.16 * power, 0.24, '#ffe58a', { dir, thick: 0.2, power: 0.8 });
    } else if (grade === 'good') {
      this.add({ x, y, z, life: 0.12, size: 0.3 + 0.25 * power, grow: 0.5, spin: 2, kind: 1 }, '#ffffff');
      this.sparks(x, y, z, 6, 2, color);
    } else
      for (let i = 0; i < 3; i++)
        this.add(
          {
            x,
            y,
            z,
            vx: Math.random() - 0.5,
            vy: 0.3 + Math.random() * 0.5,
            vz: Math.random() - 0.5,
            life: 0.28,
            size: 0.07,
            grow: 0.9,
            drag: 4,
            kind: 2,
          },
          '#f4f6ff',
        );
    if (power > 0.45) {
      this.ring(x, y, z, 0.5 * power + 0.18, 0.26, '#fff1a6', { dir, thick: 0.2, power: 0.65 });
      this.ring(x + dir.x * 0.4, y + dir.y * 0.4, z + dir.z * 0.4, 0.34 * power, 0.24, '#ff9640', { dir, thick: 0.24, power: 0.7 });
      this.sparks(x, y, z, 16, 4.2 * power, '#ffb13d');
      this.sparks(x, y, z, 8, 3, '#ffffff', 1);
    }
  }
  /** Something flies off a racket that leaves a trail from the locker. Always small, and gone before the ball is back. */
  shed(trail: Trail, x: number, y: number, z: number) {
    const r = Math.random,
      a = r() * 6.283,
      c = Math.cos(a),
      s = Math.sin(a),
      u = r();
    x += c * 0.05;
    y += s * 0.05;
    switch (trail) {
      case 'sparks':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.9,
            vy: s * 0.9 + 0.5,
            vz: r() - 0.5,
            life: 0.3 + 0.25 * u,
            size: 0.03 + 0.035 * u,
            grow: -0.7,
            g: 4,
            drag: 2.5,
            spin: 6,
            kind: u > 0.45 ? 1 : 0,
          },
          u > 0.7 ? '#fff3b8' : u > 0.3 ? '#ffc23d' : '#ff8a1f',
        );
        break;
      case 'bubbles':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.35,
            vy: 0.12 + 0.2 * u,
            vz: (r() - 0.5) * 0.4,
            life: 0.65 + 0.45 * u,
            size: 0.045 + 0.065 * r(),
            grow: 0.15,
            g: -0.35,
            drag: 2.2,
            kind: 6,
          },
          u > 0.66 ? '#ffd9f4' : u > 0.33 ? '#c9f3ff' : '#dfe4ff',
        );
        break;
      case 'petals':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.55,
            vy: s * 0.4 + 0.25,
            vz: (r() - 0.5) * 0.6,
            life: 0.7 + 0.45 * u,
            size: 0.055 + 0.035 * r(),
            g: 1.3,
            drag: 2.6,
            spin: 3 + 4 * u,
            kind: 7,
            flat: true,
          },
          u > 0.6 ? '#ffffff' : u > 0.25 ? '#ffb3d1' : '#ff7fb0',
        );
        break;
      case 'stars':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.45,
            vy: s * 0.45 + 0.15,
            vz: (r() - 0.5) * 0.5,
            life: 0.45 + 0.3 * u,
            size: 0.06 + 0.06 * r(),
            grow: -0.5,
            g: 0.6,
            drag: 3,
            spin: 4 * (u - 0.5),
            kind: 1,
          },
          u > 0.6 ? '#ffffff' : u > 0.25 ? '#ffe066' : '#ffc22e',
        );
        break;
      case 'flames':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.3,
            vy: 0.5 + 0.5 * u,
            vz: (r() - 0.5) * 0.3,
            life: 0.35 + 0.25 * u,
            size: 0.022 + 0.022 * r(),
            grow: -0.6,
            g: -1.5,
            drag: 2,
          },
          u > 0.5 ? '#ffd257' : '#ff7a1a',
        );
        break;
      case 'gold':
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.25,
            vy: s * 0.2,
            vz: (r() - 0.5) * 0.3,
            life: 0.5 + 0.4 * u,
            size: 0.03 + 0.03 * r(),
            grow: -0.4,
            g: 0.9,
            drag: 2.5,
            spin: 5,
            kind: 1,
          },
          u > 0.6 ? '#fff8d6' : '#ffcf40',
        );
        break;
      default:
        this.add(
          {
            x,
            y,
            z,
            vx: c * 0.2,
            vy: s * 0.2,
            vz: (r() - 0.5) * 0.2,
            life: 0.3 + 0.2 * u,
            size: 0.028 + 0.028 * r(),
            grow: -0.5,
            drag: 3,
            spin: 4,
            kind: 1,
          },
          trail === 'aurora' && u > 0.4 ? '#b8ffe0' : '#ffffff',
        );
    }
  }
  /** Rises and sways. */
  heart(x: number, y: number, z: number) {
    const u = Math.random();
    this.add(
      {
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 0.35,
        vy: 0.5 + 0.35 * u,
        vz: 0,
        life: 0.9 + 0.4 * u,
        size: 0.1 + 0.07 * u,
        grow: 0.15,
        g: -0.1,
        drag: 0.9,
        kind: 8,
      },
      u > 0.5 ? '#ff4f86' : '#ff8fb3',
    );
  }
  whoosh(x: number, y: number, z: number) {
    for (let i = 0; i < 4; i++)
      this.add(
        {
          x: x + (Math.random() - 0.5) * 0.2,
          y,
          z,
          vx: (Math.random() - 0.5) * 1.2,
          vy: 0.2,
          vz: Math.random() - 0.5,
          life: 0.3,
          size: 0.08,
          grow: 0.9,
          drag: 4,
          kind: 2,
        },
        '#f4f6ff',
      );
  }
  dust(x: number, z: number, color: THREE.ColorRepresentation = '#ffffff') {
    this.add(
      {
        x,
        y: 0.04,
        z,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 0.25,
        vz: (Math.random() - 0.5) * 0.5,
        life: 0.32,
        size: 0.07,
        grow: 1.2,
        drag: 5,
        kind: 2,
      },
      color,
    );
  }
  confetti(x: number, y: number, z: number, n: number, spread = 1) {
    const colors = ['#ff5a5f', '#ffd23e', '#2ec4ff', '#7dffa8', '#c77dff', '#ff9a2e', '#ffffff'];
    for (let i = 0; i < n * this.amount; i++) {
      const a = Math.random() * 6.283,
        v = (1 + Math.random() * 2.4) * spread;
      this.add(
        {
          x,
          y,
          z,
          vx: Math.cos(a) * v,
          vy: 2.6 + Math.random() * 2.4,
          vz: Math.sin(a) * v,
          life: 1.6 + Math.random() * 1.1,
          size: 0.055 + Math.random() * 0.045,
          g: 3.4,
          drag: 1.5,
          spin: 6 + Math.random() * 8,
          kind: 3,
          flat: true,
        },
        colors[i % colors.length]!,
      );
    }
  }

  update(dt: number, camera: THREE.Camera) {
    let live = 0;
    this.parts.forEach((p, i) => {
      if (!p.on) {
        if (this.data.getY(i) !== 0) {
          this.data.setY(i, 0);
          this.mesh.setMatrixAt(i, ZERO);
        }
        return;
      }
      live++;
      p.t += dt;
      if (p.t >= p.life) {
        p.on = false;
        this.data.setY(i, 0);
        this.mesh.setMatrixAt(i, ZERO);
        return;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      p.vy = p.vy * d - p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.g && p.y < 0.03) {
        p.y = 0.03;
        p.vy *= -0.3;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      const k = p.t / p.life,
        s = Math.max(0.001, p.size * (1 + p.grow * k));
      if (p.flat) Q.setFromEuler(E.set(p.spin * p.t, p.spin * 0.7 * p.t, i));
      else {
        Q.copy(camera.quaternion);
        if (p.spin) Q.multiply(QZ.setFromAxisAngle(FWD, p.spin * p.t + i));
      }
      this.mesh.setMatrixAt(i, M.compose(V.set(p.x, p.y, p.z), Q, S.set(s, s, s)));
      this.data.setXY(i, p.kind, Math.min(1, (1 - k) * 2.2));
    });
    this.mesh.visible = live > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.data.needsUpdate = true;
    for (const r of this.rings)
      if (r.mesh.visible) {
        r.t += dt;
        const k = r.t / r.life;
        if (k >= 1) {
          r.mesh.visible = false;
          continue;
        }
        const s = r.from + (r.to - r.from) * (1 - (1 - k) ** 3);
        r.mesh.scale.setScalar(s);
        r.mesh.material.uniforms.k!.value = k;
      }
  }
}
const C = new THREE.Color(),
  M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  QZ = new THREE.Quaternion(),
  E = new THREE.Euler(),
  V = new THREE.Vector3(),
  S = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  FWD = new THREE.Vector3(0, 0, 1),
  ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
