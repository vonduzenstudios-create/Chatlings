import { darker, Glow, lighter, lit, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/**
 * The Sea Fortress round the gauntlet: a castle that is half stone and half bouncy castle, in the colours of the obstacle course.
 * Everything here stands in the sea, with the water at 0. Fronts face +z.
 */

const CREAM = 0xf6e3bd, STONE = 0xe9cf9f, ROCK = 0xa99a8c, CORAL = 0xf0604d, TEAL = 0x22a7a0, SUN = 0xf9c22e, PLUM = 0x9a4fb0, SKY = 0x4aa8e0, WHITE = 0xfdfaf2, TIMBER = 0xb77b46, ROPE = 0xe6cf9a, GOLD = 0xf3b52a, INK = 0x3a2f3e;
const GAY = [CORAL, SUN, TEAL, PLUM, SKY];
const TAU = Math.PI * 2;
/** How far below the water everything goes on. */
const DEEP = 3.6;

// Its walls are floodlit at night.
const flood = (c: number): Paint => ({ c, glow: Glow.flood });
const WALL = flood(CREAM), BLOCK = flood(STONE), PALE = flood(lighter(CREAM, 0.3));
const bulb = (s: Sculpt, x: number, y: number, z: number, r = 0.2) => s.ball(x, y, z, r, lit(0xffd98c, Glow.lamp), { seg: 7 });
/** Does something all the way round, with +z pointing out. */
const round = (s: Sculpt, n: number, r: number, y: number, fn: (i: number) => void, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; s.at(Math.sin(a) * r, y, Math.cos(a) * r, () => fn(i), { ry: a }); } };

/** A fat roll that has been blown up, lying round a tower. */
const roll = (s: Sculpt, y: number, r: number, fat: number, paint: Paint, seg = 26) => s.lathe(0, y, 0, Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI - Math.PI / 2; return [r + Math.cos(a) * fat, Math.sin(a) * fat] as const; }), paint, { seg, smooth: true });

/** A window with a round top, in the wall behind z = 0. */
function window(s: Sculpt, w: number, h: number, frame: number) {
  const arch = (k: number) => [[-w / 2 - k, -k], [w / 2 + k, -k], ...Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [Math.cos(a) * (w / 2 + k), h - w / 2 + Math.sin(a) * (w / 2 + k)] as const; })] as [number, number][];
  s.slab(0, 0, 0, arch(w * 0.18), 0.34, frame, { bevel: 0.06 });
  s.slab(0, 0, 0.1, arch(0), 0.24, { c: 0x5b6f86, glow: Glow.window, shine: 0.3 }, { bevel: 0.01 });
  if (s.fine) { s.box(0, 0, 0.24, 0.09, h * 0.98, 0.06, frame, { bevel: 0.01 }); s.box(0, h * 0.45, 0.24, w, 0.09, 0.06, frame, { bevel: 0.01 }); }
}

/** Blocks that stick out of a round wall here and there. */
function blocks(s: Sculpt, n: number, y0: number, y1: number, at: (y: number) => number, seed: number) {
  if (!s.mid) return;
  const r = rng(seed);
  for (let i = 0; i < (s.fine ? n : n / 3); i++) {
    const y = y0 + r() * (y1 - y0), a = r() * TAU, far = at(y) - 0.12, w = 0.75 + r() * 0.6;
    s.at(Math.sin(a) * far, y, Math.cos(a) * far, () => s.box(0, 0, 0, w, 0.42 + r() * 0.12, 0.3, r() > 0.5 ? BLOCK : PALE, { bevel: 0.07 }), { ry: a });
  }
}

/** Boulders round the foot of something that stands in the sea. */
function reef(s: Sculpt, n: number, r: number, size: number, seed: number) {
  const luck = rng(seed);
  for (let i = 0; i < (s.mid ? n : Math.ceil(n / 2)); i++) { const a = ((i + luck() * 0.6) / n) * TAU, k = size * (0.7 + luck() * 0.6); s.blob(Math.sin(a) * r, -0.35 + luck() * 0.4, Math.cos(a) * r, [k, k * 0.75, k], i % 3 ? ROCK : darker(ROCK, 0.12), { seed: i + seed, detail: 1, facet: true, shade: [0.62, 1.05] }); }
  s.cyl(0, -DEEP, 0, r + size * 0.5, r, DEEP, darker(ROCK, 0.25), { seg: 14, bevel: 0 });
}

