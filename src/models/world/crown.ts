import { ASIDE, FLOOR, HANGS, MAST } from '../../engine/lift/line';
import { CROWN, ROWS, STAND_ARC, STEPS } from '../../engine/sim/crown';
import { C, Glow, lit, metal, mix, primary, type Paint, type PaintSpec } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/** The Frozen Crown: the ring of ice spires round the crater lake, the palace, the waterfall, the stands, and the cable car up to it. */

/** From the heart of the ice to where the light goes through it. */
const DEEP = 0x1f6fb4, BLUE = 0x4fa9dc, PALE = 0xa6dbf2, FROST = 0xe4f5fd, SNOW = 0xf6fafd;
const SLATE = 0x8595a6, SLATE_DARK = 0x6c7d90;
const GOLD = metal(0xf0bd45, 0.7);
/** Gold that the lamps shine on at night. */
const gilt = (c: number): PaintSpec => ({ c, glow: Glow.ice, shine: 0.9 });

/** Ice: polished, and with a light inside it at night. */
const ice = (c: number, shine = 0.75): PaintSpec => ({ c, glow: Glow.ice, shine });
/** How light each side of a crystal is. Neighbours differ, which makes the edges show. */
const SIDES = [1, 0.8, 0.93, 0.7, 0.88, 0.76, 0.97, 0.82];
const shaded = (c: number, k: number) => mix(0x123a68, c, k);

interface Ring { r: number; y: number; x?: number; z?: number; c: number }

/** A column with flat sides through rings of corners, one paint from each ring to the next. */
function faceted(s: Sculpt, sides: number, rings: readonly Ring[], o: { turn?: number; paint?: (c: number) => Paint; seed?: number } = {}) {
  const n = s.lod === 2 ? Math.max(4, sides - 2) : sides, { turn = 0, paint = ice, seed = 0 } = o;
  const at = (q: Ring, k: number): V3 => { const a = turn + (k / n) * Math.PI * 2; return [(q.x ?? 0) + Math.sin(a) * q.r, q.y, (q.z ?? 0) + Math.cos(a) * q.r]; };
  for (let k = 0; k < n; k++) for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1], b = rings[i];
    s.sheet(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), paint(shaded(b.c, SIDES[(k * 3 + Math.abs(Math.round(seed * 5))) % 8])), { oneSided: true, shade: i === 1 ? [0.72, 1] : undefined });
  }
}

/** One crystal of ice, dark blue at the foot and white at the tip. `lean` moves the tip. */
function crystal(s: Sculpt, x: number, y: number, z: number, r: number, h: number, lean: V2 = [0, 0], seed = 0) {
  const at = (k: number) => ({ x: x + lean[0] * k, z: z + lean[1] * k, y: y + h * k });
  // Big ones get more steps from dark to light.
  const steps = !s.mid ? 3 : h > 12 ? 7 : 4, rings: Ring[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = (i / steps) * 0.78, c = k < 0.42 ? mix(DEEP, BLUE, k / 0.42) : mix(BLUE, PALE, (k - 0.42) / 0.36);
    rings.push({ r: r * (0.86 + 0.14 * Math.sin(Math.min(1, k * 5) * 1.57) - 0.3 * k), ...at(k), c });
  }
  rings.push({ r: 0, ...at(1), c: SNOW });
  faceted(s, 6, rings, { turn: seed * 1.7, seed });
}

/** A heap of snow. */
const drift = (s: Sculpt, x: number, y: number, z: number, r: V3, seed = 1) => s.blob(x, y, z, r, SNOW, { lumps: 0.1, seed, detail: 2, shade: [0.86, 1] });

/** A ring of smaller crystals round something, all of them leaning away from it. */
function shards(s: Sculpt, n: number, r: number, h: number, seed: number, from = 0, to = Math.PI * 2) {
  const q = rng(seed), some = s.mid ? n : Math.ceil(n / 2);
  for (let i = 0; i < some; i++) {
    const a = from + ((i + q() * 0.7) / some) * (to - from), k = 0.55 + q() * 0.75, d = r * (0.9 + q() * 0.25);
    crystal(s, Math.sin(a) * d, -0.4, Math.cos(a) * d, 0.17 * h * k * (0.8 + q() * 0.5), h * k, [Math.sin(a) * h * 0.34 * k, Math.cos(a) * h * 0.34 * k], i + seed);
  }
}

// --- The crown itself -------------------------------------------------------

/** One point of the crown: a bundle of giant crystals that leans away from the lake, which is in front of it. */
export function iceSpire(s: Sculpt, variant: number) {
  const plans: [x: number, z: number, r: number, h: number, lean: V2][][] = [
    [[0, -0.6, 4.1, 42, [0.6, -6]], [-4.6, 0.6, 2.9, 27, [-3.6, -3]], [4.2, 1, 2.6, 23, [3.2, -2]], [1.8, 3.4, 1.7, 13, [1.2, 1.2]], [-2, 3.6, 1.5, 10, [-1, 1.5]]],
    [[0.4, 0, 3.6, 34, [1.6, -4.6]], [-3.9, 0.4, 2.7, 25, [-3.4, -3]], [4, -1, 2.4, 19, [3.6, -1.6]], [-1.4, 3.4, 1.7, 12, [-0.8, 1.4]], [2.2, 3.2, 1.3, 8, [1, 1.4]]],
    [[-1.6, -0.4, 3.7, 38, [-2.6, -5]], [3, 0, 3.1, 31, [3, -4]], [-5, 1.4, 1.9, 15, [-2.8, 0]], [0.8, 3.6, 1.6, 11, [0.2, 1.8]], [5.6, 1.8, 1.4, 9, [2, 0.8]]],
  ];
  plans[variant].forEach(([x, z, r, h, lean], i) => crystal(s, x, -1.5, z, r, h + 1.5, lean, i * 3 + variant));
  shards(s, 9, 5.4, 4.2, 31 + variant, -1.9, 1.9);
  for (const [x, z, r] of [[-3.6, 4.6, 2.6], [3.4, 4.7, 2.9], [0, 5.4, 2.4], [-6.6, 1, 2.6], [6.8, 0.6, 2.4]] as const) if (s.mid || r > 2.5) drift(s, x, -0.2, z, [r, r * 0.42, r * 0.8], x);
}

/** A low clump of crystals, knee high to twice as tall as a person. */
export function iceShards(s: Sculpt, variant: number) {
  const q = rng(variant * 7 + 3);
  crystal(s, 0, -0.3, 0, 0.62, 3.6, [0.3, -0.4], variant);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + variant, h = 1.2 + q() * 1.4; crystal(s, Math.sin(a) * 0.75, -0.3, Math.cos(a) * 0.75, 0.24 + q() * 0.14, h, [Math.sin(a) * h * 0.36, Math.cos(a) * h * 0.36], i); }
  drift(s, 0, -0.05, 0.3, [1.25, 0.34, 1.05], variant + 2);
}

