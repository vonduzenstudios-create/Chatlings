import * as THREE from 'three';
import { PASS } from '../engine/games/cookoff/kitchen';
import { C, darker, Glow, lighter, lit, metal, type Paint } from './kit/paint';
import type { Sculpt, V2, V3 } from './kit/sculpt';
import { BentTubes } from './octopus';
import { solo, type Clock } from './solo';
import { dome } from './world/gorgon';

/**
 * Gorgon Ramsay, the chef of the Gorgon's Kitchen: a snake from the hips down, in a cook's jacket that is too tight, with a head
 * full of snakes under a tall hat. He is a monster of our own and looks like nobody. Body, head and arms are models of their
 * own; the tail and the snakes are drawn along lines of points that somebody else works out.
 */

const SCALE = 0x6f9a3c, DARK = 0x4a7230, PALE = 0xd9d48a, JACKET = 0xf6f3ea, TRIM = 0xc8402f, INK = 0x232a24, TOOTH = 0xfdf8e4, BRASS = metal(C.gold, 0.65), COPPER = metal(0xd0824c, 0.62), STEEL = metal(0xc6d0d5, 0.7);

/** Where his neck begins, and where his shoulders are. His eyes are `CHEF.eye` from the neck, looking along +z. */
export const CHEF = { neck: [0, 3.42, 0.12], shoulder: [1.04, 3.02, 0.02], eye: { x: 0.33, y: 0.93, z: 0.74 }, hips: 1.25 } as const;

function body(s: Sculpt) {
  // What shows of the snake under the jacket.
  s.lathe(0, 0, 0, [[0.2, 0.02], [0.6, 0.06], [0.78, 0.32], [0.8, 0.8], [0.78, 1.5]], SCALE, { seg: 26, flat: 0.9, smooth: true });
  // The jacket, tight over the belly, with a skirt of its own.
  const cut: V2[] = [[0.98, 1.16], [0.99, 1.22], [0.95, 1.5], [1.0, 1.85], [1.03, 2.2], [1.0, 2.6], [0.94, 2.95], [0.74, 3.22], [0.42, 3.38], [0.3, 3.4]];
  s.lathe(0, 0, 0, cut, JACKET, { seg: 34, flat: 0.86, smooth: true, shade: [0.86, 1.02] });
  s.lathe(0, 0, 0, [[0.985, 1.14], [1.01, 1.17], [1.0, 1.3], [0.98, 1.31]], TRIM, { seg: 34, flat: 0.86 });
  const front = (x: number, y: number, out = 0): V3 => {
    let r = 1;
    for (let i = 1; i < cut.length; i++) if (y >= cut[i - 1][1] && y <= cut[i][1]) r = cut[i - 1][0] + ((y - cut[i - 1][1]) / (cut[i][1] - cut[i - 1][1] || 1)) * (cut[i][0] - cut[i - 1][0]);
    return [x, y, 0.86 * Math.sqrt(Math.max(0.01, r * r - x * x)) + out];
  };
  // One side lies over the other, with two rows of buttons about to burst.
  s.tube([3.2, 2.9, 2.5, 2.1, 1.7, 1.32].map((y, i) => front(0.44 - i * 0.012, y, 0.012)), 0.022, 0xcfc8b6, { seg: 5, smooth: 12 });
  for (let i = 0; i < 5; i++) for (const k of [-1, 1]) { const p = front(k * (0.3 - i * 0.012), 1.6 + i * 0.34, 0.03); s.ball(p[0], p[1], p[2], [0.068, 0.068, 0.045], BRASS, { seg: 10 }); }
  // A red scarf, tied in a hurry, and a badge with a snake on it.
  s.lathe(0, 0, 0, [[0.52, 3.2], [0.6, 3.27], [0.56, 3.44], [0.4, 3.5]], TRIM, { seg: 26, flat: 0.92, smooth: true });
  for (const k of [-1, 1]) s.at(k * 0.06, 3.2, 0.56, () => s.box(0, -0.42, 0, 0.17, 0.42, 0.05, k > 0 ? TRIM : darker(TRIM, 0.12), { bevel: 0.02, taper: [0.5, 1] }), { rz: k * 0.35, rx: -0.12 });
  s.ball(0, 3.2, 0.6, [0.1, 0.09, 0.08], darker(TRIM, 0.1), { seg: 10 });
  { const p = front(-0.62, 2.72, 0.02); s.at(p[0], p[1], p[2], () => { s.cyl(0, 0, 0, 0.15, 0.15, 0.03, BRASS, { seg: 16 }); s.tube([[-0.07, 0.035, -0.06], [0.06, 0.035, -0.03], [-0.06, 0.035, 0.03], [0.07, 0.035, 0.07]], 0.02, DARK, { seg: 5, smooth: 10 }); }, { rx: Math.PI / 2, ry: 0 }); }
  // A belt for his tools, and a towel.
  s.lathe(0, 0, 0, [[0.965, 1.44], [1.0, 1.45], [0.995, 1.58], [0.96, 1.59]], 0x5b3c28, { seg: 34, flat: 0.87 });
  s.box(0, 1.41, 0.86, 0.3, 0.22, 0.06, BRASS, { bevel: 0.03 });
  s.at(0.78, 1.5, 0.5, () => { s.cloth(4, 6, (u, v) => [(u - 0.5) * 0.36, -v * 0.72, 0.03 + Math.sin(u * 9) * 0.03], 0xe9e4d4); s.cloth(4, 1, (u, v) => [(u - 0.5) * 0.36, -0.5 - v * 0.08, 0.04 + Math.sin(u * 9) * 0.03], TRIM); }, { ry: 1.0 });
  s.at(-0.82, 1.5, 0.42, () => { s.tube([[0, 0.1, 0], [0, -0.55, 0.02]], 0.035, C.woodLight, { seg: 7 }); s.ball(0, -0.68, 0.03, [0.13, 0.17, 0.05], C.woodLight, { seg: 10 }); }, { ry: -1.05 });
  // A neck like a bull's.
  s.lathe(0, 0, 0, [[0.5, 3.3], [0.46, 3.55], [0.5, 3.95]], SCALE, { seg: 22, flat: 0.95 });
}

