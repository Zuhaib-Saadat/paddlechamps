// My player: what they wear, their level, and the goals of the day. The player itself stands on the court above, drawn by the game.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { points, type Game } from '../game.ts';
import { PAY, TIMES, WORTH, planAt, standing, type Answered, type Haul } from '../profile.ts';
import { ITEMS, PARTS, giftsAt, idOf, lock, nameOf, write, type Lock as Locked, type Part } from '../wardrobe.ts';
import { Btn, type P } from './App.tsx';
import * as backup from './backup.ts';
import { Edit } from './fields.tsx';
import { Back, Ball, Check, Coin, Lock, Spark, Swap } from './icons.tsx';
import { Plate, fit } from './plates.tsx';
import { useUi } from './store.ts';

/** The level in a ring that fills up to the next one. */
export const Ring = ({ n, k }: { n: number; k: number }) => <i className="ring"><svg viewBox="0 0 48 48" aria-hidden><circle cx="24" cy="24" r="20" /><circle cx="24" cy="24" r="20" className="full" pathLength="100" strokeDasharray={`${Math.max(0, Math.min(1, k)) * 100} 100`} /></svg><b className={n > 99 ? 'long' : ''}>{n}</b></i>;
/** The level of somebody else, next to their name. */
export const Rank = ({ n }: { n: number }) => (n > 0 ? <i className="rank" aria-label={`level ${n}`}>{n}</i> : null);
const Style = ({ n, plus }: { n: number; plus?: boolean }) => <em className="style" aria-label={`${n} style points`}><Spark />{plus && '+'}{points(n)}</em>;
const Coins = ({ n, plus }: { n: number; plus?: boolean }) => <em className="style coins" aria-label={`${n} coins`}><Coin />{plus && '+'}{points(n)}</em>;
/** Both purses. */
const Purse = ({ game }: P) => <span className="purse"><Coins n={game.saved.me.coins} /><Style n={game.saved.me.style} /></span>;
/** What came with a level and has not been looked at yet. */
const fresh = (game: Game) => ITEMS.filter(i => i.level && i.level > game.saved.me.seen && i.level <= game.me.level);

/** My name and my title, on a card at the end of a match. */
export const Mine = ({ game }: P) => <p className="mineplate">{game.saved.name && <b className={fit(game.saved.name)}>{game.saved.name}</b>}<Plate id={game.plate} /></p>;

/** On the title: the way to the locker. */
export function Badge({ game }: P) {
  const s = standing(game.saved.me.xp), left = game.me.goals.filter(g => !g.done).length;
  return <button type="button" className="badge" aria-label={`My player. Level ${s.n}, ${game.saved.me.coins} coins, ${game.saved.me.style} style points, ${left} goals left today`} onClick={() => game.locker()}><Ring n={s.n} k={s.into / s.of} /><span><b>My player</b><Purse game={game} /></span>{fresh(game).length > 0 && <i className="fresh" />}</button>;
}

/** After a match or a run: what it has brought. */
export function Earned({ game, h, rally, titles = [] }: P & { h: Haul; rally?: boolean; titles?: readonly string[] }) {
  const [on, go] = useState(false), up = h.to.n > h.from.n, at = on ? h.to : h.from, gifts = up ? Array.from({ length: h.to.n - h.from.n }, (_, i) => giftsAt(h.from.n + 1 + i)).flat() : [];
  useEffect(() => { const t = setTimeout(() => go(true), 700); return () => clearTimeout(t); }, []);
  return <button type="button" className={`earned ${up && on ? 'up' : ''}`} onClick={() => game.locker()} aria-label="My player"><Ring n={at.n} k={at.into / at.of} />
    <span><b>{up && on ? `Level ${h.to.n}!` : `+${h.xp} XP`}{h.coins > 0 && <Coins n={h.coins} plus />}{h.style > 0 && <Style n={h.style} plus />}</b>{h.shots > 0 && <small className="flair">{h.shots} style shot{h.shots > 1 && 's'}{h.times > 1 ? `, counted ×${h.times}` : `. From ${TIMES.at(-1)![0]} in one ${rally ? 'run' : 'match'}: ×2`}</small>}{h.goals.map(g => <small key={g.id}><Check />{g.text}</small>)}{gifts.map(i => <small key={i.id} className="gift">For you: {i.name}{i.part === 'plate' && ' (title)'}</small>)}{titles.map(t => <small key={t} className="gift">Title unlocked: {t}</small>)}{!h.goals.length && !gifts.length && !titles.length && !h.shots && <small>{h.to.of - h.to.into} XP to level {h.to.n + 1}</small>}</span></button>;
}

