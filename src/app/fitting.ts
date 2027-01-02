// The locker: trying on, buying and wearing, and looking after the pet.
import { Match } from '../core/match.ts';
import { tend, turnOver, type Tending } from '../care.ts';
import { PET_NAME } from './save.ts';
import type { Dance, Look } from '../render/looks.ts';
import type { PetId } from '../render/pets.ts';
import { Shadow } from '../render/shadow.ts';
import type { Pose } from '../render/studio.ts';
import { EMOTES } from '../emotes.ts';
import { dayOf } from '../profile.ts';
import { RIVALS } from '../roster.ts';
import { basic, become, earnedBy, idOf, itemOf, lock, look, put, read, write, type Outfit, type Part } from '../wardrobe.ts';
import type { Game } from '../game.ts';

/** What is worn on the back is looked at from there. */
const BEHIND: ReadonlySet<string> = new Set(['cape', 'backpack', 'wings']);
/** How something from the locker is shown there. */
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

export class Fitting {
  private readonly game: Game;
  changed = false;
  /** The player shows their back in the locker. */
  private backwards = false;

  constructor(game: Game) {
    this.game = game;
  }

  /** My outfit with something else on. */
  private with(part: Part, id: string): Outfit {
    return part === 'body' ? become(this.game.outfit, id === 'girl' ? 'girl' : 'boy') : put(this.game.outfit, part, id);
  }

  /** Puts something on for good. */
  wear(part: Part, id: string) {
    this.change(this.with(part, id));
  }

  /** Back to the look everybody begins with, or to the one from before. Returns what was worn. */
  plainLook(back: string | null = null): string {
    const was = this.game.saved.outfit;
    this.change(back === null ? basic(this.game.outfit) : read(back).outfit);
    this.game.sound.click('soft');
    this.strike('body', this.game.hero());
    return was;
  }
  private change(o: Outfit) {
    const r = idOf(o, 'racket');
    this.game.saved.outfit = write(o);
    this.game.saved.racket = RIVALS.some(x => x.id === r) ? r : 'hero';
    this.game.save();
    this.game.world.setPlayer(0, this.game.hero(), this.game.hand, this.game.pet);
    this.changed = true;
    if (this.game.ui.get().screen !== 'locker') this.dressed();
  }

  /** Another outfit: friends in the lobby see it, and the stickers wear it as well. */
  dressed() {
    if (!this.changed) return;
    this.changed = false;
    this.game.lobby.lounged = '';
    this.game.club?.wears();
    this.game.chatter.paintStickers();
  }

  /** Who asks whether something may be worn. */
  get mine() {
    return { level: this.game.me.level, own: this.game.saved.me.own, stars: this.game.saved.stars, life: this.game.saved.me.life };
  }

  /** My player, on the court behind the table. A lobby stays open meanwhile. */
  locker() {
    this.game.sound.click();
    this.game.sound.start();
    this.game.deeper();
    this.game.keepAll();
    this.game.clear();
    this.game.bank();
    this.game.match = new Match({ first: 1 });
    this.game.brains = [];
    this.game.lesson = null;
    this.game.run = null;
    this.game.still = true;
    this.game.controls.playing = false;
    this.game.world.stage.room(false);
    this.game.world.wear(1);
    this.game.world.spot(null);
    this.game.world.you = this.game.sound.you = null;
    this.game.world.setPlayer(0, this.game.hero(), this.game.hand, this.game.pet);
    this.game.world.cast[0]!.play('wave', 1.8);
    this.game.world.cast[0]!.feel('happy', 2.2);
    this.game.world.playerSpin(Math.PI);
    this.backwards = false;
    this.game.world.alone = true;
    this.game.camera.cut = true;
    this.game.ui.set({ screen: 'locker', mode: 'demo', panel: null, banner: null, call: null, hint: null, result: null });
  }
  leaveLocker() {
    this.game.sound.click('no');
    this.game.world.fitting = null;
    this.game.world.playerSpin(0);
    this.game.world.alone = false;
    this.game.saved.me.seen = this.game.me.level;
    this.game.save();
    this.dressed();
    if (this.game.club) return this.game.lobby.home();
    this.game.demo();
    this.game.ui.set({ screen: 'title' });
  }

  /** Puts something on to look at it. Whatever may be worn stays on; everything else is only tried. */
  tryOn(part: Part, id: string) {
    const l = look(this.with(part, id));
    if (!lock(part, id, this.mine)) this.wear(part, id);
    else this.game.world.setPlayer(0, l, this.game.hand, this.game.pet);
    this.game.sound.click('soft');
    this.strike(part, l);
    if (part === 'pet' && this.game.pet) {
      this.game.world.pets[0]?.play('hop', 0.9);
      this.game.sound.pet(this.game.pet, 'joy', 0.8);
    }
  }

