import { C, darker, Glow, lighter, lit, metal, primary, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { drip, PAINTS, splat, tin } from './splatter';

/**
 * The Paint Works: the ruined factory round the paintball field. A giant tin has tipped over on its roof, and the paint that
 * came out has dried on the way down. Where all of it stands is worked out in engine/sim/places/splatter.ts.
 */

const BRICK = 0xb5664e, OLD = darker(BRICK, 0.22), IRON = 0x5a6670, ROOF = 0x4f6a73, GLASS = 0x5f7f8a;
/** Paint that still shines after dark. */
const bright = (c: number): Paint => ({ c, glow: Glow.lamp, shine: 0.45 });
const wet = (c: number): Paint => ({ c, shine: 0.45 });

/** A few bricks in other shades, for lack of a texture. The wall faces +z. */
function bricks(s: Sculpt, x: number, y: number, z: number, w: number, h: number, many: number, seed: number) {
  if (!s.fine) return;
  const r = rng(seed * 13 + 5);
  for (let i = 0; i < many; i++) s.box(x + (r() - 0.5) * (w - 0.6), y + Math.floor((r() * (h - 0.3)) / 0.28) * 0.28, z, 0.5, 0.22, 0.05, i % 2 ? darker(BRICK, 0.14) : lighter(BRICK, 0.14), { bevel: 0 });
}

/** A tall factory window with a round top, in a wall that faces +z. Some have lost their glass. */
function pane(s: Sculpt, x: number, y: number, z: number, w: number, h: number, broken = false) {
  const top: V2[] = [];
  for (let i = 0; i <= (s.mid ? 6 : 3); i++) { const a = (i / (s.mid ? 6 : 3)) * Math.PI; top.push([(Math.cos(a) * w) / 2, h - w * 0.32 + Math.sin(a) * w * 0.32]); }
  s.slab(x, y, z, [[-w / 2, 0], [w / 2, 0], ...top], 0.14, broken ? 0x23292f : { c: GLASS, glow: Glow.window, shine: 0.5 }, { bevel: 0 });
  if (!s.mid) return;
  s.box(x, y - 0.22, z + 0.05, w + 0.4, 0.22, 0.4, C.stoneLight, { bevel: 0.03 });
  const bars = broken ? 2 : 3;
  for (let i = 1; i < bars; i++) s.box(x - w / 2 + (i / bars) * w, y, z + 0.09, 0.08, h - 0.3, 0.06, C.ink, { bevel: 0 });
  for (let k = 1; k < 4; k++) s.box(x, y + (k / 4) * h, z + 0.09, w, 0.08, 0.06, C.ink, { bevel: 0 });
}

/** Paint over the edge of a roof or a wall that faces +z. */
function overflow(s: Sculpt, x: number, y: number, z: number, wide: number, long: number, paints: readonly Paint[], seed: number) {
  const r = rng(seed * 29 + 3), n = Math.max(3, Math.round(wide / 0.95));
  for (let i = 0; i < n; i++) {
    const c = paints[Math.floor((i / n) * paints.length)], px = x - wide / 2 + ((i + 0.5) / n) * wide, fat = 0.42 + r() * 0.14, d = long * (0.3 + r() * 0.7);
    s.tube([[px, y + 0.1, z - 0.7], [px, y + 0.16, z], [px, y - 0.4, z + 0.16], [px, y - d, z + 0.14]], [fat, fat, fat * 0.9, fat * 0.62], c, { seg: 7, flat: 0.45 });
  }
}

/** Half the width of a stretch of the walkway in front, and how far out from the middle of the field its own middle is. */
export const WALK = { half: 3.93, front: 3.7, out: 66, y: 3.2, rows: 4, rise: 0.55, deep: 1.15, first: 2.45 };

/**
 * One of fifty stretches of the wall round the field: brick below, and above it a walkway with four steps for people to watch
 * from, behind a net. A paint pipe runs all the way round. The field is at +z.
 */
export function worksWalk(s: Sculpt, v: number) {
  const { half, front, y: Y, rows, rise, deep, first, out } = WALK, r = rng(v * 17 + 1);
  s.box(0, 0, front - 0.45, half * 2, Y, 0.9, BRICK, { bevel: 0.02, shade: [0.72, 1.02] });
  bricks(s, 0, 0.3, front + 0.01, half * 2 - 1.2, Y - 0.8, 26, v + 3);
  // Piers, and between them either an arch that was bricked up or the mouth of a drain.
  for (const x of [-half + 0.3, half - 0.3]) s.box(x, 0, front - 0.35, 0.66, Y + 0.12, 1, OLD, { bevel: 0.03, shade: [0.72, 1.05] });
  s.box(0, Y - 0.2, front - 0.35, half * 2, 0.32, 1.1, C.stoneLight, { bevel: 0.03 });
  if (v % 2) {
    s.at(0.6, 1.9, front, () => { s.lathe(0, -0.3, 0, [[0.62, 0], [0.62, 0.62], [0.46, 0.62], [0.46, 0.2], [0, 0.2]], metal(IRON, 0.4), { seg: 16 }); }, { rx: Math.PI / 2 });
    s.tube([[0.6, 1.62, front + 0.1], [0.6, 1.45, front + 0.36], [0.6, 0.6, front + 0.42], [0.6, 0.02, front + 0.5]], [0.3, 0.28, 0.24, 0.36], primary(), { seg: 8, flat: 0.6, smooth: 8 });
    s.ball(0.6, 0, front + 0.75, [0.95, 0.06, 0.62], primary(), { seg: 12 });
  } else if (s.mid) {
    s.slab(0, 0, front + 0.02, [[-1.5, 0], [1.5, 0], [1.5, 1.5], [1.05, 2.2], [0, 2.5], [-1.05, 2.2], [-1.5, 1.5]], 0.12, OLD, { bevel: 0.01 });
    splat(s, -0.2, 1.25, front + 0.12, 0, 0.62, PAINTS[(v + 1) % 5], v + 50);
  }
  for (let i = 0; i < (s.mid ? 7 : 2); i++) splat(s, -3 + r() * 6, 0.5 + r() * 2, front + 0.03, 0, 0.16 + r() * 0.2, PAINTS[(i + v) % 5], v * 9 + i);
  // The walkway in steps, open underneath.
  for (let i = 0; i < rows; i++) s.box(0, Y + 0.12 + i * rise - 0.3, first - i * deep, half * 2, 0.3, deep, i % 2 ? C.wood : darker(C.wood, 0.12), { bevel: 0.02 });
  s.box(0, 0, first - rows * deep + 0.3, half * 2, Y + rows * rise + 1.1, 0.3, OLD, { bevel: 0.02, shade: [0.7, 1] });
  // The outside: piers, bricked-up arches, and in places the paint has come over the top.
  s.at(0, 0, first - rows * deep + 0.14, () => {
    const H = Y + rows * rise + 1.1;
    for (const x of [-half + 0.35, half - 0.35]) s.box(x, 0, 0, 0.8, H + 0.15, 0.6, BRICK, { bevel: 0.03, shade: [0.72, 1.05] });
    s.box(0, H - 0.1, 0, half * 2, 0.3, 0.7, C.stoneLight, { bevel: 0.03 });
    s.slab(0, 0, 0.02, [[-1.9, 0], [1.9, 0], [1.9, 2.8], [1.35, 3.8], [0, 4.25], [-1.35, 3.8], [-1.9, 2.8]], 0.12, BRICK, { bevel: 0.01 });
    if (v === 1) overflow(s, 0.2, H + 0.1, 0.3, 3.4, 4.2, [{ ...primary(), shine: 0.45 }], v + 8);
    else if (v === 3) pane(s, 0, 1.1, 0.1, 2.2, 2.7, true);
    else splat(s, 0.1, 2.2, 0.12, 0, 0.95, primary(), v + 70);
    bricks(s, 0, 0.3, 0.01, half * 2 - 1.6, H - 0.9, 16, v + 9);
  }, { ry: Math.PI });
  // A rail to lean on, and the net that keeps the paint off everybody.
  s.box(0, Y + 1, front - 0.12, half * 2, 0.09, 0.09, C.yellow, { bevel: 0.01 });
  if (s.mid) for (let i = 0; i < 5; i++) s.box(-half + 0.8 + i * 1.6, Y + 0.1, front - 0.12, 0.06, 0.9, 0.06, C.yellow, { bevel: 0 });
  const top = Y + 5.1;
  for (const x of [-half + 0.1, half - 0.1]) {
    s.box(x, Y, front - 0.1, 0.16, 5.2, 0.16, IRON, { bevel: 0.02 });
    // The arm of the lamp above the crowd.
    if (s.mid) s.tube([[x, top, front - 0.1], [x, top + 0.75, front - 0.5], [x, top + 0.8, front - 1.4]], 0.06, IRON, { seg: 5 });
  }
  s.box(0, top, front - 0.1, half * 2, 0.05, 0.05, C.ink, { bevel: 0 });
  if (s.mid) {
    const n = s.fine ? 9 : 5;
    for (let i = 1; i < n; i++) s.box(-half + (i / n) * half * 2, Y + 1.1, front - 0.1, 0.018, 4, 0.018, C.ink, { bevel: 0 });
    for (let i = 1; i < (s.fine ? 5 : 3); i++) s.box(0, Y + 1.1 + i * (s.fine ? 0.8 : 1.3), front - 0.1, half * 2, 0.018, 0.018, C.ink, { bevel: 0 });
  }
  // The pipe, on brackets along the back wall, with a leak here and there.
  const back = first - rows * deep + 0.75, high = Y + rows * rise + 1.75;
  s.tube([[-half - 0.45, high, back - 0.5], [half + 0.45, high, back - 0.5]], 0.5, primary(), { seg: 12, caps: 'none' });
  for (const x of [-half + 0.1, half * 0.2]) s.at(x, high, back - 0.5, () => s.cyl(0, -0.12, 0, 0.62, 0.62, 0.24, metal(IRON, 0.4), { seg: 12 }), { rz: Math.PI / 2 });
  for (let i = 0; i < (s.mid ? 6 : 2); i++) drip(s, -half + 0.6 + r() * (half * 2 - 1.2), high - 0.35, back - 0.06 + r() * 0.1, 0.4 + r() * 1.3, 0.09, primary());
  // Floodlights.
  s.at(half - 0.1, top + 0.75, front - 1.45, () => { s.box(0, -0.35, 0, 0.9, 0.55, 0.3, C.ink, { bevel: 0.04 }); s.box(0, -0.3, 0.16, 0.76, 0.43, 0.06, lit(0xfff0c4), { bevel: 0 }); }, { rx: 0.5 });
  if (v === 2) {
    // A roof of corrugated iron with holes in it, over the last two rows.
    const n = s.mid ? 8 : 2;
    for (let i = 0; i < n; i++) if (!s.mid || (i !== 2 && i !== 5)) s.at(-half + ((i + 0.5) / n) * half * 2, high + 1.5, back + 0.9, () => s.box(0, 0, 0, (half * 2) / n + 0.02, 0.06, 2.9, i % 2 ? ROOF : darker(ROOF, 0.12), { bevel: 0 }), { rx: 0.16 });
    for (const x of [-half + 0.4, half - 0.4]) s.box(x, high - 0.6, back - 0.1, 0.14, 2.3, 0.14, IRON, { bevel: 0.01 });
  }
  if (v === 3 && s.mid) for (let i = 0; i < 6; i++) s.blob(-3 + i * 1.2, high + 0.55 + r() * 0.3, back - 0.7, [0.8, 0.5 + r() * 0.3, 0.6], i % 2 ? C.leaf : C.leafDark, { seed: i + v, detail: 1 });
  // Wider at the back than in front, so that they make a ring.
  s.warp((x, y, z) => [x * ((out - z) / (out - front)), y, z]);
}

/** A hall with a saw-tooth roof. The field is at +z. Its right side has come down in one of the three shapes. */
export function worksHall(s: Sculpt, v: number) {
  const W = 21, D = 17, H = 11, bay = 7, r = rng(v * 7 + 2), F = D / 2;
  const ruined = v === 1 ? 2 : v === 2 ? 0 : -1;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * bay, down = i === ruined;
    if (down) {
      // Jagged walls, a floor full of rubble, and the iron frame of the roof that was here.
      const tops = [8.5, 6.4, 7.1, 4.2, 3.4, 5.2, 2.6];
      tops.forEach((h, k) => s.box(x - 3 + k, 0, F - 0.4, 1.02, h, 0.8, BRICK, { bevel: 0.02, shade: [0.72, 1.02] }));
      const side = i === 2 ? 1 : -1;
      [7.5, 5.8, 3.2, 4.6, 6.5].forEach((h, k) => s.box(x + side * 3.1, 0, F - 2.4 - k * 3.2, 0.8, h, 3.25, OLD, { bevel: 0.02, shade: [0.72, 1] }));
      s.box(x, 0, -F + 0.4, bay, 8.5, 0.8, OLD, { bevel: 0.02 });
      if (s.mid) {
        for (const z of [F - 1.5, 0, -F + 1.5]) {
          s.tube([[x - 3.4, H, z], [x + 3.3, H, z], [x + 3.3, H + 4.2, z], [x - 3.4, H, z]], 0.13, IRON, { seg: 5 });
          s.box(x + side * 3.1, 0, z, 0.26, H, 0.26, IRON, { bevel: 0.02 });
        }
        for (let k = 0; k < 14; k++) s.blob(x + (r() - 0.5) * 6, 0.3, F + 0.6 + r() * 2.2 - (k % 3) * 3, [0.5 + r() * 0.6, 0.35 + r() * 0.4, 0.5 + r() * 0.5], k % 3 ? OLD : BRICK, { facet: true, seed: k, detail: 1 });
        for (let k = 0; k < 4; k++) s.blob(x - 1.5 + k * 1.3, 1.4 + r() * 2, -2 - r() * 3, [1.5, 1.8, 1.5], k % 2 ? C.leaf : C.leafDark, { seed: k + 4, detail: 1 });
      }
      continue;
    }
    s.box(x, 0, 0, bay + 0.02, H, D, BRICK, { bevel: 0.02, shade: [0.74, 1.02] });
    // One tooth of the roof: glass on its steep side, which leans out over the next.
    s.slab(x, H, 0, [[-bay / 2, 0], [bay / 2, 0], [bay / 2, 4.6]], D, BRICK, { bevel: 0 });
    s.at(x, H, 0, () => s.slab(0, 0.05, 0, [[-bay / 2 - 0.15, 0], [bay / 2 + 0.1, 4.65], [bay / 2 + 0.1, 4.95], [-bay / 2 - 0.15, 0.3]], D + 0.6, ROOF, { bevel: 0 }));
    s.box(x + bay / 2 + 0.06, H + 0.6, 0, 0.12, 3.5, D - 1, { c: GLASS, glow: Glow.window, shine: 0.5 }, { bevel: 0 });
    if (s.mid) for (let k = 0; k < 6; k++) s.box(x + bay / 2 + 0.14, H + 0.5, -D / 2 + 1 + k * 3, 0.1, 3.7, 0.12, C.ink, { bevel: 0 });
    if (s.mid) s.at(x + 1.5, H + 1.55, F + 0.02, () => { s.at(0, 0, 0, () => s.cyl(0, 0, 0, 0.85, 0.85, 0.16, { c: GLASS, glow: Glow.window, shine: 0.5 }, { seg: 14, bevel: 0 }), { rx: Math.PI / 2 }); s.box(0, -0.85, 0.16, 0.08, 1.7, 0.06, C.ink, { bevel: 0 }); s.box(0, -0.04, 0.16, 1.7, 0.08, 0.06, C.ink, { bevel: 0 }); });
    // Tall windows above, and something different at the foot of each bay.
    for (const k of [-1, 1]) pane(s, x + k * 1.6, 5.1, F + 0.03, 2, 4.6, r() < 0.3);
    bricks(s, x, 0.4, F + 0.01, bay - 1, 4, 12, v * 3 + i);
    if ((i + v) % 2) { s.box(x, 0, F + 0.02, 4.2, 3.7, 0.2, IRON, { bevel: 0.02 }); if (s.mid) for (let k = 0; k < 8; k++) s.box(x, 0.25 + k * 0.43, F + 0.14, 4, 0.07, 0.05, darker(IRON, 0.2), { bevel: 0 }); splat(s, x + 0.4, 1.9, F + 0.18, 0, 1, PAINTS[(i + v + 1) % 5], v * 5 + i); }
    else for (const k of [-1, 1]) pane(s, x + k * 1.6, 0.9, F + 0.03, 1.9, 2.9, k < 0);
  }
  for (let i = 0; i <= 3; i++) if (i !== ruined && i !== ruined + 1) s.box(-W / 2 + i * bay, 0, F + 0.1, 0.8, H + 0.3, 0.5, OLD, { bevel: 0.04, shade: [0.74, 1.05] });
  const from = ruined === 0 ? 1 : 0, wide = ruined < 0 ? 3 : 2;
  s.box((from + wide / 2 - 1.5) * bay, H - 0.45, F + 0.12, wide * bay, 0.6, 0.6, C.stoneLight, { bevel: 0.04 });
  s.box((from + wide / 2 - 1.5) * bay, 4.2, F + 0.08, wide * bay, 0.35, 0.4, C.stoneLight, { bevel: 0.03 });
  // One tooth is full to the brim.
  const wetBay = ruined < 0 ? 2 : 1;
  overflow(s, (wetBay - 1) * bay, H + 0.1, F + 0.35, bay - 0.6, 6.4, [wet(PAINTS[(v + 1) % 5]), wet(PAINTS[(v + 3) % 5])], v + 1);
  s.grounded(1.4);
}

