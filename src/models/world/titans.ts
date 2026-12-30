import { CHASM, depthOf, FIRST, HIGH, LOW, PIT, ropeOver, WEDGE, BAY, type Tier } from '../../engine/sim/titansPit';
import { C, darker, Glow, lighter, lit, mix } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/** The Titans' Pit: the two stone titans, the rope between them, the stands cut from the rock, crags and braziers. */

const ORANGE = 0xf07a22, BLUE = 0x2f6fe0;
const STONE = 0x9ba69f, PALE = 0xb9bfb0, SHADE = 0x76827f, CRACK = 0x4d5a5a;
const ROCK = 0xc9b58f, ROCK_DARK = 0xa08c6c, ROCK_LIGHT = 0xdccba6;
const HEMP = 0xd9b878, HEMP_DARK = 0xb08d55;
const MOSS = [0x6f9a4c, 0x82ab55, 0x5b8747];

/** Runs `fn` with its y axis pointing from one point to another. */
function along(s: Sculpt, a: V3, b: V3, fn: (length: number) => void) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], length = Math.hypot(dx, dy, dz);
  s.at(a[0], a[1], a[2], () => fn(length), { ry: Math.atan2(dx, dz), rx: Math.acos(dy / length) });
}

/** An arm or a leg, stacked from drums of stone that don't quite line up any more. That shows how large it is. */
function limb(s: Sculpt, a: V3, b: V3, r0: number, r1: number, drums: number, seed: number) {
  const r = rng(seed);
  along(s, a, b, (length) => {
    for (let i = 0; i < drums; i++) {
      const k0 = i / drums, k1 = (i + 1) / drums, h = length / drums, at = (k: number) => r0 + (r1 - r0) * k + Math.sin(k * Math.PI) * (r0 + r1) * 0.05;
      const paint = mix(STONE, r() < 0.5 ? PALE : SHADE, r() * 0.42);
      s.at((r() - 0.5) * 0.22, i * h + 0.04, (r() - 0.5) * 0.22, () => s.cyl(0, 0, 0, at(k0), at(k1), h - 0.1, paint, { seg: 11, bevel: 0.24, shade: [0.84, 1.04] }), { ry: r() * 0.5 });
      if (s.mid) s.cyl(0, i * h - 0.12, 0, at(k0) * 0.93, at(k0) * 0.93, 0.3, CRACK, { seg: 9, bevel: 0 });
    }
  });
}

/** A crack that wanders over something at about this distance. */
function crack(s: Sculpt, points: readonly V3[], wide = 0.13) { if (s.mid) s.tube(points, points.map((_, i) => wide * (1 - (i / points.length) * 0.6)), CRACK, { seg: 4, caps: 'flat' }); }

/** Grass and moss that has settled on something: a few lumps, some of them creeping down over the edge. */
function moss(s: Sculpt, x: number, y: number, z: number, [w, h, d]: V3, seed: number) {
  const r = rng(seed * 5 + 1);
  s.blob(x, y - h * 0.6, z, [w * 0.72, h * 1.25, d * 0.72], MOSS[seed % 3], { seed, detail: 2, lumps: 0.24, shade: [0.72, 1.08] });
  for (let i = 0; i < (s.mid ? 6 : 3); i++) { const a = i * 1.05 + r(), k = 0.55 + r() * 0.4, low = r() * 1.6; s.blob(x + Math.sin(a) * w * k, y - h * (0.8 + low), z + Math.cos(a) * d * k, [w * (0.24 + r() * 0.16), h * (0.9 + low * 0.7), d * (0.24 + r() * 0.16)], MOSS[(seed + i) % 3], { seed: seed + i, detail: 1, lumps: 0.24, shade: [0.72, 1.08] }); }
}

/** Creepers that hang down from a point, with leaves on them. */
function vines(s: Sculpt, x: number, y: number, z: number, wide: number, long: number, seed: number) {
  const r = rng(seed), n = s.fine ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const px = x + (i / (n - 1) - 0.5) * wide, l = long * (0.5 + r() * 0.5);
    s.tube([[px, y, z], [px + (r() - 0.5) * 0.6, y - l * 0.5, z + 0.15], [px + (r() - 0.5), y - l, z]], [0.16, 0.12, 0.05], MOSS[2], { seg: 4, smooth: 6 });
    for (let k = 0; k < (s.mid ? 6 : 3); k++) { const t = k / (s.mid ? 6 : 3), w = 0.75 * (1 - t) + 0.25; s.blob(px + (r() - 0.5) * 0.5, y - l * t * 0.95, z + 0.1, [w, w * 0.9 + 0.2, w * 0.5], MOSS[(i + k) % 3], { seed: i + k, detail: 1, lumps: 0.25, shade: [0.75, 1.08] }); }
  }
}

/** A tree that has taken root somewhere up there. As tall as those down in the fields, so it shows how large the rest is. */
function tree(s: Sculpt, x: number, y: number, z: number, h: number, seed: number, lean = 0) {
  s.at(x, y, z, () => {
    s.tube([[0, -0.6, 0], [0.1, h * 0.35, 0.1], [0, h * 0.62, 0]], [0.32, 0.22, 0.14], C.bark, { seg: 6 });
    s.moving(Motion.sway, [0, 0, 0], () => {
      for (const [dx, dy, dz, r] of [[0, 0.74, 0, 0.32], [0.24, 0.58, 0.1, 0.22], [-0.23, 0.6, -0.08, 0.23]] as const) s.blob(dx * h, dy * h, dz * h, [r * h, r * h * 0.86, r * h], MOSS[(seed + Math.round(dx * 10)) & 1], { seed: seed + dx, detail: 2, lumps: 0.16, shade: [0.68, 1.12] });
    });
  }, { rz: lean });
}