  /** Back to what is really worn, with another page of the locker. */
  undress(part: Part | null) {
    const l = this.game.hero();
    if (this.game.world.cast[0]?.look !== l) this.game.world.setPlayer(0, l, this.game.hand, this.game.pet);
    this.strike(part, l);
  }

  /** Shows off what this page is about. */
  private strike(part: Part | null, l: Look) {
    this.game.camera.page = part;
    this.game.world.tending = part === 'pet';
    const p = this.game.world.cast[0]!;
    p.feel('happy', 1.4);
    if (part !== 'trail') this.game.world.fitting = null;
    else
      this.game.world.fitting ??= new Shadow([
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
      this.game.world.playerSpin(back ? 0.55 : Math.PI);
    }
  }

  /** Turns the player around, by so many radians. */
  spin(by: number) {
    this.game.world.playerSpin(by, true);
  }

  /** Buys what is being tried on. */
  buy(part: Part, id: string, by: 'coins' | 'style'): boolean {
    const i = itemOf(part, id),
      price = i?.[by];
    if (!price || 'deed' in (lock(part, id, this.mine) ?? {}) || !this.game.me.buy(id, price, by)) {
      this.game.sound.click('no');
      return false;
    }
    this.wear(part, id);
    this.game.sound.buy();
    this.game.buzz([12, 40, 24]);
    this.game.world.confetti();
    this.strike(part, this.game.hero());
    if (part !== 'trail' && part !== 'dance') this.game.world.cast[0]!.play('pump', 1.6);
    return true;
  }

  /** How it has been looked after, as of today. */
  get care() {
    return turnOver(this.game.saved.care, dayOf(new Date()));
  }

  /** Pets or feeds it. Null if it does not need that yet, or if there is none. */
  lookAfter(what: Tending): { xp: number; coins: number; won: boolean; level: number | null; title: string | null } | null {
    const pet = this.game.world.pets[0],
      id = this.game.pet;
    if (!pet || !id || pet.acting === 'eat') return null;
    const r = tend(this.game.saved.care, what, Date.now(), dayOf(new Date()));
    if (!r) {
      pet.play('hop', 0.7);
      this.game.sound.pet(id, 'joy', 0.6);
      return null;
    }
    pet.play(what === 'pat' ? 'love' : 'eat', what === 'pat' ? 2.8 : 3);
    this.game.sound.pet(id, what === 'pat' ? 'love' : 'eat');
    this.game.buzz(what === 'pat' ? [10, 60, 10, 60, 10] : 12);
    this.game.world.cast[0]!.feel('happy', 2.6);
    let level: number | null = null,
      title: string | null = null;
    for (const g of this.game.me.tend(r.xp, r.coins, r.top)) {
      if (g.type === 'level') level = g.n;
      if (g.type === 'life') title = earnedBy(g.of, g.was, g.n)[0]?.name ?? null;
    }
    if (level) this.game.sound.level();
    else if (r.won) this.game.sound.goal();
    if (level || r.won) this.game.world.confetti();
    this.game.save();
    return { xp: r.xp, coins: r.coins, won: r.won, level, title };
  }

  /** What the pet is called. Empty as long as it has no name. */
  get petName(): string {
    const id = this.game.pet;
    return (id && this.game.saved.petNames[id]) || '';
  }
  callPet(name: string) {
    const id = this.game.pet;
    if (!id) return;
    const v = name.trim().slice(0, PET_NAME);
    if (v) this.game.saved.petNames[id] = v;
    else delete this.game.saved.petNames[id];
    this.game.save();
    this.game.ui.set({ saved: this.game.ui.get().saved + 1 });
    if (v) {
      this.game.world.pets[0]?.play('joy', 1.4);
      this.game.sound.pet(id, 'joy', 0.8);
    }
  }

  /** A tap on the picture in the locker: on the pet it means petting. */
  touch(e: { clientX: number; clientY: number }): boolean {
    const at = this.game.world.petAt(0),
      p = this.game.controls.at(e);
    return !!at && Math.hypot(at.x - p.x, at.y - p.y) < Math.max(44, this.game.controls.width * 0.13);
  }
  swapGoal(id: string) {
    const ok = this.game.me.swap(id);
    this.game.sound.click(ok ? 'yes' : 'no');
    if (ok) this.game.save();
  }

  /** What something from the locker looks like on this player. Drawn when it is first needed. */
  thing(part: Part, id: string): string {
    if (part === 'pet') return id === 'none' ? '' : this.game.world.petPicture(id as PetId);
    const l = look(this.with(part, id));
    if (part === 'racket') return this.game.world.racket(l);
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
    return pose ? this.game.world.sticker(l, part, pose) : '';
  }
}