/** Straight strokes for each letter, on a grid 0.6 wide and 1 high. */
const LETTERS: Record<string, { w: number; strokes: V2[][] }> = {
  P: { w: 0.58, strokes: [[[0, 0], [0, 1], [0.4, 1], [0.56, 0.87], [0.56, 0.62], [0.4, 0.48], [0, 0.48]]] },
  A: { w: 0.66, strokes: [[[0, 0], [0.33, 1], [0.66, 0]], [[0.14, 0.34], [0.52, 0.34]]] },
  I: { w: 0.05, strokes: [[[0.02, 0], [0.02, 1]]] },
  N: { w: 0.6, strokes: [[[0, 0], [0, 1], [0.6, 0], [0.6, 1]]] },
  T: { w: 0.62, strokes: [[[0, 1], [0.62, 1]], [[0.31, 1], [0.31, 0]]] },
  W: { w: 0.86, strokes: [[[0, 1], [0.2, 0], [0.43, 0.72], [0.66, 0], [0.86, 1]]] },
  O: { w: 0.62, strokes: [[[0.18, 0], [0, 0.2], [0, 0.8], [0.18, 1], [0.44, 1], [0.62, 0.8], [0.62, 0.2], [0.44, 0], [0.18, 0]]] },
  R: { w: 0.58, strokes: [[[0, 0], [0, 1], [0.4, 1], [0.56, 0.87], [0.56, 0.64], [0.4, 0.5], [0, 0.5]], [[0.28, 0.5], [0.58, 0]]] },
  K: { w: 0.58, strokes: [[[0, 0], [0, 1]], [[0.56, 1], [0, 0.42]], [[0.16, 0.58], [0.58, 0]]] },
  S: { w: 0.56, strokes: [[[0.56, 0.86], [0.42, 1], [0.14, 1], [0, 0.86], [0, 0.66], [0.14, 0.53], [0.42, 0.47], [0.56, 0.34], [0.56, 0.14], [0.42, 0], [0.14, 0], [0, 0.14]]] },
};