/** All of it leans back from the ankles, further than anybody could who isn't holding on to something. */
function leaned(y: number) { return -0.17 * Math.max(0, y - 4); }

/** Where its eyes are, in its own frame, for the light that the view puts into them. */
export const TITAN_EYES: readonly V3[] = [[1.42, 40.7, -5.25], [-1.42, 40.7, -5.25]].map(([x, y, z]) => [x, y, z + leaned(y)]);

/**
 * A titan, 45 m tall, facing +z. It has dug in its heels and leans back on the rope, and that is how it turned to stone.
 * People walk in between its legs. Its rope goes on in `titan_rope`.
 */
function titan(s: Sculpt, team: number, who: 0 | 1) {
  const cloth = team, dark = darker(team, 0.28);
  s.both((side) => {
    const seed = who * 40 + (side > 0 ? 1 : 2);
    // Feet, with a rampart of earth that they have pushed up in front of them.
    s.box(9.6, -0.4, 2.4, 6.2, 3, 10.4, STONE, { bevel: 0.7, taper: [0.8, 0.86], shade: [0.7, 1] });
    for (let i = 0; i < 4; i++) s.box(7.5 + i * 1.42, -0.4, 8 - Math.abs(i - 1) * 0.34, 1.32, 1.9 - i * 0.12, 2.6, i % 2 ? PALE : STONE, { bevel: 0.45, shade: [0.72, 1.02] });
    s.box(9.6, 2.1, -0.4, 5.6, 1.6, 6, SHADE, { bevel: 0.6 });
    s.blob(9.6, 0, 10.1, [5, 1.5, 1.7], C.dirt, { seed, detail: 1, facet: true });
    for (let i = 0; i < 3; i++) s.blob(6.6 + i * 3, 0.2, 10.9 + (i % 2) * 0.7, [1.1, 0.9, 0.9], SHADE, { seed: seed + i, detail: 1, facet: true });
    // Legs, bent at the knee.
    limb(s, [9.6, 2.9, -0.2], [9.3, 13, 4.2], 3, 2.75, 4, seed + 3);
    limb(s, [9.2, 13.2, 4], [4.7, 20, -5.2], 3.1, 3.9, 5, seed + 5);
    s.ball(9.35, 13.4, 4.6, [3.3, 3.2, 3.2], STONE, { seg: 14, pow: 3.2, shade: [0.8, 1.05] });
    s.at(9.4, 13.6, 7.1, () => { s.box(0, 0, 0, 4.8, 5, 1.9, PALE, { centre: true, bevel: 0.7, taper: 0.76 }); s.box(0, -0.3, 0.7, 2.7, 2.8, 1.2, SHADE, { centre: true, bevel: 0.45, taper: 0.76 }); }, { rx: -0.2 });
    // A cloth tied round the shin.
    along(s, [9.55, 6.4, 1.6], [9.45, 9.2, 2.7], (l) => { s.cyl(0, 0, 0, 3.24, 3.2, l * 0.62, cloth, { seg: 14, bevel: 0.2 }); s.cyl(0, l * 0.2, 0, 3.3, 3.28, 0.5, C.cream, { seg: 14, bevel: 0.05 }); });
    // Shoulders, and arms that go straight to the rope.
    const hand: V3 = side > 0 ? [0.95, 27.5, 6.3] : [0.95, 27.9, 1.9], elbow: V3 = side > 0 ? [9.3, 25.6, -1.2] : [9.7, 25.8, -4.2];
    s.ball(9.7, 32.7, -10.6, [3.9, 3.7, 3.9], STONE, { seg: 14, pow: 2.7, shade: [0.78, 1.05] });
    s.at(10.3, 34.2, -10.6, () => { s.box(0, 0, 0, 6.6, 1.5, 7.6, PALE, { centre: true, bevel: 0.5, taper: 0.78 }); s.box(1.5, -1.6, 0, 4.6, 1.4, 7.2, SHADE, { centre: true, bevel: 0.5 }); }, { rz: -0.42 });
    limb(s, [9.9, 32, -10], elbow, 2.7, 2.35, 4, seed + 9);
    limb(s, elbow, hand, 2.4, 1.75, 5, seed + 11);
    s.ball(...elbow, 2.65, SHADE, { seg: 12, pow: 3 });
    // Armband.
    along(s, [9.85, 30.2, -8.3], elbow, (l) => { s.cyl(0, 0, 0, 2.86, 2.76, l * 0.3, cloth, { seg: 14, bevel: 0.15 }); });
    // A fist round the rope: the back of the hand, four fingers and a thumb.
    s.at(hand[0], hand[1], hand[2], () => {
      s.box(1, 0, 0, 1.7, 3, 3.6, STONE, { centre: true, bevel: 0.6 });
      for (let i = 0; i < 4; i++) { s.box(-0.5, 1.2, -1.35 + i * 0.9, 2.7, 1, 0.82, i % 2 ? PALE : STONE, { centre: true, bevel: 0.3 }); s.box(-1.7, 0, -1.35 + i * 0.9, 0.9, 2.3, 0.8, i % 2 ? STONE : PALE, { centre: true, bevel: 0.3 }); }
      s.box(-0.3, -1.3, 0.2, 2.6, 0.9, 1.3, PALE, { centre: true, bevel: 0.3 });
    });
  });

  // Hips, belly and chest lean back more and more.
  s.ball(0, 20.3, -5.8, [7.2, 4.2, 5], SHADE, { seg: 18, pow: 3, shade: [0.75, 1] });
  s.ball(0, 25.2, -7.9, [6.5, 4.6, 4.7], STONE, { seg: 18, pow: 2.7, shade: [0.8, 1.02] });
  s.at(0, 31.2, -10.6, () => {
    s.ball(0, 0, 0, [8.6, 5, 5.3], STONE, { seg: 20, pow: 3, shade: [0.8, 1.05] });
    // The plates of its chest, and muscles that a sculptor was proud of.
    s.both((k) => { s.box(3.7, -1.9, 4.6, 6.4, 5, 1.5, k > 0 ? PALE : mix(PALE, STONE, 0.4), { bevel: 0.6, taper: [0.92, 0.8] }); });
    if (s.mid) s.box(0, -3.4, 5.1, 0.34, 6.4, 0.7, CRACK, { bevel: 0.05 });
    // Slabs down its back, like the roof of a hall.
    for (let i = 0; i < 4; i++) s.box(0, 2.4 - i * 2.5, -4.8 + (i === 3 ? 0.4 : 0), 9.4 - i * 1.3, 2.2, 1.7, i % 2 ? PALE : SHADE, { centre: true, bevel: 0.5 });
  }, { rx: -0.42 });
  for (let i = 0; i < 3; i++) s.both(() => s.at(1.75, 27.6 - i * 1.95, -4 + i * 0.45, () => s.box(0, 0, 0, 3.1, 1.75, 1.3, i % 2 ? STONE : PALE, { centre: true, bevel: 0.45 }), { rx: -0.25 }));

  // The end of the rope goes round its waist, as for the last one in any team, and hangs down at the back.
  const rope = (points: V3[]) => { s.tube(points, 0.95, HEMP, { seg: 9, smooth: 26, caps: 'flat' }); if (s.mid) s.tube(points.map(([x, y, z]): V3 => [x, y + 0.62, z]), 0.45, HEMP_DARK, { seg: 5, smooth: 26 }); };
  rope([[0, 27.4, 8], [0, 27.6, 4], [-0.4, 27.3, 0.2], [-4.4, 25.2, -1.6], [-7.6, 23.4, -6.4], [-5.2, 22.4, -11.8], [0, 22, -13.2], [5.4, 22.2, -11.6], [7.7, 22.8, -7], [5.4, 22.8, -2.6], [0, 22.3, -1], [-5, 21.8, -2.2], [-7.9, 21, -7], [-6.6, 18.4, -11.4], [-6.2, 12.5, -12.4]]);
  s.at(-6.2, 11.2, -12.4, () => { s.ball(0, 0.6, 0, 1.45, HEMP_DARK, { seg: 10 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; s.tube([[Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], [Math.sin(a) * 1.3, -2.6, Math.cos(a) * 1.3]], [0.4, 0.2], HEMP, { seg: 5 }); } });

  // Cloths of its colour, front and back, high above whoever walks in.
  for (const [z, turn] of [[-1.6, 0], [-10.6, Math.PI]] as const) s.at(0, 21, z, () => {
    s.cloth(8, 6, (u, v) => [(u - 0.5) * (7.4 - v * 1), -v * 9.2 + Math.abs(u - 0.5) * v * 2.4, 0.5 + Math.sin(u * 12) * 0.3 * (0.3 + v) + v * 0.7], cloth, { back: dark, shade: [0.78, 1.04] });
    if (s.mid) { s.box(0, -2.6, 1.3, 3.2, 0.7, 0.16, C.cream, { centre: true, bevel: 0.03 }); for (const k of [-1, 1]) s.at(0, -4.3, 1.45, () => s.box(0, 0, 0, 0.7, 3.4, 0.16, C.cream, { centre: true, bevel: 0.03 }), { rz: k * 0.7 }); }
  }, { ry: turn });

  head(s, cloth, dark, who);

  // What has grown on it since.
  moss(s, 10.4, 36.1, -10.8, [3.2, 0.9, 3.4], 1 + who);
  moss(s, -10.6, 36, -10.4, [3, 0.8, 3.2], 2 + who);
  moss(s, who ? 9.3 : -9.3, 16.5, 4.4, [2.5, 0.7, 2.4], 3);
  moss(s, who ? -9.4 : 9.4, 3.9, -0.5, [2.9, 0.7, 3], 4);
  moss(s, 2, 36, -13.6, [4.4, 1.1, 2.2], 5);
  tree(s, who ? -11.6 : 11.8, 36.2, -11.4, 6.6, 3 + who, who ? 0.1 : -0.1);
  tree(s, who ? 9.2 : -8.8, 36.3, -12.6, 4.2, 6, who ? -0.16 : 0.12);
  tree(s, who ? 9.4 : -9.6, 16.4, 3.6, 3.4, 7);
  vines(s, 6.2, 25.6, 1.4, 4.4, 6.5, 11 + who);
  vines(s, -7.2, 25.4, -1.4, 3.4, 8, 13 + who);
  s.at(12.6, 33, -10.6, () => vines(s, 0, 0, 0, 5, 7.5, 15), { ry: Math.PI / 2 });
  s.at(-12.6, 33, -10.6, () => vines(s, 0, 0, 0, 5, 6, 16), { ry: -Math.PI / 2 });
  crack(s, [[3, 34.2, -4.4], [4.2, 32.4, -4.2], [3.6, 31.2, -4.5], [5.2, 29.4, -5.2]]);
  crack(s, [[-6.4, 33.6, -5.4], [-5.2, 31.8, -4.7], [-6.2, 30.4, -5.2]]);

  // Somebody lives in there. The doors are as high as any others.
  for (const side of [-1, 1]) s.at(side * 9.6, 0, -2.72, () => {
    s.box(0, 0, 0.12, 1.9, 2.6, 0.5, C.woodDark, { bevel: 0.08 });
    s.box(0, 0, -0.06, 1.2, 2.1, 0.5, cloth, { bevel: 0.05 });
    if (s.fine) s.ball(0.4, 1.05, -0.34, 0.07, C.brass, { seg: 6 });
    s.box(1.45, 2, -0.1, 0.26, 0.4, 0.26, lit(C.lampLight), { bevel: 0.05 });
    s.box(0, -0.05, -0.8, 2.2, 0.2, 1.1, C.stoneLight, { bevel: 0.05 });
  });
  for (const [x, y, z, ry] of [[12.35, 6, 0.6, Math.PI / 2], [12.2, 9.8, 2.6, Math.PI / 2], [-12.35, 6.2, 0.6, -Math.PI / 2], [-12.2, 10, 2.6, -Math.PI / 2]] as const) s.at(x, y, z, () => { s.box(0, 0, 0.1, 1.2, 1.5, 0.5, C.woodDark, { centre: true, bevel: 0.08 }); s.box(0, 0, 0.2, 0.86, 1.16, 0.5, lit(C.glass, Glow.window), { centre: true, bevel: 0.03 }); }, { ry });
  s.warp((x, y, z) => [x, y, z + leaned(y)]);
}

/** Teeth clenched, and a cloth tied round its forehead. */
function head(s: Sculpt, cloth: number, dark: number, who: 0 | 1) {
  s.tube([[0, 34, -11.6], [0, 37, -10.4]], [3.3, 2.7], SHADE, { seg: 12, caps: 'flat' });
  s.at(0, 39.8, -9, () => {
    s.ball(0, 0, 0, [3.75, 3.9, 3.8], STONE, { seg: 20, pow: 3.4, shade: [0.82, 1.05] });
    // Brow, cheeks, nose and ears.
    s.both((k) => {
      s.at(1.7, 1.25, 3.4, () => s.box(0, 0, 0, 3.2, 0.95, 1.5, PALE, { centre: true, bevel: 0.35 }), { rz: 0.3, ry: 0.12 });
      s.box(2.35, -1.4, 3, 2.3, 1.5, 1.6, PALE, { centre: true, bevel: 0.5 });
      s.box(4, -0.2, -0.2, 0.9, 2.2, 1.5, k > 0 ? STONE : SHADE, { centre: true, bevel: 0.35 });
      // The hollows that its eyes light up in.
      s.box(1.42, 0.35, 3.5, 1.7, 1.05, 0.42, 0x2c3637, { centre: true, bevel: 0.2 });
      // Paint on its cheeks.
      for (const dy of [0, -0.62]) s.at(2.4, -1.12 + dy, 3.84, () => s.box(0, 0, 0, 1.7, 0.34, 0.14, cloth, { centre: true, bevel: 0.04 }), { rz: 0.16 });
    });
    s.box(0, -1.5, 3.9, 1.35, 2.4, 1.5, PALE, { bevel: 0.35, taper: [0.6, 0.5] });
    // The mouth: two rows of teeth.
    s.box(0, -2.5, 3.5, 4, 1.35, 0.7, 0x2c3637, { centre: true, bevel: 0.2 });
    for (let i = 0; i < 6; i++) for (const y of [-2.2, -2.82]) s.box(-1.55 + i * 0.62, y, 3.76, 0.54, 0.56, 0.5, i % 2 ? 0xe6e4d4 : 0xd8d7c8, { centre: true, bevel: 0.1 });
    s.box(0, -3.9, 2.5, 5.2, 1.5, 3, STONE, { centre: true, bevel: 0.5 });
    // Headband, with a knot and two ends that fly.
    s.at(0, 1.95, 0, () => s.ball(0, 0, 0, [3.98, 0.72, 4.02], cloth, { seg: 22, pow: 3.4 }));
    s.at(0, 1.9, -4, () => {
      s.ball(0, 0, 0, [0.9, 0.8, 0.6], dark, { seg: 8 });
      s.both(() => s.moving(Motion.flag, [0.3, 0, -0.3], () => s.cloth(6, 2, (u, v) => [0.3 + u * 2.6, -u * 2.9 + (v - 0.5) * (0.9 + u * 0.6), -0.4 - u * 2.2], cloth, { back: dark })));
    });
    if (who === 0) {
      // The one in the north has a beard of slabs and two horns, one of them broken off.
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.36; s.at(Math.sin(a) * 3.5, -3.1, Math.cos(a) * 3.1, () => s.box(0, -3.2 + Math.abs(i - 3) * 0.55, 0, 1.45, 4 - Math.abs(i - 3) * 0.55, 1.1, i % 2 ? SHADE : PALE, { bevel: 0.35, taper: [1.35, 1.2] }), { ry: a, rx: 0.12 }); }
      s.tube([[3, 2.7, 0], [5, 4, 0.2], [6.2, 6, 1]], [1.25, 0.95, 0.2], PALE, { seg: 10, smooth: 10 });
      s.tube([[-3, 2.7, 0], [-4.6, 3.7, 0.2]], [1.25, 1.05], PALE, { seg: 10, caps: 'flat' });
      moss(s, 0, 3.9, -0.6, [2.7, 0.7, 2.6], 8);
    } else {
      // The one in the south has a knot of hair and a moustache.
      s.both(() => s.tube([[0.2, -1.75, 4.6], [1.9, -2, 4.6], [3.4, -2.9, 3.7], [4.1, -2.4, 3.1]], [0.62, 0.66, 0.42, 0.12], SHADE, { seg: 8, smooth: 9 }));
      s.ball(0, 3.6, -0.4, [3.2, 0.9, 3.1], SHADE, { seg: 16, pow: 2.6 });
      s.cyl(0, 4.1, -0.8, 1.05, 0.8, 0.9, cloth, { seg: 10 });
      s.ball(0, 5.9, -0.9, [1.75, 1.35, 1.75], SHADE, { seg: 12 });
      moss(s, 1.4, 4.3, 0.8, [1.6, 0.5, 1.4], 9);
      s.box(1, -5.4, 3, 2.2, 1.6, 1.8, PALE, { centre: true, bevel: 0.5 });
      s.box(-1, -5.4, 3, 2.2, 1.6, 1.8, PALE, { centre: true, bevel: 0.5 });
    }
  }, { rx: 0.16 });
}

