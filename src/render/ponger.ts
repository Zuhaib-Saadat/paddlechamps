// A character: big head, round body, bendy arms, and a racket that meets the ball exactly when and where the match says so.
// Everything is computed from what is going on; there are no recorded animations. Works in the player's own frame:
// x to their right, y up, -z towards the table. The root group is turned around for the player on the far side.
import * as THREE from 'three';
import { clamp, lerp, smooth, span } from '../core/math.ts';
import type { Incoming, Swing } from '../core/match.ts';
import { TOSS } from '../core/match.ts';
import { isStyle } from '../core/shots.ts';
import { design } from './design.ts';
import { Face, type Mood } from './face.ts';
import { Footwork } from './footwork.ts';
import { HEAD_R, SQUASH, buildHead } from './head.ts';
import { Limbs } from './limbs.ts';
import type { Look } from './looks.ts';
import { SPIN } from './ballview.ts';
import { ball, box, cone, merge, paint, pill, ring, tint, toy, tube, turned, vinyl, type V3 } from './shape.ts';
import { Swoosh } from './swoosh.ts';

const V = THREE.Vector3;
const HIP = 0.4, NECK = 1.115, GRIP = 0.17;

/** b: middle of the blade. n: the way the hitting side faces. u: from the hand to the blade. off: the other hand. */
interface Pose { b: THREE.Vector3; n: THREE.Vector3; u: THREE.Vector3; off: THREE.Vector3; yaw: number; lean: number; roll: number; low: number }
const pose = (b: V3, n: V3, u: V3, off: V3, yaw: number, lean: number, low = 0.03, roll = 0): Pose => ({ b: new V(...b), n: new V(...n).normalize(), u: new V(...u).normalize(), off: new V(...off), yaw, lean, roll, low });
const copy = (a: Pose, to: Pose) => { to.b.copy(a.b); to.n.copy(a.n); to.u.copy(a.u); to.off.copy(a.off); to.yaw = a.yaw; to.lean = a.lean; to.roll = a.roll; to.low = a.low; return to; };
const mix = (a: Pose, b: Pose, k: number, to: Pose) => {
  to.b.lerpVectors(a.b, b.b, k); to.n.lerpVectors(a.n, b.n, k).normalize(); to.u.lerpVectors(a.u, b.u, k).normalize(); to.off.lerpVectors(a.off, b.off, k);
  to.yaw = lerp(a.yaw, b.yaw, k); to.lean = lerp(a.lean, b.lean, k); to.roll = lerp(a.roll, b.roll, k); to.low = lerp(a.low, b.low, k); return to;
};

/** How long the streak of a style shot stays: long enough to show the whole circle, and the S. */
const LONG = 0.34;
/** The colour and the strength of the streak behind the racket. */
const STREAK: Record<Swing['shot'], [string, number]> = { drive: [SPIN.top, 0.6], curve: [SPIN.side, 0.7], chop: [SPIN.back, 0.65], drop: [SPIN.back, 0.4], block: ['#ffffff', 0.35], lob: ['#ffffff', 0.45], power: [SPIN.smash, 0.8], smash: [SPIN.smash, 0.95], serve: ['#ffffff', 0.5], turnaround: [SPIN.side, 0.95], snake: [SPIN.side, 0.95] };

// Swings end beside the head, not in front of it: the player looks at their own character from behind.
const READY = pose([0.36, 0.95, -0.3], [-0.2, 0.05, -1], [0.42, 0.9, -0.12], [-0.27, 0.8, -0.27], 0, 0.17, 0.05);
const FORE = {
  back: pose([0.64, 0.86, 0.2], [0.8, 0, -0.6], [0.5, 0.3, 0.8], [-0.2, 0.9, -0.36], -0.8, 0.12, 0.09),
  thru: pose([-0.46, 1.42, -0.3], [-0.72, -0.35, -0.6], [-0.72, 0.68, -0.14], [-0.4, 0.72, 0.1], 0.72, 0.22, 0.02),
};
const BACK = {
  back: pose([-0.36, 0.83, -0.06], [-0.35, 0.05, -0.93], [-0.95, 0.15, 0.2], [-0.3, 0.8, -0.05], 0.72, 0.18, 0.08),
  thru: pose([0.6, 1.32, -0.34], [0.6, -0.25, -0.76], [0.8, 0.6, -0.1], [-0.4, 0.7, 0.14], -0.5, 0.18, 0.02),
};
const CHOP = {
  back: pose([0.52, 1.3, 0.06], [0.35, 0.5, -0.78], [0.45, 0.86, 0.22], [-0.25, 0.85, -0.3], -0.55, 0.06, 0.04),
  thru: pose([0.4, 0.68, -0.62], [0, 0.72, -0.68], [0.6, 0.02, -0.8], [-0.42, 0.75, 0.05], 0.32, 0.34, 0.1),
};
const BCHOP = {
  back: pose([-0.3, 1.24, -0.06], [-0.2, 0.5, -0.83], [-0.75, 0.6, 0.1], [-0.3, 0.84, -0.2], 0.55, 0.08, 0.04),
  thru: pose([-0.36, 0.7, -0.62], [0.1, 0.72, -0.68], [-0.62, 0.05, -0.78], [-0.42, 0.72, 0.1], -0.1, 0.32, 0.1),
};
const SMASH = {
  back: pose([0.36, 1.66, 0.26], [0.2, 0.5, -0.84], [0.12, 0.86, 0.5], [-0.24, 1.32, -0.4], -0.75, -0.14, 0.06),
  thru: pose([-0.44, 0.62, -0.42], [-0.4, -0.66, -0.6], [-0.62, -0.42, -0.66], [-0.44, 0.7, 0.2], 0.85, 0.5, 0.1),
};
const SERVE = {
  hold: pose([0.42, 0.92, -0.1], [0.3, 0.05, -0.95], [0.72, 0.6, -0.1], [-TOSS.x, TOSS.y - 0.075, -TOSS.z], -0.18, 0.14, 0.04),
  back: pose([0.6, 1.06, 0.22], [0.75, 0.1, -0.65], [0.55, 0.55, 0.6], [-0.18, 1.26, -0.36], -0.72, 0.04, 0.07),
};
// Turning around: the racket trails behind the turn, on its own side or across the body, and the other arm flies out.
const WHIRL = {
  open: pose([0.7, 1.0, 0.2], [0.7, 0.1, -0.7], [0.86, 0.22, 0.42], [-0.62, 1.12, -0.02], -0.35, 0.06, 0.05, 0.08),
  cross: pose([-0.62, 1.02, 0.02], [-0.7, 0.1, -0.7], [-0.92, 0.24, 0.14], [0.02, 1.36, 0.3], 0.45, 0.06, 0.05, -0.08),
};
// From below the table: deep down, the racket low beside the knee. The swing itself is in slither().
const SNAKE = pose([0.62, 0.42, 0.0], [-0.2, 0.62, -0.76], [0.8, -0.42, -0.2], [-0.5, 0.98, -0.26], -0.45, 0.4, 0.17, -0.06);
const CHEER = pose([0.36, 1.72, -0.05], [0, 0.1, -1], [0.18, 0.98, 0], [-0.4, 1.62, -0.04], 0, -0.1, -0.02);
const SULK = pose([0.3, 0.42, -0.16], [0, 0, -1], [0.05, -0.98, -0.12], [-0.28, 0.44, -0.14], 0, 0.36, 0.07);
const SHRUG = pose([0.52, 0.98, -0.24], [0.1, 0.7, -0.7], [0.6, 0.6, -0.4], [-0.5, 1.0, -0.24], 0, 0.02, 0.01);
const WAVE = pose([0.3, 0.72, -0.24], [0, 0.1, -1], [0.3, 0.9, -0.1], [-0.42, 1.52, -0.12], 0.1, 0.05, 0);