/** Writes in thick strokes of paint that light up after dark. `x` is the middle, y the foot of the letters. */
function write(s: Sculpt, words: string, x: number, y: number, z: number, high: number) {
  const gap = 0.3, wide = [...words].reduce((w, l) => w + (LETTERS[l]?.w ?? 0.3) + gap, -gap);
  let at = x - (wide * high) / 2, n = 0;
  for (const l of words) {
    const letter = LETTERS[l];
    if (letter) {
      const c = bright(PAINTS[n++ % 5]);
      for (const stroke of letter.strokes) for (let i = 1; i < stroke.length; i++) s.tube([stroke[i - 1], stroke[i]].map(([u, v]): V3 => [at + u * high, y + v * high, z]), high * 0.085, c, { seg: 6 });
      // Each has run a little.
      const [foot] = letter.strokes.at(-1)!.filter(([, v]) => v < 0.1);
      if (s.mid && foot) drip(s, at + foot[0] * high, y, z, high * (0.15 + (n % 3) * 0.14), high * 0.06, c);
    }
    at += ((letter?.w ?? 0.3) + gap) * high;
  }
}

/** The way in, 9 m wide: brick between two tins as tall as houses, the name of the place, and the roller that wrote it. It faces +z, and the field is behind it. */
export function worksGate(s: Sculpt) {
  const D = 5.4;
  s.both((side) => {
    s.box(12.6, 0, 0, 5.9, 5.6, D, BRICK, { bevel: 0.04, shade: [0.74, 1.03] });
    s.box(12.6, 5.5, 0, 6.1, 0.4, D + 0.3, C.stoneLight, { bevel: 0.04 });
    for (const z of [-1, 1]) s.at(0, 0, 0, () => { bricks(s, 12.9, 0.4, D / 2 + 0.01, 4, 4.4, 14, 5 + side); pane(s, 13.1, 1.5, D / 2 + 0.03, 2, 3); }, { ry: 0, s: [1, 1, z] });
    const c = PAINTS[side > 0 ? 0 : 1];
    tin(s, 8.1, 0, 0, 3.05, 11, { paint: wet(c), seg: 30 });
    for (const a of [0, Math.PI]) splat(s, 8.1, 5.6, a ? -3.12 : 3.12, a, 1.5, c, side + 4);
    // Over the brim, on all sides.
    const r = rng(side + 9);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + r() * 0.2, x = Math.sin(a), z = Math.cos(a), long = 1.4 + r() * 3.6; s.tube([[8.1 + x * 2.7, 10.95, z * 2.7], [8.1 + x * 3.15, 11.08, z * 3.15], [8.1 + x * 3.3, 10.6, z * 3.3], [8.1 + x * 3.24, 11 - long, z * 3.24]], [0.4, 0.42, 0.4, 0.34], wet(c), { seg: 7 }); }
    // The brick that carries the sign.
    s.slab(0, 0, 0, [...Array.from({ length: 9 }, (_, i): V2 => [Math.sin((i / 8) * 1.571) * 4.9, 2.8 + Math.cos((i / 8) * 1.571) * 4.9]), [4.9, 0], [5.3, 0], [5.3, 10.2], [0, 10.2]], 2.4, BRICK, { bevel: 0.03 });
    if (s.mid) for (let i = 0; i < 8; i++) { const a = 0.1 + i * 0.196; s.at(Math.sin(a) * 5.15, 2.8 + Math.cos(a) * 5.15, 0, () => s.box(0, 0, 0, 0.92, 0.8, i % 2 ? 2.75 : 2.6, i % 2 ? C.stoneLight : C.stone, { bevel: 0.04, centre: true }), { rz: -a }); }
    for (const z of [-1.5, 1.5]) s.at(4.4, 4.4, z, () => { s.cyl(0, 0, 0, 0.12, 0.2, 0.3, C.ink, { seg: 8 }); s.ball(0, -0.12, 0, 0.24, lit(C.lampLight), { seg: 10 }); });
    s.moving(Motion.flag, [14.4, 9.6, 0], () => { s.cyl(14.4, 5.9, 0, 0.09, 0.06, 4.4, C.white, { seg: 6 }); s.slab(14.4, 9.1, 0, [[0, -0.9], [0, 0.9], [2.4, 0.2], [2.4, -0.2]], 0.04, PAINTS[side > 0 ? 2 : 4], { bevel: 0.005 }); });
  });
  s.box(0, 10.1, 0, 10.8, 0.45, 2.8, C.stoneLight, { bevel: 0.05 });
  // The sign stands on an iron frame, and can be read from both sides.
  for (const y of [11.6, 14.5]) s.box(0, y, 0, 20.6, 0.16, 0.16, IRON, { bevel: 0.02 });
  for (let i = 0; i < 7; i++) s.box(-9.9 + i * 3.3, 10.5, 0, 0.16, 4.1, 0.16, IRON, { bevel: 0.02 });
  for (let i = 0; i < 5; i++) s.box(0, 11.42 + i * 0.66, 0, 20.9, 0.62, 0.12, i % 2 ? 0x2c3a44 : 0x27333c, { bevel: 0.02 });
  for (const back of [0, Math.PI]) s.at(0, 0, 0, () => write(s, 'PAINT WORKS', 0, 11.85, 0.32, 2.45), { ry: back });
  // The roller lies across the top of it.
  s.at(0.6, 17, 0, () => {
    s.at(0, 0, 0, () => { s.cyl(0, -4.6, 0, 1.25, 1.25, 9.2, wet(PAINTS[3]), { seg: 22, bevel: 0.25 }); s.cyl(0, -4.9, 0, 0.5, 0.5, 9.8, C.steel, { seg: 12 }); }, { rz: Math.PI / 2 });
    s.tube([[4.85, 0, 0], [6.2, 0, 0], [6.4, 0.5, 0], [6.4, 2.7, 0], [5.9, 3, 0], [0.8, 3, 0], [0.3, 3.4, 0], [0.3, 4.4, 0]], 0.2, metal(C.steel, 0.7), { seg: 8 });
    s.lathe(0.3, 4.2, 0, [[0.3, 0], [0.5, 0.4], [0.42, 2.2], [0.56, 3.6], [0.3, 4.2], [0, 4.25]], C.red, { seg: 14, smooth: true });
    const r = rng(4);
    for (let i = 0; i < 9; i++) drip(s, -4.1 + i * 1.02, -0.9, 0.55 + r() * 0.3, 0.8 + r() * 1.5, 0.24, wet(PAINTS[3]));
  }, { rz: 0.05 });
  for (const x of [-3.6, 4]) s.box(x, 14.5, 0, 0.3, 1.5, 0.9, IRON, { bevel: 0.03 });
  s.grounded(1.2);
}