/** The crown of a tower: a ledge, teeth all round, and lamps under them. */
function crown(s: Sculpt, y: number, r: number, teeth: number, paint: number) {
  s.lathe(0, y - 1.5, 0, [[r * 0.98, 0], [r + 0.72, 1.1], [r + 0.72, 1.7], [r + 0.2, 1.7], [r + 0.2, 1.2], [0, 1.2]], WALL, { seg: 26, shade: [0.8, 1.05] });
  roll(s, y - 0.45, r + 0.66, 0.36, paint);
  round(s, teeth, r + 0.42, y + 0.1, () => s.box(0, 0, 0, ((r * TAU) / teeth) * 0.6, 1.25, 0.72, WALL, { bevel: 0.14 }));
  if (s.mid) round(s, teeth, r + 0.95, y - 1.15, () => bulb(s, 0, 0, 0, 0.17), Math.PI / teeth);
}

/** A pointed roof with stripes, a golden ball and a pennant. */
function hat(s: Sculpt, y: number, r: number, h: number, paint: number, flag: number) {
  const n = 12;
  for (let i = 0; i < n; i++) s.lathe(0, y, 0, [[r, 0], [r * 0.62, h * 0.34], [r * 0.3, h * 0.68], [0.12, h]], i % 2 ? WHITE : paint, { seg: 4, arc: TAU / n, from: (i / n) * TAU, smooth: true, shade: [0.86, 1.06] });
  s.lathe(0, y, 0, [[0, 0.05], [r, 0]], darker(paint, 0.35), { seg: 20 });
  roll(s, y, r, 0.24, SUN, 22);
  pennant(s, 0, y + h - 0.2, 0, flag, 1);
}

function pennant(s: Sculpt, x: number, y: number, z: number, paint: number, k: number) {
  s.cyl(x, y, z, 0.09 * k, 0.06 * k, 3.4 * k, WHITE, { seg: 6 });
  s.ball(x, y + 0.2, z, 0.34 * k, GOLD, { seg: 10 });
  s.ball(x, y + 3.45 * k, z, 0.14 * k, GOLD, { seg: 7 });
  s.moving(Motion.flag, [x, y + 2.7 * k, z], () => s.cloth(8, 2, (u, v) => [x + 0.06 + u * 2.6 * k, y + (3.3 - v * 1.35 * (1 - u) - u * 0.66) * k, z], paint));
}

/** A small tower with a roll wound round it like the stripe of a stick of rock. */
export function turret(s: Sculpt) {
  const r = 3, top = 10.6, at = (y: number) => r - (y / top) * 0.35;
  reef(s, 9, r + 0.7, 1.15, 11);
  s.lathe(0, 0, 0, [[r + 0.5, -0.4], [r + 0.4, 0.5], [r, 0.9], [at(top), top]], WALL, { seg: 26, shade: [0.78, 1.05] });
  const turns = 2.1, n = s.fine ? 46 : s.mid ? 30 : 18;
  s.tube(Array.from({ length: n + 1 }, (_, i): V3 => { const k = i / n, y = 1.2 + k * (top - 3), a = k * turns * TAU; return [Math.sin(a) * at(y), y, Math.cos(a) * at(y)]; }), 0.5, CORAL, { seg: 8 });
  blocks(s, 26, 1.4, top - 2, at, 4);
  for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2) + 0.35, y = i % 2 ? 7.4 : 4.3; s.at(Math.sin(a) * at(y), y, Math.cos(a) * at(y), () => window(s, 0.95, 1.8, TEAL), { ry: a }); }
  crown(s, top, r, 9, TEAL);
  s.cyl(0, top, 0, 2.05, 2, 2.1, WALL, { seg: 18, shade: [0.85, 1.02] });
  if (s.mid) round(s, 4, 2, top + 0.5, () => window(s, 0.7, 1.15, CORAL), 0.4);
  hat(s, top + 2.1, 2.75, 5, TEAL, SUN);
}

