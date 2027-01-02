// Every number that shapes how the game feels. Metres, seconds, radians.
//
// Directions, seen by the player at the bottom of the screen: x to the right, y up, z towards the player.
// Side 0 stands at +z (you), side 1 at -z (the opponent). Much of the code works in a side's OWN frame,
// where +z is always "my half" and +x is always "my right", so both sides share exactly the same rules.

export const STEP = 1 / 120;

export type Side = 0 | 1;
export const other = (side: Side): Side => (side === 0 ? 1 : 0);
/** +1 for side 0, -1 for side 1: multiplies x and z to change between the world and a side's own frame. */
export const facing = (side: Side): 1 | -1 => (side === 0 ? 1 : -1);

/** Real length and height, but much wider than a real table (0.76): sideways play is what tilting is for, and even an ordinary ball should ask for a step. */
export const TABLE = { halfL: 1.37, halfW: 1.2, y: 0.76, net: 0.1525, netOver: 0.12 } as const;
/** No shot goes higher than this: beyond it the ball would leave the picture, and nobody could tell where it is. */
export const CEILING = 2.6;
export const NET_TOP = TABLE.y + TABLE.net;

export const BALL = {
  /** Radius for collisions. It is drawn larger, or nobody would see it on a phone. */
  r: 0.028,
  /** Lighter than on Earth: slow rallies stay flat and readable instead of turning into lobs. */
  g: 6.2,
  drag: 0.045,
  /** Extra downward pull per unit of topspin and of speed (backspin lifts). */
  magnus: 0.42,
  /** Sideways pull per unit of sidespin and of speed. */
  curve: 0.5,
} as const;

export const BOUNCE = {
  up: 0.86,
  /** Topspin stays low, backspin sits up. */
  upTop: -0.08,
  along: 0.86,
  /** Topspin shoots forward, backspin checks. */
  alongTop: 0.2,
  kick: 0.35,
  sideKick: 0.5,
  keepTop: 0.55,
  keepSide: 0.6,
  floorUp: 0.62,
  floorAlong: 0.75,
  /** A ball with so much speed along the table (m/s) skids: the most it may jump up (m/s), when that begins and when it is fully so. */
  skid: { from: 4.6, full: 6, soft: 5, up: 2.65 },
} as const;

/** Where a player can stand, in their own frame. The end of the table is at z = 1.37. */
export const COURT = {
  x: 1.65,
  zNear: 1.6,
  zReady: 1.95,
  zFar: 3.0,
  /** Only for a ball that is left to drop below the table. */ zDeep: 3.4,
} as const;

export const BODY = {
  speed: 3.8,
  accel: 26,
  /** How eagerly a player closes the gap to where they want to be (1/s). */
  follow: 10,
  /** Winding up for a power shot costs footwork. */
  chargeSlow: 0.5,
  /** Just after a swing the feet need a moment. */
  swingSlow: 0.7,
  /** Turning around on the way. */
  twirlSlow: 0.6,
  /** The racket meets the ball this far in front of the body and this far beside it. */
  front: 0.42,
  fore: 0.36,
  back: 0.3,
  /** Up to here (sideways from the body) a hit is comfortable; from there to `reach` it is a stretch. */
  comfy: 0.45,
  reach: 0.8,
  /** How far a lunge over the table can shorten the distance to a short ball. */
  lunge: 0.72,
  jump: 1.8,
  /** Standing at the table, the body can lean this much further in over it for a short ball. */
  over: 0.6,
  /** A ball that lands this close to the net may be taken early by leaning in, high above the table, instead of waiting for it. */
  short: 0.72,
} as const;

/** From the moment a swing starts until the racket is at the ball. */
export const LEAD = 0.06;
/** How long after contact the rest of a swipe may still correct where the ball goes. */
export const REFINE = 0.07;
