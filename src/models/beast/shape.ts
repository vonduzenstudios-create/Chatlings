import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Pelt } from '../animals/pelt';
import { TILE } from '../fine/tiles';
import { C, darker, Glow, lighter, lit, metal, mix, pulse } from '../kit/paint';
import { rng } from '../kit/rng';
import type { Lod, Sculpt, V3 } from '../kit/sculpt';
import { gableRoof, window } from '../world/parts';
import { Structure } from '../world/structure';
import { J } from './rig';

const HIDE = 0x5b7c86, HIDE_DARK = 0x3f5a66, HIDE_LIGHT = 0x7d9c9e, BELLY = 0xc3b48c, MOSS = 0x66804a, BONE = 0xeadfc4, HORN = 0x6f4a40, SHELL = 0x646a75;
const EMBER = pulse(0xff6a32);

const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type Weights = readonly [number, number, number];
const trunk = (_x: number, _y: number, z: number): Weights => (z > 2.6 ? [J.chest, J.neck, ease(3.4, 6, z)] : [J.hips, J.chest, ease(-4.6, 0.4, z)]);
const arm = (x: number, y: number): Weights => {
  const [a, f, h] = x > 0 ? [J.armL, J.foreL, J.handL] : [J.armR, J.foreR, J.handR];
  return y > 8.4 ? [a, J.chest, ease(9.6, 12.4, y) * 0.55] : y > 3.2 ? [f, a, ease(4.9, 6.6, y)] : [h, f, ease(1.3, 2.4, y)];
};
const leg = (x: number, y: number): Weights => {
  const [t, s, f] = x > 0 ? [J.thighL, J.shinL, J.footL] : [J.thighR, J.shinR, J.footR];
  return y > 5.4 ? [t, J.hips, ease(6.6, 8.6, y) * 0.6] : y > 2.2 ? [s, t, ease(3, 4.5, y)] : [f, s, ease(0.8, 1.8, y)];
};
const tail = (_x: number, _y: number, z: number): Weights => (z > -9.6 ? [J.tail1, J.hips, ease(-9.4, -7, z)] : z > -13 ? [J.tail2, J.tail1, ease(-12.4, -10.4, z)] : [J.tail3, J.tail2, ease(-15.8, -13.6, z)]);

/** The same on both sides. Limbs melt into the body, but not into each other. */
const each = (fn: (k: 1 | -1) => void) => { fn(1); fn(-1); };

const shapes = new Map<Lod, THREE.BufferGeometry>();

/** Makes the beast for one distance in a few steps, because all of it at once would hold up the picture. */
export function* prepareBeast(lod: Lod) {
  if (shapes.has(lod)) return;
  const body = new Pelt(lod, TILE.leather, 11), land = new Structure(lod, {}, 5, true);
  yield hide(body);
  yield hands(body);
  yield stones(body);
  yield head(body);
  island(land);
  shapes.set(lod, mergeGeometries([body.build(), land.build()]));
}

/** A colossus that has been asleep under the sea for so long that an island grew on its back. */
export function beastShape(lod: Lod): THREE.BufferGeometry {
  for (const _ of prepareBeast(lod));
  return shapes.get(lod)!;
}

