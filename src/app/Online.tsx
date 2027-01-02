// Everything about playing against real people: friends in a lobby, or somebody unknown.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { EMOTES, LOBBY, STANDS, STICKERS, TYPING } from '../emotes.ts';
import { PLACES, type PlaceId } from '../render/places.ts';
import { EMOJI } from '../render/stand.ts';
import type { Rival } from '../roster.ts';
import { Btn, Face, Flip, Pic, type P } from './App.tsx';
import { STRANGERS, type ClubView } from './club.ts';
import { Edit, Field } from './fields.tsx';
import { Befriend, FriendList, Meet } from './Friends.tsx';
import { Back, Ball, Crown, Gear, Shirt, Smile } from './icons.tsx';
import { Earned, Mine, Rank } from './Locker.tsx';
import { Plate, PlateArt, fit, plateOf } from './plates.tsx';
import type { PersonView, Talk } from '../net/meeting.ts';
import { read } from '../wardrobe.ts';
import { useUi, type Bubble, type Quip, type Result, type Wait } from './store.ts';

const lineChange = (f: () => void) => {
  addEventListener('online', f);
  addEventListener('offline', f);
  return () => {
    removeEventListener('online', f);
    removeEventListener('offline', f);
  };
};

export function Online({ game }: P) {
  const net = useSyncExternalStore(lineChange, () => navigator.onLine);
  return (
    <div className="screen meet">
      <header>
        <Btn kind="round" label="Back" onClick={() => game.title()}>
          <Back />
        </Btn>
        <h2>Play online</h2>
        <Btn kind="round" label="Settings and controls" onClick={() => game.panel('settings')}>
          <Gear />
        </Btn>
      </header>
      <div className="choice">
        {!net && (
          <p className="howto">
            <b>Your phone is offline.</b> You need internet to play with friends. Everything else works without it.
          </p>
        )}
        <Btn kind="main" onClick={() => game.lobby.enterLobby()}>
          <b>Lobby with friends</b>
          <small>Send a link. Winner stays on, the rest watch</small>
        </Btn>
        {STRANGERS ? (
          <Btn onClick={() => game.lobby.findAnybody()}>
            <b>Random opponent</b>
            <small>Anybody looking for a match right now</small>
          </Btn>
        ) : (
          <Btn kind="soon" disabled onClick={() => {}}>
            <b>Random opponent</b>
            <small>(Coming Soon)</small>
          </Btn>
        )}
        {!game.saved.learned && (
          <Btn onClick={() => void game.play('lesson')}>
            <b>Learn to play first</b>
            <small>Takes three minutes</small>
          </Btn>
        )}
      </div>
      <FriendList game={game} />
    </div>
  );
}

const HowTo = ({ game }: P) =>
  game.saved.learned ? null : (
    <p className="howto">
      <b>New here?</b> Turn the phone to run. Swipe up when the ring around the ball closes.
    </p>
  );

export function Lobby({ game }: P) {
  const c = useUi(game.ui, u => u.club),
    banner = useUi(game.ui, u => u.banner);
  if (!c) return null;
  const stop = c.state === 'gone' || c.state === 'full' || c.state === 'elsewhere',
    title = c.kind === 'lobby' && c.room && !stop ? houseName(c) : '',
    name = title || (c.kind === 'lobby' ? 'Lobby' : 'Random opponent'),
    long = name.length > 13;
  return (
    <div className={`screen meet ${c.kind === 'lobby' && !stop ? 'house' : ''}`}>
      <header>
        <Btn kind="round" label="Leave" onClick={() => game.back()}>
          <Back />
        </Btn>
        <h2 className={long ? 'long' : ''}>
          {title && c.room!.host === c.you ? (
            <Edit id="house" label="The name of this lobby" value={title} most={20} done={title => game.lobby.furnish({ title })} />
          ) : (
            name
          )}
        </h2>
        {c.state === 'offline' && <span className="off">No connection. Trying again…</span>}
        <Btn kind="round" label="Settings and controls" onClick={() => game.panel('settings')}>
          <Gear />
        </Btn>
      </header>
      {stop ? <Sorry game={game} c={c} /> : c.kind === 'lobby' ? <Friends game={game} c={c} /> : <Anybody game={game} c={c} />}
      {banner && (
        <div key={banner.id} className={`banner ${banner.tone}`} role="status">
          <b>{banner.text}</b>
          {banner.sub && <small>{banner.sub}</small>}
        </div>
      )}
    </div>
  );
}