export const titanOrange = (s: Sculpt) => titan(s, ORANGE, 0);
export const titanBlue = (s: Sculpt) => titan(s, BLUE, 1);

/** The rope from one titan's hands to the other's, high over the pit, with pennants in both colours and lanterns. It lies along z, and orange is at -z. */
export function titanRope(s: Sculpt) {
  const end = PIT.hands + 0.3, turns = 17, steps = s.fine ? 150 : s.mid ? 90 : 34;
  for (let k = 0; k < 3; k++) {
    const points: V3[] = [];
    for (let i = 0; i <= steps; i++) { const u = i / steps, z = (u * 2 - 1) * end, a = u * turns * Math.PI * 2 + (k * Math.PI * 2) / 3; points.push([Math.cos(a) * 0.5, ropeOver(z) + Math.sin(a) * 0.5, z]); }
    s.tube(points, 0.56, k ? (k === 1 ? HEMP : mix(HEMP, HEMP_DARK, 0.45)) : lighter(HEMP, 0.15), { seg: 6, caps: 'flat' });
  }
  for (let z = -45; z <= 45; z += 3) {
    if (Math.abs(z) < 9) continue;
    const y = ropeOver(z) - 0.85, color = z < 0 ? ORANGE : BLUE;
    if (Math.abs(z) % 15 === 0) {
      s.cyl(0, y - 1.5, z, 0.05, 0.05, 1.6, C.ink, { seg: 5 });
      s.cyl(0, y - 3.3, z, 0.62, 0.85, 1.7, lit(C.lampLight), { seg: 8 });
      s.cyl(0, y - 1.65, z, 1.1, 0.3, 0.6, C.ink, { seg: 8 });
      s.cyl(0, y - 3.5, z, 0.75, 0.75, 0.25, C.ink, { seg: 8 });
    } else s.moving(Motion.flag, [0, y, z], () => s.sheet([0, y + 0.3, z - 1.15], [0, y + 0.3, z + 1.15], [0, y - 2.6, z + 0.08], [0, y - 2.6, z - 0.08], Math.round(z / 3) % 2 ? color : C.cream));
  }
}

