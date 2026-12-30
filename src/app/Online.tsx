// Everything about playing against real people: friends in a lobby, or somebody unknown.
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { EMOJI } from '../render/stand.ts';
import type { Rival } from '../roster.ts';
import { Btn, Face, Flip, type P } from './App.tsx';
import type { ClubView } from './club.ts';
import { Back, Ball, Crown } from './icons.tsx';
import { useUi, type Bubble, type Result, type Wait } from './store.ts';

export function Online({ game }: P) {
  return <div className="screen meet"><header><Btn kind="round" label="Back" onClick={() => game.title()}><Back /></Btn><h2>Play online</h2></header>
    <div className="choice">
      <Btn kind="main" onClick={() => game.enterLobby()}><b>Lobby with friends</b><small>Send a link. The winner stays, the others watch and chat</small></Btn>
      <Btn onClick={() => game.findAnybody()}><b>Random opponent</b><small>Whoever is looking for a match right now</small></Btn>
      {!game.saved.learned && <Btn onClick={() => void game.play('lesson')}><b>Learn to play first</b><small>Three minutes</small></Btn>}
    </div></div>;
}

const HowTo = ({ game }: P) => (game.saved.learned ? null : <p className="howto"><b>New here?</b> Turn the phone to run. Swipe up when the ring around the ball closes.</p>);

export function Lobby({ game }: P) {
  const c = useUi(game.ui, u => u.club), banner = useUi(game.ui, u => u.banner); if (!c) return null;
  const stop = c.state === 'gone' || c.state === 'full' || c.state === 'elsewhere';
  return <div className="screen meet"><header><Btn kind="round" label="Leave" onClick={() => game.back()}><Back /></Btn><h2>{c.kind === 'lobby' ? 'Lobby' : 'Random opponent'}</h2>{c.state === 'offline' && <span className="off">No connection. Trying again…</span>}</header>
    {stop ? <Sorry game={game} c={c} /> : c.kind === 'lobby' ? <Friends game={game} c={c} /> : <Anybody game={game} c={c} />}
    {banner && <div key={banner.id} className={`banner ${banner.tone}`} role="status"><b>{banner.text}</b>{banner.sub && <small>{banner.sub}</small>}</div>}
  </div>;
}

function Sorry({ game, c }: P & { c: ClubView }) {
  const [t, s] = c.state === 'full' ? ['This lobby is full', 'Eight players fit in. Try again later.'] : c.state === 'elsewhere' ? ['Open somewhere else', 'This lobby is open in another tab of this phone.'] : ['This lobby is closed', 'Ask your friend for a new link, or open a lobby yourself.'];
  return <div className="search"><b>{t}</b><p>{s}</p><Btn kind="main" onClick={() => game.enterLobby()}><b>Open a new lobby</b></Btn><Btn onClick={() => game.title()}><b>To the start</b></Btn></div>;
}

const Gap = ({ gap }: { gap: number }) => <div className="search"><b>Two different versions</b><p>{gap > 0 ? 'Your friend has a newer version of the game. Close this page and open the link again.' : 'Your friend has an older version of the game. Ask them to close the page and open the link again.'}</p></div>;
const PlayBtn = ({ game, c }: P & { c: ClubView }) => <Btn kind="main go" onClick={() => void game.play('friend')}><b>Play</b><small>{c.wants || c.foe!.ready ? `${c.foe!.name} is ready` : `against ${c.foe!.name}`}</small></Btn>;

function Anybody({ game, c }: P & { c: ClubView }) {
  const [long, set] = useState(false); useEffect(() => { set(false); if (c.state !== 'looking') return; const t = setTimeout(() => set(true), 15000); return () => clearTimeout(t); }, [c.state]);
  if (c.state === 'left') return <div className="search"><b>They have left</b><p>Shall we look for somebody else?</p><Btn kind="main" onClick={() => game.another()}><b>Find another</b></Btn></div>;
  if (c.gap) return <Gap gap={c.gap} />;
  if (c.foe) return <div className="search"><small>Your opponent</small><b>{c.foe.name}</b><HowTo game={game} /><PlayBtn game={game} c={c} /><Btn onClick={() => game.another()}><b>Somebody else</b></Btn></div>;
  return <div className="search"><i className="juggle"><Ball /></i><b>Looking for somebody…</b>{long ? <><p>Nobody else is looking right now. You can keep waiting, or play with friends.</p><Btn onClick={() => game.enterLobby()}><b>Open a lobby</b></Btn></> : <p>Keep this page open.</p>}</div>;
}

