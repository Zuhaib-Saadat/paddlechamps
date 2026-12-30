// The two typefaces come with the game. They have to be there before any arena or scoreboard is painted.
import nunito from '../assets/fonts/nunito.woff2';
import paytone from '../assets/fonts/paytone-one.woff2';

export async function loadFonts() {
  const list = [new FontFace('Paytone One', `url(${paytone}) format('woff2')`, { weight: '400' }), new FontFace('Nunito', `url(${nunito}) format('woff2')`, { weight: '200 1000' })];
  await Promise.all(list.map(async f => { try { document.fonts.add(await f.load()); } catch { /* the system font will do */ } }));
}
