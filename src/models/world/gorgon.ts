import { WASH } from '../../engine/games/cookoff/gaze';
import { KITCHEN, LANES, POT, RINGS, SHELF, SLICE, UNIT } from '../../engine/games/cookoff/kitchen';
import { C, darker, Glow, lighter, lit, metal, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { bits, plate, pot } from './kitchen';
import { fishShape } from './props';

/**
 * The Gorgon's Kitchen: a stadium inside a giant copper pot, on a giant ring of gas. First what people cook at, which can be
 * used from both long sides, then the floor and the stage, then the pot, in slices that face the middle.
 */

const COPPER = metal(0xd0824c, 0.62), BRIGHT = metal(0xe89a5e, 0.7), DEEP = metal(0x9c5a34, 0.5);
const STEEL = metal(0xbcc6cc, 0.7), DULL = metal(0x8d989f, 0.6), IRON = 0x353c43, BRASS = metal(C.gold, 0.7);
const ENAMEL = 0xf2ead8, SAGE = 0x7fae9a, TEAL = 0x2f7f80, CHERRY = 0xc8402f, TILE_A = 0xddbf95, TILE_B = 0xb8704f, SNAKE = 0x4f9a4a;
const { w: W, d: D, low: H, tall: TALL } = UNIT;

/** A cupboard with a worktop, the same from both sides. */
function base(s: Sculpt, body: Paint, top: Paint, { doors = 3, knob = BRASS, door }: { doors?: number; knob?: Paint; door?: Paint } = {}) {
  s.box(0, 0, 0, W - 0.16, 0.1, D - 0.2, IRON, { bevel: 0.01 });
  s.box(0, 0.09, 0, W - 0.04, H - 0.16, D - 0.08, body, { bevel: 0.03, shade: [0.8, 1] });
  s.box(0, H - 0.08, 0, W, 0.08, D, top, { bevel: 0.022 });
  if (!s.mid) return;
  for (const z of [-1, 1]) for (let i = 0; i < doors; i++) {
    const w = (W - 0.2) / doors, x = (i - (doors - 1) / 2) * w;
    s.box(x, 0.15, z * (D / 2 - 0.035), w - 0.07, H - 0.32, 0.03, door ?? body, { bevel: 0.012 });
    s.box(x, H - 0.235, z * (D / 2 - 0.01), w * 0.45, 0.025, 0.03, knob, { bevel: 0.008 });
  }
}

/** A frying pan: `what` is in it. */
function pan(s: Sculpt, r: number, c: Paint, turn: number, what: 'eggs' | 'steak' | 'greens') {
  s.lathe(0, 0, 0, [[0, 0], [r * 0.8, 0], [r, 0.07], [r * 0.95, 0.07], [r * 0.77, 0.02], [0, 0.02]], c, { seg: 16 });
  s.tube([[Math.sin(turn) * r * 0.95, 0.055, Math.cos(turn) * r * 0.95], [Math.sin(turn) * r * 2.15, 0.12, Math.cos(turn) * r * 2.15]], [0.022, 0.03], C.ink, { seg: 6 });
  if (!s.mid) return;
  if (what === 'eggs') for (const [x, z] of [[-0.06, 0.05], [0.08, -0.04]]) { s.ball(x, 0.03, z, [0.085, 0.012, 0.075], C.white, { seg: 9 }); s.ball(x, 0.042, z, 0.032, C.yellow, { seg: 7 }); }
  if (what === 'steak') { s.ball(0, 0.045, 0, [0.14, 0.03, 0.1], 0x8a4630, { seg: 10 }); s.ball(0.05, 0.075, 0, [0.03, 0.015, 0.03], C.yellow, { seg: 6 }); }
  if (what === 'greens') for (let i = 0; i < 7; i++) s.ball(Math.sin(i * 2.4) * r * 0.5, 0.05, Math.cos(i * 2.4) * r * 0.5, 0.05, [C.leaf, C.red, C.orange][i % 3], { seg: 6 });
}

/** A ring of gas under a pot. */
const gas = (s: Sculpt, r: number) => {
  s.cyl(0, 0, 0, r * 0.8, r * 0.75, 0.025, IRON, { seg: 12, bevel: 0.004 });
  if (s.mid) s.lathe(0, 0.02, 0, [[r * 0.98, 0], [r * 1.08, 0.035], [r * 0.9, 0.07], [r * 0.84, 0.02]], lit(0x4aa0ff, Glow.always), { seg: 14 });
};

export function stove(s: Sculpt) {
  base(s, CHERRY, STEEL, { doors: 2 });
  // Ovens behind glass, on both sides.
  if (s.mid) for (const z of [-1, 1]) for (const x of [-0.5, 0.5]) s.box(x, 0.24, z * (D / 2 - 0.018), 0.6, 0.24, 0.025, lit(0xe08a3a, Glow.always), { bevel: 0.01 });
  if (s.fine) for (const z of [-1, 1]) for (let i = 0; i < 6; i++) s.at(-0.75 + i * 0.3, H - 0.115, z * (D / 2 - 0.02), () => s.cyl(0, 0, 0, 0.03, 0.026, 0.04, BRASS, { seg: 8 }), { rx: z * Math.PI / 2 });
  for (const [x, z, k] of [[-0.68, 0.24, 0], [-0.62, -0.24, 1], [0.08, 0.02, 2], [0.72, 0.24, 3], [0.7, -0.24, 4]] as const) s.at(x, H, z, () => {
    if (k === 2) { gas(s, 0.3); s.at(0, 0.05, 0, () => { pot(s, 0.3, 0.4, COPPER, 0xd9a03a); bits(s, 0.3, 0.34, 3); }); return; }
    gas(s, 0.19);
    s.at(0, 0.045, 0, () => (k === 0 ? pan(s, 0.2, IRON, 5.3, 'eggs') : k === 4 ? pan(s, 0.2, IRON, 2.2, 'steak') : pot(s, 0.17, 0.2, k === 1 ? STEEL : TEAL, k === 1 ? 0xb8432f : 0x8fae4a)));
  });
}

export function grill(s: Sculpt) {
  base(s, IRON, metal(0x4a535a, 0.5), { doors: 3, knob: STEEL, door: 0x454d55 });
  s.box(0, H - 0.01, 0, W - 0.24, 0.07, D - 0.22, 0x23272c, { bevel: 0.01 });
  s.box(0, H + 0.045, 0, W - 0.36, 0.02, D - 0.34, lit(0xff6a24, Glow.pulse), { bevel: 0 });
  const n = s.fine ? 20 : s.mid ? 11 : 0;
  for (let i = 0; i < n; i++) s.box((i / (n - 1) - 0.5) * (W - 0.34), H + 0.075, 0, 0.024, 0.024, D - 0.26, 0x2c3238, { bevel: 0 });
  const r = rng(5);
  for (let i = 0; i < 8; i++) s.at(-0.84 + (i % 4) * 0.56 + r() * 0.06, H + 0.12, i < 4 ? -0.2 : 0.2, () => {
    if (i % 3 === 2) {
      s.tube([[-0.24, 0, 0], [0.24, 0, 0]], 0.008, C.woodLight, { seg: 4 });
      for (let k = 0; k < 5; k++) s.ball(-0.16 + k * 0.08, 0, 0, [0.04, 0.05, 0.05], [C.red, 0xc98a4a, C.leaf, C.yellow, 0xc98a4a][k], { seg: 7 });
    } else if (i % 3) { for (const k of [-0.05, 0.05]) s.tube([[-0.15, 0, k], [0, 0.02, k], [0.15, 0, k]], 0.036, 0xb5532f, { seg: 7 }); }
    else { s.ball(0, 0, 0, [0.17, 0.045, 0.12], 0x7a3a26, { seg: 11 }); if (s.fine) for (const k of [-0.07, 0, 0.07]) s.box(k, 0.034, 0, 0.018, 0.014, 0.18, 0x3a1d16, { bevel: 0 }); }
  }, { ry: (r() - 0.5) * 0.9 });
}

export function fryer(s: Sculpt) {
  base(s, STEEL, DULL, { doors: 4, knob: CHERRY });
  for (const x of [-0.52, 0.52]) {
    s.box(x, H - 0.03, 0, 0.9, 0.07, 0.84, IRON, { bevel: 0.02 });
    s.box(x, H + 0.02, 0, 0.8, 0.035, 0.74, { c: 0xe2a02c, shine: 0.6 }, { bevel: 0.004 });
    if (s.mid) for (let i = 0; i < 6; i++) s.ball(x - 0.3 + ((i * 0.37) % 0.62), H + 0.055, -0.26 + ((i * 0.23) % 0.54), 0.03 + (i % 3) * 0.01, 0xf6d57a, { seg: 6 });
  }
  // One basket is in, the other hangs up to drip.
  for (const [x, y, z, side] of [[-0.52, H + 0.06, 0.12, 1], [0.52, H + 0.3, -0.12, -1]] as const) s.at(x, y, z, () => {
    s.box(0, 0, 0, 0.42, 0.2, 0.42, metal(0x6d777e, 0.5), { bevel: 0.02, taper: 1.12 });
    s.tube([[0, 0.2, side * 0.2], [0, 0.3, side * 0.5]], 0.018, C.ink, { seg: 5 });
    const n = s.fine ? 22 : s.mid ? 9 : 0, r = rng(9);
    for (let i = 0; i < n; i++) s.at((r() - 0.5) * 0.34, 0.2 + r() * 0.09, (r() - 0.5) * 0.34, () => s.box(0, 0, 0, 0.034, 0.034, 0.2, i % 4 ? 0xf2c14e : 0xe0a63a, { bevel: 0, centre: true }), { ry: r() * 3, rx: r() - 0.5 });
  });
  s.box(1.03, H, 0, 0.08, 0.55, 0.08, STEEL, { bevel: 0.01 });
  s.box(0.62, H + 0.5, 0, 0.88, 0.05, 0.06, STEEL, { bevel: 0.01 });
}

export function board(s: Sculpt) {
  base(s, SAGE, C.woodLight, { doors: 3 });
  s.box(-0.5, H, 0.16, 0.86, 0.05, 0.56, C.wood, { bevel: 0.015 });
  s.box(0.58, H, -0.14, 0.8, 0.05, 0.56, 0xb98352, { bevel: 0.015 });
  if (!s.mid) { s.box(0.5, H, 0, 0.7, 0.14, 0.4, C.leaf); s.box(-0.5, H, 0, 0.7, 0.14, 0.4, C.orange); return; }
  // A carrot, half of it sliced, onions, a cabbage and a fish.
  s.at(-0.72, H + 0.09, 0.18, () => { s.tube([[0, 0, 0], [0.32, 0, 0]], [0.028, 0.05], C.orange, { seg: 8 }); s.ball(0.36, 0.02, 0, [0.05, 0.04, 0.04], C.leaf, { seg: 6 }); });
  for (let i = 0; i < 5; i++) s.at(-0.34 + i * 0.06, H + 0.055, 0.26 + (i % 2) * 0.05, () => s.cyl(0, 0, 0, 0.042, 0.042, 0.012, C.orange, { seg: 8, bevel: 0 }));
  s.at(0.6, H + 0.14, -0.14, () => fishShape(s, 0x7fa9b8, 0.62), { ry: Math.PI / 2 + 0.15, rz: 1.45 });
  s.blob(0.05, H + 0.14, 0.3, [0.17, 0.15, 0.17], 0x9ccc6a, { seed: 4, detail: 1, lumps: 0.1 });
  for (const [x, z, c] of [[0.42, 0.34, CHERRY], [0.6, 0.38, CHERRY], [0.8, 0.3, C.yellow], [-0.3, -0.34, 0xc58ab0], [-0.5, -0.38, 0xe9dcc4], [-0.72, -0.32, 0x7a4f8c], [-0.12, -0.3, C.leaf]] as const) s.ball(x, H + 0.075, z, 0.082, c, { seg: 9 });
  // Knives in their block.
  s.at(1, H, 0.34, () => { s.box(0, 0, 0, 0.14, 0.22, 0.16, C.woodDark, { bevel: 0.015, lean: [0, -0.05] }); for (let i = 0; i < 3; i++) s.box(-0.04 + i * 0.04, 0.22, -0.05, 0.024, 0.1, 0.03, C.ink, { bevel: 0.006 }); });
}

export function sink(s: Sculpt) {
  base(s, TEAL, ENAMEL, { doors: 4 });
  for (const x of [-0.55, 0.35]) {
    s.box(x, H - 0.005, 0, 0.78, 0.03, 0.78, STEEL, { bevel: 0.012 });
    s.box(x, H + 0.012, 0, 0.66, 0.02, 0.66, { c: 0x7cc4d8, shine: 0.9 }, { bevel: 0.004 });
  }
  s.tube([[-0.1, H, 0], [-0.1, H + 0.55, 0], [-0.22, H + 0.68, 0], [-0.42, H + 0.62, 0], [-0.44, H + 0.5, 0]], 0.032, BRASS, { seg: 8, smooth: 14 });
  if (!s.mid) return;
  for (const k of [-1, 1]) s.tube([[-0.1, H + 0.12, 0], [-0.1, H + 0.14, k * 0.12]], 0.02, BRASS, { seg: 6 });
  // Washed greens on one side, a stack of plates on the other.
  for (let i = 0; i < 6; i++) s.ball(0.18 + (i % 3) * 0.17, H + 0.05, -0.16 + Math.floor(i / 3) * 0.3, [0.09, 0.06, 0.09], i % 2 ? C.leaf : C.red, { seg: 7 });
  for (let i = 0; i < 7; i++) s.cyl(0.93, H + i * 0.026, (i % 2) * 0.012, 0.13, 0.17, 0.022, i % 3 ? C.white : 0x9fc6d6, { seg: 12, bevel: 0.004 });
  s.blob(-0.62, H + 0.05, 0.1, [0.2, 0.07, 0.18], 0xf4f8fa, { seed: 2, detail: 1, lumps: 0.2 });
}

export function bakery(s: Sculpt) {
  base(s, 0xe5b7a0, { c: 0xf4efe6, shine: 0.3 }, { doors: 3 });
  // Dough under the pin, loaves, and a cake that somebody has great plans for.
  s.cyl(-0.42, H, 0.1, 0.34, 0.32, 0.03, 0xf0ddb4, { seg: 18, bevel: 0.01 });
  s.at(-0.42, H + 0.09, 0.1, () => { s.tube([[-0.26, 0, 0], [0.26, 0, 0]], 0.06, C.woodLight, { seg: 9, caps: 'flat' }); s.tube([[-0.38, 0, 0], [0.38, 0, 0]], 0.022, C.wood, { seg: 6 }); }, { ry: 0.4 });
  s.at(0.55, H, 0.02, () => {
    s.cyl(0, 0, 0, 0.2, 0.08, 0.05, STEEL, { seg: 14 });
    s.cyl(0, 0.05, 0, 0.29, 0.3, 0.02, STEEL, { seg: 18, bevel: 0.004 });
    for (const [y, r, c] of [[0.07, 0.25, 0xf2b8c4], [0.21, 0.18, C.cream], [0.33, 0.11, 0xf2b8c4]] as const) { s.cyl(0, y, 0, r, r, 0.13, c, { seg: 18, bevel: 0.02 }); if (s.mid) for (let i = 0; i < 9; i++) s.ball(Math.sin(i * 0.698) * r, y + 0.125, Math.cos(i * 0.698) * r, 0.03, C.white, { seg: 6 }); }
    s.ball(0, 0.5, 0, 0.045, CHERRY, { seg: 8 });
  });
  if (!s.mid) return;
  for (let i = 0; i < 3; i++) s.at(-0.86 + i * 0.03, H + 0.07, -0.3 + i * 0.16, () => s.ball(0, 0, 0, [0.17, 0.075, 0.07], 0xcf8f45, { seg: 9, shade: [0.8, 1.15] }));
  for (let i = 0; i < 4; i++) plate(s, -0.3 + i * 0.02, H + i * 0.03, -0.32, 'pie');
  s.cyl(1, H, -0.32, 0.1, 0.11, 0.2, TEAL, { seg: 10 });
  s.ball(1, H + 0.2, -0.32, [0.09, 0.03, 0.09], C.white, { seg: 8 });
}

export function crates(s: Sculpt) {
  const r = rng(3), stuff: [number, number][] = [[C.orange, 0.09], [C.red, 0.085], [0x9ccc6a, 0.12], [0xb98a4a, 0.08], [C.yellow, 0.09], [0x7a4f8c, 0.1]];
  for (let i = 0; i < 6; i++) s.at(-0.73 + (i % 3) * 0.73, 0, i < 3 ? -0.28 : 0.28, () => {
    const low = (i * 7) % 3 === 1, h = low ? 0.34 : 0.68;
    for (let y = 0; y < h - 0.01; y += 0.34) {
      s.box(0, y, 0, 0.66, 0.32, 0.5, i % 2 ? C.woodLight : C.wood, { bevel: 0.012, shade: [0.8, 1] });
      if (s.mid) for (const z of [-0.255, 0.255]) for (const k of [0.05, 0.19]) s.box(0, y + k, z, 0.68, 0.085, 0.014, i % 2 ? lighter(C.woodLight, 0.15) : lighter(C.wood, 0.12), { bevel: 0.004 });
    }
    const [c, size] = stuff[i], n = s.fine ? 9 : s.mid ? 6 : 0;
    if (!n) s.box(0, h, 0, 0.56, 0.12, 0.42, c);
    for (let k = 0; k < n; k++) s.ball(-0.2 + (k % 3) * 0.2 + r() * 0.03, h + 0.03 + r() * 0.04, -0.13 + Math.floor(k / 3) * 0.13 * (s.fine ? 1 : 2), size, k % 4 === 3 ? darker(c, 0.12) : c, { seg: 8 });
    if (low && s.mid) { s.blob(0, 0.52, 0, [0.22, 0.2, 0.18], 0xe3cfa4, { seed: i, detail: 1, lumps: 0.06 }); s.ball(0, 0.73, 0, [0.06, 0.05, 0.05], 0xe3cfa4, { seg: 7 }); }
  }, { ry: (r() - 0.5) * 0.08 });
}

export function fridge(s: Sculpt) {
  const c = 0x9fd3c4;
  s.box(0, 0, 0, W - 0.2, 0.12, D - 0.2, IRON, { bevel: 0.02 });
  s.box(0, 0.1, 0, W, TALL - 0.35, D - 0.06, c, { bevel: 0.14, shade: [0.86, 1.04] });
  for (const z of [-1, 1]) {
    // Two doors, one of them glass with the light on.
    s.box(-0.54, 0.2, z * (D / 2 - 0.03), 0.98, TALL - 0.6, 0.06, lighter(c, 0.12), { bevel: 0.03 });
    s.box(0.54, 0.2, z * (D / 2 - 0.03), 0.98, TALL - 0.6, 0.06, STEEL, { bevel: 0.03 });
    s.box(0.54, 0.32, z * (D / 2 - 0.005), 0.8, TALL - 0.84, 0.05, lit(0xa9d6de, Glow.always), { bevel: 0.01 });
    if (!s.mid) continue;
    for (const k of [-1, 1]) s.tube([[k * 0.1, 0.9, z * (D / 2 + 0.005)], [k * 0.1, 0.95, z * (D / 2 + 0.06)], [k * 0.1, 1.55, z * (D / 2 + 0.06)], [k * 0.1, 1.6, z * (D / 2 + 0.005)]], 0.022, STEEL, { seg: 6 });
    for (let y = 0; y < 3; y++) {
      s.box(0.54, 0.4 + y * 0.55, z * (D / 2 + 0.018), 0.78, 0.025, 0.02, C.white, { bevel: 0 });
      for (let i = 0; i < 4; i++) s.ball(0.27 + i * 0.18, 0.51 + y * 0.55, z * (D / 2 + 0.01), [0.075, 0.085 + ((i + y) % 3) * 0.03, 0.03], [CHERRY, C.white, C.yellow, C.leafDark, 0xe59a6a][(i * 2 + y) % 5], { seg: 7 });
    }
    // Magnets, and somebody's drawing of the chef.
    s.box(-0.62, 1.35, z * (D / 2 + 0.004), 0.3, 0.36, 0.012, C.white, { bevel: 0.002 });
    s.ball(-0.62, 1.52, z * (D / 2 + 0.012), [0.08, 0.09, 0.008], SNAKE, { seg: 8 });
    for (const [x, y, k] of [[-0.62, 1.7, CHERRY], [-0.35, 1.5, C.yellow], [-0.3, 1.12, C.orange], [-0.75, 1.0, TEAL]] as const) s.ball(x, y, z * (D / 2 + 0.01), [0.035, 0.035, 0.015], k, { seg: 7 });
  }
  s.at(-0.4, TALL - 0.26, 0, () => { s.cyl(0, 0, 0, 0.3, 0.34, 0.16, C.woodLight, { seg: 12 }); if (s.mid) for (let i = 0; i < 5; i++) s.tube([[-0.16 + i * 0.08, 0.12, -0.18], [-0.2 + i * 0.1, 0.24, 0], [-0.16 + i * 0.08, 0.14, 0.2]], 0.04, C.yellow, { seg: 6, smooth: 5 }); });
  s.box(0.52, TALL - 0.26, 0, 0.6, 0.26, 0.5, CHERRY, { bevel: 0.03 });
}

export function ovens(s: Sculpt) {
  // A brick oven with a mouth on both sides, and a copper hood.
  s.box(0, 0, 0, W, 0.5, D, C.stoneDark, { bevel: 0.05 });
  s.box(0, 0.48, 0, W, 1.3, D - 0.08, C.brick, { bevel: 0.06, shade: [0.86, 1.05] });
  const arch: V2[] = [[-0.55, 0]];
  for (let i = 0; i <= 8; i++) arch.push([-Math.cos((i / 8) * Math.PI) * 0.55, 0.32 + Math.sin((i / 8) * Math.PI) * 0.42]);
  arch.push([0.55, 0]);
  for (const z of [-1, 1]) {
    s.slab(0, 0.62, z * (D / 2 - 0.05), arch.map(([x, y]): V2 => [x * 1.2, y * 1.16]), 0.12, C.stoneLight, { bevel: 0.01 });
    s.slab(0, 0.62, z * (D / 2 + 0.008), arch, 0.04, lit(0xc24a18, Glow.always), { bevel: 0 });
    s.box(0, 0.52, z * (D / 2 + 0.03), 1.4, 0.1, 0.2, C.stone, { bevel: 0.03 });
    if (!s.mid) continue;
    for (const [x, h] of [[-0.34, 0.34], [-0.12, 0.5], [0.12, 0.6], [0.34, 0.42]]) s.ball(x, 0.62 + h * 0.4, z * (D / 2 + 0.03), [0.12, h * 0.5, 0.02], lit(h > 0.45 ? C.yellow : C.orange, Glow.always), { seg: 8 });
    s.at(-0.2, 0.64, z * (D / 2 + 0.05), () => { s.cyl(0, 0, 0, 0.24, 0.25, 0.03, 0xdfa24c, { seg: 12, bevel: 0.01 }); for (let i = 0; i < 5; i++) s.ball(Math.sin(i * 1.3) * 0.13, 0.035, Math.cos(i * 1.3) * 0.1, [0.035, 0.012, 0.035], i % 2 ? CHERRY : C.cream, { seg: 6 }); }, { s: [1, 1, 0.45] });
    if (s.fine) for (let i = 0; i < 9; i++) s.box(((i * 0.43) % 1.9) - 0.95, 0.62 + ((i * 0.31) % 1), z * (D / 2 - 0.035), 0.24, 0.1, 0.03, i % 2 ? darker(C.brick, 0.15) : lighter(C.brick, 0.12), { bevel: 0.01 });
  }
  s.box(0, 1.76, 0, W + 0.06, 0.12, D + 0.04, COPPER, { bevel: 0.03 });
  s.box(0, 1.88, 0, W - 0.1, 0.5, D - 0.1, COPPER, { bevel: 0.03, taper: [0.36, 0.5] });
  s.box(0, 2.36, 0, 0.72, 0.24, 0.5, BRIGHT, { bevel: 0.03 });
}

/** Right across a lane, `SHELF.w` along x. */
export function shelf(s: Sculpt) {
  const { w, d } = SHELF, r = rng(12), jars = [TEAL, C.cream, C.coral, C.yellow, 0x8fae4a, CHERRY, 0xc58ab0];
  for (const x of [-w / 2 + 0.06, 0, w / 2 - 0.06]) s.box(x, 0, 0, 0.1, TALL, d, STEEL, { bevel: 0.015 });
  for (let k = 0; k < 4; k++) {
    const y = 0.12 + k * 0.62;
    s.box(0, y, 0, w, 0.06, d, k % 2 ? C.woodLight : C.wood, { bevel: 0.012 });
    // A board down the middle, so that nobody looks through.
    s.box(0, y, 0, w - 0.08, 0.6, 0.05, 0x5d6b70, { bevel: 0 });
    if (!s.mid) { s.box(0, y + 0.06, 0, w - 0.3, 0.34, d - 0.2, jars[k]); continue; }
    for (const z of [-0.24, 0.24]) for (let i = 0; i < 9; i++) {
      const x = -w / 2 + 0.26 + i * 0.35, c = jars[Math.floor(r() * jars.length)], h = 0.18 + r() * 0.2;
      if (Math.abs(x) < 0.12) continue;
      if ((i + k) % 4 === 0) s.at(x, y + 0.06, z, () => pot(s, 0.14, 0.2, r() < 0.5 ? COPPER : STEEL, 0x5d4a3a));
      else { s.cyl(x, y + 0.06, z, 0.095, 0.1, h, c, { seg: 9 }); s.cyl(x, y + 0.06 + h, z, 0.075, 0.07, 0.04, C.woodDark, { seg: 8 }); }
    }
  }
  s.box(0, TALL - 0.06, 0, w, 0.06, d, STEEL, { bevel: 0.012 });
}

// --- The floor and the stage ------------------------------------------------------

/** Tiles from the stage to the wall, and dark bands under the counters. */
export function floor(s: Sculpt) {
  const y = 0.03, bands = RINGS.map((r) => [r - D / 2 - 0.12, r + D / 2 + 0.12] as const);
  const flat = (r0: number, r1: number, paint: Paint, up = 0, seg = 90) => s.lathe(0, 0, 0, [[r1, y + up], [r0, y + up]], paint, { seg });
  flat(5.4, KITCHEN.wall + 0.4, s.mid ? darker(TILE_B, 0.12) : 0xc99a74);
  for (const [r0, r1] of bands) flat(r0, r1, 0x6d5348, 0.012);
  if (!s.mid) return;
  LANES.forEach((_, lane) => {
    const from = lane ? bands[lane - 1][1] : 6.9, to = lane < RINGS.length ? bands[lane][0] : KITCHEN.wall, rows = Math.round((to - from) / 1.14);
    for (let i = 0; i < rows; i++) {
      const r0 = from + ((to - from) * i) / rows, r1 = from + ((to - from) * (i + 1)) / rows, n = Math.round((Math.PI * (r0 + r1)) / 1.14 / 2) * 2;
      // Only every other one is a tile of its own. What lies under them is the colour of the rest.
      for (let k = i % 2; k < n; k += 2) {
        const at = (r: number, j: number): V3 => { const a = ((k + j) / n) * Math.PI * 2, q = r === r0 ? r + 0.02 : r - 0.02; return [Math.sin(a) * q, y + 0.012, Math.cos(a) * q]; };
        s.sheet(at(r0, 0.02), at(r1, 0.02), at(r1, 0.98), at(r0, 0.98), TILE_A, { oneSided: true });
      }
    }
  });
  // The aisle that comes in from the south.
  const long = KITCHEN.wall - 7.4;
  s.box(0, y - 0.02, 7.4 + long / 2, 2.7, 0.045, long, CHERRY, { bevel: 0 });
  for (const k of [-1, 1]) s.box(k * 1.22, y - 0.02, 7.4 + long / 2, 0.14, 0.052, long, BRASS, { bevel: 0 });
}

/** A silver platter as large as a house. */
export function stage(s: Sculpt) {
  const h = KITCHEN.high, r = KITCHEN.stage;
  s.lathe(0, 0, 0, [[r + 1.5, 0], [r + 0.9, h * 0.42], [r - 0.1, h * 0.92], [r - 0.2, h]], STEEL, { seg: 56 });
  s.lathe(0, 0, 0, [[r - 0.2, h], [r - 0.45, h + 0.07], [r - 0.8, h + 0.01]], BRASS, { seg: 56 });
  s.lathe(0, 0, 0, [[r - 0.8, h + 0.01], [2.6, h]], metal(0xd9dfe2, 0.55), { seg: 48 });
  s.lathe(0, 0, 0, [[2.6, h + 0.004], [2.35, h + 0.004]], BRASS, { seg: 40 });
  s.lathe(0, 0, 0, [[2.35, h], [0, h]], metal(0xc3ccd1, 0.5), { seg: 40 });
  if (!s.mid) return;
  // Engraved: a snake that bites its own tail, and beads all round the edge.
  const n = 40;
  s.tube(Array.from({ length: n + 1 }, (_, i): V3 => { const a = 0.25 + (i / n) * 5.9, q = 3.7 + Math.sin(a * 9) * 0.22; return [Math.sin(a) * q, h, Math.cos(a) * q]; }), Array.from({ length: n + 1 }, (_, i) => 0.05 + 0.11 * Math.min(1, i / 9)), DULL, { seg: 6, flat: 0.25 });
  s.at(Math.sin(6.2) * 3.75, h, Math.cos(6.2) * 3.75, () => s.ball(0, 0, 0, [0.4, 0.05, 0.26], DULL, { seg: 12 }));
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2; s.ball(Math.sin(a) * (r + 0.75), h * 0.52, Math.cos(a) * (r + 0.75), 0.13, BRASS, { seg: 6 }); }
}

