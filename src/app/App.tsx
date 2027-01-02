// All menus and the scoreboard. Shows what the game puts in the store and passes taps back; it knows nothing about the 3D scene.
import { BUILD } from './errors.ts';
import { DataPanel } from './Data.tsx';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ARENAS } from '../render/arenas.ts';
import { heat } from '../core/heat.ts';
import type { Game } from '../game.ts';
import { points } from './calls.ts';
import { HERO } from '../render/looks.ts';
import { RIVALS, type Rival } from '../roster.ts';
import { BOW, DISCO, EMOTES, PAGES, TRICK, TWIST } from '../emotes.ts';
import { Online, Lobby, OnlineResult, Quips, Speech, Stands, Waiting } from './Online.tsx';
import { Badge, BackupPanel, Earned, Locker, Mine, Rank } from './Locker.tsx';
import { Rules } from './Rules.tsx';
import { SpeedTest } from './SpeedTest.tsx';
import { Back, Ball, Crown, Gear, Level, Lock, Logo, Move, Pause, Racket, Smile, Star, Stars, Thumb, Trophy } from './icons.tsx';
import { FriendList, Invitation, Scores } from './Friends.tsx';
import type { Settings } from './save.ts';
import { PRETEND_SECS } from './ads.ts';
import { sum } from './journal.ts';
import { STEPS } from './lesson.ts';
import { Plate, PlateArt, fit } from './plates.tsx';
import type { Haul } from '../profile.ts';
import { idOf } from '../wardrobe.ts';
import { useUi, type Gesture, type RunResult, type RunView, type Ui } from './store.ts';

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

export function App({ game }: P) {
  const screen = useUi(game.ui, u => u.screen),
    panel = useUi(game.ui, u => u.panel),
    unkept = useUi(game.ui, u => u.unkept),
    dark = useUi(game.ui, u => u.screen === 'grip' && u.mode === 'friend');
  return (
    <>
      {dark && <div className="vignette" />}
      {screen === 'boot' && (
        <div className="boot">
          <Logo />
        </div>
      )}
      {screen === 'title' && <Title game={game} />}
      {screen === 'locker' && <Locker game={game} />}
      {screen === 'tour' && <Tour game={game} />}
      {screen === 'online' && <Online game={game} />}
      {screen === 'lobby' && <Lobby game={game} />}
      {screen === 'watch' && <Stands game={game} />}
      {screen === 'speed' && <SpeedTest game={game} />}
      {screen === 'versus' && <Versus game={game} />}
      {(screen === 'play' || screen === 'grip') && <Hud game={game} />}
      {screen === 'grip' && !panel && <Grip game={game} />}
      {screen === 'result' && <ResultCard game={game} />}
      {unkept && !panel && (screen === 'title' || screen === 'result' || screen === 'tour') && (
        <Panel title="Nothing gets saved">
          <p>
            This browser won't let the game save. Your phone may be full, or this is a private window. If you close the game now, you'll
            lose what you win from here on.
          </p>
          <Btn kind="main" onClick={() => game.ui.set({ unkept: false })}>
            <b>OK</b>
          </Btn>
        </Panel>
      )}
      {panel === 'pause' && <PausePanel game={game} />}
      {panel === 'settings' && <SettingsPanel game={game} />}
      {panel === 'guide' && <GuidePanel game={game} />}
      {panel === 'backup' && (
        <Panel title="Backup" onClose={() => game.closePanel()}>
          <div className="stack backup">
            <BackupPanel game={game} />
          </div>
        </Panel>
      )}
      {panel === 'data' && <DataPanel game={game} />}
      {panel === 'learn' && <LearnPanel game={game} />}
      {panel === 'rules' && (
        <Panel title="How it works" wide onClose={() => game.closePanel()}>
          <Rules game={game} />
        </Panel>
      )}
      {panel === 'scores' && (
        <Panel title="High scores" onClose={() => game.closePanel()}>
          <Scores game={game} />
        </Panel>
      )}
      {panel === 'friends' && (
        <Panel title="Invite" onClose={() => game.closePanel()}>
          <FriendList game={game} />
          <Btn onClick={() => void game.company.inviteAll()}>
            <b>Send a link</b>
            <small>To anybody else</small>
          </Btn>
        </Panel>
      )}
      <Invitation game={game} />
      {panel === 'sensor' && <SensorPanel game={game} />}
      {panel === 'log' && <LogPanel game={game} />}
      {panel === 'second' && (
        <Panel title="One more ball?">
          <p>
            Watch an advert and carry on from here. You keep your score, your multiplier and your opponent. You can do this once in a run.
          </p>
          <div className="stack">
            <Btn kind="main" onClick={() => void game.results.second(true)}>
              <b>Watch and carry on</b>
            </Btn>
            <Btn onClick={() => void game.results.second(false)}>
              <b>{screen !== 'title' ? 'No, show my result' : 'No, thanks'}</b>
            </Btn>
          </div>
        </Panel>
      )}
      {panel === 'advert' && <PretendAd game={game} />}
    </>
  );
}