/** How far the tin is tipped, where its middle is, and its size. */
const TIPPED = { y: 29.5, z: -4, r: 9, half: 10.5, by: 0.44 };

/** The landmark: a tin as large as an apartment block, tipped over on the roof of the mixing hall, with a frozen waterfall of every colour. It pours towards +z. */
export function worksTin(s: Sculpt) {
  const { y, z, r: R, half, by } = TIPPED, r = rng(3), roof = 14;
  // The hall underneath.
  s.box(0, 0, -10, 26, roof, 19, BRICK, { bevel: 0.05, shade: [0.72, 1.03] });
  for (const y of [roof - 0.6, 6.2]) s.box(0, y, -10, 26.6, 0.7, 19.6, C.stoneLight, { bevel: 0.05 });
  for (let i = 0; i < 5; i++) s.box(-13 + i * 6.5, 0, -0.45, 1.1, roof, 0.7, OLD, { bevel: 0.05, shade: [0.72, 1.05] });
  for (const x of [-9.75, -3.25, 3.25, 9.75]) { pane(s, x, 7.6, -0.45, 3.4, 5.2, x === 3.25); pane(s, x, 1.2, -0.45, 3.2, 4.4, x === -9.75); }
  for (const side of [-1, 1]) s.at(side * 13, 0, -10, () => { for (const x of [-5.5, 0, 5.5]) { pane(s, x, 7.6, 0.05, 3, 5.2); pane(s, x, 1.2, 0.05, 3, 4.2, x === 0); } }, { ry: (side * Math.PI) / 2 });
  // The iron cradle that it broke loose from.
  for (const [cz, top] of [[-1.5, 19.6], [-11, 23.6]] as const) {
    for (const x of [-7, -3.5, 3.5, 7]) s.box(x, roof, cz, 0.6, top - roof + (Math.abs(x) > 5 ? 2.6 : 0.5), 0.6, IRON, { bevel: 0.05 });
    s.box(0, roof + 1.6, cz, 15.4, 0.6, 0.7, IRON, { bevel: 0.05 });
    if (s.mid) for (const k of [-1, 1]) s.tube([[k * 7, roof, cz], [k * 3.5, top, cz]], 0.2, IRON, { seg: 5 });
  }
  if (s.mid) for (const x of [-7, 7]) s.tube([[x, roof + 0.4, -1.5], [x, 24, -11]], 0.24, IRON, { seg: 5 });

  s.at(0, y, z, () => {
    const H = half;
    // Outside, over the rim, and down the inside to its floor.
    s.lathe(0, -H, 0, [[0, 0], [R + 0.35, 0], [R + 0.35, 0.8], [R, 1.1], [R, H * 2 - 1.1], [R + 0.45, H * 2 - 0.8], [R + 0.45, H * 2], [R - 0.5, H * 2], [R - 0.5, 1.2], [0, 1.2]], metal(0xc3ccd2, 0.55), { seg: 48 });
    s.cyl(0, -H + 3.4, 0, R + 0.06, R + 0.06, H * 2 - 7, C.cream, { seg: 48, open: true });
    for (const at of [-H + 3.4, H - 4.2]) s.cyl(0, at, 0, R + 0.12, R + 0.12, 0.6, C.ink, { seg: 48, open: true });
    // A splat of every colour on the label, as large as a bus.
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.2; splat(s, Math.sin(a) * (R + 0.1), 0.4, Math.cos(a) * (R + 0.1), a, 2.4, PAINTS[i % 5], i + 7); }
    // Its floor and its lower side have never been clean.
    for (let i = 0; i < 7; i++) s.at((i % 3 - 1) * 4.2 + (i > 2 ? 1.4 : 0), -H + 1.24, (Math.floor(i / 3) - 1) * 3.9, () => splat(s, 0, 0, 0, 0, 2.1, PAINTS[(i * 2) % 5], i + 30), { rx: -Math.PI / 2 });
    for (const x of [-R - 0.3, R + 0.3]) s.ball(x, H - 5, 0, 0.8, metal(C.steelDark, 0.6), { seg: 12 });
    // The wire handle has swung over the top.
    s.tube([[-R - 0.4, H - 5, 0], [-R - 0.2, H - 9, -7], [-5, H - 12.5, -11.4], [0, H - 13.4, -12.4], [5, H - 12.5, -11.4], [R + 0.2, H - 9, -7], [R + 0.4, H - 5, 0]], 0.3, metal(C.steelDark, 0.6), { seg: 8, smooth: 26 });
  }, { rx: Math.PI / 2 + by });

  // The lowest point of the rim, from where the paint falls.
  const lip = { y: y - Math.sin(by) * half - Math.cos(by) * (R - 0.5), z: z + Math.cos(by) * half - Math.sin(by) * (R - 0.5) };
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 2.75, up = R - Math.sqrt(R * R - x * x), c = bright(PAINTS[i]);
    const ly = lip.y + up * Math.cos(by), lz = lip.z + up * Math.sin(by), sway = Math.sin(i * 2.3) * 0.5;
    s.tube([
      [x * 0.96, ly + 6.6, lz - 12.4], [x, ly + 1.1, lz - 2], [x, ly + 0.7, lz + 0.6], [x + sway * 0.4, ly - 2.4, lz + 2.5], [x * 1.05 + sway, ly * 0.62, lz + 3.9],
      [x * 1.12 + sway, ly * 0.3, lz + 5], [x * 1.2, 1.6, lz + 6.2], [x * 1.3, 0.2, lz + 8.4],
    ], [1.5, 1.62, 1.6, 1.5, 1.55, 1.65, 1.8, 2], c, { seg: 12, smooth: 26, flat: 0.34 });
    // Strands that came down beside it, and some that never got that far.
    for (let k = 0; k < (s.mid ? 3 : 1); k++) {
      const sx = x + (k - 1) * 1.15 + 0.3, long = k === 1 ? 6 + r() * 5 : 3 + r() * 8, thick = 0.24 + r() * 0.2;
      s.tube([[sx, ly + 0.5, lz + 1.2 + k * 0.2], [sx, ly - 1.4, lz + 2.8], [sx, ly - long * 0.6, lz + 3.7], [sx, ly - long, lz + 4.1]], [thick, thick * 0.8, thick * 0.7, thick * 1.5], c, { seg: 7, smooth: 8 });
    }
    // The pool, in tongues that reach the edge of the field.
    let px = x * 1.3, pz = lz + 8;
    for (let k = 0; k < 7; k++) { const size = 3.1 - k * 0.22; s.ball(px, 0, pz, [size, 0.62 - k * 0.07, size * 0.95], c, { seg: 16 }); px += (i - 2) * 0.42 + (r() - 0.5) * 0.9; pz += 1.75 + r() * 0.5; }
    // The splash, just as it was.
    for (let k = 0; k < (s.mid ? 5 : 2); k++) {
      const a = (k / 5 - 0.4) * 2.4 + (i - 2) * 0.35, reach = 1.6 + r() * 1.8, h = 2 + r() * 3, bx = x * 1.25 + Math.sin(a) * 1.4, bz = lz + 7.4 + Math.cos(a) * 1.5;
      s.tube([[bx, 0.2, bz], [bx + Math.sin(a) * reach * 0.35, h * 0.6, bz + Math.cos(a) * reach * 0.35], [bx + Math.sin(a) * reach, h, bz + Math.cos(a) * reach]], [0.62, 0.34, 0.2], c, { seg: 8, smooth: 6 });
      s.ball(bx + Math.sin(a) * reach * 1.05, h + 0.15, bz + Math.cos(a) * reach * 1.05, 0.34 + r() * 0.2, c, { seg: 9 });
    }
  }
}