/** Trunk, limbs and tail in one skin, with the muscles that somebody needs who carries an island about. */
function hide(s: Pelt) {
  s.melt(1, 0.3, () => {
    s.bone(trunk, () => {
      s.tube([[0, 7, -8.4], [0, 7.4, -6], [0, 8.1, -2.8], [0, 9, 0.6], [0, 9.6, 3.2], [0, 10, 5.4]], [1.9, 3.0, 3.75, 4.4, 4.0, 2.7], HIDE, { smooth: 14 });
      s.tube([[0, 5.9, -6], [0, 5.4, -2.8], [0, 5.9, 0.6], [0, 7.2, 3.4]], [1.7, 2.5, 2.8, 2.2], HIDE, { smooth: 8 });
      each((k) => {
        // Chest, and the cords from the shoulders to the head.
        s.ball(k * 1.75, 7.5, 3.5, [1.9, 1.7, 1.5], HIDE);
        s.tube([[k * 3.3, 11.6, 2.4], [k * 2.2, 11.5, 4.4], [k * 1.4, 11, 6]], [1.2, 1.0, 0.8], HIDE);
        // Ribs.
        if (s.mid) for (let i = 0; i < 4; i++) { const z = -3.7 + i * 1.35, w = 3.55 + Math.sin((i + 1) * 0.7) * 0.45; s.tube([[k * w * 0.97, 9.4, z + 0.5], [k * (w + 0.32), 7.9, z + 0.15], [k * (w - 0.15), 6.2, z - 0.25], [k * (w - 1.2), 4.9, z - 0.5]], [0.2, 0.42, 0.4, 0.15], HIDE); }
      });
    });
    each((k) => {
      s.limbPart(() => s.bone(arm, () => {
        s.tube([[k * 3.4, 10.6, 2.6], [k * 4.6, 9.4, 2.4], [k * 5.3, 7, 2], [k * 5.35, 5.2, 1.95], [k * 5.25, 3.4, 2.7], [k * 5, 1.7, 3.4]], [2.3, 2.3, 1.6, 1.4, 1.75, 1.25], HIDE, { smooth: 14 });
        s.ball(k * 4.8, 10.1, 2.5, [2.1, 2.5, 2.4], HIDE);
        s.ball(k * 5.3, 7.7, 3.0, [1.35, 1.9, 1.1], HIDE);
        s.ball(k * 5.75, 4.3, 2.5, [1.55, 2.0, 1.7], HIDE);
        s.ball(k * 5.35, 5.6, 1.0, [1.0, 1.0, 1.0], HIDE);
      }));
      s.limbPart(() => s.bone(leg, () => {
        s.tube([[k * 2, 7.4, -5.2], [k * 2.9, 6, -5], [k * 3.2, 3.9, -4], [k * 3.1, 2.4, -4.8], [k * 3, 1.1, -5.2]], [2.2, 2.2, 1.4, 1.05, 1.1], HIDE, { smooth: 12 });
        s.ball(k * 3.0, 6.2, -5.1, [2.05, 2.5, 2.3], HIDE);
        s.ball(k * 3.15, 2.9, -5.2, [1.05, 1.3, 1.1], HIDE);
      }));
    });
    s.bone(tail, () => s.tube([[0, 7.1, -7.2], [0, 6.6, -9.8], [0, 5.7, -12.4], [0, 4.9, -15], [0, 4.6, -17.2]], [2.2, 1.7, 1.25, 0.95, 0.8], HIDE, { smooth: 16 }));
    s.patch(() => {
      s.ball(0, 4.9, -1.2, [2.7, 3.1, 7.4], BELLY);
      s.ball(0, 7.6, 5.0, [2.2, 2.7, 2.0], BELLY);
      s.ball(0, 5.2, -11, [0.9, 1.3, 6], BELLY);
      // Dark dapples along the flanks and the tail, moss where the rain stays longest.
      for (let i = 0; i < 46; i++) {
        const k = i % 2 ? 1 : -1, z = 3.4 - ((i * 37) % 46) * 0.42, back = Math.max(0, -6 - z), y = 9.6 - back * 0.42 + Math.sin(i * 2.3) * 1.7 * (1 - back / 12), r = 0.32 + ((i * 7) % 5) * 0.12;
        s.ball(k * (4.3 - back * 0.28), y, z, [1.1, r * 0.8, r * 1.15], i % 5 === 1 ? HIDE_LIGHT : HIDE_DARK);
      }
      each((k) => {
        s.ball(k * 5.6, 12.0, 2.2, [2.2, 1.15, 2.3], MOSS);
        s.ball(k * 6.5, 10.6, 3.3, [0.8, 0.7, 0.75], MOSS);
        s.ball(k * 6.7, 5.6, 2.1, [0.7, 0.6, 0.9], MOSS);
        s.ball(k * 3.9, 8.6, -5.4, [1.4, 0.8, 1.5], MOSS);
        for (let i = 0; i < 5; i++) s.ball(k * (6.7 - (i % 2) * 0.3), 9.4 - i * 1.35, 0.9 + (i % 3) * 1.2, [0.7, 0.32, 0.42], HIDE_DARK);
        s.ball(k * 5, 1.4, 3.6, [2.2, 1.1, 2.2], HIDE_DARK);
        s.ball(k * 3, 1.0, -4.8, [1.9, 1.0, 2.2], HIDE_DARK);
      });
    });
  });
}

/** Fists that it walks on, and feet, each with its own fingers and toes. */
function hands(s: Pelt) {
  each((k) => {
    s.bone(arm, () => {
      const finger = (i: number) => ({ x: k * (3.62 + i * 0.93), z: 5.0 - Math.abs(i - 1.4) * 0.2 });
      s.melt(0.32, 0.19, () => {
        s.ball(k * 5, 1.55, 3.7, [1.85, 1.35, 1.6], HIDE_DARK, { pow: 2.4 });
        s.tube([[k * 5.1, 2.9, 3.0], [k * 5, 1.9, 3.5]], [1.25, 1.35], HIDE_DARK);
        for (let i = 0; i < 4; i++) { const { x, z } = finger(i); s.limbPart(() => { s.tube([[x, 2.05, z - 0.9], [x, 1.55, z + 0.25], [x, 0.55, z + 0.3]], [0.5, 0.53, 0.42], HIDE_DARK); s.ball(x, 1.75, z + 0.15, 0.54, HIDE); }); }
        s.limbPart(() => s.tube([[k * 3.7, 1.9, 2.9], [k * 3.1, 1.35, 3.6], [k * 3.15, 0.75, 4.5]], [0.62, 0.6, 0.42], HIDE_DARK));
      });
      for (let i = 0; i < 4; i++) { const { x, z } = finger(i); claw(s, [[x, 0.75, z + 0.55], [x, 0.62, z + 1.05], [x, 0.12, z + 1.5]], 0.3); }
      claw(s, [[k * 3.15, 0.8, 4.7], [k * 3.15, 0.65, 5.1], [k * 3.2, 0.25, 5.4]], 0.26);
    });
    s.bone(leg, () => {
      s.melt(0.32, 0.2, () => {
        s.ball(k * 3, 0.85, -4.7, [1.45, 0.85, 1.9], HIDE_DARK, { pow: 2.4 });
        s.tube([[k * 3.05, 1.9, -5.0], [k * 3, 1.1, -5.0]], [1.05, 1.15], HIDE_DARK);
        for (let i = 0; i < 3; i++) s.limbPart(() => s.tube([[k * 3 + (i - 1) * 0.8, 0.95, -3.9], [k * 3 + (i - 1) * 0.98, 0.55, -2.7]], [0.62, 0.48], HIDE_DARK));
      });
      for (let i = 0; i < 3; i++) { const x = k * 3 + (i - 1) * 0.99; claw(s, [[x, 0.62, -2.6], [x, 0.55, -2.05], [x, 0.1, -1.6]], 0.3); }
    });
  });
}

