// The endless rally: who comes next, how hard they play, what the screen shows of the run, and what the journal keeps of it.
import { EXTRAS, PRAISE, points } from './calls.ts';
import { Brain, type Player as Style } from '../core/brain.ts';
import { suited } from '../core/help.ts';
import type { RunEvent } from '../core/run.ts';
import type { Entry } from './journal.ts';
import type { Best, Level } from './save.ts';
import type { RunResult, RunView, Tone } from './store.ts';
import { PLACES } from '../render/places.ts';
import { Director } from '../director.ts';
import { Road, type Stop } from '../road.ts';
import type { Game } from '../game.ts';

export class Endless {
  private readonly game: Game;
  road = new Road(1);
  stop1: Stop | null = null;
  /** Decides how hard the opponents of this run play, and what is written down about it. */
  boss = new Director([], 0, 1);
  notes = { from: 0, push: [] as number[], falls: [] as number[], second: 'none' as Entry['second'], lost: [] as string[] };
  /** The easiest difficulty this run was played on: that is where its record belongs. */
  runLevel: Level = 'normal';

  constructor(game: Game) {
    this.game = game;
  }

  /** How the opponent of stop s plays at this moment of the run. */
  private style(s: Stop): Style {
    return suited(this.boss.style(s, this.game.run!), this.game.saved.settings.level);
  }
  meet(s: Stop) {
    this.notes.push[s.n - 1] = Math.round(this.boss.push(s.n, this.game.run!) * 100) / 100;
    return new Brain(this.game.match, 1, this.style(s), this.game.seed++);
  }

  /** What stop n needs comes first. */
  ahead(n: number) {
    const s = this.road.stop(n),
      r = s.rival;
    this.game.chores.unshift(
      () => this.game.world.prepare(s.place),
      () => this.game.world.meet(r.look),
      () => {
        if (this.game.faces.has(r.id + true)) return false;
        this.game.face(r, true);
        return true;
      },
    );
  }
  view(o: Partial<RunView> = {}): RunView {
    const r = this.game.run!,
      was = this.game.ui.get().run;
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
  count(events: RunEvent[]) {
    if (!events.length) return;
    const o: Partial<RunView> = {},
      note = (text: string, tone: Tone) => {
        o.note = { id: this.game.ids++, text, tone };
      },
      calm = this.game.saved.settings.calm;
    let plus = 0,
      extra = '';
    for (const e of events) {
      this.game.sound.run(e);
      switch (e.type) {
        case 'gain':
          plus += e.points;
          extra = e.extra ? EXTRAS[e.extra] : '';
          break;
        case 'mult':
          this.game.world.wear(e.now);
          if (e.up) {
            this.game.buzz([10, 20, 14]);
            this.game.rewards.earn(this.game.me.best('mult', e.now));
          }
          break;
        case 'streak':
          plus += e.bonus;
          note(`${PRAISE[e.n] ?? 'What a run!'} ${e.n} in a row`, 'gold');
          if (e.n >= 20) this.game.world.arena.cheer(0.8);
          break;
        case 'beaten':
          plus += e.points;
          this.boss.won();
          this.game.rewards.earn(this.game.me.best('run', this.game.run!.beaten));
          break;
        case 'ball':
          note('You got a ball back!', 'green');
          break;
        case 'near':
          this.game.brains[0]?.tune(this.style(this.stop1!));
          if (e.k < 1) {
            const left = points(this.game.run!.goal - this.game.run!.score + 1);
            note(e.k === 0.9 && this.boss.fights ? `${left} to go. They try harder` : `${left} more for a new record`, 'orange');
          } else {
            note('New record!', 'gold');
            this.game.buzz([30, 40, 30, 40, 70]);
            this.game.world.arena.cheer(1);
            if (!calm) this.game.world.party();
          }
          break;
        case 'lost':
          this.boss.lost();
          this.notes.falls.push(this.stop1!.n);
          this.game.brains[0]?.tune(this.style(this.stop1!));
          if (e.streak >= 5) note(`That was ${e.streak} in a row`, 'blue');
          break;
        case 'end':
          break;
      }
    }
    if (plus) o.plus = { id: this.game.ids++, points: plus, extra };
    if (o.note) this.game.rewards.toldAt = this.game.t;
    this.game.ui.set({ run: this.view(o) });
  }
  note(end: Entry['end']) {
    const r = this.game.run!,
      n = this.game.commentary.stats,
      b = this.boss;
    this.game.journal.add({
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
      secs: Math.round(this.game.match.t),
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
  file(): RunResult {
    const r = this.game.run!,
      l = this.runLevel,
      was = this.game.saved.runs[l],
      one = { score: r.score, returns: r.returns, streak: r.longest, mult: r.best, beaten: r.beaten },
      old = was ?? { score: 0, returns: 0, streak: 0, mult: 1, beaten: 0 },
      better = (k: keyof Best) => !!was && one[k] > old[k];
    this.note(r.over ? 'over' : 'quit');
    const best: Best = {
      score: Math.max(old.score, one.score),
      returns: Math.max(old.returns, one.returns),
      streak: Math.max(old.streak, one.streak),
      mult: Math.max(old.mult, one.mult),
      beaten: Math.max(old.beaten, one.beaten),
    };
    this.game.saved.runs[l] = best;
    this.game.saved.played++;
    this.game.saved.best = Math.max(this.game.saved.best, r.returns);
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
}
