// Toy-like shapes: painted pieces merged into one mesh, so a whole character or arena needs only a few draw calls.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
export type Paint = THREE.ColorRepresentation;

export const ball = (r = 1, w = 24, h = 16) => new THREE.SphereGeometry(r, w, h);
export const tube = (top: number, bottom: number, h: number, n = 20) => new THREE.CylinderGeometry(top, bottom, h, n);
export const pill = (r: number, len: number, n = 12) => new THREE.CapsuleGeometry(r, len, 6, n);
export const ring = (r: number, t: number, arc = Math.PI * 2, n = 28) => new THREE.TorusGeometry(r, t, 10, n, arc);
export const box = (x: number, y: number, z: number, r = 0.02, s = 3) =>
  r > 0 ? new RoundedBoxGeometry(x, y, z, s, Math.min(r, x / 2, y / 2, z / 2)) : new THREE.BoxGeometry(x, y, z);
export const cone = (r: number, h: number, n = 16) => new THREE.ConeGeometry(r, h, n);
export const slab = (x: number, z: number) => new THREE.PlaneGeometry(x, z).rotateX(-Math.PI / 2);
export const disc = (r: number, n = 40) => new THREE.CircleGeometry(r, n).rotateX(-Math.PI / 2);
/** Turned like on a lathe, from [radius, height] pairs going up. Smooth between the points, with so many rows. */
export const turned = (profile: [number, number][], n = 28, rows = profile.length * 4) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(profile.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(rows), n);
/** A flat outline with a thickness. */
export const cut = (shape: THREE.Shape, thick: number, bevel = 0) =>
  new THREE.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 12,
  });

const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3();
/** Gives a shape its colour and its place. */
export function paint(
  geo: THREE.BufferGeometry,
  color: Paint,
  at: V3 = [0, 0, 0],
  scale: number | V3 = 1,
  turn: V3 = [0, 0, 0],
): THREE.BufferGeometry {
  let g = geo;
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (!g.index) g = mergeVertices(g, 1e-5);
  const c = new THREE.Color(color),
    n = g.attributes.position!.count,
    col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const s: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
  g.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...s)));
  return g;
}
/** Darkens or lightens the paint depending on the place: baked shading for free. */
export function tint(g: THREE.BufferGeometry, f: (x: number, y: number, z: number, i: number) => number): THREE.BufferGeometry {
  const p = g.attributes.position!,
    c = g.attributes.color!;
  for (let i = 0; i < p.count; i++) {
    const k = f(p.getX(i), p.getY(i), p.getZ(i), i);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}
export const merge = (list: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(list);
  if (!g) throw new Error('shapes do not fit together');
  return g;
};

/** Soft plastic with a light edge, the look of the whole game. */
export function vinyl(o: THREE.MeshStandardMaterialParameters & { rim?: number } = {}) {
  const { rim = 0.32, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0, ...rest });
  // The strength of the edge is a uniform, so that all vinyl shares one shader and the phone compiles it only once.
  m.onBeforeCompile = s => {
    s.uniforms.rim = { value: rim };
    s.fragmentShader =
      'uniform float rim;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float edge = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.) * rim;
      outgoingLight += diffuseColor.rgb * edge + vec3(edge * .22);
      #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'vinyl';
  return m;
}
/** Whether a piece matters for the shadow on the floor: big and not flat, unless it says so itself (`userData.shadow`). */
function matters(g: THREE.BufferGeometry): boolean {
  if (typeof g.userData.shadow === 'boolean') return g.userData.shadow;
  g.computeBoundingBox();
  const s = g.boundingBox!.getSize(P);
  return Math.min(s.x, s.y, s.z) > 0.045 && Math.max(s.x, s.y, s.z) > 0.15;
}
export const shades = (g: THREE.BufferGeometry, yes: boolean) => {
  g.userData.shadow = yes;
  return g;
};
/** lean: only the big pieces throw a shadow. They come first in the mesh, and the picture of the shadow ends after them: the phone draws everything
 *  that throws one a second time, and nobody ever saw the shadow of a button. */
export const toy = (list: THREE.BufferGeometry[], mat: THREE.Material, o: { cast?: boolean; receive?: boolean; lean?: boolean } = {}) => {
  const big = o.lean ? list.filter(matters) : list,
    all = o.lean ? [...big, ...list.filter(g => !big.includes(g))] : list,
    g = all.length === 1 ? all[0]! : merge(all),
    m = new THREE.Mesh(g, mat);
  m.castShadow = (o.cast ?? true) && big.length > 0;
  m.receiveShadow = o.receive ?? true;
  if (big.length && big.length < list.length) {
    const n = big.reduce((a, b) => a + b.index!.count, 0);
    m.onBeforeShadow = () => g.setDrawRange(0, n);
    m.onAfterShadow = () => g.setDrawRange(0, Infinity);
  }
  return m;
};

/** A picture drawn with the 2D canvas, as a texture. */
export function drawn(
  w: number,
  h: number,
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  o: { repeat?: [number, number]; smooth?: boolean } = {},
) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (o.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...o.repeat);
  }
  return t;
}