type Shelf = [Part, string?];
const PAGES: readonly [string, readonly Shelf[]][] = [
  ['Title', [['plate']]], ['Me', [['body'], ['skin', 'Skin'], ['eyes', 'Eyes']]], ['Hair', [['hair'], ['tint', 'Colour']]], ['Face', [['face']]], ['Hat', [['head'], ['extra', 'Colour']]], ['Neck', [['neck'], ['extra', 'Colour']]], ['Top', [['shirt'], ['top', 'Colour'], ['trim', 'Second colour']]],
  ['Legs', [['bottom'], ['legs', 'Colour']]], ['Shoes', [['feet'], ['shoes', 'Colour']]], ['Racket', [['racket']]], ['Trail', [['trail']]], ['Dance', [['dance']]],
];
/** These are only colours: a round spot says everything. */
const DOTS: ReadonlySet<Part> = new Set<Part>(['skin', 'tint', 'top', 'trim', 'legs', 'shoes', 'extra']);
let lastTab: 'wear' | 'goals' = 'wear', lastPage = 1;

export function Locker({ game }: P) {
  useUi(game.ui, u => u.saved); const [tab, go] = useState(lastTab), [page, turn] = useState(lastPage), [tried, attempt] = useState<{ part: Part; id: string } | null>(null), drag = useRef<number | null>(null);
  // Somebody in the lobby would like to play.
  const foe = useUi(game.ui, u => (u.club?.foe && (u.club.wants || u.club.foe.ready) ? u.club.foe.name : null)), lobby = useUi(game.ui, u => u.club !== null);
  const shelves = PAGES[page]![1], what = tab === 'wear' ? shelves[0]![0] : null, news = useMemo(() => fresh(game), [game]);
  useEffect(() => { attempt(null); game.undress(what); }, [game, what]);
  const pick = (part: Part, id: string) => { game.tryOn(part, id); attempt(lock(part, id, game.mine) ? { part, id } : null); };
  return <div className="screen locker">
    <header><Btn kind="round" label={lobby ? 'Back to the lobby' : 'Back'} onClick={() => game.back()}><Back /></Btn><div className="pick" role="tablist">{([['wear', 'Locker'], ['goals', 'Goals']] as const).map(([v, name]) => <button type="button" role="tab" key={v} aria-pressed={v === tab} aria-selected={v === tab} onClick={() => { game.sound.click('soft'); lastTab = v; go(v); }}>{name}</button>)}</div><Purse game={game} /></header>
    <div className="stand" data-ui aria-hidden onPointerDown={e => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (drag.current === null) return; game.spin((e.clientX - drag.current) * 0.012); drag.current = e.clientX; }} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
    <div className="whoami"><Edit id="name" label="Your name" value={game.saved.name} empty="Your name" most={14} done={v => game.rename(v)} /><Plate id={tried?.part === 'plate' ? tried.id : game.plate} /></div>
    {foe && <button type="button" className="ready" onClick={() => game.back()}><b>{foe}</b> is ready to play<Ball /></button>}
    <section className="shelf">{tab === 'goals' ? <Goals game={game} /> : <>
      <nav className="pages">{PAGES.map(([name, l], i) => <button type="button" key={name} aria-pressed={i === page} onClick={() => { game.sound.click('soft'); lastPage = i; turn(i); }}>{name}{news.some(n => n.part === l[0]![0]) && <i className="fresh" />}</button>)}</nav>
      <div className="rack" data-scroll key={page}>{shelves.map(([part, name]) => <Row key={part} game={game} part={part} name={name} tried={tried?.part === part ? tried.id : null} pick={pick} news={news.map(n => n.id)} />)}</div>
      <Till game={game} tried={tried} done={() => attempt(null)} /></>}</section>
  </div>;
}

