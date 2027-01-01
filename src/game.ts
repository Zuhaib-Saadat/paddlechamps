// The conductor. Runs the clock, passes the player's commands to the match, spreads what happens to graphics, sound and vibration,
// and tells the interface what to show.
import { besideKeyboard, writing } from './app/keyboard.ts';
import { Brain, type Player as Style } from './core/brain.ts';
import { COURT, STEP, type Side } from './core/constants.ts';
import { FEET, HELP, suited } from './core/help.ts';
import { clamp, lerp } from './core/math.ts';
import { Match, type GameEvent } from './core/match.ts';
import { HOLD, isStyle, leap, smashes, tap, type Grade, type ShotKind } from './core/shots.ts';
import { Run, type Extra, type RunEvent } from './core/run.ts';
import { FLAIR, LOW, Lesson } from './app/lesson.ts';
import { Flourish } from './app/flourish.ts';
import { Twice } from './app/twice.ts';
import { Idle } from './app/idle.ts';
import { Ink } from './app/ink.ts';
import { tend, turnOver, type Tending } from './care.ts';
import { Club, MEET, STRANGERS, codeFrom, nick, seat, secret } from './app/club.ts';
import { OWN, breakdown, slip } from './app/errors.ts';
import { NONE, PRETEND, worth, type Ads } from './app/ads.ts';
import { Pals, type AskView, type Card } from './app/friends.ts';
import { Journal, type Entry } from './app/journal.ts';
import { Lag } from './app/lag.ts';
import { Meter, READY, heavy } from './app/meter.ts';
import { due, restful } from './app/rate.ts';
import { KEY, LEVELS, PET_NAME, elsewhere, load, store, wipe, type Best, type Level, type Settings } from './app/save.ts';
import { Store, UI, type Result, type RunResult, type RunView, type Tone, type Ui, type Wait } from './app/store.ts';
import { Sound } from './audio/sound.ts';
import { Controls, goFullscreen, stayAwake } from './input/controls.ts';
import type { ThumbEvent } from './input/gesture.ts';
import { SPIN } from './render/ballview.ts';
import type { Dance, Look } from './render/looks.ts';
import type { PetId } from './render/pets.ts';
import { PLACES, type PlaceId } from './render/places.ts';
import { Shadow } from './render/shadow.ts';
import { shirt } from './render/stand.ts';
import type { Pose } from './render/studio.ts';
import { World } from './render/world.ts';
import { TO, type Why } from './net/duel.ts';
import type { RoomView, Talk } from './net/meeting.ts';
import { Watch } from './net/watch.ts';
import { Director } from './director.ts';
import { EMOTES, PHRASES, PINS, STICKERS, TRICK, answer, moveOf, type Moment } from './emotes.ts';
import { MOST, PAY, Profile, dayOf, further, kmh, times, type Answered, type Gain, type Life } from './profile.ts';
import { ROUND, Road, type Stop } from './road.ts';
import { RIVALS, starsFor, rival as findRival, type Rival } from './roster.ts';
import { basic, become, earnedBy, giftsAt, idOf, itemOf, later, lock, look, put, read, write, type Outfit, type Part } from './wardrobe.ts';

type P3 = [number, number, number];
interface Shot {
  k: number;
  pos: P3;
  look: P3;
  fov: number;
}
const TILT = { low: [24, 18], mid: [17, 13], high: [11.5, 9] } as const;
const SWIPE = { short: 13, normal: 20, long: 32 } as const;
const GRADES: Record<Grade, [string, Tone]> = {
  perfect: ['Perfect!', 'gold'],
  good: ['Good', 'green'],
  early: ['Early', 'blue'],
  late: ['Late', 'orange'],
  miss: ['Miss', 'red'],
};
/** Why a style shot has brought more than usual. */
const OFF: Record<Answered, string> = { easy: '', serve: ' off a serve', fast: ' off a fast ball', smash: ' off a smash' };
const SHOTS: Partial<Record<ShotKind, string>> = {
  curve: 'Curve',
  chop: 'Chop',
  drop: 'Drop shot',
  block: 'Block',
  lob: 'Lob',
  power: 'Power',
  smash: 'Smash!',
  turnaround: 'Around the world',
  snake: 'Snake',
  jump: 'Jump smash',
};
/** Online: seconds in which a short break of the line is only noted on the court. After that the match asks both to get ready again. */
const SHORT = 5;
/** Seconds without a word after which it is worth telling that somebody cannot be heard. */
const UNHEARD = 3;
/** Seconds to enjoy the end of a match from the stands before the next two come in. */
const SAVOUR = 2.8;
/** Seconds in which the winner of a match enjoys it behind the lobby, before the next two warm up there. */
const PARTY = 4.5;
/** Metres per second in this small, floaty world, told as the speed it feels like. */

/** What the audience thinks of a streak. */
const PRAISE: Record<number, string> = {
  5: 'Nice!',
  10: 'Great!',
  20: 'Lovely!',
  30: 'Brilliant!',
  50: 'Amazing!',
  75: 'Incredible!',
  100: 'Wow!',
};
const EXTRAS: Record<Extra, string> = {
  corner: 'Corner!',
  smash: 'Smash!',
  power: 'Power!',
  turnaround: 'Around the world!',
  snake: 'Snake!',
  jump: 'Jump smash!',
};
export const points = (n: number) => n.toLocaleString('en-US');
/** What the camera goes for in the locker: the middle of it, how high it is and how wide, in metres. Without an entry it is the whole player. */
const NEAR: Partial<Record<Part, readonly [number, number, number]>> = {
  head: [1.12, 0.95, 0.95],
  face: [1.05, 0.82, 0.9],
  hair: [1.08, 0.95, 0.95],
  neck: [0.92, 1.05, 1],
  shirt: [0.78, 1.18, 1],
  bottom: [0.46, 1.1, 1],
  feet: [0.3, 0.85, 0.95],
  racket: [0.86, 1.2, 1.25],
  pet: [0.45, 1.5, 1.75],
  dance: [0.86, 2.2, 1.6],
};
/** How something from the locker is shown there. */
/** What is worn on the back is looked at from there. */
const BEHIND: ReadonlySet<string> = new Set(['cape', 'backpack', 'wings']);
const SHOWN: Partial<Record<Part, Pose>> = {
  trail: { mood: 'happy', swing: true },
  shirt: { mood: 'calm', chest: true },
  neck: { mood: 'calm', chest: true },
  face: { mood: 'happy' },
  head: { mood: 'happy' },
  hair: { mood: 'happy' },
  eyes: { mood: 'calm' },
  body: { mood: 'happy', body: true },
  bottom: { mood: 'calm', body: true, low: 'legs' },
  feet: { mood: 'calm', body: true, low: 'feet' },
};
/** What to do about a ball that was missed, by what went wrong. */
const MISSED = {
  early: 'Wait for the ring',
  late: 'Swipe a bit sooner',
  reach: 'Run to the ball first',
  idle: 'Swipe when the ring closes',
} as const;
const LAST_WORDS = {
  missed: ['Missed', ''],
  out: ['Out!', ''],
  net: ['Net!', ''],
  short: ['Too short!', ''],
  bonk: ['Bonk!', 'You swung too early'],
  winner: ['', ''],
  ace: ['Ace', ''],
} as const;

/** The pet in an outfit. */
const petOf = (o: Outfit): PetId | null => {
  const id = idOf(o, 'pet');
  return id === 'none' ? null : (id as PetId);
};

export class Game {
  readonly ui = new Store<Ui>(UI);
  readonly saved = load();
  /** Experience, style points and the goals of the day. Counts whatever this player does, but not in the lessons. */
  readonly me = new Profile(this.saved.me, () => dayOf(new Date()));
  /** Earned but not written down yet; and what is still to be told, one after the other. */
  private unsaved = false; /** Style points of the last shot. */
  private bonus = 0;
  private news: { text: string; sub: string; tone: Tone }[] = [];
  private toldAt = -9;
  readonly world: World;
  readonly controls: Controls;
  readonly sound = new Sound();
  readonly ink: Ink;
  match = new Match({ endless: true });
  private brains: Brain[] = [];
  private rival: Rival = RIVALS[0]!;
  private lesson: Lesson | null = null; /** The next lessons are about the style shots, not the basics. */
  private flair = false;
  /** Watches a swipe that set off early: it may become a circle or an S. */
  private flourish = new Flourish();
  private twice = new Twice();
  private run: Run | null = null;
  private road = new Road(1);
  private stop1: Stop | null = null;
  /** Playing online: the lobby, from the moment it is opened until it is left. */
  private club: Club | null = null;
  private gripping = false;
  private regrip = 0;
  private why: Why | null = null;
  private friends = new Map<string, Rival>();
  readonly online = MEET !== '';
  /** In the stands: the match of two others. */
  private show: Watch | null = null;
  private overAt = 0;
  private shown = '';
  /** What friends have written, one bubble after the other, and the bubbles on the screen that follow somebody's head. */
  private words: Talk[] = [];
  private wordT = 0;
  private threwAt = 0;
  private pins = new Map<HTMLElement, string | Side>();
  /** Faces, phrases and moves between the points: whether the thumb is free, when the tray was opened and when something was said last. */
  private idle = new Idle();
  private trayAt = 0;
  private swallow = false;
  private lately: number[] = [];
  private saidAt = -9;
  private quipT: [number, number] = [0, 0];
  /** Who is on the other side, and in the stands who the two are, as the meeting place calls them. */
  private facing: [string, string] = ['', ''];
  /** What is shown behind the lobby, the last match that was celebrated there, and whether this player likes to sit in the stands. */
  private lounged = '';
  private danced = -1;
  private seat = false;
  /** Decides how hard the opponents of this run play, and what is written down about it. */
  private boss = new Director([], 0, 1);
  private notes = { from: 0, push: [] as number[], falls: [] as number[], second: 'none' as Entry['second'], lost: [] as string[] };
  readonly journal = new Journal();
  private trying = OWN && new URLSearchParams(location.search).has('ads');
  readonly ads: Ads = this.trying ? PRETEND : NONE;
  /** For whoever works on the difficulty: shows the journal (address with ?lab or ?ads). */
  readonly lab = this.trying || new URLSearchParams(location.search).has('lab');
  /** Address with ?speed: the game opens with its speed test, see app/meter.ts. */
  readonly speed = new URLSearchParams(location.search).has('speed');
  readonly meter = new Meter();
  /** Closes an advert before its end. */
  private shut: () => void = () => {};
  /** The easiest difficulty this run was played on: that is where its record belongs. */
  private runLevel: Level = 'normal';
  /** Things to build ahead of time, one at a time, whenever nobody is waiting for the ball. */
  private chores: (() => boolean)[] = [];
  private choreIn = 0;
  private acc = 0;
  private last = 0;
  private clock = { wall: 0, t: 0 };
  /** No steps are taken: menus, countdown, pause. */
  private still = true;
  private stop = 0;
  private slow = 1;
  private slowFor = 0;
  private want: Shot = { k: 1, pos: [0, 2.5, 4], look: [-1.1, 0.75, -0.3], fov: 44 };
  private cam: Shot = { k: 1, pos: [0, 2.5, 4], look: [-1.1, 0.75, -0.3], fov: 44 };
  private cut = true;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private ids = 1;
  private spotX = 0;
  private t = 0;
  private stats = { perfect: 0, hits: 0, longest: 0, smashes: 0, fastest: 0, off: [] as number[] };
  /** How late this player's swipes arrive on this phone. */
  private delay = new Lag(this.saved.lag);
  private fullTold = false;
  private hinted = 0;
  private slowFrames = 0;
  private fastFrames = 0;
  private quality = 1;
  private faces = new Map<string, string>();
  private seed = Math.floor(Math.random() * 1e9);
  /** Tests switch the drawing off to run ahead. */
  blind = false;