// --- The palace -------------------------------------------------------------

/** What comes through the windows: blue from inside the ice, or candles. */
const INSIDE = lit(0x4fb4f2, Glow.lamp), CANDLES: Paint = { c: 0x3d7fb0, glow: Glow.window };

/** A pointed window or doorway in a wall that faces +z. */
function lancet(s: Sculpt, x: number, y: number, z: number, w: number, h: number, paint: Paint, frame = true) {
  const outline = (k: number): V2[] => [[-w / 2 - k, -k * 0.4], [w / 2 + k, -k * 0.4], [w / 2 + k, h * 0.62], [w * 0.3 + k * 0.6, h * 0.84], [0, h + k * 1.6], [-w * 0.3 - k * 0.6, h * 0.84], [-w / 2 - k, h * 0.62]];
  if (frame && s.mid) s.slab(x, y, z, outline(Math.max(0.12, w * 0.12)), 0.34, SNOW, { bevel: 0.05 });
  s.slab(x, y, z + (frame ? 0.07 : 0), outline(0), 0.36, paint, { bevel: 0.03 });
  if (frame && s.fine) { s.box(x, y, z + 0.27, w * 0.06, h * 0.92, 0.07, FROST, { bevel: 0.01 }); s.box(x, y + h * 0.56, z + 0.27, w, w * 0.06, 0.07, FROST, { bevel: 0.01 }); }
}

/** A star of six arms, like a flake of snow, on a wall that faces +z. */
function flake(s: Sculpt, x: number, y: number, z: number, r: number, paint: Paint) {
  for (let k = 0; k < 6; k++) s.at(x, y, z, () => {
    s.box(0, 0, 0, r * 0.13, r, 0.16, paint, { bevel: 0.02 });
    if (s.mid) for (const side of [-1, 1]) for (const [up, long] of [[0.42, 0.36], [0.68, 0.24]]) s.at(0, r * up, 0, () => s.box(0, 0, 0, r * 0.1, r * long, 0.14, paint, { bevel: 0.02 }), { rz: side * 1 });
  }, { rz: (k / 6) * Math.PI * 2 });
}

/** A round tower with a crown for a parapet and a roof like a crystal. */
function tower(s: Sculpt, x: number, z: number, r: number, h: number, roof: number, seed: number, windows = 2) {
  s.at(x, 0, z, () => {
    faceted(s, 8, [{ r: r * 1.18, y: -1.5, c: BLUE }, { r: r * 1.1, y: h * 0.12, c: PALE }, { r, y: h * 0.16, c: PALE }, { r: r * 0.92, y: h * 0.9, c: FROST }, { r: r * 1.2, y: h, c: SNOW }], { turn: Math.PI / 8, seed });
    // Points all round, leaning out.
    for (let k = 0; k < 8; k++) if (s.mid || k % 2) { const a = (k / 8) * Math.PI * 2; crystal(s, Math.sin(a) * r * 1.1, h - 0.3, Math.cos(a) * r * 1.1, r * 0.2, r * 1.05, [Math.sin(a) * r * 0.24, Math.cos(a) * r * 0.24], k); }
    faceted(s, 6, [{ r: r * 0.98, y: h - 0.1, c: DEEP }, { r: r * 0.62, y: h + roof * 0.36, c: BLUE }, { r: r * 0.24, y: h + roof * 0.74, c: PALE }, { r: 0, y: h + roof, c: SNOW }], { seed: seed + 2 });
    if (s.mid) for (let i = 0; i < windows; i++) for (const a of [-0.78, 0, 0.78]) s.at(0, 0, 0, () => lancet(s, 0, h * (0.28 + (i * 0.56) / windows), r * (0.97 - 0.03 * i) - 0.08, r * 0.36, h * 0.14, i % 2 ? CANDLES : INSIDE), { ry: a });
    s.cyl(0, h + roof - 0.4, 0, 0.06, 0.04, 2.4, GOLD, { seg: 5 });
    s.moving(Motion.flag, [0, h + roof + 1.6, 0], () => s.slab(0, h + roof + 1.35, 0, [[0.05, 0.42], [0.05, -0.42], [2.1, 0]], 0.04, seed % 2 ? 0x2f5fb8 : 0x7d55b8, { bevel: 0.005 }));
  });
}

/** Icicles along an edge that runs along x. */
function icicles(s: Sculpt, x0: number, x1: number, y: number, z: number, long: number, seed: number) {
  if (!s.mid) return;
  const q = rng(seed), n = Math.ceil((x1 - x0) / (s.fine ? 0.55 : 1.2));
  for (let i = 0; i < n; i++) { const l = long * (0.35 + q() * 0.8); s.cyl(x0 + ((i + q() * 0.8) / n) * (x1 - x0), y - l, z, 0.015, 0.05 + l * 0.05, l, ice(FROST), { seg: 5, bevel: 0 }); }
}