function claw(s: Sculpt, line: V3[], r: number) { s.of(TILE.plaster, () => s.tube(line, [r, r * 0.78, 0.02], { c: BONE, shine: 0.25 }, { seg: 9, smooth: 7, shade: [0.72, 1.05] })); }

/** A slab of rock that has grown out of the hide. */
const slab = (s: Sculpt, r: V3, seed: number, c = SHELL) => s.of(TILE.stone, () => s.blob(0, 0, 0, r, c, { facet: true, seed, lumps: 0.14, detail: s.fine ? 2 : 1, shade: [0.66, 1.1] }));

/** Rock plates with fire between them, a club at the end of the tail, and what has stuck to it over the years. */
function stones(s: Pelt) {
  each((k) => {
    s.bone(arm, () => {
      const plates = s.mid ? 6 : 4;
      for (let i = 0; i < plates; i++) {
        const t = i / (plates - 1), y = 11.6 - t * 7.9, x = [5.95, 6.75, 7.0, 6.75, 7.05, 6.9][Math.round(t * 5)], z = 2.1 + Math.max(0, t - 0.6) * 1.4;
        s.at(k * x, y, z, () => {
          slab(s, [0.62, 1.0, 1.65 - t * 0.55], i + 9, i % 2 ? SHELL : lighter(SHELL, 0.1));
          // A smaller one in front of it and one behind.
          if (s.mid && i) for (const e of [1, -1]) s.at(-k * 0.28, -0.35, e * (1.45 - t * 0.5), () => slab(s, [0.5, 0.62, 0.6], i * 3 + e, darker(SHELL, 0.1)));
        }, { rz: k * (0.75 - t * 0.85) });
        if (i < plates - 1) s.ball(k * (x + 0.02 + (i ? 0 : 0.45)), y - 0.8, z, [0.42, 0.5, 1.35 - t * 0.45], EMBER, { seg: 10 });
      }
      // Horn on the elbows.
      claw(s, [[k * 5.4, 5.6, 0.3], [k * 5.55, 5.9, -0.7], [k * 5.6, 6.7, -1.5]], 0.62);
    });
    s.bone(leg, () => { s.at(k * 3.6, 4.3, -2.75, () => slab(s, [0.95, 0.95, 0.5], 5)); if (s.mid) s.at(k * 4.9, 6.6, -5, () => slab(s, [0.5, 1.0, 1.1], 7, lighter(SHELL, 0.08)), { rz: k * 0.3 }); });
  });
  // A crest of plates from the island to the end of the tail.
  const crest = s.mid ? 11 : 7;
  for (let i = 0; i < crest; i++) {
    const t = i / (crest - 1), z = -4.9 - t * 11, y = 11.35 - t * 5.4 - Math.sin(t * Math.PI) * 0.5, big = 1.25 - t * 0.7;
    s.bone(z > -7.6 ? trunk : tail, () => {
      s.at((i % 2 ? 1 : -1) * 0.42 * big, y, z, () => slab(s, [0.42 * big + 0.1, 1.55 * big, 0.95 * big], i + 3, i % 3 ? SHELL : lighter(SHELL, 0.12)), { rx: -0.42, rz: (i % 2 ? -1 : 1) * 0.16 });
      if (s.mid && i < 8) s.ball(0, y - 0.75 * big, z - 0.35, [0.4 * big, 0.45 * big, 0.5 * big], EMBER, { seg: 9 });
    });
  }
  s.bone(tail, () => {
    s.at(0, 4.7, -17.9, () => { slab(s, [1.75, 1.55, 1.75], 6); s.ball(0, 0, 0, [1.52, 1.36, 1.5], EMBER, { seg: 14 }); });
    if (s.mid) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, x = Math.sin(a), y = Math.cos(a); claw(s, [[x * 1.2, 4.7 + y * 1.1, -18], [x * 1.9, 4.7 + y * 1.8, -18.15], [x * 2.5, 4.7 + y * 2.4, -18.6]], 0.45); }
  });
  if (!s.mid) return;
  s.bone(trunk, () => {
    // Barnacles in clusters on its flanks.
    each((k) => {
      for (let i = 0; i < 22; i++) {
        const size = 0.16 + ((i * 5) % 7) * 0.04, a = i * 2.4, far = Math.sqrt(i / 22), up = (k > 0 ? 0.12 : -0.05) + Math.sin(a) * far * 0.3, z = (k > 0 ? -3.2 : -0.4) + Math.cos(a) * far * 1.5;
        s.at(0, 8.3 + (z + 2) * 0.28, z, () => s.at(k * (3.72 + z * 0.17 + 0.42), 0, 0, () => s.of(TILE.plaster, () => s.lathe(0, -0.1, 0, [[size * 1.2, 0], [size * 0.75, size * 1.1], [size * 0.45, size * 1.05], [size * 0.38, size * 0.6], [0, size * 0.5]], i % 3 ? 0xd2cab8 : 0xaaa294, { seg: 9 })), { rz: -k * Math.PI / 2 }), { rz: k * up });
      }
    });
    // An anchor chain that never came off.
    const iron = metal(0x6b6460, 0.45), links = 19;
    for (let i = 0; i < links; i++) {
      const a = -2.0 + (i / (links - 1)) * 3.3, x = Math.sin(a) * 4.32, y = 8.3 + Math.cos(a) * 4.18, z = -3.6 + Math.sin(i * 0.8) * 0.12;
      s.at(x, y, z, () => s.tube([[0.36, 0, 0], [0.22, 0, 0.19], [-0.22, 0, 0.19], [-0.36, 0, 0], [-0.22, 0, -0.19], [0.22, 0, -0.19]], 0.075, iron, { closed: true, smooth: s.fine ? 14 : 8, seg: 7 }), { rz: -a, ry: 0 });
    }
    const a = -2.0, x = Math.sin(a) * 4.45, y = 8.3 + Math.cos(a) * 4.2;
    s.tube([[x, y, -3.6], [x - 0.1, y - 1.9, -3.6]], 0.13, iron, { seg: 8 });
    s.tube([[x - 0.1, y - 1.1, -4.55], [x - 0.1, y - 1.85, -4.2], [x - 0.1, y - 2.0, -3.6], [x - 0.1, y - 1.85, -3.0], [x - 0.1, y - 1.1, -2.65]], [0.04, 0.13, 0.16, 0.13, 0.04], iron, { seg: 8, smooth: 12 });
    s.of(TILE.wood, () => s.tube([[x, y - 0.35, -4.2], [x, y - 0.35, -3.0]], 0.1, C.woodDark, { seg: 8 }));
    // Harpoons of people who thought it was a whale.
    for (const [px, py, pz, rx, rz] of [[3.9, 10.6, -1.9, -0.5, -0.9], [-2.9, 10.9, -4.0, -0.9, 0.6]] as const) s.at(px, py, pz, () => {
      s.of(TILE.wood, () => s.cyl(0, 0.4, 0, 0.1, 0.09, 2.5, C.wood, { seg: 8 }));
      s.lathe(0, 0.2, 0, [[0.12, 0], [0.13, 0.5], [0.1, 0.56]], iron, { seg: 8 });
      s.tube([[0, 2.75, 0], [0.4, 2.2, 0.2], [0.45, 1.2, 0.3], [0.7, 0.4, 0.2]], 0.05, 0x9a8259, { seg: 6, smooth: 12 });
    }, { rx, rz });
  });
}

