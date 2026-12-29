import { accent, C, darker, Glow, lighter, lit, metal, pulse } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt } from '../kit/sculpt';
import { barrel } from './houses';
import { gableRoof, lantern, TRIM } from './parts';

/** The town forge and what belongs to it. */

const IRON = 0x59636f, EMBER = 0xff7a2f, HOT = 0xffa03c;

/** An anvil on its block, with a tub of water at the right hand of whoever stands behind it, facing +z. Its top is 0.88 m up. */
function workplace(s: Sculpt, seed: number) {
  const iron = metal(IRON, 0.7);
  s.cyl(0, 0, 0, 0.33, 0.29, 0.5, C.bark, { seg: 11 });
  if (s.mid) s.cyl(0, 0.36, 0, 0.32, 0.31, 0.06, metal(C.steelDark, 0.4), { seg: 11, bevel: 0.01 });
  s.box(0, 0.5, 0, 0.42, 0.09, 0.3, iron, { bevel: 0.03 });
  s.box(0, 0.58, 0, 0.24, 0.16, 0.2, iron, { bevel: 0.03 });
  s.box(-0.04, 0.72, 0, 0.6, 0.16, 0.28, iron, { bevel: 0.03 });
  s.at(0.25, 0.81, 0, () => s.cyl(0, 0, 0, 0.09, 0.01, 0.32, iron, { seg: 8 }), { rz: -Math.PI / 2 });
  s.at(-0.66, 0, -0.1, () => {
    s.lathe(0, 0, 0, [[0, 0], [0.24, 0], [0.29, 0.52], [0.25, 0.52], [0.23, 0.42], [0, 0.42]], seed % 2 ? C.wood : C.woodDark, { seg: 12 });
    s.cyl(0, 0.4, 0, 0.24, 0.24, 0.05, { c: 0x5fb0c8, shine: 0.7 }, { seg: 12, bevel: 0.005 });
    if (s.mid) for (const y of [0.1, 0.38]) s.cyl(0, y, 0, 0.262 + y * 0.07, 0.268 + y * 0.07, 0.05, metal(C.steelDark, 0.4), { seg: 12, bevel: 0.01 });
  });
}

/** Coals, some of them glowing. */
function coals(s: Sculpt, w: number, d: number, seed: number) {
  s.box(0, 0, 0, w, 0.1, d, lit(EMBER, Glow.always), { bevel: 0.03 });
  if (!s.mid) return;
  const r = rng(seed), n = Math.round(w * d * 9);
  for (let i = 0; i < n; i++) s.blob((r() - 0.5) * w * 0.86, 0.1, (r() - 0.5) * d * 0.8, 0.1 + r() * 0.08, i % 3 ? pulse(i % 2 ? HOT : EMBER) : 0x3a2f33, { facet: true, seed: i, detail: 1 });
}

function smoke(s: Sculpt, seed: number) {
  s.moving(Motion.bob, [0, 0, 0], () => { for (const [x, y, z, r] of [[0, 0.35, 0, 0.3], [0.2, 0.85, -0.08, 0.38], [0.08, 1.45, -0.2, 0.28], [0.35, 1.9, -0.25, 0.18]]) s.blob(x, y, z, r, 0xbfb8b4, { seed: seed + r * 50, detail: 1 }); });
}

/**
 * Open-fronted forge. Five anvils stand in a row along the front with the smiths behind them, facing out, and the hearths
 * at their backs. At the right end is the shop's counter. A giant anvil on the roof says from afar what it is.
 */
