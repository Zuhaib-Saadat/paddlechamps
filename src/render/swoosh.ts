// The streak a racket leaves in the air. It shows where the swing went, in the colour of the spin it gives.
import * as THREE from 'three';

/** Remembered places of the blade, points drawn between two of them, how long the streak usually hangs in the air, and the least time between two places. */
const KEEP = 32, SUB = 4, N = (KEEP - 1) * SUB + 1, LIFE = 0.17, GAP = 1 / 72;

export class Swoosh {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private tip = Array.from({ length: KEEP }, () => new THREE.Vector3()); // newest first
  private low = Array.from({ length: KEEP }, () => new THREE.Vector3());
  private age = new Float32Array(KEEP);
  private n = 0; private life = LIFE; private since = 0;
  private pos: THREE.BufferAttribute;
  private fade: THREE.BufferAttribute;

  constructor() {
    const geo = new THREE.BufferGeometry(), side = new Float32Array(N * 2), index: number[] = [];
    for (let i = 0; i < N; i++) { side[i * 2 + 1] = 1; if (i < N - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.fade = new THREE.BufferAttribute(new Float32Array(N * 2), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos); geo.setAttribute('fade', this.fade); geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); geo.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color('#fff') }, power: { value: 0.6 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float fade, side; varying float a, s; void main() { a = fade; s = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 color; uniform float power; varying float a, s; void main() { float k = a * power * smoothstep(0., .75, s) * smoothstep(1., .93, s); if (k < .01) discard; gl_FragColor = vec4(mix(color, vec3(1.), smoothstep(.72, .95, s) * .75), k);\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }

  /** Which way one looks at it, if the streak shall always show its full width. Otherwise it is as wide as the blade seen from there. */
  private view: THREE.Vector3 | null = null; private wide = new THREE.Vector3(0, 1, 0);

  /** A new swing: forget the old one. life: how long the streak stays, in seconds. */
  start(color: THREE.ColorRepresentation, power: number, life = LIFE, view: THREE.Vector3 | null = null) { this.n = 0; this.life = life; this.view = view; this.mesh.material.uniforms.color!.value.set(color); this.mesh.material.uniforms.power!.value = power; }

  /** blade, up: where the blade is and which way it points. Without them the streak only fades. */
  update(dt: number, blade: THREE.Vector3 | null, up: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) this.age[i]! += dt;
    if (blade && dt > 0) {
      // The newest place moves along with the blade until it is time for the next one: fast screens would fill the list in no time.
      if (this.n < 2 || (this.since += dt) >= GAP) { this.since = 0; this.tip.unshift(this.tip.pop()!); this.low.unshift(this.low.pop()!); this.age.copyWithin(1, 0, KEEP - 1); this.n = Math.min(KEEP, this.n + 1); }
      if (this.view) { if (this.n > 1) { P.lerpVectors(this.low[1]!, this.tip[1]!, 0.413); P.subVectors(blade, P).cross(this.view); if (P.lengthSq() > 1e-5) this.wide.lerp(P.normalize(), this.n < 3 ? 1 : 0.6).normalize(); } up = this.wide; }
      this.tip[0]!.copy(blade).addScaledVector(up, 0.128); this.low[0]!.copy(blade).addScaledVector(up, -0.09); this.age[0] = 0;
    }
    while (this.n && this.age[this.n - 1]! > this.life) this.n--;
    if (!(this.mesh.visible = this.n > 1)) return;
    for (let i = 0; i < N; i++) {
      const u = Math.min(i / SUB, this.n - 1), k = Math.min(Math.floor(u), this.n - 2), f = u - k, old = this.age[k]! + (this.age[k + 1]! - this.age[k]!) * f, a = Math.max(0, 1 - old / this.life);
      this.at(this.tip, k, f); this.pos.setXYZ(i * 2 + 1, P.x, P.y, P.z); this.at(this.low, k, f); this.pos.setXYZ(i * 2, P.x, P.y, P.z);
      this.fade.setX(i * 2, a); this.fade.setX(i * 2 + 1, a);
    }
    this.pos.needsUpdate = this.fade.needsUpdate = true;
  }
  /** A smooth curve through the remembered points. */
  private at(l: THREE.Vector3[], k: number, f: number) {
    const a = l[Math.max(0, k - 1)]!, b = l[k]!, c = l[k + 1]!, d = l[Math.min(this.n - 1, k + 2)]!, f2 = f * f, f3 = f2 * f;
    P.set(0, 0, 0).addScaledVector(a, -0.5 * f3 + f2 - 0.5 * f).addScaledVector(b, 1.5 * f3 - 2.5 * f2 + 1).addScaledVector(c, -1.5 * f3 + 2 * f2 + 0.5 * f).addScaledVector(d, 0.5 * f3 - 0.5 * f2);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const P = new THREE.Vector3();