// ---- the title -------------------------------------------------------------------------------------------------------

function Title({ game }: P) {
  useUi(game.ui, u => u.saved);
  const { learned, stars } = game.saved,
    best = game.record,
    next = game.next,
    sum = Object.values(stars).reduce((a, b) => a + b, 0);
  return (
    <div className="screen title">
      <div className="side">
        <Logo />
        <p className="tagline">Turn the phone to run. Swipe to hit.</p>
        <nav>
          <Btn kind="main hero" onClick={() => void game.play('rally')}>
            <b>Endless rally</b>
            {best ? (
              <span className="pr">
                <Crown />
                <em>{points(best.score)}</em>
                <small>
                  {best.beaten} beaten, {best.streak} in a row
                </small>
              </span>
            ) : (
              <small>How many opponents can you beat?</small>
            )}
          </Btn>
          {game.online && (
            <Btn kind="net" onClick={() => game.lobby.toOnline()}>
              <b>Play online</b>
              <small>{game.saved.pals ? 'Invite your friends' : 'Send a friend a link'}</small>
            </Btn>
          )}
          <div className="row">
            <Btn onClick={() => game.tour()}>
              <b>The tour</b>
              <small>{sum === 24 ? 'All 24 stars' : `Next: ${next.short}`}</small>
            </Btn>
            <Btn onClick={() => game.panel('learn')}>
              <b>Learn to play</b>
              <small>{learned ? 'Lessons and rules' : 'Takes three minutes'}</small>
            </Btn>
          </div>
          {game.lab && (
            <div className="row">
              <Btn onClick={() => game.panel('log')}>
                <b>Run log</b>
              </Btn>
              <Btn onClick={() => game.results.tryAd()}>
                <b>See the ad</b>
              </Btn>
              <Btn onClick={() => game.speedTest()}>
                <b>Speed test</b>
              </Btn>
            </div>
          )}
        </nav>
      </div>
      <Badge game={game} />
      <div className="corner">
        <Btn kind="round" label="High scores" onClick={() => game.panel('scores')}>
          <Trophy />
        </Btn>
        <Btn kind="round" label="Settings" onClick={() => game.panel('settings')}>
          <Gear />
        </Btn>
      </div>
    </div>
  );
}

// ---- the tour --------------------------------------------------------------------------------------------------------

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

