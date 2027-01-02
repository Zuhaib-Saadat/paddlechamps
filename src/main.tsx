import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { fitText } from './app/bigtext.ts';
import { breakdown, listen, slip } from './app/errors.ts';
import { loadFonts } from './app/fonts.ts';
import './app/styles/index.ts';
import { Game } from './game.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const noStart = (e: unknown) => {
  slip(e);
  breakdown("The game couldn't start", "Load it again. If that doesn't help, close some other apps or try another browser.");
};
const canDraw = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
};

async function run() {
  if ((window as unknown as { tooOld?: boolean }).tooOld) return; // index.html has said so
  let game: Game | undefined;
  listen(() => (game ? (game.ui.get().panel ?? game.ui.get().screen) : 'start'));
  (window as unknown as { begun?: () => void }).begun?.(); // from here on the page does not have to watch over the start any more, see index.html
  if (!canDraw()) {
    el('ui').innerHTML =
      '<p class="sorry">This browser can\'t draw the game in 3D, because it has no WebGL. Try an up-to-date Chrome, Safari or Firefox.</p>';
    return;
  }
  try {
    await loadFonts();
    fitText();
    game = new Game(el<HTMLCanvasElement>('view'), el('stage'), el<HTMLCanvasElement>('ink'));
    const g = game;
    Object.assign(window, { game }); // for tests and for the curious
    createRoot(el('ui'), {
      onUncaughtError: e => {
        slip(e);
        g.broken();
      },
    }).render(<App game={game} />);
    await game.start();
    // A copy for when there is no internet. Some browsers refuse, for example in private windows, and the game is the same without it.
    if (import.meta.env.PROD) void navigator.serviceWorker?.register('./sw.js').catch(() => undefined);
  } catch (e) {
    noStart(e);
  }
}
void run();
