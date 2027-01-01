// Workshop for looking at the pieces (development only): lab.html?view=cast | faces | poses | table
import * as THREE from 'three';
import { Ponger, type Act, type Scene } from '../src/render/ponger.ts';
import { HERO, type Look } from '../src/render/looks.ts';
import { MOODS } from '../src/render/face.ts';
import { Stage } from '../src/render/stage.ts';
import { Table } from '../src/render/table.ts';
import { RIVALS } from '../src/roster.ts';
import { loadFonts } from '../src/app/fonts.ts';
import { makeArena, type ArenaName } from '../src/render/arenas.ts';
import { PLACES, type PlaceId } from '../src/render/places.ts';
import { BallView } from '../src/render/ballview.ts';
import { Cue } from '../src/render/cue.ts';
import { flourish, swipe, type ShotKind, type Style } from '../src/core/shots.ts';

const q = new URLSearchParams(location.search),
  view = q.get('view') ?? 'cast';
const stage = new Stage(document.querySelector('canvas')!);
stage.light({ sun: '#fff1d8', sunPower: 2.6, from: [-3.2, 7, 3.4], sky: '#dfeaff', ground: '#b08d70', fill: 0.9, back: '#8fb7d9' });
stage.size(innerWidth, innerHeight, 1);
await loadFonts();
const tick: ((dt: number) => void)[] = [];
if (view !== 'arena') {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9a86c' }));
  floor.receiveShadow = true;
  stage.scene.add(floor);
}

const still = (o: Partial<Scene> = {}): Scene => ({
  t: 0,
  x: 0,
  z: 0,
  vx: 0,
  vz: 0,
  ball: null,
  inc: null,
  swing: null,
  charge: 0,
  winding: false,
  dizzy: false,
  over: 0,
  twirl: 0,
  serve: null,
  ...o,
});
const looks: Look[] = [HERO, ...RIVALS.map(r => r.look)];
const cam = (px: number, py: number, pz: number, lx: number, ly: number, lz: number, fov: number) => {
  stage.shot = { k: 1, pos: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz), fov };
};
const all: { p: Ponger; s: Scene }[] = [];
let frozen = false;
const put = (look: Look, x: number, z: number, turn = Math.PI, o: Partial<Scene> = {}, hand: 1 | -1 = 1) => {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  const p = new Ponger(look, hand);
  g.add(p.root);
  stage.scene.add(g);
  all.push({ p, s: still(o) });
  return p;
};

