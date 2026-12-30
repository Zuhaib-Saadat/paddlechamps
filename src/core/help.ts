// What the settings mean in numbers. Shared by the game and by the tool that checks the difficulty.
export type Level = 'easy' | 'normal' | 'pro';
/** ease: how much wider the timing windows are. tempo: how fast the opponents play. */
export const HELP: Record<Level, { ease: number; tempo: number }> = { easy: { ease: 1.35, tempo: 0.92 }, normal: { ease: 1.08, tempo: 1 }, pro: { ease: 0.82, tempo: 1.05 } };
/** How many metres the feet find by themselves. */
export const FEET = { full: 0.75, some: 0.38, none: 0 } as const;
/** Sideways they find less, unless they do everything: running left and right is the player's part of the game. */
export const sideways = (feet: number) => (feet >= FEET.full ? feet : feet * 0.53);