function Friends({ game, c }: P & { c: ClubView }) {
  const [sent, say] = useState<string | null>(null), r = c.room, people = r?.people ?? [], alone = people.length < 2;
  const invite = async () => { const how = await game.invite(); say(how === 'copied' ? 'Link copied. Paste it into a message' : how === 'shared' ? 'Sent. They only have to tap the link' : null); };
  return <>
    <Name game={game} c={c} />
    <ol className="line">{people.map((p, i) => <li key={p.id} className={`${i < 2 && !alone ? 'plays' : ''} ${p.here ? '' : 'away'} ${p.id === c.you ? 'me' : ''}`}>
      <i>{alone ? '' : i < 2 ? <Ball /> : i - 1}</i><b>{p.name}{p.id === c.you && ' (you)'}</b>
      <span>{!p.here ? 'away' : r!.started && i < 2 ? <em>{r!.score[i]}</em> : i < 2 && !alone ? (p.ready ? 'ready' : 'plays') : i === 2 ? 'next' : ''}</span>
      {p.wins > 0 && <span className="wins"><Crown />{p.wins}{r!.streak.id === p.id && r!.streak.n > 1 && <small>{r!.streak.n} in a row</small>}</span>}</li>)}
      {alone && <li className="free"><i /><b>{c.state === 'connecting' ? 'Connecting…' : 'Waiting for friends'}</b></li>}</ol>
    {c.gap ? <Gap gap={c.gap} /> : <>
      {alone && <HowTo game={game} />}
      <Chat game={game} c={c} />
      {c.place > 0 && <p className="turn">{c.place === 1 ? 'You are next. The loser makes room for you' : `${c.place - 1} before you`}</p>}
      {sent && <p className="turn">{sent}</p>}
      <div className="row"><Btn kind={c.foe || c.place > 0 ? '' : 'main'} onClick={() => void invite()} disabled={!r}><b>{alone ? 'Invite friends' : 'Invite'}</b></Btn>{c.place > 0 && <WatchBtn game={game} c={c} />}{c.foe && (c.foe.here ? <PlayBtn game={game} c={c} /> : <p className="turn">{c.foe.name} is away for a moment</p>)}</div>
    </>}
  </>;
}

const WatchBtn = ({ game, c }: P & { c: ClubView }) => { const [a, b] = c.room?.people ?? []; return <Btn kind="main go" onClick={() => game.watch()}><b>Watch</b><small>{a && b ? `${a.name} against ${b.name}` : ''}</small></Btn>; };

function Name({ game, c }: P & { c: ClubView }) {
  const [v, set] = useState(c.name), done = () => { if (v.trim() !== c.name) game.rename(v); if (!v.trim()) set(game.ui.get().club?.name ?? ''); };
  return <form className="name" onSubmit={e => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}><label htmlFor="name">Your name</label><input id="name" value={v} maxLength={14} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={e => set(e.target.value)} onBlur={done} /></form>;
}

function Chat({ game, c }: P & { c: ClubView }) {
  const end = useRef<HTMLDivElement>(null), n = c.chat.length, last = c.chat[n - 1]?.text;
  useEffect(() => { const e = end.current; if (e) e.scrollTop = e.scrollHeight; }, [n, last]);
  return <div className="chat"><div className="said" ref={end} data-scroll aria-live="polite">{n === 0 && <p className="none">Say hello!</p>}{c.chat.map((m, i) => <p key={i} className={m.from === c.you ? 'mine' : ''}><b>{m.name}</b>{m.text}</p>)}</div>
    <Say game={game} /></div>;
}
function Say({ game }: P) {
  const [v, set] = useState(''), send = (e: FormEvent) => { e.preventDefault(); const t = v.trim(); if (!t) return; game.chat(t); set(''); };
  return <form className="say" onSubmit={send}><input value={v} maxLength={120} placeholder="Message" aria-label="Message" autoComplete="off" enterKeyHint="send" onChange={e => set(e.target.value)} /><button type="submit" className="btn send" disabled={!v.trim()}><b>Send</b></button></form>;
}

/** What a friend in the stands says, above their head. It never reaches down to the table. */
export function Speech({ game, b }: P & { b: Bubble }) {
  const el = useRef<HTMLDivElement>(null); useLayoutEffect(() => { const e = el.current!, board = e.parentElement?.querySelector<HTMLElement>('.board'), tall = document.documentElement.dataset.shape === 'tall';
    // Upright it stays below the score, in a wide window beside it.
    if (board) { e.dataset.top = String(tall ? board.offsetTop + board.offsetHeight + 3 : 6); e.dataset.left = String(tall ? 0 : board.offsetLeft + board.offsetWidth); } return game.pin(e, b.who); }, [game, b.who]);
  return <div className="speech" ref={el} role="status" style={{ '--c': b.color } as React.CSSProperties}><div><span><b>{b.name}</b>{b.text}</span></div></div>;
}
function You({ game, id }: P & { id: string }) { const el = useRef<HTMLDivElement>(null); useLayoutEffect(() => game.pin(el.current!, id), [game, id]); return <div className="tagged" ref={el}>You</div>; }

