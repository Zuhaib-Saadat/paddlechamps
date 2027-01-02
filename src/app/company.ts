// Friends: meeting them again, inviting them and being invited, and what the meeting place knows about this player.
import type { Born } from './age.ts';
import { MEET, codeFrom, nick, seat, secret } from './club.ts';
import type { AskView, Card } from './friends.ts';
import { wipe } from './save.ts';
import type { Game } from '../game.ts';

export class Company {
  private readonly game: Game;
  forgotten: (() => void) | null = null;
  /** Who has become a friend in this lobby, so that it is told once. */
  greeted = new Set<string>();

  constructor(game: Game) {
    this.game = game;
  }

  /** Takes everything about this player off the meeting place. False if it can't be reached. */
  async forget(): Promise<boolean> {
    if (!this.game.saved.pals) return true;
    if (!this.game.pals.now.up) return false;
    this.game.pals.withdraw();
    this.game.pals.forget();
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
    this.game.lobby.part();
    this.game.unsaved = false;
    Object.assign(this.game.saved, wipe());
    this.game.me.me = this.game.saved.me;
    location.reload();
    return true;
  }

  /** The answer to the first question of all. */
  told(born: Born) {
    if (this.game.ui.get().screen !== 'age') return;
    this.game.saved.born = born;
    this.game.save();
    this.game.sound.click('yes');
    this.game.ui.set({ screen: 'title' });
    this.arrive(true);
  }
  /** As soon as the age is known: the friends, and the lobby of whoever has sent a link. Neither for somebody who is too young. */
  arrive(first = false) {
    if (!MEET) return;
    const { online, saved, lobby, pals } = this.game,
      code = codeFrom(location.search);
    if (online) {
      if (saved.pals) pals.open(saved.desk);
      if (code) lobby.enterLobby(code);
      return;
    }
    if (saved.pals) void this.part();
    if (code) lobby.address(null);
    if (code || first) this.game.panel('young');
  }
  /** Friends from before the age was asked. They go now, or at the next start with internet. */
  private async part() {
    const { pals, saved } = this.game;
    pals.open(saved.desk);
    for (let i = 0; i < 40 && !pals.now.up; i++) await new Promise(next => setTimeout(next, 500));
    if (!(await this.forget())) pals.close();
  }

  /** What friends get to see: name, clothes, level and the best runs. */
  get calling(): Card {
    return { name: this.game.saved.name || nick(seat()), look: this.game.card.look, best: this.game.saved.runs };
  }

  /** Nothing is being played: now somebody may ask for something. */
  get free() {
    const s = this.game.ui.get().screen;
    return s !== 'boot' && s !== 'play' && s !== 'grip' && s !== 'versus' && s !== 'watch';
  }
  greet() {
    const c = this.game.club,
      r = c?.room;
    if (!c || !r) return;
    for (const id of [...r.asks, ...r.asked]) this.greeted.delete(id);
    for (const id of r.pals) {
      const p = r.people.find(x => x.id === id);
      if (!p?.desk || this.greeted.has(id)) continue;
      this.greeted.add(id);
      const list = this.game.pals.now.list,
        known = this.game.saved.pals && (!list || list.some(f => f.id === p.desk));
      if (!this.game.saved.pals) {
        this.game.saved.pals = true;
        this.game.save();
        this.game.pals.open(this.game.saved.desk);
      } else this.game.pals.look();
      if (!known) {
        this.game.sound.goal();
        this.game.ui.set({ met: { text: `You and ${p.name} are friends now`, ok: true } });
      }
    }
  }

  /** Asks somebody in the lobby to be friends, or says yes to them. */
  befriend(who: string) {
    if (!this.game.saved.desk) {
      this.game.saved.desk = secret();
      this.game.save();
    }
    this.game.sound.click('soft');
    this.game.ui.set({ met: null });
    this.game.club?.befriend(who, this.game.saved.desk);
  }
  refuse(who: string) {
    this.game.sound.click('no');
    this.game.club?.refuse(who);
  }

  /** Asks a friend to come into the lobby, and opens one if there is none. Whoever does not have the game open gets the link. */
  async inviteFriend(id: string) {
    const f = this.game.pals.now.list?.find(x => x.id === id);
    if (!f) return;
    if (this.game.club?.kind !== 'lobby') this.game.lobby.enterLobby();
    else this.game.sound.click();
    const code = this.game.club?.code;
    if (!code) return;
    this.game.ui.set({ panel: null });
    if (f.on !== 'off') return this.game.pals.invite(id, code);
    const how = await this.game.lobby.invite();
    if (how !== 'no' && this.game.club?.code === code)
      this.game.ui.set({
        met: { text: how === 'copied' ? `Link copied. Send it to ${f.name}` : `Sent. ${f.name} just has to tap the link`, ok: true },
      });
  }

  /** From the list of friends in a lobby: the link for anybody else. */
  async inviteAll() {
    this.game.ui.set({ panel: null });
    const how = await this.game.lobby.invite();
    if (how !== 'no')
      this.game.ui.set({
        met: { text: how === 'copied' ? 'Link copied. Paste it into a message' : 'Sent. They just have to tap the link', ok: true },
      });
  }

  /** Somebody wants to play: into their lobby, from wherever this player is. */
  comeOver(a: AskView) {
    this.game.pals.answer(a.from, true);
    const u = this.game.ui.get();
    if (u.screen === 'locker') this.game.fitting.leaveLocker();
    this.game.under = null;
    this.game.deeper();
    if (this.game.ui.get().mode !== 'demo') this.game.demo();
    this.game.ui.set({ panel: null, result: null });
    this.game.lobby.enterLobby(a.code);
  }
  notNow(a: AskView) {
    this.game.sound.click('no');
    this.game.pals.answer(a.from, false);
  }
  unfriend(id: string) {
    this.game.sound.click('no');
    this.game.pals.end(id);
  }
}