/** Head: hide underneath, a mask of bone on top, horns, teeth and burning eyes. */
function head(s: Pelt) {
  const bone = { c: BONE, shine: 0.12 }, crack = 0x6d5b4c;
  s.bone(J.head, () => {
    s.melt(0.5, 0.24, () => {
      s.ball(0, 10.75, 6.7, [2.5, 2.1, 2.3], HIDE, { pow: 2.3 });
      s.ball(0, 10.3, 8.6, [1.6, 0.8, 1.9], HIDE_DARK);
      s.both(() => s.ball(1.75, 10.2, 7.2, [0.9, 1.1, 1.1], HIDE));
    });
    s.of(TILE.plaster, () => s.melt(0.42, 0.17, () => {
      s.ball(0, 11.85, 6.8, [2.45, 1.5, 2.25], bone, { pow: 2.2 });
      // Snout, with a nose that has been broken once.
      s.tube([[0, 11.9, 8.2], [0.06, 11.45, 9.6], [0, 11.0, 11.0]], [1.15, 1.02, 0.95], bone, { smooth: 7 });
      s.ball(0, 10.75, 10.0, [1.6, 0.72, 1.85], bone);
      s.both(() => {
        // A brow like a roof, cheekbones, and spurs at the corners of the jaw.
        s.tube([[0.35, 11.95, 9.35], [1.3, 12.45, 9.25], [2.4, 13.05, 8.2], [2.75, 13.05, 7.1]], [0.4, 0.52, 0.5, 0.3], bone, { smooth: 9 });
        s.tube([[0.9, 10.95, 10.3], [1.9, 10.75, 9.2], [2.55, 11.1, 8.0], [2.6, 11.7, 7.0]], [0.45, 0.5, 0.52, 0.45], bone, { smooth: 9 });
        s.tube([[2.4, 10.9, 7.6], [3.1, 10.4, 6.9], [3.75, 9.75, 6.2]], [0.5, 0.36, 0.06], bone);
        s.ball(0.55, 11.15, 11.35, [0.45, 0.42, 0.5], bone);
      });
      s.patch(() => {
        for (const line of [[[0.5, 13.3, 6.2], [0.75, 13.2, 7.3], [0.3, 12.9, 7.9], [0.55, 12.6, 8.6]], [[0.75, 13.2, 7.3], [1.3, 13.0, 7.7]], [[-1.3, 13.1, 6.4], [-1.05, 13.0, 7.4], [-1.35, 12.8, 7.9]], [[-1.2, 11.4, 10.3], [-0.6, 11.85, 9.9], [-0.4, 11.7, 9.3]]] as V3[][]) s.tube(line, 0.1, crack);
        s.both(() => s.ball(1.5, 11.65, 8.9, [1.0, 0.75, 0.9], crack));
        for (let i = 0; i < 9; i++) s.ball(Math.sin(i * 2.4) * 1.9, 12.6 + (i % 3) * 0.3, 6.6 + Math.cos(i * 2.4) * 1.5, 0.3 + (i % 3) * 0.12, darker(BONE, 0.14));
      });
    }));
    s.both((side) => {
      // Eyes that burn in deep sockets.
      s.at(1.52, 11.72, 9.0, () => {
        s.ball(0, 0, -0.1, [0.86, 0.7, 0.62], 0x231a22, { seg: 18 });
        s.ball(0, 0, 0.12, [0.62, 0.55, 0.5], pulse(0xff5a22), { seg: 18 });
        s.ball(0, 0, 0.32, [0.38, 0.4, 0.34], pulse(0xffc34a), { seg: 14 });
        s.ball(-0.02, 0, 0.52, [0.09, 0.32, 0.18], 0x1a0d10, { seg: 10 });
        if (s.fine) s.ball(-0.2 * side, 0.22, 0.6, [0.09, 0.08, 0.05], lit(C.white, Glow.always), { seg: 8 });
      }, { ry: 0.45, rz: 0.12 });
      s.ball(0.5, 11.2, 11.78, [0.24, 0.27, 0.16], 0x231a22, { seg: 11 });
      // Teeth along the upper jaw, no two alike.
      const n = s.fine ? 7 : 5;
      for (let i = 0; i < n; i++) {
        // Round the front of the snout and along its sides.
        const t = i / (n - 1), a = Math.min(1, 0.2 + t * 1.9) * (Math.PI / 2), x = Math.sin(a) * 1.42 + Math.max(0, t - 0.55) * 0.9, z = 10.15 + Math.cos(a) * 1.35 - Math.max(0, t - 0.42) * 2.9, long = i === 1 ? 1.55 : 0.62 + ((i * 3) % 4) * 0.13;
        fang(s, [[x, 10.45, z], [x + 0.05, 10.3 - long * 0.55, z + 0.05], [x - 0.02, 10.2 - long, z - 0.08]], i === 1 ? 0.3 : 0.22);
      }
      horn(s, side);
    });
    // A row of spines down the middle of the skull.
    if (s.mid) for (let i = 0; i < 4; i++) { const z = 8.5 - i * 0.95; claw(s, [[0, 12.7 + Math.min(0.5, i * 0.3), z], [0, 13.6 + Math.min(0.5, i * 0.25) - Math.max(0, i - 2) * 0.12, z - 0.25], [0, 14.35 + Math.min(0.4, i * 0.25) - Math.max(0, i - 2) * 0.25, z - 0.75]], 0.4 - i * 0.03); }
    s.of(TILE.skin, () => s.ball(0, 9.95, 8.8, [1.4, 0.4, 2.1], 0x7a2f3a, { seg: 14 }));
  });
  s.bone(J.jaw, () => {
    s.melt(0.4, 0.2, () => {
      s.ball(0, 9.05, 8.5, [1.75, 0.62, 2.45], HIDE, { pow: 2.5 });
      s.ball(0, 8.85, 10.3, [1.15, 0.6, 0.8], HIDE);
      s.both(() => s.tube([[1.75, 9.8, 6.9], [1.8, 9.2, 7.8], [1.4, 8.95, 9.4]], [0.75, 0.65, 0.5], HIDE));
      s.patch(() => s.ball(0, 8.3, 9.2, [1.2, 0.6, 2.2], BELLY));
    });
    s.of(TILE.skin, () => {
      s.ball(0, 9.42, 8.7, [1.42, 0.4, 2.15], 0x8e3442, { seg: 15, pow: 2.4 });
      s.tube([[0, 9.6, 7.2], [0, 9.85, 8.4], [0, 9.75, 9.7], [0, 9.6, 10.35]], [0.7, 0.75, 0.62, 0.3], 0xd4646e, { seg: 14, smooth: 10, flat: 0.45 });
    });
    s.ball(0, 9.72, 7.0, [0.95, 0.6, 0.6], EMBER, { seg: 12 });
    s.both(() => {
      const n = s.fine ? 6 : 4;
      for (let i = 1; i < n; i++) { const t = i / (n - 1), z = 10.75 - t * 2.7, x = 1.55 * Math.sqrt(Math.max(0.1, 1 - Math.max(0, (z - 8.6) / 2.4) ** 2)); fang(s, [[x, 9.35, z], [x + 0.04, 9.75, z], [x, 10.05 + (i % 2) * 0.12, z - 0.05]], 0.21); }
      // Tusks that stick out over the upper lip.
      fang(s, [[1.05, 9.2, 10.35], [1.6, 9.75, 10.75], [1.75, 10.6, 10.85], [1.55, 11.3, 10.75]], 0.36);
    });
    // Weed for a beard.
    if (s.mid) for (let i = 0; i < 17; i++) {
      const x = -1.35 + (i % 9) * 0.33 + (i > 8 ? 0.17 : 0), z = (i > 8 ? 9.2 : 10.3) - Math.abs(x) * 0.7, long = 1.5 + ((i * 5) % 7) * 0.22, w = Math.sin(i * 1.9) * 0.18;
      s.of(TILE.leaf, () => s.tube([[x, 8.65, z], [x * 1.05 + w, 8.6 - long * 0.35, z - 0.05], [x * 1.05 - w, 8.6 - long * 0.7, z - 0.2], [x * 1.1 + w, 8.6 - long, z - 0.25]], [0.2, 0.22, 0.17, 0.02], [0x4a7a4a, 0x3b6844, 0x68803e][i % 3], { seg: 7, smooth: 10, flat: 0.4, shade: [0.7, 1.05] }));
    }
  });
}