// --- The stands ------------------------------------------------------------------

/** The rows as they are seen from the side: distance from the front wall, and height. */
function profile(t: Tier): V2[] {
  const points: V2[] = [[0, 0], [0, t.y + 0.75], [0.4, t.y + 0.75], [0.4, t.y]];
  for (let i = 1; i < t.rows; i++) { const x = FIRST + i * t.deep - t.deep * 0.45; points.push([x, t.y + (i - 1) * t.rise], [x, t.y + i * t.rise]); }
  const back = depthOf(t) - 1.5, y = t.y + (t.rows - 1) * t.rise;
  points.push([back, y], [back, t.top - 1.4], [depthOf(t), t.top - 1.4], [depthOf(t), 0]);
  return points;
}

/** What stands in front of the rock behind the last row, for `wide` metres. x is across the piece, and z = 0 the face of the rock. */
function behind(s: Sculpt, t: Tier, wide: number, seed: number) {
  const r = rng(seed), y = t.y + (t.rows - 1) * t.rise, high = t === HIGH;
  if (high) for (const k of [-0.25, 0.25]) {
    // Ways out into the mountain, with a lamp at each.
    const arc = (w: number, h: number): V2[] => { const p: V2[] = [[-w, 0], [w, 0]]; for (let i = 0; i <= 8; i++) p.push([Math.cos((i / 8) * Math.PI) * w, h + Math.sin((i / 8) * Math.PI) * w]); return p; };
    s.slab(k * wide, y, 0.05, arc(1.25, 2.1), 0.5, ROCK_LIGHT, { bevel: 0.08 });
    s.slab(k * wide, y, 0.12, arc(0.9, 1.9), 0.5, 0x3a2f2a, { bevel: 0.03 });
    s.box(k * wide, y + 1.5, 0.42, 0.34, 0.5, 0.34, lit(C.lampLight), { bevel: 0.06 });
  } else s.at(-wide * 0.5 + 0.5, t.top - 1.4, -0.7, () => {
    // Lamps along the low side, on posts of stone.
    s.box(0, 0, 0, 0.9, 1.4, 0.9, ROCK_LIGHT, { bevel: 0.1 });
    s.box(0, 1.4, 0, 0.5, 0.7, 0.5, lit(C.lampLight), { bevel: 0.08 });
    s.box(0, 2.1, 0, 0.9, 0.22, 0.9, C.ink, { bevel: 0.08, taper: 0.5 });
  });
  // The top of the rock was never finished.
  const n = high ? 5 : 3;
  for (let i = 0; i < n; i++) s.blob((-0.5 + (i + 0.5) / n) * wide, t.top - 1.5 + r() * 0.5, -0.85 - r() * 0.4, [wide / n * (0.62 + r() * 0.2), high ? 1.2 + r() * 1.5 : 0.5 + r() * 0.35, 1.3], i % 2 ? ROCK : ROCK_DARK, { seed: seed + i, detail: 1, facet: true, lumps: 0.2 });
  if (s.mid && !high) for (let i = 0; i < 2; i++) s.blob((r() - 0.3) * wide * 0.8, t.top - 1.2, -0.5, [0.8, 0.5, 0.6], MOSS[i], { seed: i, detail: 1 });
}

