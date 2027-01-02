import type { Game } from '../game.ts';
import { points } from './calls.ts';
import { RIVALS, type Rival } from '../roster.ts';
import { EMOTES } from '../emotes.ts';
import { useEffect, useState, type ReactNode } from 'react';
import { Coin, Spark } from './icons.tsx';

export type P = { game: Game };

export const Btn = ({
  kind = '',
  onClick,
  children,
  label,
  disabled,
}: {
  kind?: string;
  onClick: () => void;
  children: ReactNode;
  label?: string;
  disabled?: boolean;
}) => (
  <button type="button" className={`btn ${kind}`} onClick={onClick} aria-label={label} disabled={disabled}>
    {children}
  </button>
);

export function Face({ game, who, known }: { game: Game; who: Rival; known: boolean }) {
  const [url, set] = useState<string | null>(null);
  // One after the other, so that opening the page does not stutter.
  useEffect(() => {
    const t = setTimeout(() => set(game.face(who, known)), 30 + RIVALS.indexOf(who) * 60);
    return () => clearTimeout(t);
  }, [game, who, known]);
  return (
    <div className="face" style={{ background: known ? who.color : '#8b97b8' }}>
      {url && <img src={url} alt="" draggable={false} />}
    </div>
  );
}

export const Flip = ({ n }: { n: number }) => (
  <span className="flip">
    <b key={n}>{n}</b>
  </span>
);

/** The picture of a sticker or a move. It is drawn by the game when it is first needed, one after the other. */
export function Pic({ game, n, late = 0 }: P & { n: number; late?: number }) {
  const e = EMOTES.get(n)!,
    look = game.saved.outfit,
    [url, set] = useState(() => (game.chatter.stickerReady(n) ? game.chatter.sticker(n) : ''));
  useEffect(() => {
    if (!e.pose) return;
    if (game.chatter.stickerReady(n)) return set(game.chatter.sticker(n));
    let t: ReturnType<typeof setTimeout> | undefined,
      on = true;
    void game.chatter.studio().then(() => {
      if (on) t = setTimeout(() => set(game.chatter.sticker(n)), late * 50);
    });
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [game, n, late, look, e.pose]);
  return e.pose ? (
    <span className="pic">{url && <img src={url} alt="" draggable={false} />}</span>
  ) : (
    <span className="emoji">{e.text}</span>
  );
}

export const LEVEL = { easy: 'Relaxed', normal: 'Normal', pro: 'Pro' } as const;

export function Panel({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="veil">
      <section className={`panel ${wide ? 'wide' : ''}`} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          {onClose && (
            <Btn kind="round small" label="Close" onClick={onClose}>
              ×
            </Btn>
          )}
        </header>
        {children}
      </section>
    </div>
  );
}

export function Pick<T extends string | number | boolean>({
  value,
  options,
  onPick,
}: {
  value: T;
  options: [T, string][];
  onPick: (v: T) => void;
}) {
  return (
    <div className="pick" role="group">
      {options.map(([v, name]) => (
        <button type="button" key={String(v)} aria-pressed={v === value} onClick={() => onPick(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export const Row = ({ name, note, children }: { name: string; note?: string; children: ReactNode }) => (
  <div className="set">
    <span>
      {name}
      {note && <small>{note}</small>}
    </span>
    {children}
  </div>
);

/** The level in a ring that fills up to the next one. */
export const Ring = ({ n, k }: { n: number; k: number }) => (
  <i className="ring">
    <svg viewBox="0 0 48 48" aria-hidden>
      <circle cx="24" cy="24" r="20" />
      <circle cx="24" cy="24" r="20" className="full" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(1, k)) * 100} 100`} />
    </svg>
    <b className={n > 99 ? 'long' : ''}>{n}</b>
  </i>
);

/** The level of somebody else, next to their name. */
export const Rank = ({ n }: { n: number }) =>
  n > 0 ? (
    <i className="rank" role="img" aria-label={`level ${n}`}>
      {n}
    </i>
  ) : null;

export const Style = ({ n, plus }: { n: number; plus?: boolean }) => (
  <em className="style" role="img" aria-label={`Style points: ${n}`}>
    <Spark />
    {plus && '+'}
    {points(n)}
  </em>
);

export const Coins = ({ n, plus }: { n: number; plus?: boolean }) => (
  <em className="style coins" role="img" aria-label={`Coins: ${n}`}>
    <Coin />
    {plus && '+'}
    {points(n)}
  </em>
);
/** Both purses. */
export const Purse = ({ game }: P) => (
  <span className={`purse ${Math.max(game.saved.me.coins, game.saved.me.style) > 99999 ? 'long' : ''}`}>
    <Coins n={game.saved.me.coins} />
    <Style n={game.saved.me.style} />
  </span>
);