function Sorry({ game, c }: P & { c: ClubView }) {
  const [t, s] =
    c.state === 'full'
      ? ['This lobby is full', 'It only has room for eight players. Try again later.']
      : c.state === 'elsewhere'
        ? ['Open somewhere else', 'This lobby is open in another tab on this phone.']
        : ['This lobby is closed', 'Ask your friend for a new link, or open a lobby yourself.'];
  return (
    <div className="search">
      <b>{t}</b>
      <p>{s}</p>
      <Btn kind="main" onClick={() => game.lobby.enterLobby()}>
        <b>Open a new lobby</b>
      </Btn>
      <Btn onClick={() => game.title()}>
        <b>Back to the start</b>
      </Btn>
    </div>
  );
}

const Gap = ({ gap }: { gap: number }) => (
  <div className="search">
    <b>Your versions don't match</b>
    <p>
      {gap > 0
        ? 'Your friend has a newer version of the game. Close this page and open the link again.'
        : 'Your friend has an older version of the game. Ask them to close the page and open the link again.'}
    </p>
  </div>
);
const PlayBtn = ({ game, c }: P & { c: ClubView }) => (
  <Btn kind="main go" onClick={() => void game.play('friend')}>
    <b>{c.room?.last ? 'Play next' : 'Play'}</b>
    <small>
      {c.foe!.apart ? `${c.foe!.name} is in another app` : c.wants || c.foe!.ready ? `${c.foe!.name} is ready` : `against ${c.foe!.name}`}
    </small>
  </Btn>
);

function Anybody({ game, c }: P & { c: ClubView }) {
  const [long, set] = useState(false);
  useEffect(() => {
    set(false);
    if (c.state !== 'looking') return;
    const t = setTimeout(() => set(true), 15000);
    return () => clearTimeout(t);
  }, [c.state]);
  if (c.state === 'left')
    return (
      <div className="search">
        <b>They've left</b>
        <p>Do you want to play somebody else?</p>
        <Btn kind="main" onClick={() => game.lobby.another()}>
          <b>Find another</b>
        </Btn>
      </div>
    );
  if (c.gap) return <Gap gap={c.gap} />;
  if (c.foe)
    return (
      <div className="search">
        <small>Your opponent</small>
        <b>
          {c.foe.name} <Rank n={read(c.foe.look).level} />
        </b>
        <Plate id={plateOf(c.foe.look)} />
        <HowTo game={game} />
        <PlayBtn game={game} c={c} />
        <Btn onClick={() => game.lobby.another()}>
          <b>Somebody else</b>
        </Btn>
      </div>
    );
  return (
    <div className="search">
      <i className="juggle">
        <Ball />
      </i>
      <b>Looking for somebody…</b>
      {long ? (
        <>
          <p>Nobody else is looking right now. You can keep waiting, or play with friends.</p>
          <Btn onClick={() => game.lobby.enterLobby()}>
            <b>Open a lobby</b>
          </Btn>
        </>
      ) : (
        <p>Keep this page open.</p>
      )}
    </div>
  );
}

const ARENAS = ['mix', ...Object.keys(PLACES)] as ('mix' | PlaceId)[];
/** Without a name of its own a lobby is called after its host. */
const houseName = (c: ClubView) => c.room!.title || `${c.room!.people.find(p => p.id === c.room!.host)?.name ?? 'The'}'s lobby`;
const nameOf = (c: ClubView, p: { id: string; name: string }) => (p.id === c.you ? 'You' : p.name);

/** Where the next match is played. The host leafs through the arenas, and everybody sees them behind the lobby. */
function Arena({ game, c }: P & { c: ClubView }) {
  const r = c.room!,
    host = r.host === c.you,
    i = Math.max(0, ARENAS.indexOf(r.arena as PlaceId)),
    is = ARENAS[i]!,
    go = (d: number) => game.lobby.furnish({ arena: ARENAS[(i + d + ARENAS.length) % ARENAS.length]! });
  return (
    <div className="arena" role="group" aria-label="Arena">
      {host && (
        <Btn kind="round small" label="Previous arena" onClick={() => go(-1)}>
          <Back />
        </Btn>
      )}
      <p aria-live="polite">
        <b>{is === 'mix' ? 'Surprise arena' : PLACES[is].name}</b>
        <small>
          {is === 'mix'
            ? 'A different one every match'
            : host
              ? 'You pick the arena'
              : `${r.people.find(p => p.id === r.host)?.name ?? 'The host'} picked it`}
        </small>
      </p>
      {host && (
        <Btn kind="round small next" label="Next arena" onClick={() => go(1)}>
          <Back />
        </Btn>
      )}
    </div>
  );
}

