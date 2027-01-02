// "Hit it so that it lands THERE": finds the launch velocity that takes the ball from the racket to a spot.
// Works in the hitter's own frame (they stand at +z and hit towards -z) and searches with the real flight,
// so air drag and spin are included and a perfectly struck ball lands where it was aimed, every time.
import { copyBall, newBall, stepBall, type Ball } from './ball.ts';
import { BALL, CEILING, NET_TOP, STEP, TABLE } from './constants.ts';

export interface Launch {
  vx: number;
  vy: number;
  vz: number;
  time: number;
  clear: number;
}
export interface Spot {
  x: number;
  z: number;
}
interface Landing {
  x: number;
  z: number;
  t: number;
  net: number;
}

const probe = newBall();
const surface = TABLE.y + BALL.r;

/** Where the ball comes down to table height, as if the table went on for ever and there were no net. */
function land(from: Ball, vx: number, vy: number, vz: number, top: number, side: number): Landing {
  copyBall(from, probe);
  probe.vx = vx;
  probe.vy = vy;
  probe.vz = vz;
  probe.top = top;
  probe.side = side;
  let net = 9;
  for (let i = 1; i < 480; i++) {
    const x0 = probe.x,
      y0 = probe.y,
      z0 = probe.z;
    freeStep(probe);
    if (z0 > 0 && probe.z <= 0) net = y0 + (probe.y - y0) * (z0 / (z0 - probe.z));
    if (probe.vy < 0 && probe.y <= surface) {
      const k = (y0 - surface) / Math.max(1e-6, y0 - probe.y);
      return { x: x0 + (probe.x - x0) * k, z: z0 + (probe.z - z0) * k, t: (i - 1 + k) * STEP, net };
    }
  }
  return { x: probe.x, z: probe.z, t: 4, net };
}

/** Flight without touching anything: lifts the ball far above table and net for the time of the step. */
function freeStep(b: Ball) {
  const y = b.y;
  b.y = 50 + y;
  stepBall(b, STEP);
  b.y -= 50;
}

/**
 * speed: how fast it leaves the racket along the ground. If at that speed it would not clear the net by `clear`,
 * it is hit more softly, and so higher, until it does. That is what a player with good timing does by themselves.
 * It never rises above `ceiling`: then it is hit harder instead.
 */
export function aimAt(from: Ball, spot: Spot, speed: number, top: number, side: number, clear: number, ceiling: number = CEILING): Launch {
  let s = speed,
    best: Launch | null = null;
  for (let tries = 0; tries < 16; tries++) {
    const hit = solve(from, spot, s, top, side);
    if (!best || hit.clear > best.clear) best = hit;
    if (hit.clear >= clear) {
      best = hit;
      break;
    }
    s *= 0.93;
  }
  // Too slow means too high: a little faster, until it stays on the picture.
  for (let tries = 0; tries < 14 && peak(from, best!) > ceiling; tries++) best = solve(from, spot, (s *= 1.07), top, side);
  return best!;
}

const peak = (from: Ball, l: Launch) => (l.vy > 0 ? from.y + (l.vy * l.vy) / (2 * BALL.g) : from.y);

function solve(from: Ball, spot: Spot, speed: number, top: number, side: number): Launch {
  let aimX = spot.x,
    wasX = 0,
    wasMiss = 0,
    vx = 0,
    vz = 0,
    vy = 0,
    last: Landing = { x: 0, z: 0, t: 0, net: 0 };
  for (let turn = 0; turn < 5; turn++) {
    const dx = aimX - from.x,
      dz = spot.z - from.z,
      d = Math.sqrt(dx * dx + dz * dz) || 1;
    vx = (dx / d) * speed;
    vz = (dz / d) * speed;
    // Further up means further away, at any speed used in this game: halve the range until it fits.
    let lo = -8,
      hi = 7;
    for (let i = 0; i < 22; i++) {
      vy = (lo + hi) / 2;
      last = land(from, vx, vy, vz, top, side);
      if (last.z > spot.z) lo = vy;
      else hi = vy;
    }
    const miss = last.x - spot.x;
    if (Math.abs(miss) < 0.004) break;
    // Sidespin carries it sideways: aim beside the spot, as far as the last two tries suggest.
    const slope = turn && Math.abs(aimX - wasX) > 1e-6 ? (miss - wasMiss) / (aimX - wasX) : 1;
    wasX = aimX;
    wasMiss = miss;
    aimX -= miss / Math.max(0.3, slope);
  }
  return { vx, vy, vz, time: last.t, clear: last.net - NET_TOP - BALL.r };
}

