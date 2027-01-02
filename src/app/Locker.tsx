// My player: what they wear, their level, and the goals of the day. The player itself stands on the court above, drawn by the game.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Game } from '../game.ts';
import { points } from './calls.ts';
import { CARE, rests, type Tending } from '../care.ts';
import { PAY, TIMES, planAt, standing, type Haul } from '../profile.ts';
import { ITEMS, PARTS, giftsAt, idOf, lock, nameOf, write, type Lock as Locked, type Part } from '../wardrobe.ts';
import { Btn, type P } from './App.tsx';
import * as backup from './backup.ts';
import { Edit } from './fields.tsx';
import { Back, Ball, Check, Coin, Head, Lock, Paw, Spark, Swap } from './icons.tsx';
import { Plate, fit } from './plates.tsx';
import { PET_NAME } from './save.ts';
import { useUi } from './store.ts';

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
const Purse = ({ game }: P) => (
  <span className={`purse ${Math.max(game.saved.me.coins, game.saved.me.style) > 99999 ? 'long' : ''}`}>
    <Coins n={game.saved.me.coins} />
    <Style n={game.saved.me.style} />
  </span>
);
/** What came with a level and has not been looked at yet. */
const fresh = (game: Game) => ITEMS.filter(i => i.level && i.level > game.saved.me.seen && i.level <= game.me.level);

/** My name and my title, on a card at the end of a match. */
export const Mine = ({ game }: P) => (
  <p className="mineplate">
    {game.saved.name && <b className={fit(game.saved.name)}>{game.saved.name}</b>}
    <Plate id={game.plate} />
  </p>
);

/** On the title: the way to the locker. */
export function Badge({ game }: P) {
  const s = standing(game.saved.me.xp),
    left = game.me.goals.filter(g => !g.done).length;
  return (
    <button
      type="button"
      className="badge"
      aria-label={`My player. Level: ${s.n}. Coins: ${game.saved.me.coins}. Style points: ${game.saved.me.style}. Goals left today: ${left}`}
      onClick={() => game.fitting.locker()}
    >
      <Ring n={s.n} k={s.into / s.of} />
      <span>
        <b>My player</b>
        <Purse game={game} />
      </span>
      {fresh(game).length > 0 && <i className="fresh" />}
    </button>
  );
}