if (view === 'arena') {
  const pl = PLACES[q.get('place') as PlaceId],
    a = makeArena(pl?.arena ?? ((q.get('name') ?? 'hall') as ArenaName));
  a.dusk(!!pl?.dusk);
  stage.scene.add(a.root, new Table({ ...a.table, ...pl?.table }).root);
  stage.light({ ...a.light, ...pl?.light });
  a.score(3, 2);
  a.cheer(Number(q.get('cheer') ?? 0));
  put(looks[0]!, 0.4, 1.95, 0);
  put(looks[Number(q.get('who') ?? 1)]!, 0, -1.95, Math.PI);
  const b = new BallView(),
    c = new Cue();
  stage.scene.add(b.root, c.mesh);
  let t = 0;
  tick.push(dt => {
    t += dt;
    const u = Math.min(1, t / 1.4),
      x = -0.4 + 0.9 * u,
      y = 1.05 + 0.3 * Math.sin(u * 3),
      z = -1.5 + 2.4 * u;
    b.update(dt, x, y, z, Number(q.get('top') ?? 0.6), Number(q.get('side') ?? 0), 0.7, 1.8, true, stage.camera.position);
    c.update(dt, {
      x: 0.75,
      y: 1.05,
      z: 1.5,
      left: 0.24,
      window: 0.045,
      reach: true,
      high: false,
      held: false,
      tall: false,
      low: q.has('low'),
      off: 0,
    });
    a.update(dt, x, z, 0.4, t * 1.9);
  });
}
if (view === 'cast') {
  looks.forEach((l, i) => put(l, (i - 4) * 0.86, 0, Math.PI + (i - 4) * -0.05));
  cam(0, 1.5, 7.2, 0, 0.72, 0, 22);
}
if (view === 'faces') {
  MOODS.forEach((m, i) => {
    const p = put(looks[Number(q.get('who') ?? 0)]!, (i - 3.5) * 0.72, 0);
    p.feel(m, 99);
  });
  cam(0, 1.35, 4.4, 0, 1.05, 0, 24);
}
if (view === 'acts') {
  (['cheer', 'pump', 'sulk', 'shrug', 'wave', 'dizzy'] as Act[]).forEach((a, i) => {
    const p = put(looks[(Number(q.get('who') ?? 0) + i) % 9]!, (i - 2.5) * 1.1, 0);
    p.play(a, 99);
  });
  cam(0, 1.6, 7, 0, 0.8, 0, 22);
}
// ?view=move&act=trick,bow&of=1.3,1.4: moves from their beginning to their end, one row each, seen from the front (&behind=1: from the player's own side).
if (view === 'move') {
  const acts = (q.get('act') ?? 'cheer').split(','),
    of = (q.get('of') ?? '1.3').split(',').map(Number),
    n = Number(q.get('n') ?? 9),
    high = 1.75;
  acts.forEach((act, row) => {
    const len = of[row] ?? of[0]!;
    for (let i = 0; i < n; i++) {
      const p = put(
          looks[Number(q.get('who') ?? 0)]!,
          (i - (n - 1) / 2) * 1.15,
          0,
          q.get('behind') ? 0 : Math.PI,
          {},
          q.get('left') ? -1 : 1,
        ),
        s = all[all.length - 1]!;
      p.root.parent!.position.y = (acts.length - 1 - row) * high;
      for (let j = 0; j < 30; j++) p.update(1 / 60, s.s);
      p.play(act as Act, 99);
      for (let t = 0; t < (len * (i + 0.5)) / n; t += 1 / 60) p.update(1 / 60, s.s);
    }
  });
  const mid = ((acts.length - 1) * high) / 2 + 0.85;
  cam(0, mid + Number(q.get('up') ?? 0.4), Number(q.get('back') ?? 9), 0, mid, 0, Number(q.get('fov') ?? 24));
  frozen = true;
}
// ?view=style&shot=turnaround&way=1 (or shot=snake): nine moments of a style shot, from the thumb's first bend to the way back.
if (view === 'style') {
  const kind = (q.get('shot') ?? 'turnaround') as Style,
    way = q.get('way') === '-1' ? -1 : 1,
    hand = q.get('left') ? -1 : 1,
    low = kind === 'snake',
    from = Number(q.get('from') ?? 0.12),
    to = Number(q.get('to') ?? 0.95);
  for (let i = 0; i < 9; i++) {
    const p = put(looks[Number(q.get('who') ?? 0)]!, (i - 4) * 1.75, 0, q.get('front') ? Math.PI : 0, {}, hand),
      s = all[all.length - 1]!.s,
      ball = { x: (low ? 0.5 : 0.34) * hand, y: low ? 0.6 : kind === 'jump' ? Number(q.get('y') ?? 1.5) : 1.02, z: -0.42 },
      end = from + ((to - from) * i) / 8;
    const inc = {
      t: 0.62,
      x: ball.x,
      y: ball.y,
      z: ball.z,
      speed: 3,
      stretch: 0,
      reach: true,
      high: false,
      tall: false,
      falls: false,
      bounceT: 0,
      bounceX: 0,
      bounceZ: 0,
      low,
      deep: null,
      top: null,
      leap: kind === 'jump',
    };
    s.ball = ball;
    s.inc = inc;
    s.winding = kind === 'jump';
    for (let t = 0; t < end; t += 1 / 60) {
      s.t = t;
      const k = Math.min(1, Math.max(0, (t - 0.1) / 0.45));
      s.charge = k;
      s.twirl = kind === 'jump' ? 0 : t < 0.52 ? (low ? 0.3 * Math.sin(k * Math.PI * 2) * way : k * way) : 0;
      if (t >= 0.52 && !s.swing)
        s.swing = {
          at: 0.55,
          contact: 0.62,
          until: 1.04,
          stroke: flourish(kind, way),
          w: { perfect: 0.05, good: 0.1, ok: 0.17 },
          e: 0,
          shot: kind,
          done: false,
          miss: null,
          from: null,
          meet: null,
          hitAt: 0,
        };
      if (s.swing && t >= 0.62 && !s.swing.done) {
        s.swing.done = true;
        s.swing.from = { ...ball, vx: 0, vy: 0, vz: 0, top: 0, side: 0 };
        s.inc = null;
      }
      if (s.swing) s.winding = false;
      p.update(1 / 60, s);
    }
    tick.push(() => {});
  }
  cam(0, Number(q.get('up') ?? 9), Number(q.get('back') ?? 8), 0, 0.55, 0, Number(q.get('fov') ?? 40));
  frozen = true;
}
// ?view=wear&n=12&seed=3: people in clothes that go together badly, to see whether everything fits everybody. set=girl:1,bottom:5;...: chosen outfits, by their numbers.
if (view === 'wear') {
  const { PARTS, PLAIN, ORDER, look } = await import('../src/wardrobe.ts'),
    n = Number(q.get('n') ?? 12),
    sets = q.get('set')?.split(';'),
    some = (k: number) => {
      const x = Math.sin(k * 91.7 + Number(q.get('seed') ?? 1) * 37.3) * 43758.5;
      return x - Math.floor(x);
    },
    per = Number(q.get('per') ?? 6),
    all = sets?.length ?? n,
    rows = Math.ceil(all / per),
    high = 1.62;
  for (let i = 0; i < all; i++) {
    const o = { ...PLAIN };
    if (sets)
      for (const s of sets[i]!.split(',')) {
        const [p, v] = s.split(':') as [keyof typeof PARTS, string];
        const at = (PARTS[p] as readonly string[]).indexOf(v);
        o[p] = at < 0 ? Number(v) : at;
      }
    else
      ORDER.forEach((p, j) => {
        o[p] = Math.floor(some(i * 31 + j) * PARTS[p].length);
      });
    const p = put(look(o), ((i % per) - (per - 1) / 2) * 1.05, 0, (q.get('behind') ? 0 : Math.PI) + Number(q.get('turn') ?? 0));
    p.root.parent!.position.y = (rows - 1 - Math.floor(i / per)) * high;
  }
  const mid = ((rows - 1) * high) / 2 + 0.78;
  cam(0, mid + Number(q.get('up') ?? 0.3), 9, 0, mid, 0, Number(q.get('fov') ?? 22));
}
// ?view=bats&behind=1: the rackets of the locker, big. from, n: which ones.
if (view === 'bats') {
  const { bat } = await import('../src/render/bat.ts'),
    { PARTS, PLAIN, look, put: wear } = await import('../src/wardrobe.ts'),
    ids = [...PARTS.racket]
      .filter((_, i) => i === 0 || i > 8)
      .slice(Number(q.get('from') ?? 0))
      .slice(0, Number(q.get('n') ?? 99)),
    per = Number(q.get('per') ?? 6),
    rows = Math.ceil(ids.length / per);
  ids.forEach((id, i) => {
    const b = bat(look(wear({ ...PLAIN }, 'racket', id)).racket),
      g = b.root;
    g.scale.setScalar(4);
    g.position.set(((i % per) - (per - 1) / 2) * 1.32, 1.1 + (rows - 1 - Math.floor(i / per)) * 1.75, 0);
    g.rotation.set(0.1, (q.get('behind') ? 0 : Math.PI) + 0.45, 0, 'ZXY');
    stage.scene.add(g);
  });
  const mid = 1.0 + (rows - 1) * 0.875;
  cam(0, mid, 8, 0, mid, 0, Number(q.get('fov') ?? 38));
  frozen = true;
}
// ?view=pets&act=joy&at=0.3&turn=0.4: every animal, in the middle of something. behind=1: as one sees them in a match.
if (view === 'pets') {
  const { PETS, Pet } = await import('../src/render/pets.ts'),
    ids = PETS.slice(1) as import('../src/render/pets.ts').PetId[],
    one = q.get('only'),
    l = one ? ids.filter(i => i === one) : ids;
  l.forEach((id, i) => {
    const p = new Pet(id),
      x = (i - (l.length - 1) / 2) * 0.78,
      yaw = (q.get('behind') ? 0 : Math.PI) + Number(q.get('turn') ?? 0.35);
    stage.scene.add(p.root);
    for (let k = 0; k < 40; k++) p.update(1 / 60, x, 0, yaw, null);
    const act = q.get('act');
    if (act) p.play(act as 'joy', 3);
    for (let t = 0; t < Number(q.get('at') ?? 0); t += 1 / 60) p.update(1 / 60, x, 0, yaw, null);
    const g = p.mesh.geometry;
    console.info(id, g.index!.count / 3, 'triangles,', g.attributes.position!.count, 'points, food', p.food.geometry.index!.count / 3);
  });
  frozen = true;
  cam(0, 1.3, 5, 0, 0.55, 0, Number(q.get('fov') ?? 22));
}
// ?view=stickers&who=0&bg=1f6fd0: every sticker and every move as they are shown in the tray.
if (view === 'stickers') {
  const { Studio } = await import('../src/render/studio.ts'),
    { EMOTES } = await import('../src/emotes.ts'),
    st = new Studio(stage.gl, () => stage.scene.environment),
    who = Number(q.get('who') ?? 0),
    box = document.createElement('div');
  box.style.cssText = `position:fixed;inset:0;z-index:9;background:#${q.get('bg') ?? '1f6fd0'};display:grid;grid-template-columns:repeat(6,1fr);gap:4px;font:700 14px Nunito;color:#fff;text-align:center`;
  const t = performance.now();
  for (const e of EMOTES.values())
    if (e.pose)
      box.insertAdjacentHTML(
        'beforeend',
        `<div><img src="${st.draw(looks[who]!, String(who), e.pose)}" width=${q.get('px') ?? 150}><br>${e.text}</div>`,
      );
  console.info('stickers in', Math.round(performance.now() - t), 'ms');
  document.body.append(box);
}
// ?view=trails&shot=drive: every trail from the locker (0 is the plain streak). ?view=hats, ?view=rackets: the rest of it.
if (view === 'trails' || view === 'rackets' || view === 'hats') {
  const { PARTS, PLAIN, look, put: wear } = await import('../src/wardrobe.ts'),
    part = view === 'trails' ? 'trail' : view === 'rackets' ? 'racket' : 'head',
    ids = q.get('part') ? PARTS[q.get('part') as 'neck'] : view === 'rackets' ? PARTS.racket.slice(9) : PARTS[part];
  const { Effects } = await import('../src/render/effects.ts'),
    fx = new Effects();
  stage.scene.add(fx.root);
  stage.update(0.01, 0, 1.95, 0, 0);
  const wide = view === 'trails' ? 1.5 : 0.85,
    back = view === 'trails' || q.get('back');
  const kind = (q.get('shot') ?? 'power') as ShotKind,
    style = kind === 'turnaround' || kind === 'snake',
    ball = { x: 0.34, y: kind === 'snake' ? 0.6 : 1.02, z: -0.42 },
    crew = ids.map((id, i) => {
      const per = Math.ceil(ids.length / Number(q.get('rows') ?? 1)),
        row = Math.floor(i / per),
        x = ((i % per) - (per - 1) / 2) * wide,
        z = -row * 2.6,
        l = look(wear({ ...PLAIN, hair: Number(q.get('hair') ?? 0) }, (q.get('part') ?? part) as 'head', id));
      return { p: put(l, x, z, back ? 0 : Math.PI), s: all[all.length - 1]!.s, l, x, z, at: { x: 0, y: 0, z: 0, way: -1 } };
    });
  if (view === 'trails')
    for (let t = 0; t < Number(q.get('to') ?? 0.7); t += 1 / 60) {
      for (const { p, s, l, x, z, at } of crew) {
        if (!t) {
          s.ball = ball;
          s.inc = {
            t: 0.62,
            x: ball.x,
            y: ball.y,
            z: ball.z,
            speed: 3,
            stretch: 0,
            reach: true,
            high: false,
            tall: false,
            falls: false,
            bounceT: 0,
            bounceX: 0,
            bounceZ: 0,
            low: kind === 'snake',
            deep: null,
            top: null,
            leap: false,
          };
        }
        s.t = t;
        const k = Math.min(1, Math.max(0, (t - 0.1) / 0.45));
        s.twirl = style && t < 0.52 ? (kind === 'snake' ? 0.3 * Math.sin(k * Math.PI * 2) : k) : 0;
        if (t >= 0.52 && !s.swing)
          s.swing = {
            at: 0.55,
            contact: 0.62,
            until: 1.04,
            stroke: style ? flourish(kind as Style, 1) : swipe({ aim: 0.5, charge: 0.8 }),
            w: { perfect: 0.05, good: 0.1, ok: 0.17 },
            e: 0,
            shot: kind,
            done: false,
            miss: null,
            from: null,
            meet: null,
            hitAt: 0,
          };
        if (s.swing && t >= 0.62 && !s.swing.done) {
          s.swing.done = true;
          s.swing.from = { ...ball, vx: 0, vy: 0, vz: 0, top: 0, side: 0 };
          s.inc = null;
        }
        p.update(1 / 60, s);
        const h = p.shed;
        if (!h.on || !l.trail) {
          at.way = -1;
          continue;
        }
        const X = x + h.x,
          Z = z + h.z,
          d = Math.hypot(X - at.x, h.y - at.y, Z - at.z);
        if (at.way < 0) at.way = 0;
        else {
          at.way += d;
          for (let i = 0; at.way > 0.1 && i < 6; i++) {
            at.way -= 0.1;
            const u = 1 - at.way / d;
            fx.shed(l.trail, at.x + (X - at.x) * u, at.y + (h.y - at.y) * u, at.z + (Z - at.z) * u);
          }
        }
        at.x = X;
        at.y = h.y;
        at.z = Z;
      }
      fx.update(1 / 60, stage.camera);
    }
  frozen = view === 'trails';
  tick.push(dt => {
    if (!frozen) fx.update(dt, stage.camera);
  });
  fx.update(0.01, stage.camera);
  if (view === 'trails') cam(0, Number(q.get('up') ?? 3.4), Number(q.get('back') ?? 7.4), 0, 0.55, -1.2, Number(q.get('fov') ?? 46));
  else cam(0, 1.6, Number(q.get('far') ?? 6), 0, Number(q.get('at') ?? 0.75), 0, Number(q.get('fov') ?? 24));
}
if (view === 'back') {
  looks.forEach((l, i) => put(l, (i - 4) * 0.86, 0, 0));
  cam(0, 5.2, 5.6, 0, 0.6, 0, 22);
}
if (view === 'table') {
  const t = new Table({ top: '#1f6fd0', line: '#ffffff', frame: '#184f9a', leg: '#3a4256', net: '#ffffff' });
  stage.scene.add(t.root);
  put(looks[0]!, Number(q.get('x') ?? 0), Number(q.get('z') ?? 1.95), 0);
  put(looks[Number(q.get('who') ?? 1)]!, 0, -1.95, Math.PI);
}

// Runs ahead without drawing, then draws one picture (?live=1 keeps going).
const step = (dt: number) => {
  if (!frozen)
    for (const a of all) {
      a.s.t += dt;
      a.p.update(dt, a.s);
    }
  for (const f of tick) f(dt);
  stage.update(dt, 0, Number(q.get('z') ?? 1.95), 0, 0);
};
for (let i = 0; i < Number(q.get('n') ?? 90); i++) step(1 / 60);
const t0 = performance.now();
stage.render();
console.info(
  'drawn in',
  Math.round(performance.now() - t0),
  'ms',
  stage.gl.info.render.calls,
  'calls',
  stage.gl.info.render.triangles,
  'triangles',
);
document.title = 'ready';
if (q.get('live')) {
  let last = performance.now();
  const run = () => {
    const now = performance.now();
    step(Math.min(0.05, (now - last) / 1000));
    last = now;
    stage.render();
    requestAnimationFrame(run);
  };
  run();
}
Object.assign(window, { stage, THREE });
