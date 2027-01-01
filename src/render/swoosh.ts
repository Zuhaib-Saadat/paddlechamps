// The streak a racket leaves in the air. It shows where the swing went: in the colour of the spin it gives, or as the trail that its
// owner has chosen in the locker. The spin can always be read from the ball, so a trail hides nothing from the other player.
import * as THREE from 'three';
import type { Trail } from './looks.ts';

/** Remembered places of the blade, points drawn between two of them, how long the streak usually hangs in the air, and the least time between two places. */
const KEEP = 32,
  SUB = 4,
  N = (KEEP - 1) * SUB + 1,
  LIFE = 0.17,
  GAP = 1 / 72;
/** kind: how the ribbon is drawn (see the shader). life: how long it stays, at least. color: of a plain ribbon that has something else flying around it. */
const STYLE: Record<Trail, { kind: number; life: number; color?: string }> = {
  sparks: { kind: 0, life: 0.24, color: '#ffa928' },
  bubbles: { kind: 0, life: 0.24, color: '#9fe4ff' },
  petals: { kind: 0, life: 0.24, color: '#ff9cc6' },
  stars: { kind: 0, life: 0.24, color: '#ffe066' },
  comet: { kind: 1, life: 0.42 },
  flames: { kind: 2, life: 0.42 },
  lightning: { kind: 3, life: 0.36 },
  rainbow: { kind: 4, life: 0.46 },
  gold: { kind: 5, life: 0.44 },
  aurora: { kind: 6, life: 0.62 },
};
const VERTEX = `attribute float fade, side, run; uniform int kind; uniform float time; varying float a, s, r;
void main() { a = fade; s = side; r = run; vec3 p = position; float old = 1. - fade;
  if (kind == 2) p.y += old * old * (.1 + .16 * side);
  if (kind == 6) p.y += side * (.2 + .1 * sin(run * 8. + time * 3.)) - .08;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
/** One shader for all of them, so that it is ready whoever comes along. a: 1 where the racket is, 0 where the streak ends. s: across, r: metres along it. */
const FRAGMENT = `uniform vec3 color; uniform float power, time; uniform int kind; varying float a, s, r;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
vec3 dye(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
void main() {
  float k = a * power * smoothstep(0., .75, s) * smoothstep(1., .93, s), end = smoothstep(0., .3, a); vec3 c = mix(color, vec3(1.), smoothstep(.72, .95, s) * .75);
  if (kind == 1) { float w = .1 + .42 * a, m = abs(s - .56); k = smoothstep(w, w * .2, m) * end * (.55 + .45 * a); c = mix(mix(dye(.42, .2, 1.), dye(.2, .8, 1.), a), vec3(1.), smoothstep(w * .55, 0., m) * a); }
  else if (kind == 2) { float n = noise(vec2(r * 8., s * 3. - time * 5.)) * .62 + noise(vec2(r * 19., s * 6. - time * 9.)) * .38, h = a * 1.25 + .28 - n - abs(s - .46) * .9; k = smoothstep(0., .14, h); c = mix(dye(.93, .16, .05), dye(1., .5, .05), smoothstep(.04, .24, h)); c = mix(c, dye(1., .85, .22), smoothstep(.22, .46, h)); c = mix(c, vec3(1.), smoothstep(.5, .85, h)); }
  else if (kind == 3) { float beat = floor(time * 24.), v = 0., g = 0.; for (int i = 0; i < 3; i++) { float q = float(i), x = r * (7. + q * 4.) + q * 5.3 + hash(vec2(beat, q)) * 9., z = mix(hash(vec2(floor(x), q)), hash(vec2(floor(x) + 1., q)), fract(x)), d = abs(s - .12 - .76 * z); v = max(v, smoothstep(.075 - .012 * q, .02, d)); g = max(g, smoothstep(.34, 0., d)); } k = max(v, g * .5) * end; c = mix(dye(.45, .3, 1.), dye(.92, .97, 1.), v); }
  else if (kind == 4) { float b = floor(clamp(s, 0., .999) * 6.); c = b < 1. ? dye(.66, .3, 1.) : b < 2. ? dye(.16, .6, 1.) : b < 3. ? dye(.2, .87, .42) : b < 4. ? dye(1., .87, .2) : b < 5. ? dye(1., .54, .1) : dye(1., .24, .32); c = mix(c, vec3(1.), .35 * smoothstep(.86, 1., a)); k = end * (.55 + .4 * a) * smoothstep(0., .04, s) * smoothstep(1., .96, s); }
  else if (kind == 5) { vec2 q = vec2(r * 34., s * 8.); float h = hash(floor(q)), on = step(.7, h) * (.5 + .5 * sin(time * 26. + h * 60.)) * smoothstep(.62, .2, length(fract(q) - .5)); c = mix(mix(dye(.86, .5, .05), dye(1., .8, .24), s), dye(1., .98, .82), on); k = end * (.62 * a * smoothstep(0., .3, s) * smoothstep(1., .85, s) + on * .9); }
  else if (kind == 6) { float ray = .5 + .5 * sin(r * 26. + sin(r * 7. + time * 3.) * 2.4), up = smoothstep(0., .1, s) * pow(1. - s, .6); c = mix(dye(.3, 1., .62), mix(dye(.2, .8, 1.), dye(.72, .34, 1.), smoothstep(.4, .95, s)), smoothstep(.12, .55, s)); c = mix(c, vec3(1.), .3 * ray * up); k = end * up * (.4 + .6 * ray) * (.45 + .55 * a); }
  if (k < .01) discard; gl_FragColor = vec4(c, k);
  #include <colorspace_fragment>
}`;

export class Swoosh {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private tip = Array.from({ length: KEEP }, () => new THREE.Vector3()); // newest first
  private low = Array.from({ length: KEEP }, () => new THREE.Vector3());
  private age = new Float32Array(KEEP);
  private way = new Float32Array(KEEP);
  private n = 0;
  private life = LIFE;
  private since = 0;
  private pos: THREE.BufferAttribute;
  private fade: THREE.BufferAttribute;
  private run: THREE.BufferAttribute;
  private style: (typeof STYLE)[Trail] | null;

  constructor(trail?: Trail) {
    this.style = trail ? STYLE[trail] : null;
    const geo = new THREE.BufferGeometry(),
      side = new Float32Array(N * 2),
      index: number[] = [],
      live = (n: number, size: number) => new THREE.BufferAttribute(new Float32Array(n), size).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) {
      side[i * 2 + 1] = 1;
      if (i < N - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.pos = live(N * 6, 3);
    this.fade = live(N * 2, 1);
    this.run = live(N * 2, 1);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('fade', this.fade);
    geo.setAttribute('run', this.run);
    geo.setAttribute('side', new THREE.BufferAttribute(side, 1));
    geo.setIndex(index);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color('#fff') },
        power: { value: 0.6 },
        time: { value: 0 },
        kind: { value: this.style?.kind ?? 0 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
  }

  /** Which way one looks at it, if the streak shall always show its full width. Otherwise it is as wide as the blade seen from there. */
  private view: THREE.Vector3 | null = null;
  private wide = new THREE.Vector3(0, 1, 0);

  /** A new swing: forget the old one. life: how long the streak stays, in seconds. */
  start(color: THREE.ColorRepresentation, power: number, life = LIFE, view: THREE.Vector3 | null = null) {
    const s = this.style,
      u = this.mesh.material.uniforms;
    this.n = 0;
    this.life = Math.max(life, s?.life ?? 0);
    this.view = view;
    u.color!.value.set(s?.color ?? color);
    u.power!.value = s ? Math.max(0.6, power) : power;
  }

  /** blade, up: where the blade is and which way it points. Without them the streak only fades. */
  update(dt: number, blade: THREE.Vector3 | null, up: THREE.Vector3) {
    this.mesh.material.uniforms.time!.value += dt;
    for (let i = 0; i < this.n; i++) this.age[i]! += dt;
    if (blade && dt > 0) {
      // The newest place moves along with the blade until it is time for the next one: fast screens would fill the list in no time.
      if (this.n < 2 || (this.since += dt) >= GAP) {
        this.since = 0;
        this.tip.unshift(this.tip.pop()!);
        this.low.unshift(this.low.pop()!);
        this.age.copyWithin(1, 0, KEEP - 1);
        this.way.copyWithin(1, 0, KEEP - 1);
        this.n = Math.min(KEEP, this.n + 1);
      }
      if (this.view) {
        if (this.n > 1) {
          P.lerpVectors(this.low[1]!, this.tip[1]!, 0.413);
          P.subVectors(blade, P).cross(this.view);
          if (P.lengthSq() > 1e-5) this.wide.lerp(P.normalize(), this.n < 3 ? 1 : 0.6).normalize();
        }
        up = this.wide;
      }
      this.tip[0]!.copy(blade).addScaledVector(up, 0.128);
      this.low[0]!.copy(blade).addScaledVector(up, -0.09);
      this.age[0] = 0;
      this.way[0] = this.n > 1 ? this.way[1]! + this.tip[0]!.distanceTo(this.tip[1]!) : 0;
    }
    while (this.n && this.age[this.n - 1]! > this.life) this.n--;
    if (!(this.mesh.visible = this.n > 1)) return;
    for (let i = 0; i < N; i++) {
      const u = Math.min(i / SUB, this.n - 1),
        k = Math.min(Math.floor(u), this.n - 2),
        f = u - k,
        old = this.age[k]! + (this.age[k + 1]! - this.age[k]!) * f,
        a = Math.max(0, 1 - old / this.life),
        w = this.way[k]! + (this.way[k + 1]! - this.way[k]!) * f;
      this.at(this.tip, k, f);
      this.pos.setXYZ(i * 2 + 1, P.x, P.y, P.z);
      this.at(this.low, k, f);
      this.pos.setXYZ(i * 2, P.x, P.y, P.z);
      this.fade.setX(i * 2, a);
      this.fade.setX(i * 2 + 1, a);
      this.run.setX(i * 2, w);
      this.run.setX(i * 2 + 1, w);
    }
    this.pos.needsUpdate = this.fade.needsUpdate = this.run.needsUpdate = true;
  }
  /** A smooth curve through the remembered points. */
  private at(l: THREE.Vector3[], k: number, f: number) {
    const a = l[Math.max(0, k - 1)]!,
      b = l[k]!,
      c = l[k + 1]!,
      d = l[Math.min(this.n - 1, k + 2)]!,
      f2 = f * f,
      f3 = f2 * f;
    P.set(0, 0, 0)
      .addScaledVector(a, -0.5 * f3 + f2 - 0.5 * f)
      .addScaledVector(b, 1.5 * f3 - 2.5 * f2 + 1)
      .addScaledVector(c, -1.5 * f3 + 2 * f2 + 0.5 * f)
      .addScaledVector(d, 0.5 * f3 - 0.5 * f2);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
const P = new THREE.Vector3();