export function forge(s: Sculpt) {
  const w = 13.4, floor = 0.2, back = -2.7, post = w / 2 - 0.2, wood = C.woodDark;
  s.box(0, 0, 0, w + 0.4, floor, 6, C.stoneDark, { bevel: 0.05 });
  if (s.mid) { const r = rng(9); for (let i = 0; i < 13; i++) for (let j = 0; j < 5; j++) s.box(-w / 2 + 0.52 + i * 1.03, floor - 0.01, back + 0.75 + j * 1.05, 0.98, 0.03, 1, [0x857c7a, 0x8f8582, 0x7a7272][Math.floor(r() * 3)], { bevel: 0.015 }); }

  // Walls of stone at the back and halfway along the sides.
  s.box(0, floor, back, w, 3.2, 0.35, C.stone, { bevel: 0.05, shade: [0.8, 1] });
  for (const x of [-1, 1]) s.box(x * (w / 2 - 0.16), floor, back + 1.2, 0.32, 3.2, 2.4, C.stone, { bevel: 0.05, shade: [0.8, 1] });
  if (s.fine) { const r = rng(4); for (let i = 0; i < 40; i++) s.box((r() - 0.5) * 12.4, 0.5 + r() * 2.7, back + 0.18, 0.32 + r() * 0.22, 0.17, 0.05, r() > 0.5 ? C.stoneLight : C.stoneDark, { bevel: 0.03 }); }

  // The front of the roof rests on the outer posts and one beside the counter, so that nothing hides the smiths.
  for (const x of [-post, 3.55, post]) {
    s.box(x, floor, 2.45, 0.3, 3.25, 0.3, wood, { bevel: 0.04 });
    s.box(x, floor, 2.45, 0.42, 0.24, 0.42, C.stone, { bevel: 0.04 });
    if (s.mid) for (const k of [-1, 1]) if (Math.abs(x + k * 0.9) < post) s.tube([[x, 2.55, 2.45], [x + k * 0.8, 3.3, 2.45]], 0.08, TRIM, { seg: 5 });
  }
  s.box(0, 3.22, 2.45, w + 0.1, 0.32, 0.32, wood, { bevel: 0.05 });
  if (s.mid) for (const x of [-4.4, -1.4, 1.6]) s.box(x, 3.24, -0.1, 0.2, 0.22, 5, wood, { bevel: 0.03 });
  s.at(0, 0, 0, () => gableRoof(s, w, 5.7, 3.45, 1.75, { gable: C.woodLight }));

  // Two hearths against the back wall, each with a hood that runs up into its chimney.
  for (const [i, x] of [-3.9, 0.75].entries()) {
    s.at(x, floor, back + 0.95, () => {
      s.box(0, 0, 0, 3.1, 0.82, 1.35, darker(C.brick, 0.15), { bevel: 0.06 });
      s.box(0, 0.8, 0, 3.24, 0.1, 1.48, C.stoneDark, { bevel: 0.03 });
      s.at(0, 0.86, 0.05, () => coals(s, 2.5, 0.95, 3 + i));
      s.box(0, 1.95, -0.1, 3.1, 1.55, 1.5, C.brick, { taper: [0.34, 0.5], bevel: 0.05 });
      s.box(0, 1.86, -0.08, 3.24, 0.14, 1.6, C.stoneDark, { bevel: 0.03 });
      for (const k of [-1.38, 1.38]) s.box(k, 0.85, -0.42, 0.26, 1.1, 0.45, C.stoneDark, { bevel: 0.04 });
      // An arch full of embers under the coals.
      if (s.mid) for (const k of [-0.8, 0.8]) { s.box(k, 0.1, 0.66, 0.7, 0.42, 0.06, 0x231a1f, { bevel: 0.02 }); s.box(k, 0.12, 0.68, 0.56, 0.14, 0.05, lit(EMBER, Glow.always), { bevel: 0.02 }); }
      // Bellows at one side, blades waiting in the coals.
      if (s.mid) for (const [k, turn] of [[-0.7, 0.3], [0.1, -0.2], [0.75, 0.15]]) s.at(k, 1.02, 0.4, () => { s.box(0, 0, -0.28, 0.07, 0.035, 0.5, lit(HOT, Glow.always), { bevel: 0.01 }); s.box(0, 0, 0.18, 0.05, 0.03, 0.5, metal(C.steelDark, 0.5), { bevel: 0.01 }); }, { ry: turn });
    });
    s.box(x, 3.4, back + 0.72, 1.1, 3.3, 1, C.brick, { bevel: 0.05, taper: 0.9 });
    s.box(x, 6.62, back + 0.72, 1.26, 0.22, 1.16, C.stoneDark, { bevel: 0.05 });
    s.at(x, 6.8, back + 0.72, () => smoke(s, i * 7));
  }

  // Five places to work. They stand 1.75 m apart.
  for (let i = 0; i < 5; i++) s.at(-5.35 + i * 1.75, floor, 1.5, () => workplace(s, i));

  // The shop: a counter with a few of the best pieces on it, and a rack behind.
  s.at(5.05, floor, 1.95, () => {
    s.box(0, 0, 0, 2.5, 0.86, 0.66, accent(0.9), { bevel: 0.03, shade: [0.84, 1] });
    if (s.mid) for (let i = 0; i < 4; i++) s.box(-0.93 + i * 0.62, 0.1, 0.32, 0.52, 0.64, 0.05, i % 2 ? 0x8f4a35 : C.wood, { bevel: 0.015 });
    s.box(0, 0.86, 0, 2.66, 0.09, 0.84, C.woodLight, { bevel: 0.025 });
    s.at(-0.75, 0.97, 0, () => { s.box(0, 0, 0, 0.09, 0.03, 0.74, metal(C.steel, 0.9), { bevel: 0.01 }); s.box(0, 0, 0.3, 0.26, 0.04, 0.05, metal(C.gold), { bevel: 0.01 }); }, { ry: 1.1 });
    s.lathe(0.05, 0.95, 0, [[0, 0.34], [0.1, 0.32], [0.19, 0.2], [0.2, 0], [0.17, 0]], metal(C.steel, 0.85), { seg: 14 });
    if (s.mid) { s.box(0.05, 0.95, 0.19, 0.05, 0.2, 0.04, metal(C.gold), { bevel: 0.01 }); s.at(0.8, 0.95, 0, () => { s.box(-0.16, 0, 0, 0.12, 0.09, 0.3, metal(C.copper, 0.7), { bevel: 0.03 }); s.box(0.02, 0, 0, 0.12, 0.09, 0.3, metal(C.steelDark, 0.7), { bevel: 0.03 }); s.box(-0.07, 0.09, 0, 0.12, 0.09, 0.3, metal(C.gold, 0.7), { bevel: 0.03 }); }); }
  });
  if (s.mid) s.at(5, floor, back + 0.3, () => {
    for (const y of [0.9, 1.9]) s.box(0, y, 0, 2.6, 0.1, 0.14, wood, { bevel: 0.02 });
    for (let i = 0; i < 6; i++) s.at(-1.05 + i * 0.42, 0.55, 0.14, () => {
      if (i % 3 === 0) { s.box(0, 0.2, 0, 0.09, 1.15, 0.03, metal(C.steel, 0.9), { bevel: 0.01, taper: [0.5, 1] }); s.box(0, 0.16, 0, 0.3, 0.06, 0.06, metal(C.gold), { bevel: 0.015 }); s.box(0, -0.1, 0, 0.05, 0.27, 0.05, C.woodDark, { bevel: 0.01 }); }
      else if (i % 3 === 1) { s.box(0, -0.1, 0, 0.05, 1.5, 0.05, C.wood, { bevel: 0.01 }); s.box(0.1, 1.1, 0, 0.26, 0.3, 0.04, metal(C.steel, 0.9), { bevel: 0.015, taper: [1, 0.4] }); }
      else { s.box(0, -0.1, 0, 0.05, 1.45, 0.05, C.woodLight, { bevel: 0.01 }); s.box(0, 1.2, 0, 0.36, 0.2, 0.17, metal(C.steelDark, 0.7), { bevel: 0.03 }); }
    });
  });
  if (s.mid) {
    // Horseshoes for luck along the beam, and light at the posts.
    for (let i = 0; i < 6; i++) s.at(-5.3 + i * 1.6, 3.38, 2.64, () => s.tube([[-0.09, 0.12, 0], [-0.12, -0.02, 0], [-0.06, -0.12, 0], [0.06, -0.12, 0], [0.12, -0.02, 0], [0.09, 0.12, 0]], 0.026, metal(C.steelDark, 0.6), { seg: 5, smooth: 10 }));
    for (const x of [-post, post]) lantern(s, x, 2.75, 2.68);
    barrel(s, -5.9, floor, -0.6, 0.95);
    s.at(-6, floor, -1.6, () => { for (let i = 0; i < 9; i++) s.blob((i % 3) * 0.24 - 0.2, 0.12 + Math.floor(i / 6) * 0.2, Math.floor(i / 3) * 0.24 - 0.24, 0.19, 0x2f2a2f, { facet: true, seed: i, detail: 1 }); });
  }

  // The landmark, with a hammer that somebody much bigger left there.
  s.at(1.9, 5.1, 0.35, () => {
    s.box(0, -0.35, 0, 2.6, 0.5, 1.3, C.stoneDark, { bevel: 0.06 });
    const iron = metal(lighter(IRON, 0.05), 0.75);
    s.box(0, 0.15, 0, 1.9, 0.32, 1.05, iron, { bevel: 0.08 });
    s.box(0, 0.42, 0, 0.95, 0.6, 0.7, iron, { bevel: 0.08 });
    s.box(-0.15, 0.98, 0, 2.3, 0.55, 0.95, iron, { bevel: 0.09 });
    s.at(0.95, 1.29, 0, () => s.cyl(0, 0, 0, 0.3, 0.03, 1.15, iron, { seg: 12 }), { rz: -Math.PI / 2 });
    s.box(-0.35, 1.51, 0.08, 1.5, 0.1, 0.22, pulse(HOT), { bevel: 0.03 });
    s.at(-0.1, 1.95, -0.05, () => { s.box(0, -0.36, 0, 0.62, 0.72, 1.05, metal(C.steelDark, 0.7), { bevel: 0.09 }); s.tube([[0, 0, 0], [0.75, 1.9, 0]], [0.12, 0.09], C.woodLight, { seg: 9 }); s.ball(0.78, 1.96, 0, 0.13, metal(C.gold), { seg: 10 }); }, { rz: 0.12 });
  });
  s.grounded();
}

/** An anvil in the open for two, who stand on either side of it, with a brazier beside it. For when the forge is full. */
export function forgePost(s: Sculpt) {
  workplace(s, 1);
  s.at(0, 0, 0.1, () => s.at(0.66, 0, 0, () => {
    s.lathe(0, 0, 0, [[0, 0], [0.24, 0], [0.29, 0.52], [0.25, 0.52], [0.23, 0.42], [0, 0.42]], C.woodDark, { seg: 12 });
    s.cyl(0, 0.4, 0, 0.24, 0.24, 0.05, { c: 0x5fb0c8, shine: 0.7 }, { seg: 12, bevel: 0.005 });
  }));
  s.at(1.45, 0, 0, () => {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; s.tube([[Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4], [Math.sin(a) * 0.3, 0.55, Math.cos(a) * 0.3]], 0.03, C.ink, { seg: 5 }); }
    s.lathe(0, 0.45, 0, [[0, 0], [0.28, 0.03], [0.44, 0.26], [0.38, 0.26], [0.26, 0.14], [0, 0.14]], metal(C.steelDark, 0.4), { seg: 12 });
    s.at(0, 0.56, 0, () => coals(s, 0.5, 0.5, 6));
  });
}
