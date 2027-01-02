// Taking everything to another phone with a code.
import { useMemo, useState } from 'react';
import { standing } from '../profile.ts';
import * as backup from './backup.ts';
import { Btn, Coins, type P, Style } from './parts.tsx';

/** Progress as a code, to keep or to take to another phone. */
export function BackupPanel({ game }: P) {
  const code = useMemo(() => backup.pack(game.saved), [game]),
    [copied, copy] = useState<boolean | null>(null),
    [text, set] = useState(''),
    found = useMemo(() => (text.trim() ? backup.look(text) : null), [text]),
    ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    mine = standing(game.saved.me.xp).n;
  return (
    <>
      <p>
        Your level, coins, outfit and records are only saved on this phone.
        {ios ? " Safari may delete them if you don't play for a few weeks." : ''} With this code you can get them back, or move them to
        another phone.
      </p>
      {copied === false ? (
        <>
          <p className="bad">
            This browser won't let the game copy the code. Hold your finger on it, select all of it and copy it yourself.
          </p>
          <textarea rows={3} readOnly value={code} aria-label="My code" onFocus={e => e.currentTarget.select()} />
        </>
      ) : (
        <Btn
          kind="main"
          onClick={() => {
            const c = navigator.clipboard as Clipboard | undefined;
            if (c)
              c.writeText(code).then(
                () => copy(true),
                () => copy(false),
              );
            else copy(false);
          }}
        >
          <b>{copied ? 'Copied!' : 'Copy my code'}</b>
          <small>{copied ? 'Keep it safe and to yourself' : 'To keep, or for another phone'}</small>
        </Btn>
      )}
      <textarea
        rows={1}
        value={text}
        placeholder="Paste a code here"
        aria-label="Code from another phone"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={e => set(e.target.value.replace(/\s+/g, ''))}
      />
      {text.trim() &&
        (found ? (
          <>
            <p>
              This code has level {found.level}, <Coins n={found.coins} /> and <Style n={found.style} />. It replaces everything on this
              phone. If you want to keep your level {mine}, copy your own code first.
            </p>
            <Btn
              onClick={() => {
                if (backup.restore(text, game.saved)) location.reload();
              }}
            >
              <b>Replace my progress</b>
            </Btn>
          </>
        ) : (
          <p className="bad">This code isn't complete. Copy it again, from the first letter to the last.</p>
        ))}
    </>
  );
}
