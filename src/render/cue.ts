// "Be here, swipe now": a ring in the air where you will meet the ball, and a second one that closes onto it.
// The two rings touch exactly at the best moment to swipe, and the fixed ring is as thick as the perfect window is long.
import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import type { Grade } from '../core/shots.ts';

const FAR = 3.1;
export const CUE_TIME = 0.62;
export const GRADE = { perfect: '#ffd23e', good: '#7dffa8', early: '#7fd4ff', late: '#ff9b6b', miss: '#ff5470' } as const satisfies Record<
  Grade,
  string
>;

export interface CueState {
  x: number;
  y: number;
  z: number;
  /** Seconds until the best moment to swipe; negative afterwards. */
  left: number;
  /** Half the length of the perfect window in seconds. */
  window: number;
  reach: boolean;
  high: boolean;
  held: boolean;
  /** A high ball on its way down: the ring is there early, broken into dashes. That means: come here and wait. */
  tall: boolean;
  /** The low ball for the snake shot: purple, with an S in it, and dashed as long as it means waiting. */
  low: boolean;
  /** How far the player still is from the ball sideways (for the arrow), + to the right. */
  off: number;
}

/** For shaders: how far a point is from an S of two bows with radius k around the middle. */
export const ESS = `float bow(vec2 q, float k) { vec2 a = q - vec2(0., k); float t = atan(a.y, a.x); return t > -1.5708 && t < .5 ? min(length(a - k * vec2(.8776, .4794)), length(q)) : abs(length(a) - k); } float ess(vec2 q, float k) { return min(bow(q, k), bow(-q, k)); }`;

export class Cue {
  readonly mesh: THREE.Mesh;
  private u = {
    size: { value: 0.16 },
    left: { value: 9 },
    band: { value: 0.1 },
    color: { value: new THREE.Color('#fff') },
    alpha: { value: 0 },
    flash: { value: 0 },
    flashColor: { value: new THREE.Color('#fff') },
    fill: { value: 0 },
    off: { value: 0 },
    time: { value: 0 },
    wait: { value: 0 },
    low: { value: 0 },
  };
  private shown = 0;
  private last = new THREE.Vector3();
  private flashT = 9;
  /** 1 always shown, 0 hidden: players who do not need the ring any more can let it fade. */
  strength = 1;

  constructor() {
    // One square that always faces the camera; the rings are drawn by the shader, so they stay sharp at any size.
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `uniform float size; varying vec2 p; void main() { p = position.xy * ${(FAR + 0.4).toFixed(2)}; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); c.xy += p * size; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `
        uniform float left, band, alpha, flash, fill, off, time, wait, low; uniform vec3 color, flashColor; varying vec2 p;
        ${ESS}
        float line(float r, float at, float w) { float e = fwidth(r); return smoothstep(w + e, w - e, abs(r - at)); }
        void main() {
          float r = length(p), e = fwidth(r);
          // The fixed ring with a dark edge, readable on everything.
          float spot = line(r, 1., band), rim = line(r, 1., band + .1) * .5;
          float dash = mix(1., smoothstep(.1, .16, abs(fract(atan(p.y, p.x) * 1.27324 + time * .7) - .5)), wait); spot *= dash; rim *= dash;
          float at = clamp(1. + left * ${((FAR - 1) / CUE_TIME).toFixed(3)}, .25, ${FAR.toFixed(2)});
          float near = smoothstep(${FAR.toFixed(2)}, 1.6, at);
          float close = line(r, at, .075) * (.35 + .65 * near) * (1. - wait), closeRim = line(r, at, .15) * .35 * near;
          float inside = smoothstep(1. + e, 1. - e, r) * fill;
          float a = max(max(spot, rim), max(max(close, closeRim), inside)) * alpha;
          vec3 c = mix(vec3(.05, .06, .2), color, max(spot, close)); c = mix(c, color, inside * (1. - max(spot, close)) * .9);
          // The S is gone when the ball gets there.
          if (low > .01) { float s = ess(p, .29), show = low * alpha * smoothstep(.06, .24, left), edge = smoothstep(.17 + e, .17 - e, s) * .55 * show, ink = smoothstep(.095 + e, .095 - e, s) * show; c = mix(mix(c, vec3(.05, .06, .2), edge), vec3(1.), ink); a = max(a, max(edge, ink)); }
          // An arrow towards the side to run to.
          if (abs(off) > .01) { vec2 q = vec2(p.x * sign(off), abs(p.y)); float beat = .5 + .5 * sin(time * 14.); for (int i = 0; i < 2; i++) { float s = q.x + q.y - 2. - float(i) * .5; float w = step(q.y, .5) * smoothstep(.17, .13, abs(s)) * step(1.2, q.x) * alpha * (.55 + .45 * abs(beat - float(i) * .6)) * clamp(abs(off) * 3., 0., 1.); a = max(a, w); c = mix(c, vec3(1.), w); } }
          float ringOut = line(r, 1. + flash * 2.1, .16 * (1. - flash)) * (1. - flash) * step(.001, flash);
          float burst = smoothstep(1., .2, r) * (1. - flash) * step(.001, flash) * .7;
          a = max(a, max(ringOut, burst)); c = mix(c, flashColor, clamp(max(ringOut, burst) * 1.6, 0., 1.));
          if (a < .01) discard;
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  /** Tells how well the swipe was timed, in the grade's colour. */
  flash(grade: Grade) {
    this.u.flashColor.value.set(GRADE[grade]);
    this.flashT = 0;
  }

  update(dt: number, s: CueState | null) {
    this.u.time.value += dt;
    this.flashT += dt;
    const waiting = !!s && (s.tall || s.low) && s.left >= CUE_TIME,
      on = s && (s.left < CUE_TIME || waiting) && s.left > -0.16 && this.strength > 0;
    this.shown += ((on ? 1 : 0) - this.shown) * Math.min(1, dt * (on ? 16 : 26));
    if (s && on) {
      if (this.shown < 0.1) this.last.set(s.x, s.y, s.z);
      else this.last.lerp(P.set(s.x, s.y, s.z), Math.min(1, dt * 22));
      this.u.left.value = s.left;
      this.u.band.value = clamp((s.window * (FAR - 1)) / CUE_TIME, 0.07, 0.3);
      this.u.color.value.lerp(
        C.set(!s.reach ? '#ff7d8f' : s.low ? (waiting ? '#e2c2ff' : '#c77dff') : waiting ? '#d5e8ff' : s.high ? '#ffcf30' : '#ffffff'),
        Math.min(1, dt * 24),
      );
      this.u.wait.value += ((waiting ? 1 : 0) - this.u.wait.value) * Math.min(1, dt * 18);
      this.u.low.value += ((s.low ? 1 : 0) - this.u.low.value) * Math.min(1, dt * 18);
      this.u.fill.value += ((s.held ? 0.5 : 0) + (Math.abs(s.left) < s.window ? 0.45 : 0) - this.u.fill.value) * Math.min(1, dt * 40);
      this.u.off.value = s.reach ? 0 : s.off;
      this.u.size.value = s.high ? 0.185 : 0.16;
    }
    this.u.alpha.value = this.shown * this.strength;
    this.u.flash.value = this.flashT < 0.34 ? Math.max(0.002, this.flashT / 0.34) : 0;
    this.mesh.position.copy(this.last);
    this.mesh.visible = this.shown > 0.01 || this.flashT < 0.34;
  }
}
const P = new THREE.Vector3(),
  C = new THREE.Color();