/** A chimney in the colour of a team, which it has been smoking for as long as anybody remembers. */
export const CHIMNEY = 44;
export function worksChimney(s: Sculpt, v: number) {
  s.box(0, 0, 0, 7, 5, 7, BRICK, { bevel: 0.05, shade: [0.72, 1.02] });
  s.box(0, 4.8, 0, 7.6, 0.6, 7.6, C.stoneLight, { bevel: 0.06 });
  const at = (y: number) => 2.7 - ((y - 5) / (CHIMNEY - 5)) * 1.05;
  s.lathe(0, 0, 0, [[at(5), 5], [at(40), 40], [at(40) + 0.45, 41], [at(40) + 0.45, 42.6], [at(40) + 0.2, 43], [at(40) + 0.2, CHIMNEY], [1.1, CHIMNEY], [1.1, CHIMNEY - 1.6], [0, CHIMNEY - 1.6]], BRICK, { seg: 22, shade: [0.8, 1.05] });
  for (const [y, h] of [[24, 3.4], [31, 3.4], [38, 2]]) s.lathe(0, 0, 0, [[at(y) + 0.05, y], [at(y + h) + 0.05, y + h]], bright3(), { seg: 22 });
  for (const y of [12, 18]) s.lathe(0, y, 0, [[at(y), 0], [at(y) + 0.16, 0.1], [at(y) + 0.16, 0.5], [at(y), 0.6]], IRON, { seg: 22 });
  const r = rng(v + 31);
  for (let i = 0; i < (s.mid ? 11 : 5); i++) {
    const a = i * 0.57 + r() * 0.3, x = Math.sin(a), z = Math.cos(a), long = 3 + r() * 9;
    s.tube([[x * 1.5, CHIMNEY, z * 1.5], [x * (at(40) + 0.4), CHIMNEY + 0.12, z * (at(40) + 0.4)], [x * (at(40) + 0.62), 42, z * (at(40) + 0.62)], [x * (at(CHIMNEY - long) + 0.12), CHIMNEY - long, z * (at(CHIMNEY - long) + 0.12)]], [0.3, 0.32, 0.32, 0.24], bright3(), { seg: 6 });
  }
  if (s.mid) for (const x of [-0.28, 0.28]) s.tube([[x, 5, at(5) + 0.16], [x, 40, at(40) + 0.16]], 0.05, IRON, { seg: 4 });
  if (s.fine) for (let y = 5.5; y < 40; y += 0.8) s.box(0, y, at(y) + 0.16, 0.56, 0.05, 0.05, IRON, { bevel: 0 });
}
const bright3 = (): Paint => ({ ...primary(), glow: Glow.lamp });