/** What has just happened, and who plays next. */
function News({ game, c }: P & { c: ClubView }) {
  const mine = useUi(game.ui, u => u.result),
    trip = useUi(game.ui, u => u.trip),
    way = useUi(game.ui, u => u.way),
    r = c.room!,
    [a, b] = r.people,
    l = r.last;
  if (!a || !b) return null;
  if (r.started)
    return (
      <div className="news">
        <small>{c.foe ? 'Your match is on' : 'Playing now'}</small>
        <div className="tally">
          <b>{nameOf(c, a)}</b>
          <Flip n={r.score[0]} />
          <Flip n={r.score[1]} />
          <b>{nameOf(c, b)}</b>
        </div>
      </div>
    );
  const next = (
    <p className={`next ${(c.foe ? c.foe.name : a.name + b.name).length > (c.foe ? 11 : 16) ? 'long' : ''}`}>
      <i>Next</i>
      {nameOf(c, a)} <small>against</small> {c.foe && b.id === c.you ? 'you' : b.name}
    </p>
  );
  if (!l) return <div className="news">{next}</div>;
  const you = l.won === c.you,
    in2 = you || l.lost === c.you,
    run = r.streak.id === l.won ? r.streak.n : 1;
  return (
    <div className="news" key={l.n}>
      <h3 className={!you && l.names[0].length > 9 ? 'long' : ''}>
        <Crown />
        {you ? 'You won!' : `${l.names[0]} won`}
      </h3>
      <div className="tally">
        <Flip n={l.score[0]} />
        <Flip n={l.score[1]} />
        <small>
          against {l.lost === c.you ? 'you' : l.names[1]}
          {run > 1 && (
            <>
              <br />
              {run} in a row
            </>
          )}
        </small>
      </div>
      {in2 && mine?.mode === 'friend' && (
        <p className="mine">
          {mine.haul &&
            `+${mine.haul.xp} XP${mine.haul.style ? `, +${mine.haul.style} style` : ''}${mine.haul.to.n > mine.haul.from.n ? `, level ${mine.haul.to.n}` : ''}. `}
          {mine.perfect} of {mine.hits} perfect{trip > 0 && `, ${trip} ms ${way}`}
        </p>
      )}
      {next}
    </div>
  );
}

/** The two on the court behind the lobby are the ones who play next: their names are above their heads. */
function Tag({ game, c, side, p }: P & { c: ClubView; side: 0 | 1; p: PersonView }) {
  const el = useRef<HTMLDivElement>(null);
  // Between the arena's name and what is written below; where there is no room for it, it is gone.
  useLayoutEffect(() => {
    const e = el.current!,
      at = (s: string) => e.parentElement?.querySelector<HTMLElement>(s),
      a = at('.arena'),
      o = at('.open');
    if (!a || !o) return;
    const fit = () => {
      if (document.documentElement.dataset.shape !== 'tall') {
        delete e.dataset.top;
        delete e.dataset.end;
        return;
      }
      e.dataset.top = String(a.offsetTop + a.offsetHeight + 2);
      e.dataset.end = String(o.offsetTop + o.offsetHeight - 3);
    };
    fit();
    const r = new ResizeObserver(fit);
    r.observe(a);
    r.observe(o);
    return () => r.disconnect();
  });
  useLayoutEffect(() => game.stands.pin(el.current!, side), [game, side]);
  return (
    <div className={`tagged ${side ? 'foe' : ''}`} ref={el}>
      {nameOf(c, p)}
      {p.ready && ' ✓'}
      <Plate id={plateOf(p.look)} />
    </div>
  );
}