// Moves that a player can ask for while the ball rests. They end at once when there is something to do.
const TRICK = {
  dip: pose([0.34, 0.74, -0.3], [0, 0.1, -1], [0.1, 0.98, -0.16], [-0.3, 0.86, -0.24], 0, 0.2, 0.1),
  up: pose([0.33, 1.2, -0.28], [0, 0.1, -1], [0.04, 1, -0.04], [-0.4, 0.98, -0.16], 0, -0.06, 0),
};
const DISCO = {
  high: pose([0.52, 1.62, -0.12], [0.1, 0.1, -1], [0.55, 0.83, 0], [-0.24, 0.66, -0.2], -0.3, 0.02, 0.03, -0.12),
  low: pose([-0.16, 0.74, -0.4], [0, 0.2, -1], [-0.62, -0.5, -0.5], [-0.27, 0.66, -0.16], 0.4, 0.12, 0.1, 0.12),
};
const TWIST = pose([0.4, 0.82, -0.2], [0, 0.2, -1], [0.45, 0.4, -0.8], [-0.4, 0.82, -0.2], 0, 0.14, 0.09);
// The racket as a guitar: the blade before the belly, the other hand on it.
const GUITAR = pose([-0.16, 0.74, -0.36], [0.05, 0.12, -1], [-0.94, -0.3, -0.12], [-0.2, 0.8, -0.44], 0.1, -0.1, 0.05);
const ROBOT = {
  a: pose([0.42, 1.36, -0.22], [0, 0, -1], [0, 1, 0], [-0.42, 0.62, -0.24], 0.34, 0, 0.02),
  b: pose([0.42, 0.44, -0.24], [0, 0, -1], [0, -1, 0], [-0.42, 1.26, -0.22], -0.34, 0, 0.02),
};
const SPIN_UP = pose([0.3, 1.62, -0.1], [0, 0.1, -1], [0.2, 0.98, 0], [-0.46, 1.2, -0.06], 0, -0.02, 0);
const BOW = pose([0.44, 0.8, 0.08], [0.5, 0, -0.85], [0.8, -0.5, 0.2], [-0.06, 0.68, -0.34], 0, 0.95, 0.05);
/** Seconds: when the racket leaves the hand, and when it is back. Turns on the way. How high, in body sizes. */
const FLY = { from: 0.2, to: 1.02, turns: 3, high: 0.95 } as const;
/** Beats per second of the dances. */
const STEPS = 2.3;
/** What a player asked for with a swipe. */
const ASKED: ReadonlySet<Act> = new Set<Act>(['trick', 'disco', 'twist', 'bow', 'hop', 'guitar', 'robot', 'spin']);

export type Act = 'none' | 'cheer' | 'pump' | 'sulk' | 'shrug' | 'wave' | 'dizzy' | 'trick' | 'disco' | 'twist' | 'bow' | 'hop' | 'guitar' | 'robot' | 'spin';
export interface Scene {
  t: number; x: number; z: number; vx: number; vz: number;
  /** The ball in this player's own frame. */
  ball: { x: number; y: number; z: number } | null;
  inc: Incoming | null; swing: Swing | null; charge: number; winding: boolean;
  /** 0 to 1: leaning in over the table. */
  over: number;
  /** How far the body has turned along with the thumb, in whole turns, + to the right. */
  twirl: number;
  /** Serving: null, or seconds since the ball was thrown up (negative while it is still held). */
  serve: number | null;
}

export class Ponger {
  readonly root = new THREE.Group();
  readonly look: Look;
  readonly face: Face;
  private hips = new THREE.Group();
  private head = new THREE.Group();
  private limbs: Limbs;
  private racket = new THREE.Group();
  private swoosh: Swoosh;
  /** Where the blade is while it leaves a streak, in this player's own frame: whatever flies off it begins there. */
  readonly shed = { on: false, x: 0, y: 0, z: 0 };
  /** Turned on the spot, in radians: only in the locker, to be looked at from all sides. */
  turned = 0;
  /** Seen from above and behind, a smaller head leaves the view free to body and racket. */
  headSize = 1;
  /** 1 in menus and portraits, smaller at the table (see SMALL). The racket still meets the ball: only the body around it changes. */
  size = 1;
  /** 1 here, 0 gone: whoever is beaten in the endless rally shrinks away. */
  here = 1;
  get scale() { return this.look.tall * this.size; }
  /** From where one looks at this player, in their own frame: from behind and above, or from the other side of the table. */
  readonly view = new V(0, -0.83, -0.56);
  /** Without the racket, for a picture of the face alone. */
  unarmed(yes: boolean) { this.racket.visible = !yes; }
  private hands: THREE.Mesh[] = [];
  private shoes: THREE.Mesh[] = [];
  private tail: THREE.Group | null = null;
  private cape: THREE.Mesh | null = null;
  private capeRest: Float32Array | null = null;
  private mats: THREE.Material[] = [];
  private maps: THREE.Texture[] = [];
  private rubber: THREE.MeshStandardMaterial; private cover: THREE.MeshStandardMaterial | null = null;
  readonly hand: 1 | -1;

  private now = copy(READY, pose([0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0], 0, 0));
  private from = copy(READY, pose([0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0], 0, 0));
  private want = copy(READY, pose([0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0], 0, 0));
  private hit = copy(READY, pose([0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0], 0, 0));
  private swingAt = -1;
  private side: 1 | -1 = 1;
  /** Steps, lunges and dives. */
  legs = new Footwork();
  /** Seconds since the last ball was met: until then the arms belong to the ball, afterwards to the body. */
  private free = 9;
  private gaze = { yaw: 0, pitch: 0 };
  private act: { kind: Act; t: number; len: number } = { kind: 'none', t: 0, len: 0 };
  private time = Math.random() * 9;
  private blink = 2;
  private jump = 0;
  /** The racket in the air: how high above the hand, and how far around. */
  private toss = { y: 0, a: 0 };
  /** Dancing: how much each foot is lifted, and how far the hips are to the side. */
  private feet: [number, number] = [0, 0]; private sway = 0; private spin = 0; private spun = false;
  /** Turning around for a shot. k: whole turns by now, + to the right. at, from, t: which swing finishes it, where the body was then, and when.
   *  drawn: the streak has begun with the thumb, before there is a swing. */
  private whirl = { k: 0, at: -1, from: 0, t: 0, drawn: false };
  private flow = { x: 0, z: 0 };
  mood: Mood = 'calm';
  private moodFor = 0;