/** The water tower, painted like a tin. */
export function worksTower(s: Sculpt) {
  const R = 5.2, foot = 17, H = 9.5;
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.tube([[x * 4.4, 0, z * 4.4], [x * 3.1, foot, z * 3.1]], 0.32, IRON, { seg: 7, caps: 'flat' });
  if (s.mid) for (const [y, k] of [[0.4, 4.35], [5.8, 3.95], [11.2, 3.5]] as const) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => {
    const up = k - 0.42;
    s.tube([[-k, y, k], [up, y + 5.2, up]], 0.1, IRON, { seg: 4 });
    s.tube([[k, y, k], [-up, y + 5.2, up]], 0.1, IRON, { seg: 4 });
    s.box(0, y + 5.1, up, up * 2, 0.22, 0.22, IRON, { bevel: 0.02 });
  }, { ry: (i * Math.PI) / 2 });
  s.cyl(0, 0, 0, 0.7, 0.7, foot, C.steel, { seg: 12 });
  s.cyl(0, foot - 0.4, 0, R + 1, R + 1, 0.4, C.wood, { seg: 30 });
  if (s.mid) for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; s.box(Math.sin(a) * (R + 0.9), foot, Math.cos(a) * (R + 0.9), 0.08, 1, 0.08, C.yellow, { bevel: 0 }); }
  s.lathe(0, foot + 0.95, 0, [[R + 0.86, 0], [R + 0.94, 0], [R + 0.94, 0.1], [R + 0.86, 0.1]], C.yellow, { seg: 30 });
  tin(s, 0, foot, 0, R, H, { paint: wet(PAINTS[1]), seg: 36 });
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + 0.4; splat(s, Math.sin(a) * (R + 0.1), foot + 4.6, Math.cos(a) * (R + 0.1), a, 2, PAINTS[1], i + 60); }
  const r = rng(12);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + r() * 0.15, x = Math.sin(a), z = Math.cos(a), long = 1.6 + r() * 4.6; s.tube([[x * (R - 0.4), foot + H - 0.05, z * (R - 0.4)], [x * (R + 0.2), foot + H + 0.14, z * (R + 0.2)], [x * (R + 0.4), foot + H - 0.6, z * (R + 0.4)], [x * (R + 0.26), foot + H - long, z * (R + 0.26)]], [0.45, 0.48, 0.46, 0.38], bright(PAINTS[1]), { seg: 7 }); }
  // The handle stands up, with the light for aircraft on top of it.
  s.tube([[-R - 0.2, foot + H - 1.6, 0], [-R * 0.92, foot + H + 3, 0], [-R * 0.5, foot + H + 5.4, 0], [0, foot + H + 6.2, 0], [R * 0.5, foot + H + 5.4, 0], [R * 0.92, foot + H + 3, 0], [R + 0.2, foot + H - 1.6, 0]], 0.2, metal(C.steelDark, 0.6), { seg: 8, smooth: 20 });
  s.ball(0, foot + H + 6.5, 0, 0.35, lit(0xff5a4a, Glow.pulse), { seg: 10 });
}

