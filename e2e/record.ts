// Writes down what the game does in twenty sessions: everything the menus are told, every sound, vibration and order to
// the 3D world, where the camera stands, and what is saved in the end. Time, dice and thumbs are the same every time, so
// two recordings of a game that was only tidied up have to be the same, letter by letter:
//   GAME=http://127.0.0.1:5196/ node --import ./tools/ts.mjs e2e/record.ts <folder> [how many]
//   diff -r before after
import { mkdirSync, writeFileSync } from 'node:fs';
import { KNOWN, finish, open, type Phone } from './browser.ts';
import { RICH } from './screens.ts';

const [dir = 'recording', many = '20'] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });

const WATCH = `(() => {
  const g = window.game, log = window.log = [], t0 = performance.now(), keep = (k, v) => log.push(((performance.now() - t0) / 1000).toFixed(2) + ' ' + k + ' ' + v);
  /** Only plain things, and not deep: an object of the 3D world would drag the whole scene along. */
  const plain = (v, deep) => typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : typeof v === 'string' ? (v.length > 300 ? 'text of ' + v.length : v) : v === null || typeof v !== 'object' ? (typeof v === 'function' ? 'function' : v) : Array.isArray(v) ? (deep ? v.slice(0, 12).map(x => plain(x, deep - 1)) : 'list of ' + v.length) : Object.getPrototypeOf(v) !== Object.prototype ? v.constructor.name : deep ? Object.fromEntries(Object.entries(v).slice(0, 24).map(([k, x]) => [k, plain(x, deep - 1)])) : '{}';
  const text = v => JSON.stringify(plain(v, 3)) ?? '';
  let old = { ...g.ui.get() };
  g.ui.sub(() => { const now = g.ui.get(); for (const k of Object.keys(now)) if (now[k] !== old[k]) { const s = text(now[k]); if (s !== text(old[k])) keep('ui.' + k, s.slice(0, 600)); } old = { ...now }; });
  const wrap = (o, name, skip) => { for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(o))) { const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(o), k); if (k === 'constructor' || typeof d.value !== 'function' || skip.includes(k)) continue; const f = o[k].bind(o); o[k] = (...a) => { keep(name + '.' + k, text(a).slice(0, 300)); return f(...a); }; } };
  wrap(g.sound, 'sound', ['update', 'tick', 'guard']); wrap(g.world, 'world', ['draw', 'remember', 'shot', 'playerAt', 'petAt', 'faceOf', 'shed', 'leave', 'showCue', 'put']);
  let n = 0; const shot = g.world.shot.bind(g.world); g.world.shot = (...a) => { if (n++ % 12 === 0) keep('camera', text(a)); return shot(...a); };
  let k = 0; const remember = g.world.remember.bind(g.world); g.world.remember = m => { if (k++ % 40 === 0) keep('match', text([m.t, m.phase, m.score, m.ball?.p ?? m.ball?.x, m.players[0].x, m.players[0].z, m.players[1].x, m.players[1].z])); return remember(m); };
  navigator.vibrate = v => { keep('buzz', text(v)); return true; };
})()`;
/** A clock of our own. It follows the real one until the game wants its first picture, and from then on it moves in pictures of 16 ms, and only when it is told to. */
const CLOCK = `(() => {
  const real = { now: performance.now.bind(performance), set: setTimeout.bind(window), D: Date }, line = []; let now = real.now(), id = 1, held = false;
  const at = (f, ms, every, a) => { const w = id++; line.push({ w, t: now + Math.max(0, +ms || 0), f, every, a }); return w; }, off = w => { const i = line.findIndex(x => x.w === w); if (i >= 0) line.splice(i, 1); };
  const call = (f, a) => { try { f(...a); } catch (e) { real.set(() => { throw e; }); } };
  const to = t => { for (;;) { let n = null; for (const x of line) if (!x.pic && x.t <= t && (!n || x.t < n.t || (x.t === n.t && x.w < n.w))) n = x; if (!n) break; now = Math.max(now, n.t); if (n.every === undefined) off(n.w); else n.t += Math.max(1, n.every); call(n.f, n.a); } now = t; if (held) for (const x of line.filter(x => x.pic)) { off(x.w); call(x.f, [now]); } };
  window.setTimeout = (f, ms, ...a) => at(f, ms, undefined, a); window.setInterval = (f, ms, ...a) => at(f, ms, +ms || 0, a); window.clearTimeout = window.clearInterval = window.cancelAnimationFrame = off;
  window.requestAnimationFrame = f => { if (!held && f === window.game?.frame) { held = true; now = 60000; } const w = id++; line.push({ w, pic: true, f }); return w; }; window.requestIdleCallback = f => at(() => f({ didTimeout: false, timeRemaining: () => 9 }), 1, undefined, []); window.cancelIdleCallback = off;
  performance.now = () => now; Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now }); Object.defineProperty(BaseAudioContext.prototype, 'currentTime', { get: () => now / 1000 }); const wake = AudioContext.prototype.resume; AudioContext.prototype.resume = function () { void wake.call(this); return Promise.resolve(); };
  /* A line that never opens. */ window.WebSocket = class extends EventTarget { readyState = 0; static OPEN = 1; send() {} close() {} }; crypto.getRandomValues = l => { for (let i = 0; i < l.length; i++) l[i] = Math.floor(Math.random() * 2 ** 32); return l; }; ScreenOrientation.prototype.lock = async () => {}; if (window.WakeLock) WakeLock.prototype.request = async () => ({ release: async () => {} });
  const zero = real.D.parse('2027-01-05T15:00:00'); window.Date = class extends real.D { constructor(...a) { if (a.length) super(...a); else super(zero + now); } static now() { return zero + now; } };
  const pump = () => { if (!held) { to(real.now()); real.set(pump, 8); } }; pump();
  const pipe = new MessageChannel(), waiting = []; pipe.port1.onmessage = () => waiting.shift()?.(); /** Everybody else who waits for a turn, like React, gets one too. */ const turn = () => new Promise(r => { waiting.push(r); pipe.port2.postMessage(0); });
  window.run = async ms => { for (let left = Math.max(1, Math.round(ms / 16)); left > 0; left--) { to(now + 16); for (let i = 0; i < 4; i++) await turn(); } await new Promise(r => real.set(r, 0)); };
})()`;
/** The same dice every time. Everything random in the game comes from here or from a seed that does. */
const DICE = `(() => { let s = 12345; window.dice = n => { s = n; }; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647; })()`;