// --- The pot ------------------------------------------------------------------------

/** A slice stands this far out, and looks at the middle. */
export const OUT = 45;
const { rim: RIM, stands: ST } = POT, WALL = KITCHEN.wall, WALK = KITCHEN.walk, UP = KITCHEN.up, SKIN = KITCHEN.rim + 1.4;
const BACK = ST.r + ST.rows * ST.deep, TOP = ST.y + (ST.rows - 1) * ST.rise;

/** Something turned round the middle. Profiles go from the outside in, so that they face up and inwards. `from` and `to` are in slices. */
const ring = (s: Sculpt, profile: V2[], paint: Paint, { seg = 4, from = -0.5, to = 0.5 } = {}) => s.lathe(0, 0, OUT, profile, paint, { seg, arc: SLICE * (to - from), from: Math.PI - SLICE * to });
/** Work at a place on the ring: `along` in slices. In `fn`, -z is outwards and z = -r. */
const round = (s: Sculpt, along: number, fn: () => void) => s.at(0, 0, OUT, fn, { ry: -along * SLICE });

/** The wall round the floor, and the walk behind it. */
function wall(s: Sculpt, o: { from?: number; to?: number } = {}, back = WALK + 0.2) {
  ring(s, [[WALL + 0.35, UP], [WALL, UP], [WALL, 0]], ENAMEL, o);
  ring(s, [[WALL - 0.02, 0.24], [WALL - 0.05, 0.24], [WALL - 0.05, 0]], TEAL, o);
  ring(s, [[back, UP], [WALL + 0.3, UP]], 0xc9a27a, o);
  const from = o.from ?? -0.5, to = o.to ?? 0.5, n = Math.max(1, Math.round((to - from) * 5));
  if (s.mid) for (let i = 0; i < n * 2; i++) round(s, from + ((i + 0.5) / (n * 2)) * (to - from), () => s.box(0, i % 2 ? 0.3 : 0.62, -WALL + 0.012, 0.5, 0.28, 0.03, i % 2 ? SAGE : TEAL, { bevel: 0.006 }));
  // A copper rail, low enough to look over.
  for (const [y, r] of [[0.66, 0.045], [0.34, 0.025]]) s.tube(Array.from({ length: 5 }, (_, i): V3 => { const a = (from + ((to - from) * i) / 4) * SLICE; return [Math.sin(a) * (WALL + 0.18), UP + y, OUT - Math.cos(a) * (WALL + 0.18)]; }), r, COPPER, { seg: 6, caps: 'none' });
  for (let i = 0; i < n; i++) round(s, from + ((i + 0.5) / n) * (to - from), () => s.cyl(0, UP, -WALL - 0.18, 0.04, 0.03, 0.66, COPPER, { seg: 6 }));
}

