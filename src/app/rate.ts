// How many pictures per second a screen needs. Menus and the pause show the same 3D world as a match, but nobody has to
// hit a ball there, and every picture costs battery and heat. A match always gets everything the phone can do.
import type { Ui } from './store.ts';

/** So long everything stays at full speed after a touch or a change of screen: the camera and the cards are on their way then. */
export const LIVELY = 1.5;
/** At the start the phone shows for a while how fast it is, so that the first match has the right sharpness from its first ball. */
export const WARM = 6;
const MENU = 1000 / 30,
  PAUSE = 1000 / 12;

/** The shortest time between two pictures in milliseconds, 0 for as many as possible. `quiet` is how many seconds ago something happened. */
export function restful(u: Pick<Ui, 'screen' | 'panel' | 'mode'>, still: boolean, quiet: number, t: number): number {
  if (quiet < LIVELY || t < WARM) return 0;
  if (u.screen === 'play' || u.screen === 'watch' || u.screen === 'grip')
    return still && u.panel === 'pause' && u.mode !== 'friend' ? PAUSE : 0;
  return u.screen === 'speed' || u.screen === 'boot' ? 0 : MENU;
}
/** Screens come at fixed moments, so a picture that is only a hair too early counts as in time. */
export const due = (gap: number, least: number) => gap >= least - 4;