type Way = 'rally' | 'match' | 'lesson' | 'flair' | 'menus' | 'all';
const WAYS: Way[] = ['rally', 'all', 'match', 'menus', 'lesson', 'flair', 'rally', 'all', 'match', 'all'];

/** A thumb on the picture: a swipe, a bow, a circle, an S, a tap or a double tap. */
async function thumb(p: Phone, r: () => number) {
  const x = 120 + r() * 180,
    y = 560 + r() * 200,
    kind = Math.floor(r() * 6),
    long = 90 + r() * 140,
    way = r() < 0.5 ? -1 : 1,
    lean = (r() - 0.5) * 90;
  const path: [number, number][] = [[x, y]];
  const n = kind === 2 ? 14 : 8;
  for (let i = 1; i <= n && kind < 4; i++) {
    const k = i / n;
    if (kind === 2) path.push([x + way * 60 * Math.sin(k * 6.6), y - 60 + 60 * Math.cos(k * 6.6)]);
    else
      path.push([
        x + lean * k + (kind === 1 ? way * 45 * Math.sin(k * 3.14) : kind === 3 ? way * 40 * Math.sin(k * 6.28) : 0),
        y - long * k,
      ]);
  }
  const ev = (type: string, [a, b]: [number, number]) =>
    p.page.evaluate(
      `(document.elementFromPoint(${a}, ${b}) ?? document.body).dispatchEvent(new PointerEvent('${type}', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: ${a}, clientY: ${b}, buttons: ${type === 'pointerup' ? 0 : 1} }))`,
    );
  for (let again = 0; again < (kind === 5 ? 2 : 1); again++) {
    await ev('pointerdown', path[0]!);
    if (r() < 0.25) await p.run(300 + r() * 500);
    for (const q of path.slice(1)) {
      await p.run(16);
      await ev('pointermove', q);
    }
    await p.run(16);
    await ev('pointerup', path[path.length - 1]!);
    if (kind === 5) await p.run(60);
  }
}

async function session(n: number) {
  const way = WAYS[n % WAYS.length]!,
    saved =
      n % 7 === 5
        ? undefined
        : n % 3
          ? { ...KNOWN, stars: { gramps: 3, polly: 2 }, points: 300, me: { xp: 900, style: 2000, own: [], seen: 2 } }
          : RICH;
  let s = n * 7919 + 17;
  const r = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const p = await open({
    saved,
    size: n % 4 === 3 ? [1280, 720] : n % 4 === 1 ? [320, 568] : [414, 900],
    before: x => x.addInitScript(`${CLOCK};${DICE}`),
  });
  p.run = ms => p.page.evaluate(`window.run(${ms})`);
  await p.run(5000);
  await p.page.evaluate(`window.dice(${n + 1})`);
  await p.do(`g.controls.moves = '${n % 4 === 3 ? 'keys' : 'tilt'}'`);
  await p.run(1000);
  await p.page.evaluate(WATCH);
  if (way === 'flair') await p.do("g.flair = true; g.begin('lesson')");
  else if (way !== 'menus' && way !== 'all') await p.do(`g.begin('${way}')`);
  for (let i = 0; i < 110; i++) {
    const x = r();
    await p.do(`window.bot.on = ${r() < 0.75}; window.bot.pace = ${(0.2 + r() * 0.7).toFixed(2)}`);
    if (way !== 'menus' && x < 0.45) await thumb(p, r);
    else if (x < 0.5) await p.do('g.pause()');
    else if (x < 0.54) await p.do('if (u.panel || u.screen !== "title") g.back()');
    else if (way === 'menus' || way === 'all' || (x < 0.8 && (await p.do<boolean>("return !!u.panel || u.screen !== 'play'"))))
      await p.page.evaluate(
        `(() => { const l = [...document.querySelectorAll('#ui button')].filter(b => !b.disabled && !/Delete|Start over|Replace|Copy|Share|Invite|Open a lobby/.test(b.innerText)); l[Math.floor(${r()} * l.length)]?.click(); })()`,
      );
    await p.run(Math.round(100 + r() * (way === 'menus' ? 900 : 1500)));
  }
  await p.do('g.title()');
  await p.run(1500);
  const log = await p.page.evaluate<string[]>('window.log'),
    store = await p.page.evaluate<string>('JSON.stringify(Object.fromEntries(Object.entries(localStorage).sort()), null, 1)');
  writeFileSync(`${dir}/${String(n).padStart(2, '0')}-${way}.txt`, `${log.join('\n')}\n${store}\n`);
  await p.close();
  return `${n} ${way}: ${log.length} lines`;
}

const left = Array.from({ length: Number(many) }, (_, i) => i);
await Promise.all(
  [0, 1].map(async () => {
    for (let n = left.shift(); n !== undefined; n = left.shift()) console.log(await session(n));
  }),
);
await finish();