/** Blue flames round the foot of the pot, and the iron it stands on. */
function burner(s: Sculpt, r: number, o: { from?: number; to?: number } = {}, size = 1) {
  const from = o.from ?? -0.5, to = o.to ?? 0.5, n = Math.max(1, Math.round((to - from) * (s.mid ? 6 : 3)));
  ring(s, [[r + 1.5, 0], [r + 1.4, 0.4], [r + 0.5, 0.45]], IRON, o);
  for (let i = 0; i < n; i++) round(s, from + ((i + 0.5) / n) * (to - from), () => s.at(0, 0.4, -r - 0.8, () => {
    if (!i && s.mid) s.at(r * SLICE * -0.08, -0.4, 0, () => s.box(0, 0, 0.1, 0.4, 1.5, 2.2, 0x2a3036, { bevel: 0.08, lean: [0, 0.3] }));
    s.moving(Motion.sway, [0, -3, 0], () => {
      s.lathe(0, 0, 0, [[0.34, 0], [0.42, 0.5], [0.26, 1.2], [0, 2.1]].map(([a, b]): V2 => [a * size, b * size]), lit(0x3f8cff, Glow.always), { seg: 7 });
      if (s.mid) s.lathe(0, 0, 0.2, [[0.24, 0], [0.27, 0.35], [0, 1.35]].map(([a, b]): V2 => [a * size, b * size]), lit(0xb9e2ff, Glow.always), { seg: 6 });
    });
  }));
}

