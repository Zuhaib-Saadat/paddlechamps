// Runs in the page: looks at everything on the screen and says what is cut off, covered, squeezed or too small for a thumb.
window.audit = () => {
  // Whatever slides or fades in has arrived; only what moves for ever goes on.
  for (const a of document.getAnimations())
    if (a.effect?.getComputedTiming().iterations !== Infinity)
      try {
        a.finish();
      } catch {
        /* has no end */
      }
  const box = document.getElementById('ui'),
    found = [],
    page = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const name = el => (el.getAttribute('aria-label') || el.innerText || el.className || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
  const inside = (r, q, by = 2) => r.left >= q.left - by && r.right <= q.right + by && r.top >= q.top - by && r.bottom <= q.bottom + by;
  const seen = el => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false;
    }
    return true;
  };
  /** The area that scrolls around it, if there is one. */
  const scroller = el => {
    for (let e = el.parentElement; e && e !== box; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (/auto|scroll/.test(s.overflowX + s.overflowY)) return e;
    }
    return null;
  };

  for (const el of box.querySelectorAll('button, a, textarea')) {
    const r = el.getBoundingClientRect();
    if (!seen(el) || r.width < 2) continue;
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2,
      sc = scroller(el);
    if (sc && !inside({ left: x, right: x, top: y, bottom: y }, sc.getBoundingClientRect(), -2)) continue; // scrolled away
    if (!sc && !inside(r, page)) found.push(`button cut off: ${name(el)}`);
    if (el.disabled || getComputedStyle(el).pointerEvents === 'none') continue;
    const mine = (px, py) => {
      const t = document.elementFromPoint(px, py);
      return !!t && el.contains(t);
    };
    if (!mine(x, y)) {
      const t = document.elementFromPoint(x, y);
      if (t && !t.contains(el) && !t.closest('.veil')) found.push(`button covered: ${name(el)} by ${name(t)}`);
      continue;
    }
    const reach = (dx, dy) => {
        let n = 0;
        while (n < 30 && mine(x + dx * (n + 1), y + dy * (n + 1))) n++;
        return n;
      },
      w = reach(-1, 0) + reach(1, 0) + 1,
      h = reach(0, -1) + reach(0, 1) + 1;
    if (sc && !inside(r, sc.getBoundingClientRect())) continue; // half scrolled away
    if (Math.min(w, h) < 28) found.push(`too small for a thumb: ${name(el)} ${w}x${h}`);
  }
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.textContent.replace(/\s+/g, ' ').trim(),
      el = n.parentElement;
    if (!text || !seen(el) || el.closest('.logo')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const sc = scroller(el),
      size = parseFloat(getComputedStyle(el).fontSize),
      lines = r.height / (size * 1.2);
    // Cut short with three dots: what counts is the box, not the text that goes on behind it.
    if (getComputedStyle(el).textOverflow === 'ellipsis' && inside(el.getBoundingClientRect(), page)) continue;
    if (!sc && !inside(r, page)) found.push(`text off the screen: ${text.slice(0, 40)}`);
    if (sc) {
      const q = sc.getBoundingClientRect();
      if (
        r.bottom > q.top &&
        r.top < q.bottom &&
        (r.left < q.left - 2 || r.right > q.right + 2) &&
        !/auto|scroll/.test(getComputedStyle(sc).overflowX)
      )
        found.push(`text cut off: ${text.slice(0, 40)}`);
    }
    if (lines > 6.5 && r.width < size * 7.5) found.push(`text squeezed into a narrow column: ${text.slice(0, 40)}`);
    const button = el.closest('button'),
      dots = getComputedStyle(el).textOverflow === 'ellipsis';
    if (button && !dots && !button.matches('.round, .level') && !sc && !inside(r, button.getBoundingClientRect(), 4))
      found.push(`text runs out of its button: ${text.slice(0, 40)}`);
  }
  return [...new Set(found)];
};