function Tour({ game }: P) {
  useUi(game.ui, u => u.saved);
  const row = useRef<HTMLDivElement>(null),
    next = game.next,
    [no, setNo] = useState<string | null>(null);
  useEffect(() => {
    row.current?.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ inline: 'center', block: 'center' });
  }, [next]);
  const won = RIVALS.filter(r => game.saved.stars[r.id]),
    now = idOf(game.outfit, 'racket');
  return (
    <div className="screen tour">
      <header>
        <Btn kind="round" label="Back" onClick={() => game.title()}>
          <Back />
        </Btn>
        <h2>The tour</h2>
        <div className="rackets" role="group" aria-label="Your racket">
          {[null, ...won].map(r => (
            <button
              type="button"
              key={r?.id ?? 'hero'}
              aria-label={r ? `${r.short}'s racket` : 'Your own racket'}
              aria-pressed={now === (r?.id ?? 'hero')}
              onClick={() => {
                game.sound.click('soft');
                game.fitting.wear('racket', r?.id ?? 'hero');
              }}
            >
              <Racket {...(r ?? { look: HERO }).look.racket} />
            </button>
          ))}
          {won.length === 0 && <span className="note">Beat an opponent to win their racket</span>}
        </div>
      </header>
      <div className="cards" ref={row} data-scroll>
        {RIVALS.map((r, i) => {
          const open = game.unlocked(i),
            n = game.saved.stars[r.id] ?? 0;
          return (
            <button
              type="button"
              key={r.id}
              data-id={r.id}
              className={`card ${open ? '' : 'locked'} ${r === next ? 'next' : ''} ${no === r.id ? 'shake' : ''}`}
              style={{ '--c': r.color } as React.CSSProperties}
              onClick={() => {
                if (open) game.versus(r);
                else {
                  game.sound.click('no');
                  setNo(r.id);
                  setTimeout(() => setNo(null), 450);
                }
              }}
            >
              <Face game={game} who={r} known={open} />
              {!open && (
                <i className="lock">
                  <Lock />
                </i>
              )}
              <strong>{open ? r.short : '???'}</strong>
              <small>{open ? ARENAS[r.arena] : `Beat ${RIVALS[i - 1]!.short} first`}</small>
              {open && <Stars n={n} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Versus({ game }: P) {
  const r = useUi(game.ui, u => u.rival)!,
    level = game.saved.settings.level,
    [, redraw] = useState(0);
  return (
    <div className="screen versus">
      <div className="side">
        <p className="where">{ARENAS[r.arena]}</p>
        <h2 style={{ '--c': r.color } as React.CSSProperties}>{r.name}</h2>
        <p className="job">{r.job}</p>
        <blockquote>{r.says}</blockquote>
        <div className="tip">
          <b>Tip</b> {r.tip}
        </div>
        <Pick
          value={level}
          options={[
            ['easy', 'Relaxed'],
            ['normal', 'Normal'],
            ['pro', 'Pro'],
          ]}
          onPick={v => {
            game.sound.click('soft');
            game.set({ level: v });
            redraw(x => x + 1);
          }}
        />
        <div className="row">
          <Btn kind="round" label="Back" onClick={() => game.back()}>
            <Back />
          </Btn>
          <Btn kind="main" onClick={() => void game.play('match')}>
            <b>Play to 7</b>
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ---- during the match ------------------------------------------------------------------------------------------------

/** The endless rally: score and record in the middle, balls on the left, multiplier and streak on the right. Everything above the table. */
function RunBoard({ r }: { r: RunView }) {
  const color = heat(r.mult),
    way = r.goal ? Math.min(1, r.score / r.goal) : 0;
  return (
    <div className="run" style={{ '--h': color } as React.CSSProperties}>
      <div className="balls" role="img" aria-label={`Balls left: ${r.balls}`}>
        {[1, 2, 3].map(i => (
          <i key={i} className={i <= r.balls ? '' : 'gone'}>
            <Ball />
          </i>
        ))}
      </div>
      <div className="points">
        <b key={r.plus?.id ?? 0}>{points(r.score)}</b>
        {r.plus && (
          <span key={`plus${r.plus.id}`} className="plus">
            +{points(r.plus.points)}
            {r.plus.extra && <small>{r.plus.extra}</small>}
          </span>
        )}
      </div>
      <div className={`goal ${r.broke ? 'broke' : way >= 0.9 ? 'close' : way >= 0.75 ? 'near' : ''}`}>
        {r.goal > 0 && (
          <span className="way">
            <i style={{ width: `${way * 100}%` }} />
          </span>
        )}
        {r.note ? (
          <span key={r.note.id} className={`note ${r.note.tone}`} role="status">
            {r.note.text}
          </span>
        ) : null}
        <span key={r.note ? `after${r.note.id}` : 'best'} className={`best ${r.note ? 'after' : ''}`}>
          {r.goal > 0 ? (
            <>
              <Crown />
              {r.broke ? 'New record' : points(r.goal)}
            </>
          ) : (
            'No record yet'
          )}
        </span>
      </div>
      <div className={`mult ${r.mult > 1 ? 'on' : ''} ${r.mult > 9 ? 'top' : ''}`}>
        <svg viewBox="0 0 48 48" aria-hidden>
          <circle cx="24" cy="24" r="20.5" />
          <circle cx="24" cy="24" r="20.5" className="fed" pathLength="100" strokeDasharray={`${r.fed * 100} 100`} />
        </svg>
        <b key={r.mult}>×{r.mult}</b>
      </div>
      {r.streak >= 3 && (
        <div className="inrow">
          <b key={r.streak}>{r.streak}</b>
          <span>in a row</span>
        </div>
      )}
    </div>
  );
}

/** How well two phones hear each other: green, yellow, red. */
const pace = (ms: number) => (ms > 250 ? 'slow' : ms > 160 ? 'fair' : '');
export const Flip = ({ n }: { n: number }) => (
  <span className="flip">
    <b key={n}>{n}</b>
  </span>
);

function Hud({ game }: P) {
  const u = useUi(game.ui, x => x),
    { mode, score, server, rival, rally, call, banner, hint, lesson, run, zone } = u;
  return (
    <div className={`hud ${lesson ? 'teach' : ''}`}>
      {(mode === 'match' || mode === 'friend') && (
        <div className="board">
          <span className="you plated">
            <PlateArt id={game.plate} />
            {server === 0 && <Ball />}
            <b className={fit(game.name)}>{game.name}</b>
          </span>
          <Flip n={score[0]} />
          <Flip n={score[1]} />
          <span className={`them ${mode === 'friend' ? 'plated' : ''}`}>
            {mode === 'friend' && <PlateArt id={u.plate} />}
            <b className={rival ? fit(rival.short) : ''}>{rival?.short}</b>
            {mode === 'friend' && <Rank n={u.rank} />}
            {server === 1 && <Ball />}
          </span>
          {mode === 'friend' && u.trip > 0 && (
            <i className={`ms ${pace(u.trip)}`}>
              {u.trip} ms <small>{u.way}</small>
            </i>
          )}
        </div>
      )}
      {mode === 'friend' && u.note && (
        <div className="note" role="status">
          {u.note}
        </div>
      )}
      {run && <RunBoard r={run} />}
      {lesson && <LessonCard v={lesson} game={game} keys={u.moves === 'keys'} />}
      <div className="corner">
        {u.moves === 'tilt' && (
          <Btn kind="level" label="Recentre, so the way you hold the phone now is the middle" onClick={() => game.recenter()}>
            <Level />
            <b>Recentre</b>
          </Btn>
        )}
        <Btn kind="round small" label="Pause" onClick={() => game.pause()}>
          <Pause />
        </Btn>
      </div>
      {rally >= 4 && (mode === 'match' || mode === 'friend') && (
        <div className={`rally ${rally >= 20 ? 'hot' : rally >= 10 ? 'warm' : ''}`}>
          <b key={rally}>{rally}</b>
          <span>rally</span>
        </div>
      )}
      {u.earned && !u.note && (
        <div key={u.earned.id} className={`toast ${u.earned.tone}`} role="status">
          <b>{u.earned.text}</b>
          <small>{u.earned.sub}</small>
        </div>
      )}
      {call && (
        <div key={call.id} className={`call ${call.tone} ${call.big ? 'big' : ''}`} style={{ left: call.x, top: call.y }}>
          <b>{call.text}</b>
          {call.sub && <small>{call.sub}</small>}
        </div>
      )}
      {banner && (
        <div key={banner.id} className={`banner ${banner.tone} ${banner.big ? 'big' : ''} ${banner.who ? 'who' : ''}`} role="status">
          {banner.who && <Face game={game} who={banner.who} known />}
          <b>{banner.text}</b>
          {banner.sub && <small>{banner.sub}</small>}
        </div>
      )}
      {u.bubble && <Speech key={u.bubble.id} game={game} b={u.bubble} />}
      <Quips game={game} />
      {u.tray && !u.panel ? (
        <Tray game={game} />
      ) : (
        u.quick && !u.panel && !zone && <Dock game={game} words={u.quick.words} trick={u.quick.trick && !hint} serve={!!u.quick.serve} />
      )}
      {zone && !u.panel && <Zone nudge={zone === 'nudge'} stick={u.moves === 'stick'} />}
      {hint && zone !== 'nudge' && !u.tray && <div className="hint">{hint}</div>}
      {u.moves === 'stick' && !u.panel && !u.quick && !u.tray && u.screen === 'play' && rally < 3 && (
        <div className="stickhint">Move here</div>
      )}
    </div>
  );
}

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

/** While the ball rests: two phrases that fit, the stickers used last, and the button for everything else.
    A swipe that begins here is still a swipe, see controls.ts: taps come from the thumb's own controls, only the keyboard clicks by itself. */
function Dock({ game, words, trick, serve }: P & { words: readonly number[]; trick: boolean; serve: boolean }) {
  const pins = game.saved.pins,
    press = (f: () => void) => (x: { detail: number }) => {
      if (x.detail === 0) f();
    };
  return (
    <div className={`dock ${game.saved.settings.hand}`} role="group" aria-label="Say something">
      {trick && <p>{serve ? 'Swipe up to serve, sideways to dance' : 'Swipe up for a trick, sideways to dance'}</p>}
      <div className="phrases">
        {words.map(n => (
          <button type="button" key={n} data-through={n} className="word" onClick={press(() => game.chatter.emote(n))}>
            {EMOTES.get(n)!.text}
          </button>
        ))}
      </div>
      <div className="pins">
        {pins.map((n, i) => (
          <button type="button" key={i} data-through={n} aria-label={EMOTES.get(n)!.text} onClick={press(() => game.chatter.emote(n))}>
            <Pic game={game} n={n} late={i} />
          </button>
        ))}
        <button
          type="button"
          className="more"
          data-through={-1}
          aria-label="All stickers, emojis, phrases and moves"
          onClick={press(() => game.chatter.tray(true))}
        >
          <Smile />
        </button>
      </div>
    </div>
  );
}

let lastPage: (typeof PAGES)[number]['id'] = 'stickers';
/** The swipe that does the same as the first four moves. */
const SWIPES = ['Swipe up', 'Swipe right', 'Swipe left', 'Swipe down'];
/** Everything there is to say, on five pages that need no scrolling. */
function Tray({ game }: P) {
  const [id, go] = useState(lastPage),
    page = PAGES.find(p => p.id === id)!,
    mine = useRef(false);
  // The tap that opened the tray still sends its click, to whatever now lies under the finger. Only what began in here counts.
  return (
    <section
      className="tray"
      data-ui
      aria-label="Say something"
      onPointerDownCapture={() => {
        mine.current = true;
      }}
      onClickCapture={e => {
        if (e.detail && !mine.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      <nav role="tablist">
        {PAGES.map(p => (
          <button
            type="button"
            role="tab"
            key={p.id}
            aria-selected={p.id === id}
            onClick={() => {
              game.sound.click('soft');
              lastPage = p.id;
              go(p.id);
            }}
          >
            {p.name}
          </button>
        ))}
        <button type="button" className="shut" aria-label="Close" onClick={() => game.chatter.tray(false)}>
          ×
        </button>
      </nav>
      <div className={`all ${id}`} key={id}>
        {page.all.map((n, i) => {
          const e = EMOTES.get(n)!;
          return (
            <button
              type="button"
              key={n}
              className={e.kind === 'word' ? 'word' : undefined}
              aria-label={e.text}
              onClick={() => game.chatter.emote(n)}
            >
              {e.kind === 'word' ? e.text : <Pic game={game} n={n} late={i} />}
              {e.kind === 'move' && (
                <span>
                  <b>{e.text}</b>
                  {SWIPES[i] && <small>{SWIPES[i]}</small>}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Where the thumb belongs: the lower part, where it hides nothing. */
const Zone = ({ nudge, stick }: { nudge?: boolean; stick?: boolean }) => (
  <div className={`zone ${nudge ? 'nudge' : ''} ${stick ? 'half' : ''}`}>
    <span>
      <Thumb />
      {nudge ? 'Start down here' : 'Swipe here'}
    </span>
  </div>
);

function LessonCard({ v, game, keys }: { v: NonNullable<Ui['lesson']>; game: Game; keys: boolean }) {
  return (
    <div className={`lesson ${v.praise ? 'praise' : ''}`} key={v.n}>
      <Move g={v.show} keys={keys} />
      <div>
        <h3>
          {v.title}
          <small>
            {v.n} of {v.of}
          </small>
        </h3>
        <p>{v.text}</p>
        <div className="dots">
          {Array.from({ length: v.need }, (_, i) => (
            <i key={i} className={i < v.done ? 'on' : ''} />
          ))}
          <button type="button" className="skip" onClick={() => game.coach.skipStep()}>
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

function Grip({ game }: P) {
  const wait = useUi(game.ui, u => u.wait),
    moves = useUi(game.ui, u => u.moves),
    centring = useUi(game.ui, u => u.centring);
  if (wait && wait !== 'grip') return <Waiting game={game} wait={wait} />;
  if (centring)
    return (
      <div className="grip">
        <Move g="turn" />
        <b>Hold still</b>
        <p>This is your new middle</p>
      </div>
    );
  return (
    <>
      {moves !== 'keys' && <Zone stick={moves === 'stick'} />}
      <Pair game={game} />
      <div className="grip">
        <Move g={moves === 'keys' ? 'up' : 'turn'} />
        <b>Get ready</b>
        <p>
          {moves === 'tilt'
            ? 'Hold the phone straight, tipped back as you like'
            : moves === 'stick'
              ? 'Left thumb moves, right thumb hits'
              : 'Run with A and D, drag the mouse to hit'}
        </p>
      </div>
    </>
  );
}

/** Who meets whom, before the first ball. An opponent of the tour has a job instead of a title. */
function Pair({ game }: P) {
  const { mode, rival, plate, score } = useUi(game.ui, u => u);
  if ((mode !== 'match' && mode !== 'friend') || !rival || score[0] + score[1] > 0) return null;
  return (
    <div className="pair">
      <div>
        <b>{game.name}</b>
        <Plate id={game.plate} />
      </div>
      <i>vs</i>
      <div>
        <b>{rival.short}</b>
        {mode === 'friend' ? (
          <Plate id={plate} />
        ) : (
          <span className="plate job" style={{ '--edge': rival.color } as React.CSSProperties}>
            <b className="long">{rival.job.split('.')[0]}</b>
          </span>
        )}
      </div>
    </div>
  );
}

// ---- after the match -------------------------------------------------------------------------------------------------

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
const LEVEL = { easy: 'Relaxed', normal: 'Normal', pro: 'Pro' } as const;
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
                {who.short}, {r.place}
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

function ResultCard({ game }: P) {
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

// ---- panels ----------------------------------------------------------------------------------------------------------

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
function PausePanel({ game }: P) {
  const friend = useUi(game.ui, u => u.mode) === 'friend';
  return (
    <Panel title="Paused">
      {friend && (
        <p>
          The other player is waiting until you tap Continue. Then you'll play this point again. You can open settings and controls once
          you've left the match.
        </p>
      )}
      {game.controls.moves === 'tilt' && <p>Hold the phone as you like. That's your new middle when you continue.</p>}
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
        </Btn>
      </div>
    </Panel>
  );
}
function LearnPanel({ game }: P) {
  const done = game.saved.learned,
    basics = (
      <Btn kind={done ? '' : 'main'} onClick={() => void game.play('lesson')}>
        <b>The basics</b>
        <small>{done ? `${STEPS.length} short lessons` : 'Start here. Takes three minutes'}</small>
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
function SensorPanel({ game }: P) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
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
function PretendAd({ game }: P) {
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
function LogPanel({ game }: P) {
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

/** Everything about playing in a few words, to look something up in the middle of a match. */
type Line = [Gesture | ReactNode, string, string, string?];
const TURNING: Record<Ui['moves'], Line[]> = {
  tilt: [
    ['turn', 'Run', 'Turn the phone like a steering wheel'],
    ['tip', 'Step', 'Tip it forward to step up to the table, back to step away'],
    ['tip', 'Lean in', 'When the ball is short, tip forward to lean over the table'],
    [<Level key="l" />, 'Recentre', 'Holding the phone differently now? Tap this at the top'],
  ],
  stick: [
    ['turn', 'Run', 'Put your left thumb anywhere on the left, then move it'],
    ['tip', 'Step', 'Push up to step to the table, down to step away'],
    ['tip', 'Lean in', 'When the ball is short, push up to lean over the table'],
  ],
  keys: [
    ['turn', 'Run', 'A and D, or the arrow keys'],
    ['tip', 'Step', 'W takes you up to the table, S takes you away from it'],
    ['tip', 'Lean in', 'When the ball is short, hold W to lean over the table'],
  ],
};
const SHOT_LIST: Line[] = [
  ['up', 'Drive', 'Swipe up when the ring closes. A faster swipe makes a faster ball', '#ff9a2e'],
  ['aim', 'Aim', 'The ball goes where you swipe', '#7dffa8'],
  ['serve', 'Serve', 'Hold to throw the ball, then swipe. Or just swipe up', '#ffffff'],
  ['down', 'Chop', 'Swipe down for a low, slow ball with backspin', '#36c5ff'],
  ['curve', 'Curve', 'Swipe up in a curve and the ball bends the same way', '#c77dff'],
  ['hold', 'Power and smash', "Hold, then swipe up. When the ring is gold, it's a smash", '#ffe14d'],
  ['tap', 'Block', "Just tap. It's the safest answer to a smash", '#ffffff'],
  ['short', 'Drop shot', 'A short, gentle swipe down', '#36c5ff'],
  ['tap', 'Lob', 'Stand back, then tap', '#ffffff'],
  ['up', 'High ball', 'Stand in the circle on the floor and wait for the ring', '#ffe14d'],
  [
    'circle',
    'Around the world',
    'Draw a circle, either way round. Start when the ring appears and finish when it closes. If you finish far too early, the ball bonks you on the head',
    '#c77dff',
  ],
  ['snake', 'Snake', 'For a slow or high ball. Step back into the purple circle, let it drop, then draw an S', '#c77dff'],
  [
    'jump',
    'Jump smash',
    "For a ball that bounces high. Tap, press again straight away and hold, then swipe up when the ball is at the very top. There's no ring for this one, and far too early makes you dizzy",
    '#c77dff',
  ],
];
let lastGuide: 'move' | 'hit' | 'say' = 'move';
function GuidePanel({ game }: P) {
  const [page, go] = useState(lastGuide),
    moves = useUi(game.ui, u => u.moves),
    keys = moves === 'keys',
    pic = (n: number) => <Pic key={n} game={game} n={n} />,
    list: Line[] =
      page === 'move'
        ? TURNING[moves]
        : page === 'hit'
          ? SHOT_LIST
          : [
              [pic(TRICK), 'Racket flip', 'Swipe up'],
              [pic(DISCO), 'Disco', 'Swipe right'],
              [pic(TWIST), 'Twist', 'Swipe left'],
              [pic(BOW), 'Bow', 'Swipe down'],
              [
                <i key="s" className="more">
                  <Smile />
                </i>,
                'Say something',
                'Stickers, emojis, phrases and more moves',
              ],
            ];
  return (
    <Panel title="Controls" wide onClose={() => game.closePanel()}>
      <div className="guide">
        <Pick
          value={page}
          options={[
            ['move', 'Moving'],
            ['hit', 'Shots'],
            ['say', 'Emotes'],
          ]}
          onPick={v => {
            game.sound.click('soft');
            lastGuide = v;
            go(v);
          }}
        />
      </div>
      {page === 'say' && <p>Use these between points. They stop on their own when the ball is back in play.</p>}
      <div className="shots" data-scroll key={page}>
        {list.map(([g, name, text, c]) => (
          <div key={name}>
            {typeof g === 'string' ? <Move g={g as Gesture} keys={keys} /> : <span className="sign">{g}</span>}
            <span>
              <b style={{ color: c }}>{name}</b>
              {text}
            </span>
          </div>
        ))}
      </div>
      {page === 'hit' && (
        <p className="foot">
          The trail shows the spin. <b style={{ color: '#ff9a2e' }}>Orange is topspin</b>,{' '}
          <b style={{ color: '#36c5ff' }}>blue is backspin</b>, <b style={{ color: '#c77dff' }}>purple is sidespin</b>. Don't block a blue
          one, and don't chop an orange one.
        </p>
      )}
      {page === 'hit' && <p className="foot">Mix your shots. Lobs and spin shots get weaker when you repeat them in a rally.</p>}
    </Panel>
  );
}

function Pick<T extends string | number | boolean>({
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
const Row = ({ name, note, children }: { name: string; note?: string; children: ReactNode }) => (
  <div className="set">
    <span>
      {name}
      {note && <small>{note}</small>}
    </span>
    {children}
  </div>
);
function SettingsPanel({ game }: P) {
  const [s, set] = useState<Settings>({ ...game.saved.settings }),
    moves = useUi(game.ui, u => u.moves);
  const put = (o: Partial<Settings>) => {
      game.set(o);
      set({ ...game.saved.settings });
      game.sound.click('soft');
    },
    near = (v: number) => [0, 0.3, 0.5, 0.8].reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  return (
    <Panel title="Settings" wide onClose={() => game.closePanel()}>
      <div className="sets" data-scroll>
        <Btn kind="wide" onClick={() => game.panel('guide')}>
          <b>Controls</b>
          <small>How to move, hit and use emotes</small>
        </Btn>
        <Btn kind="wide" onClick={() => game.panel('backup')}>
          <b>Backup</b>
          <small>Save your progress as a code</small>
        </Btn>
        <Row name="Difficulty" note="Timing and speed. In the endless rally, opponents also adjust to you">
          <Pick
            value={s.level}
            options={[
              ['easy', 'Relaxed'],
              ['normal', 'Normal'],
              ['pro', 'Pro'],
            ]}
            onPick={level => put({ level })}
          />
        </Row>
        <Row name="Footwork help" note="How far your feet run to the ball on their own">
          <Pick
            value={s.feet}
            options={[
              ['full', 'Full'],
              ['some', 'Some'],
              ['none', 'None'],
            ]}
            onPick={feet => put({ feet })}
          />
        </Row>
        {moves !== 'keys' && (
          <>
            <Row name="Tilt" note="On High, a small turn is enough">
              <Pick
                value={s.tilt}
                options={[
                  ['low', 'Low'],
                  ['mid', 'Medium'],
                  ['high', 'High'],
                ]}
                onPick={tilt => put({ tilt })}
              />
            </Row>
            <Row name="Turn the phone to" note={s.style === 'lean' ? 'Straight puts you in the middle' : 'Straight means you stand still'}>
              <Pick
                value={s.style}
                options={[
                  ['lean', 'Pick a spot'],
                  ['steer', 'Steer'],
                ]}
                onPick={style => put({ style })}
              />
            </Row>
          </>
        )}
        <Row name="Swipe length">
          <Pick
            value={s.swipe}
            options={[
              ['short', 'Short'],
              ['normal', 'Normal'],
              ['long', 'Long'],
            ]}
            onPick={swipe => put({ swipe })}
          />
        </Row>
        <Row name="Timing ring" note="Fading makes it fainter in long rallies">
          <Pick
            value={s.ring}
            options={[
              ['on', 'On'],
              ['fade', 'Fading'],
              ['off', 'Off'],
            ]}
            onPick={ring => put({ ring })}
          />
        </Row>
        <Row name="Racket hand">
          <Pick
            value={s.hand}
            options={[
              ['left', 'Left'],
              ['right', 'Right'],
            ]}
            onPick={hand => put({ hand })}
          />
        </Row>
        <Row name="Sounds">
          <Pick
            value={near(s.sound)}
            options={[
              [0, 'Off'],
              [0.3, 'Low'],
              [0.5, 'Mid'],
              [0.8, 'Loud'],
            ]}
            onPick={sound => put({ sound })}
          />
        </Row>
        <Row name="Music">
          <Pick
            value={near(s.music)}
            options={[
              [0, 'Off'],
              [0.3, 'Low'],
              [0.5, 'Mid'],
              [0.8, 'Loud'],
            ]}
            onPick={music => put({ music })}
          />
        </Row>
        <Row name="Vibration">
          <Pick
            value={s.buzz}
            options={[
              [true, 'On'],
              [false, 'Off'],
            ]}
            onPick={buzz => put({ buzz })}
          />
        </Row>
        <Row name="Emotes" note="Stickers, phrases and dances between points">
          <Pick
            value={s.chat}
            options={[
              [true, 'On'],
              [false, 'Off'],
            ]}
            onPick={chat => put({ chat })}
          />
        </Row>
        <Row name="Calm picture" note="No shaking, fewer effects">
          <Pick
            value={s.calm}
            options={[
              [false, 'Off'],
              [true, 'On'],
            ]}
            onPick={calm => put({ calm })}
          />
        </Row>
        <Row name="Picture" note="Auto keeps the game smooth">
          <Pick
            value={s.picture}
            options={[
              ['auto', 'Auto'],
              ['sharp', 'Sharp'],
              ['fast', 'Fast'],
            ]}
            onPick={picture => put({ picture })}
          />
        </Row>
        <Btn kind="wide" onClick={() => game.panel('data')}>
          <b>Your data</b>
          <small>What is saved where, and how to delete it</small>
        </Btn>
        <p className="foot">
          Version {BUILD}.{' '}
          <a href="licences.txt" target="_blank" rel="noreferrer">
            Fonts and libraries
          </a>
        </p>
      </div>
    </Panel>
  );
}