/** The skin of the pot from its rolled rim to its foot, `low` for the part that is cut down round the way in. */
function skin(s: Sculpt, r: number, top: number, o: { from?: number; to?: number } = {}) {
  const outside = (profile: V2[], paint: Paint) => s.lathe(0, 0, OUT, profile, paint, { seg: 4, arc: SLICE * ((o.to ?? 0.5) - (o.from ?? -0.5)), from: Math.PI - SLICE * (o.to ?? 0.5) });
  const k = top / RIM;
  outside([[r - 2.6, 0.7], [r - 1, 1.5 * k + 0.5], [r - 0.1, 4 * k], [r + 0.15, 8 * k]], DEEP);
  outside([[r + 0.15, 8 * k], [r, top - 1.4], [r, top - 0.5]], COPPER);
  outside([[r, top - 0.5], [r + 0.55, top - 0.35], [r + 0.62, top + 0.15], [r + 0.2, top + 0.45], [r - 0.3, top + 0.3], [r - 0.5, top - 0.4]], BRIGHT);
}

/** With a stand in it. */
export function bay(s: Sculpt) {
  wall(s);
  ring(s, [[ST.r, ST.y], [WALK + 0.2, ST.y], [WALK + 0.2, UP]], ENAMEL);
  ring(s, [[WALK + 0.22, ST.y + 0.7], [WALK, ST.y + 0.7], [WALK, ST.y + 0.45], [WALK + 0.2, ST.y + 0.45]], CHERRY);
  if (s.lod === 2) ring(s, [[BACK, TOP], [ST.r, ST.y]], 0xb79873, { seg: 2 });
  else for (let i = ST.rows - 1; i >= 0; i--) {
    const front = ST.r + i * ST.deep, y = ST.y + i * ST.rise;
    ring(s, [[front + ST.deep, y], [front, y]], i % 2 ? 0xdcc3a0 : 0xcfae86, { seg: 2 });
    ring(s, [[front, y], [front, y - ST.rise]], TEAL, { seg: 2 });
  }
  // The inside of the pot, tinned as copper pots are, with a shelf of light under the rim.
  ring(s, [[SKIN - 0.5, RIM - 0.4], [BACK, RIM - 1.8], [BACK, TOP]], metal(0xc9c2b4, 0.35));
  ring(s, [[BACK, RIM - 1.95], [BACK - 0.25, RIM - 2], [BACK - 0.25, RIM - 2.3], [BACK, RIM - 2.35]], lit(0xffdca0, Glow.lamp));
  skin(s, SKIN, RIM);
  if (s.mid) for (let i = 0; i < 6; i++) round(s, (i + 0.5) / 6 - 0.5, () => s.ball(0, RIM - 2.4, -SKIN - 0.02, [0.24, 0.24, 0.14], BRIGHT, { seg: 8 }));
  burner(s, SKIN - 0.3);
  s.grounded(2, 0.8);
}