function Friends({ game, c }: P & { c: ClubView }) {
  const [sent, say] = useState<string | null>(null),
    r = c.room,
    people = r?.people ?? [],
    alone = people.length < 2,
    most = Math.max(0, ...people.map(p => p.wins)),
    [a, b] = people,
    turned = b?.id === c.you;
  const invite = async () => {
    if (game.saved.pals) return game.panel('friends');
    const how = await game.lobby.invite();
    say(how === 'copied' ? 'Link copied. Paste it into a message' : how === 'shared' ? 'Sent. They just have to tap the link' : null);
  };
  return (
    <>
      {r && <Arena game={game} c={c} />}
      {a && <Tag game={game} c={c} side={0} p={turned ? b! : a} />}
      {b && <Tag game={game} c={c} side={1} p={turned ? a! : b} />}
      <div className="open" />
      {r && !c.gap && <News game={game} c={c} />}
      <ol className="line" data-scroll>
        {people.map((p, i) => (
          <li key={p.id} className={`${i < 2 && !alone ? 'plays' : ''} ${p.here && !p.apart ? '' : 'away'} ${p.id === c.you ? 'me' : ''}`}>
            <i>{alone ? '' : i < 2 ? <Ball /> : i - 1}</i>
            {p.id === c.you ? (
              <b>
                <Edit id="name" label="Your name" value={c.name} most={14} done={v => game.lobby.rename(v)} />
              </b>
            ) : (
              <b>{p.name}</b>
            )}
            {p.id === c.you ? (
              <button type="button" className="dress" aria-label="My player: change clothes" onClick={() => game.fitting.locker()}>
                <Shirt />
              </button>
            ) : (
              <>
                <Befriend game={game} c={c} id={p.id} desk={p.desk} />
                <Rank n={read(p.look).level} />
              </>
            )}
            <span>
              {!p.here ? (
                'no connection'
              ) : p.apart ? (
                'in another app'
              ) : r!.started && i < 2 ? (
                <em>{r!.score[i]}</em>
              ) : i < 2 && !alone ? (
                p.ready ? (
                  'ready'
                ) : (
                  ''
                )
              ) : i === 2 ? (
                'after that'
              ) : (
                ''
              )}
            </span>
            {!alone && (
              <span className={`wins ${p.wins > 0 && p.wins === most ? 'top' : ''}`} role="img" aria-label={`Wins: ${p.wins}`}>
                <Crown />
                {p.wins}
              </span>
            )}
          </li>
        ))}
        {alone && (
          <li className="free">
            <i />
            <b>
              {c.state !== 'connecting'
                ? 'Waiting for friends'
                : c.stuck
                  ? 'No answer so far. Online play may be down right now'
                  : 'Connecting…'}
            </b>
          </li>
        )}
      </ol>
      {c.gap ? (
        <Gap gap={c.gap} />
      ) : (
        <>
          {alone && <HowTo game={game} />}
          <Meet game={game} c={c} />
          <Chat game={game} c={c} />
          {c.place > 0 && (
            <p className="turn">{c.place === 1 ? "You're next. The loser makes room for you" : `${c.place - 1} before you`}</p>
          )}
          {sent && <p className="turn">{sent}</p>}
          <div className="row">
            <Btn kind={c.foe || c.place > 0 ? '' : 'main'} onClick={() => void invite()} disabled={!r}>
              <b>{alone ? 'Invite friends' : 'Invite'}</b>
            </Btn>
            {c.place > 0 && <WatchBtn game={game} c={c} />}
            {c.foe && (c.foe.here ? <PlayBtn game={game} c={c} /> : <p className="turn">{c.foe.name} has no connection right now</p>)}
          </div>
        </>
      )}
    </>
  );
}

const WatchBtn = ({ game, c }: P & { c: ClubView }) => {
  const [a, b] = c.room?.people ?? [];
  return (
    <Btn kind="main go" onClick={() => game.stands.watch()}>
      <b>Watch</b>
      <small>{a && b ? `${a.name} against ${b.name}` : ''}</small>
    </Btn>
  );
};

