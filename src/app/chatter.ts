// Saying something without words: stickers, phrases and moves between the points, and the tray with all of them.
import type { Side } from '../core/constants.ts';
import type { Ui } from './store.ts';
import { EMOTES, PHRASES, PINS, STICKERS, TRICK, answer, type Moment } from '../emotes.ts';
import { look, read } from '../wardrobe.ts';
import type { Game } from '../game.ts';

export class Chatter {
  private readonly game: Game;
  trayAt = 0;
  private lately: number[] = [];
  saidAt = -9;
  quipT: [number, number] = [0, 0];

  constructor(game: Game) {
    this.game = game;
  }

  /** In the lessons only where it is taught, and there also for whoever has switched it off. */
  private get chatty() {
    return this.game.ui.get().mode === 'lesson'
      ? !!this.game.lesson?.step.says && this.game.lesson.praise <= 0
      : this.game.saved.settings.chat;
  }

  /** The ball rests and nobody waits for this player: a swipe is free for something else than a shot. */
  private get resting(): boolean {
    return this.open && this.game.idle.resting(this.game.match);
  }

  /** Something may be said: no menu, no pause, and it is not switched off. */
  get open(): boolean {
    const u = this.game.ui.get();
    return !this.game.still && u.screen === 'play' && !u.panel && this.chatty;
  }

  /** The ball is in play. */
  get rallying(): boolean {
    return this.game.match.phase === 'rally' && this.game.match.goneT < 0;
  }

  /** There is time to choose a face or a phrase: also before this player's own serve. */
  get talking() {
    const m = this.game.match;
    return (
      this.resting ||
      (!this.game.still && !this.game.ui.get().panel && this.game.ui.get().screen === 'play' && m.phase === 'serve' && m.tossT === null)
    );
  }

  /** From a swipe while the ball rests, or a tap on what is on offer. */
  emote(what: number, swiped = false) {
    const e = EMOTES.get(what),
      u = this.game.ui.get();
    if (!e || this.rallying || this.game.show || u.mode === 'demo' || !this.chatty || this.game.t - this.saidAt < 0.5) return;
    this.saidAt = this.game.t;
    if (u.tray) this.tray(false);
    if (!swiped) this.keep(what, e.kind === 'word');
    if (e.kind === 'move' && this.game.saved.seen.trick < 12) {
      this.game.saved.seen.trick += 4;
      this.game.save();
    }
    this.perform(0, what);
    this.game.buzz(what === TRICK ? [8, 740, 12] : 8);
    if (u.mode === 'friend') this.game.club?.emote(what);
    else if (this.game.match.phase !== 'relay') {
      const a = answer(what, Math.random());
      if (a !== null)
        this.game.later(450 + Math.random() * 350, () => {
          if (this.talking || this.game.lesson) this.perform(1, a);
        });
    }
    if (this.game.lesson?.said(what, swiped)) this.game.coach.praise();
    else if (this.game.lesson) this.game.coach.showLesson();
  }

  /** Everything there is to say, over the lower part of the screen. The computer waits a little with its serve, a person does not. */
  tray(open: boolean) {
    const u = this.game.ui.get();
    if (open === u.tray || (open && !this.talking)) return;
    this.game.sound.click(open ? 'soft' : 'no');
    this.trayAt = this.game.t;
    this.game.ui.set({ tray: open });
  }

  /** What was chosen in the tray lies ready next time. It takes the place of whatever was used longest ago; the others stay where they are. */
  private keep(what: number, words: boolean) {
    if (words) return;
    const pins = this.game.saved.pins;
    if (!pins.includes(what)) {
      const old = pins.reduce((a, b) => (this.lately.indexOf(b) < this.lately.indexOf(a) ? b : a), pins[pins.length - 1]!);
      pins[pins.indexOf(old)] = what;
      this.game.save();
    }
    this.lately = [...this.lately.filter(n => n !== what), what];
  }

  /** The picture of a sticker or a move: of this player, or of whoever stands on that side. */
  sticker(n: number, side: Side | null = null): string {
    const e = EMOTES.get(n),
      look = side === null ? this.game.hero() : this.game.world.cast[side]?.look;
    return e?.pose && look ? this.game.world.sticker(look, n, e.pose) : '';
  }
  stickerReady(n: number) {
    return this.game.world.hasSticker(this.game.hero(), n);
  }

  /** Resolves when stickers can be drawn quickly. */
  studio(): Promise<unknown> {
    return this.game.world.readyToDraw(this.game.hero());
  }
  paintStickers() {
    this.game.chores.push(() => {
      void this.studio().then(() => this.paintAll());
      return true;
    });
  }
  private paintAll() {
    const l = [
      ...new Set([...this.game.saved.pins, ...PINS, ...STICKERS, ...[...EMOTES.keys()].filter(n => EMOTES.get(n)!.kind === 'move')]),
    ];
    this.game.chores.unshift(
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
    const who = this.game.world.cast[side],
      u = this.game.ui.get();
    if (e.act) who?.play(e.act, e.len ?? 0.9);
    if (e.mood) who?.feel(e.mood, e.kind === 'move' ? e.len : 1.5);
    this.game.sound.emote(e.kind === 'move' ? e.act! : e.kind);
    if (e.kind !== 'move') {
      const quips: Ui['quips'] = [...u.quips];
      quips[side] = {
        id: this.game.ids++,
        text: e.text,
        big: e.kind === 'face',
        ...(e.kind === 'sticker' ? { img: this.sticker(what, side) } : {}),
      };
      this.quipT[side] = this.game.t + 1.9;
      this.game.ui.set({ quips });
    }
  }

  /** Somebody on another phone has said something. Only while the ball rests: nothing may distract from it. */
  emoted(from: string, what: number) {
    const u = this.game.ui.get(),
      i = this.game.lobby.facing.indexOf(from);
    if (!this.game.saved.settings.chat || i < 0 || from === '') return;
    if (u.mode === 'friend' ? u.screen === 'play' && !this.rallying : u.mode === 'watch' || u.screen === 'lobby')
      this.perform(i as Side, what);
  }

  /** Puts the phrases that fit this moment on offer. */
  offer(moment: Moment, wait: number) {
    if (!this.chatty) return;
    this.game.later(wait, () => {
      if (!this.talking) return;
      const seen = this.game.saved.seen,
        trick = seen.trick < 12 && this.resting && !this.game.lesson;
      if (trick) seen.trick++;
      this.game.ui.set({ quick: { words: PHRASES[moment], trick, serve: this.game.idle.serving(this.game.match) } });
    });
  }

  /** A sticker in the chat of the lobby, drawn as the one who sent it. */
  drawn(n: number, outfit: string): string {
    const e = EMOTES.get(n);
    return e?.kind === 'sticker' ? this.game.world.sticker(look(read(outfit).outfit), n, e.pose!) : '';
  }
}