/** The palace at the water's edge. Its front looks at the lake. */
export function icePalace(s: Sculpt) {
  // What it stands on, with snow on top.
  s.box(0, -3, -1, 56, 4.2, 20, ice(BLUE), { bevel: 0.4, taper: [0.98, 0.95], shade: [0.6, 1] });
  s.box(0, 1.1, -1, 55.6, 0.35, 19.6, SNOW, { bevel: 0.15 });
  s.at(0, 1.4, -3, () => {
    // The great hall.
    s.box(0, 0, 0, 17, 19, 12, ice(PALE), { bevel: 0.3, taper: [0.94, 0.94], shade: [0.72, 1.05] });
    s.box(0, 18.6, 0, 17.2, 0.9, 12.4, SNOW, { bevel: 0.2 });
    for (let i = 0; i < 9; i++) if (s.mid || i % 2 === 0) crystal(s, -7.6 + i * 1.9, 19.2, 5.7, 0.55, i % 2 ? 2 : 3.2, [0, 0.3], i);
    icicles(s, -8.2, 8.2, 18.7, 6.1, 1.6, 4);
    for (const k of [-1, 1]) for (const x of [4.9, 7.9]) crystal(s, k * x, -0.6, 6.1, 0.85, x > 5 ? 15.5 : 17.5, [0, -0.3], x > 5 ? 1 : 4);
    // The way in: a giant doorway full of light, with a door for people at its foot.
    lancet(s, 0, 0, 6.05, 7, 11.4, INSIDE);
    lancet(s, 0, 0, 6.3, 5, 9, lit(0x9fe0ff, Glow.lamp), false);
    for (const k of [-1, 1]) s.box(k * 0.72, 0, 6.45, 1.36, 2.7, 0.3, 0x2f5f94, { bevel: 0.05 });
    if (s.fine) for (const k of [-1, 1]) { s.ball(k * 0.2, 1.3, 6.65, 0.08, GOLD, { seg: 7 }); for (const y of [0.35, 1.55]) s.box(k * 0.72, y, 6.6, 0.9, 0.85, 0.08, 0x4a86bd, { bevel: 0.03 }); }
    s.slab(0, 2.72, 6.45, [[-1.6, 0], [1.6, 0], [0, 1.2]], 0.36, SNOW, { bevel: 0.05 });
    flake(s, 0, 14.6, 5.9, 2.3, lit(0xbfeaff, Glow.lamp));
    for (const k of [-1, 1]) { lancet(s, k * 6.4, 3, 5.95, 1.5, 4.2, CANDLES); lancet(s, k * 6.4, 10.4, 5.75, 1.3, 3.6, INSIDE); }
    // Behind the hall the tallest tower of all, with a crown of its own.
    s.at(0, 0, -1.4, () => {
      faceted(s, 8, [{ r: 6.2, y: 17, c: BLUE }, { r: 4.7, y: 21, c: PALE }, { r: 4.1, y: 30, c: FROST }, { r: 5.4, y: 32, c: SNOW }], { turn: Math.PI / 8 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; crystal(s, Math.sin(a) * 4.9, 31.4, Math.cos(a) * 4.9, 0.85, k % 2 ? 4.4 : 6.2, [Math.sin(a) * 1.4, Math.cos(a) * 1.4], k); }
      faceted(s, 6, [{ r: 4.3, y: 31.8, c: DEEP }, { r: 2.7, y: 38, c: BLUE }, { r: 1.2, y: 45, c: PALE }, { r: 0, y: 52, c: SNOW }], { seed: 1 });
      for (const a of [-0.78, 0, 0.78]) s.at(0, 0, 0, () => lancet(s, 0, 23, 4.35, 1.5, 4.6, INSIDE), { ry: a });
      s.ball(0, 52, 0, 0.5, lit(0xcdf1ff, Glow.always), { seg: 8 });
    });
    // Wings on both sides, with a row of tall windows.
    for (const k of [-1, 1]) {
      s.box(k * 17, 0, 0.5, 15, 9.6, 9, ice(PALE), { bevel: 0.2, taper: [1, 0.95], shade: [0.72, 1.02] });
      s.box(k * 17, 9.4, 0.5, 15.2, 0.6, 9.3, SNOW, { bevel: 0.15 });
      for (let i = 0; i < 4; i++) { const x = k * (11.9 + i * 3.4); lancet(s, x, 1.5, 4.95, 1.5, 5.4, i % 2 ? CANDLES : INSIDE); crystal(s, x + k * 1.7, -0.5, 5.2, 0.42, 10.6, [0, -0.2], i); }
      if (s.mid) for (let i = 0; i < 7; i++) crystal(s, k * (10.4 + i * 2.2), 9.8, 4.6, 0.36, 1.7, [0, 0.2], i);
      icicles(s, k > 0 ? 9.8 : -24.4, k > 0 ? 24.4 : -9.8, 9.5, 5.2, 1.1, 9 + k);
    }
  });
  for (const k of [-1, 1]) { tower(s, k * 10.4, -1.6, 3.3, 25, 13, 1, 3); tower(s, k * 25.6, -1.2, 2.9, 15, 10, 2, 2); tower(s, k * 17.5, -8.6, 2.6, 21, 11, 3, 0); }
  // Down to the ice.
  for (let i = 0; i < 9; i++) s.box(0, -0.6, 9.4 + i * 0.75, 15 + i * 0.5, 2 - i * 0.2, 0.8, i % 2 ? ice(FROST, 0.4) : ice(PALE, 0.4), { bevel: 0.05 });
  for (const k of [-1, 1]) for (const [x, z, h] of [[8.4, 9.8, 4.6], [9.3, 12.6, 3.6], [10.2, 15.2, 2.7]]) { crystal(s, k * x, -0.6, z, 0.6, h, [k * 0.3, 0.2], z); if (s.mid) drift(s, k * (x + 1), 0, z, [1.3, 0.6, 1.2], z); }
  for (const [x, z, r] of [[-27, 8, 3.4], [27, 8, 3.6], [-19, 9.4, 2.8], [18.5, 9.6, 3]] as const) drift(s, x, -0.2, z, [r, r * 0.5, r * 0.7], x);
}

// --- The waterfall ----------------------------------------------------------

/** Rock with a river of ice coming down from it. The cliff behind it is part of the mountain. */
export function frozenFalls(s: Sculpt) {
  const H = 26, q = rng(8);
  // Slabs of dark rock on either side, and behind.
  for (const k of [-1, 1]) for (let i = 0; i < 6; i++) {
    const w = 5 + q() * 3, h = H * (1.04 - i * 0.13) + q() * 2, x = k * (9.5 + i * 2.4), z = -1.5 - i * 0.9 + q() * 2;
    s.at(x, -1, z, () => { s.box(0, 0, 0, w, h, 7, i % 2 ? SLATE : SLATE_DARK, { bevel: 0.3, taper: [0.8, 0.72], lean: [-k * 0.6, -1.2], shade: [0.75, 1.1] }); drift(s, -k * 0.6, h + 0.1, -1, [w * 0.46, 0.7, 2.8], i); }, { ry: k * (0.18 + q() * 0.4) });
  }
  s.box(0, -1, -4.5, 22, H, 6, SLATE_DARK, { bevel: 0.2, shade: [0.5, 1] });
  drift(s, 0, H - 0.6, -3.6, [12, 1.5, 4.4], 5);
  // The water as it stopped: strands side by side, over two ledges, each with its own bulges.
  const strand = (x: number, w: number, from: number, to: number, out: number, c: number, seed: number) => {
    const steps = s.mid ? 7 : 3, line: V3[] = [], thick: number[] = [];
    for (let i = 0; i <= steps; i++) { const k = i / steps, y = from + (to - from) * k; line.push([x + Math.sin(seed * 2.1 + k * 4) * 0.16, y, -0.6 + out * Math.sin(Math.min(1, k * 2.4) * 1.5) + k * 0.9]); thick.push(w * (0.72 + 0.34 * Math.sin(seed + k * 9) * 0.5 + k * 0.34)); }
    s.tube(line, thick, ice(c, 0.9), { seg: 7, smooth: 10, caps: 'round', shade: [0.72, 1.06] });
  };
  const n = s.mid ? 19 : 9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, x = u * 15, wide = (s.mid ? 0.62 : 1.2) * (1 + 0.5 * Math.sin(i * 2.7)), c = [PALE, FROST, BLUE, FROST, PALE][i % 5];
    strand(x, wide, H + 0.4 - Math.abs(u) * 2, 10 + Math.sin(i * 1.9) * 1.6, 1.5 + Math.cos(i * 1.3) * 0.6, c, i);
    strand(x * 1.16, wide * 1.15, 11.4 + Math.sin(i * 2.3), -0.8, 3.2 + Math.cos(i * 1.7) * 0.7, [FROST, BLUE, PALE, FROST][i % 4], i + 20);
  }
  // Icicles on the ledge, and the heap where it lands.
  if (s.mid) for (let i = 0; i < 26; i++) { const l = 1.4 + q() * 3.4, x = -9.4 + (i / 25) * 18.8; s.cyl(x, 10.6 - l + Math.sin(i) * 0.7, 3.1 + q() * 0.5, 0.03, 0.2 + q() * 0.12, l, ice(FROST), { seg: 5, bevel: 0 }); }
  for (const [x, z, r] of [[0, 4.6, 3.4], [-5, 4.4, 2.8], [5.2, 4.6, 3], [-9, 3.8, 2.4], [9.2, 4, 2.6]] as const) s.blob(x, -0.4, z, [r, r * 0.62, r * 0.7], ice(FROST), { lumps: 0.22, seed: x, facet: true, detail: 1, shade: [0.7, 1.05] });
  for (let i = 0; i < 5; i++) crystal(s, -7 + i * 3.5, -0.6, 5.8 + (i % 2) * 0.6, 0.4, 2 + (i % 3) * 0.8, [(i - 2) * 0.3, 0.6], i);
}

