// My player: what they wear, their level, and the goals of the day. The player itself stands on the court above, drawn by the game.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { points } from './calls.ts';
import type { Tending } from '../care.ts';
import { SECRET } from '../roster.ts';
import { PARTS, idOf, lock, nameOf, write, type Part } from '../wardrobe.ts';
import { Edit } from './fields.tsx';
import { Back, Ball } from './icons.tsx';
import { Plate } from './plates.tsx';
import { PET_NAME } from './save.ts';
import { useUi } from './store.ts';
import { Btn, Coins, type P, Style } from './parts.tsx';
import { Pets } from './Pets.tsx';
import { Goals, fresh } from './Progress.tsx';
import { Thing } from './Thing.tsx';
import { Purse } from './parts.tsx';

type Shelf = [Part, string?];

const PAGES: readonly [string, readonly Shelf[]][] = [
  ['Title', [['plate']]],
  ['Me', [['body'], ['skin', 'Skin'], ['eyes', 'Eyes']]],
  ['Hair', [['hair'], ['tint', 'Colour']]],
  ['Face', [['face']]],
  ['Hat', [['head'], ['extra', 'Colour']]],
  ['Neck', [['neck'], ['extra', 'Colour']]],
  ['Top', [['shirt'], ['top', 'Colour'], ['trim', 'Second colour']]],
  ['Legs', [['bottom'], ['legs', 'Colour']]],
  ['Shoes', [['feet'], ['shoes', 'Colour']]],
  ['Racket', [['racket']]],
  ['Trail', [['trail']]],
  ['Dance', [['dance']]],
];

/** These are only colours: a round spot says everything. */
const DOTS: ReadonlySet<Part> = new Set<Part>(['skin', 'tint', 'top', 'trim', 'legs', 'shoes', 'extra']);

type Tab = 'wear' | 'pet' | 'goals';

let lastTab: Tab = 'wear',
  lastPage = 1;