/** Counts from the neck. */
function head(s: Sculpt) {
  const { eye } = CHEF;
  // Skull and a jaw that is wider still.
  s.ball(0, 0.98, -0.02, [0.78, 0.74, 0.74], SCALE, { seg: 30, shade: [0.84, 1.06] });
  s.ball(0, 0.42, 0.13, [0.86, 0.48, 0.74], SCALE, { seg: 28, pow: 2.5, shade: [0.8, 1.02] });
  s.ball(0, 0.26, 0.34, [0.62, 0.3, 0.6], PALE, { seg: 24, pow: 2.4 });
  // A chin with a cleft, and scales over the cheeks.
  for (const k of [-1, 1]) {
    s.ball(k * 0.17, 0.16, 0.86, [0.19, 0.17, 0.14], PALE, { seg: 12 });
    s.ball(k * 0.6, 0.72, 0.42, [0.24, 0.2, 0.24], lighter(SCALE, 0.12), { seg: 14 });
    for (let i = 0; i < 6; i++) s.ball(k * (0.62 + (i % 2) * 0.12 - Math.floor(i / 2) * 0.03), 0.42 + Math.floor(i / 2) * 0.17, 0.5 - (i % 2) * 0.2 - Math.floor(i / 2) * 0.03, [0.09, 0.075, 0.05], DARK, { seg: 7 });
    // Ears like the fins of a fish.
    s.at(k * 0.8, 0.86, -0.02, () => { for (let i = 0; i < 4; i++) s.tube([[0, 0.02 * i, 0], [k * (0.32 - i * 0.03), 0.34 - i * 0.2, -0.16]], [0.06, 0.018], DARK, { seg: 6 }); s.cloth(4, 3, (u, v) => [k * v * (0.31 - u * 0.08), 0.06 * (1 - v) * (1 - u * 2) + v * (0.33 - u * 0.58), -0.16 * v], 0xa8c25c); });
    // Hollow eyes. What burns in them is drawn by itself.
    s.ball(k * eye.x, eye.y, eye.z - 0.13, [0.25, 0.2, 0.17], darker(DARK, 0.45), { seg: 16 });
    s.ball(k * eye.x, eye.y - 0.005, eye.z - 0.06, [0.185, 0.145, 0.13], 0xf4e98a, { seg: 16 });
    s.ball(k * (eye.x - 0.02), eye.y - 0.005, eye.z + 0.052, [0.032, 0.115, 0.03], INK, { seg: 10 });
    // Brows that have been angry for years.
    s.tube([[k * 0.05, eye.y + 0.09, eye.z + 0.16], [k * 0.3, eye.y + 0.2, eye.z + 0.12], [k * 0.62, eye.y + 0.4, eye.z - 0.12]], [0.115, 0.125, 0.07], DARK, { seg: 9, smooth: 8 });
    // Nostrils.
    s.ball(k * 0.1, 0.76, 0.98, [0.05, 0.035, 0.03], INK, { seg: 8 });
  }
  // Furrows between them, and a flat nose.
  for (let i = 0; i < 3; i++) s.tube([[-0.28, eye.y + 0.36 + i * 0.1, eye.z - 0.1 - i * 0.05], [0, eye.y + 0.31 + i * 0.1, eye.z - 0.03 - i * 0.05], [0.28, eye.y + 0.36 + i * 0.1, eye.z - 0.1 - i * 0.05]], 0.025, DARK, { seg: 5, smooth: 8 });
  s.ball(0, 0.8, 0.84, [0.23, 0.15, 0.2], lighter(SCALE, 0.08), { seg: 14 });
  // He is in the middle of a sentence. A loud one.
  s.ball(0, 0.47, 0.75, [0.5, 0.175, 0.2], 0x5a1f22, { seg: 20, pow: 2.6 });
  s.ball(0, 0.39, 0.83, [0.25, 0.07, 0.13], 0xe0607a, { seg: 12 });
  s.tube([[-0.5, 0.52, 0.72], [-0.3, 0.64, 0.9], [0, 0.67, 0.97], [0.3, 0.64, 0.9], [0.5, 0.52, 0.72]], 0.06, lighter(SCALE, 0.05), { seg: 8, smooth: 12 });
  s.tube([[-0.5, 0.48, 0.72], [-0.3, 0.33, 0.88], [0, 0.29, 0.95], [0.3, 0.33, 0.88], [0.5, 0.48, 0.72]], 0.065, PALE, { seg: 8, smooth: 12 });
  const tooth = (x: number, y: number, z: number, h: number, up: number) => s.tube([[x, y, z], [x, y + up * h * 0.6, z + 0.03], [x * 0.96, y + up * h, z + 0.01]], [0.05, 0.036, 0.006], TOOTH, { seg: 7 });
  for (const k of [-1, 1]) { tooth(k * 0.3, 0.62, 0.88, 0.27, -1); tooth(k * 0.12, 0.65, 0.95, 0.12, -1); tooth(k * 0.4, 0.38, 0.82, 0.2, 1); tooth(k * 0.17, 0.32, 0.93, 0.12, 1); }
  // His hat. It is tall, and it has given up standing straight.
  s.at(0, 1.42, -0.1, () => {
    s.lathe(0, 0, 0, [[0.73, -0.06], [0.79, 0], [0.76, 0.5], [0.71, 0.53]], JACKET, { seg: 30, flat: 0.97 });
    s.lathe(0, 0, 0, [[0.785, 0.04], [0.81, 0.06], [0.803, 0.2], [0.775, 0.22]], COPPER, { seg: 30, flat: 0.97 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; s.tube([[Math.sin(a) * 0.775, 0.24, Math.cos(a) * 0.75], [Math.sin(a) * 0.75, 0.52, Math.cos(a) * 0.73]], 0.014, 0xd8d3c4, { seg: 4 }); }
    s.at(0.02, 0.5, 0, () => {
      s.ball(0, 0.42, 0, [0.76, 0.52, 0.72], 0xece7da, { seg: 24 });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.ball(Math.sin(a) * 0.62, 0.62 + (i % 2) * 0.05, Math.cos(a) * 0.58, [0.4, 0.42, 0.4], JACKET, { seg: 14, shade: [0.84, 1.03] }); }
      s.ball(0.05, 1.0, 0, [0.6, 0.36, 0.56], JACKET, { seg: 18 });
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; s.ball(0.05 + Math.sin(a) * 0.36, 1.08, Math.cos(a) * 0.34, [0.27, 0.25, 0.27], JACKET, { seg: 12, shade: [0.86, 1.03] }); }
    }, { rz: -0.16, rx: -0.1 });
  });
}

