// The renderer, the light and the camera.
import * as THREE from 'three';
import { clamp } from '../core/math.ts';

export interface Light {
  sun: THREE.ColorRepresentation;
  sunPower: number;
  from: [number, number, number];
  sky: THREE.ColorRepresentation;
  ground: THREE.ColorRepresentation;
  fill: number;
  back: THREE.ColorRepresentation;
}

/**
 * How the table is put on the picture. pitch: degrees the camera looks down (90 would be straight from above); fov: how wide the lens
 * is, from top to bottom; top and low: where the opponent's head and your hips go (1 is the upper edge, -1 the lower one); side: how
 * much room there is next to the middle; follow: how far the camera runs along with you.
 * Upright, the lower part stays free: that is where the thumb is.
 */
interface Frame {
  pitch: number;
  fov: number;
  top: number;
  low: number;
  side: number;
  follow: number;
}
const WIDE: Frame = { pitch: 44, fov: 44, top: 0.985, low: -0.985, side: 2.05, follow: 0.16 };
const TALL: Frame = { pitch: 56, fov: 58, top: 0.76, low: -0.42, side: 1.56, follow: 0.38 };
/** In the lessons a card is at the top, about this many hundredths of the picture's width high with its margin. */
const CARD: Frame = { ...TALL, low: -0.62 },
  CARD_HIGH = 55;
/** From the stands: no thumb needs the lower part, so there is more room at the top for the friends and what they say. */
const SEATS: Frame = { ...TALL, top: 0.68, low: -0.5, follow: 0 };
/** What has to be on the picture: the opponent's head at the top, you down to the hips, the way to the sides. */
const TOP = new THREE.Vector3(0, 1.45, -2),
  LOW = new THREE.Vector3(0, 0.42, 2.12),
  SIDE = new THREE.Vector3(0, 0.8, 1.75);
/** Standing at the very back. The camera moves back with the player. */
const BACK = 3.05;
/** Further back still, for the purple circle on the floor. Only the wide picture needs it: upright the floor goes on far enough. */
const DEEP = 4;
interface Home {
  dist: number;
  z: number;
}