export function Locker({ game }: P) {
  useUi(game.ui, u => u.saved);
  const [tab, go] = useState(lastTab),
    [page, turn] = useState(lastPage),
    [tried, attempt] = useState<{ part: Part; id: string } | null>(null),
    drag = useRef<number | null>(null),
    still = useRef<number | null>(null),
    [told, tell] = useState<ReactNode>(null);
  // Somebody in the lobby would like to play.
  const foe = useUi(game.ui, u => (u.club?.foe && (u.club.wants || u.club.foe.ready) ? u.club.foe.name : null)),
    lobby = useUi(game.ui, u => u.club !== null);
  const shelves = PAGES[page]![1],
    what = tab === 'wear' ? shelves[0]![0] : tab === 'pet' ? 'pet' : null,
    news = useMemo(() => fresh(game), [game]);
  useEffect(() => {
    attempt(null);
    game.fitting.undress(what);
  }, [game, what]);
  // The outfit from before, for as long as this page is open and nothing else was chosen.
  const [before, mark] = useState<string | null>(null);
  useEffect(() => mark(null), [what]);
  const pick = (part: Part, id: string) => {
    mark(null);
    game.fitting.tryOn(part, id);
    attempt(lock(part, id, game.fitting.mine) ? { part, id } : null);
  };
  const care = (by: Tending) => {
    const r = game.fitting.lookAfter(by);
    if (r)
      tell(
        r.title ? (
          <>
            <b>{r.title}</b> is now one of your titles
          </>
        ) : r.level ? (
          <>
            <b>Level {r.level}!</b>
          </>
        ) : r.won ? (
          <>
            <b>That makes five days!</b> <Coins n={r.coins} plus /> +{r.xp} XP
          </>
        ) : null,
      );
  };
  return (
    <div className="screen locker">
      <header>
        <Btn kind="round" label={lobby ? 'Back to the lobby' : 'Back'} onClick={() => game.back()}>
          <Back />
        </Btn>
        <div className="pick" role="tablist">
          {(
            [
              ['wear', 'Locker'],
              ['pet', 'Pet'],
              ['goals', 'Goals'],
            ] as const
          ).map(([v, name]) => (
            <button
              type="button"
              role="tab"
              key={v}
              aria-selected={v === tab}
              onClick={() => {
                game.sound.click('soft');
                lastTab = v;
                tell(null);
                go(v);
              }}
            >
              {name}
              {v === 'pet' && !game.pet && tab !== 'pet' && <i className="fresh" />}
            </button>
          ))}
        </div>
        <Purse game={game} />
      </header>
      <div
        className="stand"
        data-ui
        aria-hidden
        onPointerDown={e => {
          drag.current = still.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (drag.current === null) return;
          if (still.current !== null && Math.abs(e.clientX - still.current) > 8) still.current = null;
          game.fitting.spin((e.clientX - drag.current) * 0.012);
          drag.current = e.clientX;
        }}
        onPointerUp={e => {
          drag.current = null;
          if (still.current !== null && game.fitting.touch(e)) care('pat');
          still.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      />
      <div className="whoami">
        {tab === 'pet' && game.pet ? (
          <Edit
            key={game.pet}
            id="petname"
            label="Your pet's name"
            value={game.fitting.petName}
            empty="Name your pet"
            most={PET_NAME}
            done={v => game.fitting.callPet(v)}
          />
        ) : (
          <>
            <Edit id="name" label="Your name" value={game.saved.name} empty="Your name" most={14} done={v => game.lobby.rename(v)} />
            <Plate id={tried?.part === 'plate' ? tried.id : game.plate} />
          </>
        )}
      </div>
      {foe && (
        <button type="button" className="ready" onClick={() => game.back()}>
          <b>{foe}</b> is ready to play
          <Ball />
        </button>
      )}
      <section className="shelf">
        {tab === 'goals' ? (
          <Goals game={game} />
        ) : tab === 'pet' ? (
          <Pets game={game} care={care} told={told} />
        ) : (
          <>
            <nav className="pages">
              {PAGES.map(([name, l], i) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={i === page}
                  onClick={() => {
                    game.sound.click('soft');
                    lastPage = i;
                    turn(i);
                  }}
                >
                  {name}
                  {news.some(n => n.part === l[0]![0]) && <i className="fresh" />}
                </button>
              ))}
            </nav>
            <div className="rack" data-scroll key={page}>
              {shelves.map(([part, name]) => (
                <Row
                  key={part}
                  game={game}
                  part={part}
                  name={name}
                  tried={tried?.part === part ? tried.id : null}
                  pick={pick}
                  news={news.map(n => n.id)}
                />
              ))}
            </div>
            <Till
              game={game}
              tried={tried}
              done={() => attempt(null)}
              idle={
                what === 'body' ? (
                  <Btn
                    onClick={() => {
                      const was = game.fitting.plainLook(before);
                      mark(before === null ? was : null);
                    }}
                  >
                    <b>{before === null ? 'Default look' : 'Undo'}</b>
                    <small>{before === null ? 'You keep everything you own' : 'Puts your outfit back on'}</small>
                  </Btn>
                ) : null
              }
            />
          </>
        )}
      </section>
    </div>
  );
}

/** Everything one part of the outfit can be. */
function Row({
  game,
  part,
  name,
  tried,
  pick,
  news,
}: P & { part: Part; name: string | undefined; tried: string | null; pick: (part: Part, id: string) => void; news: readonly string[] }) {
  const o = game.outfit,
    on = idOf(o, part),
    base = write({ ...o, [part]: 0 });
  return (
    <>
      {name && <h4>{name}</h4>}
      <div className={DOTS.has(part) ? 'spots' : 'things'} role="group" aria-label={name ?? part}>
        {PARTS[part].map((id, i) =>
          DOTS.has(part) ? (
            <button
              type="button"
              key={id}
              aria-label={`${name ?? 'Skin'} ${i + 1}`}
              aria-pressed={id === on}
              style={{ '--c': id } as CSSProperties}
              onClick={() => pick(part, id)}
            />
          ) : (
            <Thing
              key={id}
              game={game}
              part={part}
              id={id}
              base={base}
              on={id === on}
              tried={id === tried}
              late={i}
              fresh={news.includes(id)}
              onClick={() => pick(part, id)}
            />
          ),
        )}
      </div>
    </>
  );
}

/** What to do about something that is only being tried on. */
function Till({
  game,
  tried,
  done,
  idle,
}: P & {
  tried: { part: Part; id: string } | null;
  done: () => void;
  /** Instead of the hint, when nothing is being tried on. */
  idle: ReactNode;
}) {
  const l = tried && lock(tried.part, tried.id, game.fitting.mine),
    name = tried ? nameOf(tried.part, tried.id, game.saved.stars) : '',
    { coins, style } = game.saved.me,
    buy = (by: 'coins' | 'style') => {
      if (game.fitting.buy(tried!.part, tried!.id, by)) done();
    };
  let is: ReactNode = idle ?? <p>Tap something to try it on, and swipe your player to see the back</p>;
  if (l && 'style' in l) {
    const short = (l.coins === null || coins < l.coins) && style < l.style; // neither the one nor the other
    is = (
      <>
        <p>
          <b>{name}</b>
          {short ? (
            l.coins === null ? (
              <>
                This one costs style points. You need <Style n={l.style - style} /> more
              </>
            ) : (
              <>
                You need <Coins n={l.coins - coins} /> or <Style n={l.style - style} /> more
              </>
            )
          ) : l.coins === null ? (
            'This one costs style points'
          ) : (
            'Pay with coins or with style points'
          )}
        </p>
        {!short && (
          <div className="pay">
            {l.coins !== null && (
              <Btn kind="main" disabled={coins < l.coins} label={`Buy for ${l.coins} coins`} onClick={() => buy('coins')}>
                <Coins n={l.coins} />
              </Btn>
            )}
            <Btn kind="main star" disabled={style < l.style} label={`Buy for ${l.style} style points`} onClick={() => buy('style')}>
              <Style n={l.style} />
            </Btn>
          </div>
        )}
      </>
    );
  } else if (l && 'level' in l)
    is = (
      <p>
        <b>{name}</b> You get this at level {l.level}. You're at level {game.me.level} now
      </p>
    );
  else if (l && 'deed' in l)
    is = (
      <p>
        <b>{name}</b> {l.deed.text}
        {l.deed.need > 1 && ` (${points(l.n)} so far)`}. Then{' '}
        {l.then ? (
          <>
            you can buy it for <Style n={l.then} />
          </>
        ) : (
          "it's yours"
        )}
      </p>
    );
  else if (l)
    is = (
      <p>
        <b>{name === SECRET ? 'A secret racket' : `${name}'s racket`}</b> Beat {l.beat} on the tour and it's yours
      </p>
    );
  return <div className="till">{is}</div>;
}
