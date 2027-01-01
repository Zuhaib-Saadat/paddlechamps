// Helpers for the tests of the rules: balls to answer, and steps until something happens.
import assert from 'node:assert/strict';
import { newBall } from '../src/core/ball.ts';
import { LEAD, STEP } from '../src/core/constants.ts';
import { Match, type GameEvent, type Help } from '../src/core/match.ts';
import type { ShotKind, Stroke } from '../src/core/shots.ts';
import { aimAt } from '../src/core/solver.ts';

/** The opponent plays a ball that lands at x (my right is +) and `depth` metres behind the net. from: how far from the net they stand. */
export function feed(m: Match, x = 0, depth = 0.95, speed = 3.7, top = 0.5, side = 0, clear = 0.08, from = 1.53, shot: ShotKind = 'drive') {
  const b = Object.assign(newBall(), { x: 0, y: 1.05, z: from, top, side }),
    L = aimAt(b, { x: -x, z: -depth }, speed, top, side, clear);
  m.place(1, { ...b, x: 0, z: -from, vx: -L.vx, vy: L.vy, vz: -L.vz }, shot, { top, side });
}
/** A slow ball that can be left to drop below the table. high: a lob, otherwise it floats over the net. */
export const feedSlow = (m: Match, x = 0, high = false) =>
  high ? feed(m, x, 0.8, 2.1, 0, 0, 0.75, 1.9, 'lob') : feed(m, x, 0.8, 3, -0.5, 0, 0.15, 1.9, 'chop');
export const newMatch = (help: Partial<Help> = {}) => new Match({ endless: true, first: 1, help: [help, {}] });
/** Steps on until it is so, but not for ever. */
export function wait(m: Match, done: () => boolean) {
  for (let i = 0; i < 1200; i++) {
    if (done()) return;
    m.step();
  }
  assert.fail('waited too long');
}
/** Runs until something of this type happens; gives all events up to then. */
export function until(m: Match, type: GameEvent['type'], most = 6): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < most / STEP; i++) {
    m.step();
    all.push(...m.drain());
    if (all.some(e => e.type === type)) return all;
  }
  assert.fail(`no ${type} within ${most} s, only ${all.map(e => e.type)}`);
}
export const find = <T extends GameEvent['type']>(l: GameEvent[], type: T) =>
  l.find(e => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
/** What came of it, up to the end of the point. */
export function after(m: Match) {
  const all = until(m, 'point');
  return {
    m,
    all,
    hit: find(all, 'hit'),
    whiff: find(all, 'whiff'),
    point: find(all, 'point')!,
    bounce: all.filter(e => e.type === 'bounce' && e.side === 1)[0] as Extract<GameEvent, { type: 'bounce' }> | undefined,
  };
}
/** Swings `off` seconds away from the best moment. */
export function hitAt(
  off: number,
  stroke: Stroke,
  o: { x?: number; depth?: number; speed?: number; top?: number; help?: Partial<Help>; stand?: [number, number] } = {},
) {
  const m = newMatch({ feet: 0.8, ...o.help });
  if (o.stand) {
    m.move(0, ...o.stand);
    for (let i = 0; i < 90; i++) m.step();
    m.drain();
  }
  feed(m, o.x ?? 0.3, o.depth, o.speed, o.top);
  for (let i = 0; i < 400; i++) {
    const inc = m.incoming[0];
    if (inc && m.t >= inc.t - LEAD + off - STEP / 2) {
      m.swing(0, stroke, m.t);
      break;
    }
    m.step();
  }
  return { swungAt: m.t, ...after(m) };
}
