import { accent, C, darker, Glow, lighter, lit, metal } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt } from '../kit/sculpt';
import { barrel } from './houses';
import { bush, lantern, ROOF, TRIM } from './parts';
import { fishShape } from './props';

/** The town kitchen and what belongs to it. */

const IRON = 0x39424a;

/** A round pot. Its rim is at `h` above its foot. */
export function pot(s: Sculpt, r: number, h: number, c: ReturnType<typeof metal> | number, soup: number) {
  s.lathe(0, 0, 0, [[0, 0], [r * 0.62, 0], [r * 0.98, h * 0.3], [r, h * 0.62], [r * 0.86, h * 0.9], [r * 0.98, h], [r * 0.82, h], [r * 0.76, h * 0.84], [0, h * 0.84]], c, { seg: 18 });
  s.cyl(0, h * 0.8, 0, r * 0.8, r * 0.8, h * 0.05, { c: soup, shine: 0.4 }, { seg: 16, bevel: 0.005 });
  if (s.mid) s.both(() => s.tube([[r * 0.93, h * 0.82, -r * 0.22], [r * 1.22, h * 0.8, 0], [r * 0.93, h * 0.82, r * 0.22]], r * 0.055, c, { seg: 6, smooth: 6 }));
}

/** Things floating in the soup. */
export function bits(s: Sculpt, r: number, y: number, seed: number) {
  if (!s.fine) return;
  const k = rng(seed);
  for (let i = 0; i < 7; i++) { const a = k() * 6.3, d = Math.sqrt(k()) * r * 0.62; s.ball(Math.sin(a) * d, y, Math.cos(a) * d, r * (0.08 + k() * 0.06), [C.orange, C.green, C.cream, C.red][i % 4], { seg: 6 }); }
}

export function flames(s: Sculpt, r: number, h: number) {
  s.moving(Motion.sway, [0, -4, 0], () => {
    s.lathe(0, 0, 0, [[r * 0.8, 0], [r, h * 0.25], [r * 0.5, h * 0.65], [0, h]], lit(C.orange, Glow.always), { seg: 8 });
    if (s.mid) s.lathe(r * 0.12, 0, r * 0.2, [[r * 0.5, 0], [r * 0.62, h * 0.2], [r * 0.28, h * 0.5], [0, h * 0.74]], lit(C.yellow, Glow.always), { seg: 7 });
  });
}

export function plate(s: Sculpt, x: number, y: number, z: number, what: 'fish' | 'pie' | 'bread' | 'stew' | 'apples') {
  s.at(x, y, z, () => {
    s.cyl(0, 0, 0, 0.15, 0.21, 0.035, C.white, { seg: 12, bevel: 0.008 });
    if (!s.mid) return;
    if (what === 'fish') s.at(0, 0.085, 0, () => fishShape(s, 0xe08a5a, 0.34), { ry: 1.2, rz: 1.5 });
    if (what === 'pie') { s.cyl(0, 0.03, 0, 0.15, 0.17, 0.075, 0xd99a4a, { seg: 12 }); s.ball(0, 0.095, 0, [0.15, 0.06, 0.15], 0xeeb865, { seg: 12 }); }
    if (what === 'bread') for (const k of [-0.07, 0.07]) s.ball(k, 0.09, k * 0.4, [0.07, 0.065, 0.13], 0xcf8f45, { seg: 9, shade: [0.8, 1.15] });
    if (what === 'stew') { s.lathe(0, 0.03, 0, [[0.05, 0], [0.13, 0.05], [0.14, 0.1], [0.12, 0.1], [0, 0.08]], C.teal, { seg: 12 }); s.cyl(0, 0.105, 0, 0.12, 0.12, 0.012, 0xc9682f, { seg: 12, bevel: 0.002 }); }
    if (what === 'apples') for (let i = 0; i < 4; i++) s.ball([-0.06, 0.06, 0, 0][i], [0.085, 0.085, 0.08, 0.18][i], [-0.04, -0.03, 0.07, 0][i], 0.062, i % 2 ? C.red : 0x9cbf4a, { seg: 8 });
  });
}

/**
 * Open-fronted cookhouse. Six stoves stand in a row along the front with the cooks behind them, facing out,
 * so that people going by (and cameras) see their faces. There is a counter at each end, and a giant pot on the chimney.
 */