function Chat({ game, c }: P & { c: ClubView }) {
  // Whoever has scrolled up to read stays where they are. A tap brings them back to the newest message.
  const box = useRef<HTMLDivElement>(null),
    low = useRef(true),
    [missed, miss] = useState(0),
    seen = useRef(c.chat);
  const down = (smooth = false) => {
      const e = box.current;
      low.current = true;
      miss(0);
      e?.scrollTo({ top: e.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    },
    n = c.chat.length;
  useLayoutEffect(() => {
    const was = seen.current.at(-1),
      at = was ? c.chat.lastIndexOf(was) : -1,
      i = at < 0 && was ? c.chat.map(m => m.from + m.text).lastIndexOf(was.from + was.text) : at,
      fresh = c.chat.slice(i + 1);
    seen.current = c.chat;
    if (low.current || fresh.some(m => m.from === c.you)) down();
    else if (fresh.length) miss(k => k + fresh.length);
  }, [c.chat]);
  // The keyboard and the list of players change its height: the newest message stays in sight.
  useLayoutEffect(() => {
    const r = new ResizeObserver(() => {
      if (low.current) down();
    });
    r.observe(box.current!);
    return () => r.disconnect();
  }, []);
  return (
    <div className="chat">
      {missed > 0 && (
        <button type="button" className="missed" onClick={() => down(true)}>
          {missed} new <Back />
        </button>
      )}
      <div
        className="said"
        ref={box}
        data-scroll
        aria-live="polite"
        onScroll={e => {
          const t = e.currentTarget;
          low.current = t.scrollHeight - t.scrollTop - t.clientHeight < 24;
          if (low.current && missed) miss(0);
        }}
      >
        {n === 0 && <p className="none">Say hello!</p>}
        {c.chat.map((m, i) => (
          <p key={i} className={m.from === c.you ? 'mine' : ''}>
            <b>{m.name}</b>
            <Line game={game} m={m} look={m.from === c.you ? game.saved.outfit : c.room?.people.find(p => p.id === m.from)?.look} />
          </p>
        ))}
      </div>
      <Say game={game} stickers />
    </div>
  );
}
/** What somebody has said. A sticker shows them as they look now; whoever has left is no longer known, and then its name has to do. */
function Line({ game, m, look }: P & { m: Talk; look: string | undefined }) {
  const img = useMemo(() => (m.say !== undefined && look !== undefined ? game.chatter.drawn(m.say, look) : ''), [game, m.say, look]);
  return img ? <img src={img} alt={m.text} draggable={false} /> : <>{m.text}</>;
}
const Say = (o: P & { stickers?: boolean }) => (TYPING ? <Type game={o.game} /> : <SayRow {...o} />);
/** Ready-made phrases in a row that goes on to the side. In the lobby a button changes them for the player's own stickers. */
function SayRow({ game, stickers }: P & { stickers?: boolean }) {
  const [pics, show] = useState(false),
    row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    row.current!.scrollLeft = 0;
  }, [pics]);
  return (
    <div className="sayrow" role="group" aria-label="Say something">
      {stickers && (
        <button
          type="button"
          className="more"
          aria-pressed={pics}
          aria-label="Stickers"
          onClick={() => {
            game.sound.click('soft');
            show(!pics);
          }}
        >
          <Smile />
        </button>
      )}
      <div
        ref={row}
        data-scroll
        onWheel={e => {
          e.currentTarget.scrollLeft += e.deltaY;
        }}
      >
        {pics
          ? STICKERS.map((n, i) => (
              <button type="button" key={n} aria-label={EMOTES.get(n)!.text} onClick={() => game.lobby.chat(n)}>
                <Pic game={game} n={n} late={i} />
              </button>
            ))
          : (stickers ? LOBBY : STANDS).map(n => (
              <button type="button" key={n} className="word" onClick={() => game.lobby.chat(n)}>
                {EMOTES.get(n)!.text}
              </button>
            ))}
      </div>
    </div>
  );
}
function Type({ game }: P) {
  const [v, set] = useState(''),
    send = () => {
      const t = v.trim();
      if (!t) return;
      game.lobby.chat(t);
      set('');
    };
  // The button does not take the keyboard away: whoever has sent a message often writes another one.
  return (
    <form
      className="say"
      onSubmit={e => {
        e.preventDefault();
        send();
      }}
    >
      <Field
        value={v}
        maxLength={120}
        placeholder="Message"
        aria-label="Message"
        enterKeyHint="send"
        autoCorrect="on"
        spellCheck
        change={set}
        enter={send}
      />
      <button type="submit" className="btn send" aria-disabled={!v.trim()} onPointerDown={e => e.preventDefault()}>
        <b>Send</b>
      </button>
    </form>
  );
}