/** One of the two great towers beside the bell. */
export function keepTower(s: Sculpt) {
  const r = 5, top = 29, at = (y: number) => r + 0.35 - (y / top) * 0.75;
  reef(s, 13, r + 1.1, 1.8, 23);
  s.lathe(0, 0, 0, [[r + 1.1, -0.4], [r + 0.95, 0.9], [at(1.6), 1.7], [at(top), top]], WALL, { seg: 34, shade: [0.74, 1.06] });
  roll(s, 1.5, r + 0.5, 0.75, CORAL, 34);
  roll(s, 27, at(27), 0.4, SUN, 34);
  blocks(s, 90, 2.6, top - 2.6, at, 8);
  for (const [y, n, off] of [[4.4, 4, 0.5], [15.8, 3, 0.1], [22.6, 5, 0.3]] as const) round(s, n, at(y), y, () => window(s, 1.5, 2.9, CORAL), off);
  crown(s, top, at(top), 13, CORAL);
  s.cyl(0, top, 0, 3.3, 3.2, 2.6, WALL, { seg: 22, shade: [0.85, 1.02] });
  if (s.mid) round(s, 7, 3.25, top + 0.7, () => window(s, 0.9, 1.45, TEAL));
  hat(s, top + 2.6, 4.4, 7.4, CORAL, SUN);
}

/** What drives the mallets: a long tower with slots for their beams at x -5.5, 0 and 5.5. The wheels are drawn by the view, because they turn. */
export function engineTower(s: Sculpt) {
  const w = 15, d = 6, top = 11.6;
  for (const [i, x] of [-5.6, -1.9, 1.9, 5.6].entries()) s.at(x, 0, 0, () => reef(s, 6, 3, 1.1, 31 + i));
  s.box(0, -0.6, 0, w + 0.5, 1.6, d + 0.5, BLOCK, { bevel: 0.25 });
  s.box(0, 0.8, 0, w, top - 0.8, d, WALL, { bevel: 0.3, shade: [0.8, 1.05] });
  if (s.mid) {
    const luck = rng(3);
    for (let i = 0; i < (s.fine ? 52 : 18); i++) { const x = (luck() - 0.5) * (w - 1.6), y = 1.6 + luck() * (top - 3.4), side = i % 3 ? 1 : -1; s.box(x, y, side * d / 2, 0.8 + luck() * 0.6, 0.5, 0.18, luck() > 0.5 ? BLOCK : PALE, { bevel: 0.05 }); }
    for (let i = 0; i < 14; i++) s.box((i % 2 ? 1 : -1) * (w / 2), 1.6 + luck() * (top - 3.4), (luck() - 0.5) * (d - 1.4), 0.18, 0.5, 1, BLOCK, { bevel: 0.05 });
  }
  // Slots with a fat frame, and grease running out of them.
  for (const x of [-5.5, 0, 5.5]) {
    s.box(x, 5.35, d / 2 - 0.05, 1.35, 1.75, 0.3, INK, { bevel: 0.03 });
    s.tube([[x - 0.72, 5.3, d / 2 + 0.08], [x - 0.72, 7.1, d / 2 + 0.08], [x + 0.72, 7.1, d / 2 + 0.08], [x + 0.72, 5.3, d / 2 + 0.08]], 0.2, TEAL, { seg: 7, closed: true });
    if (s.mid) for (const [dx, long] of [[-0.35, 1.5], [0.05, 2.3], [0.4, 1.1]] as const) s.tube([[x + dx, 5.3, d / 2 + 0.03], [x + dx, 5.3 - long, d / 2 + 0.03]], [0.1, 0.15], INK, { seg: 6 });
    s.at(x, 2.2, -d / 2, () => window(s, 1.2, 2.3, TEAL), { ry: Math.PI });
    s.at(x, 6.6, -d / 2, () => window(s, 1.2, 2.3, TEAL), { ry: Math.PI });
  }
  // A smile between the slots, since the mallets don't give anybody one.
  for (const side of [-1, 1]) s.at((side * w) / 2, 4.2, 0, () => window(s, 1.5, 3, CORAL), { ry: (side * Math.PI) / 2 });
  // Rolls round the top, and teeth.
  s.box(0, top, 0, w + 1.1, 0.75, d + 1.1, WALL, { bevel: 0.2 });
  s.tube([[-w / 2 - 0.5, top + 0.1, -d / 2 - 0.5], [w / 2 + 0.5, top + 0.1, -d / 2 - 0.5], [w / 2 + 0.5, top + 0.1, d / 2 + 0.5], [-w / 2 - 0.5, top + 0.1, d / 2 + 0.5]], 0.42, CORAL, { seg: 9, closed: true });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) s.box(-w / 2 + (i + 0.5) * (w / 8), top + 0.7, side * (d / 2 + 0.25), 1.05, 1.15, 0.65, WALL, { bevel: 0.14 });
    for (const z of [-1.1, 1.1]) s.box(side * (w / 2 + 0.25), top + 0.7, z, 0.65, 1.15, 1.05, WALL, { bevel: 0.14 });
    pennant(s, side * (w / 2 - 0.5), top + 0.7, -d / 2 + 0.6, side > 0 ? SKY : SUN, 0.95);
    if (s.mid) for (let i = 0; i < 7; i++) bulb(s, -w / 2 + (i + 0.5) * (w / 7), top - 0.45, side * (d / 2 + 0.3), 0.16);
  }
  // Steam comes out of these.
  for (const x of [-2.6, 2.6]) { s.cyl(x, top + 0.6, -0.6, 0.55, 0.5, 2.9, TEAL, { seg: 12 }); s.lathe(x, top + 3.3, -0.6, [[0.5, 0], [0.85, 0.5], [0.62, 0.5], [0.4, 0]], SUN, { seg: 12 }); }
}

