import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameEvent } from '../src/core/match.ts';
import { GOALS, PAY, Profile, TIERS, dayOf, fade, goalOf, goalsOf, headStart, newMe, readMe, standing, step, upTo, type Me } from '../src/profile.ts';

let date = '2027-01-04';
const fresh = (me: Partial<Me> = {}) => { date = '2027-01-04'; const p = new Profile({ ...newMe(), ...me }, () => date); p.begin(); return p; };
const hit = (shot: string, o: object = {}): GameEvent => ({ type: 'hit', side: 0, shot, grade: 'good', e: 0, x: 0, y: 1, z: 1, speed: 5, top: 0, bend: 1, charge: 0, stretch: 0, rally: 3, ...o }) as GameEvent;
const lands = (x = 0): GameEvent => ({ type: 'bounce', side: 1, x, z: -1, speed: 4, top: 0, bend: 0 });
const back: GameEvent = { type: 'hit', side: 1, shot: 'drive', grade: 'good', e: 0, x: 0, y: 1, z: -1, speed: 5, top: 0, bend: 0, charge: 0, stretch: 0, rally: 4 };
const point = (winner: 0 | 1, by: string | null = null): GameEvent => ({ type: 'point', winner, why: 'winner', rally: 5, by, score: [1, 0] }) as GameEvent;
/** The goals of the day out of the way, to look at the plain pay. */
const quiet = (p: Profile) => { void p.goals; p.me.day.done = [...p.me.day.goals]; return p; };

test('every level takes a little more than the one before, up to level 50', () => {
  assert.equal(step(1), 200); assert.equal(step(2), 240); assert.equal(step(50), 2160); assert.equal(step(80), 2160);
  assert.deepEqual(standing(0), { n: 1, into: 0, of: 200 }); assert.deepEqual(standing(199), { n: 1, into: 199, of: 200 }); assert.deepEqual(standing(200), { n: 2, into: 0, of: 240 }); assert.equal(upTo(1), 0); assert.equal(upTo(5), 1040);
  for (const n of [2, 5, 17, 50, 51, 90]) { assert.equal(standing(upTo(n)).n, n); assert.equal(standing(upTo(n) - 1).n, n - 1); }
});
test('a ball that lands, a point and a finished match bring experience', () => {
  const p = quiet(fresh()); p.on(hit('serve')); p.on({ type: 'bounce', side: 0, x: 0, z: 1, speed: 3, top: 0, bend: 0 }); assert.equal(p.me.xp, 0, 'the first bounce of a serve is on the own side'); p.on(lands()); assert.equal(p.me.xp, 1);
  p.on(lands()); assert.equal(p.me.xp, 1, 'the second bounce counts nothing'); p.on(back); p.on(hit('drive')); p.on({ type: 'net', x: 0, y: 1, cord: false, speed: 3 }); p.on(point(1)); assert.equal(p.me.xp, 1, 'into the net'); p.on(point(0)); assert.equal(p.me.xp, 6);
  for (let i = 0; i < 20; i++) { p.on(hit('drive')); p.on(lands()); p.on(back); } const was = p.me.xp; p.finish({ won: false }); assert.equal(p.me.xp - was, PAY.done); assert.equal(p.haul().xp, p.me.xp); p.begin(); assert.equal(p.haul().xp, 0);
  for (let i = 0; i < 20; i++) { p.on(hit('drive')); p.on(lands()); } const now = p.me.xp; p.finish({ won: true }); assert.equal(p.me.xp - now, PAY.won); assert.equal(p.me.style, 0, 'ordinary play brings levels, not style points');
  const got = p.haul().xp; p.me = { ...p.me, xp: p.me.xp + 5000 }; assert.equal(p.haul().xp, got, 'what another tab has brought is not from this match'); assert.deepEqual(p.haul().from, standing(p.me.xp - got));
});
test('giving a match away brings next to nothing', () => { const p = quiet(fresh()); for (let i = 0; i < 40; i++) { p.begin(); p.on(point(1)); p.on(point(1)); p.finish({ won: false }); } assert.equal(p.me.xp, 0); assert.equal(p.me.day.n.games, undefined); });