/** What a friend in the stands says, above their head. It never reaches down to the table. */
export function Speech({ game, b }: P & { b: Bubble }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = el.current!,
      board = e.parentElement?.querySelector<HTMLElement>('.board'),
      tall = document.documentElement.dataset.shape === 'tall';
    // Upright it stays below the score, in a wide window beside it.
    if (board) {
      e.dataset.top = String(tall ? board.offsetTop + board.offsetHeight + 3 : 6);
      e.dataset.left = String(tall ? 0 : board.offsetLeft + board.offsetWidth);
    }
    return game.stands.pin(e, b.who);
  }, [game, b.who]);
  return (
    <div className="speech" ref={el} role="status" style={{ '--c': b.color } as React.CSSProperties}>
      <div>
        <span>
          <b>{b.name}</b>
          {b.text}
        </span>
      </div>
    </div>
  );
}
function You({ game, id }: P & { id: string }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => game.stands.pin(el.current!, id), [game, id]);
  return (
    <div className="tagged" ref={el}>
      You
    </div>
  );
}

/** What the two players say with a tap: above their heads, and only while the ball rests. */
export function Quips({ game }: P) {
  const q = useUi(game.ui, u => u.quips);
  return <>{([0, 1] as const).map(s => q[s] && <Said key={q[s].id} game={game} side={s} q={q[s]} />)}</>;
}
function Said({ game, side, q }: P & { side: 0 | 1; q: Quip }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = el.current!,
      top = e.parentElement?.querySelector<HTMLElement>('.board, .run, .arena, .lesson');
    if (top && document.documentElement.dataset.shape === 'tall') e.dataset.top = String(top.offsetTop + top.offsetHeight + 3);
    return game.stands.pin(e, side);
  }, [game, side]);
  return (
    <div
      className={`speech quip ${q.big ? 'big' : ''} ${q.img ? 'sticker' : ''}`}
      ref={el}
      role="status"
      style={{ '--c': side ? '#8b4fe0' : 'var(--orange)' } as React.CSSProperties}
    >
      {q.img ? (
        <img src={q.img} alt={q.text} draggable={false} />
      ) : (
        <div>
          <span>{q.text}</span>
        </div>
      )}
    </div>
  );
}

/** The match of two others, seen from the stands. */
export function Stands({ game }: P) {
  const { club: c, pair, score, server, rally, banner, note, bubble } = useUi(game.ui, u => u);
  if (!c?.room) return null;
  return (
    <div className="hud stands">
      <div className="board">
        <span className="you plated">
          {c.room.people[0] && <PlateArt id={plateOf(c.room.people[0].look)} />}
          {server === 0 && <Ball />}
          <b className={fit(pair[0])}>{pair[0]}</b>
        </span>
        <Flip n={score[0]} />
        <Flip n={score[1]} />
        <span className="them plated">
          {c.room.people[1] && <PlateArt id={plateOf(c.room.people[1].look)} />}
          <b className={fit(pair[1])}>{pair[1]}</b>
          {server === 1 && <Ball />}
        </span>
      </div>
      <div className="corner">
        <Btn kind="round small" label="Back to the lobby" onClick={() => game.stands.standUp()}>
          <Back />
        </Btn>
      </div>
      {rally >= 4 && (
        <div className={`rally ${rally >= 20 ? 'hot' : rally >= 10 ? 'warm' : ''}`}>
          <b key={rally}>{rally}</b>
          <span>rally</span>
        </div>
      )}
      {bubble ? <Speech key={bubble.id} game={game} b={bubble} /> : c.place > 0 && <You key={c.you} game={game} id={c.you} />}
      <Quips game={game} />
      {banner && (
        <div key={banner.id} className={`banner ${banner.tone} ${banner.big ? 'big' : ''}`} role="status">
          <b>{banner.text}</b>
          {banner.sub && <small>{banner.sub}</small>}
        </div>
      )}
      {note && <div className="note">{note}</div>}
      <div className="rail">
        {c.place > 0 && <p>{c.place === 1 ? "You're next" : `${c.place - 1} before you`}</p>}
        <div className="throw" role="group" aria-label="Throw an emoji">
          {EMOJI.map((e, i) => (
            <button type="button" key={e} aria-label={`Throw ${e}`} onClick={() => game.stands.throw(i)}>
              {e}
            </button>
          ))}
        </div>
        <Say game={game} />
      </div>
    </div>
  );
}

