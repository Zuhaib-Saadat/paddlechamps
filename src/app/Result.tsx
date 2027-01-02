import { useEffect, useState } from 'react';
import type { Game } from '../game.ts';
import { points } from './calls.ts';
import { RIVALS, type Rival } from '../roster.ts';
import { Back, Crown, Racket, Star } from './icons.tsx';
import type { Haul } from '../profile.ts';
import { useUi, type RunResult } from './store.ts';
import { OnlineResult } from './Stands.tsx';
import { Earned, Mine } from './Progress.tsx';
import { Btn, Face, Flip, LEVEL, type P } from './parts.tsx';

/** Counts up to n, so that the score feels earned. */
function useCount(n: number, secs = 0.9) {
  const [v, set] = useState(0);
  useEffect(() => {
    let id = 0;
    const t0 = performance.now(),
      f = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 1000 / secs));
        set(Math.round(n * (1 - (1 - k) ** 3)));
        if (k < 1) id = requestAnimationFrame(f);
      };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [n, secs]);
  return v;
}

function RunCard({ game, r, who, haul, titles }: { game: Game; r: RunResult; who: Rival; haul: Haul | null; titles: string[] }) {
  const shown = useCount(r.score),
    first = r.before === 0,
    near = !r.record && r.score >= r.before * 0.75,
    facts: [string, string, boolean][] = [
      ['Opponents beaten', String(r.beaten), r.news.beaten],
      ['Returns', String(r.returns), r.news.returns],
      ['Longest streak', String(r.streak), r.news.streak],
      ['Best multiplier', `×${r.mult}`, r.news.mult],
    ];
  return (
    <div className="screen result runs">
      <div className="side">
        <div className="body" data-scroll>
          <h2>
            {r.record ? (first ? 'First record!' : 'New record!') : near ? 'Not far off' : r.beaten >= 8 ? 'What a run!' : 'Your score'}
          </h2>
          <div className={`total ${r.record ? 'record' : ''}`}>
            <b className={r.score > 999999 ? 'long' : undefined}>{points(shown)}</b>
            <span>
              {r.record ? (
                first ? (
                  'Now try to beat it'
                ) : (
                  <>
                    <Crown />
                    Before: {points(r.before)}
                  </>
                )
              ) : (
                <>
                  <Crown />
                  {points(r.before)}
                  {near && ` (${points(r.before - r.score + 1)} short)`}
                </>
              )}
            </span>
          </div>
          <Mine game={game} />
          <div className="quote">
            <Face game={game} who={who} known />
            <blockquote>
              <b>
                {game.called(who)}, {r.place}
              </b>
              {who.won}
            </blockquote>
          </div>
          <dl>
            {facts.map(([k, v, n]) => (
              <div key={k} className={n ? 'new' : ''}>
                <dt>{k}</dt>
                <dd>
                  {n && <i>Best</i>}
                  {v}
                </dd>
              </div>
            ))}
          </dl>
          {haul && <Earned game={game} h={haul} titles={titles} rally />}
          {r.level !== 'normal' && <p className="job">{LEVEL[r.level]} has its own record</p>}
        </div>
        <div className="row">
          <Btn kind="round" label="Back to the start" onClick={() => game.title()}>
            <Back />
          </Btn>
          <Btn kind="main" onClick={() => void game.play('rally')}>
            <b>Play again</b>
          </Btn>
        </div>
        {game.lab && (
          <Btn onClick={() => game.panel('log')}>
            <b>Run log</b>
          </Btn>
        )}
      </div>
    </div>
  );
}

export function ResultCard({ game }: P) {
  const r = useUi(game.ui, u => u.result),
    who = useUi(game.ui, u => u.rival);
  if (!r || !who) return null;
  if (r.run) return <RunCard game={game} r={r.run} who={who} haul={r.haul} titles={r.titles} />;
  if (r.mode === 'friend') return <OnlineResult game={game} r={r} who={who} />;
  const facts: [string, string][] = [
    ['Perfect hits', `${r.perfect} of ${r.hits}`],
    ['Longest rally', String(r.longest)],
    ['Fastest shot', `${r.fastest} km/h`],
    ['Timing off by', `${r.timing} ms`],
  ];
  return (
    <div className="screen result">
      <div className="side">
        <div className="body" data-scroll>
          <h2>{r.mode === 'lesson' ? (r.flair ? "You've got style!" : "You're ready!") : r.won ? 'You win!' : `${who.short} wins`}</h2>
          {r.mode === 'match' && (
            <>
              <Mine game={game} />
              <div className="final">
                <Flip n={r.score[0]} />
                <i>:</i>
                <Flip n={r.score[1]} />
                {r.won && (
                  <span className="stars big">
                    {[1, 2, 3].map(i => (
                      <i key={i} className={i <= r.stars ? 'won' : ''} style={{ animationDelay: `${0.2 + i * 0.38}s` }}>
                        <Star on={i <= r.stars} />
                      </i>
                    ))}
                  </span>
                )}
              </div>
              <div className="quote">
                <Face game={game} who={who} known />
                <blockquote>
                  <b>{who.short}</b>
                  {r.won ? who.lost : who.won}
                </blockquote>
              </div>
              {!r.won && (
                <div className="tip">
                  <b>Tip</b> {who.tip}
                </div>
              )}
            </>
          )}
          {r.mode === 'lesson' ? (
            <p className="job">
              {r.flair
                ? 'You can use these in every match. In the endless rally each one that lands scores extra points.'
                : 'Now see how far you get. The first opponents go easy on you.'}
            </p>
          ) : (
            <dl>
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          )}
          {r.haul && <Earned game={game} h={r.haul} titles={r.titles} />}
          {r.racket && (
            <div className="prize">
              <Racket {...r.racket.look.racket} />
              <span>
                <b>You won {r.racket.short}'s racket</b>
                {r.unlocked && <small>Next up: {r.unlocked.name}</small>}
              </span>
            </div>
          )}
          {r.mode === 'lesson' && !r.flair && (
            <Btn onClick={() => void game.play('lesson', true)}>
              <b>Style shots</b>
              <small>Lessons for showing off</small>
            </Btn>
          )}
        </div>
        <div className="row">
          <Btn kind="round" label="Back to the start" onClick={() => game.title()}>
            <Back />
          </Btn>
          {r.mode === 'match' && r.won && who.id !== 'grand' ? (
            <Btn kind="main" onClick={() => game.versus(RIVALS[RIVALS.findIndex(x => x.id === who.id) + 1]!)}>
              <b>Next opponent</b>
            </Btn>
          ) : r.mode === 'lesson' ? (
            <Btn kind="main" onClick={() => void game.play('rally')}>
              <b>Endless rally</b>
            </Btn>
          ) : null}
          {r.mode !== 'lesson' && (
            <Btn kind={r.mode === 'match' && r.won ? '' : 'main'} onClick={() => void game.play(r.mode)}>
              <b>{r.mode === 'match' && !r.won ? 'Rematch' : 'Again'}</b>
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
}