// --- The way in, and the stands ----------------------------------------------

/** Two tusks of ice that meet high over the steps, with a golden crown where they do. The lake is in front. */
export function iceGate(s: Sculpt) {
  for (const k of [-1, 1]) {
    const line: V3[] = [[k * 8.4, -1.6, 0], [k * 9.4, 3.5, 0], [k * 8.2, 8.4, 0], [k * 4.8, 12.6, 0], [k * 0.4, 15.4, 0]];
    s.tube(line, [1.5, 1.3, 1.05, 0.75, 0.3], ice(PALE, 0.9), { seg: 6, smooth: 12, shade: [0.68, 1.1] });
    s.tube(line.map(([x, y, z]) => [x + k * 0.55, y - 0.1, z - 0.6] as const), [1.2, 1, 0.8, 0.5, 0.2], ice(BLUE, 0.9), { seg: 6, smooth: 10, shade: [0.7, 1] });
    for (const [x, z, r, h] of [[10.2, 0.6, 0.9, 7.4], [8.1, 1.5, 0.6, 4.4], [11.4, -0.7, 0.6, 4.8], [9.4, -1.7, 0.8, 5.8]]) crystal(s, k * x, -0.8, z, r, h, [k * 0.9, z * 0.4], h);
    drift(s, k * 10, -0.1, 0.8, [2.8, 0.9, 2.2], k + 3);
    if (s.mid) for (let i = 0; i < 7; i++) { const u = 0.2 + i * 0.1, y = 9 + i * 0.95, l = 0.7 + ((i * 7) % 4) * 0.42; s.cyl(k * (7.9 - i * 1.02), y - l, 0.1, 0.02, 0.1, l + u, ice(FROST), { seg: 5, bevel: 0 }); }
    // A lantern hangs from each, low enough to light people's way.
    s.cyl(k * 6.9, 5.2, 0, 0.03, 0.03, 4.4, metal(C.steelDark), { seg: 4 });
    lamplight(s, k * 6.9, 4.3, 0, 0.46);
  }
  s.at(0, 15.2, 0.3, () => crownShape(s, 2.5));
}

/** A golden crown, `r` metres from its middle to its edge. */
function crownShape(s: Sculpt, r: number) {
  s.cyl(0, 0, 0, r * 0.86, r, r * 0.42, gilt(0xf0bd45), { seg: 20, bevel: 0.05 });
  s.cyl(0, -0.08, 0, r * 0.93, r * 0.93, r * 0.12, metal(0xffd873, 0.8), { seg: 20 });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, x = Math.sin(a) * r * 0.97, z = Math.cos(a) * r * 0.97;
    s.at(x, r * 0.38, z, () => faceted(s, 4, [{ r: r * 0.24, y: 0, c: 0xf0bd45 }, { r: r * 0.2, y: r * 0.3, c: 0xf7cf62 }, { r: 0, y: r * (k % 2 ? 0.8 : 1.15), x: x * 0.12, z: z * 0.12, c: 0xffe08a }], { paint: gilt, turn: a }));
    s.ball(x * 1.13, r * (k % 2 ? 1.2 : 1.56), z * 1.13, r * 0.11, lit(k % 2 ? 0x8fdcff : 0xe8f8ff, Glow.always), { seg: 7 });
    if (s.mid) s.ball(x * 1.02, r * 0.2, z * 1.02, r * 0.1, lit([0x57c4ff, 0xc9a2ff][k % 2], Glow.always), { seg: 7 });
  }
}

/** The lamp of the crown: light in a cage of ice. */
function lamplight(s: Sculpt, x: number, y: number, z: number, r: number) {
  s.at(x, y, z, () => {
    faceted(s, 6, [{ r: r * 0.5, y: 0, c: 0x9fe4ff }, { r, y: r * 0.9, c: 0xc6f1ff }, { r: r * 0.6, y: r * 1.9, c: 0x9fe4ff }], { paint: (c) => lit(c, Glow.lamp) });
    s.cyl(0, r * 1.85, 0, r * 1.05, r * 0.2, r * 0.7, SNOW, { seg: 6 });
    s.cyl(0, -r * 0.25, 0, r * 0.3, r * 0.62, r * 0.3, metal(C.steelDark), { seg: 6 });
  });
}

/** A lamp post, twice as tall as a person. */
export function iceLamp(s: Sculpt) {
  faceted(s, 6, [{ r: 0.42, y: -0.3, c: DEEP }, { r: 0.26, y: 0.5, c: BLUE }, { r: 0.13, y: 3, c: PALE }]);
  lamplight(s, 0, 3.05, 0, 0.34);
  drift(s, 0.1, 0, 0, [0.62, 0.22, 0.56], 3);
}