const fang = (s: Sculpt, line: V3[], r: number) => s.of(TILE.plaster, () => s.tube(line, line.map((_, i) => (i === line.length - 1 ? 0.02 : r * (1 - (i / line.length) * 0.5))), { c: 0xf3ead2, shine: 0.35 }, { seg: 9, smooth: 7 }));

/** Horns with rings on them like a ram's. The tip of the right one broke off, and a buoy got caught on it. */
function horn(s: Pelt, side: 1 | -1) {
  const broken = side < 0, n = s.fine ? 58 : 20, curve = new THREE.CatmullRomCurve3(([[1.5, 12.5, 6.4], [3.3, 13.25, 5.6], [4.95, 12.8, 6.3], [5.65, 12.7, 8.0], [5.25, 13.7, 9.4], [4.7, 14.9, 9.7]] as V3[]).map((p) => new THREE.Vector3(...p)));
  const end = broken ? 0.72 : 1, line: V3[] = [], radius: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * end, p = curve.getPoint(t), ring = Math.abs(Math.sin(t * 38)) ** 0.6;
    line.push([p.x, p.y, p.z]);
    radius.push((1.12 * (1 - t) ** 0.72 + 0.04) * (s.fine ? 0.86 + 0.2 * ring : 1));
  }
  s.of(TILE.bark, () => s.tube(line, radius, { c: HORN, shine: 0.15 }, { seg: 15, shade: [0.74, 1.12], caps: broken ? 'flat' : 'round' }));
  if (!broken || !s.mid) return;
  const p = curve.getPoint(0.6);
  s.at(p.x, p.y, p.z, () => {
    // Rope round the horn.
    for (const e of [-0.12, 0.02, 0.15]) s.at(0, 0, 0, () => s.tube(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.cos(a) * 0.62, Math.sin(a) * 0.62, e] as const; }), 0.075, 0xb59a68, { closed: true, seg: 6 }), { ry: 0.1 });
    s.tube([[0, -0.6, 0], [0.05, -1.3, 0.05], [0, -1.7, 0]], 0.06, 0xb59a68, { seg: 6 });
    s.tube([[0.16, -1.8, 0], [0, -1.65, 0], [-0.16, -1.8, 0], [0, -1.95, 0]], 0.05, metal(0x6b6460, 0.5), { closed: true, seg: 6 });
    s.lathe(0, -3.55, 0, [[0, 0], [0.3, 0.1], [0.62, 0.42], [0.72, 0.8], [0.62, 1.18], [0.3, 1.5], [0.12, 1.62], [0, 1.64]], { c: 0xd8402f, shine: 0.25 }, { seg: 18, smooth: true });
    s.lathe(0, -2.92, 0, [[0.715, 0], [0.735, 0.06], [0.735, 0.24], [0.71, 0.3]], { c: C.white, shine: 0.2 }, { seg: 18, smooth: true });
  });
}