/** By the way in: only the wall, the walk, and the pot cut down to a low rim with herbs along it. */
export function low(s: Sculpt) {
  wall(s);
  const r = WALK + 1.7;
  ring(s, [[r, 3.1], [WALK + 0.3, 3.1], [WALK + 0.3, UP]], ENAMEL);
  skin(s, r, 3.4);
  burner(s, r - 0.2, {}, 0.45);
  const n = s.mid ? 6 : 3;
  for (let i = 0; i < n; i++) round(s, (i + 0.5) / n - 0.5, () => {
    s.blob(0, 3.45, -WALK - 0.95, [0.62, 0.42 + (i % 3) * 0.1, 0.5], [C.leaf, C.leafLight, 0x7fae6a][i % 3], { seed: i, detail: 1 });
    if (s.mid && i % 2) for (const k of [-0.25, 0.15]) s.ball(k, 3.8, -WALK - 0.75, 0.09, i % 4 === 1 ? CHERRY : C.yellow, { seg: 6 });
  });
  s.grounded(2, 0.8);
}

/** The end of the stands: a wall across, along z, with the outline of the pot. Its origin is `OUT` out as well. */
export function end(s: Sculpt) {
  const at = (r: number) => r - OUT;
  // Seen from the side: how far out it is to the right, and up.
  const line: V2[] = [[at(WALK + 0.1), 0], [at(WALK + 0.1), ST.y + 0.9], [at(BACK - 0.6), TOP + 1.4], [at(BACK), RIM], [at(SKIN + 0.2), RIM], [at(SKIN + 0.15), 8], [at(SKIN - 0.1), 4], [at(SKIN - 1), 1.9], [at(SKIN - 2.4), 0]];
  s.at(0, 0, 0, () => {
    s.slab(0, 0, 0, line, 0.7, COPPER, { bevel: 0.08 });
    s.tube([[at(WALK + 0.1), 0, 0], [at(WALK + 0.1), ST.y + 0.9, 0], [at(BACK - 0.6), TOP + 1.4, 0], [at(BACK), RIM, 0], [at(SKIN + 0.2), RIM, 0]], 0.42, BRIGHT, { seg: 8 });
    // A gauge on both sides: it is always too hot.
    for (const z of [-0.4, 0.4]) s.at(at(50), 4.6, z, () => {
      s.at(0, 0, 0, () => { s.cyl(0, -0.1, 0, 1.9, 1.9, 0.2, BRASS, { seg: 28 }); s.cyl(0, -0.13, 0, 1.6, 1.6, 0.26, C.cream, { seg: 28, bevel: 0.02 }); }, { rx: Math.PI / 2 });
      if (!s.mid) return;
      const out = Math.sign(z) * 0.16;
      for (let i = 0; i < 9; i++) { const a = -2.2 + i * 0.55; s.at(Math.sin(a) * 1.3, Math.cos(a) * 1.3, out, () => s.box(0, 0, 0, 0.1, 0.34, 0.04, i > 5 ? CHERRY : C.ink, { centre: true, bevel: 0 }), { rz: -a }); }
      s.at(0, 0, out * 1.2, () => s.box(0, 0, 0, 0.13, 1.15, 0.06, CHERRY, { bevel: 0.01 }), { rz: -1.9 });
      s.ball(0, 0, out * 1.2, [0.18, 0.18, 0.08], C.ink, { seg: 9 });
    });
  }, { ry: Math.PI / 2 });
}