/** Three tins that nobody ever came to fetch, as large as houses. */
export function worksTins(s: Sculpt) {
  tin(s, -3.9, 0, 0.6, 3.6, 7.4, { label: wet(PAINTS[2]), seg: 28 });
  tin(s, 3.9, 0, -0.4, 3.6, 7.4, { label: wet(PAINTS[4]), seg: 28 });
  tin(s, -0.2, 7.45, 0.1, 3.5, 7.2, { paint: bright(PAINTS[0]), seg: 28 });
  splat(s, -0.2, 11, 3.7, 0, 1.7, PAINTS[0], 3);
  for (const [x, z] of [[-3.9, 4.35], [3.9, 3.35]]) splat(s, x, 3.7, z, 0, 1.5, C.cream, 5);
  const r = rng(6);
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, x = Math.sin(a), z = Math.cos(a), long = 1 + r() * 4; s.tube([[x * 3.1 - 0.2, 14.6, z * 3.1 + 0.1], [x * 3.65 - 0.2, 14.8, z * 3.65 + 0.1], [x * 3.75 - 0.2, 14.2, z * 3.75 + 0.1], [x * 3.68 - 0.2, 14.6 - long, z * 3.68 + 0.1]], [0.36, 0.4, 0.38, 0.3], bright(PAINTS[0]), { seg: 7 }); }
}