/** Everything one part of the outfit can be. */
function Row({ game, part, name, tried, pick, news }: P & { part: Part; name: string | undefined; tried: string | null; pick: (part: Part, id: string) => void; news: readonly string[] }) {
  const o = game.outfit, on = idOf(o, part), base = write({ ...o, [part]: 0 });
  return <>{name && <h4>{name}</h4>}<div className={DOTS.has(part) ? 'spots' : 'things'} role="group" aria-label={name ?? part}>{PARTS[part].map((id, i) => DOTS.has(part) ? <button type="button" key={id} aria-label={`${name ?? 'Skin'} ${i + 1}`} aria-pressed={id === on} style={{ '--c': id } as CSSProperties} onClick={() => pick(part, id)} />
    : <Thing key={id} game={game} part={part} id={id} base={base} on={id === on} tried={id === tried} late={i} fresh={news.includes(id)} onClick={() => pick(part, id)} />)}</div></>;
}
function Thing({ game, part, id, base, on, tried, late, fresh, onClick }: P & { part: Part; id: string; base: string; on: boolean; tried: boolean; late: number; fresh: boolean; onClick: () => void }) {
  const plate = part === 'plate', [url, set] = useState(''), l = lock(part, id, game.mine);
  // One after the other, so that the player above does not stand still.
  useEffect(() => { if (plate) return; let live = true; const t = setTimeout(() => void game.studio().then(() => { if (live) set(game.thing(part, id)); }), 20 + late * 45); return () => { live = false; clearTimeout(t); }; }, [game, part, id, base, late, plate]);
  return <button type="button" className={`thing ${part} ${l ? 'shut' : ''} ${tried ? 'tried' : ''}`} aria-pressed={on} onClick={onClick}>{plate ? <Plate id={id} /> : <><span className="pic">{url && <img src={url} alt="" draggable={false} />}</span><b>{nameOf(part, id).replace(/ (racket|Ponger|wreath)$/, '')}</b></>}{l ? <Tag l={l} me={game.saved.me} /> : on ? <small className="on"><Check /></small> : fresh ? <small className="new">New</small> : null}</button>;
}
const Tag = ({ l, me }: { l: NonNullable<Locked>; me: { coins: number; style: number } }) => ('style' in l ? l.coins ? <small className={`price ${me.coins >= l.coins || me.style >= l.style ? 'rich' : ''}`}><Coin />{points(l.coins)}</small> : <small className={`price ${me.style >= l.style ? 'rich' : ''}`}><Spark />{points(l.style)}</small> : <small><Lock />{'level' in l ? `Level ${l.level}` : 'deed' in l ? `${points(l.n)} of ${points(l.deed.need)}` : 'Tour'}</small>);

/** What to do about something that is only being tried on. */
function Till({ game, tried, done }: P & { tried: { part: Part; id: string } | null; done: () => void }) {
  const l = tried && lock(tried.part, tried.id, game.mine), name = tried ? nameOf(tried.part, tried.id) : '', { coins, style } = game.saved.me, buy = (by: 'coins' | 'style') => { if (game.buy(tried!.part, tried!.id, by)) done(); };
  let is: ReactNode = <p>Tap to put something on. Swipe your player to turn them around</p>;
  if (l && 'style' in l) {
    const short = (l.coins === null || coins < l.coins) && style < l.style; // neither the one nor the other
    is = <><p><b>{name}</b>{short ? l.coins === null ? <>Only for style points. <Style n={l.style - style} /> to go</> : <><Coins n={l.coins - coins} /> or <Style n={l.style - style} /> to go</> : l.coins === null ? 'Only for style points' : 'Pay with one or the other'}</p>
      {!short && <div className="pay">{l.coins !== null && <Btn kind="main" disabled={coins < l.coins} label={`Buy for ${l.coins} coins`} onClick={() => buy('coins')}><Coins n={l.coins} /></Btn>}<Btn kind="main star" disabled={style < l.style} label={`Buy for ${l.style} style points`} onClick={() => buy('style')}><Style n={l.style} /></Btn></div>}</>;
  }
  else if (l && 'level' in l) is = <p><b>{name}</b> Yours from level {l.level}. You are at level {game.me.level}</p>; else if (l && 'deed' in l) is = <p><b>{name}</b> {l.deed.text}{l.deed.need > 1 && ` (${points(l.n)} so far)`}. Then {l.then ? <>you can buy it for <Style n={l.then} /></> : 'it is yours'}</p>; else if (l) is = <p><b>{l.beat}'s racket</b> Beat {l.beat} on the tour, and it is yours</p>;
  return <div className="till">{is}</div>;
}