/** The way in, with steps up to the walk on both sides, between a knife and a fork. It takes up three slices. */
export function gate(s: Sculpt) {
  const half = KITCHEN.gate, side = Math.asin(half / WALL) / SLICE, r = WALK + 1.7;
  for (const k of [-1, 1] as const) {
    const o = k < 0 ? { from: -1.5, to: -side } : { from: side, to: 1.5 };
    // The walk is narrower here: the steps run up behind it.
    wall(s, o, WALK - 1.7);
    const up = 0.98, n = 7;
    ring(s, [[WALK + 0.3, UP], [WALK - 1.8, UP]], 0xc9a27a, k < 0 ? { from: -1.5, to: -up } : { from: up, to: 1.5 });
    for (let i = 0; i < n; i++) { const a = side + ((up - side) * i) / n, b = side + ((up - side) * (i + 1)) / n, y = (UP * (i + 1)) / (n + 1), at = k < 0 ? { from: -b, to: -a } : { from: a, to: b }; ring(s, [[WALK + 0.3, y], [WALK - 1.75, y]], i % 2 ? C.stoneLight : 0xe0cba6, { seg: 1, ...at }); round(s, k * a, () => s.box(0, 0, -WALK + 0.72, 0.03, y, 2.1, C.stone, { bevel: 0 })); }
    ring(s, [[WALK - 1.7, UP], [WALK - 1.75, UP], [WALK - 1.75, 0]], TEAL, o);
    ring(s, [[r, 3.1], [WALK + 0.3, 3.1], [WALK + 0.3, 0]], ENAMEL, o);
    skin(s, r, 3.4, o);
    // Posts on either side, like the corks of two bottles.
    for (const [q, h] of [[WALL + 0.4, 2.3], [r - 0.6, 4.2]] as const) { s.box(k * (half + 0.25), 0, OUT - q, 0.7, h, 0.9, ENAMEL, { bevel: 0.06 }); s.box(k * (half + 0.25), h, OUT - q, 0.95, 0.22, 1.15, COPPER, { bevel: 0.05 }); s.ball(k * (half + 0.25), h + 0.55, OUT - q, 0.42, lit(0xffd890, Glow.lamp), { seg: 12 }); }
    s.box(k * (half + 0.15), 0, OUT - (WALL + WALK - 1.7) / 2, 0.3, UP + 0.02, WALK - 1.7 - WALL, ENAMEL, { bevel: 0.02 });
  }
  // The floor goes on through it.
  s.box(0, 0.01, OUT - 40.2, half * 2, 0.025, 9.6, TILE_B, { bevel: 0 });
  if (s.mid) for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) s.box((j - 2.5) * 1.12, 0.02, OUT - 36 - i * 1.13, 1.1, 0.025, 1.11, TILE_A, { bevel: 0 });
  s.box(0, 0.02, OUT - 40.2, 2.7, 0.04, 9.6, CHERRY, { bevel: 0 });
  // A knife and a fork, stuck in the ground outside.
  const z = OUT - 47.5;
  s.at(-9.4, 0, z, () => {
    s.cyl(0, 0, 0, 1.7, 1.4, 0.9, C.stoneDark, { seg: 20 });
    s.tube([[0, 0.5, 0], [0, 4, 0], [0, 8.4, 0]], [0.62, 0.78, 0.6], CHERRY, { seg: 12, flat: 0.6 });
    for (const y of [2.4, 4.4, 6.4]) s.ball(0, y, 0, [0.2, 0.2, 0.56], BRASS, { seg: 8 });
    s.cyl(0, 8.3, 0, 0.8, 0.8, 0.5, BRASS, { seg: 14 });
    s.slab(0, 8.7, 0, [[-0.5, 0], [0.9, 0], [1.3, 1.2], [1.3, 10], [0.9, 12.4], [0.1, 13.6], [-0.5, 13.9]], 0.28, STEEL, { bevel: 0.1 });
  }, { ry: 0.12 });
  s.at(9.4, 0, z, () => {
    s.cyl(0, 0, 0, 1.7, 1.4, 0.9, C.stoneDark, { seg: 20 });
    s.tube([[0, 0.5, 0], [0, 4, 0], [0, 8.4, 0]], [0.62, 0.78, 0.6], CHERRY, { seg: 12, flat: 0.6 });
    for (const y of [2.4, 4.4, 6.4]) s.ball(0, y, 0, [0.2, 0.2, 0.56], BRASS, { seg: 8 });
    s.cyl(0, 8.3, 0, 0.8, 0.8, 0.5, BRASS, { seg: 14 });
    s.tube([[0, 8.7, 0], [0, 14, 0]], [0.42, 0.34], STEEL, { seg: 10 });
    s.tube([[-1.35, 17, 0], [-1.2, 15.4, 0], [0, 14, 0], [1.2, 15.4, 0], [1.35, 17, 0]], 0.36, STEEL, { seg: 9, smooth: 12 });
    for (const x of [-1.35, -0.45, 0.45, 1.35]) s.tube([[x, Math.abs(x) < 1 ? 14.6 : 16.6, 0], [x, 21.4, 0], [x, 22.6, 0]], [0.28, 0.24, 0.08], STEEL, { seg: 8 });
  }, { ry: -0.12 });
  // Between them hangs the sign: a cook's hat, and what lives under it.
  s.tube([[-9.2, 10.6, z], [-4.6, 9.7, z], [0, 9.4, z], [4.6, 9.7, z], [9.2, 10.6, z]], 0.13, IRON, { seg: 6, smooth: 14 });
  s.at(0, 9.6, z, () => {
    s.at(0, -0.1, 0, () => { s.cyl(0, -0.2, 0, 2.6, 2.6, 0.4, BRASS, { seg: 36 }); s.cyl(0, -0.27, 0, 2.3, 2.3, 0.54, TEAL, { seg: 36, bevel: 0.04 }); }, { rx: Math.PI / 2 });
    for (const f of [-1, 1]) {
      s.box(0, 0.3, f * 0.34, 1.9, 0.75, 0.2, C.white, { bevel: 0.08 });
      for (const [x, y, q] of [[-0.72, 1.28, 0.55], [0, 1.45, 0.68], [0.72, 1.28, 0.55]] as const) s.ball(x, y, f * 0.34, [q, q * 0.85, 0.24], C.white, { seg: 14 });
      const n = s.mid ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 0.42 * (5 / n) * 1.0, out = x * 1.5, y = -1.55 + Math.abs(x) * 0.5;
        s.tube([[x, 0.35, f * 0.36], [x * 0.9 - 0.16, -0.25, f * 0.44], [out * 0.8 + 0.18, -0.85, f * 0.44], [out, y, f * 0.5]], [0.17, 0.16, 0.13, 0.1], i % 2 ? SNAKE : lighter(SNAKE, 0.22), { seg: 8, smooth: 12 });
        s.ball(out, y - 0.08, f * 0.52, [0.2, 0.24, 0.15], i % 2 ? SNAKE : lighter(SNAKE, 0.22), { seg: 10 });
        if (s.mid) for (const e of [-1, 1]) s.ball(out + e * 0.08, y - 0.02, f * 0.64, 0.05, lit(0xffe14a, Glow.always), { seg: 6 });
      }
    }
  });
  s.grounded(2, 0.8);
}