/** A storage tank for one colour, with a ladder and a pipe to the ring. */
export function worksTank(s: Sculpt, v: number) {
  const R = 1.95, H = 12, r = rng(v + 21);
  s.cyl(0, 0, 0, R + 0.25, R + 0.2, 0.5, C.stone, { seg: 20 });
  s.lathe(0, 0.5, 0, [[R, 0], [R, H], [R * 0.7, H + 0.75], [0.4, H + 1.05], [0, H + 1.05]], C.cream, { seg: 22, shade: [0.74, 1.05] });
  s.cyl(0, 3.4, 0, R + 0.03, R + 0.03, 6, primary(), { seg: 22, open: true });
  for (const y of [1.6, 3.3, 9.4, 11.6]) s.lathe(0, y, 0, [[R, 0], [R + 0.12, 0.05], [R + 0.12, 0.2], [R, 0.25]], metal(IRON, 0.4), { seg: 22 });
  s.tube([[0, H + 1.4, 0], [0, H + 2.2, 0], [0, H + 2.2, 1.6], [0, H + 1.6, 2.35], [0, 8, 2.35]], 0.3, primary(), { seg: 8 });
  for (let i = 0; i < (s.mid ? 9 : 4); i++) { const a = r() * 6.3; drip(s, Math.sin(a) * (R + 0.06), H + 0.4, Math.cos(a) * (R + 0.06), 0.8 + r() * 2.6, 0.17, primary()); }
}

/** The lid of the giant tin. It landed on its edge, and leans against something behind it. */
export function worksLid(s: Sculpt) {
  s.at(0, 8.9, 0, () => {
    s.lathe(0, -0.4, 0, [[0, 0], [9.1, 0], [9.4, 0.25], [9.4, 0.9], [8.7, 0.9], [8.5, 0.45], [6.5, 0.45], [6.2, 0.75], [0, 0.75]], metal(0xc3ccd2, 0.55), { seg: 44 });
    s.ball(-1.2, 0.72, -1.4, [4.2, 0.22, 3.6], wet(PAINTS[2]), { seg: 18 });
    s.ball(2.2, 0.72, 1.6, [2.9, 0.26, 3.2], wet(PAINTS[0]), { seg: 16 });
    for (let i = 0; i < 6; i++) s.tube([[-3.4 + i * 1.4, 0.85, 2 + (i % 2)], [-3.4 + i * 1.4, 0.85, 4.6 + (i % 3) * 1.1]], [0.6, 0.45], wet(i < 3 ? PAINTS[2] : PAINTS[0]), { seg: 7, flat: 0.4 });
  }, { rx: Math.PI / 2 - 0.3 });
}

/** A brush the height of a church, stuck in the ground by its bristles, leaning. */
export function worksBrush(s: Sculpt) {
  s.at(0, 0, 0, () => {
    // Bristles, spread by the fall.
    for (let i = 0; i < (s.mid ? 13 : 6); i++) { const n = s.mid ? 12 : 5, k = i / n - 0.5; s.tube([[k * 6.6, -0.4, Math.sin(i * 2.1) * 0.5], [k * 5.2, 3.4, 0], [k * 4.8, 7.2, 0]], [0.62, 0.52, 0.4], i % 2 ? wet(PAINTS[1]) : wet(darker(PAINTS[1], 0.1)), { seg: 6, flat: 1.5 }); }
    s.box(0, 6.8, 0, 5.7, 3.2, 1.7, metal(C.gold, 0.65), { bevel: 0.2 });
    for (const y of [7.4, 9.1]) s.box(0, y, 0, 5.85, 0.22, 1.85, metal(C.brass, 0.6), { bevel: 0.05 });
    s.tube([[0, 9.8, 0], [0, 12, 0], [0, 15, 0], [0, 21, 0], [0, 25, 0]], [2.5, 1.5, 0.95, 1.15, 0.8], C.red, { seg: 18, smooth: 14, flat: 0.55 });
    splat(s, 0.3, 16.5, 0.6, 0, 0.9, PAINTS[2], 8);
  }, { rx: -0.3, rz: 0.14 });
}

/** Four metres of net, taller than anybody can shoot. */
export function splatNet(s: Sculpt, v: number) {
  const H = 5.4;
  s.box(-2, 0, 0, 0.16, H + 0.1, 0.16, IRON, { bevel: 0.02 });
  s.ball(-2, H + 0.2, 0, 0.16, PAINTS[v % 5], { seg: 8 });
  for (const y of [0.12, H]) s.box(0, y, 0, 4, 0.05, 0.05, C.ink, { bevel: 0 });
  if (!s.mid) return;
  const n = s.fine ? 8 : 5;
  for (let i = 1; i < n; i++) s.box(-2 + (i / n) * 4, 0.12, 0, 0.018, H - 0.12, 0.018, C.ink, { bevel: 0 });
  for (let i = 1; i < n; i++) s.box(0, 0.12 + (i / n) * (H - 0.12), 0, 4, 0.018, 0.018, C.ink, { bevel: 0 });
}