test('a style shot pays when it lands, more if nobody returns it, and less and less in a day', () => {
  const p = quiet(fresh()); let g = p.on(hit('turnaround')); assert.deepEqual(g, []); g = p.on(lands()); assert.deepEqual(g, [{ type: 'style', n: 10, shot: 'turnaround' }]); assert.equal(p.me.xp, 1 + 5);
  g = p.on(point(0, 'turnaround')); assert.deepEqual(g, [{ type: 'style', n: 5, shot: 'turnaround' }]); assert.equal(p.me.style, 15);
  p.on(hit('snake')); g = p.on(lands()); assert.deepEqual(g, [{ type: 'style', n: 15, shot: 'snake' }]); p.on(back); assert.deepEqual(p.on(point(0, 'drive')), [], 'it came back');
  p.on(hit('turnaround')); p.on({ type: 'net', x: 0, y: 1, cord: false, speed: 3 }); assert.deepEqual(p.on(point(1)), [], 'into the net');
  assert.equal(fade(0, false), 1); assert.equal(fade(4, false), 1); assert.equal(fade(5, false), 0.5); assert.equal(fade(14, false), 0.5); assert.equal(fade(15, false), 0.2); assert.equal(fade(0, true), 0.5);
  const pay = (bend: number) => { p.on(hit('turnaround', { bend })); const n = p.on(lands()).reduce((a, x) => a + (x.type === 'style' ? x.n : 0), 0); p.on(back); return n; };
  const q = [...Array(18)].map((_, i) => pay(i % 2 ? 1 : -1)); assert.deepEqual(q, [10, 10, 10, 10, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 2, 2, 2, 2], 'one has landed before: four more in full, ten for half, then a fifth');
  date = '2027-01-05'; void p.goals; quiet(p); assert.equal(pay(1), 10, 'a new day'); assert.equal(pay(1), 5, 'the same trick again'); assert.equal(pay(-1), 10, 'the other way round');
});