/** Where the statues come out soft again. It stands across the wall and the walk; its front looks at the middle, and a cart goes right through. */
export function washer(s: Sculpt) {
  const long = WASH.to - WASH.from - 0.9, w = 4.2, h = 4.3;
  s.box(0, 0, 0, w, h - 0.9, long, STEEL, { bevel: 0.12 });
  s.box(0, h - 0.95, 0, w + 0.24, 0.24, long + 0.24, CHERRY, { bevel: 0.06 });
  s.box(0, h - 0.75, 0, w, 0.75, long, STEEL, { bevel: 0.1, taper: [0.82, 0.92] });
  for (const f of [-1, 1]) s.at(0, 0, f * (long / 2), () => {
    const foot = f < 0 ? UP : 0;
    s.box(0, foot, f * 0.02, 2.7, 2.7, 0.14, IRON, { bevel: 0.04 });
    s.box(0, foot, f * 0.06, 2.3, 2.45, 0.12, 0x101c22, { bevel: 0.02 });
    // Rubber strips, always on the move.
    for (let i = 0; i < (s.mid ? 7 : 3); i++) s.moving(Motion.flag, [0, foot + 2.4, 0], () => s.box((i / (s.mid ? 6 : 2) - 0.5) * 2, foot + 0.45, f * 0.16, s.mid ? 0.27 : 0.6, 1.98, 0.03, i % 2 ? 0x4fb3c0 : 0x3a93a4, { bevel: 0 }));
    s.box(0, foot + 2.72, f * 0.08, 2.9, 0.34, 0.24, lit(0x8ff0ff, Glow.always), { bevel: 0.05 });
  });
  // Portholes full of foam, a dial and pipes.
  for (const k of [-1, 1]) {
    for (const z of [-1.9, 0.2, 2.2]) s.at(k * (w / 2 + 0.02), 2.05, z, () => {
      s.cyl(0, -0.06, 0, 0.72, 0.72, 0.14, BRASS, { seg: 20 });
      s.cyl(0, 0, 0, 0.55, 0.55, 0.1, lit(0x8fd8ea, Glow.always), { seg: 18, bevel: 0.02 });
      if (s.mid) for (let i = 0; i < 6; i++) s.ball(Math.sin(i * 2.1) * 0.3, 0.1, Math.cos(i * 1.7) * 0.3, 0.12 + (i % 3) * 0.05, C.white, { seg: 7 });
    }, { rz: -k * Math.PI / 2 });
    s.tube([[k * 1.5, h - 0.3, -1.4], [k * 1.5, h + 1, -1.4], [k * 1.5, h + 1.5, -0.6], [k * 1.5, h + 1.5, 0.7], [k * 1.5, h - 0.2, 1.4]], 0.24, COPPER, { seg: 9, smooth: 16 });
  };
  s.moving(Motion.bob, [0, 0, 0], () => { for (const [x, y, z, r] of [[-0.5, h + 0.5, 0.2, 0.5], [0.3, h + 1.1, -0.2, 0.42], [-0.1, h + 1.7, 0.1, 0.3]]) s.blob(x, y, z, r, 0xf2f6f6, { seed: r * 40, detail: 1 }); });
}

