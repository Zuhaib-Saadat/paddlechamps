// The table and its net. The net shakes when it is hit.
import * as THREE from 'three';
import { TABLE } from '../core/constants.ts';
import { box, drawn, merge, paint, tube, vinyl, type Paint } from './shape.ts';

export interface TableLook {
  top: Paint;
  line: Paint;
  frame: Paint;
  leg: Paint;
  net: Paint;
  glow?: Paint;
}
const { halfL, halfW, y: H, net: NET, netOver } = TABLE;

export class Table {
  readonly root = new THREE.Group();
  private net: THREE.Mesh;
  private rest: Float32Array;
  private wave = 0;
  private waveX = 0;
  private t = 0;

  constructor(look: TableLook) {
    const top = new THREE.Mesh(
      paint(box(halfW * 2, 0.034, halfL * 2, 0.012), look.top, [0, H - 0.017, 0]),
      vinyl({ roughness: 0.42, rim: 0.12 }),
    );
    top.receiveShadow = true;
    top.castShadow = true;

    // White edges and the centre line, a hair above the surface.
    const up = H + 0.0012,
      e = 0.032,
      line = (w: number, l: number, x: number, z: number) =>
        paint(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), look.line, [x, up, z]);
    const lines = new THREE.Mesh(
      merge([
        line(e, halfL * 2 - 0.012, -halfW + e / 2 + 0.006, 0),
        line(e, halfL * 2 - 0.012, halfW - e / 2 - 0.006, 0),
        line(halfW * 2 - 0.012, e, 0, -halfL + e / 2 + 0.006),
        line(halfW * 2 - 0.012, e, 0, halfL - e / 2 - 0.006),
        line(0.014, halfL * 2 - 0.03, 0, 0),
      ]),
      vinyl({
        roughness: 0.5,
        rim: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        ...(look.glow ? { emissive: new THREE.Color(look.glow), emissiveIntensity: 0.9 } : {}),
      }),
    );
    lines.receiveShadow = true;
    this.lines = lines.material;
    this.rest0 = { color: new THREE.Color(look.glow ?? '#000000'), k: look.glow ? 0.9 : 1 };

    const legs: THREE.BufferGeometry[] = [paint(box(halfW * 2 - 0.12, 0.07, halfL * 2 - 0.12, 0.02), look.frame, [0, H - 0.068, 0])];
    for (const z of [-0.88, 0.88]) {
      for (const x of [-0.62, 0.62])
        legs.push(
          paint(tube(0.036, 0.03, H - 0.16, 14), look.leg, [x, (H - 0.16) / 2 + 0.07, z]),
          paint(tube(0.055, 0.055, 0.045, 16), '#2b2f3a', [x, 0.055, z], 1, [0, 0, Math.PI / 2]),
        );
      legs.push(paint(tube(0.022, 0.022, 1.24, 10), look.leg, [0, 0.2, z], 1, [0, 0, Math.PI / 2]));
    }
    const frame = new THREE.Mesh(merge(legs), vinyl({ rim: 0.2 }));
    frame.castShadow = true;
    frame.receiveShadow = true;

    const w = halfW + netOver,
      posts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1])
      posts.push(
        paint(tube(0.014, 0.014, NET + 0.05, 10), '#30343f', [s * w, H + NET / 2 + 0.004, 0]),
        paint(box(0.13, 0.03, 0.07, 0.012), '#30343f', [s * (halfW + 0.06), H - 0.02, 0]),
        paint(new THREE.SphereGeometry(0.02, 12, 8), look.net, [s * w, H + NET + 0.03, 0]),
      );
    const post = new THREE.Mesh(merge(posts), vinyl());
    post.castShadow = true;

    const cloth = drawn(1024, 80, (c, W, h) => {
      c.clearRect(0, 0, W, h);
      c.strokeStyle = 'rgba(255,255,255,.62)';
      c.lineWidth = 1.5;
      for (let x = 0; x <= W; x += 10) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, h);
        c.stroke();
      }
      for (let y = 0; y <= h; y += 10) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(W, y);
        c.stroke();
      }
      c.fillStyle = '#fff';
      c.fillRect(0, 0, W, 13);
      c.fillStyle = 'rgba(16,24,48,.2)';
      c.fillRect(0, 13, W, h);
    });
    const geo = new THREE.PlaneGeometry(w * 2, NET, 36, 3);
    this.net = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: cloth,
        transparent: true,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        roughness: 0.9,
        depthWrite: false,
      }),
    );
    this.net.position.set(0, H + NET / 2 + 0.004, 0);
    this.net.renderOrder = 2;
    // Seen from above the net is only a line, so the white band on top gets a real thickness.
    const band = new THREE.Mesh(paint(box(w * 2, 0.016, 0.014, 0.006, 2), look.net, [0, H + NET, 0]), vinyl({ rim: 0 }));
    band.castShadow = true;
    this.band = band;
    this.rest = (geo.attributes.position!.array as Float32Array).slice();
    this.root.add(top, lines, frame, post, this.net, band);
  }
  private band: THREE.Mesh;
  private lines: THREE.MeshStandardMaterial;
  private rest0: { color: THREE.Color; k: number };
  /** The lines light up in the colour of the multiplier. null: as they are painted. */
  glow(color: string | null, k = 0.7) {
    if (color) this.lines.emissive.set(color);
    else this.lines.emissive.copy(this.rest0.color);
    this.lines.emissiveIntensity = color ? k : this.rest0.k;
  }
  dispose() {
    this.root.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material as THREE.MeshStandardMaterial;
        m.map?.dispose();
        m.dispose();
      }
    });
    this.root.removeFromParent();
  }

  /** Hit at x with this strength (0..1), pushed away from the hitter (dir -1 or +1 along z). */
  shake(x: number, strength: number, dir: number) {
    this.waveX = x;
    this.wave = Math.min(1, 0.3 + strength) * dir;
    this.t = 0;
  }

  update(dt: number) {
    if (!this.wave) return;
    this.t += dt;
    const fade = Math.exp(-this.t * 5),
      p = this.net.geometry.attributes.position as THREE.BufferAttribute,
      w = halfW + netOver;
    for (let i = 0; i < p.count; i++) {
      const x = this.rest[i * 3]!,
        y = this.rest[i * 3 + 1]!,
        near = Math.exp(-(((x - this.waveX) / 0.34) ** 2)),
        loose = 1 - (x / w) ** 2;
      p.setZ(
        i,
        this.wave *
          fade *
          loose *
          (near * 0.075 * Math.cos(this.t * 26) + 0.012 * Math.sin(this.t * 34 - Math.abs(x - this.waveX) * 9)) *
          (0.55 + 0.45 * (y / NET + 0.5)),
      );
    }
    p.needsUpdate = true;
    this.band.position.z = this.wave * fade * 0.02 * Math.cos(this.t * 26);
    if (fade < 0.01) {
      this.wave = 0;
      this.band.position.z = 0;
    }
  }
}
