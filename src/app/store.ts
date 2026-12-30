// What the interface shows. The game writes it, React reads it; React never looks into the 3D scene.
import { useSyncExternalStore } from 'react';
import type { Side } from '../core/constants.ts';
import type { Moves } from '../input/controls.ts';
import type { Rival } from '../roster.ts';

export type Screen = 'boot' | 'title' | 'tour' | 'versus' | 'grip' | 'play' | 'result';
export type Tone = 'gold' | 'green' | 'blue' | 'orange' | 'red' | 'white';
/** A word that pops up next to the ball. */
export interface Call { id: number; x: number; y: number; text: string; sub?: string; tone: Tone; big?: boolean }
/** A word across the middle of the screen. */
export interface Banner { id: number; text: string; sub?: string; tone: Tone; big?: boolean }
export interface LessonView { n: number; of: number; title: string; text: string; need: number; done: number; show: Gesture; praise: boolean }
export type Gesture = 'turn' | 'tip' | 'up' | 'aim' | 'down' | 'hold' | 'tap' | 'serve' | 'curve' | 'short';
export interface Result {
  won: boolean; mode: 'match' | 'rally' | 'lesson'; score: [number, number]; stars: number; newStars: boolean; unlocked: Rival | null; racket: Rival | null;
  perfect: number; hits: number; longest: number; smashes: number; fastest: number; timing: number; total: number; best: number; record: boolean;
}
export interface Ui {
  screen: Screen; panel: 'settings' | 'pause' | 'sensor' | 'shots' | null;
  mode: 'demo' | 'match' | 'rally' | 'lesson';
  rival: Rival | null; score: [number, number]; server: Side | null; rally: number; best: number; lives: number; point: Side | null;
  call: Call | null; banner: Banner | null; hint: string | null; lesson: LessonView | null; result: Result | null;
  moves: Moves; muted: boolean; saved: number;
}
export const UI: Ui = { screen: 'boot', panel: null, mode: 'demo', rival: null, score: [0, 0], server: null, rally: 0, best: 0, lives: 0, point: null, call: null, banner: null, hint: null, lesson: null, result: null, moves: 'keys', muted: false, saved: 0 };

export class Store<T extends object> {
  private s: T; private subs = new Set<() => void>();
  constructor(s: T) { this.s = s; }
  get = () => this.s;
  set(o: Partial<T>) { this.s = { ...this.s, ...o }; for (const f of this.subs) f(); }
  sub = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
}
export function useUi<R>(st: Store<Ui>, pick: (u: Ui) => R): R { return useSyncExternalStore(st.sub, () => pick(st.get())); }