/** One of the two handles of the pot. It points along +z. */
export function handle(s: Sculpt) {
  const y = RIM - 3.4;
  for (const k of [-1, 1]) { s.box(k * 6.4, y - 1.5, 0.1, 2.6, 3.2, 0.7, BRIGHT, { bevel: 0.2 }); if (s.mid) for (const [a, b] of [[-0.8, 0.9], [0.8, 0.9], [-0.8, -0.8], [0.8, -0.8]]) s.ball(k * 6.4 + a, y + b, 0.5, [0.26, 0.26, 0.18], BRASS, { seg: 8 }); };
  s.tube([[-6.4, y, 0.2], [-6.2, y + 0.3, 3], [-3.4, y + 0.8, 5.2], [3.4, y + 0.8, 5.2], [6.2, y + 0.3, 3], [6.4, y, 0.2]], [0.8, 0.86, 0.95, 0.95, 0.86, 0.8], BRIGHT, { seg: 14, smooth: 22 });
}

/** Tools as tall as masts, that lean in over the rim and carry the lights: a spoon, a whisk, a spatula and a ladle. They look along +z. */
export function utensil(s: Sculpt, v: number) {
  const long = 15;
  s.at(0, RIM - 2.6, 0, () => {
    s.box(0, 0, -0.2, 1.5, 3, 1.3, BRASS, { bevel: 0.2 });
    s.at(0, 1, 0, () => {
      s.tube([[0, 0, 0], [0, 3, 0], [0, 7.4, 0]], [0.36, 0.46, 0.34], v % 2 ? C.wood : [CHERRY, 0, TEAL][v], { seg: 10 });
      s.cyl(0, 7.2, 0, 0.44, 0.44, 0.5, BRASS, { seg: 12 });
      if (v === 0) { s.tube([[0, 7.4, 0], [0, long - 3, 0.1]], [0.26, 0.3], STEEL, { seg: 8 }); s.ball(0, long - 1.2, 0.25, [1.5, 2.3, 0.42], STEEL, { seg: 18 }); s.ball(0, long - 1.2, 0.46, [1.2, 1.95, 0.34], DULL, { seg: 16 }); }
      if (v === 1) { const n = s.mid ? 6 : 4; for (let i = 0; i < n; i++) s.at(0, 7.6, 0, () => s.tube([[0.12, 0, 0], [1.05, 2.6, 0], [1.3, 5, 0], [0, 7, 0], [-1.3, 5, 0], [-1.05, 2.6, 0], [-0.12, 0, 0]], 0.09, STEEL, { seg: 5, smooth: 22 }), { ry: (i / n) * Math.PI }); }
      if (v === 2) { s.tube([[0, 7.4, 0], [0, long - 4, 0.2]], [0.26, 0.24], STEEL, { seg: 8 }); s.at(0, long - 4.2, 0.2, () => { s.slab(0, 0, 0, [[-1.1, 0], [1.1, 0], [1.6, 0.8], [1.7, 4.6], [-1.7, 4.6], [-1.6, 0.8]], 0.22, STEEL, { bevel: 0.08 }); if (s.mid) for (const x of [-0.9, -0.3, 0.3, 0.9]) s.box(x, 1.2, 0.12, 0.24, 2.7, 0.03, IRON, { bevel: 0 }); }); }
      if (v === 3) { s.tube([[0, 7.4, 0], [0, long - 2, 0], [0, long - 0.6, 0.6]], 0.26, STEEL, { seg: 8, smooth: 6 }); s.at(0, long - 1, 1.6, () => { s.ball(0, 0, 0, [1.7, 1.4, 1.7], STEEL, { seg: 18 }); s.at(0, 0.35, 0.3, () => s.ball(0, 0, 0, [1.4, 1.1, 1.45], lit(0xe8a23c, Glow.lamp), { seg: 14 })); }); }
      // A bar of lamps under what it is for.
      s.at(0, 8.4, 0.5, () => { s.box(0, 0, 0, 3.6, 0.3, 0.3, IRON, { bevel: 0.05 }); for (const x of [-1.35, -0.45, 0.45, 1.35]) s.at(x, -0.1, 0.25, () => { s.cyl(0, 0, 0, 0.36, 0.3, 0.3, IRON, { seg: 10 }); s.cyl(0, 0.26, 0, 0.3, 0.3, 0.08, lit(0xfff0c8, Glow.lamp), { seg: 10, bevel: 0.01 }); }, { rx: 2.1 }); });
    }, { rx: 0.26 });
  });
}

/** Salt and pepper, as tall as a house. */
export function shaker(s: Sculpt, v: number) {
  const c: Paint = v ? 0x4a4038 : { c: 0xf6f3ec, shine: 0.3 };
  s.lathe(0, 0, 0, [[0, 0], [1.25, 0], [1.3, 0.3], [0.95, 1.7], [1.1, 3.5], [0.95, 3.9], [0, 3.9]], c, { seg: 24 });
  s.lathe(0, 0, 0, [[1.02, 3.8], [1.1, 4], [1.02, 4.6], [0.7, 5.1], [0, 5.25]], STEEL, { seg: 22 });
  if (!s.mid) return;
  for (let i = 0; i < 7; i++) { const a = i * 1.05, r = i ? 0.42 : 0; s.ball(Math.sin(a) * r, i ? 5.18 : 5.25, Math.cos(a) * r, [0.09, 0.04, 0.09], C.ink, { seg: 6 }); }
  s.lathe(0, 0, 0, [[1.0, 2.0], [1.05, 2.04], [1.1, 2.85], [1.06, 2.9]], v ? CHERRY : TEAL, { seg: 24 });
}

/** What the chef comes out from under: a dome of silver, open to below, with its hinge at the origin and the dome towards +z. */
export function dome(s: Sculpt, r: number) {
  s.at(0, 0, r, () => {
    const curve = (q: number, k: number): V2[] => Array.from({ length: 9 }, (_, i): V2 => { const a = (i / 8) * (Math.PI / 2); return [Math.cos(a) * q, Math.sin(a) * q * k]; });
    s.lathe(0, 0, 0, curve(r, 0.98), metal(0xd6dee2, 0.75), { seg: 56 });
    s.lathe(0, 0, 0, curve(r - 0.16, 0.97).reverse(), metal(0xb9a36a, 0.6), { seg: 48 });
    s.lathe(0, 0, 0, [[r - 0.2, 0], [r + 0.16, 0], [r + 0.2, 0.3], [r, 0.42]], BRASS, { seg: 56 });
    s.cyl(0, r * 0.97, 0, 0.5, 0.36, 0.5, BRASS, { seg: 16 });
    s.ball(0, r * 0.97 + 0.95, 0, 0.62, BRASS, { seg: 18 });
  });
}
