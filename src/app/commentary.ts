// What happens on the court, told with words, sounds and vibration: every event of the match passes through here.
import { GRADES, LAST_WORDS, MISSED, SERVES, SHOTS } from './calls.ts';
import { clamp } from '../core/math.ts';
import type { GameEvent } from '../core/match.ts';
import { isStyle, smashes } from '../core/shots.ts';
import { worth } from './ads.ts';
import { Lag } from './lag.ts';
import type { Tone } from './store.ts';
import { SPIN } from '../render/ballview.ts';
import { kmh } from '../profile.ts';
import type { Game } from '../game.ts';

/** First that there are two ways to serve, later what the three serves with a thrown ball are. n: which time this is, from 1 on. */
const serveHint = (n: number) =>
  n <= 3
    ? 'Your serve. Just swipe up, or hold to throw the ball first'
    : [
        'Hold to throw the ball, then swipe straight up for a fast serve',
        'Hold to throw the ball, then swipe in a curve for a swing serve',
        'Hold to throw the ball, then swipe down for a chop serve',
      ][(n - 1) % 3]!;

export class Commentary {
  private readonly game: Game;
  stats = { perfect: 0, hits: 0, longest: 0, smashes: 0, fastest: 0, off: [] as number[] };
  hinted = 0;
  /** Why the last swing met nothing, or null if there was none for this ball. */
  private missed: 'early' | 'late' | 'reach' | null = null;
  /** How late this player's swipes arrive on this phone. */
  private delay: Lag;

  constructor(game: Game) {
    this.game = game;
    this.delay = new Lag(this.game.saved.lag);
  }