/** Hangs from the shoulder at the origin, a little bent, with the hand in front. `side` is 1 for his left. */
const arm = (side: 1 | -1) => (s: Sculpt) => {
  s.ball(0, 0, 0, [0.36, 0.38, 0.38], JACKET, { seg: 18, shade: [0.88, 1.02] });
  s.tube([[0, 0.02, 0], [side * 0.14, -0.5, -0.02], [side * 0.18, -0.88, 0.05]], [0.33, 0.31, 0.3], JACKET, { seg: 16, smooth: 10 });
  s.tube([[side * 0.175, -0.8, 0.03], [side * 0.182, -0.93, 0.07]], 0.345, TRIM, { seg: 16, caps: 'flat' });
  // The forearm of somebody who has carried a lot of pans.
  s.tube([[side * 0.18, -0.86, 0.04], [side * 0.18, -1.14, 0.26], [side * 0.12, -1.2, 0.66], [side * 0.08, -1.16, 0.98]], [0.24, 0.3, 0.25, 0.17], SCALE, { seg: 15, smooth: 12 });
  for (let i = 0; i < 5; i++) s.ball(side * 0.36, -1.1 + (i % 2) * 0.13, 0.3 + i * 0.1, [0.05, 0.07, 0.06], DARK, { seg: 7 });
  s.at(side * 0.07, -1.15, 1.16, () => {
    s.ball(0, 0, 0, [0.21, 0.18, 0.2], SCALE, { seg: 14 });
    const claw = (pts: V3[]) => { s.tube(pts, [0.075, 0.07, 0.055], SCALE, { seg: 8, smooth: 6 }); const e = pts[pts.length - 1], f = pts[pts.length - 2]; const d: V3 = [e[0] - f[0], e[1] - f[1], e[2] - f[2]], l = Math.hypot(...d) || 1; s.tube([e, [e[0] + (d[0] / l) * 0.14, e[1] + (d[1] / l) * 0.14, e[2] + (d[2] / l) * 0.14]], [0.05, 0.006], INK, { seg: 6 }); };
    if (side > 0) {
      // Pointing at whoever has done something wrong.
      claw([[0.0, 0.05, 0.1], [0, 0.07, 0.36], [0, 0.07, 0.52]]);
      for (const x of [-0.12, 0.11]) claw([[x, -0.02, 0.12], [x, -0.05, 0.3], [x * 0.9, -0.2, 0.2]]);
      claw([[-0.17, 0.05, 0], [-0.26, 0.12, 0.16], [-0.18, 0.12, 0.28]]);
    } else {
      for (const x of [-0.13, 0, 0.12]) claw([[x, 0.08, 0.12], [x, 0.0, 0.27], [x, -0.15, 0.16]]);
      claw([[0.17, 0.05, 0.02], [0.18, -0.04, 0.2], [0.06, -0.1, 0.24]]);
      // His ladle is as long as a cook.
      s.tube([[0, -0.75, 0.12], [0, 0.4, 0.12], [0, 1.55, 0.12]], [0.055, 0.05, 0.045], STEEL, { seg: 9 });
      s.at(0, 1.72, 0.32, () => { s.lathe(0, 0, 0, [[0, -0.2], [0.22, -0.13], [0.33, 0.08], [0.3, 0.08], [0.2, -0.08], [0, -0.14]], STEEL, { seg: 20 }); s.cyl(0, 0.0, 0, 0.27, 0.27, 0.03, { c: 0xc9682f, shine: 0.5 }, { seg: 16, bevel: 0.004 }); }, { rx: 0.2 });
      s.tube([[0, 1.5, 0.12], [0, 1.66, 0.04], [0, 1.78, 0.08]], 0.045, STEEL, { seg: 8, smooth: 5 });
      s.ball(0, -0.8, 0.12, 0.085, TRIM, { seg: 9 });
    }
  });
};