/** From the terrace down to the ice, 14 m wide. The lake is in front, and the foot of the steps is at 0. */
export function iceSteps(s: Sculpt) {
  const n = s.mid ? 13 : 6, long = STEPS.top - STEPS.foot, up = CROWN.terrace;
  for (let i = 0; i < n; i++) s.box(0, -1.2, -long * ((i + 0.5) / n), STEPS.half * 2, 1.2 + (up * (i + 1)) / n - 0.02, long / n + 0.02, i % 2 ? ice(FROST, 0.35) : ice(PALE, 0.35), { bevel: 0.04 });
  // A blue carpet of rough snow down the middle, so that nobody slips.
  for (let i = 0; i < n; i++) s.box(0, (up * (i + 1)) / n - 0.03, -long * ((i + 0.5) / n), 5, 0.05, long / n - 0.06, 0x3f77c4, { bevel: 0.01 });
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) {
    const u = i / 4, x = k * (STEPS.half + 0.5);
    faceted(s, 6, [{ r: 0.62, y: -1 + up * u, x, z: -long * u, c: BLUE }, { r: 0.46, y: 1.2 + up * u, x, z: -long * u, c: PALE }, { r: 0, y: 2.1 + up * u, x, z: -long * u, c: SNOW }], { seed: i });
    if (i && s.mid) s.at(x, up * (u - 0.125), -long * (u - 0.125), () => s.box(0, 0.7, 0, 0.3, 0.22, long / 4 + 0.1, ice(FROST), { bevel: 0.05 }), { rx: Math.atan2(up, long) });
  }
}

/** The terrace that people arrive on: tiles of ice in a frame of snow, 14 x 21 m. */
export function iceTerrace(s: Sculpt) {
  s.box(0, -1.4, 0, 16, 1.36, 22, SNOW, { bevel: 0.2 });
  const nx = s.mid ? 7 : 2, nz = s.mid ? 10 : 3;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) s.box(-7 + ((i + 0.5) * 14) / nx, -0.12, -10.5 + ((j + 0.5) * 21) / nz, 14 / nx - 0.06, 0.12, 21 / nz - 0.06, { c: [0xbfe3f2, 0xd8eef8, 0xa9d6ec][(i * 2 + j) % 3], shine: 0.35 }, { bevel: 0.02 });
}

/** A piece of the stands: eight rows cut out of ice, on a curve, with a wall behind them. The lake is in front. */
export function iceStand(s: Sculpt, variant: number) {
  const { r, rows, rise, deep } = ROWS, mid = r + (rows * deep) / 2, from = Math.PI - STAND_ARC / 2 - 0.002, arc = STAND_ARC + 0.004, o = { seg: 8, from, arc };
  const step = s.mid ? 1 : 2;
  // Seen from the middle of the lake, which is straight ahead.
  s.at(0, 0, mid, () => {
    // Seen from inside, so every line runs down and inwards.
    s.lathe(0, 0, 0, [[r - 0.6, 0], [r - 0.6, -1]], ice(BLUE), o);
    s.lathe(0, 0, 0, [[r + 0.02, 0], [r - 0.6, 0]], SNOW, o);
    for (let i = 0; i < rows; i += step) {
      const y = i * rise, inner = r + i * deep, wide = deep * step;
      if (i) s.lathe(0, 0, 0, [[inner, y], [inner, y - rise * step]], ice(i % 4 ? BLUE : DEEP), o);
      s.lathe(0, 0, 0, [[inner + wide, y], [inner, y]], SNOW, o);
      // The bench that people sit on, at the back of each step.
      if (s.mid) { s.lathe(0, 0, 0, [[inner + 0.42, y + 0.34], [inner + 0.42, y]], ice(PALE), o); s.lathe(0, 0, 0, [[inner + 0.98, y + 0.34], [inner + 0.42, y + 0.34]], 0x7fb6dc, o); }
    }
    const back = r + rows * deep, h = (rows - 1) * rise;
    s.lathe(0, 0, 0, [[back + 1.1, -2], [back + 0.8, h + 1.5], [back, h + 1.5], [back, h]], ice(PALE), o);
    s.lathe(0, 0, 0, [[back + 0.95, h + 1.45], [back + 0.9, h + 1.75], [back - 0.1, h + 1.75], [back - 0.1, h + 1.5]], SNOW, o);
    const points = s.mid ? 5 : 3;
    for (let i = 0; i < points; i++) { const a = from + ((i + 0.5) / points) * arc, d = back + 0.4; crystal(s, Math.sin(a) * d, h + 1.5, Math.cos(a) * d, 0.42, i === points >> 1 ? 3.6 : 2, [Math.sin(a) * 0.5, Math.cos(a) * 0.5], i + variant); }
    // Each piece has a pennant on its wall.
    if (variant) { const d = back - 0.12; s.at(Math.sin(Math.PI) * d, 0, Math.cos(Math.PI) * d, () => s.slab(0, h + 1.4, 0, [[-1.1, 0], [1.1, 0], [1.1, -1], [0, -1.5], [-1.1, -1]], 0.06, [0x2f5fb8, 0x7d55b8, 0x2f8f93][variant - 1], { bevel: 0.01 })); }
  });
}

/** The end of a stand: a wall of ice that comes down in steps, along z. The lake is in front. */
export function iceStandEnd(s: Sculpt) {
  const { rows, rise, deep } = ROWS;
  for (let i = 0; i < rows; i += 2) s.box(0, -1, (rows / 2 - i - 1) * deep, 0.9, 2.1 + (i + 1) * rise, 2 * deep, ice(i % 4 ? FROST : PALE), { bevel: 0.1, shade: [0.7, 1] });
  crystal(s, 0, -0.6, (rows / 2) * deep + 0.4, 0.7, 4.4, [0, 0.4], 2);
  crystal(s, 0, 0, (-rows / 2) * deep - 0.4, 0.9, 9, [0, -0.8], 5);
}

// --- Round the lake ---------------------------------------------------------