/** A piece of the low wall, 9 m along x, the same from both sides. */
export function seaWall(s: Sculpt) {
  const w = 9;
  s.box(0, -DEEP, 0, w, DEEP + 0.4, 2.9, darker(ROCK, 0.15), { bevel: 0.1 });
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) s.blob(-3.7 + i * 1.85, -0.2, side * 1.6, [1.05, 0.7, 0.75], i % 2 ? ROCK : darker(ROCK, 0.12), { seed: i * 3 + side, detail: 1, facet: true });
  s.box(0, 0.2, 0, w + 0.02, 3.5, 2.1, WALL, { bevel: 0.05, shade: [0.8, 1.04] });
  s.box(0, 3.5, 0, w + 0.02, 0.45, 2.6, BLOCK, { bevel: 0.08 });
  for (const side of [-1, 1]) {
    s.tube([[-w / 2, 3.45, side * 1.3], [w / 2, 3.45, side * 1.3]], 0.26, SKY, { seg: 8, caps: 'flat' });
    for (let i = 0; i < 5; i++) s.box(-3.6 + i * 1.8, 3.9, side * 1, 1.05, 0.95, 0.5, WALL, { bevel: 0.12 });
    if (s.mid) for (let i = 0; i < 3; i++) {
      s.at(-3 + i * 3, 1.3, side * 1.05, () => window(s, 0.8, 1.4, i % 2 ? CORAL : TEAL), { ry: side > 0 ? 0 : Math.PI });
      bulb(s, -1.5 + i * 3 - 1.5 * Number(i === 2) * 2, 3, side * 1.25, 0.15);
    }
  }
}