/** At the tip of his tail, along +z. It rattles. */
function whisk(s: Sculpt) {
  s.at(0, 0, 0, () => {
    s.cyl(0, -0.1, 0, 0.12, 0.1, 0.34, C.woodDark, { seg: 10 });
    for (let i = 0; i < 5; i++) s.at(0, 0.22, 0, () => s.tube([[0.05, 0, 0], [0.27, 0.42, 0], [0.2, 0.8, 0], [0, 0.92, 0], [-0.2, 0.8, 0], [-0.27, 0.42, 0], [-0.05, 0, 0]], 0.022, STEEL, { seg: 5, smooth: 16 }), { ry: (i / 5) * Math.PI });
  }, { rx: Math.PI / 2 });
}

// --- Tail and snakes ---------------------------------------------------------------

export const TAIL_POINTS = 56, SNAKE_POINTS = 18, SNAKES = 15;

interface Parts { at: number[]; normal: number[]; color: number[]; facts: number[]; index: number[] }
const rgb = (hex: number, k = 1): V3 => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
/** A tube of `points` rings. `paint` gives the colour for a ring and a direction, 0 being underneath. */
function rings(points: number, around: number, paint: (i: number, a: number) => V3, squash = 1): Parts {
  const p: Parts = { at: [], normal: [], color: [], facts: [], index: [] };
  for (let i = 0; i < points; i++) for (let k = 0; k <= around; k++) {
    const a = (k / around) * Math.PI * 2, x = Math.sin(a), y = Math.cos(a);
    p.at.push(x, y > 0.6 ? 0.6 + (y - 0.6) * squash : y, 0);
    p.normal.push(x, y, 0);
    p.color.push(...paint(i, Math.min(a, Math.PI * 2 - a)));
    p.facts.push(i, 0);
    if (i && k) { const q = i * (around + 1) + k, o = q - around - 1; p.index.push(o - 1, q - 1, o, o, q - 1, q); }
  }
  return p;
}
/** Puts a ball on a ring, in thicknesses of the tube. */
function ball(p: Parts, ring: number, at: V3, size: V3, color: V3, glows = 0, seg = 12) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), first = p.at.length / 3, q = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < q.count; i++) {
    p.at.push(at[0] + q.getX(i) * size[0], at[1] + q.getY(i) * size[1], at[2] + q.getZ(i) * size[2]);
    p.normal.push(n.getX(i) / size[0] * size[1], n.getY(i), n.getZ(i) / size[2] * size[1]);
    p.color.push(...color);
    p.facts.push(ring, glows);
  }
  for (const i of g.index!.array) p.index.push(first + i);
  g.dispose();
}
function shape(p: Parts): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', p.at, 3], ['normal', p.normal, 3], ['color', p.color, 3], ['facts', p.facts, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(p.index);
  return g;
}