/** Statues cut from ice: somebody from town with a crown on, a leaping fish, and a swan. */
export function iceStatue(s: Sculpt, variant: number) {
  s.box(0, -0.2, 0, 1.7, 0.75, 1.7, ice(BLUE), { bevel: 0.08, taper: 0.9 });
  s.box(0, 0.52, 0, 1.6, 0.1, 1.6, SNOW, { bevel: 0.04 });
  const body = ice(PALE, 0.95), light = ice(FROST, 0.95);
  s.at(0, 0.6, 0, () => {
    if (variant === 0) {
      for (const k of [-1, 1]) { s.cyl(k * 0.2, 0, 0, 0.17, 0.2, 0.75, body, { seg: 10 }); s.tube([[k * 0.42, 1.35, 0], [k * 0.75, 1.5, 0.1], [k * (0.72 + 0.1 * k), 1.5 + 0.55 * k, 0.12]], 0.11, body, { seg: 8, smooth: 5 }); }
      s.cyl(0, 0.68, 0, 0.42, 0.34, 0.85, body, { seg: 12, flat: 0.8 });
      s.ball(0, 1.98, 0, 0.58, light, { seg: 16 });
      s.at(0, 2.4, 0, () => faceted(s, 8, [{ r: 0.42, y: 0, c: FROST }, { r: 0.5, y: 0.22, c: SNOW }], {}));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; crystal(s, Math.sin(a) * 0.44, 2.55, Math.cos(a) * 0.44, 0.1, 0.42, [Math.sin(a) * 0.08, Math.cos(a) * 0.08], k); }
    } else if (variant === 1) {
      s.tube([[0, 0, 0.3], [0, 0.9, 0.5], [0, 1.9, 0.2], [0, 2.6, -0.5]], [0.2, 0.5, 0.62, 0.36], body, { seg: 10, smooth: 10, flat: 0.62 });
      s.slab(0, 0, 0.2, [[0, 0.35], [0.75, 0], [0.3, 0], [0, 0.12], [-0.3, 0], [-0.75, 0]], 0.14, light, { bevel: 0.03 });
      for (const k of [-1, 1]) s.at(k * 0.32, 1.5, 0.3, () => s.slab(0, 0, 0, [[0, 0], [k * 0.7, 0.25], [k * 0.5, -0.3]], 0.08, light, { bevel: 0.02 }));
      for (let i = 0; i < 5; i++) crystal(s, Math.sin(i * 1.3) * 0.55, 0, Math.cos(i * 1.3) * 0.55, 0.12, 0.7 + (i % 2) * 0.5, [Math.sin(i * 1.3) * 0.25, Math.cos(i * 1.3) * 0.25], i);
    } else {
      s.ball(0, 0.62, -0.1, [0.62, 0.55, 0.95], body, { seg: 14 });
      s.tube([[0, 0.7, 0.6], [0, 1.4, 1], [0, 2.1, 0.75], [0, 2.35, 0.95], [0, 2.2, 1.35]], [0.24, 0.17, 0.14, 0.18, 0.05], light, { seg: 9, smooth: 12 });
      // Wings held high, a fan of feathers on each side.
      for (const k of [-1, 1]) s.at(k * 0.5, 0.75, 0.25, () => { for (let i = 0; i < 6; i++) s.at(k * i * 0.03, 0, 0, () => s.slab(0, 0, 0, [[-0.13, 0], [0.13, 0], [0.19, 0.8 - i * 0.05], [0, 1.25 - i * 0.09], [-0.17, 0.8 - i * 0.05]], 0.07, i % 2 ? body : light, { bevel: 0.02 }), { rz: -0.15 - i * 0.25 }); }, { ry: Math.PI / 2 + k * 0.32 });
    }
  });
}

/** A house of blocks of snow, with a way in at the front. */
export function igloo(s: Sculpt) {
  const rows = s.mid ? 6 : 3;
  for (let i = 0; i < rows; i++) {
    const a = (i / rows) * 1.45, b = ((i + 1) / rows) * 1.45, R = 2.5;
    s.lathe(0, 0, 0, [[R * Math.cos(a), R * Math.sin(a) * 0.95], [R * Math.cos(b) + 0.03, R * Math.sin(b) * 0.95 - 0.03]], i % 2 ? SNOW : 0xdcecf6, { seg: 16 });
    if (s.fine) for (let k = 0; k < 13 - i * 2; k++) { const w = ((k + (i % 2) / 2) / (13 - i * 2)) * Math.PI * 2, m = (a + b) / 2; s.at(Math.sin(w) * R * Math.cos(m), R * Math.sin(m) * 0.95, Math.cos(w) * R * Math.cos(m), () => s.box(0, 0, 0, 0.04, 0.42, 0.06, 0xaecde0, { centre: true, bevel: 0 }), { ry: w, rx: -m }); }
  }
  s.ball(0, 0, 0, [2.44, 2.32, 2.44], 0xaecde0, { seg: 14 });
  s.ball(0, 2.3, 0, [0.7, 0.2, 0.7], SNOW, { seg: 10 });
  s.at(0, 0, 2.5, () => { s.lathe(0, 0, 0, [[1, -0.7], [1, 0.7], [0.72, 0.7], [0.72, -0.7]], SNOW, { seg: 14 }); s.cyl(0, -0.3, 0, 0.72, 0.72, 0.2, lit(0xffb45e, Glow.lamp), { seg: 12 }); }, { rx: Math.PI / 2 });
}

/** Where blankets and hot chocolate come from: a wooden hut with an open front, and snow on its roof. */
export function blanketHut(s: Sculpt) {
  s.box(0, 0, 0, 4.6, 0.2, 3, C.woodDark, { bevel: 0.04 });
  for (const x of [-2.1, 2.1]) for (const z of [-1.3, 1.3]) s.box(x, 0.2, z, 0.2, 2.6, 0.2, C.wood, { bevel: 0.03 });
  s.box(0, 0.2, -1.35, 4.3, 2.5, 0.12, C.wood, { bevel: 0.02, shade: [0.8, 1] });
  for (const k of [-1, 1]) s.box(k * 2.12, 0.2, -0.3, 0.12, 2.5, 2, C.wood, { bevel: 0.02, shade: [0.8, 1] });
  s.box(0, 0.2, 1.2, 4.3, 0.85, 0.16, C.woodLight, { bevel: 0.03 });
  s.box(0, 1.02, 1.15, 4.6, 0.1, 0.62, C.wood, { bevel: 0.03 });
  for (const k of [-1, 1]) s.at(0, 2.7, k * 0.95, () => { s.box(0, 0.12, 0, 5.2, 0.12, 2.25, C.woodDark, { bevel: 0.03 }); s.box(0, 0.22, 0, 5.3, 0.26, 2.2, SNOW, { bevel: 0.1 }); }, { rx: k * 0.42 });
  // Blankets on the counter and on the shelf behind it.
  const wool = [0xff7a59, 0x37a3b5, 0xf2bd3e, 0xd9483b, 0x7d55b8];
  for (let i = 0; i < (s.mid ? 5 : 2); i++) s.box(-1.7 + i * 0.52, 1.12, 1.1, 0.44, 0.12 + (i % 3) * 0.1, 0.4, wool[i], { bevel: 0.04 });
  if (s.mid) for (let i = 0; i < 6; i++) s.box(-1.8 + i * 0.7, 1.55, -1.15, 0.56, 0.3, 0.34, wool[(i * 2) % 5], { bevel: 0.05 });
  s.box(0, 1.45, -1.15, 4.2, 0.08, 0.4, C.woodLight, { bevel: 0.02 });
  if (s.mid) for (let i = 0; i < 4; i++) { s.cyl(0.9 + i * 0.28, 1.12, 1.15, 0.07, 0.085, 0.17, C.white, { seg: 8 }); s.cyl(0.9 + i * 0.28, 1.28, 1.15, 0.065, 0.065, 0.015, 0x5a3420, { seg: 8 }); }
  s.at(0, 3.3, 1.75, () => { s.box(0, 0, 0, 2.6, 0.62, 0.1, C.navy, { bevel: 0.03 }); if (s.mid) { s.cyl(-0.75, 0.14, 0.09, 0.14, 0.17, 0.3, C.white, { seg: 10 }); for (let i = 0; i < 3; i++) s.box(0.1 + i * 0.36, 0.16, 0.07, 0.3, 0.3, 0.05, wool[i], { bevel: 0.02 }); } });
  for (const k of [-1, 1]) s.ball(k * 2, 2.45, 1.4, 0.16, lit(C.lampLight), { seg: 8 });
}