/** The way in from the beach. Two towers, with an arch over the ramp, the chains of the drawbridge, and two giant mallets on top. */
export function fortressGate(s: Sculpt) {
  const X = 8.8, r = 3.2, top = 12.4, at = (y: number) => r - (y / top) * 0.3;
  for (const side of [-1, 1]) s.at(side * X, 0, 0, () => {
    reef(s, 9, r + 0.5, 1.05, 50 + side);
    s.lathe(0, 0, 0, [[r + 0.45, -0.4], [r + 0.35, 0.7], [r, 1.1], [at(top), top]], WALL, { seg: 28, shade: [0.78, 1.05] });
    for (const y of [3.2, 6.1, 9]) roll(s, y, at(y) - 0.02, 0.34, y === 6.1 ? SUN : CORAL);
    blocks(s, 26, 1.4, top - 2, at, 60 + side);
    for (const a of [0, Math.PI]) for (const y of [4, 7]) s.at(Math.sin(a) * at(y), y, Math.cos(a) * at(y), () => window(s, 0.9, 1.6, TEAL), { ry: a });
    crown(s, top, r, 9, CORAL);
    s.cyl(0, top, 0, 2.1, 2, 1.8, WALL, { seg: 18 });
    hat(s, top + 1.8, 2.9, 5.2, side > 0 ? TEAL : PLUM, side > 0 ? CORAL : SKY);
  });
  // The arch: 11 m wide and 6.6 m high in the middle.
  const half = X - r + 0.3, spring = 3.6, high = 3.2, n = s.mid ? 14 : 8;
  const curve = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI - (i / n) * Math.PI; return [Math.cos(a) * half, spring + Math.sin(a) * high] as [number, number]; });
  for (let i = 0; i < n; i++) s.slab(0, 0, 0, [curve[i], curve[i + 1], [curve[i + 1][0], 10.4], [curve[i][0], 10.4]], 2.6, WALL, { bevel: 0 });
  for (const z of [-1.35, 1.35]) s.tube([[-half, 0.2, z], ...curve.map(([x, y]): V3 => [x, y, z]), [half, 0.2, z]], 0.42, TEAL, { seg: 9 });
  s.box(0, 10.3, 0, half * 2, 0.5, 3.3, BLOCK, { bevel: 0.1 });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) s.box(-half + (i + 0.5) * (half / 3), 10.8, side * 1.35, 1.1, 1.05, 0.55, WALL, { bevel: 0.12 });
    if (s.mid) for (let i = 0; i < 9; i++) { const [x, y] = curve[Math.round(((i + 0.5) / 9) * n)]; bulb(s, x * 0.94, y - 0.35, side * 1.4, 0.16); }
  }
  // The teeth of the gate that is pulled up inside, and the chains of the bridge on the side of the beach.
  for (let i = 0; i < 11; i++) { const x = -4.5 + i * 0.9, y = spring + Math.sqrt(Math.max(0, 1 - (x / half) ** 2)) * high; s.box(x, y - 0.75, 0, 0.2, 1.2, 0.2, TIMBER, { bevel: 0.03 }); s.cyl(x, y - 1.15, 0, 0.01, 0.17, 0.42, GOLD, { seg: 6 }); }
  if (s.mid) for (const side of [-1, 1]) {
    const from: V3 = [side * (half - 0.2), 6.2, 1.5], to: V3 = [side * 4.6, 0.45, 5.6], links = s.fine ? 17 : 8;
    for (let i = 0; i < links; i++) { const k = (i + 0.5) / links; s.at(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * 0.5, from[2] + (to[2] - from[2]) * k, () => s.box(0, 0, 0, i % 2 ? 0.1 : 0.26, 0.42, i % 2 ? 0.26 : 0.1, 0x8a949c, { centre: true, bevel: 0.04 }), { rx: -0.62 }); }
  }
  // The coat of arms: a splash, and what will happen to you.
  for (const face of [0, Math.PI]) s.at(0, 8.5, 0, () => {
    s.slab(0, 0, 1.45, [[-1.9, 1.5], [1.9, 1.5], [1.9, -0.1], [1.1, -1.25], [0, -1.8], [-1.1, -1.25], [-1.9, -0.1]], 0.35, SUN, { bevel: 0.1 });
    s.slab(0, 0, 1.55, [[-1.6, 1.22], [1.6, 1.22], [1.6, -0.02], [0.95, -1], [0, -1.45], [-0.95, -1], [-1.6, -0.02]], 0.35, SKY, { bevel: 0.05 });
    if (s.mid) {
      // Two legs sticking out of the water.
      for (const k of [-1, 1]) s.at(k * 0.32, -0.35, 1.78, () => { s.tube([[0, 0, 0], [k * 0.08, 0.95, 0]], 0.17, CORAL, { seg: 7 }); s.ball(k * 0.2, 1.08, 0, [0.32, 0.16, 0.16], INK, { seg: 8 }); });
      for (const [x, k] of [[-0.75, 0.24], [-0.35, 0.3], [0, 0.34], [0.35, 0.3], [0.75, 0.24]] as const) s.ball(x, -0.5, 1.74, [k, k, 0.1], WHITE, { seg: 9 });
    }
  }, { ry: face });
  for (const side of [-1, 1]) s.at(side * 3.6, 10.6, side * 0.32, () => {
    s.cyl(0, 0, 0, 0.3, 0.25, 8, side > 0 ? TIMBER : ROPE, { seg: 10 });
    s.at(0, 8, 0, () => {
      s.cyl(0, -1.7, 0, 1.2, 1.2, 3.4, side > 0 ? CORAL : TEAL, { seg: 20, bevel: 0.12 });
      for (const y of [-1.75, 1.35]) s.cyl(0, y, 0, 1.32, 1.32, 0.42, WHITE, { seg: 20, bevel: 0.1 });
    }, { rz: Math.PI / 2 });
  }, { rz: side * 0.6 });
}