const face = (t: Tier) => depthOf(t) / 2;

/** Eight metres of the stands, facing +z, with steps to go up by. */
function bay(s: Sculpt, t: Tier, v: number) {
  s.at(0, 0, face(t), () => s.slab(0, 0, 0, profile(t), BAY, ROCK, { bevel: 0 }), { ry: Math.PI / 2 });
  s.at(0, 0, face(t) - depthOf(t) + 1.5, () => behind(s, t, BAY, v * 9 + 1));
  if (!s.mid) return;
  // Seats of paler stone, worn by all who have sat there.
  for (let i = 1; i < t.rows; i++) { const z = face(t) - (FIRST + i * t.deep - t.deep * 0.45); s.box(0.5, t.y + i * t.rise - 0.1, z - 0.18, BAY - 1.3, 0.14, 0.42, i % 2 ? ROCK_LIGHT : lighter(ROCK, 0.1), { bevel: 0.03 }); }
  if (s.fine) for (let i = 0; i < t.rows * 2 - 1; i++) s.box(-BAY / 2 + 0.55, t.y + (i / 2) * t.rise - 0.05, face(t) - FIRST - (i / 2) * t.deep + 0.1, 1, 0.12, 0.5, ROCK_DARK, { bevel: 0.03 });
  front(s, t, [-BAY / 2, BAY / 2].map((x) => [x, 0, face(t)]), v);
}