test('three goals a day, the same for everybody, never two of the same kind, and all of them get their turn', () => {
  const seen = new Set<string>(), runs: Record<string, string[]> = { easy: [], medium: [], hard: [] };
  for (let d = 0; d < 400; d++) { const day = dayOf(new Date(2026, 11, 1 + d)), l = goalsOf(day); assert.deepEqual(l.map(g => g.tier), [...TIERS]); assert.equal(new Set(l.map(g => g.of)).size, 3, `${day}: ${l.map(g => g.id)}`); assert.deepEqual(goalsOf(day), l); for (const g of l) { seen.add(g.id); runs[g.tier]!.push(g.id); } }
  assert.equal(seen.size, GOALS.length); assert.equal(new Set(GOALS.map(g => g.id)).size, GOALS.length);
  for (const l of Object.values(runs)) { let twice = 0; for (let i = 1; i < l.length; i++) if (l[i] === l[i - 1]) twice++; assert.ok(twice <= 4, `the same goal two days in a row: ${twice} times in 400 days`); }
});
test('a goal pays once, as soon as it is reached', () => {
  const p = fresh(), g = goalOf('land60')!; void p.goals; p.me.day.goals = ['land60', 'tour1', 'row25']; const got = []; for (let i = 0; i < 70; i++) { p.on(hit('drive')); got.push(...p.on(lands())); if (i === 20) p.on(point(1)); if (i === 58) assert.equal(p.goals[0]!.n, 59); }
  assert.deepEqual(got.filter(x => x.type === 'goal').map(x => x.goal.id), ['row25', 'land60']); assert.ok(p.goals[0]!.done && p.goals[0]!.n === 60); assert.equal(p.me.day.n.row, 49, 'the lost ball ended the first row'); assert.equal(p.goals[1]!.n, 0);
  assert.equal(p.me.xp, 70 + PAY[g.tier].xp + PAY.hard.xp); assert.equal(p.me.style, PAY.easy.style + PAY.hard.style + PAY.level); assert.deepEqual(got.filter(x => x.type === 'level'), [{ type: 'level', n: 2 }]); assert.deepEqual(p.haul().goals.map(x => x.id), ['row25', 'land60']); assert.equal(p.haul().style, p.me.style);
  p.finish({ won: true, tour: true }); assert.ok(p.goals.every(x => x.done));
});
test('one goal a day can be exchanged for another one of its kind that is not reached yet', () => {
  const p = fresh(), was = p.goals.map(g => g.goal), id = was[1]!.id; for (const g of GOALS) if (g.tier === 'medium' && g.id !== id && g.of !== 'tour') p.me.day.n[g.of] = 999;
  if (was[1]!.of !== 'tour' && !was.some(g => g.of === 'tour')) { assert.ok(p.swap(id)); assert.equal(p.goals[1]!.goal.id, 'tour1', 'everything else is reached already'); }
  const q = fresh(); assert.equal(q.swap('nonsense'), false); assert.ok(q.swap(q.goals[0]!.goal.id)); assert.equal(q.goals[0]!.goal.tier, 'easy'); assert.notEqual(q.goals[0]!.goal.id, goalsOf(date)[0]!.id); assert.equal(q.swap(q.goals[1]!.goal.id), false, 'once a day'); assert.equal(new Set(q.goals.map(g => g.goal.of)).size, 3);
  date = '2027-01-05'; assert.ok(q.swap(q.goals[2]!.goal.id)); const r = fresh(), id0 = r.goals[0]!.goal.id; r.me.day.done = [id0]; assert.equal(r.swap(r.goals[0]!.goal.id), false, 'it is done');
});
test('new goals at midnight; a clock that jumps back brings none', () => {
  const p = fresh(); p.on(hit('drive')); p.on(lands()); assert.equal(p.me.day.n.land, 1); date = '2027-01-05'; assert.deepEqual(p.goals.map(g => g.goal.id), goalsOf('2027-01-05').map(g => g.id)); assert.equal(p.me.day.n.land, undefined);
  p.on(hit('drive')); p.on(lands()); date = '2027-01-04'; void p.goals; assert.equal(p.me.day.date, '2027-01-05', 'somebody has travelled'); assert.equal(p.me.day.n.land, 1); date = '2026-12-20'; void p.goals; assert.equal(p.me.day.date, '2026-12-20', 'the clock was wrong before'); date = 'nonsense'; void p.goals; assert.equal(p.me.day.date, '2026-12-20');
});
test('buying takes the points, once, and only if there are enough', () => { const p = fresh({ style: 300 }); assert.equal(p.buy('cap', 400), false); assert.ok(p.buy('cap', 150)); assert.equal(p.me.style, 150); assert.equal(p.buy('cap', 150), false); assert.equal(p.buy('x', 0), false); assert.deepEqual(p.me.own, ['cap']); });
test('whoever has played before gets a head start, at most level 5', () => {
  assert.deepEqual(headStart({ learned: false, stars: 0, played: 0 }), newMe()); const a = headStart({ learned: true, stars: 3, played: 6 }); assert.equal(standing(a.xp).n, 2); assert.equal(a.style, 40);
  const b = headStart({ learned: true, stars: 24, played: 900 }); assert.equal(standing(b.xp).n, 5); assert.equal(b.style, 160); assert.equal(b.seen, 1);
});
test('junk in a saved game never stops it, and a good one comes back as it was', () => {
  for (const x of [null, 7, 'x', [], undefined]) assert.equal(readMe(x), null); assert.deepEqual(readMe({}), newMe());
  assert.deepEqual(readMe({ xp: 'many', style: -4, own: 'cap', day: { date: 'today', goals: 7, n: 'x' }, seen: 'x' }), newMe()); assert.deepEqual(readMe({ xp: 1e99, own: ['cap', 'cap', 4, 'x'.repeat(50)] })!.own, ['cap']);
  const half = readMe({ xp: 250, day: { date: '2027-01-04', goals: ['land60', 'nonsense'], done: ['land60', 'nonsense'], n: { land: 61, evil: 4, row: -3, won: 'x' } } })!; assert.deepEqual(half.day.goals, goalsOf('2027-01-04').map(g => g.id)); assert.deepEqual(half.day.done, ['land60']); assert.deepEqual(half.day.n, { land: 61 });
  const p = fresh({ xp: 5000, style: 77, own: ['cap'] }); p.on(hit('snake')); p.on(lands(1.1)); p.swap(p.goals[1]!.goal.id); assert.deepEqual(readMe(JSON.parse(JSON.stringify(p.me))), p.me);
});