/** The wall behind the bell, 54 m long. The octopus looks over it. */
export function keepWall(s: Sculpt) {
  const w = 54, d = 5, top = 13;
  s.box(0, -DEEP, 0, w, DEEP + 0.8, d + 1.4, darker(ROCK, 0.15), { bevel: 0.15 });
  for (let i = 0; i < 20; i++) s.blob(-25.5 + i * 2.7, 0, -d / 2 - 0.8, [1.7, 1, 1.1], i % 3 ? ROCK : darker(ROCK, 0.12), { seed: i, detail: 1, facet: true });
  s.box(0, 0.5, 0, w, top - 0.5, d, WALL, { bevel: 0.1, shade: [0.78, 1.05] });
  if (s.mid) {
    const luck = rng(17);
    for (let i = 0; i < (s.fine ? 130 : 44); i++) { const side = i % 2 ? 1 : -1; s.box((luck() - 0.5) * (w - 2), 1.4 + luck() * (top - 3), side * d / 2, 0.8 + luck() * 0.7, 0.5, 0.2, luck() > 0.5 ? BLOCK : PALE, { bevel: 0.06 }); }
  }
  for (const side of [-1, 1]) {
    s.at(0, 0, 0, () => {
      s.tube([[-w / 2, top - 0.1, d / 2 + 0.25], [w / 2, top - 0.1, d / 2 + 0.25]], 0.46, side > 0 ? CORAL : TEAL, { seg: 9 });
      // Banners and windows by turns, on the part that can be seen over the top of the slope.
      for (let i = 0; i < 13; i++) {
        const x = (i - 6) * 3.9;
        if (i % 2) s.at(x, 9.7, d / 2, () => window(s, 1.15, 2.1, TEAL));
        else banner(s, x, 12.35, d / 2 + 0.2, GAY[(i / 2) % 5], i / 2);
        if (side < 0) s.at(x, 3.6, d / 2, () => window(s, 1.3, 2.6, CORAL));
        if (s.mid) bulb(s, x + 1.95, 12.2, d / 2 + 0.3, 0.17);
      }
    }, { ry: side > 0 ? 0 : Math.PI });
    for (let i = 0; i < 20; i++) s.box((i - 9.5) * 2.7, top + 0.3, side * (d / 2 - 0.25), 1.6, 1.3, 0.75, WALL, { bevel: 0.16 });
  }
  s.box(0, top - 0.1, 0, w, 0.45, d + 0.6, BLOCK, { bevel: 0.08 });
}

function banner(s: Sculpt, x: number, y: number, z: number, paint: number, sign: number) {
  s.tube([[x - 1.1, y, z], [x + 1.1, y, z]], 0.08, GOLD, { seg: 6 });
  s.slab(x, y, z, [[-0.95, 0], [0.95, 0], [0.95, -3], [0, -2.35], [-0.95, -3]], 0.07, paint, { bevel: 0.01 });
  if (!s.mid) return;
  if (sign % 2) s.ball(x, y - 1.2, z + 0.03, [0.5, 0.5, 0.05], WHITE, { seg: 10 });
  else s.slab(x, y - 1.2, z + 0.03, Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, r = i % 2 ? 0.26 : 0.6; return [Math.sin(a) * r, Math.cos(a) * r] as const; }), 0.06, WHITE, { bevel: 0 });
}