  constructor(look: Look, hand: 1 | -1 = 1) {
    this.look = look; this.hand = hand; this.swoosh = new Swoosh(look.trail);
    const skin = this.keep(vinyl({ roughness: 0.62 })), cloth = this.keep(vinyl({ roughness: 0.78, rim: 0.26 }));
    const t = look.tall, w = look.wide;

    // Body: shorts and shirt, turned on a lathe. The shirt is a picture, so that patterns and the back number are sharp.
    const shorts = paint(turned([[0.001, 0.318], [0.1, 0.32], [0.17, 0.355], [0.196, 0.43], [0.194, 0.5]]), look.shorts, [0, 0, 0], [w, 1, 0.88 * w]);
    const shirtGeo = turned([[0.2, 0.462], [0.204, 0.5], [0.206, 0.58], [0.196, 0.68], [0.17, 0.775], [0.115, 0.85], [0.06, 0.876], [0.001, 0.88]], 36);
    shirtGeo.scale(w, 1, 0.88 * w); shirtGeo.translate(0, -HIP, 0);
    if (look.belly) { const p = shirtGeo.attributes.position!; for (let i = 0; i < p.count; i++) { const k = Math.exp(-(((p.getY(i) - 0.17) / 0.13) ** 2)) * look.belly; if (p.getZ(i) < 0) p.setZ(i, p.getZ(i) * (1 + 0.55 * k)); p.setX(i, p.getX(i) * (1 + 0.16 * k)); } shirtGeo.computeVertexNormals(); }
    const map = shirt(look); this.maps.push(map);
    const shirtMat = this.keep(vinyl({ map, vertexColors: false, roughness: 0.78, rim: 0.24 })), torso = new THREE.Mesh(shirtGeo, shirtMat); torso.castShadow = torso.receiveShadow = true;
    const parts = [shorts.translate(0, -HIP, 0), paint(tube(0.062, 0.075, 0.1), look.skin, [0, 0.87 - HIP, 0]), ...dressed(look).map(g => g.translate(0, -HIP, 0))];
    for (const s of [-1, 1]) parts.push(paint(ball(0.074, 16, 12), look.shirt, [s * 0.172 * w, 0.785 - HIP, 0], [1, 0.95, 0.95]));
    this.hips.add(torso, toy(parts, cloth));

    this.face = new Face(look, HEAD_R, SQUASH);
    this.head.add(toy(buildHead(look), skin), this.face.mesh); this.head.position.y = NECK - HIP;
    if (look.hair.style === 'pony') {
      this.tail = new THREE.Group(); this.tail.position.set(0, 0.13, 0.25);
      this.tail.add(toy([paint(ball(0.045), look.extras.headband ?? '#ffffff'), paint(pill(0.075, 0.14, 12), look.hair.color, [0, -0.09, 0.075], [1, 1, 0.9], [-0.55, 0, 0]), paint(cone(0.06, 0.13), look.hair.color, [0, -0.21, 0.145], [1, 1, 0.9], [Math.PI - 0.5, 0, 0])], skin)); this.head.add(this.tail);
    }
    if (look.extras.knot) { // the ends of the headband, waving behind
      const c = look.extras.knot; this.tail = new THREE.Group(); this.tail.position.set(0, 0.055, 0.283);
      this.tail.add(toy([paint(ball(0.032, 12, 8), c), ...[-1, 1].map(k => paint(pill(0.03, 0.17, 8), c, [k * 0.045, -0.1, 0.05], [1, 1, 0.35], [-0.5, 0, k * 0.32]))], skin)); this.head.add(this.tail);
    }
    this.hips.add(this.head); this.root.add(this.hips);
    if (look.extras.cape) this.makeCape(look.extras.cape);

    const trouser = look.long ? look.shorts : look.skin;
    this.limbs = new Limbs([
      { r0: 0.05 * Math.sqrt(w), r1: 0.041, colors: [look.shirt, look.skin], split: 0.36, cuff: 0.42 }, { r0: 0.05 * Math.sqrt(w), r1: 0.041, colors: [look.shirt, look.skin], split: 0.36, cuff: 0.42 },
      ...[0, 1].map(() => ({ r0: 0.076, r1: look.long ? 0.068 : 0.05, colors: [trouser, look.long ? look.shorts : look.socks] as [string, string], split: 0.6, cuff: look.long ? 0 : -0.2 })),
    ], cloth);
    this.root.add(this.limbs.mesh);

    for (const s of [-1, 1]) {
      const h = [paint(ball(0.058, 16, 12), look.skin, [0, 0, 0], [1, 0.95, 1]), paint(ball(0.026, 10, 8), look.skin, [-s * 0.035, 0.012, -0.038])];
      if (look.extras.wristband) h.push(paint(tube(0.052, 0.052, 0.045, 16), look.extras.wristband, [0, 0, 0.055], 1, [Math.PI / 2, 0, 0]));
      const m = toy(h, skin); this.hands.push(m); this.root.add(m);
      const shoe = toy([paint(ball(1, 18, 12), look.shoes, [0, 0.052, -0.035], [0.072, 0.052, 0.12]), paint(ball(1, 18, 10), '#ffffff', [0, 0.022, -0.035], [0.077, 0.024, 0.125]), paint(tube(0.052, 0.06, 0.05), look.shoes, [0, 0.085, 0.025])], skin); this.shoes.push(shoe); this.root.add(shoe);
    }

    // The racket: hitting side towards -z, handle down.
    const r = look.racket, blade = (z: number, color: string) => paint(tube(0.117, 0.117, 0.007, 34), color, [0, 0, z], [1, 1, 1.07], [Math.PI / 2, 0, 0]);
    this.rubber = this.keep(vinyl({ roughness: 0.5, rim: 0.2, emissive: new THREE.Color('#ffb02e'), emissiveIntensity: 0 }));
    this.racket.add(toy([blade(-0.0085, r.front), blade(0.0085, r.back), paint(tube(0.123, 0.123, 0.011, 34), r.wood, [0, 0, 0], [1, 1, 1.07], [Math.PI / 2, 0, 0]), paint(box(0.062, 0.05, 0.016, 0.008), r.wood, [0, -0.122, 0]), paint(box(0.03, 0.125, 0.027, 0.012), r.wood, [0, -0.19, 0]), paint(box(0.032, 0.014, 0.029, 0.004), '#b9793b', [0, -0.246, 0])], this.rubber));
    if (r.design) { // a picture on both sides
      const m = this.cover = this.keep(vinyl({ map: design(r.design), vertexColors: false, roughness: r.design === 'golden' ? 0.28 : 0.5, metalness: r.design === 'golden' ? 0.55 : 0, rim: 0.2, emissive: new THREE.Color('#ffb02e'), emissiveIntensity: 0 })), side = (z: number, turn: number) => new THREE.CircleGeometry(0.1165, 34).scale(1, 1.07, 1).rotateY(turn).translate(0, 0, z);
      const pic = new THREE.Mesh(merge([side(0.0124, 0), side(-0.0124, Math.PI)]), m); pic.receiveShadow = true; this.racket.add(pic);
    }
    this.root.add(this.racket, this.swoosh.mesh);
    this.root.scale.setScalar(t);
  }
  private keep<T extends THREE.Material>(m: T): T { this.mats.push(m); return m; }

