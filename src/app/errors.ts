// The net under everything that goes wrong. The last errors stay on this phone, and if the game can't go on, a page says so instead of
// leaving the player with a frozen picture. Nothing is sent anywhere: whoever wants to report an error copies the details.

export interface Slip {
  /** Seconds since 1970, of the last time. */ at: number;
  text: string;
  /** What was on the screen. */
  on: string;
  /** How often in a row. */
  n: number;
}
export const SLIPS = 'pongerchamps-errors',
  MOST = 10;
/** Which build this is. Set when the game is built. */
export const BUILD: string = import.meta.env?.VITE_BUILD || 'dev';
/** Built on the owner's own computer and not published: only there the addresses for trying things out open every opponent (?all) and show the pretend advert (?ads). */
export const OWN = BUILD === 'dev';

/** An error in a few lines, whatever was thrown. */
export function describe(e: unknown): string {
  if (e instanceof Error) {
    const head = `${e.name}: ${e.message}`,
      l = (e.stack ?? '')
        .split('\n')
        .map(s => s.trim())
        .filter(s => s && !head.includes(s))
        .slice(0, 5);
    return [head, ...l].join('\n').slice(0, 900);
  }
  try {
    return String(typeof e === 'object' && e !== null ? JSON.stringify(e) : e).slice(0, 900);
  } catch {
    return 'something that cannot be read';
  }
}
/** The same one again only counts up: an error in every picture must not push the others out. */
export function add(l: readonly Slip[], text: string, on: string, at: number): Slip[] {
  const last = l.at(-1);
  return last?.text === text ? [...l.slice(0, -1), { at, text, on, n: last.n + 1 }] : [...l, { at, text, on, n: 1 }].slice(-MOST);
}
/** Whatever was found in the storage. */
export function readSlips(raw: string | null): Slip[] {
  try {
    const l: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(l)
      ? l
          .filter(
            (s): s is Slip =>
              typeof s === 'object' &&
              s !== null &&
              Number.isFinite((s as Slip).at) &&
              typeof (s as Slip).text === 'string' &&
              typeof (s as Slip).on === 'string' &&
              Number.isFinite((s as Slip).n),
          )
          .slice(-MOST)
      : [];
  } catch {
    return [];
  }
}
/** What "Copy details" copies. Addresses lose what stands behind the question mark: there may be a lobby in it. */
export const details = (l: readonly Slip[], about: string) =>
  [
    `Paddle Champs, build ${BUILD}`,
    about,
    ...l.map(s => `\n${new Date(s.at * 1000).toISOString().slice(0, 19)} on ${s.on}${s.n > 1 ? `, ${s.n} times` : ''}\n${s.text}`),
  ]
    .join('\n')
    .replace(/\?[^\s:)]*/g, '');

let slips: Slip[] | null = null,
  told = 0,
  screen = () => 'start',
  shown = false;
/** Notes an error. Seldom enough that one in every picture does not write to the disk every time. */
export function slip(e: unknown) {
  const text = describe(e),
    now = Date.now() / 1000;
  try {
    slips ??= readSlips(localStorage.getItem(SLIPS));
  } catch {
    slips ??= [];
  }
  const fresh = slips.at(-1)?.text !== text;
  slips = add(slips, text, screen(), now);
  if (fresh) console.error(e);
  if (!fresh && now - told < 5) return;
  told = now;
  try {
    localStorage.setItem(SLIPS, JSON.stringify(slips));
  } catch {
    /* then only until the page is closed */
  }
}
export function listen(on: () => string) {
  screen = on;
  addEventListener('error', e => slip(e.error ?? e.message));
  addEventListener('unhandledrejection', e => slip(e.reason));
}

/** The page that says that the game can't go on. Made by hand, because whatever draws the menus may be what has broken. */
export function breakdown(title: string, text: string) {
  if (shown) return;
  shown = true;
  const box = document.createElement('div'),
    b = (name: string, f: (b: HTMLButtonElement) => void, main = false) => {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = main ? 'main' : '';
      x.textContent = name;
      x.onclick = () => f(x);
      return x;
    };
  box.className = 'broken';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-label', title);
  const h = document.createElement('h2'),
    p = document.createElement('p');
  h.textContent = title;
  p.textContent = text;
  const again = b('Load again', () => location.reload(), true);
  box.append(
    h,
    p,
    again,
    b('Copy details', async x => {
      const all = details(slips ?? [], `${navigator.userAgent}, ${innerWidth}x${innerHeight}`);
      try {
        await navigator.clipboard.writeText(all);
        x.textContent = 'Copied';
      } catch {
        const t = document.createElement('textarea');
        t.readOnly = true;
        t.rows = 8;
        t.value = all;
        x.replaceWith(t);
        t.select();
      }
    }),
  );
  document.body.append(box);
  again.focus();
}