  /** Beaten! The next one is already on the way in. */
  private beat(e: Extract<GameEvent, { type: 'point' }>) {
    const n = this.game.run!.beaten + 1,
      s = (this.game.endless.stop1 = this.game.endless.road.stop(n));
    this.game.choreIn = 0.1;
    this.game.world.next(s.place, s.rival.look, this.game.match.t);
    this.game.endless.ahead(n + 1);
    this.banner(
      `${this.game.called(this.game.rival)} is out!`,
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
    this.game.buzz([24, 30, 24, 30, 50]);
    if (!this.game.saved.settings.calm) {
      this.game.slow = 0.35;
      this.game.slowFor = 0.3;
    }
  }
  /** The very first run of somebody who has not been through the lessons. */
  private get first() {
    return !!this.game.run && !this.game.saved.learned && this.game.saved.played === 0;
  }
  /** What they have to know, when the first balls come. */
  private basics() {
    const keys = this.game.controls.moves === 'keys';
    this.game.ui.set({
      hint:
        ++this.hinted > 2
          ? null
          : keys
            ? 'Run with A and D. Drag the mouse up when the ring closes'
            : 'Turn the phone to run. Swipe up when the ring closes',
    });
  }
  tint(up: boolean, curve: number) {
    return Math.abs(curve) > 0.3 ? SPIN.side : up ? SPIN.top : SPIN.back;
  }
  banner(text: string, sub: string, tone: Tone, big = false) {
    this.game.ui.set({ banner: { id: this.game.ids++, text, tone, big, ...(sub ? { sub } : {}) } });
  }
  say(x: number, y: number, z: number, text: string, tone: Tone, sub = '', big = false) {
    const p = this.game.world.stage.screen(x, y, z),
      { width, height, tall } = this.game.controls,
      half = Math.max(70, big ? ((Math.max(...text.split('\n').map(l => l.length)) * 3.2 + 2.5) * (tall ? width : height)) / 100 : 0);
    this.game.ui.set({
      call: {
        id: this.game.ids++,
        x: clamp(p.x, half, width - half),
        y: clamp(p.y, 60, height - 40),
        text,
        tone,
        big,
        ...(sub ? { sub } : {}),
      },
    });
  }
  on(e: GameEvent) {
    const m = this.game.match,
      u = this.game.ui.get();
    this.game.world.on(e, m);
    this.game.sound.on(e, m);
    if (u.mode === 'demo') return;
    if (this.game.show) return this.game.stands.tell(e);
    if (e.type === 'point') this.chirp(e);
    const n = this.stats,
      tale = this.game.run?.on(e);
    if (tale) this.game.endless.count(tale);
    if (e.type === 'hit' && e.side === 0) this.game.rewards.bonus = 0;
    if (u.mode !== 'lesson') this.game.rewards.earn(this.game.me.on(e));
    switch (e.type) {
      case 'ready':
        this.game.ui.set({
          server: e.server,
          rally: 0,
          point: m.gamePoint,
          ...(u.quick ? { quick: { ...u.quick, serve: e.server === 0 } } : {}),
        });
        if (this.first) {
          if (e.server === 0)
            this.game.ui.set({ hint: this.game.controls.moves === 'keys' ? 'Drag the mouse up to serve' : 'Swipe up to serve' });
          else this.basics();
        } else if (e.server === 0 && this.hinted < 2 && !this.game.lesson && this.game.saved.seen.serve < 12) {
          this.hinted++;
          this.game.saved.seen.serve++;
          this.game.ui.set({ hint: serveHint(this.game.saved.seen.serve) });
        } else if (
          e.server === 1 &&
          this.hinted < 2 &&
          !this.game.lesson &&
          this.game.saved.seen.turn < 3 &&
          this.game.saved.played + Object.keys(this.game.saved.stars).length > 1
        ) {
          this.hinted = 2;
          this.game.saved.seen.turn++;
          this.game.ui.set({ hint: 'Want to show off? Draw a circle while the ring closes' });
        } else this.game.ui.set({ hint: null });
        if (
          this.game.saved.settings.chat &&
          m.score[0] + m.score[1] === 0 &&
          !this.game.run &&
          (u.mode === 'friend' || Object.keys(this.game.saved.stars).length > 0)
        ) {
          this.game.idle.begin(m.t);
          this.game.chatter.offer('start', 300);
        }
        if (m.gamePoint !== null)
          this.banner('Match point', m.gamePoint === 0 ? 'One more point!' : 'Hang in there!', m.gamePoint === 0 ? 'gold' : 'red');
        break;
      case 'hit': {
        const smash = smashes(e.shot),
          style = isStyle(e.shot),
          clean = e.grade === 'perfect' || e.grade === 'good';
        if ((smash || style) && clean && !this.game.saved.settings.calm && !this.game.lobby.duel)
          this.game.stop = smash ? 0.05 + 0.045 * e.charge : 0.045;
        n.longest = Math.max(n.longest, e.rally);
        this.game.ui.set({ rally: e.rally, ...(this.game.run && e.side === 1 ? {} : { hint: null }) });
        if (e.side === 1 && e.shot !== 'serve') this.game.coach.explain();
        if (this.first && e.rally === 2 && this.hinted === 0) this.basics();
        if (e.side !== 0) {
          if (smash || (style && clean)) this.game.buzz(16);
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
        this.game.buzz(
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
        else this.say(p.x + out * 0.8, 1.05, p.z - 0.05, text, tone, e.serve ? SERVES[e.serve] : (SHOTS[e.shot] ?? ''));
        break;
      }
      case 'refined':
        if (e.side === 0 && e.serve && u.call) this.game.ui.set({ call: { ...u.call, sub: SERVES[e.serve] } });
        else if (e.side === 0 && e.shot !== e.was && u.call) this.game.ui.set({ call: { ...u.call, sub: SHOTS[e.shot] ?? '' } });
        break;
      case 'whiff':
        if (e.side === 0) {
          this.missed = e.why;
          const p = m.players[0];
          this.game.coach.oops(e.why, !!e.dizzy);
          if (e.why !== 'reach') {
            const sw = p.swing;
            if (sw && Math.abs(sw.e) < 0.26 && !isStyle(sw.stroke.kind)) this.delay.note(sw.e);
          }
        }
        break;
      case 'bonk':
        if (this.game.lesson) this.say(e.x, e.y + 0.5, e.z, 'Bonk!', 'gold', '', true);
        if (e.side === 0) this.game.buzz([45, 30, 20, 60, 12, 60, 12]);
        if (!this.game.saved.settings.calm && !this.game.lobby.duel) this.game.stop = 0.07;
        break;
      case 'let':
        this.banner('Let', "It touched the net, so it's played again", 'white');
        break;
      case 'enter':
        if (this.game.run) this.game.enter();
        break;
      // The low ball was on the floor before the drawing was finished.
      case 'point':
        if (this.game.flourish.drawing && e.winner === 1 && e.by) {
          this.missed = 'late';
          this.game.coach.oops('late');
        }
        this.point(e);
        break;
      case 'over':
        if (u.mode === 'friend') this.game.club?.over(e.score);
        this.game.slow = 0.35;
        this.game.slowFor = 1.3;
        this.game.sound.wind(false);
        this.game.chatter.offer(e.winner ? 'defeat' : 'victory', 400);
        this.game.results.book();
        this.game.later(2600, () => this.game.results.finish());
        break;
      default:
        break;
    }
    if (this.game.lesson?.on(e, m)) this.game.coach.praise();
  }

  /** The pets have something to say about a point, mine louder than the one over there. */
  private chirp(e: Extract<GameEvent, { type: 'point' }>) {
    const won = e.winner === 0,
      mine = this.game.pet,
      them = this.game.world.pets[1];
    if (mine) this.game.sound.pet(mine, won ? 'joy' : 'sad', won ? 0.75 : 0.5);
    else if (them) this.game.sound.pet(them.id, won ? 'sad' : 'joy', 0.35);
  }
  private point(e: Extract<GameEvent, { type: 'point' }>) {
    if (this.game.run && e.winner === 1)
      this.game.endless.notes.lost.push(
        `${e.why === 'out' || e.why === 'net' || e.why === 'short' || e.why === 'bonk' ? e.why : (this.missed ?? 'idle')} ${e.rally}`,
      );
    const miss = this.missed;
    this.missed = null;
    const u = this.game.ui.get(),
      won = e.winner === 0,
      own = e.why !== 'winner' && e.why !== 'ace';
    this.game.ui.set({ score: e.score, point: null });
    this.game.idle.rest(this.game.match);
    if (this.game.match.phase !== 'over' && !(this.game.run && this.game.run.balls <= 0))
      this.game.chatter.offer(
        this.game.run && won ? 'next' : e.rally >= 12 ? 'long' : won ? 'won' : own ? 'fault' : 'lost',
        this.game.run && won ? 250 : 350,
      );
    this.learnLag();
    if (u.mode === 'friend') this.game.club?.scored(e.score);
    if (u.mode === 'lesson') return;
    if (this.game.run) {
      if (won) return this.beat(e);
      const left = this.game.run.balls;
      this.game.buzz([30, 40, 30]);
      const [t] = LAST_WORDS[e.why];
      if (left <= 0) {
        this.game.controls.playing = false;
        this.game.brains = [];
        this.banner('Game over', '', 'orange', true);
        const last =
          this.game.run.used ||
          !this.game.ads.ready() ||
          !(this.game.trying || worth(this.game.run.score, this.game.run.goal, this.game.run.beaten));
        if (last) this.game.results.book();
        this.game.later(1500, () => {
          if (last) return this.game.results.finish();
          this.game.endless.notes.second = 'no';
          this.game.still = true;
          this.game.ui.set({ panel: 'second' });
        });
      } else
        this.banner(t || `Point for ${this.game.called(this.game.rival)}`, left === 1 ? 'One ball left' : `${left} balls left`, 'orange');
      return;
    }
    if (this.game.match.phase === 'over') {
      this.banner(won ? 'You win!' : `${this.game.rival.short} wins`, `${e.score[0]} : ${e.score[1]}`, won ? 'gold' : 'blue', true);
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
          ? `${this.game.rival.short} showed off too early`
          : this.game.rewards.bonus
            ? `+${this.game.rewards.bonus} style points`
            : e.rally >= 5
              ? `${e.rally} shots`
              : '',
        'gold',
        e.rally >= 15,
      );
      this.game.buzz([14, 30, 14]);
    } else {
      const [t, sub] = LAST_WORDS[e.why];
      this.banner(
        t || `Point for ${this.game.rival.short}`,
        e.why === 'winner' && smashes(e.by) ? 'Keep the ball lower next time' : e.why === 'missed' ? MISSED[miss ?? 'idle'] : sub,
        'blue',
      );
      this.game.buzz(34);
    }
  }
  learnLag() {
    this.game.match.players[0].help.lag = this.game.saved.lag = this.delay.learn();
  }
}
