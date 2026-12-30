// Small drawings of the interface, all as SVG.
import type { Gesture } from './store.ts';

export const Pause = () => <svg viewBox="0 0 24 24" aria-hidden><rect x="5" y="4" width="5" height="16" rx="1.8" /><rect x="14" y="4" width="5" height="16" rx="1.8" /></svg>;
const TEETH = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, p = (r: number, d: number) => `${(12 + Math.cos(a + d) * r).toFixed(2)} ${(12 + Math.sin(a + d) * r).toFixed(2)}`; return `${i ? 'L' : 'M'}${p(7.4, -0.3)}L${p(10.8, -0.19)}L${p(10.8, 0.19)}L${p(7.4, 0.3)}`; }).join('') + 'Z';
export const Gear = () => <svg viewBox="0 0 24 24" aria-hidden><path d={TEETH} strokeLinejoin="round" stroke="currentColor" strokeWidth="1.4" /><circle cx="12" cy="12" r="3.3" className="hole" /></svg>;
export const Back = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const Level = () => <svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" strokeWidth="2.6" /><circle cx="12" cy="12" r="2.6" /><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>;
export const Lock = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M7 10V8a5 5 0 0 1 10 0v2" fill="none" stroke="currentColor" strokeWidth="2.8" /><rect x="4.5" y="10" width="15" height="10.5" rx="2.8" /></svg>;
export const Star = ({ on }: { on: boolean }) => <svg viewBox="0 0 24 24" className={on ? 'star on' : 'star'} aria-hidden><path d="m12 2.2 2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17.2l-6 3.3 1.3-6.7-5-4.6 6.8-.8Z" strokeLinejoin="round" /></svg>;
export const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map(i => <Star key={i} on={i <= n} />)}</span>;
export const Ball = () => <svg viewBox="0 0 24 24" className="ballicon" aria-hidden><circle cx="12" cy="12" r="10" fill="#ff8a1f" /><path d="M5 6.5c4.5 1.5 9.5 6.5 11 12.5" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="1.6" /><circle cx="8.5" cy="8" r="2.6" fill="#fff" fillOpacity=".6" /></svg>;
export const Crown = () => <svg viewBox="0 0 24 24" className="crown" aria-hidden><path d="M3 8.2 7.6 12 12 4.6 16.4 12 21 8.2 19.2 18H4.8Z" strokeLinejoin="round" strokeWidth="1.6" stroke="currentColor" fill="currentColor" /><rect x="4.6" y="19.2" width="14.8" height="2.4" rx="1.2" fill="currentColor" /></svg>;
/** Everything there is to say: a speech bubble with a smile. */
export const Smile = () => <svg viewBox="0 0 24 24" className="smile" aria-hidden><path d="M12 2.6c5.7 0 10 3.8 10 8.7s-4.3 8.7-10 8.7q-1.5 0-2.9-.4L4.3 22.1l.8-4.6C3.2 15.9 2 13.7 2 11.3c0-4.9 4.3-8.7 10-8.7Z" fill="currentColor" /><circle cx="8.4" cy="9.5" r="1.5" className="hole" /><circle cx="15.6" cy="9.5" r="1.5" className="hole" /><path d="M7.6 12.8c.9 2.3 2.5 3.4 4.4 3.4s3.5-1.1 4.4-3.4Z" className="hole" /></svg>;
export const Pencil = () => <svg viewBox="0 0 24 24" className="pencil" aria-hidden><path d="M4 20l1.2-4.6L16 4.6a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /></svg>;
export const Racket = ({ front, wood }: { front: string; wood: string }) => <svg viewBox="0 0 40 52" aria-hidden><rect x="16.5" y="33" width="7" height="17" rx="2.5" fill={wood} /><circle cx="20" cy="19" r="18" fill={wood} /><circle cx="20" cy="18.5" r="16.2" fill={front} /><path d="M7 27.5c7 5 19 5 26 0l-3.5 6.5h-19Z" fill={wood} /><path d="M9 14a12 12 0 0 1 9-8" stroke="#fff" strokeOpacity=".5" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg>;

export function Logo() {
  return <h1 className="logo" aria-label="Pongerchamps"><span aria-hidden>P<i className="paddle"><svg viewBox="0 0 44 62"><g transform="rotate(-24 22 24)"><rect x="17.5" y="38" width="9" height="22" rx="3" fill="#e0a35c" /><circle cx="22" cy="22" r="21" fill="#e0a35c" /><circle cx="22" cy="21.5" r="19" fill="#e2263c" /><path d="M7 32.5c8 6 22 6 30 0l-5 8.5H12Z" fill="#e0a35c" /><path d="M9.5 17A14 14 0 0 1 20 7.5" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" fill="none" /></g></svg></i>NGER</span><span aria-hidden>CHAMPS<b className="hop" /></span></h1>;
}

/** What to do with the phone and the thumb, shown instead of described. */
export const Thumb = () => <svg viewBox="0 0 24 24" className="thumbicon" aria-hidden><path d="M12 3v9m-4-5 4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /><circle cx="12" cy="18" r="4" fill="currentColor" /></svg>;
export function Move({ g, keys }: { g: Gesture; keys?: boolean }) {
  if (keys && (g === 'turn' || g === 'tip')) return <div className="move keys" aria-hidden>{(g === 'turn' ? ['A', 'D'] : ['W', 'S']).map(k => <kbd key={k}>{k}</kbd>)}</div>;
  return <div className={`move ${g}`} aria-hidden><div className="phone"><i className="net" />{g !== 'turn' && g !== 'tip' && <><svg viewBox="0 0 60 60" className="way">{WAYS[g]?.map((d, i) => <path key={i} d={d} />)}</svg><b className="dot" /></>}</div></div>;
}
const WAYS: Partial<Record<Gesture, string[]>> = { up: ['M30 48V12m-8 8 8-8 8 8'], aim: ['M24 46 10 16m-1 10 1-10 9 5', 'M36 46 50 16m-9 5 9-5 1 10'], down: ['M30 12v36m-8-8 8 8 8-8'], short: ['M30 22v15m-7-7 7 7 7-7'], hold: ['M30 40V10m-8 8 8-8 8 8'], serve: ['M30 48V12m-8 8 8-8 8 8'], curve: ['M24 50C46 40 46 22 26 12m11-1-11 1 4 10'], tap: [], trick: ['M30 48V12m-8 8 8-8 8 8'], dance: ['M12 30h36m-8-8 8 8-8 8M20 22l-8 8 8 8'], choose: [] };