/** A rope carved all along the top of the front wall. */
function front(s: Sculpt, t: Tier, points: readonly number[][], v: number) {
  s.tube(points.map(([x, , z]): V3 => [x, t.y + 0.72, z - 0.18]), 0.3, ROCK_LIGHT, { seg: 7, caps: 'flat' });
  if (!s.fine) return;
  const [a, b] = [points[0], points[points.length - 1]], n = 13, r = rng(v + 3);
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, x = a[0] + (b[0] - a[0]) * k, z = a[2] + (b[2] - a[2]) * k + (points.length > 2 ? -4 * (k - k * k) * (points[0][2] - points[Math.floor(points.length / 2)][2]) : 0); s.at(x, t.y + 0.72, z - 0.16, () => s.box(0, 0, 0, 0.09, 0.66, 0.66, ROCK_DARK, { centre: true, bevel: 0.03 }), { rz: 0.5 }); }
  for (let i = 0; i < 3; i++) s.box(a[0] + (b[0] - a[0]) * r(), 0.2 + r() * (t.y - 0.6), Math.min(a[2], b[2]) - 0.02, 0.9 + r(), 0.5, 0.1, i % 2 ? ROCK_LIGHT : ROCK_DARK, { bevel: 0.03 });
}

/** A piece for the bends. Its middle is at the origin, and it faces +z, where the point is that it goes round. */
function wedge(s: Sculpt, t: Tier, v: number) {
  const out = PIT.half + face(t), from = Math.PI - WEDGE / 2, shape = profile(t);
  s.lathe(0, 0, out, shape.map(([x, y]): V2 => [PIT.half + x, y]).reverse(), ROCK, { seg: 5, arc: WEDGE, from });
  // The ends, which show where the stands stop.
  for (const k of [-0.5, 0.5]) s.at(Math.sin(k * WEDGE) * -PIT.half, 0, out - Math.cos(k * WEDGE) * PIT.half, () => s.slab(0, 0, 0, shape, 0.16, ROCK_DARK, { bevel: 0 }), { ry: Math.PI / 2 + k * WEDGE });
  s.at(0, 0, out - (PIT.half + depthOf(t) - 1.5), () => behind(s, t, (PIT.half + depthOf(t) - 1.5) * WEDGE * 0.98, v * 9 + 5));
  if (!s.mid) return;
  for (let i = 1; i < t.rows; i++) { const x = PIT.half + FIRST + i * t.deep - t.deep * 0.45; s.lathe(0, t.y + i * t.rise - 0.1, out, [[x + 0.39, 0], [x + 0.39, 0.14], [x - 0.03, 0.14], [x - 0.03, 0]], i % 2 ? ROCK_LIGHT : lighter(ROCK, 0.1), { seg: 5, arc: WEDGE * 0.88, from: from + WEDGE * 0.06 }); }
  front(s, t, [-0.5, -0.25, 0, 0.25, 0.5].map((k) => [Math.sin(k * WEDGE) * PIT.half, 0, out - Math.cos(k * WEDGE) * PIT.half]), v);
}

export const standHigh = (s: Sculpt, v: number) => bay(s, HIGH, v);
export const standLow = (s: Sculpt, v: number) => bay(s, LOW, v);
export const standHighBend = (s: Sculpt, v: number) => wedge(s, HIGH, v);
export const standLowBend = (s: Sculpt, v: number) => wedge(s, LOW, v);

