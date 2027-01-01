// The two typefaces come with the game. They have to be there before any arena or scoreboard is painted.
import nunito from '../assets/fonts/nunito.woff2';
import paytone from '../assets/fonts/paytone-one.woff2';

/** How long the game waits for them, in seconds. After that it begins with the phone's own font. */
const PATIENCE = 4;

export async function loadFonts() {
  const list = [
    new FontFace('Paytone One', `url(${paytone}) format('woff2')`, { weight: '400' }),
    new FontFace('Nunito', `url(${nunito}) format('woff2')`, { weight: '200 1000' }),
  ];
  const all = Promise.all(
    list.map(async f => {
      try {
        document.fonts.add(await f.load());
      } catch {
        /* the system font will do */
      }
    }),
  );
  await Promise.race([all, new Promise(late => setTimeout(late, PATIENCE * 1000))]);
}