  private makeCape(color: string) {
    const geo = new THREE.PlaneGeometry(0.46, 0.62, 8, 9).translate(0, -0.31, 0);
    const mat = this.keep(new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 }));
    this.cape = new THREE.Mesh(geo, mat); this.cape.castShadow = true; this.cape.position.set(0, 0.83 - HIP, 0.13); this.hips.add(this.cape);
    this.capeRest = (geo.attributes.position!.array as Float32Array).slice();
  }

  /** Comes back after a while: nothing of the last time is left. */
  reset() { this.legs = new Footwork(); this.act = { kind: 'none', t: 0, len: 0 }; this.moodFor = 0; this.toss.y = this.toss.a = this.sway = this.spin = this.whirl.k = 0; this.feet = [0, 0]; this.swingAt = -1; this.free = 9; this.headSize = this.here = 1; this.root.scale.setScalar(this.scale); this.root.rotation.set(0, 0, 0); copy(READY, this.now); }
  /** Something happened that shows on the whole body. */
  play(kind: Act, len = 1.7) { this.act = { kind, t: 0, len }; }
  /** Shows something that the player has asked for. */
  get busy() { return ASKED.has(this.act.kind); }
  /** On the palm of the free hand, seen from the court. */
  palm(to: THREE.Vector3) { return to.copy(this.hands[this.hand === 1 ? 0 : 1]!.position).add(PALM).applyMatrix4(this.root.matrixWorld); }
  feel(m: Mood, secs = 0.6) { this.mood = m; this.moodFor = secs; }

  update(dt: number, s: Scene) {
    this.time += dt;
    const scale = this.scale, h = this.hand;
    this.root.position.set(s.x, 0, s.z); this.root.scale.setScalar(scale * this.here); this.turn(dt, s); const angle = this.spin - this.whirl.k * Math.PI * 2 + this.turned; if (angle || this.spun) { this.root.rotation.y = angle; this.spun = angle !== 0; }
    this.flow.x += (s.vx - this.flow.x) * Math.min(1, dt * 12); this.flow.z += (s.vz - this.flow.z) * Math.min(1, dt * 12);
    const wild = this.move(dt, s, h, scale), legs = this.legs; legs.update(dt, s, scale); this.free = s.swing && s.t < s.swing.contact ? 0 : this.free + dt;
    const over = Math.min(1, legs.tilt * 1.6), axis = AXIS.set(legs.dz, 0, -legs.dx); if (angle) axis.applyAxisAngle(UP, -angle); TILT.setFromAxisAngle(axis, legs.tilt);

    // --- body ---
    const P = this.now, breathe = Math.sin(this.time * 2.6) * 0.008;
    this.jump += ((wild.jump) - this.jump) * Math.min(1, dt * 16);
    const low = P.low + breathe + legs.dip;
    this.hips.position.set(this.sway, HIP - low + this.jump + legs.lift, 0);
    this.hips.rotation.set(-(P.lean + this.flow.z * -0.045) * (1 - 0.7 * over), P.yaw * 0.62, (P.roll - this.flow.x * 0.055) * (1 - 0.7 * over), 'YXZ');
    BACKQ.copy(this.hips.quaternion).invert(); this.hips.quaternion.premultiply(TILT);
    this.hips.updateMatrix();

    // --- head: watches the ball ---
    let yaw = 0, pitch = 0;
    if (s.ball && this.act.kind !== 'sulk') { const dx = s.ball.x - s.x, dz = -(s.ball.z - s.z), dy = s.ball.y - 1.15; yaw = -Math.atan2(dx, Math.max(0.25, dz)); if (this.whirl.k) yaw = Math.atan2(Math.sin(yaw - angle), Math.cos(yaw - angle)); yaw = clamp(yaw, -1.05, 1.05); pitch = clamp(Math.atan2(dy, Math.max(0.4, Math.hypot(dx, dz))), -0.5, 0.7); }
    if (this.act.kind === 'sulk') pitch = -0.5; if (this.act.kind === 'bow') { yaw = 0; pitch = -1.15; } if (this.toss.y > 0.05) { yaw = -h * 0.2; pitch = 0.25 + 0.5 * this.toss.y; }
    if (this.act.kind === 'wave' || this.act.kind === 'cheer' || this.act.kind === 'disco' || this.act.kind === 'twist') { yaw = Math.sin(this.time * 5) * 0.12; pitch = 0.12; }
    const k = 1 - Math.exp(-dt * (this.whirl.k ? 32 : 14)); this.gaze.yaw += (yaw - this.gaze.yaw) * k; this.gaze.pitch += (pitch - this.gaze.pitch) * k;
    this.head.rotation.set(this.gaze.pitch * 0.8 + P.lean * 0.75, this.gaze.yaw - P.yaw * 0.62, -P.roll * 0.6 + (this.act.kind === 'dizzy' ? Math.sin(this.time * 9) * 0.18 : 0), 'YXZ');
    // The eyes stay on the ball: the head turns most of the lean back.
    if (over > 0) this.head.quaternion.premultiply(TURN.setFromAxisAngle(axis, -legs.tilt * 0.7).premultiply(BACKQ).multiply(FORE_Q.copy(BACKQ).invert()));
    this.head.scale.setScalar(this.headSize); this.head.position.y = NECK - HIP - HEAD_R * 0.8 * (1 - this.headSize);
    if (this.tail) { this.tail.rotation.x += ((0.25 + this.flow.z * -0.2 + this.jump * 2) - this.tail.rotation.x) * Math.min(1, dt * 7); this.tail.rotation.z += ((this.flow.x * 0.32 - P.yaw * 0.3) - this.tail.rotation.z) * Math.min(1, dt * 7); }
    if (this.cape) this.wave(dt);

    // --- arms ---
    const L = this.limbs.list, rh = h === 1 ? 1 : 0, oh = 1 - rh;
    // In a dive the arms go along with the body, but the racket only once it has met the ball.
    const loose = smooth(clamp(this.free / 0.12)); TURN.setFromAxisAngle(axis, legs.tilt * loose); BL.copy(P.b); BU.copy(P.u); BN.copy(P.n);
    if (over > 0) { BL.y -= HIP; BL.applyQuaternion(TURN); BL.y = Math.max(0.12, BL.y + HIP + legs.lift * loose); BU.applyQuaternion(TURN); BN.applyQuaternion(TURN); }
    A.copy(BL).addScaledVector(BU, -GRIP); B.copy(P.off); if (over > 0) { B.y -= HIP; B.applyQuaternion(TILT); B.y = Math.max(0.07, B.y + HIP + legs.lift); }
    this.arm(L[rh]!, h, A); this.arm(L[oh]!, -h as 1 | -1, B);
    this.hands[rh]!.position.copy(L[rh]!.to); this.hands[oh]!.position.copy(L[oh]!.to);
    this.aimHand(this.hands[rh]!, L[rh]!); this.aimHand(this.hands[oh]!, L[oh]!);
    // Racket: y along u, -z along n.
    Y.copy(BU).normalize(); Z.copy(BN).negate(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y);
    this.racket.position.copy(BL); this.racket.quaternion.setFromRotationMatrix(MT.makeBasis(X, Y, Z));
    if (this.toss.y > 0) { this.racket.position.y += this.toss.y; this.racket.quaternion.multiply(TURN.setFromAxisAngle(SIDEWAYS, this.toss.a)); }
    // The streak hangs in the air, whatever the body does: it is kept as if nobody turned.
    const sw = s.swing, seen = (sw && this.swingAt === sw.at && s.t < sw.contact + (sw.shot === 'snake' ? 0.33 : 0.19)) || this.whirl.drawn; if (angle) { BL.applyAxisAngle(UP, angle); Y.applyAxisAngle(UP, angle); } this.swoosh.mesh.rotation.y = -angle; this.swoosh.update(dt, seen ? BL : null, Y); const D = this.shed; if ((D.on = !!seen && !!this.look.trail)) { D.x = s.x + BL.x * scale; D.y = BL.y * scale; D.z = s.z + BL.z * scale; }

    // --- legs ---
    for (const i of [0, 1] as const) {
      const f = legs.feet[i], side = i ? 1 : -1, l = L[2 + i]!, shoe = this.shoes[i]!, up = f.y + this.jump * 0.85 + this.feet[i];
      l.from.set(side * 0.088 * this.look.wide, -0.03, 0).applyMatrix4(this.hips.matrix);
      shoe.position.set((f.x - s.x) / scale, up, (f.z - s.z) / scale); shoe.rotation.set(-f.y * 2.4 - this.jump * 0.8, -side * 0.24, 0);
      if (legs.air > 0) { // flying: the legs trail behind the body, one a little higher than the other
        const a = legs.tilt + (i ? 0.42 : 0.12), len = i ? 0.31 : 0.36, back = -Math.sin(a) * len;
        T.set(l.from.x + legs.dx * back + side * 0.05 * Math.abs(legs.dz), Math.max(0.01, l.from.y - Math.cos(a) * len - 0.05), l.from.z + legs.dz * back + side * 0.05 * Math.abs(legs.dx));
        shoe.position.lerp(T, legs.air); shoe.quaternion.premultiply(TURN.setFromAxisAngle(axis, a * legs.air));
      }
      l.to.set(0, 0.085, 0.02).applyQuaternion(shoe.quaternion).add(shoe.position);
      l.bend.addVectors(l.from, l.to).multiplyScalar(0.5); l.bend.z -= (0.05 + low * 1.3) * (1 - legs.air); l.bend.x += side * (0.02 + low * 0.5);
    }
    this.limbs.update();

    // --- face ---
    this.blink -= dt; if (this.blink < -0.11) this.blink = 1.6 + Math.random() * 3;
    if (this.moodFor > 0) this.moodFor -= dt; else this.mood = s.inc || s.winding ? 'focus' : 'calm';
    this.face.show(this.blink < 0 && (this.mood === 'calm' || this.mood === 'focus') ? 'blink' : this.mood);
    this.rubber.emissiveIntensity += ((s.winding ? 0.15 + s.charge * 0.95 : 0) - this.rubber.emissiveIntensity) * Math.min(1, dt * 18); if (this.cover) this.cover.emissiveIntensity = this.rubber.emissiveIntensity * 0.7;
  }

  /** Turning around: the body follows the thumb, is all the way round when the racket meets the ball, and goes a little past it. */
  private turn(dt: number, s: Scene) {
    const w = this.whirl, sw = s.swing, t = s.t;
    if (sw && sw.shot === 'turnaround' && t < sw.until) {
      const way = sw.stroke.aim < 0 ? -1 : 1; if (w.at !== sw.at) { w.at = sw.at; w.from = w.k * way < 0 ? 0 : w.k; w.t = t; }
      if (t < sw.contact) w.k = lerp(w.from, way, clamp((t - w.t) / Math.max(0.012, sw.contact - w.t)));
      else { const goal = way * (1 + 0.1 * Math.sin(Math.PI * clamp((t - sw.contact) / 0.36))); w.k += clamp(goal - w.k, -dt * 6, dt * 6); }
      return;
    }
    // With the low ball only a circle that is nearly complete turns the body, an S does not.
    const goal = s.inc?.low ? Math.sign(s.twirl) * span(Math.abs(s.twirl), 0.45, 1) : s.twirl;
    if (goal) w.k += (goal * 0.95 - w.k) * (1 - Math.exp(-dt * 24)); else if (w.k) { const end = Math.abs(w.k) > 0.5 ? Math.sign(w.k) : 0; w.k += (end - w.k) * (1 - Math.exp(-dt * 11)); if (Math.abs(end - w.k) < 0.012) w.k = 0; }
  }

  /** The snake: the racket brushes under the ball, out to the side where it will go, back across, and winds its way up. An S in the air. */
  private slither(t: number, sw: Swing, h: 1 | -1, way: 1 | -1) {
    const P = this.now, W = this.want, H = this.hit, F = this.from, k = clamp((t - this.swingT) / Math.max(0.012, sw.contact - this.swingT)), u = clamp((t - sw.contact) / 0.32), rest = smooth(clamp((t - sw.contact - 0.3) / 0.22));
    if (k < 1) { W.b.lerpVectors(F.b, H.b, k ** 1.7); W.b.x -= way * 0.12 * Math.sin(k * Math.PI); } else W.b.copy(H.b).add(T.set(way * 0.62 * Math.sin(Math.PI * 1.45 * u) * (1 - 0.25 * u), 1.05 * u, 0.14 * u - 0.1 * Math.sin(Math.PI * u)));
    // The arm points at the blade, wherever that is.
    W.u.set(W.b.x - h * 0.17, (W.b.y - 0.66) * 0.8 + 0.12, W.b.z + 0.02).normalize(); W.n.set(way * (u - 0.25), 0.62 - 0.4 * u, -0.75).normalize(); W.off.set(-h * 0.5, 0.92 - 0.1 * u, -0.2 + 0.3 * u);
    W.yaw = -way * 0.42 * Math.sin(Math.PI * 1.45 * u); W.lean = lerp(0.42, 0.16, u); W.roll = -way * 0.16 * Math.sin(Math.PI * 1.45 * u); W.low = lerp(0.17, 0.07, u); mix(F, W, Math.min(1, k * 2.5), P);
    if (rest > 0) { mirror(READY, h, W); mix(P, W, rest, P); }
  }

  /** Works out the pose for this moment. */
  private move(dt: number, s: Scene, h: 1 | -1, scale: number): { jump: number } {
    const P = this.now, W = this.want, sw = s.swing, t = s.t;
    let jump = 0, rate = 13;
    if (this.act.kind !== 'none') { this.act.t += dt; if (this.act.t > this.act.len || (ASKED.has(this.act.kind) && (s.inc || s.winding || s.serve !== null && s.serve >= 0 || sw && t < sw.until))) this.act = { kind: 'none', t: 0, len: 0 }; }
    const asked = this.act.kind, a0 = this.act.t, ease = 1 - Math.exp(-dt * 14);
    // The racket in the air comes back fast if there is suddenly something to do.
    if (asked === 'trick' && a0 > FLY.from && a0 < FLY.to) { const k = (a0 - FLY.from) / (FLY.to - FLY.from); this.toss.y = 4 * k * (1 - k) * FLY.high; this.toss.a = k * FLY.turns * Math.PI * 2; } else { this.toss.y = Math.max(0, this.toss.y - dt * 9); if (!this.toss.y) this.toss.a = 0; }
    const beat = a0 * STEPS * Math.PI, dance = asked === 'disco' || asked === 'twist', on = dance ? Math.min(1, (this.act.len - a0) / 0.25) : 0;
    this.sway += ((dance ? Math.sin(beat) * 0.07 * on : 0) - this.sway) * ease; for (const i of [0, 1] as const) this.feet[i] += ((dance ? Math.max(0, Math.sin(beat + (i ? 0 : Math.PI))) * 0.09 * on : 0) - this.feet[i]) * ease;
    // Whoever celebrates for long turns around again and again.
    const lap = this.act.len < 4 ? a0 : a0 % (asked === 'spin' ? 2.3 : 3.6), goal = asked === 'disco' ? smooth(span(lap, 0.95, 1.6)) * Math.PI * 2 * h : asked === 'spin' ? smooth(span(lap, 0.18, 1.15)) * Math.PI * 4 * h : 0; if (goal) this.spin = Math.abs(goal) >= Math.PI * (asked === 'spin' ? 4 : 2) - 1e-6 ? 0 : goal; else this.spin -= this.spin * ease;
    // A hop on one foot while the body goes round.
    const turned = Math.abs(this.whirl.k), hop = turned > 0.02 && turned < 1 ? Math.sin(turned * Math.PI) : 0, right = this.whirl.k > 0; if (hop) this.feet[right ? 0 : 1] = Math.max(this.feet[right ? 0 : 1], 0.13 * hop);

    if (sw && t < sw.until + 0.12) {
      const flair = isStyle(sw.shot), way = sw.stroke.aim < 0 ? -1 : 1;
      if (this.swingAt !== sw.at) { this.swingAt = sw.at; this.swingT = flair ? Math.min(t, sw.contact) : sw.at; this.lunged = false; copy(P, this.from); if (!this.whirl.drawn || sw.shot !== 'turnaround') { const [color, power] = STREAK[sw.shot]; this.swoosh.start(color, power, flair ? LONG : undefined, sw.shot === 'snake' ? this.view : null); } }
      this.whirl.drawn = false;
      if (sw.shot !== 'serve' && t < sw.contact + 0.12) this.lunge(s, sw);
      const smash = sw.shot === 'smash' || sw.shot === 'power', down = sw.shot === 'chop' || sw.shot === 'drop', block = sw.shot === 'block' || sw.shot === 'lob';
      const at = sw.from ?? (s.inc && !sw.done ? s.inc : null);
      if (at && !sw.done) this.side = ((at.x - s.x) * h >= -0.02 ? 1 : -1);
      const fore = this.side === 1, set = flair ? (way === h ? BACK : FORE) : smash && fore ? SMASH : down ? (fore ? CHOP : BCHOP) : fore ? FORE : BACK;
      // Contact: the blade is where the ball is.
      const H = this.hit;
      if (sw.from || !sw.done) {
        const b = sw.from ?? s.ball ?? { x: s.x + h * 0.36, y: 1, z: s.z - 0.42 };
        if (sw.miss && !sw.from) H.b.set(h * this.side * 0.42, 0.98, -0.46); else H.b.set((b.x - s.x) / scale, b.y / scale, (b.z - s.z) / scale);
        const reach = clamp(Math.abs(H.b.x), 0, 1), dir = Math.sign(H.b.x) || 1;
        H.n.set(0, down ? 0.4 : smash ? -0.35 : block ? 0 : -0.16, -1).normalize();
        H.u.set(dir * (0.55 + reach * 0.4), smash ? 0.75 : 0.42 - reach * 0.2, -0.12).normalize();
        H.off.set(-dir * 0.34, 0.78, 0.02); H.yaw = -dir * 0.12; H.lean = 0.2; H.low = smash ? 0 : 0.05 + 0.08 * reach; H.roll = -dir * clamp((reach - 0.4) * 0.75, 0, 0.42);
        jump = smash ? clamp(H.b.y - 1.42, 0, 0.4) : 0;
      }
      if (sw.shot === 'snake') { this.slither(t, sw, h, way); return { jump: 0 }; }
      if (t < sw.contact) { const k = clamp((t - this.swingT) / Math.max(0.012, sw.contact - this.swingT)); mix(this.from, H, flair ? k ** 2.4 : k * k * (1.6 - 0.6 * k), P); jump = Math.max(jump, hop * 0.15); rate = 0; }
      else {
        // Through the ball, then back to the ready pose.
        const thru = clamp((t - sw.contact) / (smash ? 0.17 : 0.2)), rest = clamp((t - sw.contact - 0.22) / 0.24);
        if (block) { copy(H, W); W.b.z -= 0.1; W.b.y += 0.02; W.lean += 0.04; } else mirror(set.thru, h, W);
        W.roll = H.roll * (1 - thru);
        mix(H, W, 1 - (1 - thru) ** 2.4, P);
        if (rest > 0) { mirror(READY, h, W); mix(P, W, smooth(rest), P); }
        jump = smash ? jump * (1 - thru) : 0; rate = 0;
      }
      return { jump };
    }
    this.swingAt = -1;
    // The thumb is still drawing: the racket goes round with the body.
    if (!s.twirl) this.whirl.drawn = false; else if (!this.whirl.drawn && turned > 0.02) { this.whirl.drawn = true; const [color, power] = STREAK.turnaround; this.swoosh.start(color, power, LONG); }
    if (turned > 0.02) { mirror((right ? -1 : 1) === h ? WHIRL.open : WHIRL.cross, h, W); mix(P, W, 1 - Math.exp(-dt * 20), P); return { jump: hop * 0.15 }; }

    if (this.act.kind !== 'none') {
      const a = this.act.t, out = Math.min(1, (this.act.len - a) / 0.25);
      if (this.act.kind === 'cheer') { mirror(CHEER, h, W); jump = Math.abs(Math.sin(a * 6.4)) * 0.2 * out; W.b.y += Math.sin(a * 12.8) * 0.05; W.off.y += Math.sin(a * 12.8 + 1) * 0.05; }
      else if (this.act.kind === 'pump') { mirror(READY, h, W); const p = Math.max(0, Math.sin(a * 9)); W.off.set(-h * 0.24, 0.92 + 0.34 * p, -0.32); W.yaw = h * 0.25 * p; W.low = 0.05 - 0.04 * p; jump = p * 0.03; }
      else if (this.act.kind === 'sulk') { mirror(SULK, h, W); W.roll = Math.sin(a * 3) * 0.04; }
      else if (this.act.kind === 'shrug') mirror(SHRUG, h, W);
      else if (this.act.kind === 'dizzy') { mirror(READY, h, W); W.roll = Math.sin(a * 7) * 0.14; W.yaw = Math.sin(a * 5) * 0.3; }
      else if (this.act.kind === 'trick') { mirror(a < FLY.from ? TRICK.dip : TRICK.up, h, W); if (a > FLY.to) W.b.y -= 0.2 * (1 - clamp((a - FLY.to) / 0.2)); }
      else if (this.act.kind === 'disco') { mirror(Math.sin(a * STEPS * Math.PI) >= 0 ? DISCO.high : DISCO.low, h, W); jump = Math.abs(Math.sin(a * STEPS * Math.PI)) * 0.03; }
      else if (this.act.kind === 'twist') { mirror(TWIST, h, W); const k = Math.sin(a * STEPS * Math.PI * 1.5); W.yaw = k * 1.05; W.b.x += k * 0.3; W.off.x += k * 0.3; W.b.z += Math.cos(a * STEPS * Math.PI * 1.5) * 0.12 * h; W.low = 0.05 + 0.07 * Math.abs(k); }
      else if (this.act.kind === 'bow') { mirror(BOW, h, W); const k = smooth(clamp(a / 0.3)) * smooth(clamp((this.act.len - a) / 0.35)); mirror(READY, h, SCRATCH); mix(SCRATCH, W, k, W); }
      else if (this.act.kind === 'guitar') { mirror(GUITAR, h, W); const k = Math.sin(a * STEPS * Math.PI * 2); W.off.y += k * 0.13; W.lean += 0.09 * Math.sin(a * STEPS * Math.PI); W.roll = h * 0.09 * Math.sin(a * STEPS * Math.PI); W.low = 0.05 + 0.04 * Math.abs(k); }
      else if (this.act.kind === 'robot') { const k = a * STEPS * 0.95, i = Math.floor(k); mirror(i % 2 ? ROBOT.b : ROBOT.a, h, W); W.roll = (i % 4 < 2 ? 1 : -1) * 0.07; }
      else if (this.act.kind === 'spin') { mirror(SPIN_UP, h, W); jump = Math.sin(clamp((lap - 0.18) / 0.95) * Math.PI) * 0.16; }
      else if (this.act.kind === 'hop') { mirror(READY, h, W); jump = Math.abs(Math.sin(a * 9)) * 0.1 * out; W.off.y += 0.1; }
      else { mirror(WAVE, h, W); W.off.x += Math.sin(a * 11) * 0.11; }
      rate = this.act.kind === 'robot' ? 26 : ASKED.has(this.act.kind) ? 15 : 11;
    } else if (s.serve !== null) {
      mirror(SERVE.hold, h, W); W.off.multiplyScalar(1 / scale); // the hand stays under the ball, whatever the size
      if (s.serve >= 0) { const up = clamp(s.serve / 0.16), k = smooth(clamp((s.serve - 0.1) / 0.36)); mirror(SERVE.back, h, SCRATCH); mix(W, SCRATCH, k, W); W.off.y = lerp((TOSS.y - 0.075) / scale, 1.24 / scale, Math.sin(up * Math.PI / 2)); }
      rate = s.serve >= 0 ? 24 : 12;
    } else if (s.inc) {
      // The ball is coming: turn towards the side it will be on and take the racket back in good time.
      this.side = (s.inc.x - s.x) * h >= -0.08 ? 1 : -1;
      const left = s.inc.t - t, low = s.inc.low, k = smooth(low ? span(0.8 - left, 0, 0.5) : span(0.62 - left, 0, 0.42)), high = s.inc.high && s.winding, set = low ? SNAKE : high && this.side === 1 ? SMASH.back : this.side === 1 ? FORE.back : BACK.back;
      mirror(READY, h, W); mirror(set, h, SCRATCH);
      // Waiting for the low ball: down on the side where it will drop, and the racket sways with the thumb.
      if (low) { if (this.side === -1) { SCRATCH.b.x *= -0.9; SCRATCH.u.x *= -1; SCRATCH.yaw *= -1; SCRATCH.off.y += 0.2; } SCRATCH.b.x += s.twirl * 1.3; SCRATCH.b.z += Math.abs(s.twirl) * 0.5; } else if (!high) SCRATCH.b.y += clamp(s.inc.y - 1.02, -0.12, 0.3) * 0.7;
      const more = s.winding ? 1.12 + 0.16 * s.charge : 0.82; SCRATCH.yaw *= more; if (!high && !low) SCRATCH.b.x *= 0.85 + 0.2 * more;
      mix(W, SCRATCH, Math.max(k, s.winding ? 0.55 + 0.45 * s.charge : 0), W);
      if (s.winding) { W.low += 0.05 * s.charge; W.b.x += Math.sin(this.time * 70) * 0.006 * s.charge; W.b.y += Math.cos(this.time * 63) * 0.006 * s.charge; }
      rate = 17;
    } else {
      mirror(READY, h, W);
      if (s.winding) { mirror(SMASH.back, h, SCRATCH); mix(W, SCRATCH, 0.4 + 0.5 * s.charge, W); }
      W.b.y += Math.sin(this.time * 5.2) * 0.012; W.low += 0.012 * Math.sin(this.time * 5.2 + 0.6);
    }
    if (rate) mix(P, W, 1 - Math.exp(-dt * rate), P);
    return { jump };
  }
  private lunged = false; private swingT = 0;

  /** Swinging on the run, or at a ball that is far away: the whole body goes after it. */
  private lunge(s: Scene, sw: Swing) {
    const v = Math.hypot(s.vx, s.vz), at = s.inc && !sw.done ? s.inc : null, run = span(v, 0.6, 1.7);
    const x = at ? at.x - s.x : 0, z = at ? at.z - (s.z - 0.42) : 0, far = at && !this.lunged ? (at.reach ? 0.9 * span(at.stretch, 0.45, 1) : 1) : 0;
    this.lunged = true;
    let k = Math.max(run, far); const dx = run >= far ? s.vx : x, dz = run >= far ? s.vz : z;
    if (at && dx * x < 0 && Math.abs(x) > 0.3) k *= 0.35; // the ball is on the other side: no throwing yourself away from it
    if (!at && sw.from && dx * (sw.from.x - s.x) < 0) return; // it has been hit: this is only the way back
    if (sw.shot === 'smash' || sw.shot === 'turnaround') k = Math.min(k, 0.42); // those are jumps
    this.legs.reach(k, dx, dz);
  }

  private arm(l: { from: THREE.Vector3; to: THREE.Vector3; bend: THREE.Vector3 }, side: number, to: THREE.Vector3) {
    l.from.set(side * 0.172 * this.look.wide, 0.785 - HIP, 0).applyMatrix4(this.hips.matrix); l.to.copy(to);
    const d = l.from.distanceTo(to), slack = Math.max(0, 0.5 - d);
    l.bend.addVectors(l.from, to).multiplyScalar(0.5); l.bend.x += side * (0.05 + slack * 0.7); l.bend.y -= 0.05 + slack * 0.75; l.bend.z += 0.03 + slack * 0.35;
  }
  private aimHand(m: THREE.Mesh, l: { to: THREE.Vector3; bend: THREE.Vector3 }) { m.quaternion.setFromUnitVectors(FWD, T.subVectors(l.to, l.bend).normalize()); }

  private wave(dt: number) {
    const p = this.cape!.geometry.attributes.position as THREE.BufferAttribute, R = this.capeRest!, wind = Math.hypot(this.flow.x, this.flow.z);
    for (let i = 0; i < p.count; i++) { const x = R[i * 3]!, y = R[i * 3 + 1]!, d = -y / 0.62; p.setXYZ(i, x * (1 + 0.35 * d) - this.flow.x * 0.09 * d * d, y * (1 - 0.06 * wind * d), 0.02 + d * 0.11 + Math.cos(x * 5) * 0.03 + Math.sin(this.time * 5 + d * 4 + x * 6) * (0.012 + 0.02 * wind) * d + Math.max(0, -this.flow.z) * 0.06 * d); }
    p.needsUpdate = true; this.cape!.geometry.computeVertexNormals(); void dt;
  }

  dispose() { this.root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); for (const m of this.mats) m.dispose(); for (const m of this.maps) m.dispose(); this.face.dispose(); this.swoosh.dispose(); }
}

