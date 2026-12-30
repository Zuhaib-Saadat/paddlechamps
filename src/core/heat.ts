// The colours of the multiplier: the badge, the lines of the table and the ball all wear the same one.
export const HEAT = ['#ffffff', '#ffe066', '#ffbe3d', '#ff9440', '#ff6b57', '#ff5c9a', '#e06bff', '#9d8bff', '#4fd2ff', '#fff1a0'] as const;
export const heat = (mult: number) => HEAT[Math.min(HEAT.length, Math.max(1, mult)) - 1]!;