/** Somebody made of three balls of snow. */
export function snowman(s: Sculpt, variant: number) {
  s.ball(0, 0.45, 0, [0.62, 0.55, 0.62], SNOW, { seg: 13 });
  s.ball(0, 1.18, 0, 0.42, SNOW, { seg: 12 });
  s.ball(0, 1.76, 0, 0.31, SNOW, { seg: 12 });
  s.at(0, 1.76, 0.29, () => s.cyl(0, 0, 0, 0.055, 0.005, 0.34, C.orange, { seg: 6 }), { rx: Math.PI / 2 });
  if (s.mid) { for (const k of [-1, 1]) { s.ball(k * 0.11, 1.86, 0.27, 0.035, C.ink, { seg: 6 }); s.tube([[k * 0.38, 1.25, 0], [k * 0.75, 1.5, 0.05], [k * 0.95, 1.72, 0.1]], 0.025, C.bark, { seg: 4 }); } for (const y of [1.05, 1.25]) s.ball(0, y, 0.41, 0.035, C.ink, { seg: 6 }); }
  s.cyl(0, 1.5, 0, 0.33, 0.3, 0.13, [C.red, C.teal, C.purple][variant], { seg: 12 });
  if (variant) { s.cyl(0, 2, 0, 0.42, 0.42, 0.05, C.ink, { seg: 12 }); s.cyl(0, 2.03, 0, 0.25, 0.27, 0.36, C.ink, { seg: 12 }); } else s.at(0, 2.02, 0, () => crownShape(s, 0.26));
}

// --- The cable car ----------------------------------------------------------

const TIMBER = 0x8a5a3c, BEAM = 0x5f3c29;
/** Where the cable runs, above the floor of a station's hall. */
const CABLE_Y = FLOOR + HANGS;

/** The big wheel of a station, and the machine house that turns it. */
export function machine(s: Sculpt, house: number, wheel: number) {
  s.box(0, 0.25, -0.2, 1.7, 4.3, 1.9, house, { bevel: 0.08 });
  if (s.mid) { s.box(0, 0.25, 0.9, 1, 2, 0.12, C.steelDark, { bevel: 0.03 }); s.box(0, 2.9, 0.82, 1.1, 0.7, 0.1, lit(C.lampLight, Glow.lamp), { bevel: 0.03 }); }
  s.cyl(0, 4.4, 0, 0.4, 0.34, 1.6, metal(C.steelDark), { seg: 10 });
  s.moving(Motion.spinY, [0, CABLE_Y, 0], () => {
    const ring: V3[] = Array.from({ length: s.mid ? 24 : 10 }, (_, i) => { const a = (i / (s.mid ? 24 : 10)) * Math.PI * 2; return [Math.sin(a) * ASIDE, CABLE_Y, Math.cos(a) * ASIDE]; });
    s.tube(ring, 0.2, metal(wheel, 0.4), { seg: 7, closed: true });
    for (let k = 0; k < 3; k++) s.at(0, CABLE_Y, 0, () => s.box(0, -0.09, 0, ASIDE * 2, 0.18, 0.26, metal(wheel, 0.4), { bevel: 0.03 }), { ry: (k / 3) * Math.PI });
  });
}

/** The arm of a cabin, and the claw that holds on to the cable. */
export function hanger(s: Sculpt) {
  s.tube([[0, 2.5, 0], [0.42, 3.2, 0], [0.42, 4.4, 0], [0, HANGS - 0.08, 0]], 0.085, metal(C.steelDark, 0.5), { seg: 6, smooth: 8 });
  s.box(0, HANGS - 0.14, 0, 0.22, 0.26, 1.3, metal(0xd9483b, 0.4), { bevel: 0.05 });
  if (s.mid) for (const z of [-0.45, 0.45]) s.at(0, HANGS + 0.02, z, () => s.cyl(0, -0.08, 0, 0.13, 0.13, 0.16, metal(C.steel), { seg: 8 }), { rz: Math.PI / 2 });
}

/** What the cables lie on at the top of a mast. */
export function mastHead(s: Sculpt, colour: number, top: number) {
  s.at(0, MAST - 1, 0, () => {
    s.box(0, 0.1, 0, ASIDE * 2 + 1.6, 0.5, 0.6, colour, { bevel: 0.08 });
    s.box(0, 0.62, 0, ASIDE * 2 + 1.4, 0.14, 0.5, top, { bevel: 0.05 });
    for (const k of [-1, 1]) {
      s.box(k * ASIDE, 0.5, 0, 0.3, 0.34, 3.2, metal(C.steelDark, 0.4), { bevel: 0.05 });
      if (s.mid) for (let i = 0; i < 5; i++) s.at(k * ASIDE, 0.82, -1.3 + i * 0.65, () => s.cyl(0, -0.12, 0, 0.17, 0.17, 0.24, metal(C.steel), { seg: 9 }), { rz: Math.PI / 2 });
      s.tube([[k * (ASIDE + 0.5), 0.2, 0], [0, -2.2, 0]], 0.13, metal(C.steelDark, 0.4), { seg: 6 });
    }
    s.ball(0, 1.1, 0, 0.2, lit(0xff6a5a, Glow.lamp), { seg: 7 });
  });
}

/**
 * A station: an open hall of timber with the big wheel in it. The line goes off at the front, and people come and go at the
 * back. It stands on posts, for when the ground falls away in front of it.
 */