/** Diamonds down the back, and pale plates below. */
function tailShape() {
  const back = rgb(SCALE), dark = rgb(DARK, 0.85), belly = rgb(PALE), plate = rgb(PALE, 0.78), edge = rgb(0xb9cc5a);
  return shape(rings(TAIL_POINTS, 26, (i, a) => {
    if (a < 0.85) return i % 2 ? plate : belly;
    const k = Math.abs(((i % 8) - 4) / 4), d = (Math.PI - a) / 1.5;
    return d < 0.75 - k * 0.75 ? dark : d < 1.02 - k * 0.8 ? edge : back;
  }, 0.55));
}
function snakeShape() {
  const back = rgb(0x5f9d57), stripe = rgb(0x2f6b4a), belly = rgb(0xe6dc92), last = SNAKE_POINTS - 1;
  const p = rings(SNAKE_POINTS, 10, (i, a) => (a < 0.9 ? belly : i % 3 === 2 ? stripe : back));
  // A head with eyes, a pale chin and a tongue. y is down.
  ball(p, last, [0, -0.1, 0.9], [1.45, 1.05, 1.9], back, 0, 14);
  ball(p, last, [0, 0.35, 1.1], [1.25, 0.75, 1.6], belly);
  for (const k of [-1, 1]) {
    ball(p, last, [k * 0.85, -0.75, 1.3], [0.52, 0.5, 0.5], rgb(0xffe04a), 1, 9);
    ball(p, last, [k * 1.05, -0.85, 1.6], [0.16, 0.36, 0.24], rgb(INK), 0, 7);
    ball(p, last, [k * 0.28, 0.25, 3.4], [0.09, 0.05, 0.5], rgb(0xe0364a), 0, 6);
  }
  ball(p, last, [0, 0.25, 2.9], [0.12, 0.06, 0.6], rgb(0xe0364a), 0, 6);
  return shape(p);
}