/** A tooth of rock that was left standing when the pit was cut. */
export function crag(s: Sculpt, v: number) {
  const r = rng(v * 13 + 2);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + r(), d = i ? 1.5 + r() * 1.3 : 0, h = i ? 4 + r() * 4.5 : 11;
    s.at(Math.sin(a) * d, 0, Math.cos(a) * d, () => s.blob(0, h * 0.36, 0, [2.1 + r() * 0.5, h * 0.62, 1.9 + r() * 0.5], [ROCK, ROCK_DARK, mix(ROCK, STONE, 0.5)][i % 3], { seed: v * 7 + i, detail: 1, facet: true, lumps: 0.2, shade: [0.72, 1.06] }), { rz: (r() - 0.5) * 0.24, rx: (r() - 0.5) * 0.24 });
  }
  moss(s, 0.4, 9.6 - (v % 2), 0.2, [1.3, 0.5, 1.2], v);
  if (v % 2) tree(s, 1.9, 5.8, 1, 3.2, v, -0.2);
}

/** A bowl of fire on a pillar, taller than a house door by half. */
export function brazier(s: Sculpt) {
  s.box(0, 0, 0, 2.1, 0.5, 2.1, ROCK_DARK, { bevel: 0.12 });
  s.box(0, 0.5, 0, 1.4, 3, 1.4, ROCK, { bevel: 0.16, taper: 0.8, shade: [0.8, 1.04] });
  s.lathe(0, 3.4, 0, [[0.4, 0], [1.2, 0.3], [1.5, 0.95], [1.28, 0.95], [1, 0.6], [0, 0.55]], C.steelDark, { seg: 14 });
  for (let i = 0; i < 5; i++) { const a = i * 1.26, d = i ? 0.5 : 0; s.tube([[Math.sin(a) * d, 4, Math.cos(a) * d], [Math.sin(a) * d * 1.2, 4.7 + (i ? 0 : 0.5), Math.cos(a) * d * 1.2], [Math.sin(a + 0.5) * d * 0.7, 5.3 + (i % 3) * 0.16 + (i ? 0 : 0.8), Math.cos(a + 0.5) * d * 0.7]], [0.4, 0.34, 0.02], { c: i % 2 ? 0xffb23a : 0xff7a2a, glow: Glow.always }, { seg: 6, smooth: 6 }); }
}

/** The edge of the chasm: a place on it, and the way out from there, for `u` from 0 to 1 all the way round. Its x is across the floor and its z along the rope. */
function brim(u: number): { x: number; z: number; nx: number; nz: number } {
  const w = CHASM.wide - CHASM.round, h = CHASM.half - CHASM.round, bend = (CHASM.round * Math.PI) / 2;
  let d = u * (4 * (w + h) + 4 * bend);
  // A straight side, a corner, and so on.
  for (const [cx, cz, a, s0] of [[w, h, 0, w], [w, -h, 1, h], [-w, -h, 2, w], [-w, h, 3, h]] as const) {
    const from = (a * Math.PI) / 2, nx = Math.sin(from), nz = Math.cos(from), tx = Math.cos(from), tz = -Math.sin(from);
    if (d <= 2 * s0) return { x: nx * CHASM.round + cx * Math.abs(nx) + tx * (d - s0), z: nz * CHASM.round + cz * Math.abs(nz) + tz * (d - s0), nx, nz };
    d -= 2 * s0;
    if (d <= bend) { const t = from + d / CHASM.round, x = Math.sin(t), z = Math.cos(t); return { x: cx + x * CHASM.round, z: cz + z * CHASM.round, nx: x, nz: z }; }
    d -= bend;
  }
  return brim(0);
}

/**
 * The chasm across the floor that the losers go into, nine metres deep. The sides are layers of broken rock, darker the further down. The ground itself
 * has a hole there (view/terrain.ts), and the slabs round the edge lie over the seam. A third titan lies down there. It lost.
 */