const UP = new V(0, 1, 0), PALM = new V(0, 0.075, 0), SIDEWAYS = new V(1, 0, 0), BL = new V(), BU = new V(), BN = new V(), AXIS = new V(), TILT = new THREE.Quaternion(), TURN = new THREE.Quaternion(), BACKQ = new THREE.Quaternion(), FORE_Q = new THREE.Quaternion();
const A = new V(), B = new V(), T = new V(), X = new V(), Y = new V(), Z = new V(), FWD = new V(0, 0, -1), MT = new THREE.Matrix4();
const SCRATCH = copy(READY, pose([0, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, 0], 0, 0));
/** Poses are written for right-handers. */
function mirror(p: Pose, h: 1 | -1, to: Pose) { copy(p, to); if (h === -1) { to.b.x *= -1; to.n.x *= -1; to.u.x *= -1; to.off.x *= -1; to.yaw *= -1; to.roll *= -1; } return to; }

/** The shirt, laid out flat: the back is at both ends of the picture, the chest in the middle. */
function shirt(k: Look): THREE.CanvasTexture {
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!; c.fillStyle = k.shirt; c.fillRect(0, 0, W, H); c.fillStyle = k.shirt2;
  switch (k.pattern) {
    case 'band': c.fillRect(0, 108, W, 40); c.fillStyle = k.shirt; c.fillRect(0, 122, W, 6); c.fillStyle = k.shirt2; break;
    case 'hoops': for (let y = 16; y < H; y += 52) c.fillRect(0, y, W, 26); break;
    case 'stripes': for (let x = 0; x < W; x += 64) c.fillRect(x + 20, 0, 24, H); break;
    case 'split': c.fillRect(W * 0.41, 0, W * 0.18, H); c.fillStyle = 'rgba(30,40,20,.28)'; c.fillRect(W * 0.4, 0, 6, H); c.fillRect(W * 0.59 - 1, 0, 6, H); c.fillStyle = '#7a5230'; for (const y of [70, 125, 180]) { c.beginPath(); c.arc(W * 0.61, y, 6, 0, 7); c.fill(); } break;
    case 'plaid': c.globalAlpha = 0.55; for (let x = 0; x < W; x += 64) c.fillRect(x, 0, 28, H); for (let y = 0; y < H; y += 64) c.fillRect(0, y, W, 28); c.globalAlpha = 1; break;
    case 'vest': c.fillRect(0, 150, W, 26); c.fillRect(0, 200, W, 26); c.fillRect(150, 0, 26, 160); c.fillRect(336, 0, 26, 160); c.fillRect(40, 0, 26, 160); c.fillRect(446, 0, 26, 160); break;
    default: break;
  }
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(20,10,60,.2)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

function dressed(k: Look): THREE.BufferGeometry[] {
  const e = k.extras, out: THREE.BufferGeometry[] = [], w = k.wide;
  if (e.bowtie) for (const s of [-1, 1]) out.push(paint(cone(0.036, 0.075, 12), e.bowtie, [s * 0.038, 0.842, -0.118 * w], [1, 1, 0.6], [0, 0, s * Math.PI / 2]), paint(ball(0.018), e.bowtie, [0, 0.842, -0.124 * w]));
  if (e.scarf) { out.push(paint(ring(0.098, 0.04, Math.PI * 2, 26).rotateX(Math.PI / 2), e.scarf, [0, 0.862, 0], [1.05, 0.95, 1])); out.push(paint(pill(0.042, 0.17, 10), e.scarf, [-0.1, 0.76, 0.15], [1.1, 1, 0.5], [0.35, 0, -0.25]), paint(pill(0.038, 0.12, 10), e.scarf, [-0.02, 0.77, 0.165], [1.1, 1, 0.5], [0.35, 0, 0.15])); }
  if (e.bag) { out.push(paint(ring(0.21, 0.013, Math.PI * 2, 34).rotateX(Math.PI / 2).scale(1.46 * w, 1, 0.92 * w), e.bag, [0, 0.635, 0], 1, [0, 0, -0.86])); out.push(paint(box(0.19, 0.15, 0.09, 0.03), e.bag, [0.19 * w, 0.47, 0.13]), paint(box(0.196, 0.07, 0.1, 0.02), '#ffffff', [0.19 * w, 0.508, 0.13], [1, 0.32, 1.02])); }
  if (e.medal) { out.push(paint(ring(0.14, 0.01, Math.PI, 24), '#e2263c', [0, 0.8, -0.115 * w], [0.75, 1.5, 1], [0.32, 0, Math.PI]), paint(tube(0.044, 0.044, 0.014, 24), e.medal, [0, 0.6, -0.195 * w], 1, [Math.PI / 2, 0, 0])); }
  return out.map(g => tint(g, () => 1));
}