// --- What belongs to the show --------------------------------------------------------

/** The serving counter of a team, bent round the stage: `r` is how far out, and it lies towards +z from the middle. */
const pass = (color: number, r: number) => (s: Sculpt) => {
  const { half, d } = PASS, arc = (r0: number, r1: number, y: number, h: number, paint: Paint, wide = half) => s.lathe(0, 0, 0, [[r1, y], [r1, y + h], [r0, y + h], [r0, y]], paint, { seg: 14, arc: wide * 2, from: -wide });
  arc(r - d / 2 + 0.06, r + d / 2 - 0.06, 0, 0.86, color);
  arc(r - d / 2, r + d / 2, 0.86, 0.1, STEEL, half + 0.012);
  const round = (a: number, fn: () => void) => s.at(0, 0, 0, fn, { ry: a });
  for (const k of [-1, 1]) round(k * half, () => s.box(0, 0, r, 0.06, 0.9, d - 0.1, darker(color, 0.15), { bevel: 0.01 }));
  for (let i = 0; i < 7; i++) round(((i + 0.5) / 7 - 0.5) * 2 * half, () => s.box(0, 0.16, r + d / 2 - 0.05, 0.56, 0.54, 0.05, i % 2 ? C.white : lighter(color, 0.2), { bevel: 0.02 }));
  // Two poles with a striped awning, where the lamps hang that keep the food warm.
  for (const k of [-1, 1]) round(k * (half - 0.015), () => { s.cyl(0, 0.9, r - 0.38, 0.06, 0.05, 2.5, BRASS, { seg: 8 }); s.ball(0, 3.5, r - 0.38, 0.13, BRASS, { seg: 10 }); });
  for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10 - 0.5) * 2 * half; s.lathe(0, 0, 0, [[r + 0.42, 2.72], [r - 0.42, 3.36], [r - 0.62, 3.2]], i % 2 ? C.white : color, { seg: 2, arc: (half * 2) / 10, from: a - half / 10 }); s.lathe(0, 0, 0, [[r - 0.42, 3.34], [r + 0.42, 2.7]], i % 2 ? 0xd8d2c4 : darker(color, 0.25), { seg: 2, arc: (half * 2) / 10, from: a - half / 10 }); }
  for (let i = 0; i < 4; i++) round(((i + 0.5) / 4 - 0.5) * 1.8 * half, () => { s.tube([[0, 3.0, r - 0.05], [0, 2.35, r - 0.05]], 0.015, INK, { seg: 4 }); s.lathe(0, 2.12, r - 0.05, [[0.2, 0], [0.06, 0.24], [0, 0.26]], COPPER, { seg: 12 }); s.ball(0, 2.13, r - 0.05, 0.1, lit(0xffb45a, Glow.always), { seg: 8 }); });
  round(half * 0.82, () => { s.ball(0, 0.98, r + 0.3, [0.13, 0.11, 0.13], BRASS, { seg: 12 }); s.ball(0, 1.1, r + 0.3, 0.03, INK, { seg: 6 }); });
};
export const createPass = (color: string, r: number, clock: Clock) => solo('serving counter', pass(new THREE.Color(color).getHex(), r), 0, clock);

export const createGorgon = (clock: Clock) => ({
  body: solo('Gorgon Ramsay', body, 0, clock), head: solo('Gorgon Ramsay, head', head, 0, clock),
  arms: [solo('Gorgon Ramsay, right arm', arm(-1), 0, clock), solo('Gorgon Ramsay, left arm', arm(1), 0, clock)] as const,
  whisk: solo('Gorgon Ramsay, tail', whisk, 0, clock),
  tail: new BentTubes(1, clock, tailShape(), TAIL_POINTS, 'Gorgon Ramsay, tail'), snakes: new BentTubes(SNAKES, clock, snakeShape(), SNAKE_POINTS, 'Gorgon Ramsay, snakes'),
});
export const createDome = (r: number, clock: Clock) => solo('cloche', (s: Sculpt) => dome(s, r), 0, clock);