/** The island: rock, grass, pines, a wrecked boat, and the lighthouse with its keeper's cottage. */
function island(s: Structure) {
  const r = rng(17), ground = (x: number, z: number) => 14.36 - (x * x + (z + 0.6) ** 2) * 0.06;
  s.bone(J.chest, () => {
    s.of(TILE.stone, () => {
      s.blob(0, 11.6, -0.6, [4.3, 2.5, 4.7], SHELL, { facet: true, seed: 3, lumps: 0.09, detail: s.fine ? 3 : 2, shade: [0.66, 1.08] });
      // Boulders round the edge.
      if (s.mid) for (let i = 0; i < 15; i++) { const a = i * 0.42 + 0.2, k = 0.4 + r() * 0.4; if (Math.cos(a) > 0.55) continue; s.blob(Math.sin(a) * 3.75, 12.75 + r() * 0.3, -0.6 + Math.cos(a) * 4.15, [k, k * 0.85, k], i % 2 ? SHELL : lighter(SHELL, 0.15), { facet: true, seed: i, lumps: 0.16, detail: 1, shade: [0.7, 1.08] }); }
    });
    s.of(TILE.sand, () => s.blob(0.1, 13.02, 1.4, [2.2, 0.98, 2.5], 0xe2cf9d, { seed: 8, lumps: 0.05, detail: 2 }));
    s.of(TILE.grass, () => s.ball(0, 13.0, -0.6, [3.75, 1.36, 4.1], 0x7fae4e, { seg: 30, from: 0, to: 0.6, shade: [0.7, 1.06] }));
    const pine = (x: number, z: number, k: number) => s.at(x, ground(x, z) - 0.12, z, () => {
      s.lathe(0, 0, 0, [[0.24, -0.1], [0.15, 0.2], [0.11, 1.2], [0.02, 3.3]], C.bark, { seg: 8, smooth: true });
      const tiers = s.fine ? 7 : 4, turn = r() * 6;
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers, y = 0.62 + t * 2.35, R = 1.05 * (1 - t * 0.8), pts = s.fine ? 9 : 6, c = mix(0x3f7a52, 0x6fa35a, t * 0.5 + (i % 2) * 0.15);
        s.cloth(pts * 2, s.fine ? 3 : 1, (u, q) => { const tip = Math.round(u * pts * 2) % 2 === 0, rad = R * (1 - q) ** 0.85 * (1 - (tip ? 0 : 0.3) * (1 - q)), a = u * Math.PI * 2 + turn + i; return [Math.sin(a) * rad, y + q * 0.85 - (tip ? 0.17 : 0) * (1 - q), Math.cos(a) * rad] as V3; }, c, { shade: [0.6, 1.12], back: darker(c, 0.3) });
      }
    }, { s: k, rz: (r() - 0.5) * 0.12, rx: (r() - 0.5) * 0.12 });
    for (const [x, z, k] of [[-1.9, 0.5, 1.1], [-2.5, -1.5, 0.85], [-1.1, -3.1, 1.3], [0.1, -3.95, 0.85], [2.5, -2.3, 0.95], [-2.9, -0.4, 0.65]] as const) pine(x, z, k);
    if (s.mid) for (const [x, z, k] of [[-1.9, -2.7, 0.7], [1.7, -3.2, 0.6]] as const) pine(x, z, k);
    lighthouse(s, ground(1.6, -0.3));
    cottage(s, ground(0.95, -2.35));
    boat(s);
    // Bushes, flowers, and roots that hang over the edge.
    if (s.mid) for (let i = 0; i < 9; i++) { const a = 1.2 + i * 2.4, q = 2.2 + (i % 3) * 0.55, x = Math.sin(a) * q, z = -0.6 + Math.cos(a) * q; if (z > 0.9 && Math.abs(x) < 2.6) continue; const k = 0.26 + (i % 4) * 0.06; s.blob(x, ground(x, z) + 0.05, z, [k * 1.2, k, k * 1.2], i % 2 ? C.leaf : C.leafLight, { seed: i }); }
    if (s.fine) for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 5.6, z = -0.8 + (r() - 0.5) * 5; if (x * x + (z + 0.6) ** 2 > 9 || z > 1) continue; s.ball(x, ground(x, z) + 0.06, z, [0.07, 0.05, 0.07], [0xf2d24b, 0xf4f0e2, 0xe86f8a][i % 3], { seg: 6 }); }
    if (s.mid) for (let i = 0; i < 12; i++) { const a = 1.0 + i * 0.4, x = Math.sin(a), z = Math.cos(a), long = 1 + r() * 1.3; s.tube([[x * 3.6, 13.1, -0.6 + z * 4], [x * 4.15, 12.9, -0.6 + z * 4.5], [x * 4.35, 12.6 - long * 0.5, -0.6 + z * 4.7], [x * 4.2, 12.4 - long, -0.6 + z * 4.55]], [0.09, 0.08, 0.06, 0.01], i % 2 ? 0x5f7f3f : C.bark, { seg: 6, smooth: 9 }); }
  });
}