export class Stage {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(WIDE.fov, 2, 0.5, 40);
  private frame = WIDE;
  /** Leaves room for a card with text above the opponent. Only needed upright; the wide picture has room beside the table. */
  private card: 'card' | 'seats' | false = false;
  readonly sun = new THREE.DirectionalLight('#fff', 2);
  readonly hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  /** Lights up faces when the camera comes close in menus. Always there, because adding a light later would mean new shaders. */
  private readonly lamp = new THREE.DirectionalLight('#fff3e2', 0);
  /** Where the camera rests, before anything moves it. */
  private home: Home = { dist: 5, z: 0 };
  private homeBack: Home = { dist: 6, z: 0 };
  private homeDeep: Home = { dist: 7, z: 0 };
  private look = new THREE.Vector3();
  private at = new THREE.Vector3();
  private sway = { x: 0, zoom: 0, back: 0, low: 0 };
  private jolt = 0;
  private joltT = 0;
  calm = false;
  /** Lets menus and big moments take over the camera: 0 the game's own place, 1 completely theirs. */
  shot: { k: number; pos: THREE.Vector3; look: THREE.Vector3; fov: number } = {
    k: 0,
    pos: new THREE.Vector3(),
    look: new THREE.Vector3(),
    fov: WIDE.fov,
  };
  width = 1;
  height = 1;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.toneMappingExposure = 1.05;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 16 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 5;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.lamp, this.lamp.target);
    this.scene.environment = this.reflections();
    this.scene.environmentIntensity = 0.35;
    // Phones take the graphics away when they need the room. three.js builds everything anew, except for the reflections.
    canvas.addEventListener('webglcontextlost', () => this.onLost(true));
    canvas.addEventListener('webglcontextrestored', () => {
      this.scene.environment = this.reflections();
      this.onLost(false);
    });
  }
  /** The phone has taken the graphics away, or given them back. */
  onLost: (lost: boolean) => void = () => {};

  private sign: WebGLSync | null = null;
  private signAt = 0;
  /** Something big was just handed to the graphics chip. */
  mark() {
    const c = this.gl.getContext() as WebGL2RenderingContext;
    c.deleteSync(this.sign);
    this.sign = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.signAt = performance.now();
    c.flush();
  }
  /** The chip is still at it. Whoever reads a picture back now stops the game until it is through: 1.4 seconds on a phone from 2018. */
  get behind(): boolean {
    if (!this.sign) return false;
    const c = this.gl.getContext() as WebGL2RenderingContext;
    if (performance.now() - this.signAt < 8000 && c.clientWaitSync(this.sign, 0, 0) === c.TIMEOUT_EXPIRED) return true;
    c.deleteSync(this.sign);
    this.sign = null;
    return false;
  }

  /** A simple bright room to be reflected, so that plastic looks like plastic. */
  private reflections() {
    const room = new THREE.Scene(),
      make = new THREE.PMREMGenerator(this.gl);
    const wall = new THREE.Mesh(
      new THREE.SphereGeometry(10, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader:
          'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec3 p; void main(){ float up = p.y * .5 + .5; vec3 c = mix(vec3(.42,.36,.32), vec3(.82,.9,1.), smoothstep(.3,.75,up)); c += vec3(3.2) * smoothstep(.93,.97,dot(p, normalize(vec3(-.45,.8,.35)))) + vec3(1.1) * smoothstep(.9,.96,dot(p, normalize(vec3(.7,.55,-.4)))); gl_FragColor = vec4(c, 1.); }',
      }),
    );
    room.add(wall);
    const t = make.fromScene(room, 0.02).texture;
    make.dispose();
    return t;
  }

  light(l: Light) {
    this.sun.color.set(l.sun);
    this.sun.intensity = l.sunPower;
    this.sun.position.set(...l.from);
    this.sun.target.position.set(0, 0.3, 0);
    this.hemi.color.set(l.sky);
    this.hemi.groundColor.set(l.ground);
    this.hemi.intensity = l.fill;
    this.scene.background = new THREE.Color(l.back);
  }

  /** w and h in CSS pixels; quality 1 is as sharp as makes sense on a phone. */
  /** inset: how much of the top belongs to a camera cutout or a status bar. Everything written there moves down, and the table with it. */
  size(w: number, h: number, quality = this.scale, inset = this.inset) {
    this.width = w;
    this.height = h;
    this.inset = inset;
    this.scale = quality;
    this.gl.setPixelRatio(clamp(Math.min(devicePixelRatio || 1, 2) * quality, 0.5, 2));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    const down = (2 * inset) / h;
    this.frame =
      h <= w
        ? WIDE
        : this.card === 'seats'
          ? { ...SEATS, top: SEATS.top - down, low: SEATS.low - down }
          : this.card
            ? { ...CARD, top: Math.max(0.2, 1 - (((2 * CARD_HIGH) / 100) * w) / h - down), low: Math.max(-0.72, CARD.low - down) }
            : { ...TALL, top: TALL.top - down, low: TALL.low - down };
    this.frameTable();
  }
  private inset = 0;
  room(card: 'card' | 'seats' | false) {
    if (card === this.card) return;
    this.card = card;
    this.size(this.width, this.height);
  }
  get quality() {
    return this.scale;
  }

  private place(dist: number, z: number, pos = this.at, look = this.look) {
    const a = (this.frame.pitch * Math.PI) / 180;
    look.set(0, 0.7, z);
    pos.set(0, 0.7 + Math.sin(a) * dist, z + Math.cos(a) * dist);
  }
  /** As close as possible while everybody still fits on the picture, on any shape of screen. */
  private frameTable() {
    this.home = this.fit(LOW.z);
    this.homeBack = this.fit(BACK);
    this.homeDeep = this.fit(DEEP);
    this.camera.fov = this.frame.fov;
  }
  private fit(lowZ: number): Home {
    const c = this.camera,
      f = this.frame,
      p = new THREE.Vector3(),
      low = LOW.clone().setZ(lowZ),
      side = SIDE.clone()
        .setX(f.side)
        .setZ(Math.max(SIDE.z, lowZ - 0.35));
    c.fov = f.fov;
    const at = (v: THREE.Vector3) => p.copy(v).project(c),
      home: Home = { dist: 0, z: 0 };
    const fits = (dist: number) => {
      let a = -4,
        b = 4;
      for (let i = 0; i < 22; i++) {
        // centre it between top and bottom
        home.z = (a + b) / 2;
        this.place(dist, home.z);
        c.position.copy(this.at);
        c.lookAt(this.look);
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
        if (f.top - at(TOP).y > at(low).y - f.low) a = home.z;
        else b = home.z;
      }
      home.dist = dist;
      return at(TOP).y - at(low).y <= f.top - f.low && Math.abs(at(side).x) <= 0.97;
    };
    let lo = 2.5,
      hi = 18;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    fits(hi);
    return home;
  }

  /** The picture lights up for a moment: another place appears. */
  flash(k: number) {
    if (!this.calm) this.glare = k;
  }
  private glare = 0;
  /** A push, for example when somebody smashes. */
  bump(strength: number) {
    if (!this.calm) {
      this.jolt = Math.max(this.jolt, strength);
      this.joltT = 0;
    }
  }

  /** playerX, playerZ, ballX: the camera leans a little the way the action goes. zoom: 0..1 closer for tense moments. low: the ball is let
   *  drop beside the player, and that has to stay above the thumb. deep: the circle for it is on the floor. */
  update(dt: number, playerX: number, playerZ: number, ballX: number, zoom: number, low = false, deep = false) {
    if (this.glare > 0) {
      this.glare = Math.max(0, this.glare - dt * 3.2);
      this.gl.toneMappingExposure = 1.05 * (1 + 1.5 * this.glare * this.glare);
    }
    const w = this.sway,
      tall = this.height > this.width,
      home = this.home,
      back = this.homeBack,
      far = this.homeDeep;
    w.x += (playerX * this.frame.follow + ballX * 0.06 - w.x) * (1 - Math.exp(-dt * 5));
    w.back += (clamp((playerZ - 2) / (BACK - 2 - 0.05), 0, 1.4) - w.back) * (1 - Math.exp(-dt * 6));
    w.zoom += (zoom - w.zoom) * (1 - Math.exp(-dt * 1.5));
    w.low += ((low || (deep && !tall) ? 1 : 0) - w.low) * (1 - Math.exp(-dt * 5));
    let dist = home.dist + (back.dist - home.dist) * w.back,
      z = home.z + (back.z - home.z) * w.back;
    if (tall) z += 0.6 * w.low;
    else {
      dist += (far.dist - dist) * w.low;
      z += (far.z - z) * w.low;
    }
    this.place(dist * (1 - 0.045 * w.zoom), z);
    this.at.x += this.sway.x;
    this.look.x += this.sway.x * 0.75;
    if (this.jolt > 0.001) {
      this.joltT += dt;
      const f = this.jolt * Math.exp(-this.joltT * 11);
      this.at.y -= f * 0.16 * Math.cos(this.joltT * 46);
      this.at.x += f * 0.05 * Math.sin(this.joltT * 61);
      this.look.z += f * 0.05 * Math.sin(this.joltT * 52);
      if (f < 0.002) this.jolt = 0;
    }
    const c = this.camera,
      s = this.shot;
    if (s.k > 0) {
      const e = s.k * s.k * (3 - 2 * s.k);
      this.at.lerp(s.pos, e);
      this.look.lerp(s.look, e);
      c.fov = this.frame.fov + (s.fov - this.frame.fov) * e;
    } else c.fov = this.frame.fov;
    c.position.copy(this.at);
    c.lookAt(this.look);
    c.updateProjectionMatrix();
    this.lamp.intensity = 1.35 * s.k;
    this.lamp.position.copy(this.at).add(UP);
    this.lamp.target.position.copy(this.look);
  }

  /** Where a point of the world is on the screen, in CSS pixels. */
  screen(x: number, y: number, z: number) {
    const p = P.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }
  render() {
    this.gl.render(this.scene, this.camera);
  }
}
const P = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 0.6, 0);
