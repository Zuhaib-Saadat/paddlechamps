// Larger writing. Chrome enlarges the whole page for whoever has set that on the phone, which changes nothing here. But browsers inside other
// apps, and some others, enlarge the letters alone. Up to MOST they may: the menus have room for that (styles/big.css). What goes beyond it,
// and what stands in a place of fixed size (logo, scores), is taken back again.

/** As much larger as every screen can take. Tried in e2e/screens.test.ts. */
export const MOST = 1.3;
/** For a browser that draws letters `zoom` times as large: what the game has to multiply its sizes with, for writing and for what never grows. */
export function sizes(zoom: number): { text: number; still: number; big: boolean } {
  if (!Number.isFinite(zoom) || zoom < 0.3 || zoom > 9 || Math.abs(zoom - 1) < 0.03) return { text: 1, still: 1, big: false };
  const wish = Math.min(MOST, Math.max(1, zoom));
  return { text: wish / zoom, still: 1 / zoom, big: wish > 1.03 };
}
/** How much larger the letters of the page are than they should be: a word on the page against the same word on a canvas, which nobody enlarges. */
function zoom(): number {
  const el = document.createElement('span'),
    c = document.createElement('canvas').getContext('2d');
  if (!c) return 1;
  el.className = 'probe';
  el.textContent = 'Paddle Champs';
  document.body.append(el);
  c.font = '700 100px Nunito, system-ui, sans-serif';
  const z = el.getBoundingClientRect().width / c.measureText(el.textContent).width;
  el.remove();
  return z;
}
export function fitText() {
  const fit = () => {
    const d = document.documentElement,
      s = sizes(zoom());
    d.style.setProperty('--text', s.text.toFixed(4));
    d.style.setProperty('--still', s.still.toFixed(4));
    if (s.big) d.dataset.big = '';
    else delete d.dataset.big;
  };
  fit();
  addEventListener('resize', fit);
  // The setting can only be changed while the game is not in front.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fit();
  });
}
