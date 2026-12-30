// The place where adverts would go one day. There are none, so nothing of this is ever seen in the normal game.
// The only moment for one is after a run is over: "one more ball" in exchange for watching, once per run, always the player's choice.
// The difficulty knows nothing about this file, and this file knows nothing about the difficulty. That has to stay so: see director.ts.
export interface Ads {
  /** Is there one that could be shown right now? */
  ready(): boolean;
  /** Shows it. True if it was watched to the end. */
  show(): Promise<boolean>;
}
export const NONE: Ads = { ready: () => false, show: () => Promise.resolve(false) };
/** Seconds the pretend advert takes. */
export const PRETEND_SECS = 5;
/** Stands in for a real one while trying it out (address with ?ads: offered after every run). */
export const PRETEND: Ads = { ready: () => true, show: () => new Promise(ok => setTimeout(() => ok(true), PRETEND_SECS * 1000)) };

/** Is it worth asking? Only for a run that got somewhere: nobody wants to rescue the first minute. */
export const worth = (score: number, goal: number, beaten: number) => beaten >= 3 || (goal > 0 && score >= goal * 0.5);
