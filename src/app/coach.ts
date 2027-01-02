// Leads through the lessons, and gives a new player a hint when something goes wrong.
import { Brain } from '../core/brain.ts';
import { LOW } from './lesson.ts';
import type { Game } from '../game.ts';

export class Coach {
  private readonly game: Game;
  spotX = 0;
  nudged = 0;

  constructor(game: Game) {
    this.game = game;
  }

  /** Did the thumb begin where it hides nothing? If not, a friendly word; the swipe counts all the same. */
  where() {
    const low = !this.game.controls.tall || this.game.controls.moves === 'keys' || this.game.controls.from >= LOW,
      l = this.game.lesson;
    if (l) {
      l.low = low;
      return;
    }
    if (low || this.nudged >= 3 || this.game.saved.seen.zone >= 9 || this.game.ui.get().zone) return;
    this.nudged++;
    this.game.saved.seen.zone++;
    this.game.ui.set({ zone: 'nudge' });
    this.game.later(2600, () => this.game.ui.set({ zone: null }));
  }

  /** What to do with a ball that is not like the others, the first few times one comes. */
  explain() {
    const inc = this.game.match.incoming[0],
      seen = this.game.saved.seen,
      keys = this.game.controls.moves === 'keys',
      stick = this.game.controls.moves === 'stick';
    if (!inc || this.game.lesson || this.game.ui.get().zone) return;
    if (inc.tall && seen.high < 4) {
      seen.high++;
      this.game.ui.set({ hint: 'High ball! Stand in the circle and wait for the ring' });
    } else if (inc.tall && inc.deep && seen.snake < 3) {
      seen.snake++;
      this.game.ui.set({ hint: 'Step into the purple circle, let it drop and draw an S' });
    } else if (!inc.tall && inc.z < 0.9 && seen.short < 4) {
      seen.short++;
      this.game.ui.set({
        hint: keys
          ? 'Short ball! Hold W to lean in'
          : stick
            ? 'Short ball! Push the stick up to lean in'
            : 'Short ball! Tip the phone forward to lean in',
      });
    }
  }
  stepIn() {
    const l = this.game.lesson!,
      s = l.step,
      m = this.game.match;
    m.onlyServer = s.server ?? 1;
    m.coach = 1;
    this.game.brains = s.style ? [new Brain(m, 1, s.style, this.game.seed++)] : [];
    if (l.n) m.again();
    this.game.world.spot(l.spot);
    m.players[0].help.style = !!s.flair;
    this.game.world.teach = s.show === 'snake';
    this.showLesson();
    this.game.chatter.saidAt = -9;
    if (s.says) {
      this.game.idle.begin(m.t);
      this.game.ui.set({ quick: null, tray: false });
      if (s.says === 'any') this.game.chatter.offer('start', 300);
    }
    if (s.style) this.game.ui.set({ rally: 0 });
    this.game.ui.set({ zone: s.low && this.game.controls.tall && this.game.controls.moves !== 'keys' ? 'show' : null });
  }
  oops(why: 'early' | 'late' | 'reach', dizzy = false) {
    const p = this.game.match.players[0];
    this.game.buzz([10, 30, 10]);
    this.game.commentary.say(
      p.x,
      1.35,
      p.z - 0.3,
      why === 'early' ? 'Too early!' : why === 'late' ? 'Too late!' : 'Out of reach!',
      'red',
      dizzy ? "And now you're dizzy" : '',
    );
  }
  showLesson() {
    const l = this.game.lesson!,
      s = l.step;
    this.game.ui.set({
      lesson: {
        n: l.n + 1,
        of: l.steps.length,
        title: s.title,
        text:
          l.nudge && (s.flair || this.game.controls.moves !== 'keys')
            ? l.nudge
            : this.game.controls.moves === 'keys' && s.keys
              ? s.keys
              : s.text,
        need: s.need,
        done: l.done,
        show: l.show,
        praise: l.praise > 0,
      },
    });
  }
  learn() {
    const l = this.game.lesson!,
      p = this.game.match.players[0];
    if (l.praise > 0) return;
    if (l.reach(p.x, p.z)) {
      this.game.sound.spot();
      this.game.buzz(12);
      this.game.world.fx.confetti(p.x, 0.3, p.z, 12, 0.5);
      this.game.world.spot(l.spot);
      if (l.complete) this.praise();
      else this.showLesson();
    }
    const u = this.game.ui.get().lesson;
    if (u && (u.done !== l.done || (l.nudge && u.text !== l.nudge && (l.step.flair || this.game.controls.moves !== 'keys'))))
      this.showLesson();
  }
  praise() {
    const l = this.game.lesson!;
    l.praise = 1;
    this.showLesson();
    this.game.world.spot(null);
    this.game.sound.cheer(0.5);
    this.game.commentary.banner(['Lovely!', "That's it!", 'Great!', "You've got it!", 'Brilliant!'][l.n % 5]!, '', 'gold');
    this.game.later(1500, () => this.nextStep());
  }
  nextStep() {
    const l = this.game.lesson;
    if (!l) return;
    l.praise = 0;
    if (l.next()) return this.stepIn();
    this.game.lesson = null;
    this.game.world.teach = false;
    if (!this.game.flair) this.game.saved.learned = true;
    this.game.world.confetti();
    this.game.world.cast[0]!.play('cheer', 99);
    this.game.brains = [];
    this.game.match.again();
    this.game.results.finish();
  }
  skipStep() {
    this.game.sound.click('soft');
    this.game.clear();
    const l = this.game.lesson;
    if (l) {
      l.praise = 0;
      this.nextStep();
    }
  }
}
