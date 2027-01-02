// The first page of the very first start: when were you born? See age.ts for why it is asked like this.
import { useRef, useState, type KeyboardEvent } from 'react';
import { MONTHS, ONLINE_FROM, years } from './age.ts';
import { Btn, type P, Panel } from './parts.tsx';

/** A dial that is turned with the thumb. At the top, where it starts, nothing is chosen. */
function Dial({ game, label, of, onTurn }: P & { label: string; of: readonly (string | number)[]; onTurn: (i: number) => void }) {
  const el = useRef<HTMLDivElement>(null),
    [at, set] = useState(0),
    high = () => el.current!.scrollHeight / (of.length + 5), // two empty rows above and below
    go = (i: number) => el.current!.scrollTo({ top: Math.max(0, Math.min(of.length, i)) * high(), behavior: 'smooth' }),
    turned = () => {
      const i = Math.max(0, Math.min(of.length, Math.round(el.current!.scrollTop / high())));
      if (i === at) return;
      set(i);
      onTurn(i);
      game.buzz(4);
    },
    key = (e: KeyboardEvent) => {
      const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key];
      if (!by) return;
      e.preventDefault();
      go(at + by);
    };
  return (
    <div
      className="dial"
      ref={el}
      data-scroll
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={of.length}
      aria-valuenow={at}
      aria-valuetext={at ? String(of[at - 1]) : 'Not chosen yet'}
      onScroll={turned}
      onKeyDown={key}
    >
      <i />
      <i />
      {[label, ...of].map((v, i) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: a shortcut for the finger, the keys turn the dial itself
        // biome-ignore lint/a11y/useKeyWithClickEvents: as above
        <span key={v} className={i === at ? 'on' : ''} data-none={!i || undefined} onClick={() => go(i)}>
          {v}
        </span>
      ))}
      <i />
      <i />
    </div>
  );
}

export function AgePage({ game }: P) {
  const [l] = useState(() => years()),
    [m, setM] = useState(0),
    [y, setY] = useState(0);
  return (
    <Panel title="When were you born?">
      <p>Everybody gets asked this once. Your answer stays on this phone.</p>
      <div className="dials">
        <Dial game={game} label="Month" of={MONTHS} onTurn={setM} />
        <Dial game={game} label="Year" of={l} onTurn={setY} />
      </div>
      <Btn kind="main" disabled={!m || !y} onClick={() => game.company.told({ y: l[y - 1]!, m })}>
        <b>Done</b>
      </Btn>
    </Panel>
  );
}

/** For somebody who is too young: right after the answer, never before it (a question that says what it is for invites wrong answers), and for the link of a friend. */
export const TooYoung = ({ game }: P) => (
  <Panel title="Playing online" onClose={() => game.closePanel()}>
    <p>
      Online play is for players aged {ONLINE_FROM} and over. Others can see your name there, and the phones connect to each other, so for
      your safety it stays closed until you're old enough.
    </p>
    <p>You can play everything else in the game.</p>
    <Btn kind="main" onClick={() => game.closePanel()}>
      <b>OK</b>
    </Btn>
  </Panel>
);