/** After a match or a run: what it has brought. */
export function Earned({ game, h, rally, titles = [] }: P & { h: Haul; rally?: boolean; titles?: readonly string[] }) {
  const [on, go] = useState(false),
    up = h.to.n > h.from.n,
    at = on ? h.to : h.from,
    gifts = up ? Array.from({ length: h.to.n - h.from.n }, (_, i) => giftsAt(h.from.n + 1 + i)).flat() : [];
  useEffect(() => {
    const t = setTimeout(() => go(true), 700);
    return () => clearTimeout(t);
  }, []);
  return (
    <button type="button" className={`earned ${up && on ? 'up' : ''}`} onClick={() => game.fitting.locker()} aria-label="My player">
      <Ring n={at.n} k={at.into / at.of} />
      <span>
        <b>
          {up && on ? `Level ${h.to.n}!` : `+${h.xp} XP`}
          {h.coins > 0 && <Coins n={h.coins} plus />}
          {h.style > 0 && <Style n={h.style} plus />}
        </b>
        {h.shots > 0 && (
          <small className="flair">
            {h.shots} style shot{h.shots > 1 && 's'}
            {h.times > 1 ? `, counted ×${h.times}` : `. ${TIMES.at(-1)![0]} in a ${rally ? 'run' : 'match'} count ×2`}
          </small>
        )}
        {h.goals.map(g => (
          <small key={g.id}>
            <Check />
            {g.text}
          </small>
        ))}
        {gifts.map(i => (
          <small key={i.id} className="gift">
            New: {i.name}
            {i.part === 'plate' && ' (title)'}
          </small>
        ))}
        {titles.map(t => (
          <small key={t} className="gift">
            New title: {t}
          </small>
        ))}
        {!h.goals.length && !gifts.length && !titles.length && !h.shots && (
          <small>
            {h.to.of - h.to.into} XP to level {h.to.n + 1}
          </small>
        )}
      </span>
    </button>
  );
}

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
function Thing({
  game,
  part,
  id,
  base,
  on,
  tried,
  late,
  fresh,
  onClick,
}: P & { part: Part; id: string; base: string; on: boolean; tried: boolean; late: number; fresh: boolean; onClick: () => void }) {
  const plate = part === 'plate',
    drawn = plate || part === 'body',
    [url, set] = useState(''),
    l = lock(part, id, game.fitting.mine);
  // One after the other, so that the player above does not stand still.
  useEffect(() => {
    if (drawn) return;
    let live = true;
    const t = setTimeout(
      () =>
        void game.chatter.studio().then(() => {
          if (live) set(game.fitting.thing(part, id));
        }),
      20 + late * 45,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [game, part, id, base, late, drawn]);
  return (
    <button type="button" className={`thing ${part} ${l ? 'shut' : ''} ${tried ? 'tried' : ''}`} aria-pressed={on} onClick={onClick}>
      {plate ? (
        <Plate id={id} />
      ) : (
        <>
          <span className="pic">
            {part === 'body' ? (
              <Head girl={id === 'girl'} />
            ) : url ? (
              <img src={url} alt="" draggable={false} />
            ) : (
              part === 'pet' && id === 'none' && <Paw />
            )}
          </span>
          <b>{nameOf(part, id).replace(/ (racket|Ponger|wreath)$/, '')}</b>
        </>
      )}
      {l ? (
        <Tag l={l} me={game.saved.me} />
      ) : on ? (
        <small className="on">
          <Check />
        </small>
      ) : fresh ? (
        <small className="new">New</small>
      ) : null}
    </button>
  );
}
const Tag = ({ l, me }: { l: NonNullable<Locked>; me: { coins: number; style: number } }) =>
  'style' in l ? (
    l.coins ? (
      <small className={`price ${me.coins >= l.coins || me.style >= l.style ? 'rich' : ''}`}>
        <Coin />
        {points(l.coins)}
      </small>
    ) : (
      <small className={`price ${me.style >= l.style ? 'rich' : ''}`}>
        <Spark />
        {points(l.style)}
      </small>
    )
  ) : (
    <small>
      <Lock />
      {'level' in l ? `Level ${l.level}` : 'deed' in l ? `${points(l.n)} of ${points(l.deed.need)}` : 'Tour'}
    </small>
  );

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
    name = tried ? nameOf(tried.part, tried.id) : '',
    { coins, style } = game.saved.me,
    buy = (by: 'coins' | 'style') => {
      if (game.fitting.buy(tried!.part, tried!.id, by)) done();
    };
  let is: ReactNode = idle ?? <p>Tap something to put it on. Swipe your player to see the back</p>;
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
        <b>{l.beat}'s racket</b> Beat {l.beat} on the tour and it's yours
      </p>
    );
  return <div className="till">{is}</div>;
}

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
/** Who stands behind the player, and how they are looked after. */
function Pets({ game, care, told }: P & { care: (by: Tending) => void; told: ReactNode }) {
  const c = game.fitting.care,
    now = Date.now(),
    pet = game.pet,
    name = pet && nameOf('pet', pet),
    base = write({ ...game.outfit, pet: 0 }),
    [, again] = useState(0),
    waits = (['pat', 'feed'] as const).map(w => rests(c, w, now)).filter(w => w > 0),
    next = waits.length ? Math.min(...waits) : 0;
  // Only when it would like something again, not every second: nobody has to watch a clock.
  useEffect(() => {
    if (!next) return;
    const t = setTimeout(() => again(n => n + 1), next + 200);
    return () => clearTimeout(t);
  }, [next]);
  const button = (by: Tending, text: string) => {
    const left = rests(c, by, now);
    return (
      <Btn kind="main" disabled={left > 0} onClick={() => care(by)}>
        <b>{text}</b>
        <small>{left > 0 ? `Again at ${clock(now + left)}` : c.n < CARE.paid ? `+${CARE.xp} XP` : 'Just for fun'}</small>
      </Btn>
    );
  };
  return (
    <div className="rack pets" data-scroll>
      {pet ? (
        <>
          <div className="care">
            {button('pat', 'Pet')}
            {button('feed', 'Feed')}
          </div>
          {told && <p className="told">{told}</p>}
          <div className="week">
            <span>
              <b>{c.met ? 'Done for this week!' : c.goal === 1 ? 'Once a day, 5 days a week' : `${c.goal} times a day, 5 days a week`}</b>
              <small>
                {c.met
                  ? c.goal < CARE.most
                    ? `Next week: ${c.goal + 1} times a day`
                    : "It doesn't get any harder than this"
                  : `Today ${Math.min(c.n, c.goal)} of ${c.goal}. Petting and feeding both count`}
              </small>
            </span>
            <i className="paws" role="img" aria-label={`${c.days} of ${CARE.days} days`}>
              {Array.from({ length: CARE.days }, (_, i) => (
                <span key={i} className={i < c.days ? 'on' : ''}>
                  <Paw />
                </span>
              ))}
            </i>
            <span className="pays">
              <small>{CARE.week.xp} XP</small>
              <Coins n={CARE.week.coins * c.goal} />
            </span>
          </div>
        </>
      ) : (
        <p className="told">Pick a pet to cheer for you at every match.</p>
      )}
      <h4>{name ? 'Pick another pet' : 'Pick your pet'}</h4>
      <div className="things" role="group" aria-label="Pet">
        {[...PARTS.pet.slice(1), 'none' as const].map((id, i) => (
          <Thing
            key={id}
            game={game}
            part="pet"
            id={id}
            base={base}
            on={id === (pet ?? 'none')}
            tried={false}
            late={i}
            fresh={false}
            onClick={() => game.fitting.tryOn('pet', id)}
          />
        ))}
      </div>
    </div>
  );
}