/** It leans a little, but it still blinks. */
function lighthouse(s: Structure, y: number) {
  s.at(1.6, y - 0.25, -0.3, () => {
    const wide = (h: number) => 0.8 - h * 0.115;
    s.of(TILE.stone, () => s.cyl(0, 0, 0, 0.98, 0.9, 0.42, C.stone, { seg: 18, bevel: 0.05 }));
    for (let i = 0; i < 5; i++) { const a = 0.4 + i * 0.62; s.of(TILE.plaster, () => s.lathe(0, a, 0, [[wide(i * 0.62), 0], [wide(i * 0.62 + 0.31), 0.31], [wide(i * 0.62 + 0.62), 0.625]], i % 2 ? 0xcf4437 : 0xf4ecdc, { seg: 22, smooth: true })); }
    if (s.mid) {
      for (const [a, h] of [[0.2, 1.35], [2.0, 2.0], [-0.3, 2.75]] as const) s.at(0, h, 0, () => { s.box(0, 0, wide(h - 0.4) - 0.03, 0.24, 0.36, 0.08, C.stoneDark, { bevel: 0.03 }); s.box(0, 0.05, wide(h - 0.4) + 0.005, 0.14, 0.25, 0.05, lit(C.glass, Glow.window), { bevel: 0.02 }); }, { ry: a });
      s.at(0, 0.38, 0, () => { s.box(0, 0, 0.79, 0.46, 0.76, 0.1, C.stoneDark, { bevel: 0.04 }); s.box(0, 0, 0.83, 0.32, 0.64, 0.08, 0x3f77c4, { bevel: 0.02 }); s.ball(0.1, 0.32, 0.88, 0.03, metal(C.brass, 0.6), { seg: 6 }); }, { ry: 0.5 });
    }
    s.cyl(0, 3.48, 0, 0.5, 0.74, 0.14, C.ink, { seg: 20, bevel: 0.02 }); s.cyl(0, 3.62, 0, 0.74, 0.74, 0.06, C.ink, { seg: 20, bevel: 0.02 });
    if (s.mid) {
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; s.cyl(Math.sin(a) * 0.69, 3.66, Math.cos(a) * 0.69, 0.02, 0.02, 0.3, C.ink, { seg: 5 }); }
      s.tube(Array.from({ length: 16 }, (_, i) => [Math.sin((i / 16) * 6.283) * 0.69, 3.96, Math.cos((i / 16) * 6.283) * 0.69] as const), 0.028, C.ink, { closed: true, seg: 5 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; s.box(Math.sin(a) * 0.42, 3.68, Math.cos(a) * 0.42, 0.05, 0.66, 0.05, C.ink, { bevel: 0.01 }); }
    }
    s.ball(0, 4.0, 0, [0.3, 0.32, 0.3], pulse(0xffe08a), { seg: 14 });
    s.lathe(0, 4.34, 0, [[0.62, 0], [0.6, 0.06], [0.36, 0.36], [0.1, 0.56], [0, 0.6]], { c: 0xcf4437, shine: 0.2 }, { seg: 20, smooth: true });
    s.ball(0, 4.98, 0, 0.09, metal(C.brass, 0.6), { seg: 8 });
  }, { rz: -0.15, rx: 0.08, s: 1.06 });
}

