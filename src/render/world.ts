// Everything you see of a match. It watches the match and listens to its events, but never changes anything in it.
import * as THREE from 'three';
import { BODY, COURT, LEAD, STEP, facing, other, type Side } from '../core/constants.ts';
import { clamp, lerp } from '../core/math.ts';
import { heat } from '../core/heat.ts';
import { RELAY, TOSS, type GameEvent, type Match, type Player } from '../core/match.ts';
import { isStyle, smashes, swipe, windows } from '../core/shots.ts';
import { makeArena, type Arena, type ArenaName } from './arenas.ts';
import { BallView, SPIN, spinColor } from './ballview.ts';
import { Cue, ESS, type CueState } from './cue.ts';
import { Effects } from './effects.ts';
import type { Look, Trail } from './looks.ts';
import { Pet, around, type PetId } from './pets.ts';
import { Ponger, type Scene } from './ponger.ts';
import type { Shadow } from './shadow.ts';
import { Stage } from './stage.ts';
import { HOME, PLACES, type PlaceId } from './places.ts';
import { Stand, TOMATO } from './stand.ts';
import { Studio, type Pose } from './studio.ts';
import { Table } from './table.ts';

interface Place {
  x: number;
  z: number;
}
const V = THREE.Vector3;

/** How big the players are during play. The table is wider than a real one, and next to it people of the usual size look like giants. */
/** How large the pets are: beside the table during a match, next to their player when the camera comes near, and in the locker. */
const PET = { match: 0.86, near: 0.8, locker: 0.88 } as const;
/** Where a pet sits during a match, seen by its player: to the right of the table, on their own half, so that everybody sees whose it is.
 *  Nobody runs there, no thumb covers it, and it stays in view wherever the camera leans. */
const PERCH = { x: 1.56, z: 0.55, turn: 0.3 } as const,
  NEXT = { x: 0, z: 0 },
  US = { x: 0, y: 4, z: 4 };
const SMALL = clamp(Number(new URLSearchParams(location.search).get('size')) || 0.87, 0.6, 1.2);