/** The match of two others, seen from the stands. */
export function Stands({ game }: P) {
  const { club: c, pair, score, server, rally, banner, note, bubble } = useUi(game.ui, u => u); if (!c?.room) return null;
  return <div className="hud stands">
    <div className="board"><span className="you">{server === 0 && <Ball />}<b>{pair[0]}</b></span><Flip n={score[0]} /><Flip n={score[1]} /><span className="them"><b>{pair[1]}</b>{server === 1 && <Ball />}</span></div>
    <div className="corner"><Btn kind="round small" label="Back to the lobby" onClick={() => game.standUp()}><Back /></Btn></div>
    {rally >= 4 && <div className={`rally ${rally >= 20 ? 'hot' : rally >= 10 ? 'warm' : ''}`}><b key={rally}>{rally}</b><span>rally</span></div>}
    {bubble ? <Speech key={bubble.id} game={game} b={bubble} /> : c.place > 0 && <You key={c.you} game={game} id={c.you} />}
    {banner && <div key={banner.id} className={`banner ${banner.tone} ${banner.big ? 'big' : ''}`} role="status"><b>{banner.text}</b>{banner.sub && <small>{banner.sub}</small>}</div>}
    {note && <div className="note">{note}</div>}
    <div className="rail">{c.place > 0 && <p>{c.place === 1 ? 'You are next' : `${c.place - 1} before you`}</p>}
      <div className="throw" role="group" aria-label="Throw an emoji">{EMOJI.map((e, i) => <button type="button" key={e} aria-label={`Throw ${e}`} onClick={() => game.throw(i)}>{e}</button>)}</div><Say game={game} /></div>
  </div>;
}

/** Over the court, while the match cannot go on. */
export function Waiting({ game, wait }: P & { wait: Exclude<Wait, 'grip'> }) {
  const who = useUi(game.ui, u => u.rival)?.short ?? 'The other player', gap = useUi(game.ui, u => u.club?.gap ?? 0), lobby = useUi(game.ui, u => u.club?.kind === 'lobby');
  if (wait === 'version') return <div className="grip hold"><Gap gap={gap} /><Btn onClick={() => game.quit()}><b>Leave</b></Btn></div>;
  const [t, s] = { them: [`Waiting for ${who}`, 'You are ready. It begins as soon as they are too'], pause: [`${who} needs a moment`, 'The point is played again'], line: ['No connection', 'Trying again. The score is safe'], theirline: [`${who} has lost the connection`, 'Waiting for them. The score is safe'] }[wait]!;
  return <div className="grip hold"><i className="juggle"><Ball /></i><b>{t}</b><p>{s}</p>{lobby ? <Btn onClick={() => game.toLobby()}><b>Back to the lobby</b></Btn> : <Btn onClick={() => game.quit()}><b>Leave</b></Btn>}</div>;
}

export function OnlineResult({ game, r, who }: P & { r: Result; who: Rival }) {
  const c = useUi(game.ui, u => u.club), trip = useUi(game.ui, u => u.trip), direct = useUi(game.ui, u => u.direct), foe = c?.foe, same = foe?.name === who.short, facts: [string, string][] = [['Perfect hits', `${r.perfect} of ${r.hits}`], ['Longest rally', String(r.longest)], ['Fastest shot', `${r.fastest} km/h`], ['Connection', trip ? `${trip} ms, ${direct ? 'direct' : 'by server'}` : '-']], me = c?.room?.people.find(p => p.id === c.you), run = c?.room?.streak.id === c?.you ? c?.room?.streak.n ?? 0 : 0;
  return <div className="screen result"><div className="side">
    <h2>{r.won ? 'You win!' : `${who.short} wins`}</h2>
    <div className="final"><Flip n={r.score[0]} /><i>:</i><Flip n={r.score[1]} />{me && me.wins > 0 && <span className="wins"><Crown />{me.wins}{run > 1 && <small>{run} in a row</small>}</span>}</div>
    <div className="quote"><Face game={game} who={who} known /><blockquote><b>{who.short}</b>{c?.state === 'left' ? 'Had to go. Good game!' : foe && same && c?.wants ? 'Again!' : 'Good game!'}</blockquote></div>
    <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {!foe && c?.kind === 'lobby' && c.place > 0 && <p className="job">{c.place === 1 ? 'You are next again.' : `${c.place - 1} before you.`}</p>}
    <div className="row">{c?.kind === 'lobby' ? <Btn kind="round" label="To the lobby" onClick={() => game.toLobby()}><Back /></Btn> : <Btn kind="round" label="Leave" onClick={() => game.back()}><Back /></Btn>}
      {foe ? <Btn kind="main" onClick={() => void game.play('friend', true)}><b>{same ? 'Rematch' : `Next: ${foe.name}`}</b></Btn> : c?.kind === 'lobby' ? (c.place > 0 ? <WatchBtn game={game} c={c} /> : <Btn kind="main" onClick={() => game.toLobby()}><b>To the lobby</b></Btn>) : <Btn kind="main" onClick={() => game.another()}><b>Find another</b></Btn>}
    </div></div></div>;
}