function cottage(s: Structure, y: number) {
  s.at(0.95, y - 0.12, -2.35, () => {
    s.of(TILE.plaster, () => s.box(0, 0, 0, 2.6, 1.5, 2, 0xf3e6cc, { bevel: 0.05 }));
    s.of(TILE.stone, () => s.box(0, 0, 0, 2.7, 0.3, 2.1, C.stone, { bevel: 0.05 }));
    gableRoof(s, 2.6, 2, 1.5, 1.1, { paint: 0x4f8f98, gable: 0xf3e6cc, over: 0.3 });
    if (!s.mid) return;
    window(s, -0.7, 0.55, 1.01, 0.6, 0.65);
    s.box(0.6, 0.05, 1.0, 0.8, 1.25, 0.12, C.woodDark, { bevel: 0.03 }); s.box(0.6, 0.05, 1.04, 0.62, 1.13, 0.1, 0xcf4437, { bevel: 0.03 });
    s.of(TILE.stone, () => s.box(-0.75, 1.5, -0.45, 0.42, 1.6, 0.42, C.stone, { bevel: 0.05 }));
  }, { ry: 0.35, s: 0.55 });
}

/** Somebody's boat, high and dry on the sand. */
function boat(s: Structure) {
  s.at(-0.9, 14.06, 2.05, () => {
    s.of(TILE.wood, () => {
      const rows = s.fine ? 5 : 2;
      for (let i = 0; i < rows; i++) { const a = i / rows, k = 0.62 + 0.38 * Math.sqrt((i + 1) / rows); s.ball(0, 0.02 + (a - 1) * 0.1, 0, [0.72 * k, 0.6 * (1 - a * 0.72), 1.7 * (0.8 + 0.2 * k)], i === rows - 1 ? 0xf4ecdc : i % 2 ? 0x3f77c4 : 0x386bb2, { seg: 20, pow: 2.3, from: 0.5 }); }
      s.ball(0, -0.03, 0, [0.62, 0.08, 1.55], C.woodLight, { seg: 18, pow: 2.3 });
      if (s.mid) { for (const z of [-0.75, 0.45]) s.box(0, 0.02, z, 1.15, 0.08, 0.26, C.wood, { bevel: 0.02 }); s.tube([[0.75, 0.12, -0.9], [0.2, 0.2, 0.2], [-0.35, 0.16, 1.2]], 0.035, C.wood, { seg: 6 }); }
      s.tube([[0, -0.2, -0.3], [0.1, 1.95, -0.4]], [0.07, 0.045], C.wood, { seg: 8 });
    });
    if (s.mid) s.of(TILE.canvas, () => s.cloth(6, 6, (u, v) => [0.1 * v + Math.sin(u * 3.1) * 0.28 * (1 - v), 0.35 + v * 1.5, -0.36 + u * 1.25 * (1 - v)] as V3, 0xf1e6cb, { back: 0xdfd2b2 }));
  }, { rx: 0.1, ry: 1.15, rz: 0.26 });
}
