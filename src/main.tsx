import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { loadFonts } from './app/fonts.ts';
import './app/styles.css';
import { Game } from './game.ts';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function run() {
  const fonts = loadFonts();
  let game: Game;
  try { await fonts; game = new Game(el<HTMLCanvasElement>('view'), el('stage'), el<HTMLCanvasElement>('ink')); } catch (e) {
    console.error(e); el('ui').innerHTML = '<p class="sorry">This browser cannot draw 3D pictures (WebGL). Please try a current Chrome, Safari or Firefox.</p>'; return;
  }
  Object.assign(window, { game }); // for tests and for the curious
  createRoot(el('ui')).render(<App game={game} />);
  await game.start();
}
void run();