export class World {
  readonly stage: Stage;
  readonly ball = new BallView();
  readonly cue = new Cue();
  readonly fx = new Effects();
  /** Friends who watch. */
  readonly stand = new Stand();
  arena!: Arena;
  private table: Table | undefined;
  private place: PlaceId | null = null;
  /** Everything stays once it is built: in the endless rally the next place has to be there at once. */
  private built = new Map<ArenaName, Arena>();
  private tables = new Map<PlaceId, Table>();
  private stock = new Map<Look, Ponger>();
  /** The next place and opponent of the endless rally, and the moment of the match when the last one was beaten. */
  private turn: { place: PlaceId; look: Look; at: number } | null = null;
  /** Seconds since the arena popped up. */
  private popped = 9;
  private seats = [new THREE.Group(), new THREE.Group()] as const;
  readonly cast: [Ponger | null, Ponger | null] = [null, null];
  private from: { ball: { x: number; y: number; z: number }; who: [Place, Place] } = {
    ball: { x: 0, y: 1, z: 0 },
    who: [
      { x: 0, z: 1.95 },
      { x: 0, z: 1.95 },
    ],
  };
  private scenes: [Scene, Scene] = [blank(), blank()];
  private beat = 0;
  /** Beats per second of the music, so that floors and speakers move with it. */
  tempo = 1.9;
  /** Side whose timing ring is shown, or null for none (in demos). */
  you: Side | null = 0;
  private cueState: CueState = {
    x: 0,
    y: 1,
    z: 1.5,
    left: 9,
    window: 0.05,
    reach: true,
    high: false,
    held: false,
    tall: false,
    low: false,
    off: 0,
  };
  private hot = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas);
    this.seats[1].rotation.y = Math.PI;
    this.stage.scene.add(
      this.seats[0],
      this.seats[1],
      this.ball.root,
      this.cue.mesh,
      this.fx.root,
      this.mark,
      this.under,
      this.behind,
      this.stand.root,
    );
    this.mark.visible = this.under.visible = this.behind.visible = false;
    this.under.scale.setScalar(0.86);
    this.behind.scale.setScalar(0.94);
    this.stand.onLand = (what, x, z) => {
      if (what === TOMATO) this.fx.sparks(x, 0.08, z, 9, 1.3, '#e5352b');
      else this.fx.dust(x, z, '#ffffff');
    };
  }

  setArena(name: ArenaName) {
    this.go(HOME[name]);
  }
  /** Shows a place at once. */
  go(id: PlaceId) {
    this.turn = null;
    this.popped = 9;
    if (this.arena) this.arena.root.scale.set(1, 1, 1);
    if (this.place === id) return;
    if (this.arena) {
      this.arena.root.visible = false;
      this.table!.root.visible = false;
    }
    const p = PLACES[id];
    this.place = id;
    this.arena = this.make(p.arena);
    this.table = this.tableOf(id);
    this.arena.root.visible = this.table.root.visible = true;
    this.arena.part(this.stand.root.visible);
    this.arena.root.scale.set(1, 1, 1);
    this.arena.dusk(!!p.dusk);
    this.stage.light({ ...this.arena.light, ...p.light });
    this.shine();
  }
  private make(name: ArenaName) {
    let a = this.built.get(name);
    if (!a) {
      a = makeArena(name);
      a.root.visible = false;
      this.stage.scene.add(a.root);
      this.built.set(name, a);
    }
    return a;
  }
  private tableOf(id: PlaceId) {
    let t = this.tables.get(id);
    if (!t) {
      const p = PLACES[id];
      t = new Table({ ...this.make(p.arena).table, ...p.table });
      t.root.visible = false;
      this.stage.scene.add(t.root);
      this.tables.set(id, t);
    }
    return t;
  }
  /** Builds a place that will be needed later and hands it to the graphics chip, so that changing over costs nothing. True if there was something to do. */
  prepare(id: PlaceId): boolean {
    if (this.tables.has(id)) return false;
    const fresh = !this.built.has(PLACES[id].arena),
      a = this.make(PLACES[id].arena),
      t = this.tableOf(id);
    if (!fresh) return true;
    const { gl, scene, camera } = this.stage;
    a.dusk(true);
    void gl.compileAsync(a.root, camera, scene).catch(() => {
      /* it will compile while drawing */
    });
    a.dusk(false);
    void t;
    a.root.traverse(o => {
      if (o instanceof THREE.Mesh)
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[])
          for (const x of [m.map, m.emissiveMap]) if (x) gl.initTexture(x);
    });
    return true;
  }
  /** The same for an opponent. */
  meet(look: Look): boolean {
    if (this.stock.has(look)) return false;
    this.stock.set(look, new Ponger(look));
    return true;
  }
  /** pet: who stands behind them. */
  setPlayer(side: Side, look: Look, hand: 1 | -1 = 1, pet: PetId | null = null) {
    this.setPet(side, pet);
    const old = this.cast[side];
    if (old) {
      old.root.removeFromParent();
      if (this.stock.get(old.look) !== old) old.dispose();
    }
    let p = hand === 1 ? this.stock.get(look) : undefined;
    if (p && this.cast[side ? 0 : 1] === p) p = undefined;
    // Opponents stay once they are built. Friends too, as long as there are not too many of them.
    if (p) p.reset();
    else {
      p = new Ponger(look, hand);
      if (side === 1 && hand === 1 && !this.stock.has(look) && this.stock.size < 12) this.stock.set(look, p);
    }
    this.cast[side] = p;
    this.seats[side].add(p.root);
    p.turned = side === 0 ? this.around : 0;
  }
  readonly pets: [Pet | null, Pet | null] = [null, null];
  private zoo = new Map<string, Pet>();
  private setPet(side: Side, id: PetId | null) {
    const old = this.pets[side];
    if ((old?.id ?? null) === id) return;
    if (old) {
      old.root.visible = false;
      old.forget();
    }
    if (!id) {
      this.pets[side] = null;
      return;
    }
    let p = this.zoo.get(side + id);
    if (!p) {
      p = new Pet(id);
      this.zoo.set(side + id, p);
      this.seats[side].add(p.root);
    }
    p.root.visible = true;
    this.pets[side] = p;
  }
  /** Whatever was celebrated is over. */
  rest() {
    for (const p of this.cast) p?.play('none', 0);
    for (const p of this.pets) p?.play('none', 0);
  }
  /** In the locker: the pet steps forward, to be looked after. */
  tending = false;
  /** During a match a pet has its place beside the table. It never leaves it, looks at us, and cheers or droops when a point is over, so that
   *  nobody has to look at it while the ball flies. When the camera goes to a player, their pet walks around the table and joins them. */
  private heel(pet: Pet, side: Side, who: Ponger, s: Scene, d: number) {
    const near = clamp(this.stage.shot.k),
      free = -who.hand;
    pet.calm = !this.alone;
    pet.size = this.alone ? PET.locker : lerp(PET.match, PET.near, near);
    if (this.alone) {
      // the player looks at us, and so does the pet
      const t = this.tending,
        eats = t && pet.acting === 'eat';
      pet.update(d, s.x - free * (t ? 0.46 : 0.62), s.z + (t ? 0.4 : 0.12), Math.PI + (eats ? free * 1.05 : t ? free * 0.25 : 0), {
        x: s.x,
        y: 1.1,
        z: s.z + 3.4,
      });
      if (pet.acting === 'love' && (this.hearts -= d) < 0) {
        this.hearts = 0.16;
        this.fx.heart(pet.x + (Math.random() - 0.5) * 0.3, pet.high + (pet.flies ? 0.62 : 0), pet.z + 0.1);
      }
      return;
    }
    const go = (x: number, z: number, yaw: number, look: { x: number; y: number; z: number } | null) => {
      const to = around(pet.x, pet.z, x, z, NEXT);
      pet.update(d, to.x, to.z, yaw, look);
    };
    if (near > 0.3 && !this.leaving) {
      const x = clamp(s.x + free * 0.56, -1.4, 1.4);
      go(x, s.z + (Math.abs(x - s.x) < 0.4 ? 0.95 : -0.12), 0, s.ball);
      return;
    }
    // The world turned around for the other side: both look at whoever holds this phone.
    const yaw = side === 0 ? Math.PI - PERCH.turn : PERCH.turn;
    US.z = side === 0 ? 4 : -4;
    if (this.turned && (near === 0 || !this.seen(side))) pet.put(PERCH.x, PERCH.z, yaw); // a new picture, or nobody saw where it was: it has been here all along
    go(PERCH.x, PERCH.z, yaw, pet.acting === 'none' ? US : null);
  }
  /** The camera is on its way from a player back to the whole table. */
  private leaving = false;
  private turned = false;
  private wasNear = 0;
  private hearts = 0;
  /** Upright, cards and buttons cover the lower half whenever the camera is near. */
  private seen(side: Side) {
    const at = this.petAt(side),
      g = this.stage;
    return !!at && at.x > 0 && at.x < g.width && at.y > 0 && at.y < g.height * (g.height > g.width ? 0.5 : 1);
  }
  /** Where the pet is on the screen. */
  petAt(side: Side) {
    const p = this.pets[side],
      f = facing(side);
    return p && this.stage.screen(p.x * f, p.high * 0.6 + (p.flies ? 0.6 : 0), p.z * f);
  }
  /** Where the floor in front of the pet is on the screen: that is where its name stands. */
  petFoot(side: Side) {
    const p = this.pets[side],
      f = facing(side);
    return p && this.stage.screen(p.x * f, 0, p.z * f + 0.3);
  }
  petPicture(id: PetId): string {
    const key = 'pet ' + id;
    let u = this.made.get(key);
    if (!u) this.made.set(key, (u = this.atelier().pet(id)));
    return u;
  }
  /** Endless rally: somebody was beaten. The place folds up, and with the match's `enter` the next place and opponent are there. */
  next(place: PlaceId, look: Look, now: number) {
    this.turn = { place, look, at: now };
  }
  /** Table and ball dress in the colour of the multiplier. */
  wear(mult: number) {
    this.mult = mult;
    this.shine();
    if (this.ball.wear(mult) && mult > 1) {
      const p = this.ball.at;
      this.fx.sparks(p.x, p.y, p.z, 10, 2.2, heat(mult), 1);
    }
  }
  private mult = 1;
  private shine() {
    this.table?.glow(this.mult > 1 ? heat(this.mult) : null, 0.35 + 0.05 * this.mult);
  }
  /** Builds all shaders before the first ball is played, so that nothing stutters. */
  async warm() {
    try {
      await this.stage.gl.compileAsync(this.stage.scene, this.stage.camera);
    } catch {
      /* it will compile while drawing */
    }
  }

  /** Call before every step of the match: the picture is drawn between two steps. */
  remember(m: Match) {
    const f = this.from,
      b = m.ball;
    f.ball.x = b.x;
    f.ball.y = b.y;
    f.ball.z = b.z;
    for (const s of [0, 1] as const) {
      f.who[s].x = m.players[s].x;
      f.who[s].z = m.players[s].z;
    }
  }

  /** Everybody who watches. */
  cheer(k: number) {
    this.arena.cheer(k);
    this.stand.cheer(k);
  }
  /** Who sits in the stands. */
  seatFriends(ids: readonly string[]) {
    this.arena.part(this.stand.seat(ids));
  }
  /** Where on the screen somebody's hair ends: a friend in the stands, or one of the two players. */
  over(who: string | Side) {
    const v =
      typeof who === 'string'
        ? this.stand.head(who, SPOT)
        : SPOT.set(this.scenes[who].x * facing(who), 1.5, this.scenes[who].z * facing(who));
    return this.stage.screen(v.x, v.y, v.z);
  }

  /** What just happened, as a feast for the eyes. */
  on(e: GameEvent, m: Match) {
    const { fx, stage, ball } = this,
      C = spinColor(m.ball.top, m.ball.side, COLOR);
    switch (e.type) {
      case 'ready':
        ball.cut();
        ball.burn(0);
        ball.fancy = 0;
        break;
      case 'swing':
        if (smashes(e.shot) || e.shot === 'power') this.cast[e.side]?.feel('effort', 0.45);
        break;
      case 'hit': {
        const style = isStyle(e.shot),
          power =
            e.shot === 'jump'
              ? 1
              : e.shot === 'smash'
                ? 0.55 + 0.45 * e.charge
                : e.shot === 'power'
                  ? 0.3 + 0.25 * e.charge
                  : clamp((e.speed - 4.4) / 9, 0, 0.4),
          clean = e.grade === 'perfect' || e.grade === 'good';
        DIR.set(m.ball.vx, m.ball.vy, m.ball.vz).normalize();
        ball.cut();
        ball.wiggle(m.weak);
        fx.contact(e.x, e.y, e.z, e.grade, C, clean ? power : power * 0.4, DIR);
        this.hot = burning(e.shot, e.charge, clean);
        ball.burn(this.hot);
        if (smashes(e.shot) && clean) {
          stage.bump(e.shot === 'jump' ? 1 : 0.5 + 0.5 * e.charge);
          this.cheer(0.45);
        } else if (e.shot === 'power' && clean) stage.bump(0.28);
        if (e.side === this.you && e.shot !== 'serve') this.cue.flash(e.grade);
        if (e.grade === 'perfect') this.cast[e.side]?.feel(e.side === this.you ? 'happy' : 'smug', 0.7);
        if (e.stretch > 0.65) this.cast[e.side]?.feel('effort', 0.5);
        ball.fancy = style ? (clean ? 1 : 0.5) : 0;
        if (style && clean) {
          fx.ring(e.x, e.y, e.z, 0.62, 0.34, SPIN.side, { dir: DIR, thick: 0.22, power: 0.85 });
          fx.sparks(e.x, e.y, e.z, 12, 2.6, '#e2c2ff', 1);
          stage.bump(0.2);
          this.cheer(0.4);
          this.cast[e.side]?.feel('smug', 1.2);
        }
        if (e.rally > 6 && e.rally % 4 === 0) this.cheer(0.2 + 0.02 * e.rally);
        break;
      }
      case 'refined':
        ball.rewiggle(m.weak);
        break;
      case 'whiff': {
        const p = m.players[e.side],
          f = facing(e.side);
        fx.whoosh((p.x + 0.3) * f, 1, (p.z - 0.4) * f);
        this.cast[e.side]?.feel('shock', 0.8);
        if (e.side === this.you) this.cue.flash('miss');
        break;
      }
      case 'bonk': {
        const l = this.cast[e.side],
          w = this.cast[other(e.side)];
        this.pets[e.side]?.play('sad', 1.9);
        this.pets[other(e.side)]?.play('joy', 1.5);
        l?.play('bonk', 1.75);
        l?.feel('sad', 2.4);
        w?.play('laugh', 1.7);
        w?.feel('happy', 1.8);
        ball.cut();
        ball.burn(0);
        ball.fancy = this.hot = 0;
        stage.bump(0.4);
        fx.ring(e.x, e.y, e.z, 0.5, 0.26, '#fff4c2', { thick: 0.24, power: 0.9 });
        fx.sparks(e.x, e.y, e.z, 12, 2.3, '#ffe14d', 1);
        fx.sparks(e.x, e.y, e.z, 6, 1.4, '#ffffff');
        this.cheer(0.5);
        break;
      }
      case 'bounce':
        fx.bounce(e.x, e.z, e.speed, this.hot > 0.5 ? SPIN.smash : C);
        ball.bounce(e.speed);
        break;
      case 'floor':
        fx.ring(e.x, 0.01, e.z, 0.24, 0.28, '#ffffff', { power: 0.45 });
        ball.bounce(e.speed);
        break;
      case 'net':
        this.table!.shake(e.x, clamp(e.speed / 8), Math.sign(m.ball.vz) || 1);
        fx.sparks(e.x, e.y, 0, 4, 0.9, '#ffffff');
        break;
      case 'relay':
        ball.cut();
        this.hot = 0.75;
        fx.ring(m.ball.x, m.ball.y, m.ball.z, 0.5, 0.35, '#fff1a6', { power: 0.8 });
        fx.sparks(m.ball.x, m.ball.y, m.ball.z, 10, 2.4, '#ffd23e', 1);
        break;
      case 'enter': {
        const t = this.turn;
        if (!t) break;
        this.go(t.place);
        this.setPlayer(1, t.look);
        this.popped = 0;
        this.arena.root.scale.y = 0.02;
        this.arena.score(m.score[0], m.score[1]);
        this.cheer(0.5);
        stage.flash(1);
        fx.ring(0, 0.03, 0, 5, 0.5, '#ffffff', { thick: 0.14, power: 0.45 });
        for (let i = 0; i < 6; i++)
          fx.dust(-this.scenes[1].x + (Math.random() - 0.5) * 0.7, -this.scenes[1].z + (Math.random() - 0.5) * 0.5, this.arena.dust);
        break;
      }
      case 'point': {
        if (m.phase === 'relay') {
          this.pets[0]?.play('joy', 1.35);
          this.cast[1]?.play('dizzy', 3);
          this.cast[1]?.feel('shock', 3);
          this.cast[0]?.play('pump', 1.1);
          this.cast[0]?.feel('happy', 1.4);
          this.cheer(0.9);
          if (smashes(e.by)) stage.bump(0.6);
          const s = this.scenes[1];
          fx.sparks(-s.x, 1.35, -s.z, 14, 2.4, '#ffe14d', 1);
          fx.confetti(-s.x, 1.1, -s.z, 26, 0.8);
          break;
        }
        if (e.why === 'bonk') {
          this.arena.score(e.score[0], e.score[1]);
          break;
        } // they have enough to do already
        this.pets[e.winner]?.play('joy', 1.5);
        this.pets[other(e.winner)]?.play('sad', 1.7);
        const w = this.cast[e.winner],
          l = this.cast[other(e.winner)],
          big = e.rally >= 12 || smashes(e.by);
        // Whoever already dances goes on: online the ball can be dead for a moment before the other phone says so.
        if (!w?.busy) this.joy(e.winner, big || w?.look.dance ? 1.7 : 1.3, big);
        w?.feel('happy', 1.7);
        if (!l?.busy) l?.play(e.why === 'missed' || big ? 'sulk' : 'shrug', 1.5);
        l?.feel(e.why === 'ace' ? 'shock' : 'sad', 1.6);
        this.cheer(clamp(0.35 + e.rally * 0.03 + (big ? 0.25 : 0)));
        this.arena.score(e.score[0], e.score[1]);
        break;
      }
      case 'over': {
        this.pets[e.winner]?.play('joy', 99);
        this.pets[other(e.winner)]?.play('sad', 99);
        this.joy(e.winner, 99);
        this.cast[other(e.winner)]?.play('sulk', 99);
        this.cast[other(e.winner)]?.feel('sad', 99);
        this.cheer(1);
        if (e.winner === this.you) this.confetti();
        break;
      }
    }
  }
  /** A record falls in the middle of a rally: only beside the court, so that the ball stays in sight. */
  party() {
    for (const s of [-1, 1]) for (const z of [-1.6, 0.4, 2]) this.fx.confetti(s * 2, 0.6, z, 16, 0.55);
  }
  confetti() {
    const p = this.scenes[0];
    for (const s of [-1, 1]) this.fx.confetti(p.x + s * 0.8, 0.9, p.z - 0.4, 55);
    this.fx.confetti(0, 1.2, -0.6, 60, 1.6);
  }

  /** k: how far the picture is between the last two steps of the match. lag: how much earlier the ring closes, for a slow screen. */
  draw(
    m: Match,
    dt: number,
    k: number,
    o: { slow?: number; paused?: boolean; zoom?: number; lag?: number; beat?: number | null; bare?: boolean } = {},
  ) {
    const d = o.paused ? 0 : dt * (o.slow ?? 1),
      t = m.t - (1 - k) * STEP,
      b = m.ball,
      f = this.from;
    const held = m.phase === 'serve';
    let bx = lerp(f.ball.x, b.x, k),
      by = lerp(f.ball.y, b.y, k),
      bz = lerp(f.ball.z, b.z, k);
    this.beat = o.beat ?? this.beat + dt * this.tempo;
    if (this.mark.visible) (this.mark.material as THREE.ShaderMaterial).uniforms.t!.value += dt;
    const near = this.stage.shot.k,
      off = near < this.wasNear - 1e-5 || (this.leaving && near > 0 && near <= this.wasNear);
    this.turned = off && !this.leaving;
    this.leaving = off;
    this.wasNear = near;
    for (const side of [0, 1] as const) {
      const who = this.cast[side];
      if (!who) continue;
      if (side === 1) this.leave(who, m, t);
      const p = m.players[side],
        q = facing(side),
        s = this.scenes[side];
      s.t = t;
      s.x = lerp(f.who[side].x, p.x, k);
      s.z = lerp(f.who[side].z, p.z, k);
      s.vx = p.vx;
      s.vz = p.vz;
      s.ball = { x: bx * q, y: by, z: bz * q };
      s.inc = m.phase === 'rally' || m.phase === 'relay' ? m.incoming[side] : null;
      s.swing = p.swing;
      s.charge = p.charge;
      s.winding = p.winding;
      s.twirl = p.twirl;
      s.dizzy = p.dizzy && !(p.swing && t < p.swing.contact + 0.24);
      s.over = p.over / BODY.over;
      s.serve = held && m.server === side ? (m.tossT === null ? -1 : t - m.tossT) : null;
      if (side === 0) this.fitting?.step(d, s, who.hand);
      else who.root.visible = !this.alone;
      who.view.z = side ? 0.56 : -0.56;
      who.size = lerp(SMALL, 1, this.stage.shot.k);
      who.headSize = side === 0 && this.you === 0 ? lerp(0.85, 1, this.stage.shot.k) : 1;
      const pet = this.pets[side];
      if (side === 0 && this.alone && this.tending && pet) {
        const a = this.around,
          x = pet.x - s.x,
          z = pet.z - s.z;
        s.ball = { x: s.x + Math.cos(a) * x - Math.sin(a) * z, y: pet.flies ? 1 : 0.45, z: s.z + Math.sin(a) * x + Math.cos(a) * z };
      }
      who.update(d, s);
      if (pet) {
        pet.root.visible = side === 0 || !this.alone;
        this.heel(pet, side, who, s, d);
      }
      this.shed(who, side, q, d);
      if (who.legs.landed) {
        who.legs.landed = false;
        for (let i = 0; i < 5; i++)
          this.fx.dust((s.x + who.legs.dx * (0.15 + i * 0.09)) * q, (s.z + who.legs.dz * (0.15 + i * 0.09)) * q, this.arena.dust);
      }
      if (who.legs.stepped) {
        who.legs.stepped = false;
        if (Math.hypot(p.vx, p.vz) > 1.5) this.fx.dust(s.x * q, (s.z + 0.05) * q, this.arena.dust);
      }
    }
    if (this.popped < 1) {
      this.popped += d;
      const k = clamp(this.popped / 0.42);
      this.arena.root.scale.y = Math.max(0.02, 1 + 2.1 * (k - 1) ** 3 + 1.1 * (k - 1) ** 2);
    }
    this.ball.root.visible = !o.bare; // nobody plays on while a result is shown
    // Whoever dances before their serve keeps the ball in the hand.
    const w = held && m.tossT === null ? this.cast[m.server] : null;
    this.carry += ((w?.busy ? 1 : 0) - this.carry) * (1 - Math.exp(-d * 16));
    if (!held || m.tossT !== null) this.carry = 0;
    if (w && this.carry > 0.01) {
      w.root.updateMatrixWorld();
      w.palm(SPOT);
      bx = lerp(bx, SPOT.x, this.carry);
      by = lerp(by, SPOT.y, this.carry);
      bz = lerp(bz, SPOT.z, this.carry);
    }
    this.hot *= Math.exp(-d * 1.6);
    this.ball.burn(this.hot > 0.12 ? this.hot : 0);
    this.ball.update(d, bx, by, bz, held ? 0 : b.top, held ? 0 : b.side, b.vx, b.vz, !held && !o.paused, this.stage.camera.position);
    if (this.ball.fancy > 0.25 && !held && (this.dust -= d) < 0) {
      this.dust = 0.045;
      this.fx.sparks(bx, by, bz, 1, 0.5, '#e2c2ff', 1);
    }
    this.showCue(m, t, d, o.lag ?? 0);
    this.fx.update(d, this.stage.camera);
    this.table?.update(d);
    this.arena.update(o.paused ? 0 : dt, bx, bz, m.heat, this.beat);
    this.stand.update(o.paused ? 0 : dt, bx, bz, m.heat, this.stage.camera);
    const me = this.scenes[this.you ?? 0];
    this.stage.update(
      dt,
      this.you === null ? 0 : me.x,
      this.you === null ? 1.95 : me.z,
      bx,
      o.zoom ?? 0,
      this.you !== null && !!me.inc?.low,
      this.behind.visible,
    );
  }

  private carry = 0;
  private dust = 0;
  /** Where the last thing flew off each racket, and how far it has come since then. */
  private flown = { 0: { x: 0, y: 0, z: 0, way: -1 }, 1: { x: 0, y: 0, z: 0, way: -1 } };
  /** A racket with a trail from the locker loses something small every few centimetres, less in the calm setting. */
  private shed(who: Ponger, side: Side, q: number, d: number) {
    const s = who.shed,
      f = this.flown[side],
      trail = who.look.trail;
    if (!trail || !s.on) {
      f.way = -1;
      return;
    }
    if (d <= 0) return;
    const x = s.x * q,
      z = s.z * q,
      dx = x - f.x,
      dy = s.y - f.y,
      dz = z - f.z,
      long = Math.hypot(dx, dy, dz),
      gap = EVERY[trail] / Math.max(0.3, this.fx.amount);
    if (f.way < 0 || long > 1.2) f.way = 0;
    else {
      let w = f.way + long;
      for (let i = 0; w >= gap && i < 6; i++) {
        w -= gap;
        const u = 1 - w / Math.max(long, 1e-3);
        this.fx.shed(trail, f.x + dx * u, f.y + dy * u, f.z + dz * u);
      }
      f.way = Math.min(w, gap);
    }
    f.x = x;
    f.y = s.y;
    f.z = z;
  }

  /** Beaten: spins away while the arena folds up like a pop-up book. */
  private leave(who: Ponger, m: Match, t: number) {
    const n = this.turn;
    if (!n || m.phase !== 'relay') {
      if (this.turn && m.phase !== 'relay') this.turn = null;
      return;
    }
    const k = clamp((t - n.at - RELAY.up) / (RELAY.enter - RELAY.up));
    who.here = Math.max(0.01, 1 - k ** 3);
    who.root.rotation.y = k * k * 9;
    this.arena.root.scale.y = Math.max(0.02, 1 - k ** 2.4);
  }

  private showCue(m: Match, t: number, dt: number, lag: number) {
    const side = this.you;
    this.under.visible = this.behind.visible = false;
    if (side === null) return this.cue.update(dt, null);
    const p = m.players[side],
      c = this.cueState,
      inc =
        m.receiver === side && !p.swing?.at
          ? m.incoming[side]
          : m.receiver === side && p.swing && p.swing.at < m.hitT
            ? m.incoming[side]
            : null,
      f = facing(side);
    if (inc?.leap) return this.cue.update(dt, null); // the top of the bounce has no ring: it has to be seen
    if (inc) {
      c.x = inc.x * f;
      c.y = inc.y;
      c.z = inc.z * f;
      c.left = inc.t - LEAD + lag - t;
      c.reach = inc.reach;
      c.high = inc.high;
      c.held = p.winding;
      c.off = (inc.x - p.x) * f;
      c.tall = inc.tall;
      c.low = inc.low;
      if (m.phase === 'rally' && c.left > 0.2) {
        // A high ball gives time: show the nearest good place for it as soon as it is on its way.
        if (inc.tall && !inc.low)
          this.put(this.under, p, inc.x, clamp(p.z, inc.z + BODY.front - BODY.lunge * 0.6, inc.z + BODY.front + BODY.lunge * 0.6), t);
        // Behind it the place to let the ball drop, for the snake shot. For all other balls only when somebody goes back on their own: the floor stays calm.
        if (inc.deep && (inc.low || inc.tall || this.teach || p.wantZ > COURT.zReady + 0.35))
          this.put(this.behind, p, inc.deep.x, inc.deep.stand, t);
      }
      c.window = windows(p.winding ? swipe({ charge: Math.max(0.3, p.charge) }) : swipe(), 0, p.help.ease).perfect;
      return this.cue.update(dt, c);
    }
    if (m.phase === 'serve' && m.server === side && m.tossT !== null && !(p.swing && p.swing.at >= m.tossT)) {
      const b = m.ball;
      c.x = b.x;
      c.y = 1.07;
      c.z = b.z;
      c.left = m.tossT + TOSS.best - LEAD + lag - t;
      c.window = 0.05 * p.help.ease;
      c.reach = true;
      c.high = c.held = c.tall = c.low = false;
      c.off = 0;
      return this.cue.update(dt, c);
    }
    this.cue.update(dt, null);
  }

  /** Marks the floor for a ball at x, z being where to stand: on that side of the ball where the player is anyway. */
  private put(mark: THREE.Mesh, p: Player, x: number, z: number, t: number) {
    const f = facing(p.side),
      a = x - p.hand * BODY.fore,
      b = x + p.hand * BODY.back;
    mark.visible = this.cue.strength > 0;
    (mark.material as THREE.ShaderMaterial).uniforms.t!.value = t;
    mark.position.set(
      clamp(Math.abs(a - p.x) <= Math.abs(b - p.x) + 0.12 ? a : b, -COURT.x, COURT.x) * f,
      0.012,
      clamp(z, COURT.zNear, COURT.zDeep) * f,
    );
  }

  /** In the locker nobody stands opposite. */
  alone = false;
  /** In the locker the player can be turned around, by so many radians, or put at a certain angle. */
  playerSpin(by: number, more = false) {
    const p = this.cast[0];
    this.around = more ? this.around + by : by;
    if (p) p.turned = this.around;
  }
  private around = 0;
  /** In the locker: swings without a ball, to look at a trail. */
  fitting: Shadow | null = null;
  /** Somebody is glad, with the dance they have chosen in the locker or as everybody does. */
  joy(side: Side, secs: number, big = true) {
    const w = this.cast[side];
    w?.play(w.look.dance ?? (big ? 'cheer' : 'pump'), secs);
    w?.feel('happy', secs);
  }

  /** A glowing spot on the floor to run to. */
  spot(at: [number, number] | null) {
    this.mark.visible = !!at;
    if (at) this.mark.position.set(at[0], 0.012, at[1]);
  }
  private mark = spotlight();
  /** The same for a high ball. */
  private under = spotlight();
  /** And behind it for the snake shot. */
  private behind = spotlight(true);
  /** In the lesson about the snake shot its place is always shown. */
  teach = false;

  private studio: Studio | null = null;
  private made = new Map<string, string>();
  private warmed: Promise<unknown> | null = null;
  private atelier() {
    return (this.studio ??= new Studio(this.stage.gl, () => this.stage.scene.environment));
  }
  /** Resolves when stickers can be drawn without the game standing still. */
  readyToDraw(look: Look): Promise<unknown> {
    return (this.warmed ??= this.atelier().warm(look, JSON.stringify(look)));
  }
  /** A sticker or a move of this character, for the page. Drawn when it is first needed. */
  /** Its racket alone. */
  racket(look: Look): string {
    const id = 'racket ' + JSON.stringify(look.racket);
    let u = this.made.get(id);
    if (!u) this.made.set(id, (u = this.atelier().racket(look.racket)));
    return u;
  }
  sticker(look: Look, n: number | string, pose: Pose): string {
    const who = JSON.stringify(look),
      id = n + who;
    let u = this.made.get(id);
    if (!u) {
      if (this.made.size > 120) this.made.clear();
      u = this.atelier().draw(look, who, pose);
      this.made.set(id, u);
    }
    return u;
  }
  hasSticker(look: Look, n: number | string) {
    return this.made.has(n + JSON.stringify(look));
  }

  /** A picture of somebody's head and shoulders for the menus. Drawn on the game's own canvas and wiped before anyone sees it. */
  portrait(look: Look, back: string, known = true, size = 288): string {
    const { gl } = this.stage,
      ratio = gl.getPixelRatio(),
      scene = new THREE.Scene(),
      cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20),
      p = new Ponger(look),
      sun = new THREE.DirectionalLight('#fff4e0', 2.7),
      sky = new THREE.HemisphereLight('#ffffff', '#c9a88a', 1.25);
    p.root.rotation.y = Math.PI;
    sun.position.set(-2, 4, 5);
    scene.add(p.root, sun, sky);
    scene.background = new THREE.Color(back);
    scene.environment = this.stage.scene.environment;
    scene.environmentIntensity = 0.35;
    const s = blank();
    s.z = 0;
    s.ball = { x: -0.7, y: 1.35, z: -3 };
    for (let i = 0; i < 40; i++) p.update(1 / 30, s);
    p.face.show('calm');
    const y = 1.03 * look.tall;
    cam.position.set(0.45, y + 0.16, 3.0);
    cam.lookAt(0.03, y - 0.02, 0);
    if (!known) scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: '#46527c' }); // only a silhouette
    gl.setPixelRatio(1);
    gl.setSize(size, size, false);
    gl.render(scene, cam);
    const url = gl.domElement.toDataURL('image/webp', 0.88);
    p.dispose();
    gl.setPixelRatio(ratio);
    gl.setSize(this.stage.width, this.stage.height, false);
    this.stage.render();
    return url;
  }

  /** A camera position for menus: 0 is the game's own camera, 1 this one. */
  shot(k: number, pos: [number, number, number], look: [number, number, number], fov = 40) {
    const s = this.stage.shot;
    s.k = k;
    s.pos.set(...pos);
    s.look.set(...look);
    s.fov = fov;
  }
  playerAt(side: Side) {
    const s = this.scenes[side],
      f = facing(side);
    return new V(s.x * f, 1.1, s.z * f);
  }
}
const COLOR = new THREE.Color(),
  DIR = new V(),
  SPOT = new V();