/** Over the court, while the match cannot go on. */
export function Waiting({ game, wait }: P & { wait: Exclude<Wait, 'grip'> }) {
  const who = useUi(game.ui, u => u.rival)?.short ?? 'The other player',
    gap = useUi(game.ui, u => u.club?.gap ?? 0),
    lobby = useUi(game.ui, u => u.club?.kind === 'lobby');
  const [t, s] = {
    them: [`Waiting for ${who}`, "You're ready. It starts as soon as they are"],
    pause: [`${who} has paused`, "You'll play this point again when they're back"],
    apart: [`${who} is in another app`, "You'll carry on when they come back. Your score is safe"],
    lobby: [`${who} is in the lobby`, `It starts when ${who} taps Play`],
    version: ['', ''],
    line: ["You're offline", 'Trying to connect again. Your score is safe'],
    theirline: [`${who} is offline`, "You'll carry on when they're back. Your score is safe"],
  }[wait];
  // Not when it is plain what everybody is waiting for.
  const odd = wait === 'them' || wait === 'line' || wait === 'theirline',
    [long, set] = useState(false);
  useEffect(() => {
    set(false);
    if (!odd) return;
    const t = setTimeout(() => set(true), 15000);
    return () => clearTimeout(t);
  }, [odd]);
  if (wait === 'version')
    return (
      <div className="grip hold">
        <Gap gap={gap} />
        <Btn onClick={() => game.quit()}>
          <b>Leave</b>
        </Btn>
      </div>
    );
  return (
    <div className="grip hold">
      <i className="juggle">
        <Ball />
      </i>
      <b>{t}</b>
      <p>{s}</p>
      {odd && long && (
        <Btn
          kind="main"
          onClick={() => {
            set(false);
            setTimeout(() => set(true), 15000);
            game.bout.reconnect();
          }}
        >
          <b>Connect again</b>
        </Btn>
      )}
      {lobby ? (
        <Btn onClick={() => game.lobby.toLobby()}>
          <b>Back to the lobby</b>
        </Btn>
      ) : (
        <Btn onClick={() => game.quit()}>
          <b>Leave</b>
        </Btn>
      )}
    </div>
  );
}

/** After a match against somebody unknown. In a lobby everybody goes back to the lobby instead. */
export function OnlineResult({ game, r, who }: P & { r: Result; who: Rival }) {
  const c = useUi(game.ui, u => u.club),
    trip = useUi(game.ui, u => u.trip),
    foe = c?.foe,
    facts: [string, string][] = [
      ['Perfect hits', `${r.perfect} of ${r.hits}`],
      ['Longest rally', String(r.longest)],
      ['Fastest shot', `${r.fastest} km/h`],
      ['Delay', trip ? `${trip} ms` : '-'],
    ],
    me = c?.room?.people.find(p => p.id === c.you),
    run = c?.room?.streak.id === c?.you ? (c?.room?.streak.n ?? 0) : 0;
  return (
    <div className="screen result">
      <div className="side">
        <div className="body" data-scroll>
          <h2>{r.won ? 'You win!' : `${who.short} wins`}</h2>
          <Mine game={game} />
          <div className="final">
            <Flip n={r.score[0]} />
            <i>:</i>
            <Flip n={r.score[1]} />
            {me && me.wins > 0 && (
              <span className="wins">
                <Crown />
                {me.wins}
                {run > 1 && <small>{run} in a row</small>}
              </span>
            )}
          </div>
          <div className="quote">
            <Face game={game} who={who} known />
            <blockquote>
              <b>{who.short}</b>
              {c?.state === 'left' ? 'Had to go. Good game!' : foe && c?.wants ? 'Again!' : 'Good game!'}
            </blockquote>
          </div>
          <dl>
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {r.haul && <Earned game={game} h={r.haul} />}
        </div>
        <div className="row">
          <Btn kind="round" label="Leave" onClick={() => game.back()}>
            <Back />
          </Btn>
          {foe ? (
            <Btn kind="main" onClick={() => void game.play('friend')}>
              <b>Rematch</b>
            </Btn>
          ) : (
            <Btn kind="main" onClick={() => game.lobby.another()}>
              <b>Find another</b>
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
}