export function kitchen(s: Sculpt) {
  const w = 11.6, floor = 0.2, back = -2.8, post = w / 2 - 0.15;
  s.box(0, 0, 0, w + 0.3, floor, 5.9, C.stoneLight, { bevel: 0.05 });
  if (s.mid) for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) s.box(-w / 2 + 0.48 + i * 0.967, floor - 0.005, back + 0.55 + j * 0.95, 0.93, 0.02, 0.91, i % 3 ? 0xdcb48a : 0xd3a678, { bevel: 0.005 });
  // Back wall and half walls at the sides.
  s.box(0, floor, back, w, 2.95, 0.3, C.cream, { bevel: 0.04, shade: [0.84, 1] });
  s.box(0, floor, back + 0.02, w + 0.1, 0.5, 0.4, C.stone, { bevel: 0.05 });
  for (const x of [-1, 1]) { s.box(x * (w / 2 - 0.12), floor, back + 1.6, 0.24, 1.15, 3, C.cream, { bevel: 0.04, shade: [0.84, 1] }); s.box(x * (w / 2 - 0.12), floor + 1.12, back + 1.6, 0.34, 0.1, 3.1, C.wood, { bevel: 0.02 }); }
  // The roof rises to the front and rests on the outer posts alone, so that nothing hides the cooks.
  for (const x of [-1, 1]) {
    s.box(x * post, floor, 1.25, 0.28, 3.65, 0.28, TRIM, { bevel: 0.04 });
    s.box(x * post, 3.1, -0.75, 0.2, 0.24, 4, C.woodDark, { bevel: 0.03 });
    if (s.mid) s.tube([[x * post, 2.95, 1.25], [x * (post - 0.95), 3.86, 1.25]], 0.09, TRIM, { seg: 5 });
  }
  s.box(0, 3.76, 1.25, w + 0.2, 0.34, 0.32, C.woodDark, { bevel: 0.05 });
  s.at(0, 3.1, back - 0.32, () => {
    s.box(0, 0, 2.45, w + 0.7, 0.16, 4.95, ROOF, { bevel: 0.05 });
    // Rows of tiles.
    if (s.mid) for (let i = 0; i < 8; i++) s.box(0, 0.12, 0.32 + i * 0.6, w + 0.76, 0.08, 0.52, ROOF, { bevel: 0.03, taper: [1, 0.8] });
  }, { rx: -Math.atan2(0.98, 4.5) });

  // Six stoves with a pot each. A cook's reach is short, so the pot sits at the back edge, 0.42 m from where they stand.
  const soups = [0xc9682f, 0x8fae4a, 0xd9b04a, 0xb8432f, 0xe0a27a, 0x7a5238], pots = [metal(C.copper, 0.7), IRON, metal(0xb9c3cf, 0.7), IRON, metal(C.copper, 0.7), metal(0xb9c3cf, 0.7)];
  for (let i = 0; i < 6; i++) s.at((i - 2.5) * 1.35, floor, 1.6, () => {
    s.box(0, 0, 0.19, 1.14, 0.44, 0.8, i % 2 ? C.brick : darker(C.brick, 0.1), { bevel: 0.05 });
    s.box(0, 0.42, 0.19, 1.24, 0.1, 0.88, C.stoneDark, { bevel: 0.03 });
    // Fire behind an arch, for whoever stands outside.
    s.box(0, 0.05, 0.57, 0.6, 0.31, 0.06, 0x231a1f, { bevel: 0.02 });
    if (s.mid) { s.at(0, 0.07, 0.59, () => flames(s, 0.16, 0.27), { s: [1.4, 1, 0.3] }); s.box(0, 0.35, 0.59, 0.74, 0.07, 0.09, C.stone, { bevel: 0.02 }); }
    s.at(0, 0.52, 0, () => { pot(s, 0.27, 0.27, pots[i], soups[i]); bits(s, 0.27, 0.23, i + 1); });
    if (s.fine) { s.at(0.44, 0.52, 0.36, () => { s.cyl(0, 0, 0, 0.07, 0.06, 0.13, [C.teal, C.yellow, C.coral][i % 3], { seg: 9 }); s.tube([[0.01, 0.1, 0], [0.04, 0.27, 0.02]], 0.012, C.woodLight, { seg: 5 }); }); for (const k of [0, 1]) s.ball(-0.45 + k * 0.12, 0.57, 0.42 - k * 0.07, 0.055, [C.red, C.orange, 0x9cbf4a][(i + k) % 3], { seg: 8 }); }
  });
  // Counters at both ends.
  for (const side of [-1, 1]) s.at(side * 4.98, floor, 2.05, () => {
    s.box(0, 0, 0, 1.6, 0.84, 0.72, accent(0.95), { bevel: 0.03, shade: [0.84, 1] });
    if (s.mid) for (let i = 0; i < 3; i++) s.box(-0.5 + i * 0.5, 0.08, 0.35, 0.42, 0.66, 0.05, i % 2 ? C.cream : C.teal, { bevel: 0.015 });
    s.box(0, 0.84, 0, 1.74, 0.09, 0.92, C.woodLight, { bevel: 0.025 });
    const menu = side < 0 ? ['stew', 'fish', 'bread'] as const : ['pie', 'apples', 'stew'] as const;
    menu.forEach((what, i) => plate(s, -0.54 + i * 0.54, 0.93, (i % 2) * -0.16 + 0.16, what));
    if (s.mid) { s.cyl(side * 0.7, 0.93, -0.28, 0.06, 0.05, 0.12, metal(C.gold), { seg: 10 }); s.ball(side * 0.7, 1.08, -0.28, 0.03, metal(C.gold), { seg: 6 }); }
  });

  // The big hearth in the middle of the back wall, with a pig-sized kettle in it.
  s.at(0, floor, back + 0.15, () => {
    for (const x of [-1.15, 1.15]) s.box(x, 0, 0.35, 0.5, 1.5, 0.9, C.stone, { bevel: 0.05 });
    s.box(0, 0, 0.12, 2, 1.5, 0.3, 0x2b2226, { bevel: 0.02 });
    s.box(0, 0, 0.45, 1.9, 0.12, 0.8, C.stoneDark, { bevel: 0.03 });
    s.at(0, 0.1, 0.45, () => flames(s, 0.42, 0.62));
    s.box(0, 1.46, 0.36, 3, 0.2, 1.05, C.woodDark, { bevel: 0.04 });
    s.box(0, 1.64, 0.3, 2.7, 1.5, 0.85, C.stone, { bevel: 0.05, taper: [0.7, 0.9] });
    if (s.mid) s.at(0, 0.62, 0.5, () => pot(s, 0.36, 0.42, IRON, 0xd9b04a));
  });
  if (s.mid) {
    // Shelves of jars, with pans hanging under them.
    for (const x of [-3.6, 3.6]) {
      for (const y of [1.65, 2.3]) {
        s.box(x, floor + y, back + 0.36, 3, 0.07, 0.42, C.wood, { bevel: 0.015 });
        for (let i = 0; i < 7; i++) if ((i + y * 20) % 5 !== 2) { const c = [C.teal, C.cream, C.coral, C.yellow, 0x8fae4a][(i * 3 + Math.round(y * 4)) % 5], h = 0.2 + ((i * 7) % 3) * 0.05; s.cyl(x - 1.23 + i * 0.41, floor + y + 0.07, back + 0.36, 0.13, 0.12, h, c, { seg: 9 }); s.cyl(x - 1.23 + i * 0.41, floor + y + 0.07 + h, back + 0.36, 0.1, 0.09, 0.045, C.woodDark, { seg: 9 }); }
      }
      for (let i = 0; i < 5; i++) s.at(x - 1.1 + i * 0.55, floor + 1.42, back + 0.42, () => {
        s.box(0, -0.06, 0, 0.03, 0.28, 0.025, C.ink, { bevel: 0.004 });
        s.at(0, -0.2, 0, () => s.cyl(0, 0, 0, 0.13 + (i % 2) * 0.04, 0.15 + (i % 2) * 0.04, 0.06, metal(i % 2 ? C.copper : C.steelDark, 0.7), { seg: 12 }), { rx: Math.PI / 2 });
      });
    }
    barrel(s, -5.2, floor, -2.1, 1);
    s.at(5.1, floor, -2.1, () => { for (let i = 0; i < 2; i++) s.at(0, i * 0.42, 0, () => { s.box(0, 0, 0, 0.7, 0.4, 0.62, C.woodLight, { bevel: 0.02 }); if (i) for (let j = 0; j < 6; j++) s.ball(-0.2 + (j % 3) * 0.2, 0.42, -0.12 + Math.floor(j / 3) * 0.24, 0.11, j % 2 ? C.orange : 0x8fbf5a, { seg: 8 }); }); });
    // Garlic and peppers on strings, and lanterns, at the posts.
    for (const x of [-post + 0.02, post - 0.02]) { for (let i = 0; i < 6; i++) s.ball(x + (i % 2 ? 0.06 : -0.06), 2.6 - i * 0.12, 1.46, 0.08, x < 0 ? C.white : C.red, { seg: 7 }); lantern(s, x, 3.0, 1.46); }
    bush(s, -5.95, 0, 2.6, 0.32, 2);
    bush(s, 5.95, 0, 2.6, 0.32, 5);
  }
  // Tables behind the cooks, to prepare things on.
  for (const x of [-2.7, 2.7]) s.at(x, floor, -0.75, () => {
    for (const a of [-0.95, 0.95]) for (const z of [-0.28, 0.28]) s.box(a, 0, z, 0.12, 0.8, 0.12, C.woodDark, { bevel: 0.02 });
    s.box(0, 0.78, 0, 2.3, 0.12, 0.85, C.woodLight, { bevel: 0.025 });
    if (!s.mid) return;
    s.box(-0.5, 0.9, 0.05, 0.8, 0.04, 0.5, C.wood, { bevel: 0.01 });
    if (x < 0) s.at(-0.5, 1.02, 0.05, () => fishShape(s, 0x7fa9b8, 0.62), { ry: Math.PI / 2, rz: 1.45 });
    else for (const k of [-0.62, -0.38]) s.ball(k, 1.0, 0.05, [0.1, 0.08, 0.2], 0xcf8f45, { seg: 9 });
    for (let i = 0; i < 5; i++) s.ball(0.3 + (i % 3) * 0.16, 0.97, -0.12 + Math.floor(i / 3) * 0.2, 0.075, [C.orange, C.red, 0x9cbf4a][i % 3], { seg: 8 });
    s.blob(0.88, 0.98, 0.1, [0.15, 0.13, 0.15], 0x8fbf5a, { seed: 3, detail: 1 });
  });

  // Chimney with the giant pot on it: the landmark.
  s.box(0, 3, -2.45, 1.7, 2.2, 1.25, C.stone, { bevel: 0.07, taper: 0.88 });
  if (s.fine) { const r = rng(5); for (let i = 0; i < 16; i++) s.box((r() - 0.5) * 1.2, 3.8 + r() * 1.2, -1.85 - r() * 0.02, 0.3 + r() * 0.15, 0.17, 0.06, r() > 0.5 ? C.stoneLight : C.stoneDark, { bevel: 0.03 }); }
  s.box(0, 5.15, -2.45, 1.95, 0.2, 1.5, C.stoneDark, { bevel: 0.05 });
  s.at(0, 5.34, -2.45, () => {
    pot(s, 1.12, 1.35, metal(C.copper, 0.75), 0xe0913a);
    // The catch of the day, not quite resigned to it.
    s.at(0.28, 1.72, 0, () => fishShape(s, 0x5a9fc4, 1.25), { rx: Math.PI / 2 + 0.25, rz: 0.25 });
    s.at(-0.45, 1.1, 0.1, () => { s.tube([[0, 0, 0], [-0.42, 1.55, 0]], 0.06, C.woodLight, { seg: 7 }); s.ball(-0.45, 1.68, 0, 0.12, C.woodLight, { seg: 8 }); });
    if (s.mid) for (const [x, z, c] of [[0.1, 0.55, C.orange], [-0.2, -0.5, C.red], [0.65, 0.35, C.green]] as const) s.ball(x, 1.14, z, 0.2, c, { seg: 9 });
    // Steam.
    s.moving(Motion.bob, [0, 0, 0], () => { for (const [x, y, z, r] of [[-0.1, 1.75, -0.45, 0.3], [0.2, 2.15, -0.55, 0.24], [-0.05, 2.5, -0.5, 0.16]]) s.blob(x, y, z, r, 0xf4f1ea, { seed: r * 50, detail: 1 }); });
  });
  s.grounded();
}

/** A pot over an open fire, for when every stove is taken. */
export function cookPot(s: Sculpt) {
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; s.blob(Math.sin(a) * 0.55, 0.07, Math.cos(a) * 0.55, [0.15, 0.12, 0.13], i % 2 ? C.stoneDark : C.stone, { facet: true, seed: i, detail: 1 }); }
  if (s.mid) for (const a of [0.3, 1.35, 2.4]) s.at(0, 0.1, 0, () => s.cyl(0, -0.42, 0, 0.06, 0.055, 0.84, C.bark, { seg: 6 }), { ry: a, rz: Math.PI / 2 });
  s.at(0, 0.1, 0, () => flames(s, 0.34, 0.5));
  // Three iron legs hold it over the fire.
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; s.tube([[Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56], [Math.sin(a) * 0.44, 0.45, Math.cos(a) * 0.44]], 0.032, C.ink, { seg: 5 }); }
  s.at(0, 0.3, 0, () => { pot(s, 0.52, 0.5, lighter(IRON, 0.06), 0xc9682f); bits(s, 0.52, 0.425, 4); });
}