/** Metres between two things that fly off a racket. */
const EVERY: Record<Trail, number> = {
  sparks: 0.055,
  bubbles: 0.12,
  petals: 0.1,
  stars: 0.1,
  comet: 0.2,
  flames: 0.13,
  lightning: 0.22,
  rainbow: 0.3,
  gold: 0.09,
  aurora: 0.17,
};
const burning = (shot: string, charge: number, clean: boolean) =>
  !clean ? 0 : shot === 'jump' ? 1 : shot === 'smash' ? 0.6 + 0.4 * charge : shot === 'power' ? 0.3 + 0.3 * charge : 0;
/** snake: purple, with an S on it. */
function spotlight(snake = false) {
  const [on, off] = snake ? ['vec3(.95, .86, 1.)', 'vec3(.42, .1, .95)'] : ['vec3(1., .95, .7)', 'vec3(1., .72, .16)'];
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 } },
      vertexShader:
        'varying vec2 p; void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float t; varying vec2 p; ${ESS} void main() { float r = length(p), e = fwidth(r), k = fract(t * .9); float ring = smoothstep(.07 + e, .07, abs(r - .86)), wave = smoothstep(.05 + e, .05, abs(r - k * .86)) * (1. - k), fill = smoothstep(.86, .8, r) * ${snake ? '.62' : '.3'}, letter = ${snake ? 'smoothstep(.09 + e, .09, ess(p, .27))' : '0.'}; float a = max(max(max(ring, wave), fill), letter); if (a < .01) discard; gl_FragColor = vec4(mix(${off}, ${on}, max(ring, letter)), a);
    #include <colorspace_fragment>
  }`,
    }),
  );
  m.renderOrder = 6;
  return m;
}
const blank = (): Scene => ({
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
  over: 0,
  twirl: 0,
  dizzy: false,
  serve: null,
});