const PAYS: readonly [string, number, number?, number?][] = [['Ball that lands', PAY.land], ['Point won, opponent beaten', PAY.point, PAY.beat], ['Match won', PAY.won, PAY.win], ['New level', 0, PAY.level], ['Style shot that lands', PAY.flair]];
const ANSWERS: readonly [string, Answered][] = [['Easy or medium ball', 'easy'], ['Serve or fast ball', 'fast'], ['Smash', 'smash']];
function Goals({ game }: P) {
  const s = standing(game.saved.me.xp), next = ITEMS.filter(i => i.level && i.level > s.n).sort((a, b) => a.level! - b.level!)[0], swaps = game.me.swaps, bonus = planAt(s.n).all, l = game.me.goals, all = l.every(g => g.done);
  return <div className="rack goals" data-scroll>
    <div className="climb"><Ring n={s.n} k={s.into / s.of} /><span><b>Level {s.n}</b><i className="gauge"><i style={{ width: `${s.into / s.of * 100}%` }} /></i><small>{points(s.of - s.into)} XP to level {s.n + 1}{next && `. At level ${next.level}: ${giftsAt(next.level!).map(i => i.name).join(', ')}`}</small></span></div>
    <h4>{all ? 'All done for today!' : 'Goals for today'}<small>{all || !swaps ? 'New ones tomorrow' : swaps > 1 ? `${swaps} can be swapped` : 'One can be swapped'}</small></h4>{!all && <p className="bonus">Finish all {l.length} for <Coins n={bonus} plus /></p>}
    <ul>{l.map(({ goal: g, n, done }) => <li key={g.id} className={done ? 'done' : ''}><span><b>{g.text}</b><i className="gauge"><i style={{ width: `${n / g.need * 100}%` }} /></i><small>{done ? <><Check />Done</> : `${points(n)} of ${points(g.need)}`}</small></span><span className="pays"><small>{PAY[g.tier].xp} XP</small><Coins n={PAY[g.tier].coins} /></span>{!done && swaps > 0 && <button type="button" className="swap" aria-label={`Another goal instead of: ${g.text}`} onClick={() => game.swapGoal(g.id)}><Swap /></button>}</li>)}</ul>
    <h4>What brings what</h4><dl>{PAYS.map(([name, xp, coins, style]) => <div key={name}><dt>{name}</dt><dd>{xp > 0 && `${xp} XP`}{coins ? <Coins n={coins} /> : null}{style ? <Style n={style} /> : null}</dd></div>)}</dl>
    <h4>Style points<small>Perfect timing pays most</small></h4><table className="worth"><thead><tr><th>You answer</th><th>Lands</th><th>Perfect</th></tr></thead><tbody>{ANSWERS.map(([name, off]) => <tr key={off}><td>{name}</td><td><Style n={WORTH[off].good} /></td><td><Style n={WORTH[off].perfect} /></td></tr>)}</tbody></table>
    <h4>Style shots in one go<small>Then all of them count</small></h4><div className="steps">{[...TIMES].reverse().map(([n, x]) => <span key={n}><b>×{x}</b><small>from {n}</small></span>)}</div>
    <p>Around the world, the snake and the jump smash bring style points, nothing else does. After the 20th in one go every further one counts once.</p>
  </div>;
}

/** Progress as a code, to keep or to take to another phone. */
export function BackupPanel({ game }: P) {
  const code = useMemo(() => backup.pack(game.saved), [game]), [copied, copy] = useState<boolean | null>(null), [text, set] = useState(''), found = useMemo(() => (text.trim() ? backup.look(text) : null), [text]), ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), mine = standing(game.saved.me.xp).n;
  return <>
    <p>Level, coins, outfit and records are only on this phone.{ios ? ' Safari may forget them after some weeks without a visit.' : ''} This code brings them back, or takes them to another phone.</p>
    {copied === false ? <><p className="bad">This browser does not let the game copy anything. Hold a finger on the code, select all of it and copy it.</p><textarea rows={3} readOnly value={code} aria-label="My code" onFocus={e => e.currentTarget.select()} /></>
      : <Btn kind="main" onClick={() => { const c = navigator.clipboard as Clipboard | undefined; if (c) c.writeText(code).then(() => copy(true), () => copy(false)); else copy(false); }}><b>{copied ? 'Copied!' : 'Copy my code'}</b><small>{copied ? 'Keep it somewhere safe' : 'To keep it, or for another phone'}</small></Btn>}
    <textarea rows={1} value={text} placeholder="Paste a code here" aria-label="Code from another phone" autoComplete="off" autoCorrect="off" spellCheck={false} onChange={e => set(e.target.value.replace(/\s+/g, ''))} />
    {text.trim() && (found ? <><p>This code holds level {found.level}, <Coins n={found.coins} /> and <Style n={found.style} />. It takes the place of level {mine} on this phone.</p><Btn onClick={() => { if (backup.restore(text, game.saved)) location.reload(); }}><b>Use this code</b></Btn></> : <p className="bad">This is not a whole code. Copy it once more, from the first letter to the last.</p>)}
  </>;
}
