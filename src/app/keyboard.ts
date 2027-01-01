// The keyboard of a phone lies over the page, and the browser only says how much of it can still be seen.
// While somebody writes, the menus fit into that part; the picture behind them keeps its size and its place.

/** The field somebody is writing in, if any. All of them are textareas: above any other field Chrome on Android shows a bar with passwords, cards and addresses. */
export const writing = (): HTMLTextAreaElement | null =>
  document.activeElement instanceof HTMLTextAreaElement ? document.activeElement : null;

export function besideKeyboard(stage: HTMLElement) {
  const v = window.visualViewport,
    d = document.documentElement;
  if (!v) return;
  const fit = () => {
    const field = writing(),
      on = !!field && (d.dataset.turned ?? '0') === '0' && v.scale < 1.05 && stage.offsetHeight - v.height > 100,
      was = 'typing' in d.dataset;
    if (!on) {
      if (!was) return;
      delete d.dataset.typing;
      stage.style.translate = '';
      scrollTo(0, 0);
      return;
    }
    d.dataset.typing = field!.closest('.say') ? 'say' : 'name';
    d.style.setProperty('--seen', `${Math.round(v.height)}px`);
    stage.style.translate = `0 ${Math.round(v.offsetTop)}px`;
  };
  v.addEventListener('resize', fit);
  v.addEventListener('scroll', fit);
  addEventListener('focusin', () => {
    fit();
    if (!writing() || !document.fullscreenElement || !matchMedia('(pointer: coarse)').matches) return;
    // Should a phone keep quiet about its keyboard while the game fills the whole screen, then the game steps back from that. The next match fills it again.
    setTimeout(() => {
      if (writing() && !('typing' in d.dataset) && document.fullscreenElement)
        void document.exitFullscreen().catch(() => {
          /* it stays as it is */
        });
    }, 900);
  });
  // The picture keeps its size while somebody writes: whatever has changed in the meantime is made up for now.
  addEventListener('focusout', () =>
    setTimeout(() => {
      fit();
      if (!writing())
        setTimeout(() => {
          if (!writing() && (stage.offsetWidth !== innerWidth || stage.offsetHeight !== innerHeight)) dispatchEvent(new Event('resize'));
        }, 400);
    }),
  );
  // A tap beside the field puts the keyboard away. The game keeps such taps from the browser, so it does not happen by itself.
  stage.addEventListener('pointerdown', e => {
    if ('typing' in d.dataset && !(e.target as Element).closest('textarea, button, a, [data-scroll]')) writing()?.blur();
  });
}