export function chasm(s: Sculpt) {
  const r = rng(77), n = s.fine ? 88 : s.mid ? 52 : 28, layers = s.fine ? 7 : s.mid ? 5 : 3, deep = CHASM.deep + 0.05;
  const jag = Array.from({ length: n }, () => Array.from({ length: layers + 1 }, () => r()));
  const strata = [ROCK_LIGHT, ROCK, ROCK_DARK, mix(ROCK, 0xb06a48, 0.45), ROCK_DARK, mix(ROCK_DARK, SHADE, 0.6), SHADE];
  /** How far in a layer sticks out at its top. A little less at its bottom, so that snow only lies on the ledges. */
  const sticks = (i: number, k: number) => (k ? 0.05 + (k / layers) * 1.25 + (k % 2 ? 0 : 0.2) + jag[i][k] * 0.45 : -0.25);
  const wall = (n0: number, k: number, below: boolean): V3 => {
    const i = n0 % n, q = brim(i / n), m = below ? k + 1 : k, inwards = sticks(i, k) - (below ? 0.12 * jag[i][m] : 0);
    return [q.x - q.nx * inwards, m === 0 ? 0 : (-deep * m) / layers + (m === layers ? -0.3 : (jag[i][m] - 0.5) * 0.7), q.z - q.nz * inwards];
  };
  for (let k = 0; k < layers; k++) for (let i = 0; i < n; i++) {
    const tone = darker(strata[Math.floor((k / layers) * strata.length)], 0.05 + 0.4 * (k / layers) + jag[i][k] * 0.14);
    s.sheet(wall(i, k, false), wall(i + 1, k, false), wall(i + 1, k, true), wall(i, k, true), tone, { oneSided: true });
    if (k < layers - 1) s.sheet(wall(i, k, true), wall(i + 1, k, true), wall(i + 1, k + 1, false), wall(i, k + 1, false), tone);
  }
  // The bottom is mud, in lumps.
  const nx = s.fine ? 22 : 10, nz = s.fine ? 10 : 5, bed = Array.from({ length: nx + 1 }, () => Array.from({ length: nz + 1 }, () => r()));
  const mud = (i: number, j: number): V3 => [(i / nx - 0.5) * 2 * CHASM.wide, -deep - 0.04 + (bed[i][j] - 0.7) * 0.22, (j / nz - 0.5) * 2 * CHASM.half];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) s.sheet(mud(i, j), mud(i, j + 1), mud(i + 1, j + 1), mud(i + 1, j), mix(0x6b4a2c, 0x4c3420, bed[i][j]), { oneSided: true });
  // A solid ring round the edge, and on it slabs that were laid by somebody with more strength than patience.
  for (let i = 0; i < n; i++) {
    const a = brim(i / n), b = brim((i + 1) / n), o = 1.72;
    s.sheet([b.x + b.nx * 0.25, -0.02, b.z + b.nz * 0.25], [a.x + a.nx * 0.25, -0.02, a.z + a.nz * 0.25], [a.x + a.nx * o, -0.02, a.z + a.nz * o], [b.x + b.nx * o, -0.02, b.z + b.nz * o], ROCK_DARK, { oneSided: true });
  }
  const stones = s.mid ? 62 : 30;
  for (let i = 0; i < stones; i++) {
    const q = brim((i + 0.5) / stones), wide = (s.mid ? 1.38 : 2.9) - r() * 0.12, out = 1.5 + r() * 0.5, over = r() * 0.3;
    s.at(q.x + q.nx * (out / 2 - over), -0.4, q.z + q.nz * (out / 2 - over), () => s.box(0, 0, 0, wide, 0.41 + r() * 0.05, out, mix(ROCK, r() < 0.5 ? ROCK_LIGHT : STONE, r() * 0.6), { bevel: 0.07, shade: [0.72, 1.04] }), { ry: Math.atan2(q.nx, q.nz) + (r() - 0.5) * 0.05 });
  }
  // The third titan: its head, grey and without a cloth in any colour, and one hand that nearly made it.
  s.at(11.2, -7.2, 1.6, () => s.at(0, -39.8, 9, () => head(s, 0x8d8a80, 0x6d6a62, 0)), { ry: -Math.PI / 2 - 0.35, rx: -0.75 });
  s.at(14.3, -8.9, -5, () => {
    limb(s, [0, 0, 0], [0, 4.4, 0], 1.5, 1.2, 3, 91);
    s.box(0, 4.3, 0, 3, 2.6, 1.6, STONE, { bevel: 0.45 });
    for (let i = 0; i < 4; i++) s.at(-1.15 + i * 0.77, 6.7, 0, () => { s.box(0, 0, 0, 0.68, 1.3, 0.9, i % 2 ? PALE : STONE, { bevel: 0.2 }); s.at(0, 1.2, 0, () => s.box(0, 0, 0, 0.62, 1.1 - Math.abs(i - 1.4) * 0.16, 0.8, i % 2 ? STONE : PALE, { bevel: 0.2 }), { rx: 0.55 + i * 0.1 }); }, { rz: (1.5 - i) * 0.07 });
    s.at(1.6, 4.9, 0, () => s.box(0, 0, 0, 0.8, 1.9, 0.9, PALE, { bevel: 0.25 }), { rz: -0.7 });
  }, { ry: -Math.PI / 2, rz: 0.12 });
  // Boulders that came down with others before. They lie close to the walls, where nobody lands.
  for (let i = 0; i < (s.mid ? 16 : 7); i++) { const q = brim(r()), w = 0.4 + r() * 0.8, k = 0.9 + w * 0.3; s.blob(q.x - q.nx * k, -deep + w * 0.2, q.z - q.nz * k, [w, w * 0.8, w], [ROCK_DARK, SHADE, STONE][i % 3], { seed: i, detail: 1, facet: true, shade: [0.6, 0.95] }); }
  // Fires on the walls, so that it is never dark down there.
  for (const u of [0.035, 0.12, 0.2, 0.3, 0.38, 0.47, 0.535, 0.62, 0.7, 0.8, 0.88, 0.97]) {
    const q = brim(u);
    s.at(q.x - q.nx * 1.1, -5.4, q.z - q.nz * 1.1, () => {
      s.tube([[0, 0, 0.9], [0, 0.1, 0.1], [0, 0.6, -0.15]], 0.09, C.steelDark, { seg: 5 });
      s.lathe(0, 0.55, -0.15, [[0.1, 0], [0.42, 0.3], [0.36, 0.36], [0, 0.3]], C.steelDark, { seg: 8 });
      for (let i = 0; i < 3; i++) { const a = i * 2.1; s.tube([[Math.sin(a) * 0.14, 0.8, -0.15 + Math.cos(a) * 0.14], [Math.sin(a) * 0.2, 1.15, -0.15 + Math.cos(a) * 0.2], [Math.sin(a + 0.6) * 0.06, 1.6 + i * 0.12, -0.15]], [0.2, 0.16, 0.01], { c: i ? 0xffb23a : 0xff7a2a, glow: Glow.always }, { seg: 5, smooth: 4 }); }
    }, { ry: Math.atan2(q.nx, q.nz) });
  }
  // Creepers hang down over the edge where nobody pulls: at the two ends.
  for (const side of [-1, 1]) for (const z of [-3.4, 0.6, 3.6]) s.at(side * (CHASM.wide - 0.35), 0.05, z, () => { moss(s, 0, 0.1, 0.3, [0.9, 0.25, 0.8], 3 + side); vines(s, 0, 0, -0.35, 2, 3 + r() * 3, 21 + z); }, { ry: side * (Math.PI / 2) });
}
