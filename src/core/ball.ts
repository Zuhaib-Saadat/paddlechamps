// The ball: one small step of flight, and what it touches on the way.
import { BALL, BOUNCE, NET_TOP, TABLE, type Side } from './constants.ts';
import { lerp, span } from './math.ts';

/**
 * Spin is measured against the ball's own direction of travel, so it means the same for both players.
 * top: +1 heavy topspin, -1 heavy backspin. side: +1 bends to the right of its path, -1 to the left.
 */
export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  top: number;
  side: number;
}

export type Touch =
  | { kind: 'table'; side: Side; x: number; z: number; speed: number }
  | { kind: 'floor'; x: number; z: number; speed: number }
  | { kind: 'net'; x: number; y: number; cord: boolean; speed: number };

export const newBall = (): Ball => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, top: 0, side: 0 });
export const copyBall = (from: Ball, to: Ball): Ball => Object.assign(to, from);
export const speedOf = (b: Ball) => Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);

const surface = TABLE.y + BALL.r;
const overTable = (x: number, z: number) => Math.abs(x) <= TABLE.halfW + BALL.r * 0.5 && Math.abs(z) <= TABLE.halfL + BALL.r * 0.5;

/** Moves the ball on by dt and reports the first thing it touched, if any. Changes the ball in place. */
export function stepBall(b: Ball, dt: number): Touch | null {
  const flat = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  const speed = Math.sqrt(flat * flat + b.vy * b.vy);
  // The right-hand side of its path: (-dz, dx) for a path (dx, dz).
  const rx = flat > 1e-4 ? -b.vz / flat : 0;
  const rz = flat > 1e-4 ? b.vx / flat : 0;
  const bend = BALL.curve * b.side * flat;
  const slow = BALL.drag * speed;
  b.vx += (rx * bend - slow * b.vx) * dt;
  b.vz += (rz * bend - slow * b.vz) * dt;
  b.vy += (-BALL.g - BALL.magnus * b.top * flat - slow * b.vy) * dt;

  const x0 = b.x,
    y0 = b.y,
    z0 = b.z;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;

  if (z0 * b.z < 0 || (z0 !== 0 && b.z === 0)) {
    const k = z0 / (z0 - b.z),
      y = y0 + (b.y - y0) * k,
      x = x0 + (b.x - x0) * k;
    if (Math.abs(x) <= TABLE.halfW + TABLE.netOver && y < NET_TOP + BALL.r * 0.8 && y > TABLE.y - 0.02)
      return hitNet(b, x, y, Math.sign(z0));
  }
  if (b.vy < 0 && b.y <= surface && y0 > surface - 0.03 && overTable(b.x, b.z)) return hitTable(b, dt, x0, y0, z0);
  if (b.vy < 0 && b.y <= BALL.r) return hitFloor(b, dt);
  return null;
}

/** The bounce happens where the path meets the table, between two steps; the rest of the step is spent on the way up. */
function hitTable(b: Ball, dt: number, x0: number, y0: number, z0: number): Touch {
  const k = y0 > surface ? (y0 - surface) / (y0 - b.y) : 0,
    rest = (1 - k) * dt;
  b.x = x0 + (b.x - x0) * k;
  b.z = z0 + (b.z - z0) * k;
  const at: Touch = { kind: 'table', side: b.z > 0 ? 0 : 1, x: b.x, z: b.z, speed: speedOf(b) };
  const flat = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  const fx = flat > 1e-4 ? b.vx / flat : 0,
    fz = flat > 1e-4 ? b.vz / flat : 0;
  const on = Math.max(0.25, flat * (BOUNCE.along + BOUNCE.alongTop * b.top) + BOUNCE.kick * b.top);
  const kick = BOUNCE.sideKick * b.side;
  b.vx = fx * on - fz * kick;
  b.vz = fz * on + fx * kick;
  b.vy = -b.vy * (BOUNCE.up + BOUNCE.upTop * b.top);
  // A hard ball skids on instead of jumping up, however steeply it came down: over a head nobody could reach it.
  const hard = span(flat, BOUNCE.skid.from, BOUNCE.skid.full);
  if (hard > 0) b.vy = Math.min(b.vy, lerp(BOUNCE.skid.soft, BOUNCE.skid.up, hard));
  b.x += b.vx * rest;
  b.z += b.vz * rest;
  b.y = surface + Math.max(0, b.vy * rest);
  b.top *= BOUNCE.keepTop;
  b.side *= BOUNCE.keepSide;
  return at;
}

function hitFloor(b: Ball, dt: number): Touch | null {
  // Too slow to bounce: it rolls until it lies still, and nothing more happens.
  if (b.vy > -0.4) {
    const k = Math.max(0, 1 - 1.6 * dt);
    b.y = BALL.r;
    b.vy = 0;
    b.vx *= k;
    b.vz *= k;
    return null;
  }
  const speed = speedOf(b);
  b.y = BALL.r;
  b.vy = -b.vy * BOUNCE.floorUp;
  b.vx *= BOUNCE.floorAlong;
  b.vz *= BOUNCE.floorAlong;
  b.top *= 0.4;
  b.side *= 0.4;
  return { kind: 'floor', x: b.x, z: b.z, speed };
}

/** Clipping the top of the net slows the ball and may let it dribble over; lower down it drops back. */
function hitNet(b: Ball, x: number, y: number, from: number): Touch {
  const speed = speedOf(b);
  const over = (y - (NET_TOP - BALL.r * 0.9)) / (BALL.r * 1.7); // 0 at the lowest ball that still gets over, 1 at a bare touch
  b.x = x;
  if (over > 0) {
    b.z = -from * 0.004;
    b.vz *= 0.22 + 0.45 * over;
    b.vx *= 0.5;
    b.vy = 0.55 + 0.35 * (1 - over);
  } else {
    b.z = from * 0.012;
    b.vz *= -0.12;
    b.vx *= 0.3;
    b.vy *= 0.25;
  }
  b.y = y;
  b.top *= 0.2;
  b.side *= 0.2;
  return { kind: 'net', x, y, cord: over > 0, speed };
}