export function cableStation(s: Sculpt) {
  const W = 7.6, back = -5.4, front = 9.2, mid = (front + back) / 2, long = front - back;
  s.box(0, -0.35, mid, W * 2, 0.6, long, C.stoneLight, { bevel: 0.05 });
  if (s.mid) for (let i = 0; i < 14; i++) s.box(0, 0.24, back + ((i + 0.5) * long) / 14, W * 2 - 0.3, 0.05, long / 14 - 0.05, i % 2 ? C.wood : 0xb27c48, { bevel: 0.01 });
  for (const x of [-6.6, 6.6]) for (const z of [2, 8.4]) { s.cyl(x, -15, z, 0.55, 0.45, 14.8, C.stoneDark, { seg: 8 }); if (s.mid) s.tube([[x, -0.4, z], [x * 0.35, -7, z - 1.5]], 0.22, BEAM, { seg: 6 }); }
  // Yellow lines along both edges where the cabins pass.
  for (const k of [-1, 1]) s.box(k * (ASIDE + 1.5), 0.28, mid + 1, 0.14, 0.03, long - 3, C.yellow, { bevel: 0.005 });
  for (const x of [-7.1, 7.1]) for (const z of [back + 0.4, mid, front - 0.4]) { s.box(x, 0.25, z, 0.42, 6.4, 0.42, TIMBER, { bevel: 0.05 }); if (s.mid) s.tube([[x, 4.9, z], [x * 0.8, 6.5, z]], 0.13, BEAM, { seg: 5 }); }
  for (const x of [-7.1, 7.1]) s.box(x, 6.4, mid, 0.46, 0.4, long + 0.6, BEAM, { bevel: 0.05 });
  // Railings along the sides, with room to walk through at the back.
  for (const x of [-7.1, 7.1]) { s.box(x, 1.15, mid + 1.6, 0.12, 0.14, long - 3.4, TIMBER, { bevel: 0.03 }); if (s.mid) for (let z = back + 3.6; z < front; z += 0.9) s.box(x, 0.25, z, 0.09, 0.95, 0.09, TIMBER, { bevel: 0.02 }); }
  // The roof, with half a metre of snow on it.
  const slope = 0.5, half = 9.1 / Math.cos(slope);
  for (const k of [-1, 1]) s.at(k * 4.45, 8.75, mid, () => {
    s.box(0, 0, 0, half, 0.24, long + 2, BEAM, { bevel: 0.04, centre: true });
    s.box(-k * 0.05, 0.34, 0, half - 0.25, 0.46, long + 1.8, SNOW, { bevel: 0.2, centre: true });
  }, { rz: -k * slope });
  icicles(s, -8.4, 8.4, 6.7, front + 0.95, 0.9, 3);
  for (const z of [front + 0.35, back - 0.35]) {
    s.slab(0, 6.5, z, [[-7.7, 0.1], [7.7, 0.1], [0, 4.3]], 0.18, TIMBER, { bevel: 0.03 });
    const turn = z > 0 ? 0 : Math.PI;
    // A flake of light and a sign on each gable, as wide as three cabins.
    s.at(0, 0, z, () => { flake(s, 0, 8.55, 0.16, 0.95, lit(0x9fe4ff, Glow.always)); s.box(0, 6.62, 0.16, 6.2, 0.78, 0.14, C.navy, { bevel: 0.04 }); for (let i = 0; i < 5; i++) s.at(-2.4 + i * 1.2, 6.7, 0.28, () => s.slab(0, 0, 0, [[-0.42, 0.06], [0.42, 0.06], [0.5, 0.58], [0.22, 0.32], [0, 0.62], [-0.22, 0.32], [-0.5, 0.58]], 0.06, lit(C.gold, Glow.lamp), { bevel: 0.01 })); }, { ry: turn });
  }
  machine(s, 0x3f6f8f, 0xd9483b);
  for (const [x, z] of [[-5.8, back + 1.4], [5.8, back + 1.4], [-5.8, front - 1.8], [5.8, front - 1.8]]) { s.cyl(x, 5.3, z, 0.02, 0.02, 1.3, C.ink, { seg: 4 }); s.ball(x, 5.15, z, 0.24, lit(C.lampLight), { seg: 9 }); }
  // Benches along the sides, and skis that somebody has forgotten.
  if (s.mid) for (const k of [-1, 1]) { s.box(k * 6.5, 0.62, 5, 0.6, 0.1, 3.2, C.woodLight, { bevel: 0.02 }); for (const z of [3.7, 6.3]) s.box(k * 6.5, 0.25, z, 0.5, 0.4, 0.12, TIMBER, { bevel: 0.02 }); }
  if (s.fine) for (let i = 0; i < 4; i++) s.at(-6.95 + (i >> 1) * 0.02, 0.3, back + 2.1 + i * 0.2, () => s.box(0, 0, 0, 0.05, 1.9, 0.11, [C.red, C.red, C.teal, C.teal][i], { bevel: 0.02, taper: [1, 0.7] }), { rz: -0.06 });
}

/** One cabin, open above the waist so that everybody can see who is in it. Its floor is at 0, and it hangs from the cable by an arm. */
export function cableCabin(s: Sculpt) {
  const r = 1.16;
  s.box(0, -0.14, 0, r * 2, 0.14, r * 2, C.steelDark, { bevel: 0.04 });
  s.box(0, -0.3, 0, 1.5, 0.18, 1.5, metal(C.steel, 0.4), { bevel: 0.05 });
  for (let k = 0; k < 4; k++) s.at(0, 0, 0, () => {
    // Rounded panels, a rail on top of them, and a post at every corner.
    if (k % 2 === 0 || !s.mid) s.box(0, 0, r, r * 2 - 0.2, 0.86, 0.1, primary(), { bevel: 0.05 });
    else for (const side of [-1, 1]) s.box(side * 0.73, 0, r, 0.72, 0.86, 0.1, primary(), { bevel: 0.05 });
    if (k % 2) s.box(0, 0, r + 0.03, 0.72, 0.84, 0.08, primary(0.82), { bevel: 0.04 });
    s.box(0, 0.5, r + 0.05, r * 2 - 0.16, 0.12, 0.05, C.white, { bevel: 0.02 });
    s.box(0, 0.86, r, r * 2, 0.09, 0.15, C.white, { bevel: 0.03 });
    s.box(r, 0, r, 0.15, 2.2, 0.15, C.white, { bevel: 0.05 });
    s.box(0, 2.08, r, r * 2, 0.16, 0.14, primary(), { bevel: 0.04 });
  }, { ry: (k * Math.PI) / 2 });
  s.box(0, 2.2, 0, r * 2 + 0.34, 0.14, r * 2 + 0.34, primary(0.9), { bevel: 0.05 });
  s.box(0, 2.33, 0, r * 2 + 0.1, 0.34, r * 2 + 0.1, SNOW, { bevel: 0.16, taper: 0.72 });
  if (s.mid) s.ball(0, 2.1, 0, 0.16, lit(C.lampLight), { seg: 8 });
  hanger(s);
}

/** One of the masts that carry the cables. They lie on the rollers at the top. */
export function cableMast(s: Sculpt) {
  s.cyl(0, 0, 0, 1.1, 0.46, MAST - 0.6, metal(0x8fb2c8, 0.35), { seg: 10, shade: [0.8, 1.05] });
  mastHead(s, 0xd9483b, SNOW);
  if (s.mid) for (let y = 14; y < MAST - 2; y += 0.6) s.box(0, y, 0.95 - y * 0.013, 0.5, 0.06, 0.06, metal(C.steelDark, 0.4), { bevel: 0.01 });
}

export const CABIN_COLORS = [0xd9483b, 0x3f77c4, 0xf2bd3e, 0x2f8f93, 0x7d55b8, 0xf0913a];