/**
 * A serve touches the server's own half first. Tries several downward angles and, for each, the speed that makes the
 * second bounce land on the spot; keeps the one with a sensible first bounce that is closest to the wanted clearance.
 * as: a serve much like it, whose angle is taken over, which saves most of the work.
 */
export function aimServe(from: Ball, spot: Spot, top: number, side: number, clear: number, soft = 1, as?: Launch): Launch {
  let best: Launch | null = null,
    bestCost = Infinity;
  for (let vy = as ? as.vy : -2.4; vy <= (as ? as.vy : 0.6); vy += 0.2) {
    let aimX = spot.x,
      lo = 1.2,
      hi = 7.5,
      vx = 0,
      vz = 0,
      r = serveFlight(from, 0, vy, -3, top, side);
    for (let turn = 0; turn < 3; turn++) {
      const dx = aimX - from.x,
        dz = spot.z - from.z,
        d = Math.sqrt(dx * dx + dz * dz) || 1;
      lo = 1.2;
      hi = 7.5;
      for (let i = 0; i < 14; i++) {
        const s = (lo + hi) / 2;
        vx = (dx / d) * s;
        vz = (dz / d) * s;
        r = serveFlight(from, vx, vy, vz, top, side);
        if (r.z > spot.z) lo = s;
        else hi = s;
      }
      const miss = r.x - spot.x;
      if (Math.abs(miss) < 0.006) break;
      aimX -= miss;
    }
    if (!r.ok || Math.abs(r.z - spot.z) > 0.05) continue;
    const over = r.net - NET_TOP - BALL.r;
    const cost = Math.abs(over - clear) * 4 + (over < 0.02 ? 5 : 0) + Math.abs(r.first - 0.8) + Math.abs(r.t - soft) * 0.5;
    if (cost < bestCost) {
      bestCost = cost;
      best = { vx, vy, vz, time: r.t, clear: over };
    }
  }
  return best ?? as ?? { vx: 0, vy: -0.8, vz: -3.4, time: 1, clear: 0.05 };
}

function serveFlight(from: Ball, vx: number, vy: number, vz: number, top: number, side: number) {
  copyBall(from, probe);
  probe.vx = vx;
  probe.vy = vy;
  probe.vz = vz;
  probe.top = top;
  probe.side = side;
  let first = 0,
    net = 0,
    ok = true;
  for (let i = 1; i < 420; i++) {
    const y0 = probe.y,
      z0 = probe.z;
    if (!first) {
      const touch = stepBall(probe, STEP);
      if (touch?.kind === 'table') {
        first = touch.z;
        if (touch.z < 0.15 || touch.z > TABLE.halfL - 0.08) ok = false;
      } else if (touch || probe.z < 0) return { x: probe.x, z: probe.z > 0 ? 9 : -9, t: 9, net: 0, first, ok: false };
      continue;
    }
    freeStep(probe);
    if (z0 > 0 && probe.z <= 0) net = y0 + (probe.y - y0) * (z0 / (z0 - probe.z));
    if (probe.vy < 0 && probe.y <= surface) return { x: probe.x, z: probe.z, t: i * STEP, net, first, ok };
  }
  return { x: probe.x, z: probe.z, t: 9, net, first, ok: false };
}