/** 8.8 m of the stands: six broad steps on floats. People look towards +z. */
export function seaStand(s: Sculpt, v: number) {
  const w = 8.8, rows = 6, front = 3.5, floor = 1.1;
  // Rolls that keep it up, and posts that keep it there.
  for (const [i, z] of [2.6, 0.3, -2.3].entries()) s.tube([[-w / 2, 0.05, z], [w / 2, 0.05, z]], 0.85, [CORAL, SUN, TEAL][i], { seg: 12, caps: 'flat' });
  for (const x of [-w / 2 + 0.05]) for (const z of [front - 0.25, -front + 0.1]) { s.cyl(x, -DEEP, z, 0.24, 0.2, DEEP + (z > 0 ? 2.4 : 7.4), TIMBER, { seg: 8 }); s.ball(x, z > 0 ? 2.45 : 7.45, z, 0.3, GOLD, { seg: 8 }); }
  s.box(0, 0.65, 0, w, 0.45, front * 2, WHITE, { bevel: 0.05 });
  const paint = [TEAL, CORAL][v % 2];
  for (let i = 1; i < rows; i++) {
    const z = front - 0.45 - i, back = -front + 0.1, y = floor + i * 0.7;
    s.box(0, y - 0.7, (z + 0.5 + back) / 2, w, 0.7, z + 0.5 - back, i % 2 ? CREAM : WHITE, { bevel: 0.03 });
    // Every step has a cushion along its edge.
    s.box(0, y - 0.06, z + 0.36, w - 0.1, 0.13, 0.34, i % 2 ? paint : SUN, { bevel: 0.05 });
  }
  // A rail in front, low enough to see over, and a painted wall behind.
  s.tube([[-w / 2, 2, front - 0.25], [w / 2, 2, front - 0.25]], 0.07, GOLD, { seg: 6 });
  for (let i = 0; i < 8; i++) s.box(-w / 2 + (i + 0.5) * (w / 8), floor + 3.4, -front, w / 8 + 0.01, 2.3 + (i % 2) * 0.35, 0.22, i % 2 ? paint : WHITE, { bevel: 0.04 });
  if (s.mid) {
    const at = (k: number): V3 => [-w / 2 + k * w, 7.6 - Math.sin(k * Math.PI) * 0.75, -front];
    s.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.03, INK, { seg: 4 });
    for (let i = 0; i < 6; i++) { const [x, y, z] = at((i + 0.5) / 6); bulb(s, x, y - 0.14, z, 0.16); }
    s.tube([[-w / 2, 1.85, front - 0.1], [-w / 4, 1.35, front], [0, 1.85, front - 0.1], [w / 4, 1.35, front], [w / 2, 1.85, front - 0.1]], 0.03, INK, { seg: 4, smooth: 12 });
    for (let i = 0; i < 9; i++) { const k = (i + 0.5) / 9, x = (k - 0.5) * w, y = 1.35 + Math.abs(Math.cos(k * TAU)) * 0.45; s.moving(Motion.flag, [x, y, front], () => s.slab(x, y, front, [[-0.26, 0], [0.26, 0], [0, -0.52]], 0.03, GAY[(i + v) % 5], { bevel: 0.005 })); }
  }
  // Lamps that light up the course.
  s.box(-w / 2 + 0.05, 7.6, -front + 0.3, 0.9, 0.6, 0.5, INK, { bevel: 0.08 });
  s.box(-w / 2 + 0.05, 7.68, -front + 0.55, 0.72, 0.44, 0.08, lit(0xfff0c8, Glow.lamp), { bevel: 0.02 });
}

/** A pedal boat for two, 3.4 m long. It looks towards +z. */
export function duckBoat(s: Sculpt) {
  const Y = 0xffd23a;
  s.moving(Motion.bob, [0, 0, 0], () => {
    s.ball(0, 0.22, -0.1, [1.05, 0.62, 1.65], Y, { seg: 18, shade: [0.82, 1.05] });
    // Where people sit.
    s.box(0, 0.72, -0.45, 1.25, 0.16, 1.15, WHITE, { bevel: 0.05 });
    s.box(0, 0.75, -1.08, 1.3, 0.6, 0.2, CORAL, { bevel: 0.08, lean: [0, -0.12] });
    s.tube([[0, 0.5, 1.15], [0, 1.2, 1.45], [0, 1.75, 1.35]], [0.52, 0.36, 0.42], Y, { seg: 12, smooth: 8 });
    s.ball(0, 2.08, 1.42, 0.6, Y, { seg: 16 });
    s.lathe(0, 1.98, 1.98, [[0, -0.08], [0.3, -0.06], [0.34, 0.02], [0.24, 0.1], [0, 0.13]], 0xf28a2b, { seg: 12 });
    s.ball(0, 0.7, -1.75, [0.35, 0.34, 0.5], Y, { seg: 10 });
    for (const k of [-1, 1]) {
      s.ball(k * 0.3, 2.24, 1.88, 0.1, INK, { seg: 8 });
      s.ball(k * 0.98, 0.5, -0.15, [0.22, 0.36, 0.85], darker(Y, 0.08), { seg: 10 });
    }
  });
}