  constructor(canvas: HTMLCanvasElement, box: HTMLElement, ink: HTMLCanvasElement) {
    this.world = new World(canvas);
    this.ink = new Ink(ink);
    this.controls = new Controls(box, e => this.thumb(e));
    besideKeyboard(box);
    this.controls.onLayout = () => this.resize();
    this.controls.onInk = (x, y, s) => this.ink.add(x, y, s);
    this.controls.onPick = what => (what < 0 ? this.tray(true) : this.emote(what));
    this.apply();
    this.resize();
    addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.pause();
        this.bank();
        this.sound.sleep(true);
      } else {
        this.sync();
        if (this.saved.pals) this.pals.wake(this.saved.desk);
        this.sound.sleep(false);
        this.last = performance.now();
        if (this.show) this.show.go = -1;
      }
    });
    this.world.stage.onLost = lost => this.dark(lost);
    addEventListener('pagehide', () => this.bank());
    for (const what of ['pointerdown', 'pointermove', 'wheel', 'keydown'])
      addEventListener(what, () => (this.lively = performance.now()), { capture: true, passive: true });
    addEventListener('storage', e => {
      if (e.key === KEY) this.sync();
    });
    addEventListener('popstate', () => {
      const u = this.ui.get();
      if (u.screen !== 'title' || u.panel) {
        this.back();
        const now = this.ui.get();
        if (now.screen !== 'title' || now.panel) this.deeper();
      }
      const c = this.club;
      this.address(c?.kind === 'lobby' ? c.code : null);
    });
    addEventListener('keydown', e => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        const u = this.ui.get();
        if (u.screen === 'play' || (u.mode === 'friend' && u.screen === 'grip')) {
          if (u.panel === 'pause') this.resume();
          else this.pause();
        }
      }
    });
  }

  async start() {
    this.demo();
    await Promise.race([this.world.warm(), new Promise(late => setTimeout(late, 10000))]); // without it only the first pictures stutter
    // The first picture takes longest. The logo stays until it is there, so that the menu answers from its first moment.
    if (!this.blind) this.paint(0, performance.now());
    this.last = performance.now();
    requestAnimationFrame(this.frame);
    if (this.online) {
      this.ui.sub(() => this.pals.doing(!this.free));
      if (this.saved.pals) this.pals.open(this.saved.desk);
    }
    this.ui.set({ screen: this.speed ? 'speed' : 'title', saved: 1 });
    performance.mark(READY);
    const invited = this.online ? codeFrom(location.search) : null;
    if (invited) this.enterLobby(invited);
    for (const id of Object.keys(PLACES) as PlaceId[]) this.chores.push(() => this.world.prepare(id));
    this.paintStickers();
    for (const r of RIVALS)
      this.chores.push(
        () => this.world.meet(r.look),
        () => {
          if (this.faces.has(r.id + true)) return false;
          this.face(r, true);
          return true;
        },
      );
    this.choreIn = 1.2;
    addEventListener(
      'pointerdown',
      () => {
        if (this.ui.get().mode === 'demo') this.choreIn = Math.max(this.choreIn, 0.8);
      },
      true,
    ); // a tap comes first
  }
  /** Building a place takes a tenth of a second or more on a phone. In the endless rally that must not happen while the ball flies. */
  private tidy(dt: number) {
    if ((!this.chores.length && !this.unsaved) || (this.choreIn -= dt) > 0) return;
    const m = this.match,
      u = this.ui.get(),
      quiet =
        u.mode === 'demo' ||
        this.still ||
        (m.phase === 'serve' && m.tossT === null && m.server === 1 && m.t < m.readyT + 0.3) ||
        (m.phase === 'relay' && this.idle.rested(m) < 0.4);
    if (!quiet) return;
    if (this.unsaved) {
      this.bank();
      this.choreIn = 0.1;
      return;
    }
    while (this.chores.length) if (this.chores.shift()!()) break;
    this.choreIn = u.mode === 'demo' ? 0.35 : 0.12;
  }

  // ---- settings ----------------------------------------------------------------------------------------------------

  set(o: Partial<Settings>) {
    Object.assign(this.saved.settings, o);
    this.apply();
    this.save();
    if (o.hand && this.club) {
      this.lounged = '';
      this.club.wears();
    }
  }
  /** Writes to the disk. If the phone refuses, the player is told once, as soon as nothing is being played. */
  private put() {
    if (!store(this.saved) && !this.refused) {
      this.refused = true;
      this.ui.set({ unkept: true });
    }
  }
  private refused = false;
  private save() {
    this.unsaved = false;
    this.put();
    this.pals.show();
    this.ui.set({ saved: this.ui.get().saved + 1 });
  }
  /** Writes down what was earned. Not while the ball flies: on some phones that takes a moment. */
  private bank() {
    if (this.unsaved) {
      this.unsaved = false;
      this.put();
      this.pals.show();
    }
  }
  /** Another tab of the game has saved something. It counts in this one as well, or this one would overwrite it with what it still remembers. */
  private sync() {
    if (this.unsaved || !elsewhere()) return;
    Object.assign(this.saved, load());
    this.me.me = this.saved.me;
    this.apply();
    this.changed = true;
    if (this.saved.pals) this.pals.open(this.saved.desk);
    if (this.ui.get().screen === 'locker') this.world.setPlayer(0, this.hero(), this.hand, this.pet);
    else this.dressed();
    this.ui.set({ saved: this.ui.get().saved + 1 });
  }
  /** The phone's back key leads out of a match, a page or a panel, not out of the game. One step in the history is enough for all of them. */
  private deeper() {
    if (history.state !== 'in') history.pushState('in', '');
  }
  private lasting = false;
  /** The browser may otherwise throw everything away when the phone runs out of room. Some ask the player, so it happens in the locker and only once. */
  private keepAll() {
    if (this.lasting) return;
    this.lasting = true;
    void navigator.storage
      ?.persisted?.()
      .then(is => is || navigator.storage.persist())
      .catch(() => {
        /* then the backup has to do */
      });
  }
  private apply() {
    const s = this.saved.settings,
      [side, tip] = TILT[s.tilt];
    Object.assign(this.controls.tilt.o, { side, tip });
    this.controls.thumb.o.step = SWIPE[s.swipe];
    this.sound.volumes(s.sound, s.music);
    this.world.stage.calm = s.calm;
    this.world.fx.amount = s.calm ? 0.4 : 1;
    const h = this.match.players[0].help;
    if (this.ui.get().mode === 'friend') Object.assign(h, this.even());
    else if (this.ui.get().mode !== 'demo' && !this.show) {
      h.feet = FEET[s.feet];
      h.ease = HELP[s.level].ease * (this.run && this.stop1 ? this.boss.ease(this.stop1.n) : 1);
      h.lag = this.saved.lag;
      if (this.run && LEVELS.indexOf(s.level) < LEVELS.indexOf(this.runLevel)) this.runLevel = s.level;
    }
    if (s.picture !== 'auto') this.quality = s.picture === 'sharp' ? 1 : 0.62;
    this.resize();
  }
  private resize() {
    if (!this.world) return;
    const { width, height } = this.controls;
    this.world.stage.size(
      width,
      height,
      this.quality,
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--st')) || 0,
    );
    this.ink.size(width, height);
  }
  /** What stands on the score board. Only friends see what somebody has typed. */
  get name() {
    return this.saved.name || 'You';
  }
  get plate() {
    return idOf(this.outfit, 'plate');
  }
  get outfit(): Outfit {
    return read(this.saved.outfit).outfit;
  }
  hero(): Look {
    return look(this.outfit);
  }
  /** Who stands behind this player. */
  get pet(): PetId | null {
    return petOf(this.outfit);
  }
  /** My outfit with something else on. */
  private with(part: Part, id: string): Outfit {
    return part === 'body' ? become(this.outfit, id === 'girl' ? 'girl' : 'boy') : put(this.outfit, part, id);
  }
  /** Puts something on for good. */
  wear(part: Part, id: string) {
    this.change(this.with(part, id));
  }
  /** Back to the look everybody begins with, or to the one from before. Returns what was worn. */
  plainLook(back: string | null = null): string {
    const was = this.saved.outfit;
    this.change(back === null ? basic(this.outfit) : read(back).outfit);
    this.sound.click('soft');
    this.strike('body', this.hero());
    return was;
  }
  private change(o: Outfit) {
    const r = idOf(o, 'racket');
    this.saved.outfit = write(o);
    this.saved.racket = RIVALS.some(x => x.id === r) ? r : 'hero';
    this.save();
    this.world.setPlayer(0, this.hero(), this.hand, this.pet);
    this.changed = true;
    if (this.ui.get().screen !== 'locker') this.dressed();
  }
  private changed = false;
  /** Another outfit: friends in the lobby see it, and the stickers wear it as well. */
  private dressed() {
    if (!this.changed) return;
    this.changed = false;
    this.lounged = '';
    this.club?.wears();
    this.paintStickers();
  }
  /** What friends see of this player. */
  private get card() {
    return { look: write(this.outfit, this.me.level), hand: this.hand };
  }
  private get hand(): 1 | -1 {
    return this.saved.settings.hand === 'left' ? -1 : 1;
  }
  /** The portrait of an opponent, drawn when it is first needed. */
  face(r: Rival, known: boolean): string {
    const id = r.id + known;
    let u = this.faces.get(id);
    if (!u) {
      u = this.world.portrait(r.look, known ? r.color : '#8b97b8', known);
      this.faces.set(id, u);
    }
    return u;
  }
  unlocked(i: number) {
    return i === 0 || (this.saved.stars[RIVALS[i - 1]!.id] ?? 0) > 0 || (OWN && new URLSearchParams(location.search).has('all'));
  }
  /** The record of the endless rally on the difficulty that is set. */
  get record(): Best | null {
    return this.saved.runs[this.saved.settings.level] ?? null;
  }
  get next(): Rival {
    return RIVALS.find(r => !this.saved.stars[r.id]) ?? RIVALS[7]!;
  }

  // ---- going from screen to screen ---------------------------------------------------------------------------------

  private later(ms: number, f: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      f();
    }, ms);
    this.timers.add(t);
  }
  private clear() {
    this.flourish.drop();
    this.twice.drop();
    if (this.ui.get().zone === 'nudge') this.ui.set({ zone: null });
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    this.stop = 0;
    this.slow = 1;
    this.slowFor = 0;
    this.gripping = false;
  }

  /** The computer plays itself behind the menu. In a lobby it is the arena of the lobby, and the two whose turn it is. */
  demo() {
    this.clear();
    this.world.stage.room(false);
    const at = this.club?.kind === 'lobby' && this.club.room ? this.place(this.club.room) : null,
      a = this.next,
      others = RIVALS.filter(r => r !== a),
      b = others[Math.floor(Math.random() * others.length)]!;
    if (this.show) {
      this.show = null;
      this.club?.watch(false);
    }
    this.quiet();
    this.bank();
    this.booked = null;
    this.news.length = 0;
    this.world.fitting = null;
    this.world.playerSpin(0);
    this.world.alone = false;
    this.lesson = null;
    this.run = null;
    this.world.wear(1);
    this.world.spot(null);
    this.world.teach = false;
    this.world.you = this.sound.you = null;
    this.controls.playing = false;
    void stayAwake(false);
    if (at) this.world.go(at);
    else this.world.setArena(a.arena);
    this.sound.arena(at ? PLACES[at].arena : a.arena);
    this.world.setPlayer(0, b.look);
    this.world.setPlayer(1, a.look);
    this.lounged = '';
    this.match = new Match({ endless: true });
    const calm = (r: Rival): Style => ({ ...r.style, skill: { ...r.style.skill, slip: 0.05, legs: 2, react: 0.2, read: 0.9 } });
    this.brains = [new Brain(this.match, 0, calm(b), this.seed++), new Brain(this.match, 1, calm(a), this.seed++)];
    this.still = false;
    this.cut = this.ui.get().screen !== 'title';
    this.ui.set({
      mode: 'demo',
      zone: null,
      run: null,
      call: null,
      banner: null,
      hint: null,
      lesson: null,
      result: null,
      panel: null,
      point: null,
      wait: null,
      note: null,
      quips: [null, null],
      quick: null,
      tray: false,
      earned: null,
    });
    this.fans();
  }
  title() {
    this.sound.click('no');
    this.part();
    this.demo();
    this.ui.set({ screen: 'title' });
  }
  tour() {
    this.sound.click();
    this.deeper();
    this.ui.set({ screen: 'tour', panel: null });
  }
  back() {
    const u = this.ui.get();
    if (u.panel === 'pause') return this.resume();
    if (u.panel) return this.closePanel();
    if (u.screen === 'play' || u.screen === 'grip') return this.pause();
    if (u.screen === 'watch') return this.standUp();
    if (u.screen === 'lobby' || (u.screen === 'result' && u.mode === 'friend')) return this.toOnline();
    if (u.screen === 'versus') {
      this.demo();
      this.ui.set({ screen: 'tour' });
      return;
    }
    if (u.screen === 'locker') return this.leaveLocker();
    this.title();
  }

  /** Meets the opponent: who they are and what to watch for. */
  versus(r: Rival) {
    this.clear();
    this.sound.click();
    this.deeper();
    this.rival = r;
    this.world.setArena(r.arena);
    this.sound.arena(r.arena);
    this.world.setPlayer(0, this.hero(), this.hand, this.pet);
    this.world.setPlayer(1, r.look);
    this.match = new Match({ first: 1 });
    this.brains = [];
    this.still = true;
    this.world.you = this.sound.you = 0;
    this.world.cast[1]!.play('wave', 2.4);
    this.world.cast[1]!.feel('happy', 2.6);
    this.cut = true;
    this.controls.playing = false;
    this.ui.set({
      screen: 'versus',
      mode: 'match',
      rival: r,
      panel: null,
      banner: null,
      call: null,
      result: null,
      lesson: null,
      hint: null,
      quick: null,
      tray: false,
      quips: [null, null],
    });
  }

  /** From a tap on "Play". The first time this is also when the phone asks for its sensor. */
  async play(mode: 'match' | 'rally' | 'lesson' | 'friend', flair = false) {
    this.flair = flair;
    this.sound.click();
    this.sound.start();
    this.deeper();
    const phone = matchMedia('(pointer: coarse)').matches,
      first = phone && this.controls.moves !== 'tilt' && !this.sensorAsked;
    // Both need the tap itself, and iPhones forget it at the first pause: ask for the sensor first, then go fullscreen, without waiting in between.
    const ask = first ? this.controls.askSensor() : null,
      full = phone ? goFullscreen() : null;
    await full;
    if (ask) {
      this.sensorAsked = true;
      const got = await ask;
      this.ui.set({ moves: this.controls.moves });
      if (got !== 'ok') {
        this.pending = mode;
        this.ui.set({ panel: 'sensor' });
        return;
      }
    }
    this.begin(mode);
  }
  private sensorAsked = false;
  private pending: 'match' | 'rally' | 'lesson' | 'friend' = 'match';
  async sensorAgain() {
    const got = await this.controls.askSensor();
    this.ui.set({ moves: this.controls.moves });
    if (got === 'ok') {
      this.ui.set({ panel: null });
      this.begin(this.pending);
    }
  }
  sensorSkip() {
    this.controls.useStick();
    this.ui.set({ panel: null, moves: this.controls.moves });
    this.begin(this.pending);
  }

  private begin(mode: 'match' | 'rally' | 'lesson' | 'friend') {
    if (mode === 'friend') return this.beginOnline();
    this.part();
    this.clear();
    this.world.stage.room(mode === 'lesson' && 'card');
    void stayAwake(true);
    const s = this.saved.settings,
      help = {
        feet: FEET[s.feet],
        ease: HELP[s.level].ease,
        lag: this.saved.lag,
        /* not before the basics are known */ style:
          mode === 'match' || (mode === 'rally' && (this.saved.learned || this.saved.played > 0)),
      },
      first = (Math.random() < 0.5 ? 0 : 1) as Side;
    this.stats = { perfect: 0, hits: 0, longest: 0, smashes: 0, fastest: 0, off: [] };
    this.hinted = this.nudged = 0;
    this.lesson = null;
    this.world.spot(null);
    this.world.teach = false;
    this.spotX = 0;
    this.cut = false;
    this.me.begin();
    this.booked = null;
    this.news.length = this.titles.length = 0;
    this.run = null;
    this.stop1 = null;
    if (mode === 'rally') {
      this.road = new Road(this.seed++, this.saved.played === 0);
      this.stop1 = this.road.stop(1);
      this.runLevel = s.level;
      this.run = new Run(this.record?.score ?? 0);
      this.boss = new Director(this.journal.past(s.level, this.record), this.run.goal, this.seed++);
      this.notes = { from: Date.now() / 1000, push: [], falls: [], second: 'none', lost: [] };
      help.ease *= this.boss.ease(1);
    }
    const r = mode === 'match' ? this.rival : (this.stop1?.rival ?? findRival('gramps'));
    this.rival = r;
    if (mode !== 'match') {
      if (this.stop1) {
        this.world.go(this.stop1.place);
        this.sound.arena(PLACES[this.stop1.place].arena);
        this.ahead(3);
        this.ahead(2);
      } else {
        this.world.setArena(r.arena);
        this.sound.arena(r.arena);
      }
      this.world.setPlayer(0, this.hero(), this.hand, this.pet);
      this.world.setPlayer(1, r.look);
      this.cut = true;
    }
    this.match = new Match({
      help: [help, {}],
      hands: [this.hand, 1],
      ...(mode === 'match' ? { first } : mode === 'rally' ? { relay: true, server: 1 as Side } : { endless: true, server: 1 as Side }),
    });
    this.world.wear(1);
    if (mode === 'match') this.brains = [new Brain(this.match, 1, suited(r.style, s.level), this.seed++)];
    else if (this.stop1) this.brains = [this.meet(this.stop1)];
    else {
      this.brains = [];
      this.lesson = this.flair ? new Lesson(FLAIR) : new Lesson();
    }
    this.world.you = this.sound.you = 0;
    this.world.arena.score(0, 0);
    this.world.rest();
    this.ui.set({
      screen: 'grip',
      centring: false,
      zone: null,
      mode,
      rival: r,
      score: [0, 0],
      server: this.match.server,
      rally: 0,
      run: this.run ? this.view() : null,
      point: null,
      panel: null,
      result: null,
      call: null,
      banner: null,
      hint: null,
      moves: this.controls.moves,
      lesson: null,
      quips: [null, null],
      quick: null,
      tray: false,
      earned: null,
    });
    this.idle.begin();
    this.grip(() => {
      if (this.lesson) this.stepIn();
    });
  }

  // ---- the endless rally -------------------------------------------------------------------------------------------

  /** How the opponent of stop s plays at this moment of the run. */
  private style(s: Stop): Style {
    return suited(this.boss.style(s, this.run!), this.saved.settings.level);
  }
  private meet(s: Stop) {
    this.notes.push[s.n - 1] = Math.round(this.boss.push(s.n, this.run!) * 100) / 100;
    return new Brain(this.match, 1, this.style(s), this.seed++);
  }
  /** What stop n needs comes first. */
  private ahead(n: number) {
    const s = this.road.stop(n),
      r = s.rival;
    this.chores.unshift(
      () => this.world.prepare(s.place),
      () => this.world.meet(r.look),
      () => {
        if (this.faces.has(r.id + true)) return false;
        this.face(r, true);
        return true;
      },
    );
  }
  private view(o: Partial<RunView> = {}): RunView {
    const r = this.run!,
      was = this.ui.get().run;
    return {
      score: r.score,
      goal: r.goal,
      balls: r.balls,
      streak: r.streak,
      mult: r.mult,
      fed: r.fed,
      beaten: r.beaten,
      broke: r.goal > 0 && r.score > r.goal,
      note: was?.note ?? null,
      plus: was?.plus ?? null,
      ...o,
    };
  }

  private count(events: RunEvent[]) {
    if (!events.length) return;
    const o: Partial<RunView> = {},
      note = (text: string, tone: Tone) => {
        o.note = { id: this.ids++, text, tone };
      },
      calm = this.saved.settings.calm;
    let plus = 0,
      extra = '';
    for (const e of events) {
      this.sound.run(e);
      switch (e.type) {
        case 'gain':
          plus += e.points;
          extra = e.extra ? EXTRAS[e.extra] : '';
          break;
        case 'mult':
          this.world.wear(e.now);
          if (e.up) {
            this.buzz([10, 20, 14]);
            this.earn(this.me.best('mult', e.now));
          }
          break;
        case 'streak':
          plus += e.bonus;
          note(`${PRAISE[e.n] ?? 'What a run!'} ${e.n} in a row`, 'gold');
          if (e.n >= 20) this.world.arena.cheer(0.8);
          break;
        case 'beaten':
          plus += e.points;
          this.boss.won();
          this.earn(this.me.best('run', this.run!.beaten));
          break;
        case 'ball':
          note('You got a ball back!', 'green');
          break;
        case 'near':
          this.brains[0]?.tune(this.style(this.stop1!));
          if (e.k < 1) {
            const left = points(this.run!.goal - this.run!.score + 1);
            note(e.k === 0.9 && this.boss.fights ? `${left} to go. They try harder` : `${left} more for a new record`, 'orange');
          } else {
            note('New record!', 'gold');
            this.buzz([30, 40, 30, 40, 70]);
            this.world.arena.cheer(1);
            if (!calm) this.world.party();
          }
          break;
        case 'lost':
          this.boss.lost();
          this.notes.falls.push(this.stop1!.n);
          this.brains[0]?.tune(this.style(this.stop1!));
          if (e.streak >= 5) note(`That was ${e.streak} in a row`, 'blue');
          break;
        case 'end':
          break;
      }
    }
    if (plus) o.plus = { id: this.ids++, points: plus, extra };
    if (o.note) this.toldAt = this.t;
    this.ui.set({ run: this.view(o) });
  }

  // ---- levels, goals and style points ------------------------------------------------------------------------------

  /** Style points are told at the shot itself. Goals and levels wait until they are in nobody's way. */
  private earn(l: Gain[]) {
    this.unsaved = true;
    for (const g of l) {
      if (g.type === 'style') {
        const c = this.ui.get().call,
          left = further(g.shots);
        this.bonus += g.n;
        if (c?.tone === 'violet')
          this.ui.set({
            call: {
              ...c,
              sub: `+${g.n} style${OFF[g.off]}${g.times > 1 && g.shots <= MOST ? `, ×${g.times}` : left && left < 5 && g.off === 'easy' ? `, ${left} more for ×${times(g.shots + left)}` : ''}`,
            },
          });
        if (g.up) this.news.push({ text: `Style points ×${g.times}!`, sub: `${g.shots} style shots`, tone: 'gold' });
      } else if (g.type === 'goal') {
        this.news.push({ text: 'Goal reached!', sub: g.goal.text, tone: 'green' });
        if (g.all) this.news.push({ text: 'All goals done!', sub: `+${g.all} coins`, tone: 'gold' });
      } else if (g.type === 'level') {
        const gifts = giftsAt(g.n);
        this.news.push({
          text: `Level ${g.n}!`,
          sub: gifts.length ? `New: ${gifts.map(i => i.name).join(', ')}` : `+${PAY.level} coins`,
          tone: 'gold',
        });
      } else this.entitled(g.of, g.was, g.n);
    }
  }
  /** Something has been done often enough for another title. */
  private entitled(of: Life | 'stars', was: number, n: number) {
    for (const i of earnedBy(of, was, n)) {
      this.titles.push(i.name);
      this.news.push({ text: `New title: ${i.name}`, sub: i.style ? 'You can buy it in the locker' : "It's yours now", tone: 'gold' });
    }
  }
  private titles: string[] = [];
  /** Once per picture: one after the other. In the endless rally the ball never rests, so there they take the line of the record. */
  private announce() {
    if (!this.news.length || this.t - this.toldAt < 2.1) return;
    const u = this.ui.get();
    if (u.screen !== 'play' || u.panel || this.still || (!this.run && this.rallying)) return;
    const n = this.news.shift()!;
    this.toldAt = this.t;
    if (n.tone === 'gold') this.sound.level();
    else this.sound.goal();
    if (this.run)
      this.ui.set({
        run: this.view({
          note: { id: this.ids++, text: n.tone === 'gold' ? n.text : n.sub.length < 27 ? `Done: ${n.sub}` : n.text, tone: n.tone },
        }),
      });
    else this.ui.set({ earned: { id: this.ids++, ...n } });
  }

  // ---- the locker --------------------------------------------------------------------------------------------------

  /** Who asks whether something may be worn. */
  get mine() {
    return { level: this.me.level, own: this.saved.me.own, stars: this.saved.stars, life: this.saved.me.life };
  }
  /** My player, on the court behind the table. A lobby stays open meanwhile. */
  locker() {
    this.sound.click();
    this.sound.start();
    this.deeper();
    this.keepAll();
    this.clear();
    this.bank();
    this.match = new Match({ first: 1 });
    this.brains = [];
    this.lesson = null;
    this.run = null;
    this.still = true;
    this.controls.playing = false;
    this.world.stage.room(false);
    this.world.wear(1);
    this.world.spot(null);
    this.world.you = this.sound.you = null;
    this.world.setPlayer(0, this.hero(), this.hand, this.pet);
    this.world.cast[0]!.play('wave', 1.8);
    this.world.cast[0]!.feel('happy', 2.2);
    this.world.playerSpin(Math.PI);
    this.backwards = false;
    this.world.alone = true;
    this.cut = true;
    this.ui.set({ screen: 'locker', mode: 'demo', panel: null, banner: null, call: null, hint: null, result: null });
  }
  leaveLocker() {
    this.sound.click('no');
    this.world.fitting = null;
    this.world.playerSpin(0);
    this.world.alone = false;
    this.saved.me.seen = this.me.level;
    this.save();
    this.dressed();
    if (this.club) return this.home();
    this.demo();
    this.ui.set({ screen: 'title' });
  }
  /** Puts something on to look at it. Whatever may be worn stays on; everything else is only tried. */
  tryOn(part: Part, id: string) {
    const l = look(this.with(part, id));
    if (!lock(part, id, this.mine)) this.wear(part, id);
    else this.world.setPlayer(0, l, this.hand, this.pet);
    this.sound.click('soft');
    this.strike(part, l);
    if (part === 'pet' && this.pet) {
      this.world.pets[0]?.play('hop', 0.9);
      this.sound.pet(this.pet, 'joy', 0.8);
    }
  }
  /** Back to what is really worn, with another page of the locker. */
  undress(part: Part | null) {
    const l = this.hero();
    if (this.world.cast[0]?.look !== l) this.world.setPlayer(0, l, this.hand, this.pet);
    this.strike(part, l);
  }
  /** Shows off what this page is about. */
  private strike(part: Part | null, l: Look) {
    this.page = part;
    this.world.tending = part === 'pet';
    const p = this.world.cast[0]!;
    p.feel('happy', 1.4);
    if (part !== 'trail') this.world.fitting = null;
    else
      this.world.fitting ??= new Shadow([
        ['power', 1],
        ['turnaround', 1],
        ['drive', -1],
        ['turnaround', -1],
      ]);
    if (part === 'dance') p.play(l.dance ?? 'cheer', 30);
    else p.play('none', 0);
    const back = part === 'neck' && Object.keys(l.extras).some(x => BEHIND.has(x));
    if (back !== this.backwards) {
      this.backwards = back;
      this.world.playerSpin(back ? 0.55 : Math.PI);
    }
  }
  /** The player shows their back in the locker. */
  private backwards = false;
  /** Turns the player around, by so many radians. */
  spin(by: number) {
    this.world.playerSpin(by, true);
  }
  /** Buys what is being tried on. */
  buy(part: Part, id: string, by: 'coins' | 'style'): boolean {
    const i = itemOf(part, id),
      price = i?.[by];
    if (!price || 'deed' in (lock(part, id, this.mine) ?? {}) || !this.me.buy(id, price, by)) {
      this.sound.click('no');
      return false;
    }
    this.wear(part, id);
    this.sound.buy();
    this.buzz([12, 40, 24]);
    this.world.confetti();
    this.strike(part, this.hero());
    if (part !== 'trail' && part !== 'dance') this.world.cast[0]!.play('pump', 1.6);
    return true;
  }
  // ---- the pet -----------------------------------------------------------------------------------------------------

  /** How it has been looked after, as of today. */
  get care() {
    return turnOver(this.saved.care, dayOf(new Date()));
  }
  /** Pets or feeds it. Null if it does not need that yet, or if there is none. */
  lookAfter(what: Tending): { xp: number; coins: number; won: boolean; level: number | null; title: string | null } | null {
    const pet = this.world.pets[0],
      id = this.pet;
    if (!pet || !id || pet.acting === 'eat') return null;
    const r = tend(this.saved.care, what, Date.now(), dayOf(new Date()));
    if (!r) {
      pet.play('hop', 0.7);
      this.sound.pet(id, 'joy', 0.6);
      return null;
    }
    pet.play(what === 'pat' ? 'love' : 'eat', what === 'pat' ? 2.8 : 3);
    this.sound.pet(id, what === 'pat' ? 'love' : 'eat');
    this.buzz(what === 'pat' ? [10, 60, 10, 60, 10] : 12);
    this.world.cast[0]!.feel('happy', 2.6);
    let level: number | null = null,
      title: string | null = null;
    for (const g of this.me.tend(r.xp, r.coins, r.top)) {
      if (g.type === 'level') level = g.n;
      if (g.type === 'life') title = earnedBy(g.of, g.was, g.n)[0]?.name ?? null;
    }
    if (level) this.sound.level();
    else if (r.won) this.sound.goal();
    if (level || r.won) this.world.confetti();
    this.save();
    return { xp: r.xp, coins: r.coins, won: r.won, level, title };
  }
  /** What the pet is called. Empty as long as it has no name. */
  get petName(): string {
    const id = this.pet;
    return (id && this.saved.petNames[id]) || '';
  }
  callPet(name: string) {
    const id = this.pet;
    if (!id) return;
    const v = name.trim().slice(0, PET_NAME);
    if (v) this.saved.petNames[id] = v;
    else delete this.saved.petNames[id];
    this.save();
    this.ui.set({ saved: this.ui.get().saved + 1 });
    if (v) {
      this.world.pets[0]?.play('joy', 1.4);
      this.sound.pet(id, 'joy', 0.8);
    }
  }
  /** A tap on the picture in the locker: on the pet it means petting. */
  touch(e: { clientX: number; clientY: number }): boolean {
    const at = this.world.petAt(0),
      p = this.controls.at(e);
    return !!at && Math.hypot(at.x - p.x, at.y - p.y) < Math.max(44, this.controls.width * 0.13);
  }

  swapGoal(id: string) {
    const ok = this.me.swap(id);
    this.sound.click(ok ? 'yes' : 'no');
    if (ok) this.save();
  }
  /** What something from the locker looks like on this player. Drawn when it is first needed. */
  thing(part: Part, id: string): string {
    if (part === 'pet') return id === 'none' ? '' : this.world.petPicture(id as PetId);
    const l = look(this.with(part, id));
    if (part === 'racket') return this.world.racket(l);
    const pose =
      part === 'dance'
        ? ([...EMOTES.values()].find(e => e.kind === 'move' && e.act === id)?.pose ?? {
            mood: 'happy' as const,
            act: id as Dance,
            at: 0.3,
            body: true,
          })
        : BEHIND.has(id)
          ? { mood: 'calm' as const, body: true, behind: true }
          : SHOWN[part];
    return pose ? this.world.sticker(l, part, pose) : '';
  }
  /** Beaten! The next one is already on the way in. */
  private beat(e: Extract<GameEvent, { type: 'point' }>) {
    const n = this.run!.beaten + 1,
      s = (this.stop1 = this.road.stop(n));
    this.choreIn = 0.1;
    this.world.next(s.place, s.rival.look, this.match.t);
    this.ahead(n + 1);
    this.banner(
      `${this.rival.short} is out!`,
      e.by === 'smash'
        ? 'With a smash'
        : e.by === 'turnaround'
          ? 'Sent around the world'
          : e.by === 'snake'
            ? 'With a snake'
            : e.by === 'jump'
              ? 'With a jump smash'
              : e.why === 'winner' || e.why === 'ace'
                ? 'Out of reach'
                : '',
      'gold',
    );
    this.buzz([24, 30, 24, 30, 50]);
    if (!this.saved.settings.calm) {
      this.slow = 0.35;
      this.slowFor = 0.3;
    }
  }
  private enter() {
    const s = this.stop1!;
    this.rival = s.rival;
    this.brains = [this.meet(s)];
    this.match.players[0].help.ease = HELP[this.saved.settings.level].ease * this.boss.ease(s.n);
    this.sound.arena(PLACES[s.place].arena);
    this.ui.set({
      rival: s.rival,
      call: null,
      banner: {
        id: this.ids++,
        text: s.rival.short,
        sub: s.n > ROUND ? 'Back, and playing better' : s.rival.trick,
        tone: 'white',
        who: s.rival,
      },
    });
  }

  /** A moment to get comfortable, then the grip is learned. The ball waits until the phone was still, but not for ever. */
  private grip(then: () => void, asked = false) {
    this.still = true;
    this.controls.playing = false;
    this.controls.thumb.clear();
    this.flourish.drop();
    this.twice.drop();
    this.later(850, () => this.controls.recenter(asked));
    const go = (tries: number) => {
      if (tries > 0 && this.controls.moves === 'tilt' && !this.controls.tilt.ready) return this.later(60, () => go(tries - 1));
      this.still = false;
      this.controls.playing = true;
      this.ui.set({ screen: 'play', centring: false });
      then();
    };
    this.later(1350, () => go(15));
  }

  pause() {
    const u = this.ui.get();
    if (u.mode === 'friend') return this.holdOnline();
    if ((u.screen !== 'play' && u.screen !== 'grip') || u.panel === 'pause' || u.panel === 'second' || u.panel === 'advert') return;
    this.clear();
    this.still = true;
    this.controls.playing = false;
    this.sound.wind(false);
    this.match.unwind(0);
    this.ui.set({ panel: 'pause' });
  }
  resume() {
    this.sound.click();
    void goFullscreen();
    void stayAwake(true);
    if (this.ui.get().mode === 'friend') {
      this.regrip = 0;
      return this.ui.set({ panel: null });
    }
    if (this.match.phase === 'over' || this.run?.over) {
      this.still = false;
      this.ui.set({ panel: null });
      return this.finish();
    }
    this.ui.set({ panel: null, screen: 'grip', centring: false });
    this.grip(() => {
      if (this.lesson?.praise) this.nextStep();
    });
  }
  quit() {
    if (this.ui.get().mode === 'friend') return this.toOnline();
    if (this.run?.over) this.book();
    else if (this.run?.returns) this.note('quit');
    this.title();
  }
  panel(p: Ui['panel']) {
    // Nobody lets the other player wait to look at the settings: in a match against people there is only Continue and Leave.
    const u = this.ui.get();
    if (
      (p === 'settings' || p === 'guide' || p === 'backup' || p === 'data') &&
      u.mode === 'friend' &&
      (u.screen === 'play' || u.screen === 'grip')
    )
      return;
    this.sound.click('soft');
    if (p) this.deeper();
    this.under =
      (p === 'guide' || p === 'backup' || p === 'data') && u.panel === 'settings'
        ? 'settings'
        : p === 'rules' && u.panel === 'learn'
          ? 'learn'
          : null;
    this.ui.set({ panel: p });
  }
  /** The panel that comes back when this one is closed. */
  private under: Ui['panel'] = null;
  closePanel() {
    this.sound.click('no');
    if (this.under) {
      const p = this.under;
      this.under = null;
      return this.ui.set({ panel: p });
    }
    this.ui.set({ panel: (this.ui.get().screen === 'play' || this.ui.get().screen === 'grip') && this.still ? 'pause' : null });
  }
  /** In the middle of a rally: everything stops until the thumb is back from the button and the phone is held still. */
  recenter() {
    const u = this.ui.get();
    if (u.screen !== 'play' || u.panel || !this.controls.playing) return;
    // Somebody else is playing on the other side: the ball goes on.
    if (u.mode === 'friend') {
      this.sound.click('soft');
      this.later(650, () => {
        this.controls.recenter(true);
        this.buzz(20);
        if (this.match.phase !== 'rally') this.banner('Centred', '', 'white');
      });
      return;
    }
    this.sound.click('soft');
    this.sound.wind(false);
    this.match.unwind(0);
    this.ui.set({ screen: 'grip', centring: true, banner: null });
    this.grip(() => {
      this.banner('Centred', '', 'white');
      this.buzz(20);
    }, true);
  }

  // ---- the thumb ---------------------------------------------------------------------------------------------------

  /** From the clock of the page to the clock of the match. */
  private when(t: number) {
    return this.clock.t + clamp(t - this.clock.wall, -0.25, 0.1) * this.slow;
  }
  buzz(p: number | number[]) {
    if (this.saved.settings.buzz)
      try {
        navigator.vibrate?.(p);
      } catch {
        /* no motor */
      }
  }

  private thumb(e: ThumbEvent) {
    const m = this.match,
      p = m.players[0];
    if (this.still || this.show || this.ui.get().mode === 'demo') return;
    // Beside the open tray a finger only closes it, and does nothing else until it is put down again.
    if (e.type === 'press') this.swallow = this.ui.get().tray;
    if (this.swallow) {
      if (e.type === 'press') this.tray(false);
      return;
    }
    const at = this.when(e.t),
      idle = this.idle,
      open = this.open;
    if (e.type === 'press') {
      idle.press(m, at, open);
      this.twice.press(at);
      if (this.twice.second && m.phase === 'rally') this.crouch(at, true);
    } else if (idle.aside(m, at, open) || (e.type === 'swing' && idle.dances(m, e.way, open))) {
      if (e.type === 'swing') this.emote(moveOf(e.way), true);
      return;
    }
    if (m.phase === 'over') return;
    const f = this.flourish;
    if (e.type === 'swing' || e.type === 'tap') this.where();
    switch (e.type) {
      // The ball only goes up when the thumb rests: a quick swipe can still become something else.
      case 'hold':
        f.drop();
        if (idle.serving(m)) {
          idle.waits = true;
          this.throwUp();
        } else if (m.phase === 'rally' && !p.winding) this.crouch(at, false);
        break;
      case 'drop':
        idle.waits = false;
        m.unwind(0);
        this.sound.wind(false);
        break;
      case 'tap':
        f.drop();
        if (p.leap) {
          m.unwind(0);
          this.sound.wind(false);
        }
        if (m.phase === 'rally' && this.twice.tap(m, at, this.when(e.up))) break;
        if (m.phase !== 'serve' || (m.tossT !== null && at - m.tossT > 0.3)) m.swing(0, tap(), at);
        break;
      // Too early for the ball? Then it may become a circle or an S, and f waits for it. In time it is a shot at once.
      case 'swing': {
        const charge = p.winding ? clamp((at - p.windAt) / 0.62) : 0,
          stroke = { ...e.stroke, charge };
        this.sound.wind(false);
        if (p.leap && m.incoming[0]?.leap) m.swing(0, leap(stroke.aim), at);
        else if (!f.begin(m, stroke, at)) m.swing(0, stroke, at);
        this.ink.color = charge >= HOLD.counts ? SPIN.smash : this.tint(e.stroke.up, e.stroke.curve);
        break;
      }
      case 'refine':
        if (!f.refine(e.stroke)) m.refine(0, e.stroke);
        if (Math.abs(e.stroke.curve) > 0.3) this.ink.color = SPIN.side;
        break;
      case 'bend':
        f.bend(e.turn);
        if (f.drawing && Math.abs(e.turn) > 60) this.ink.color = SPIN.side;
        break;
      case 'shape': {
        const kind = f.shape(e.shape, this.when(e.shape.end));
        if (kind && kind !== 'plain') this.buzz(9);
        break;
      }
    }
  }

  /** Winds up for a hard shot, or for a jump: that one at once, when the thumb comes down for the second time. */
  private crouch(at: number, jump: boolean) {
    const p = this.match.players[0];
    this.match.wind(0, at, jump);
    if (p.winding) {
      this.fullTold = false;
      this.sound.wind(true);
      this.buzz(7);
    }
  }

  /** The thumb rests: up goes the ball, as soon as it may. */
  private throwUp() {
    if (this.idle.waits && this.idle.serving(this.match) && this.match.toss(0)) {
      this.idle.waits = false;
      this.buzz(6);
    }
  }

  // ---- saying something without words --------------------------------------------------------------------------------

  /** In the lessons only where it is taught, and there also for whoever has switched it off. */
  private get chatty() {
    return this.ui.get().mode === 'lesson' ? !!this.lesson?.step.says && this.lesson.praise <= 0 : this.saved.settings.chat;
  }
  /** The ball rests and nobody waits for this player: a swipe is free for something else than a shot. */
  private get resting(): boolean {
    return this.open && this.idle.resting(this.match);
  }
  /** Something may be said: no menu, no pause, and it is not switched off. */
  private get open(): boolean {
    const u = this.ui.get();
    return !this.still && u.screen === 'play' && !u.panel && this.chatty;
  }
  /** The ball is in play. */
  private get rallying(): boolean {
    return this.match.phase === 'rally' && this.match.goneT < 0;
  }
  /** There is time to choose a face or a phrase: also before this player's own serve. */
  private get talking() {
    const m = this.match;
    return (
      this.resting || (!this.still && !this.ui.get().panel && this.ui.get().screen === 'play' && m.phase === 'serve' && m.tossT === null)
    );
  }

  /** From a swipe while the ball rests, or a tap on what is on offer. */
  emote(what: number, swiped = false) {
    const e = EMOTES.get(what),
      u = this.ui.get();
    if (!e || this.rallying || this.show || u.mode === 'demo' || !this.chatty || this.t - this.saidAt < 0.5) return;
    this.saidAt = this.t;
    if (u.tray) this.tray(false);
    if (!swiped) this.keep(what, e.kind === 'word');
    if (e.kind === 'move' && this.saved.seen.trick < 12) {
      this.saved.seen.trick += 4;
      this.save();
    }
    this.perform(0, what);
    this.buzz(what === TRICK ? [8, 740, 12] : 8);
    if (u.mode === 'friend') this.club?.emote(what);
    else if (this.match.phase !== 'relay') {
      const a = answer(what, Math.random());
      if (a !== null)
        this.later(450 + Math.random() * 350, () => {
          if (this.talking || this.lesson) this.perform(1, a);
        });
    }
    if (this.lesson?.said(what, swiped)) this.praise();
    else if (this.lesson) this.showLesson();
  }
  /** Everything there is to say, over the lower part of the screen. The computer waits a little with its serve, a person does not. */
  tray(open: boolean) {
    const u = this.ui.get();
    if (open === u.tray || (open && !this.talking)) return;
    this.sound.click(open ? 'soft' : 'no');
    this.trayAt = this.t;
    this.ui.set({ tray: open });
  }
  /** What was chosen in the tray lies ready next time. It takes the place of whatever was used longest ago; the others stay where they are. */
  private keep(what: number, words: boolean) {
    if (words) return;
    const pins = this.saved.pins;
    if (!pins.includes(what)) {
      const old = pins.reduce((a, b) => (this.lately.indexOf(b) < this.lately.indexOf(a) ? b : a), pins[pins.length - 1]!);
      pins[pins.indexOf(old)] = what;
      this.save();
    }
    this.lately = [...this.lately.filter(n => n !== what), what];
  }
  /** The picture of a sticker or a move: of this player, or of whoever stands on that side. */
  sticker(n: number, side: Side | null = null): string {
    const e = EMOTES.get(n),
      look = side === null ? this.hero() : this.world.cast[side]?.look;
    return e?.pose && look ? this.world.sticker(look, n, e.pose) : '';
  }
  stickerReady(n: number) {
    return this.world.hasSticker(this.hero(), n);
  }
  /** Resolves when stickers can be drawn quickly. */
  studio(): Promise<unknown> {
    return this.world.readyToDraw(this.hero());
  }
  private paintStickers() {
    this.chores.push(() => {
      void this.studio().then(() => this.paintAll());
      return true;
    });
  }
  private paintAll() {
    const l = [...new Set([...this.saved.pins, ...PINS, ...STICKERS, ...[...EMOTES.keys()].filter(n => EMOTES.get(n)!.kind === 'move')])];
    this.chores.unshift(
      ...l.map(n => () => {
        if (this.stickerReady(n)) return false;
        this.sticker(n);
        return true;
      }),
    );
  }
  /** On the court and above the head. */
  private perform(side: Side, what: number) {
    const e = EMOTES.get(what);
    if (!e) return;
    const who = this.world.cast[side],
      u = this.ui.get();
    if (e.act) who?.play(e.act, e.len ?? 0.9);
    if (e.mood) who?.feel(e.mood, e.kind === 'move' ? e.len : 1.5);
    this.sound.emote(e.kind === 'move' ? e.act! : e.kind);
    if (e.kind !== 'move') {
      const quips: Ui['quips'] = [...u.quips];
      quips[side] = {
        id: this.ids++,
        text: e.text,
        big: e.kind === 'face',
        ...(e.kind === 'sticker' ? { img: this.sticker(what, side) } : {}),
      };
      this.quipT[side] = this.t + 1.9;
      this.ui.set({ quips });
    }
  }
  /** Somebody on another phone has said something. Only while the ball rests: nothing may distract from it. */
  private emoted(from: string, what: number) {
    const u = this.ui.get(),
      i = this.facing.indexOf(from);
    if (!this.saved.settings.chat || i < 0 || from === '') return;
    if (u.mode === 'friend' ? u.screen === 'play' && !this.rallying : u.mode === 'watch' || u.screen === 'lobby')
      this.perform(i as Side, what);
  }
  /** Puts the phrases that fit this moment on offer. */
  private offer(moment: Moment, wait: number) {
    if (!this.chatty) return;
    this.later(wait, () => {
      if (!this.talking) return;
      const seen = this.saved.seen,
        trick = seen.trick < 12 && this.resting && !this.lesson;
      if (trick) seen.trick++;
      this.ui.set({ quick: { words: PHRASES[moment], trick, serve: this.idle.serving(this.match) } });
    });
  }
  /** Once per picture: what was said fades, and nothing is on offer as soon as the ball moves. */
  private hush() {
    const u = this.ui.get();
    if (u.tray && this.t - this.trayAt < 8) for (const b of this.brains) b.linger(0.7);
    if ((u.quick || u.tray) && !this.talking) this.ui.set({ quick: null, tray: false });
    const q = u.quips;
    if (!q[0] && !q[1]) return;
    const play = u.mode !== 'demo' && this.rallying,
      on = ([0, 1] as const).map(s => (q[s] && !play && this.t < this.quipT[s] ? q[s] : null));
    if (on[0] !== q[0] || on[1] !== q[1]) this.ui.set({ quips: [on[0]!, on[1]!] });
  }

  // ------------------------------------------------------------------------------------------------------------------

  /** Did the thumb begin where it hides nothing? If not, a friendly word; the swipe counts all the same. */
  private where() {
    const low = !this.controls.tall || this.controls.moves === 'keys' || this.controls.from >= LOW,
      l = this.lesson;
    if (l) {
      l.low = low;
      return;
    }
    if (low || this.nudged >= 3 || this.saved.seen.zone >= 9 || this.ui.get().zone) return;
    this.nudged++;
    this.saved.seen.zone++;
    this.ui.set({ zone: 'nudge' });
    this.later(2600, () => this.ui.set({ zone: null }));
  }
  private nudged = 0;
  /** What to do with a ball that is not like the others, the first few times one comes. */
  private explain() {
    const inc = this.match.incoming[0],
      seen = this.saved.seen,
      keys = this.controls.moves === 'keys',
      stick = this.controls.moves === 'stick';
    if (!inc || this.lesson || this.ui.get().zone) return;
    if (inc.tall && seen.high < 4) {
      seen.high++;
      this.ui.set({ hint: 'High ball! Stand in the circle and wait for the ring' });
    } else if (inc.tall && inc.deep && seen.snake < 3) {
      seen.snake++;
      this.ui.set({ hint: 'Step into the purple circle, let it drop and draw an S' });
    } else if (!inc.tall && inc.z < 0.9 && seen.short < 4) {
      seen.short++;
      this.ui.set({
        hint: keys
          ? 'Short ball! Hold W to lean in'
          : stick
            ? 'Short ball! Push the stick up to lean in'
            : 'Short ball! Tip the phone forward to lean in',
      });
    }
  }
  private tint(up: boolean, curve: number) {
    return Math.abs(curve) > 0.3 ? SPIN.side : up ? SPIN.top : SPIN.back;
  }

  /** From the lean of the phone to a place on the floor. */
  private steer(dt: number) {
    const { x, y } = this.controls.lean,
      s = this.saved.settings,
      z = COURT.zReady - (y > 0 ? y * 0.5 : y * 1.05);
    if (s.style === 'steer' && this.controls.moves === 'tilt') {
      this.spotX = clamp(this.spotX + x * 4.4 * dt, -COURT.x, COURT.x);
      this.match.move(0, this.spotX, z);
    } else this.match.move(0, x * COURT.x, z);
  }

  // ---- the clock ---------------------------------------------------------------------------------------------------

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const u = this.ui.get();
    if (u.screen !== this.viewed.screen || u.panel !== this.viewed.panel) {
      this.viewed = u;
      this.lively = now;
    }
    const least = restful(u, this.still, (now - this.lively) / 1000, this.t);
    if (!due(now - this.last, least)) return;
    this.thrifty = least > 0;
    // One bad picture is no reason to stop. If all of them fail, the player has to know.
    try {
      this.turn(now);
      this.stumbles = 0;
    } catch (e) {
      slip(e);
      if (++this.stumbles > 30) this.broken();
    }
  };
  private stumbles = 0;
  /** When somebody last touched the screen or another one opened, and what was open then. Menus draw less while nothing happens (rate.ts). */
  private lively = 0;
  private viewed: Pick<Ui, 'screen' | 'panel'> = { screen: 'boot', panel: null };
  private thrifty = false;
  /** Without graphics nobody can play on. Mostly they come back within a second. */
  private dark(lost: boolean) {
    clearTimeout(this.darkFor);
    if (!lost) return;
    this.pause();
    const wait = () => {
      this.darkFor = setTimeout(() => (document.hidden ? wait() : this.broken()), 6000);
    };
    wait();
  }
  private darkFor: ReturnType<typeof setTimeout> | undefined;
  /** The game can't go on. What has been won so far is written down first. */
  broken() {
    try {
      this.still = true;
      if (this.run?.over || this.match.phase === 'over') this.book();
      this.bank();
    } catch (e) {
      slip(e);
    }
    breakdown(
      'Something broke',
      this.refused ? 'Load the game again.' : 'Load the game again. Your level, stars and coins are still there.',
    );
  }
  private turn(now: number) {
    const gap = now - this.last,
      begun = performance.now(),
      dt = clamp(gap / 1000, 0, 0.1);
    this.last = now;
    this.t += dt;
    this.advance(dt, now / 1000);
    // Another size empties the picture, so that comes before it is drawn.
    if (dt > 0 && dt < 0.1 && !this.thrifty) this.pace(dt);
    if (!this.blind) this.paint(dt, now);
    const m = this.meter;
    if (m.on) {
      const r = this.world.stage.gl.info.render;
      m.add(gap, performance.now() - begun, r.calls, r.triangles);
    }
    m.touch?.drawn(performance.now());
  }

  speedTest() {
    this.sound.click();
    this.deeper();
    this.ui.set({ screen: 'speed' });
  }
  /** For the speed test: two computer players in the heaviest clothes, seen as in a match. */
  showpiece(place: PlaceId) {
    this.demo();
    this.world.go(place);
    this.sound.arena(PLACES[place].arena);
    const [me, them] = heavy();
    this.world.setPlayer(0, me!, 1, 'crab');
    this.world.setPlayer(1, them!, 1, 'parrot');
    void stayAwake(true);
  }
  /** Builds at once what is otherwise built bit by bit. Returns how many milliseconds the longest piece took. */
  async buildAll(): Promise<number> {
    let most = 0;
    const all = async () => {
      while (this.chores.length) {
        const t = performance.now();
        this.chores.shift()!();
        most = Math.max(most, performance.now() - t);
        await new Promise(next => setTimeout(next, 20));
      }
    };
    await all();
    await this.studio();
    await all(); // the stickers only join the list once they can be drawn
    return most;
  }

  advance(dt: number, now: number) {
    this.controls.update(dt, now);
    this.tidy(dt);
    this.hush();
    this.announce();
    if (this.club) {
      this.keepUp(dt);
      this.speak(dt);
    }
    if (!this.still) {
      if (this.ui.get().mode !== 'demo' && !this.show) this.steer(dt);
      let d = dt;
      if (this.stop > 0) {
        const s = Math.min(this.stop, d);
        this.stop -= s;
        d -= s;
      }
      if (this.slowFor > 0) {
        this.slowFor -= dt;
        if (this.slowFor <= 0) this.slow = 1;
      }
      this.acc += d * this.slow;
      while (this.acc >= STEP) {
        this.acc -= STEP;
        this.tick();
      }
    }
    this.clock.wall = now;
    this.clock.t = this.match.t + this.acc;
  }
  private tick() {
    const m = this.match;
    this.world.remember(m);
    for (const b of this.brains) b.step();
    if (this.duel) this.duel.step();
    if (this.idle.waits) this.throwUp();
    this.flourish.step();
    this.twice.step();
    m.step();
    for (const e of m.drain()) {
      this.duel?.on(e);
      this.on(e);
    }
    const p = m.players[0];
    if (p.winding && p.charge >= 1 && !this.fullTold) {
      this.fullTold = true;
      this.sound.full();
      this.buzz(14);
    }
    if (this.lesson) this.learn();
  }

  private paint(dt: number, now: number) {
    const m = this.match,
      w = this.world,
      p = m.players[0],
      u = this.ui.get(),
      playing = u.mode !== 'demo',
      over = u.screen === 'result';
    this.direct(dt);
    if (this.sound.music) w.tempo = this.sound.music.bpm / 60;
    w.cue.strength =
      !playing || over
        ? 0
        : this.saved.settings.ring === 'off'
          ? 0
          : this.saved.settings.ring === 'fade'
            ? clamp(1 - m.rally / 14, 0.25, 1)
            : 1;
    w.draw(m, dt, this.acc / STEP, {
      slow: this.still ? 1 : this.stop > 0 ? 0 : this.slow,
      paused: u.panel === 'pause',
      zoom: m.gamePoint !== null && playing ? 0.7 : m.heat,
      lag: p.help.lag,
      beat: this.sound.beat,
      bare: over || u.screen === 'versus' || u.screen === 'locker',
    });
    w.stage.render();
    if (this.pins.size) this.follow();
    const drive = this.run ? (this.run.mult - 1) / 9 : 0,
      tense = m.phase === 'rally' || m.phase === 'relay' ? 0.42 + 0.58 * Math.max(m.heat, drive) : 0.34 + 0.3 * drive;
    this.sound.update(dt, playing && !this.still ? (m.gamePoint !== null ? Math.max(0.62, tense) : tense) : 0.36, !playing || this.still);
    const hold = this.controls.thumb.holding;
    this.ink.slow = this.flourish.drawing;
    this.ink.draw(now, this.controls, hold && p.winding ? hold : null, p.charge);
  }

  /** Lowers the resolution when the phone cannot keep up, and raises it again when it easily can. */
  private pace(dt: number) {
    if (this.saved.settings.picture !== 'auto' || this.blind) return;
    if (dt > 1 / 48) this.slowFrames++;
    else {
      this.slowFrames = Math.max(0, this.slowFrames - 0.6);
      this.fastFrames++;
    }
    if (this.slowFrames > 26 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality - 0.12);
      this.slowFrames = this.fastFrames = 0;
      this.resize();
    } else if (this.fastFrames > 1500 && this.quality < 1) {
      this.quality = Math.min(1, this.quality + 0.06);
      this.fastFrames = 0;
      this.resize();
    }
  }

  /** Where the camera wants to be on this screen. */
  private direct(dt: number) {
    const u = this.ui.get(),
      w = this.want,
      t = this.t;
    const to = (k: number, pos: P3, look: P3, fov: number) => {
      w.k = k;
      w.pos = pos;
      w.look = look;
      w.fov = fov;
    };
    // Upright: who it is about in the upper half, the buttons below, where the thumb is.
    if (this.controls.tall && u.screen !== 'play' && u.screen !== 'grip' && u.screen !== 'watch' && u.screen !== 'speed') {
      if (u.screen === 'versus') to(1, [0.12, 1.55, 0.95], [0, 0.4, -1.95], 52);
      else if (u.screen === 'locker') this.mirror(to);
      else if (u.screen === 'result') {
        const s = u.result && !u.result.won ? 1 : 0,
          p = this.world.playerAt(s as Side),
          f = s ? -1 : 1;
        to(1, [p.x + 0.2 * f, 1.55, p.z - 2.9 * f], [p.x, 0.4, p.z], 52);
      } else if (u.screen === 'lobby' || u.screen === 'online')
        to(1, [1.3 + Math.sin(t * 0.13) * 0.45, 2.3 + Math.sin(t * 0.09) * 0.15, 5.75], [0.1, -0.5, 0], 56);
      else to(1, [Math.sin(t * 0.11) * 0.7, 5.6 + Math.sin(t * 0.07) * 0.2, 5.5], [0, 0.5, 0.35], 56);
    } else if (u.screen === 'boot' || u.screen === 'title' || u.screen === 'lobby' || u.screen === 'online')
      to(1, [Math.sin(t * 0.11) * 0.8 - 0.35, 2.55 + Math.sin(t * 0.07) * 0.15, 4.35], [-1.35, 0.78, -0.35], 42);
    else if (u.screen === 'tour') to(1, [Math.sin(t * 0.09) * 0.7, 4.6, 5.2], [0, 0.6, -0.6], 44);
    else if (u.screen === 'versus') to(1, [0.3, 1.42, 0.02], [-0.74, 0.92, -1.95], 39);
    else if (u.screen === 'locker') this.mirror(to);
    else if (u.screen === 'result') {
      const s = u.result && !u.result.won ? 1 : 0,
        p = this.world.playerAt(s as Side),
        f = s ? -1 : 1;
      to(1, [p.x + 0.35 * f, 1.42, p.z - 1.95 * f], [p.x + 0.72 * f, 0.94, p.z], 41);
    } else to(0, w.pos, w.look, 44);
    const c = this.cam,
      e = this.cut ? 1 : 1 - Math.exp(-dt * 4.2);
    this.cut = false;
    c.k = Math.abs(w.k - c.k) < 0.002 ? w.k : lerp(c.k, w.k, e);
    for (const i of [0, 1, 2] as const) {
      c.pos[i] = lerp(c.pos[i], w.pos[i], e);
      c.look[i] = lerp(c.look[i], w.look[i], e);
    }
    c.fov = lerp(c.fov, w.fov, e);
    this.world.shot(c.k, c.pos, c.look, c.fov);
  }
  /** The locker: the player in the part of the picture that the shelf leaves free, as near as its page needs. The numbers are those of styles.css. */
  private mirror(to: (k: number, pos: P3, look: P3, fov: number) => void) {
    const { width: w, height: h, tall } = this.controls,
      p = this.world.playerAt(0),
      [y, size, wide] = (this.page && NEAR[this.page]) || [0.7, 1.72, 1.3],
      u = Math.min((0.0106 * w) / h, 0.006);
    const top = tall ? 17 * u : 0.05,
      low = (tall ? 1 - Math.min(112 * u, 0.58) : 0.95) - 17 * u,
      high = Math.max(size / (low - top), tall ? 0 : wide / Math.max(0.3, w / h - 1.04)),
      fov = 46;
    const x = p.x + (this.page === 'pet' && !tall ? 0.24 * this.hand : 0); // the wide picture has room for both of them
    to(
      1,
      [x, 1.1, p.z + high / 2 / Math.tan((fov * Math.PI) / 360)],
      [x - (tall ? 0 : 0.52 * high), y - (0.5 - (top + low) / 2) * high, p.z],
      fov,
    );
  }
  private page: Part | null = null;

  // ---- what happens ------------------------------------------------------------------------------------------------

  private banner(text: string, sub: string, tone: Tone, big = false) {
    this.ui.set({ banner: { id: this.ids++, text, tone, big, ...(sub ? { sub } : {}) } });
  }
  private say(x: number, y: number, z: number, text: string, tone: Tone, sub = '', big = false) {
    const p = this.world.stage.screen(x, y, z),
      { width, height, tall } = this.controls,
      half = Math.max(70, big ? ((Math.max(...text.split('\n').map(l => l.length)) * 3.2 + 2.5) * (tall ? width : height)) / 100 : 0);
    this.ui.set({
      call: { id: this.ids++, x: clamp(p.x, half, width - half), y: clamp(p.y, 60, height - 40), text, tone, big, ...(sub ? { sub } : {}) },
    });
  }

  private on(e: GameEvent) {
    const m = this.match,
      u = this.ui.get();
    this.world.on(e, m);
    this.sound.on(e, m);
    if (u.mode === 'demo') return;
    if (this.show) return this.tell(e);
    if (e.type === 'point') this.chirp(e);
    const n = this.stats,
      tale = this.run?.on(e);
    if (tale) this.count(tale);
    if (e.type === 'hit' && e.side === 0) this.bonus = 0;
    if (u.mode !== 'lesson') this.earn(this.me.on(e));
    switch (e.type) {
      case 'ready':
        this.ui.set({
          server: e.server,
          rally: 0,
          point: m.gamePoint,
          ...(u.quick ? { quick: { ...u.quick, serve: e.server === 0 } } : {}),
        });
        if (this.run && !this.saved.learned && this.saved.played === 0 && this.hinted < 2) {
          this.hinted++;
          this.ui.set({
            hint:
              this.controls.moves === 'keys'
                ? 'Run with A and D. Drag the mouse up when the ring closes'
                : 'Turn the phone to run. Swipe up when the ring closes',
          });
        } else if (e.server === 0 && this.hinted < 2 && !this.lesson) {
          this.hinted++;
          this.ui.set({ hint: 'Your serve. Just swipe up, or hold to throw the ball first' });
        } else if (
          e.server === 1 &&
          this.hinted < 2 &&
          !this.lesson &&
          this.saved.seen.turn < 3 &&
          this.saved.played + Object.keys(this.saved.stars).length > 1
        ) {
          this.hinted = 2;
          this.saved.seen.turn++;
          this.ui.set({ hint: 'Want to show off? Draw a circle while the ring closes' });
        } else this.ui.set({ hint: null });
        if (
          this.saved.settings.chat &&
          m.score[0] + m.score[1] === 0 &&
          !this.run &&
          (u.mode === 'friend' || Object.keys(this.saved.stars).length > 0)
        ) {
          this.idle.begin(m.t);
          this.offer('start', 300);
        }
        if (m.gamePoint !== null)
          this.banner('Match point', m.gamePoint === 0 ? 'One more point!' : 'Hang in there!', m.gamePoint === 0 ? 'gold' : 'red');
        break;
      case 'hit': {
        const smash = smashes(e.shot),
          style = isStyle(e.shot),
          clean = e.grade === 'perfect' || e.grade === 'good';
        if ((smash || style) && clean && !this.saved.settings.calm && !this.duel) this.stop = smash ? 0.05 + 0.045 * e.charge : 0.045;
        n.longest = Math.max(n.longest, e.rally);
        this.ui.set({ rally: e.rally, ...(this.run && e.side === 1 ? {} : { hint: null }) });
        if (e.side === 1 && e.shot !== 'serve') this.explain();
        if (e.side !== 0) {
          if (smash || (style && clean)) this.buzz(16);
          break;
        }
        if (e.shot !== 'serve') {
          n.hits++;
          if (e.grade === 'perfect') n.perfect++;
          n.off.push(Math.abs(e.e));
          if (!style) this.delay.note(e.e);
        }
        n.fastest = Math.max(n.fastest, e.speed);
        if (smash && clean) n.smashes++;
        this.buzz(
          smash
            ? [22, 18, 38]
            : style && clean
              ? [12, 22, 12, 22, 30]
              : e.shot === 'power'
                ? 26
                : e.grade === 'perfect'
                  ? 17
                  : clean
                    ? 11
                    : 8,
        );
        // Beside the player, never a banner: the table has to stay free while the ball is in play.
        const [text, tone] = GRADES[e.grade],
          p = m.players[0],
          out = e.x >= p.x ? 1 : -1;
        if (smash && clean && !style) this.say(p.x + out * 1.02, 1.05, p.z - 0.05, 'Smash!', 'gold', `${kmh(e.speed)} km/h`, true);
        else if (style && clean)
          this.say(
            p.x + out * 1.02,
            1.05,
            p.z - 0.05,
            e.shot === 'snake' ? 'Snake!' : e.shot === 'jump' ? 'Jump\nsmash!' : 'Around\nthe world!',
            'violet',
            text,
            true,
          );
        else this.say(p.x + out * 0.8, 1.05, p.z - 0.05, text, tone, e.shot === 'serve' ? '' : (SHOTS[e.shot] ?? ''));
        break;
      }
      case 'refined':
        if (e.side === 0 && e.shot !== e.was && u.call) this.ui.set({ call: { ...u.call, sub: SHOTS[e.shot] ?? '' } });
        break;
      case 'whiff':
        if (e.side === 0) {
          this.missed = e.why;
          const p = m.players[0];
          this.oops(e.why, !!e.dizzy);
          if (e.why !== 'reach') {
            const sw = p.swing;
            if (sw && Math.abs(sw.e) < 0.26 && !isStyle(sw.stroke.kind)) this.delay.note(sw.e);
          }
        }
        break;
      case 'bonk':
        if (this.lesson) this.say(e.x, e.y + 0.5, e.z, 'Bonk!', 'gold', '', true);
        if (e.side === 0) this.buzz([45, 30, 20, 60, 12, 60, 12]);
        if (!this.saved.settings.calm && !this.duel) this.stop = 0.07;
        break;
      case 'let':
        this.banner('Let', 'That touched the net. Once more', 'white');
        break;
      case 'enter':
        if (this.run) this.enter();
        break;
      // The low ball was on the floor before the drawing was finished.
      case 'point':
        if (this.flourish.drawing && e.winner === 1 && e.by) {
          this.missed = 'late';
          this.oops('late');
        }
        this.point(e);
        break;
      case 'over':
        if (u.mode === 'friend') this.club?.over(e.score);
        this.slow = 0.35;
        this.slowFor = 1.3;
        this.sound.wind(false);
        this.offer(e.winner ? 'defeat' : 'victory', 400);
        this.book();
        this.later(2600, () => this.finish());
        break;
      default:
        break;
    }
    if (this.lesson?.on(e, m)) this.praise();
  }

  /** The pets have something to say about a point, mine louder than the one over there. */
  private chirp(e: Extract<GameEvent, { type: 'point' }>) {
    const won = e.winner === 0,
      mine = this.pet,
      them = this.world.pets[1];
    if (mine) this.sound.pet(mine, won ? 'joy' : 'sad', won ? 0.75 : 0.5);
    else if (them) this.sound.pet(them.id, won ? 'sad' : 'joy', 0.35);
  }
  /** Why the last swing met nothing, or null if there was none for this ball. */
  private missed: 'early' | 'late' | 'reach' | null = null;

  private point(e: Extract<GameEvent, { type: 'point' }>) {
    if (this.run && e.winner === 1)
      this.notes.lost.push(
        `${e.why === 'out' || e.why === 'net' || e.why === 'short' || e.why === 'bonk' ? e.why : (this.missed ?? 'idle')} ${e.rally}`,
      );
    const miss = this.missed;
    this.missed = null;
    const u = this.ui.get(),
      won = e.winner === 0,
      own = e.why !== 'winner' && e.why !== 'ace';
    this.ui.set({ score: e.score, point: null });
    this.idle.rest(this.match);
    if (this.match.phase !== 'over' && !(this.run && this.run.balls <= 0))
      this.offer(this.run && won ? 'next' : e.rally >= 12 ? 'long' : won ? 'won' : own ? 'fault' : 'lost', this.run && won ? 250 : 350);
    this.learnLag();
    if (u.mode === 'friend') this.club?.scored(e.score);
    if (u.mode === 'lesson') return;
    if (this.run) {
      if (won) return this.beat(e);
      const left = this.run.balls;
      this.buzz([30, 40, 30]);
      const [t] = LAST_WORDS[e.why];
      if (left <= 0) {
        this.controls.playing = false;
        this.brains = [];
        this.banner('Game over', '', 'orange', true);
        const last = this.run.used || !this.ads.ready() || !(this.trying || worth(this.run.score, this.run.goal, this.run.beaten));
        if (last) this.book();
        this.later(1500, () => {
          if (last) return this.finish();
          this.notes.second = 'no';
          this.still = true;
          this.ui.set({ panel: 'second' });
        });
      } else this.banner(t || `Point for ${this.rival.short}`, left === 1 ? 'One ball left' : `${left} balls left`, 'orange');
      return;
    }
    if (this.match.phase === 'over') {
      this.banner(won ? 'You win!' : `${this.rival.short} wins`, `${e.score[0]} : ${e.score[1]}`, won ? 'gold' : 'blue', true);
      return;
    }
    if (won) {
      const good =
        e.why === 'ace'
          ? 'Ace!'
          : e.by === 'smash'
            ? 'What a smash!'
            : e.why === 'bonk'
              ? 'Bonk!'
              : e.by === 'turnaround'
                ? 'Around the world!'
                : e.by === 'snake'
                  ? 'What a snake!'
                  : e.by === 'jump'
                    ? 'Jump smash!'
                    : e.rally >= 15
                      ? 'What a rally!'
                      : e.why === 'winner'
                        ? 'Great shot!'
                        : 'Point!';
      this.banner(
        good,
        e.why === 'bonk'
          ? `${this.rival.short} showed off too early`
          : this.bonus
            ? `+${this.bonus} style points`
            : e.rally >= 5
              ? `${e.rally} shots`
              : '',
        'gold',
        e.rally >= 15,
      );
      this.buzz([14, 30, 14]);
    } else {
      const [t, sub] = LAST_WORDS[e.why];
      this.banner(
        t || `Point for ${this.rival.short}`,
        e.why === 'winner' && smashes(e.by) ? 'Keep the ball lower next time' : e.why === 'missed' ? MISSED[miss ?? 'idle'] : sub,
        'blue',
      );
      this.buzz(34);
    }
  }

  private learnLag() {
    this.match.players[0].help.lag = this.saved.lag = this.delay.learn();
  }

  /** One more ball? Only ever asked when there is an advert to watch for it. */
  async second(yes: boolean) {
    if (this.ui.get().panel !== 'second') return;
    this.sound.click(yes ? 'yes' : 'no');
    if (!yes) {
      this.ui.set({ panel: null });
      if (this.run) this.finish();
      return;
    }
    this.ui.set({ panel: 'advert' });
    const ads = this.run ? this.ads : PRETEND,
      seen = await Promise.race([
        ads.show(),
        new Promise<boolean>(ok => {
          this.shut = () => ok(false);
        }),
      ]);
    if (this.ui.get().panel !== 'advert') return;
    this.ui.set({ panel: null });
    if (!this.run) return; // it was only a look at it, from the title
    if (!seen || !this.run.second()) return this.finish();
    this.notes.second = 'yes';
    this.brains = [this.meet(this.stop1!)];
    this.ui.set({ screen: 'grip', centring: false, banner: null, run: this.view() });
    this.grip(() => this.banner('Last ball!', 'You keep your score', 'gold'));
  }

  closeAd() {
    this.shut();
  }
  /** Shows the offer and the pretend advert without playing for it. */
  tryAd() {
    this.sound.click();
    this.ui.set({ panel: 'second' });
  }

  private note(end: Entry['end']) {
    const r = this.run!,
      n = this.stats,
      b = this.boss;
    this.journal.add({
      from: Math.round(this.notes.from),
      till: Math.round(Date.now() / 1000),
      rules: b.rules.id,
      level: this.runLevel,
      mood: b.mood,
      form: Math.round(b.form * 10) / 10,
      goal: r.goal,
      score: r.score,
      beaten: r.beaten,
      returns: r.returns,
      streak: r.longest,
      mult: r.best,
      secs: Math.round(this.match.t),
      hits: n.hits,
      perfect: n.perfect,
      push: this.notes.push,
      falls: this.notes.falls,
      lost: this.notes.lost,
      end,
      second: this.notes.second,
    });
  }

  /** Files the run and says what was new about it. */
  private file(): RunResult {
    this.note('over');
    const r = this.run!,
      l = this.runLevel,
      was = this.saved.runs[l],
      one = { score: r.score, returns: r.returns, streak: r.longest, mult: r.best, beaten: r.beaten },
      old = was ?? { score: 0, returns: 0, streak: 0, mult: 1, beaten: 0 },
      better = (k: keyof Best) => !!was && one[k] > old[k];
    const best: Best = {
      score: Math.max(old.score, one.score),
      returns: Math.max(old.returns, one.returns),
      streak: Math.max(old.streak, one.streak),
      mult: Math.max(old.mult, one.mult),
      beaten: Math.max(old.beaten, one.beaten),
    };
    this.saved.runs[l] = best;
    this.saved.played++;
    this.saved.best = Math.max(this.saved.best, r.returns);
    return {
      ...one,
      before: old.score,
      record: r.score > old.score,
      place: PLACES[this.road.stop(r.beaten + 1).place].name,
      best,
      level: l,
      news: { returns: better('returns'), streak: better('streak'), mult: better('mult'), beaten: better('beaten') },
    };
  }

  /** What the match or run that is just over has brought. Empty while it is going on. */
  private booked: Pick<Result, 'run' | 'haul' | 'won' | 'mode' | 'stars' | 'newStars' | 'unlocked' | 'racket'> | null = null;
  /** Writes it down, once, in the moment it is over. The card comes a little later, and a pause, another app or the phone itself may get in between. */
  private book() {
    if (this.booked) return this.booked;
    const u = this.ui.get(),
      m = this.match,
      won = m.score[0] > m.score[1],
      mode = u.mode === 'demo' || u.mode === 'watch' ? 'match' : u.mode,
      told = this.news.length;
    let stars = 0,
      newStars = false,
      unlocked: Rival | null = null,
      racket: Rival | null = null;
    const run = mode === 'rally' && this.run ? this.file() : null;
    if (mode === 'match' && won) {
      stars = starsFor(m.score[1]);
      const had = this.saved.stars[this.rival.id] ?? 0,
        i = RIVALS.findIndex(r => r.id === this.rival.id);
      if (!had) {
        unlocked = RIVALS[i + 1] ?? null;
        racket = this.rival;
      }
      newStars = stars > had;
      this.saved.stars[this.rival.id] = Math.max(had, stars);
      if (this.rival.id === 'grand') this.entitled('stars', had, stars);
    }
    if (mode !== 'lesson') this.earn(this.me.finish({ won: mode !== 'rally' && won, tour: mode === 'match', sweep: m.score[1] === 0 }));
    this.news.length = told; // the card tells the rest
    this.booked = {
      run,
      haul: mode === 'lesson' ? null : this.me.haul(),
      won: (mode !== 'match' && mode !== 'friend') || won,
      mode,
      stars,
      newStars,
      unlocked,
      racket,
    };
    this.save();
    return this.booked;
  }

  private finish() {
    this.learnLag();
    const b = this.book(),
      { run, haul, mode, stars } = b,
      n = this.stats,
      m = this.match,
      won = m.score[0] > m.score[1];
    this.clear();
    this.controls.playing = false;
    void stayAwake(false);
    this.news.length = 0;
    if (run) this.still = false;
    const off = n.off.length ? n.off.reduce((a, b) => a + b, 0) / n.off.length : 0;
    // In a lobby everybody comes back to it: there it says who won and who is next.
    const lobby = mode === 'friend' && this.club?.kind === 'lobby';
    const result: Result = {
      ...b,
      flair: this.flair,
      score: [m.score[0], m.score[1]],
      perfect: n.perfect,
      hits: n.hits,
      longest: n.longest,
      smashes: n.smashes,
      fastest: kmh(n.fastest),
      timing: Math.round(off * 1000),
      titles: [...this.titles],
    };
    if (run) {
      if (run.record) this.world.joy(0, 99);
      else this.world.cast[0]!.play('pump', 99);
      this.world.cast[0]!.feel('happy', 99);
      if (run.record) {
        this.world.confetti();
        this.sound.cheer(1);
      }
    }
    if (haul && (haul.to.n > haul.from.n || this.titles.length)) {
      this.later(900, () => this.sound.level());
      this.club?.wears();
    } else if (haul?.goals.length) this.later(900, () => this.sound.goal());
    if (lobby) {
      this.save();
      return this.home(result);
    }
    // Whatever they said or danced at the end: on the result card one of them is glad and the other one is not.
    if (mode === 'match' || mode === 'friend') {
      const w: Side = won ? 0 : 1,
        l: Side = won ? 1 : 0;
      this.world.joy(w, 99);
      this.world.cast[l]?.play('sulk', 99);
      this.world.cast[l]?.feel('sad', 99);
    }
    this.save();
    this.ui.set({
      screen: 'result',
      zone: null,
      note: null,
      quick: null,
      tray: false,
      quips: [null, null],
      result,
      banner: null,
      call: null,
      hint: null,
      wait: null,
      earned: null,
    });
    if (stars) for (let i = 0; i < stars; i++) this.later(500 + i * 380, () => this.sound.star(i));
  }

  // ---- playing online ----------------------------------------------------------------------------------------------

  /** The duel, while a match against somebody else is on the screen. */
  private get duel() {
    return this.ui.get().mode === 'friend' ? (this.club?.duel ?? null) : null;
  }
  /** The same help for both: only how late their swipes arrive is each player's own. */
  private even() {
    return { feet: FEET.some, ease: HELP.normal.ease, lag: this.saved.lag, style: true };
  }
  private opponent(name: string, code: string, purple = false): Rival {
    const o = read(code).outfit,
      id = `friend:${name}:${write(o)}${purple ? '!' : ''}`;
    let f = this.friends.get(id);
    if (!f) {
      if (this.friends.size > 60) this.friends.clear();
      f = {
        ...RIVALS[0]!,
        id,
        name,
        short: name,
        job: '',
        says: '',
        tip: '',
        won: 'Good game!',
        lost: 'Good game!',
        color: '#8b4fe0',
        look: look(o, purple),
      };
      this.friends.set(id, f);
    }
    return f;
  }

  /** The choice between a lobby and somebody unknown. */
  toOnline() {
    this.sound.click(this.club ? 'no' : 'yes');
    this.deeper();
    this.part();
    if (this.ui.get().mode !== 'demo') this.demo();
    this.ui.set({ screen: 'online', panel: null });
  }
  /** Opens a lobby, or goes into the one of a friend. */
  enterLobby(code: string | null = null) {
    this.sound.click();
    this.join('lobby', code);
  }
  findAnybody() {
    if (!STRANGERS) return;
    this.sound.click();
    this.join('random', null);
  }
  private join(kind: 'lobby' | 'random', code: string | null) {
    this.part();
    const c: Club = (this.club = new Club(
      kind,
      code,
      this.saved.name,
      () => this.card,
      {
        start: o => this.startOnline(o),
        held: why => this.heldUp(why),
        news: () => {
          if (this.club === c) {
            this.ui.set({ club: c.now });
            this.greet();
            this.fans();
            this.lounge();
          }
        },
        said: l => {
          if (this.words.length > 2) this.words.shift();
          this.words.push(l);
        },
        thrown: (from, what) => this.land(from, what),
        seen: (by, m) => {
          const s = this.show;
          if (!s || s.go < 0 || document.hidden) return;
          const was = s.m.phase;
          s.hear(by, m);
          if (s.m.phase === 'over' && was !== 'over') this.overAt = this.t;
        },
        swapped: (foe, was) => {
          if (this.club === c) this.swapped(foe?.name ?? null, was);
        },
        finish: s => {
          if (this.ui.get().mode !== 'friend') return;
          this.match.score[0] = s[0];
          this.match.score[1] = s[1];
          c.over(s);
          this.finish();
        },
        emoted: (from, what) => this.emoted(from, what),
        nofriend: () => this.ui.set({ met: { text: "That didn't work. Each of you can have up to 50 friends", ok: false } }),
      },
      () => (this.saved.pals ? this.saved.desk : ''),
    ));
    if (c.code) this.address(c.code);
    this.seat = false;
    this.danced = -1;
    this.lounged = '';
    this.ui.set({ screen: 'lobby', club: c.now });
  }
  /** Everybody meets in the lobby again. */
  private home(result: Result | null = null) {
    this.club?.wears();
    this.demo();
    this.ui.set({ screen: 'lobby', result });
    this.lounge();
  }
  furnish(o: { title?: string; arena?: string }) {
    this.sound.click('soft');
    this.club?.furnish(o);
  }
  /** Where the next match of a lobby is played: where its host wants it, or somewhere else every time. The same place on all phones. */
  private place(r: RoomView): PlaceId {
    if (Object.hasOwn(PLACES, r.arena)) return r.arena as PlaceId;
    const all = Object.keys(PLACES) as PlaceId[];
    return all[((r.pair + (r.last?.n ?? 0)) * 2) % all.length]!;
  }
  /** Behind the lobby, and behind the card of a random opponent: the arena, and on the court the two who play next. Whoever has just won is celebrated first. */
  private lounge() {
    const c = this.club,
      r = c?.room;
    if (!c || !r || (c.kind === 'random' && !c.foe) || this.ui.get().screen !== 'lobby' || this.ui.get().mode !== 'demo') return;
    const at = this.place(r),
      mine = r.people.length > 1 && r.people[1]!.id === c.now.you,
      [a, b] = mine ? [r.people[1], r.people[0]] : r.people,
      dark = later(a, b),
      is = `${at} ${dark} ${a?.id}${a?.look}${a?.hand} ${b?.id}${b?.look}${b?.hand}`;
    this.facing = [a?.id ?? '', b?.id ?? ''];
    if (is !== this.lounged) {
      this.lounged = is;
      this.world.go(at);
      this.sound.arena(PLACES[at].arena);
      const me = a?.id === c.now.you;
      this.world.setPlayer(
        0,
        look(me ? this.outfit : read(a?.look ?? '').outfit, !!a && a.id === dark),
        me ? this.hand : (a?.hand ?? 1),
        petOf(me ? this.outfit : read(a?.look ?? '').outfit),
      );
      if (b) this.world.setPlayer(1, this.opponent(b.name, b.look, b.id === dark).look, b.hand, petOf(read(b.look).outfit));
    }
    const l = r.last,
      n = l?.n ?? 0;
    if (this.danced < 0) this.danced = n;
    if (n === this.danced || !l) return;
    this.danced = n;
    const side = a?.id === l.won ? 0 : b?.id === l.won ? 1 : -1;
    if (side < 0) return;
    const w = this.world.cast[side as Side],
      o = this.world.cast[side ? 0 : 1];
    this.still = true;
    if (w) this.world.joy(side as Side, PARTY);
    o?.play('wave', 2.4);
    o?.feel('happy', 2.6);
    this.world.confetti();
    this.sound.cheer(0.7);
    this.later(PARTY * 1000, () => {
      if (this.ui.get().mode === 'demo') this.still = false;
    });
  }
  /** The code stays in the address, so that a reload leads back into the lobby. */
  private address(code: string | null) {
    const u = new URL(location.href);
    if (code) u.searchParams.set('with', code);
    else u.searchParams.delete('with');
    history.replaceState(history.state, '', u);
  }
  /** Leaves for good: the place in the line is free. */
  private part() {
    if (!this.club) return;
    this.pals.withdraw();
    this.greeted.clear();
    this.club.leave();
    this.club = null;
    this.address(null);
    this.ui.set({ club: null, wait: null, met: null });
    this.fans();
  }
  another() {
    this.sound.click();
    this.demo();
    this.ui.set({ screen: 'lobby' });
    this.club?.another();
  }
  /** Back to the others, after a match or while waiting for its beginning. The place in the line stays. */
  toLobby() {
    this.sound.click();
    this.club?.duel?.hold('lobby');
    this.club?.willing(false);
    this.home();
  }
  rename(name: string) {
    this.saved.name = name.trim().slice(0, 14);
    this.save();
    this.club?.rename(this.saved.name);
  }
  chat(what: number | string) {
    this.club?.chat(what);
  }
  /** A sticker in the chat of the lobby, drawn as the one who sent it. */
  drawn(n: number, outfit: string): string {
    const e = EMOTES.get(n);
    return e?.kind === 'sticker' ? this.world.sticker(look(read(outfit).outfit), n, e.pose!) : '';
  }
  async invite(): Promise<'shared' | 'copied' | 'no'> {
    const url = this.club?.now.link;
    if (!url) return 'no';
    this.sound.click();
    if (navigator.share && matchMedia('(pointer: coarse)').matches)
      try {
        await navigator.share({ title: 'Paddle Champs', text: "Fancy some table tennis on our phones? I'm waiting here:", url });
        return 'shared';
      } catch (e) {
        if ((e as Error).name === 'AbortError') return 'no';
      }
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'no';
    }
  }

  // ---- friends -----------------------------------------------------------------------------------------------------

  /** The line to this player's desk at the meeting place. Nobody has one before they have a friend. */
  readonly pals = new Pals({
    card: () => this.calling,
    news: () => this.ui.set({ pals: this.pals.now }),
    alone: () => {
      this.saved.pals = false;
      this.saved.desk = '';
      this.save();
      this.forgotten?.();
    },
  });
  private forgotten: (() => void) | null = null;
  /** Takes everything about this player off the meeting place. False if it can't be reached. */
  async forget(): Promise<boolean> {
    if (!this.saved.pals) return true;
    if (!this.pals.now.up) return false;
    this.pals.withdraw();
    this.pals.forget();
    return new Promise(done => {
      const late = setTimeout(() => {
        this.forgotten = null;
        done(false);
      }, 10000);
      this.forgotten = () => {
        clearTimeout(late);
        this.forgotten = null;
        done(true);
      };
    });
  }
  /** Everything from the beginning. Friends would keep somebody on their lists who is no longer there, so that goes first. */
  async startOver(): Promise<boolean> {
    if (!(await this.forget())) return false;
    this.part();
    this.unsaved = false;
    Object.assign(this.saved, wipe());
    this.me.me = this.saved.me;
    location.reload();
    return true;
  }
  /** What friends get to see: name, clothes, level and the best runs. */
  get calling(): Card {
    return { name: this.saved.name || nick(seat()), look: this.card.look, best: this.saved.runs };
  }
  /** Nothing is being played: now somebody may ask for something. */
  private get free() {
    const s = this.ui.get().screen;
    return s !== 'boot' && s !== 'play' && s !== 'grip' && s !== 'versus' && s !== 'watch';
  }
  /** Who has become a friend in this lobby, so that it is told once. */
  private greeted = new Set<string>();
  private greet() {
    const c = this.club,
      r = c?.room;
    if (!c || !r) return;
    for (const id of [...r.asks, ...r.asked]) this.greeted.delete(id);
    for (const id of r.pals) {
      const p = r.people.find(x => x.id === id);
      if (!p?.desk || this.greeted.has(id)) continue;
      this.greeted.add(id);
      const list = this.pals.now.list,
        known = this.saved.pals && (!list || list.some(f => f.id === p.desk));
      if (!this.saved.pals) {
        this.saved.pals = true;
        this.save();
        this.pals.open(this.saved.desk);
      } else this.pals.look();
      if (!known) {
        this.sound.goal();
        this.ui.set({ met: { text: `You and ${p.name} are friends now`, ok: true } });
      }
    }
  }
  /** Asks somebody in the lobby to be friends, or says yes to them. */
  befriend(who: string) {
    if (!this.saved.desk) {
      this.saved.desk = secret();
      this.save();
    }
    this.sound.click('soft');
    this.ui.set({ met: null });
    this.club?.befriend(who, this.saved.desk);
  }
  refuse(who: string) {
    this.sound.click('no');
    this.club?.refuse(who);
  }
  /** Asks a friend to come into the lobby, and opens one if there is none. Whoever does not have the game open gets the link. */
  async inviteFriend(id: string) {
    const f = this.pals.now.list?.find(x => x.id === id);
    if (!f) return;
    if (this.club?.kind !== 'lobby') this.enterLobby();
    else this.sound.click();
    const code = this.club?.code;
    if (!code) return;
    this.ui.set({ panel: null });
    if (f.on !== 'off') return this.pals.invite(id, code);
    const how = await this.invite();
    if (how !== 'no' && this.club?.code === code)
      this.ui.set({
        met: { text: how === 'copied' ? `Link copied. Send it to ${f.name}` : `Sent. ${f.name} just has to tap the link`, ok: true },
      });
  }
  /** From the list of friends in a lobby: the link for anybody else. */
  async inviteAll() {
    this.ui.set({ panel: null });
    const how = await this.invite();
    if (how !== 'no')
      this.ui.set({
        met: { text: how === 'copied' ? 'Link copied. Paste it into a message' : 'Sent. They just have to tap the link', ok: true },
      });
  }
  /** Somebody wants to play: into their lobby, from wherever this player is. */
  comeOver(a: AskView) {
    this.pals.answer(a.from, true);
    const u = this.ui.get();
    if (u.screen === 'locker') this.leaveLocker();
    this.under = null;
    this.deeper();
    if (this.ui.get().mode !== 'demo') this.demo();
    this.ui.set({ panel: null, result: null });
    this.enterLobby(a.code);
  }
  notNow(a: AskView) {
    this.sound.click('no');
    this.pals.answer(a.from, false);
  }
  unfriend(id: string) {
    this.sound.click('no');
    this.pals.end(id);
  }

  private beginOnline() {
    const c = this.club;
    if (!c?.foe) return this.toLobby();
    this.clear();
    void stayAwake(true);
    this.world.stage.room(false);
    this.stats = { perfect: 0, hits: 0, longest: 0, smashes: 0, fastest: 0, off: [] };
    this.hinted = this.nudged = 0;
    this.lesson = null;
    this.run = null;
    this.stop1 = null;
    this.brains = [];
    this.world.spot(null);
    this.world.fitting = null;
    this.spotX = 0;
    this.cut = true;
    this.me.begin();
    this.booked = null;
    this.news.length = this.titles.length = 0;
    this.hall(c.room);
    this.facing = [c.now.you, c.foe.id];
    this.quiet();
    this.world.wear(1);
    this.world.you = this.sound.you = 0;
    this.world.arena.score(0, 0);
    this.still = true;
    this.controls.playing = false;
    this.regrip = 0;
    this.why = null;
    this.haltedAt = -1;
    this.match = new Match({ help: [this.even(), {}], hands: [this.hand, 1] });
    this.dress(true);
    this.world.rest();
    this.ui.set({
      screen: 'grip',
      centring: false,
      zone: null,
      mode: 'friend',
      score: [0, 0],
      server: null,
      rally: 0,
      run: null,
      point: null,
      panel: null,
      result: null,
      call: null,
      banner: null,
      hint: null,
      moves: this.controls.moves,
      lesson: null,
      wait: 'grip',
      note: null,
      trip: 0,
      quick: null,
      tray: false,
      quips: [null, null],
      earned: null,
    });
    this.idle.begin();
    this.fans();
    c.willing();
  }
  private hall(r: RoomView | null) {
    const at = r ? this.place(r) : 'hall';
    this.world.go(at);
    this.sound.arena(PLACES[at].arena);
  }
  private worn = '';
  /** Puts both players on the court, the other one with their racket and in their hand. */
  private dress(fresh = false) {
    const c = this.club,
      o = c?.duel?.other,
      [a, b] = c?.room?.people ?? [],
      dark = later(a, b),
      me = look(this.outfit, !!dark && dark === c?.now.you),
      name = c?.foe?.name ?? this.rival.short,
      hand = o?.hand ?? 1,
      r = this.opponent(name, o?.look ?? c?.foe?.look ?? 'hero', !!dark && dark === c?.foe?.id),
      id = r.id + hand,
      rank = read(o?.look ?? '').level,
      plate = idOf(read(o?.look ?? c?.foe?.look ?? '').outfit, 'plate'),
      u = this.ui.get();
    if (rank !== u.rank || plate !== u.plate) this.ui.set({ rank, plate });
    if (fresh || this.world.cast[0]!.look !== me) this.world.setPlayer(0, me, this.hand, this.pet);
    if (!fresh && id === this.worn) return;
    this.worn = id;
    this.rival = r;
    this.world.setPlayer(1, r.look, hand, petOf(read(o?.look ?? c?.foe?.look ?? '').outfit));
    this.world.cast[1]!.play('none', 0);
    this.ui.set({ rival: r });
  }

  /** Both are ready: here we go, from the score on which both agree. */
  private startOnline(o: { n: number; score: [number, number]; server: Side }): Match {
    this.clear();
    this.dress();
    const d = this.club!.duel!,
      m = (this.match = new Match({ first: o.server, to: TO, help: [this.even(), {}], hands: [this.hand, d.other?.hand ?? 1] }));
    m.score[0] = o.score[0];
    m.score[1] = o.score[1];
    this.still = false;
    this.why = null;
    this.acc = 0;
    this.idle.begin();
    this.controls.playing = true;
    this.world.arena.score(o.score[0], o.score[1]);
    this.club!.begun(o.score, o.n);
    this.haltedAt = -1;
    this.buzz(20);
    this.ui.set({
      screen: 'play',
      panel: null,
      wait: null,
      note: null,
      score: o.score,
      server: o.server,
      rally: 0,
      point: m.gamePoint,
      banner: null,
      call: null,
      hint: null,
    });
    this.banner(o.score[0] + o.score[1] ? 'Carry on!' : 'Go!', o.server === 0 ? 'You serve' : `${this.rival.short} serves`, 'white');
    return m;
  }
  /** Everything stands still until both are ready again. If only the line has stuttered, the picture just stops and goes on by itself. */
  private heldUp(why: Why) {
    const u = this.ui.get();
    if (u.mode !== 'friend' || this.match.phase === 'over') return;
    this.clear();
    this.why = why;
    if (u.screen !== 'play' || u.panel || (why !== 'silent' && why !== 'sync')) return this.freeze();
    if (this.haltedAt < 0) this.haltedAt = this.t;
    this.halt();
    this.ui.set({ quick: null, tray: false });
  }
  /** When a short break began. */
  private haltedAt = -1;
  private halt() {
    this.still = true;
    this.controls.playing = false;
    this.sound.wind(false);
    this.match.unwind(0);
    this.ui.set({ call: null, hint: null, banner: null, zone: null });
  }
  private freeze() {
    this.halt();
    this.haltedAt = -1;
    this.regrip = 0;
    this.ui.set({ screen: 'grip', centring: false, note: null, wait: this.reason() });
  }
  /** Whether the other player can be heard at all. */
  private get heard() {
    const d = this.club?.duel;
    return !!d?.other && d.silence < UNHEARD;
  }
  /** What keeps the match from going on. */
  private reason(): Wait {
    const c = this.club,
      d = c?.duel,
      heard = this.heard,
      mine = this.gripping || !d?.mine ? 'grip' : 'them';
    if (!c || !d) return 'grip';
    if (d.gap) return 'version';
    if (!heard && c.state === 'offline') return 'line';
    if (d.away) return d.doing === 'away' || c.foe?.apart ? 'apart' : 'pause';
    if (d.elsewhere && heard && mine === 'them') return 'lobby';
    if (d.other) return heard ? mine : c.foe?.apart ? 'apart' : 'theirline';
    return !c.foe?.here || this.why ? 'theirline' : mine;
  }
  /** The pause button, or the phone was put away. Whoever comes back from another app gets ready at once; a pause that was tapped lasts until "Continue". */
  private holdOnline() {
    const u = this.ui.get();
    if ((u.screen !== 'play' && u.screen !== 'grip') || u.panel === 'pause' || (u.screen === 'play' && this.match.phase === 'over')) return;
    this.club?.duel?.hold(document.hidden ? 'away' : 'pause');
    this.clear();
    this.freeze();
    if (!document.hidden) this.ui.set({ panel: 'pause' });
  }

  /** Once per picture while online: gets this player ready whenever that is what the match waits for. */
  private keepUp(dt: number) {
    const c = this.club!,
      u = this.ui.get(),
      d = c.duel;
    d?.be(u.mode !== 'friend' ? 'lobby' : document.hidden ? 'away' : u.panel ? 'pause' : null);
    if (document.hidden && u.screen === 'grip') return;
    c.beat();
    if (this.show) return this.look();
    // Whoever likes to watch is taken along to the next match, but not while they are writing.
    if (this.seat && u.screen === 'lobby' && !u.panel && c.place > 0 && c.state === 'open' && c.room?.started && !writing())
      return this.watch(true);
    if (u.mode !== 'friend' || !d) return;
    if (u.screen === 'play') {
      const ms = Math.max(10, Math.round(d.trip * 100) * 10);
      if (ms !== u.trip || c.way !== u.way) this.ui.set({ trip: ms, way: c.way });
      // A short break: as soon as they are heard again, play goes on.
      if (this.haltedAt < 0 || d.playing || u.panel) return;
      if (d.away || d.gap || !d.other || this.t - this.haltedAt > SHORT) return this.freeze();
      const note = !this.heard && c.state === 'offline' ? 'No connection. Hang on…' : `Waiting for ${this.rival.short}…`;
      if (note !== u.note && this.t - this.haltedAt > 0.3) this.ui.set({ note });
      if (d.silence < 1.2) d.ready();
      return;
    }
    if (u.screen !== 'grip') return;
    const wait = this.reason();
    if (wait !== u.wait) this.ui.set({ wait });
    if (u.panel || d.gap || !this.heard || d.mine || d.away || d.playing || this.gripping) return;
    if ((this.regrip -= dt) > 0) return;
    this.regrip = 1;
    this.dress();
    this.gripping = true;
    this.controls.thumb.clear();
    this.later(850, () => this.controls.recenter());
    const go = (tries: number) => {
      if (tries > 0 && this.controls.moves === 'tilt' && !this.controls.tilt.ready) return this.later(60, () => go(tries - 1));
      this.gripping = false;
      this.club?.duel?.ready();
    };
    this.later(1350, () => go(15));
  }
  /** Nothing has moved for a while: the line is dialled again and both begin anew, with the score they agree on. */
  reconnect() {
    this.sound.click();
    this.club?.renew();
  }
  /** Somebody else is opposite now, or nobody. */
  private swapped(foe: string | null, was: string | null) {
    if (this.show) {
      if (foe && this.match.phase !== 'over') this.comeBack();
      return;
    } // after the end of a match look() brings everybody back
    const u = this.ui.get(),
      playing = u.mode === 'friend' && (u.screen === 'grip' || (u.screen === 'play' && this.match.phase !== 'over'));
    if (playing) {
      this.home();
      if (was) this.banner(`${was} left`, foe ? `Next: ${foe}` : '', 'white');
    } else if (foe && (u.screen === 'lobby' || u.screen === 'locker')) {
      this.sound.click('yes');
      this.buzz([30, 60, 30]);
    }
  }

  // ---- in the stands -----------------------------------------------------------------------------------------------

  /** Takes a seat and watches the two who play, until it is this player's turn. */
  watch(again = false) {
    const c = this.club;
    if (!c?.room || !c.place) return;
    this.seat = true;
    if (!again) this.sound.click();
    this.sound.start();
    this.deeper();
    this.clear();
    this.quiet();
    this.lesson = null;
    this.run = null;
    this.stop1 = null;
    this.brains = [];
    this.controls.playing = false;
    void stayAwake(true);
    this.world.stage.room('seats');
    this.world.spot(null);
    this.world.wear(1);
    this.world.you = this.sound.you = null;
    this.show = new Watch();
    this.shown = '';
    c.watch(true);
    this.cut = true;
    this.ui.set({
      screen: 'watch',
      mode: 'watch',
      panel: null,
      run: null,
      result: null,
      call: null,
      banner: null,
      hint: null,
      zone: null,
      lesson: null,
      wait: null,
      quick: null,
      tray: false,
      quips: [null, null],
    });
    this.enterPair();
    this.fans();
  }
  standUp() {
    this.sound.click('no');
    this.seat = false;
    this.home();
  }
  /** The match is over, or it is this player's turn. */
  private comeBack() {
    const foe = this.club?.foe;
    this.home();
    if (!foe) return;
    this.sound.click('yes');
    this.buzz([30, 60, 30]);
    this.banner('Your turn!', `You're playing ${foe.name}`, 'gold');
  }

  /** The two whose turn it is walk in. */
  private enterPair() {
    const r = this.club!.room!,
      s = this.show!,
      [a, b] = r.people;
    if (!a || !b) return;
    this.clear();
    s.pair = r.pair;
    s.go = -1;
    this.still = true;
    this.hall(r);
    this.facing = [a.id, b.id];
    this.match = s.begin({ score: r.started ? r.score : [0, 0], first: r.first, hands: [a.hand, b.hand] });
    this.match.drain();
    this.robe();
    this.world.arena.score(this.match.score[0], this.match.score[1]);
    this.ui.set({
      pair: [a.name, b.name],
      score: [this.match.score[0], this.match.score[1]],
      server: null,
      rally: 0,
      point: null,
      banner: null,
      note: null,
    });
  }
  /** Their rackets are known as soon as they have begun to play. */
  private robe() {
    const [a, b] = this.club!.room!.people;
    if (!a || !b) return;
    const is = `${a.id}${a.look}${a.hand} ${b.id}${b.look}${b.hand}`;
    if (is === this.shown) return;
    this.shown = is;
    const dark = later(a, b);
    this.world.setPlayer(0, look(read(a.look).outfit, a.id === dark), a.hand, petOf(read(a.look).outfit));
    this.world.setPlayer(1, this.opponent(b.name, b.look, b.id === dark).look, b.hand, petOf(read(b.look).outfit));
    this.world.rest();
  }
  /** Once per picture: what the meeting place says about the match, and what to show while nothing happens. */
  private look() {
    const c = this.club!,
      r = c.room,
      s = this.show!,
      m = this.match,
      u = this.ui.get(),
      over = m.phase === 'over';
    if (!r) return;
    if (c.state === 'gone' || c.state === 'full' || c.state === 'elsewhere' || r.people.length < 2) return this.standUp();
    if (over) {
      if (this.t - this.overAt > SAVOUR) this.comeBack();
      return;
    }
    if (!c.place) return; // it is this player's turn: swapped() has seen to it
    // What they play while one of them cannot be heard here is missed: afterwards the match is taken up again from the score.
    if (c.state === 'offline' || !r.people[0]!.here || !r.people[1]!.here) s.go = -1;
    else if (r.pair !== s.pair) return this.enterPair();
    else if (r.started && r.go !== s.go) {
      const fresh = s.go < 0 && r.score[0] + r.score[1] === 0;
      this.clear();
      s.go = r.go;
      const [a, b] = r.people;
      this.match = s.begin({ score: r.score, first: r.first, hands: [a!.hand, b!.hand] });
      this.robe();
      this.acc = 0;
      this.world.arena.score(r.score[0], r.score[1]);
      this.ui.set({ pair: [a!.name, b!.name], score: r.score, rally: 0, note: null });
      if (fresh) this.banner('Go!', '', 'white');
      this.still = false;
      return;
    }
    // The one who leads the line reports the score as well: whatever was missed is made up for.
    if (r.started && r.score[0] + r.score[1] > m.score[0] + m.score[1]) {
      m.score[0] = r.score[0];
      m.score[1] = r.score[1];
      this.ui.set({ score: r.score });
      this.world.arena.score(r.score[0], r.score[1]);
    }
    const [a, b] = r.people,
      note =
        c.state === 'offline'
          ? 'No connection. Trying again…'
          : !a!.here || !b!.here
            ? `${(a!.here ? b! : a!).name} has no connection`
            : a!.apart || b!.apart
              ? `${(a!.apart ? a! : b!).name} is in another app`
              : s.held
                ? s.held.why === 'sync'
                  ? 'One moment…'
                  : `${r.people[s.held.by]!.name} ${s.held.why === 'lobby' ? 'is in the lobby' : 'has paused'}`
                : r.started
                  ? null
                  : 'Getting ready…';
    if (note !== u.note) this.ui.set({ note });
    this.still = note !== null;
  }
  /** What happens on the court, told to somebody who is on nobody's side. */
  private tell(e: GameEvent) {
    const m = this.match,
      u = this.ui.get(),
      who = (s: Side) => u.pair[s];
    switch (e.type) {
      case 'ready':
        this.ui.set({ server: e.server, rally: 0, point: m.gamePoint });
        break;
      case 'toss':
        if (u.server !== e.side) this.ui.set({ server: e.side });
        break;
      case 'hit':
        this.ui.set({ rally: e.rally, ...(e.shot === 'serve' ? { server: e.side } : {}) });
        break;
      case 'let':
        this.banner('Let', 'It touched the net', 'white');
        break;
      case 'point':
        this.ui.set({ score: e.score, point: null });
        this.sound.cheer(e.rally >= 12 || e.by === 'smash' ? 0.7 : 0.35);
        if (m.phase !== 'over')
          this.banner(
            e.why === 'bonk'
              ? 'Bonk!'
              : e.why === 'ace'
                ? 'Ace!'
                : e.by === 'smash'
                  ? 'Smash!'
                  : e.rally >= 15
                    ? 'What a rally!'
                    : `Point for ${who(e.winner)}`,
            e.why === 'bonk' || e.why === 'ace' || e.by === 'smash' || e.rally >= 15
              ? `Point for ${who(e.winner)}`
              : e.rally >= 5
                ? `${e.rally} shots`
                : '',
            e.winner ? 'blue' : 'orange',
          );
        break;
      case 'over':
        this.ui.set({ score: e.score, point: null });
        this.sound.cheer(1);
        this.banner(`${who(e.winner)} wins`, `${e.score[0]} : ${e.score[1]}`, 'gold', true);
        this.slow = 0.35;
        this.slowFor = 1;
        break;
      default:
        break;
    }
  }

  /** Friends who wait sit in the stands of every match in a lobby, on all phones. */
  private fans() {
    const u = this.ui.get(),
      r = u.mode === 'friend' || u.mode === 'watch' ? this.club?.room : null;
    this.world.seatFriends(
      r?.kind === 'lobby'
        ? r.people
            .slice(2)
            .filter(p => p.here)
            .map(p => p.id)
        : [],
    );
    const b = u.bubble;
    if (b && typeof b.who === 'string' && !this.world.stand.has(b.who)) this.ui.set({ bubble: null });
  }
  throw(what: number) {
    const you = this.club?.room?.you;
    if (!you || this.t - this.threwAt < 0.28) return;
    this.threwAt = this.t;
    this.club!.throw(what);
    this.land(you, what);
    this.buzz(8);
  }
  private land(from: string, what: number) {
    if (!this.world.stand.has(from)) return;
    this.world.stand.throw(from, what);
    this.sound.pop();
  }

  /** One bubble at a time, and just long enough to read it. */
  private speak(dt: number) {
    const u = this.ui.get();
    if (u.mode !== 'friend' && u.mode !== 'watch') {
      this.words.length = 0;
      return;
    }
    if (u.bubble) {
      this.wordT += dt;
      if (this.wordT > (this.words.length ? 1.5 : clamp(2 + u.bubble.text.length * 0.055, 2.6, 6.5))) this.ui.set({ bubble: null });
      return;
    }
    const l = this.words.shift();
    if (!l) return;
    const seated = this.world.stand.has(l.from),
      i = this.club?.room?.people.findIndex(p => p.id === l.from) ?? -1;
    // Somebody who plays can write as well, between two matches. Only those in the stands need to see that here.
    const who = seated ? l.from : this.show && (i === 0 || i === 1) ? (i as Side) : null;
    if (who === null) return;
    this.wordT = 0;
    if (seated) this.world.stand.hop(l.from);
    this.sound.pop();
    this.ui.set({ bubble: { id: this.ids++, who, name: l.name, text: l.text, color: shirt(l.from) } });
  }
  private quiet() {
    this.words.length = 0;
    if (this.ui.get().bubble) this.ui.set({ bubble: null });
  }
  /** Lets something on the screen follow somebody's head. Returns how to stop it. */
  pin(el: HTMLElement, who: string | Side) {
    this.pins.set(el, who);
    this.follow();
    return () => {
      this.pins.delete(el);
    };
  }
  private follow() {
    const { width } = this.controls;
    for (const [el, who] of this.pins) {
      const p = this.world.over(who),
        half = el.offsetWidth / 2,
        x = clamp(p.x, (Number(el.dataset.left) || 0) + half + 8, width - half - 8),
        low = Math.max(p.y, el.offsetHeight + (Number(el.dataset.top) || 0)),
        end = Number(el.dataset.end) || Infinity,
        y = Math.min(low, end);
      el.style.transform = `translate(${(x - half).toFixed(1)}px, ${(y - el.offsetHeight).toFixed(1)}px)`;
      el.classList.toggle('low', y - p.y > 12);
      if (el.dataset.end) el.style.visibility = low > end + 60 ? 'hidden' : '';
      el.style.setProperty('--tail', `${clamp(p.x - x + half, 14, half * 2 - 14).toFixed(1)}px`);
    }
  }

  // ---- lessons -----------------------------------------------------------------------------------------------------

  private stepIn() {
    const l = this.lesson!,
      s = l.step,
      m = this.match;
    m.onlyServer = s.server ?? 1;
    this.brains = s.style ? [new Brain(m, 1, s.style, this.seed++)] : [];
    if (l.n) m.again();
    this.world.spot(l.spot);
    m.players[0].help.style = !!s.flair;
    this.world.teach = s.show === 'snake';
    this.showLesson();
    this.saidAt = -9;
    if (s.says) {
      this.idle.begin(m.t);
      this.ui.set({ quick: null, tray: false });
      if (s.says === 'any') this.offer('start', 300);
    }
    if (s.style) this.ui.set({ rally: 0 });
    this.ui.set({ zone: s.low && this.controls.tall && this.controls.moves !== 'keys' ? 'show' : null });
  }
  private oops(why: 'early' | 'late' | 'reach', dizzy = false) {
    const p = this.match.players[0];
    this.buzz([10, 30, 10]);
    this.say(
      p.x,
      1.35,
      p.z - 0.3,
      why === 'early' ? 'Too early!' : why === 'late' ? 'Too late!' : 'Out of reach!',
      'red',
      dizzy ? "And now you're dizzy" : '',
    );
  }
  private showLesson() {
    const l = this.lesson!,
      s = l.step;
    this.ui.set({
      lesson: {
        n: l.n + 1,
        of: l.steps.length,
        title: s.title,
        text: l.nudge && (s.flair || this.controls.moves !== 'keys') ? l.nudge : this.controls.moves === 'keys' && s.keys ? s.keys : s.text,
        need: s.need,
        done: l.done,
        show: l.show,
        praise: l.praise > 0,
      },
    });
  }
  private learn() {
    const l = this.lesson!,
      p = this.match.players[0];
    if (l.praise > 0) return;
    if (l.reach(p.x, p.z)) {
      this.sound.spot();
      this.buzz(12);
      this.world.fx.confetti(p.x, 0.3, p.z, 12, 0.5);
      this.world.spot(l.spot);
      if (l.complete) this.praise();
      else this.showLesson();
    }
    const u = this.ui.get().lesson;
    if (u && (u.done !== l.done || (l.nudge && u.text !== l.nudge && (l.step.flair || this.controls.moves !== 'keys')))) this.showLesson();
  }
  private praise() {
    const l = this.lesson!;
    l.praise = 1;
    this.showLesson();
    this.world.spot(null);
    this.sound.cheer(0.5);
    this.banner(['Lovely!', "That's it!", 'Great!', "You've got it!", 'Brilliant!'][l.n % 5]!, '', 'gold');
    this.later(1500, () => this.nextStep());
  }
  private nextStep() {
    const l = this.lesson;
    if (!l) return;
    l.praise = 0;
    if (l.next()) return this.stepIn();
    this.lesson = null;
    this.world.teach = false;
    if (!this.flair) this.saved.learned = true;
    this.world.confetti();
    this.world.cast[0]!.play('cheer', 99);
    this.brains = [];
    this.match.again();
    this.finish();
  }
  skipStep() {
    this.sound.click('soft');
    this.clear();
    const l = this.lesson;
    if (l) {
      l.praise = 0;
      this.nextStep();
    }
  }
}
