// Looks ahead: the whole path of the ball from here, sampled at every step of the simulation.
// It uses the very same stepBall as the match, so what is predicted is exactly what will happen.
import { copyBall, newBall, stepBall, type Ball, type Touch } from './ball.ts';
import { STEP } from './constants.ts';

export interface Sample {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}
export interface Contact {
  t: number;
  i: number;
  touch: Touch;
}
export interface Path {
  samples: Sample[];
  touches: Contact[];
}

/** Follows the ball until it reaches the floor, or for `most` seconds. */
export function flight(from: Ball, t0: number, most = 3.2): Path {
  const b = copyBall(from, newBall());
  const samples: Sample[] = [],
    touches: Contact[] = [];
  const n = Math.ceil(most / STEP);
  for (let i = 0; i <= n; i++) {
    samples.push({ t: t0 + i * STEP, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
    const touch = stepBall(b, STEP);
    if (touch) {
      touches.push({ t: t0 + (i + 1) * STEP, i: i + 1, touch });
      if (touch.kind === 'floor') {
        samples.push({ t: t0 + (i + 1) * STEP, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
        break;
      }
    }
  }
  return { samples, touches };
}
