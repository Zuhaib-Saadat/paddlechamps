import { useEffect, useState } from 'react';
import { points } from './calls.ts';
import { RIVALS } from '../roster.ts';
import { PRETEND_SECS } from './ads.ts';
import { sum } from './journal.ts';
import { STEPS } from './lesson.ts';
import { useUi } from './store.ts';
import { Btn, Face, type P, Panel, isApple } from './parts.tsx';

export function PausePanel({ game }: P) {
  const friend = useUi(game.ui, u => u.mode) === 'friend',
    lobby = useUi(game.ui, u => u.club?.kind === 'lobby'),
    score = useUi(game.ui, u => u.run?.score ?? 0);
  return (
    <Panel title="Paused">
      {friend && (
        <p>
          The other player is waiting until you tap Continue. Then you'll play this point again. You can open settings and controls once
          you've left the match.
        </p>
      )}
      {game.controls.moves === 'tilt' && <p>Hold the phone however you like. That's your new middle once you tap Continue.</p>}
      <div className="stack">
        <Btn kind="main" onClick={() => game.resume()}>
          <b>Continue</b>
        </Btn>
        {!friend && (
          <>
            <Btn onClick={() => game.panel('guide')}>
              <b>Controls</b>
            </Btn>
            <Btn onClick={() => game.panel('settings')}>
              <b>Settings</b>
            </Btn>
          </>
        )}
        <Btn onClick={() => game.quit()}>
          <b>{friend ? 'Leave the match' : 'Leave'}</b>
          {friend && lobby ? <small>Back to the lobby</small> : score > 0 && <small>Your score still counts</small>}
        </Btn>
      </div>
    </Panel>
  );
}

export function LearnPanel({ game }: P) {
  const done = game.saved.learned,
    basics = (
      <Btn kind={done ? '' : 'main'} onClick={() => void game.play('lesson')}>
        <b>The basics</b>
        <small>{done ? `${STEPS.length} short lessons` : 'Start here, it only takes three minutes'}</small>
      </Btn>
    );
  return (
    <Panel title="Learn to play" onClose={() => game.closePanel()}>
      <div className="stack">
        {!done && basics}
        <Btn kind={done ? 'main' : ''} onClick={() => void game.play('lesson', true)}>
          <b>Style shots</b>
          <small>Around the world, snake and jump smash</small>
        </Btn>
        {done && basics}
        <Btn onClick={() => game.panel('rules')}>
          <b>How it works</b>
          <small>Stars, XP, coins, goals and pets</small>
        </Btn>
      </div>
    </Panel>
  );
}

export function SensorPanel({ game }: P) {
  const ios = isApple();
  return (
    <Panel title="No motion sensor">
      <p>
        {!isSecureContext
          ? 'Your phone only shares its motion sensor with secure pages. Open the address that starts with https.'
          : ios
            ? 'Your phone needs your permission before you can play by turning it. Close this tab, open the game again and say yes when it asks.'
            : "This browser doesn't share the motion sensor. In Chrome, go to Site settings, then Motion sensors, and allow it."}
      </p>
      <div className="stack">
        <Btn kind="main" onClick={() => game.sensorSkip()}>
          <b>Play with a thumb stick</b>
        </Btn>
        <Btn onClick={() => void game.sensorAgain()}>
          <b>Try the sensor again</b>
        </Btn>
      </div>
    </Panel>
  );
}

/** Covers everything, as a real one would. Closing it early means no extra ball. */
export function PretendAd({ game }: P) {
  const who = RIVALS[1]!,
    [left, set] = useState(PRETEND_SECS);
  useEffect(() => {
    const t = setInterval(() => set(n => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="advert">
      <div className="top">
        <span>Pretend ad, {left} s</span>
        <Btn kind="round" label="Close without the extra ball" onClick={() => game.results.closeAd()}>
          ✕
        </Btn>
      </div>
      <Face game={game} who={who} known />
      <h2>Polly's Parcels</h2>
      <p>We run, so you don't have to.</p>
      <small>Your advert would play here.</small>
      <i className="bar" style={{ animationDuration: `${PRETEND_SECS}s` }} />
    </div>
  );
}

/** For whoever works on the difficulty: what the director did in the last runs, and the numbers to copy. */
export function LogPanel({ game }: P) {
  const [copied, set] = useState(false),
    [sure, ask] = useState(false),
    l = game.journal.list,
    s = sum(l),
    pct = (n: number) => `${Math.round(n * 100)}%`,
    MOODS = { open: 'generous', even: 'even', stiff: 'stiff' };
  return (
    <Panel title="Run log" wide onClose={() => game.closePanel()}>
      <p>
        {l.length
          ? `${s.runs} runs, half of them longer than ${Math.round(s.secs)} s. Records ${pct(s.records)}, close ${pct(s.close)}, given up ${pct(s.quit)}, another run within 15 minutes ${pct(s.again)}.`
          : 'No runs yet.'}
      </p>
      <div className="log" data-scroll>
        <table>
          <thead>
            <tr>
              <th>Mood</th>
              <th>Score</th>
              <th>Of record</th>
              <th>Beaten</th>
              <th>Form</th>
              <th>Opponents</th>
            </tr>
          </thead>
          <tbody>
            {l
              .slice(-30)
              .reverse()
              .map(e => (
                <tr key={e.from}>
                  <td>{MOODS[e.mood]}</td>
                  <td>{points(e.score)}</td>
                  <td>{e.goal ? pct(e.score / e.goal) : '-'}</td>
                  <td>
                    {e.beaten}
                    {e.end === 'quit' ? ' (left)' : ''}
                  </td>
                  <td>{e.form}</td>
                  <td>{e.push.map(p => (p > 0 ? '+' : '') + Math.round(p * 100)).join(' ')}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {l.length > 0 && (
        <Btn
          onClick={() =>
            void navigator.clipboard?.writeText(JSON.stringify(l)).then(
              () => set(true),
              () => {},
            )
          }
        >
          <b>{copied ? 'Copied' : 'Copy all numbers'}</b>
        </Btn>
      )}
      {l.length > 0 && (
        <Btn
          onClick={() => {
            if (sure) game.journal.clear();
            ask(!sure);
          }}
        >
          <b>{sure ? 'Really? Tap again' : 'Forget these runs'}</b>
        </Btn>
      )}
    </Panel>
  );
}