function Goals({ game }: P) {
  const s = standing(game.saved.me.xp),
    next = ITEMS.filter(i => i.level && i.level > s.n).sort((a, b) => a.level! - b.level!)[0],
    swaps = game.me.swaps,
    bonus = planAt(s.n).all,
    l = game.me.goals,
    all = l.every(g => g.done);
  return (
    <div className="rack goals" data-scroll>
      <div className="climb">
        <Ring n={s.n} k={s.into / s.of} />
        <span>
          <b>Level {s.n}</b>
          <i className="gauge">
            <i style={{ width: `${(s.into / s.of) * 100}%` }} />
          </i>
          <small>
            {points(s.of - s.into)} XP to level {s.n + 1}
            {next &&
              `. At level ${next.level}: ${giftsAt(next.level!)
                .map(i => i.name)
                .join(', ')}`}
          </small>
        </span>
      </div>
      <h4>
        {all ? 'All done for today!' : 'Goals for today'}
        <small>{all || !swaps ? 'New ones tomorrow' : swaps > 1 ? `You can swap ${swaps}` : 'You can swap one'}</small>
      </h4>
      {!all && (
        <p className="bonus">
          Finish all {l.length} to get <Coins n={bonus} plus />
        </p>
      )}
      <ul>
        {l.map(({ goal: g, n, done }) => (
          <li key={g.id} className={done ? 'done' : ''}>
            <span>
              <b>{g.text}</b>
              <i className="gauge">
                <i style={{ width: `${(n / g.need) * 100}%` }} />
              </i>
              <small>
                {done ? (
                  <>
                    <Check />
                    Done
                  </>
                ) : (
                  `${points(n)} of ${points(g.need)}`
                )}
              </small>
            </span>
            <span className="pays">
              <small>{PAY[g.tier].xp} XP</small>
              <Coins n={PAY[g.tier].coins} />
            </span>
            {!done && swaps > 0 && (
              <button
                type="button"
                className="swap"
                aria-label={`Another goal instead of: ${g.text}`}
                onClick={() => game.fitting.swapGoal(g.id)}
              >
                <Swap />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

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
