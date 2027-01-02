// Friends: who has the game open, asking them to play, being asked, and the high scores of everybody.
import { useEffect, useState } from 'react';
import { Btn, type P } from './App.tsx';
import type { ClubView } from './club.ts';
import { bestRuns, ranking, type AskView, type FriendView } from './friends.ts';
import { AddFriend, Ball, Check, Crown } from './icons.tsx';
import { Rank } from './Locker.tsx';
import { LEVELS, type Level } from './save.ts';
import { useUi } from './store.ts';
import { read } from '../wardrobe.ts';

const points = (n: number) => n.toLocaleString('en-US'),
  ORDER = { here: 0, busy: 1, off: 2 } as const;
const STATE = { here: 'In the game', busy: 'In a match', off: 'Not here right now' } as const;

/** All friends, those who have the game open first. A tap on a name offers to take them off the list. */
export function FriendList({ game }: P) {
  const { list, sent, up } = useUi(game.ui, u => u.pals),
    room = useUi(game.ui, u => u.club?.room ?? null),
    [open, set] = useState<string | null>(null);
  useEffect(() => game.pals.watch(), [game]);
  if (!game.saved.pals)
    return (
      <div className="pals none">
        <h3>Friends</h3>
        <p>
          Nobody yet. When you're in a lobby together, tap <AddFriend /> next to their name.
        </p>
      </div>
    );
  const here = new Set(room?.people.map(p => p.desk)),
    all = [...(list ?? [])].sort((a, b) => ORDER[a.on] - ORDER[b.on] || a.name.localeCompare(b.name));
  return (
    <div className="pals">
      <h3>Friends</h3>
      {!list ? (
        <p>{up ? 'Looking for your friends…' : 'Connecting…'}</p>
      ) : (
        <ul data-scroll>
          {all.map(f => (
            <li key={f.id} data-on={f.on}>
              <button
                type="button"
                className="who"
                aria-expanded={open === f.id}
                onClick={() => {
                  game.sound.click('soft');
                  set(open === f.id ? null : f.id);
                }}
              >
                <i />
                <span>
                  <b>{f.name}</b>
                  <small>{here.has(f.id) ? 'In your lobby' : sent[f.id] === 'no' ? "Can't play right now" : STATE[f.on]}</small>
                </span>
                <Rank n={read(f.look).level} />
              </button>
              {open === f.id ? (
                <Btn
                  kind="tiny"
                  onClick={() => {
                    set(null);
                    game.company.unfriend(f.id);
                  }}
                >
                  <b>Remove friend</b>
                </Btn>
              ) : (
                !here.has(f.id) && <Ask game={game} f={f} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
function Ask({ game, f }: P & { f: FriendView }) {
  const s = useUi(game.ui, u => u.pals.sent[f.id]),
    asked = s === 'wait' || s === 'here' || s === 'busy';
  return (
    <Btn kind={`tiny ${f.on === 'off' || asked ? '' : 'main'}`} disabled={asked} onClick={() => void game.company.inviteFriend(f.id)}>
      <b>{asked ? 'Invited' : f.on === 'off' ? 'Send link' : 'Invite'}</b>
    </Btn>
  );
}

/** In the line of a lobby, next to everybody who is no friend yet. */
export function Befriend({ game, c, id, desk }: P & { c: ClubView; id: string; desk: string }) {
  const list = useUi(game.ui, u => u.pals.list),
    r = c.room;
  if (!r || (desk && (list?.some(f => f.id === desk) || (!list && r.pals.includes(id))))) return null;
  const asked = r.asked.includes(id);
  if (r.asks.includes(id)) return null;
  return (
    <button
      type="button"
      className={`dress add ${asked ? 'asked' : ''}`}
      disabled={asked}
      aria-label={asked ? 'Asked to be friends' : 'Add as a friend'}
      onClick={() => game.company.befriend(id)}
    >
      {asked ? <Check /> : <AddFriend />}
    </button>
  );
}
/** In the lobby, above the chat: somebody would like to be friends, or what has become of it. */
export function Meet({ game, c }: P & { c: ClubView }) {
  const met = useUi(game.ui, u => u.met),
    sent = useUi(game.ui, u => u.pals.sent),
    list = useUi(game.ui, u => u.pals.list),
    r = c.room;
  useEffect(() => {
    if (!met) return;
    const t = setTimeout(() => game.ui.set({ met: null }), 6000);
    return () => clearTimeout(t);
  }, [game, met]);
  const who = r?.people.find(p => r.asks.includes(p.id));
  if (who)
    return (
      <div className="wants">
        <p>
          <b>{who.name}</b> wants to be friends
        </p>
        <Btn kind="tiny main" onClick={() => game.company.befriend(who.id)}>
          <b>Add</b>
        </Btn>
        <Btn kind="tiny" onClick={() => game.company.refuse(who.id)}>
          <b>Not now</b>
        </Btn>
      </div>
    );
  if (met) return <p className="turn">{met.text}</p>;
  // Somebody who was asked and is not here yet.
  const f = list?.find(x => sent[x.id] && !r?.people.some(p => p.desk === x.id)),
    s = f && sent[f.id];
  if (!f || !s) return null;
  return (
    <p className="turn">
      {s === 'no'
        ? `${f.name} can't play right now`
        : s === 'off'
          ? `${f.name} has just left the game. Send them the link`
          : s === 'busy'
            ? `${f.name} is in a match and will see your invitation after it`
            : `Invited ${f.name}`}
    </p>
  );
}

/** Somebody asks to play. Never while this player plays: it waits until the match or the run is over. */
export function Invitation({ game }: P) {
  const asks = useUi(game.ui, u => u.pals.asks),
    screen = useUi(game.ui, u => u.screen),
    link = useUi(game.ui, u => (u.club?.room ? u.club.link : '')),
    [, look] = useState(0),
    t = performance.now(),
    a = asks.find(x => x.till > t && !link.endsWith(`=${x.code}`));
  useEffect(() => {
    if (!a) return;
    const end = setTimeout(() => look(n => n + 1), a.till - performance.now() + 50);
    return () => clearTimeout(end);
  }, [a]);
  return !a || ['boot', 'play', 'grip', 'versus', 'watch'].includes(screen) ? null : <Ring key={a.from + a.code} game={game} a={a} />;
}
function Ring({ game, a }: P & { a: AskView }) {
  useEffect(() => {
    game.sound.spot();
    game.buzz(30);
  }, [game]);
  return (
    <div className="invited" role="alertdialog" aria-label={`${a.name} wants to play`}>
      <Ball />
      <p>
        <b>{a.name}</b> wants to play
      </p>
      <Btn kind="tiny main" onClick={() => game.company.comeOver(a)}>
        <b>Join</b>
      </Btn>
      <Btn kind="tiny" onClick={() => game.company.notNow(a)}>
        <b>Not now</b>
      </Btn>
    </div>
  );
}

const NAMES: Record<Level, string> = { easy: 'Relaxed', normal: 'Normal', pro: 'Pro' },
  day = (t: number) => new Date(t * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
/** The endless rally: this player's best runs, and the ranking of everybody. */
export function Scores({ game }: P) {
  const [level, set] = useState<Level>(game.saved.settings.level),
    list = useUi(game.ui, u => u.pals.list),
    mine = bestRuns(game.journal.list, game.saved.runs[level], level),
    all = ranking(game.company.calling, list ?? [], level);
  useEffect(() => game.pals.watch(), [game]);
  return (
    <>
      <div className="guide">
        <div className="pick" role="group">
          {LEVELS.map(l => (
            <button
              type="button"
              key={l}
              aria-pressed={l === level}
              onClick={() => {
                game.sound.click('soft');
                set(l);
              }}
            >
              {NAMES[l]}
            </button>
          ))}
        </div>
      </div>
      <div className="scores" data-scroll>
        {game.saved.pals && (
          <section>
            <h3>You and your friends</h3>
            {all.length ? (
              <ol>
                {all.map((p, i) => (
                  <li key={p.id} className={p.id ? '' : 'me'}>
                    <i>{i ? i + 1 : <Crown />}</i>
                    <span>
                      <b>{p.id ? p.name : 'You'}</b>
                      <small>
                        {p.best.beaten} beaten, {p.best.streak} in a row
                      </small>
                    </span>
                    <em>{points(p.best.score)}</em>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Nobody has a score on {NAMES[level]} yet.</p>
            )}
            {!list && <p>Connecting…</p>}
          </section>
        )}
        <section>
          <h3>Your best runs</h3>
          {mine.length ? (
            <ol>
              {mine.map((r, i) => (
                <li key={i}>
                  <i>{i + 1}</i>
                  <span>
                    <b>{r.beaten} beaten</b>
                    <small>
                      {r.streak} in a row{r.till > 0 && `, ${day(r.till)}`}
                    </small>
                  </span>
                  <em>{points(r.score)}</em>
                </li>
              ))}
            </ol>
          ) : (
            <p>No runs on {NAMES[level]} yet.</p>
          )}
        </section>
        {!game.saved.pals && game.online && <p>Add friends in a lobby and their scores show up here too.</p>}
      </div>
    </>
  );
}
