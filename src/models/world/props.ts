import { accent, C, darker, Glow, lit, metal, primary, secondary } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V2 } from '../kit/sculpt';
import { barrel } from './houses';
import { awning, glass, lantern } from './parts';

export function marketStall(s: Sculpt, v: number) {
  s.box(0, 0, 0.45, 2.5, 0.86, 0.95, C.wood, { bevel: 0.04, shade: [0.8, 1] });
  if (s.fine) for (let i = 0; i < 7; i++) s.box(-1.08 + i * 0.36, 0.06, 0.94, 0.3, 0.74, 0.04, i % 2 ? C.wood : C.woodLight, { bevel: 0.015 });
  s.box(0, 0.86, 0.45, 2.7, 0.08, 1.1, C.woodLight, { bevel: 0.025 });
  for (const x of [-1.25, 1.25]) for (const z of [-0.75, 0.9]) s.box(x, 0, z, 0.1, z > 0 ? 2.15 : 2.5, 0.1, C.woodDark, { bevel: 0.02 });
  awning(s, 0, 2.55, -0.86, 2.75, 2, primary(), C.white);
  const goods = v % 4;
  const r = rng(v + 3);
  if (goods === 0) {
    // Fruit crates.
    [C.red, C.orange, C.green, C.yellow].forEach((c, i) => {
      const x = -0.97 + i * 0.65;
      s.at(x, 0.94, 0.5, () => {
        s.box(0, 0, 0, 0.56, 0.16, 0.7, C.woodLight, { bevel: 0.02 });
        for (let k = 0; k < (s.fine ? 12 : 4); k++) s.ball((k % 3) * 0.16 - 0.16, 0.2 + (k > 8 ? 0.08 : 0), Math.floor(k / 3) * 0.17 - 0.26, s.fine ? 0.095 : 0.15, c, { seg: 8 });
      }, { rx: 0.16 });
    });
  } else if (goods === 1) {
    // Fish on ice.
    s.box(0, 0.92, 0.5, 2.4, 0.14, 0.85, 0xdff1f7, { bevel: 0.05 });
    for (let i = 0; i < (s.mid ? 7 : 3); i++) s.at(-1 + i * 0.33, 1.1, 0.5, () => fishShape(s, [0x6d9fb5, 0xe08a5b, 0x9cb8a5][i % 3], 0.5), { ry: 0.3 + r() * 0.3, rz: Math.PI / 2 });
  } else if (goods === 2) {
    // Bread and cakes.
    for (let i = 0; i < (s.mid ? 8 : 4); i++) s.ball(-1 + (i % 4) * 0.62, 1.02, 0.28 + Math.floor(i / 4) * 0.44, [0.24, 0.12, 0.13], i % 3 ? 0xd9943f : 0xb9702e, { seg: 9 });
    if (s.mid) { s.cyl(1.05, 0.94, 0.5, 0.2, 0.2, 0.2, C.white, { seg: 12 }); s.cyl(1.05, 1.13, 0.5, 0.21, 0.21, 0.05, C.pink, { seg: 12 }); s.ball(1.05, 1.22, 0.5, 0.05, C.red, { seg: 6 }); }
  } else {
    // Pots and rugs.
    [0xc96f4a, C.teal, C.yellow, 0xc96f4a, C.navy].forEach((c, i) => s.lathe(-1 + i * 0.48, 0.94, 0.45 + (i % 2) * 0.2, [[0, 0], [0.1, 0], [0.18, 0.13], [0.15, 0.26], [0.08, 0.3], [0.11, 0.36], [0.07, 0.36]], c, { seg: 10 }));
    if (s.mid) [C.red, C.teal, C.purple].forEach((c, i) => s.at(-0.7 + i * 0.7, 0.52, 0.98, () => s.box(0, 0, 0, 0.55, 0.42, 0.04, c, { bevel: 0.015 })));
  }
  if (s.fine) s.tube([[-1.2, 2.1, 0.9], [0, 1.95, 0.9], [1.2, 2.1, 0.9]], 0.015, C.ink, { seg: 4, smooth: 8 });
  if (s.mid) for (const x of [-0.8, 0, 0.8]) s.ball(x, 1.94 + Math.abs(x) * 0.06, 0.9, 0.07, lit(C.lampLight), { seg: 7 });
}

export function fishShape(s: Sculpt, c: number, len: number) {
  const k = len;
  s.ball(0, 0, 0, [0.12 * k, 0.24 * k, 0.5 * k], { c, shine: 0.35 }, { seg: 10, bend: (x, y, z) => [x * (1 - Math.max(0, -z / k) * 0.7), y * (1 - Math.max(0, -z / k) * 0.9), z] });
  s.at(0, 0, -0.5 * k, () => s.at(0, 0, 0, () => s.slab(0, 0, 0, [[0.06 * k, 0], [-0.26 * k, 0.24 * k], [-0.17 * k, 0], [-0.26 * k, -0.24 * k]], 0.04 * k, darker(c, 0.15), { bevel: 0.01 * k }), { ry: -Math.PI / 2 }));
  if (s.fine) for (const x of [-1, 1]) { s.ball(x * 0.085 * k, 0.06 * k, 0.32 * k, 0.045 * k, C.white, { seg: 6 }); s.ball(x * 0.105 * k, 0.06 * k, 0.335 * k, 0.025 * k, C.ink, { seg: 6 }); }
}

export function fountain(s: Sculpt) {
  const water = { c: 0x5fc0d8, shine: 0.8 };
  s.lathe(0, 0, 0, [[2.9, 0], [2.9, 0.22], [2.7, 0.25], [2.65, 0.62], [2.82, 0.66], [2.82, 0.8], [2.38, 0.8], [2.34, 0.4], [0, 0.4]], C.stoneLight, { seg: 28, shade: [0.8, 1] });
  s.cyl(0, 0.4, 0, 2.36, 2.36, 0.26, water, { seg: 28, bevel: 0.01 });
  s.lathe(0, 0.4, 0, [[0.62, 0], [0.55, 0.3], [0.28, 0.5], [0.26, 1.1], [0.36, 1.2], [1.2, 1.45], [1.28, 1.62], [1.14, 1.62], [1.05, 1.52], [0, 1.52]], C.stoneLight, { seg: 18, shade: [0.8, 1.02] });
  s.cyl(0, 1.9, 0, 1.1, 1.1, 0.07, water, { seg: 18, bevel: 0.01 });
  s.lathe(0, 1.9, 0, [[0.2, 0], [0.14, 0.5], [0.2, 0.62], [0.12, 0.7], [0, 0.72]], C.stoneLight, { seg: 12 });
  // A golden fish leaps from the top and spits water.
  s.at(0, 2.95, 0, () => fishShape(s, C.gold, 1.05), { rx: -0.95 });
  const falls = s.mid ? 8 : 4;
  for (let i = 0; i < falls; i++) {
    const a = (i / falls) * Math.PI * 2 + 0.2;
    const p = (r: number, y: number) => [Math.sin(a) * r, y, Math.cos(a) * r] as const;
    s.moving(Motion.flag, [Math.sin(a) * 1.2, 1.98, Math.cos(a) * 1.2], () => s.tube([p(1.14, 1.98), p(1.42, 1.9), p(1.66, 1.4), p(1.76, 0.66)], [0.06, 0.07, 0.055, 0.08], { c: 0xbfeaf4, shine: 0.6 }, { seg: 5, smooth: 6 }));
    if (s.fine) s.cyl(Math.sin(a) * 1.76, 0.64, Math.cos(a) * 1.76, 0.22, 0.2, 0.04, 0xe6f8fc, { seg: 10 });
  }
}

export function trainingDummy(s: Sculpt) {
  s.box(0, 0, 0, 0.7, 0.1, 0.55, C.woodDark, { bevel: 0.03 });
  s.cyl(0, 0.05, 0, 0.075, 0.075, 1, C.wood, { seg: 8 });
  s.ball(0, 1, 0, [0.27, 0.38, 0.21], 0xd9b679, { pow: 2.6, seg: 12, shade: [0.8, 1.05] });
  s.ball(0, 1.56, 0, [0.19, 0.21, 0.19], 0xd9b679, { seg: 12, shade: [0.85, 1.05] });
  s.at(0, 1.18, 0, () => s.cyl(0, -0.4, 0, 0.055, 0.055, 0.8, C.wood, { seg: 7 }), { rz: Math.PI / 2 });
  for (const y of [0.82, 1.14]) s.cyl(0, y, 0, 0.284, 0.284, 0.06, C.red, { seg: 14, flat: 0.79, bevel: 0.01 });
  s.at(0, 1, 0.212, () => { s.cyl(0, 0, 0, 0.1, 0.1, 0.025, C.white, { seg: 12, bevel: 0.005 }); s.cyl(0, 0.015, 0, 0.05, 0.05, 0.02, C.red, { seg: 10, bevel: 0.004 }); }, { rx: Math.PI / 2 });
  if (s.fine) for (const x of [-0.07, 0.07]) for (const k of [-1, 1]) s.at(x, 1.6, 0.18, () => s.box(0, 0, 0, 0.018, 0.075, 0.018, C.ink, { centre: true, bevel: 0.004 }), { rz: k * 0.78 });
}

export function platform(s: Sculpt) {
  const w = 17, d = 3.6;
  s.box(0, 0, 0, w, 0.5, d, C.stone, { bevel: 0.05, shade: [0.75, 1] });
  s.box(0, 0.4, d / 2 - 0.12, w, 0.11, 0.24, C.yellow, { bevel: 0.03 });
  if (s.fine) for (let i = 0; i < 17; i++) s.box(-8 + i, 0.485, -0.15, 0.96, 0.025, 3.2, i % 2 ? 0xbdb9ae : 0xb3b0a7, { bevel: 0.008 });
  s.box(0, 0, -d / 2 - 0.02, 3, 0.25, 0.1, C.stoneLight, { bevel: 0.03 });
  const post = C.navy;
  for (const x of [-7, -3.5, 0, 3.5, 7]) {
    s.cyl(x, 0.5, -1.05, 0.1, 0.085, 2.7, post, { seg: 8 });
    if (s.mid) {
      s.cyl(x, 0.5, -1.05, 0.17, 0.14, 0.3, post, { seg: 8 });
      for (const k of [-1, 1]) s.tube([[x, 2.45, -1.05], [x, 2.85, -1.05 + k * 0.25], [x, 3.12, -1.05 + k * 0.75]], 0.045, post, { seg: 5, smooth: 5 });
    }
  }
  // Canopy with a scalloped edge.
  s.at(0, 3.2, -0.55, () => {
    s.box(0, 0, 0, 16.4, 0.12, 2.4, secondary(), { bevel: 0.04 });
    s.box(0, 0.1, 0, 16, 0.42, 1.9, secondary(0.88), { taper: [0.97, 0.12], bevel: 0.05 });
    if (s.mid) for (const z of [-1.18, 1.18]) for (let i = 0; i < 33; i++) s.box(-8 + i * 0.5, -0.17, z, 0.44, 0.24, 0.05, i % 2 ? C.white : secondary(), { taper: [1, 1], bevel: 0.02 });
  });
  for (const x of [-5.2, 1.8, 5.2]) bench(s, x, 0.5, -0.95);
  // Clock and name board.
  s.at(0, 2.45, 0.35, () => {
    s.box(0, 0.42, -0.4, 0.05, 0.42, 0.05, post);
    s.at(0, 0.15, 0, () => {
      s.at(0, 0, -0.4, () => {
        s.cyl(0, -0.1, 0, 0.34, 0.34, 0.2, post, { seg: 18 });
        for (const k of [-0.115, 0.105]) s.cyl(0, k, 0, 0.28, 0.28, 0.012, lit(C.white), { seg: 18, bevel: 0.002 });
        if (s.fine) for (const k of [0.125, -0.125]) { s.box(0, k, -0.07, 0.03, 0.01, 0.17, C.ink, { centre: true, bevel: 0.002 }); s.box(0.06, k, 0.02, 0.15, 0.01, 0.025, C.ink, { centre: true, bevel: 0.002 }); }
      }, { rx: Math.PI / 2 });
    });
  });
  for (const x of [-6.9, 6.9]) s.at(x, 0.5, -1.4, () => {
    for (const k of [-0.75, 0.75]) s.box(k, 0, 0, 0.08, 1.7, 0.08, post, { bevel: 0.02 });
    s.box(0, 1.05, 0, 1.7, 0.6, 0.08, C.white, { bevel: 0.03 });
    s.box(0, 1.27, 0.045, 1.5, 0.16, 0.02, C.red, { bevel: 0.005 });
  });
  if (s.mid) { suitcase(s, -2.1, 0.5, -0.9); lantern(s, -3.5, 2.55, -0.75); lantern(s, 3.5, 2.55, -0.75); }
}

function suitcase(s: Sculpt, x: number, y: number, z: number) {
  s.box(x, y, z, 0.62, 0.42, 0.24, 0x9a5b34, { bevel: 0.05 });
  s.box(x + 0.05, y + 0.42, z, 0.5, 0.34, 0.22, C.teal, { bevel: 0.05 });
  if (s.fine) { for (const k of [-0.2, 0.2]) s.box(x + k, y, z, 0.05, 0.425, 0.25, C.woodDark, { bevel: 0.01 }); s.tube([[x - 0.05, y + 0.76, z], [x - 0.03, y + 0.83, z], [x + 0.13, y + 0.83, z], [x + 0.15, y + 0.76, z]], 0.018, C.ink, { seg: 5 }); }
}

export function bench(s: Sculpt, x = 0, y = 0, z = 0, ry = 0) {
  s.at(x, y, z, () => {
    for (const k of [-0.68, 0.68]) {
      s.box(k, 0, 0, 0.08, 0.42, 0.42, C.ink, { bevel: 0.02 });
      s.at(k, 0.4, -0.2, () => s.box(0, 0, 0, 0.08, 0.5, 0.06, C.ink, { bevel: 0.02 }), { rx: -0.16 });
    }
    for (const k of [-0.15, 0, 0.15]) s.box(0, 0.42, k, 1.6, 0.05, 0.13, C.wood, { bevel: 0.015 });
    s.at(0, 0.42, -0.19, () => { for (const k of [0.14, 0.32]) s.box(0, k, 0.03, 1.6, 0.13, 0.05, C.wood, { bevel: 0.015 }); }, { rx: -0.16 });
  }, { ry });
}

export function pier(s: Sculpt) {
  const L = 27, top = 0.5;
  // Posts go down through the water.
  for (let z = -12.6; z <= 12.7; z += 4.2) for (const x of [-1.8, 1.8]) {
    s.cyl(x, -3.4, z, 0.19, 0.17, z > -10 ? 4.45 : 3.7, C.woodDark, { seg: 8, shade: [0.6, 1.05] });
    if (s.mid && z > -10) { s.cyl(x, 1.02, z, 0.21, 0.12, 0.1, C.white, { seg: 8 }); s.cyl(x, 0.72, z, 0.2, 0.2, 0.09, 0xd8c08c, { seg: 8 }); }
  }
  for (const x of [-1.3, 1.3]) s.box(x, 0.12, 0, 0.24, 0.26, L - 0.2, C.woodDark, { bevel: 0.04 });
  if (s.mid) {
    const n = s.fine ? 60 : 27;
    for (let i = 0; i < n; i++) {
      const pw = L / n;
      s.box(0, top - 0.13, -L / 2 + pw * (i + 0.5), 4 - ((i * 7) % 5) * 0.025, 0.13, pw * 0.9, [C.wood, 0xb27c48, 0x9f6b3c, 0xb98452][(i * 5) % 4], { bevel: 0.02 });
    }
  } else s.box(0, top - 0.13, 0, 4, 0.13, L, C.wood);
  if (s.mid) for (const z of [-4.2, 4.2]) for (const x of [-1.8]) {
    s.at(x, 0.7, z + 0.02, () => s.at(0.2, 0, 0, () => s.tube(ring(0.3, 12), 0.085, C.white, { closed: true, seg: 7 }), { ry: Math.PI / 2 }));
  }
  // Ladder at the end.
  if (s.fine) for (const k of [-0.25, 0.25]) s.box(k, -2, L / 2 + 0.05, 0.07, 2.9, 0.07, C.woodDark);
  if (s.fine) for (let i = 0; i < 6; i++) s.box(0, -1.7 + i * 0.38, L / 2 + 0.05, 0.5, 0.06, 0.06, C.woodDark);
  if (s.mid) for (const z of [-8, 1, 10]) s.at(1.86, top, z, () => { s.box(0, 0, 0, 0.12, 2.5, 0.12, C.woodDark, { bevel: 0.02 }); lantern(s, 0, 2.3, 0.18); });
}

const ring = (r: number, n: number) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r, 0] as const);

export function streetLamp(s: Sculpt) {
  const iron = 0x2f4a52;
  s.lathe(0, 0, 0, [[0.2, 0], [0.2, 0.16], [0.12, 0.24], [0.1, 0.6], [0.06, 0.72], [0.05, 2.75], [0.09, 2.82], [0.05, 2.9]], iron, { seg: 8 });
  s.box(0, 2.92, 0, 0.26, 0.42, 0.26, lit(C.lampLight), { taper: 1.35, bevel: 0.03 });
  s.box(0, 3.34, 0, 0.46, 0.16, 0.46, iron, { taper: 0.3, bevel: 0.03 });
  s.ball(0, 3.54, 0, 0.055, iron, { seg: 6 });
  if (s.mid) s.at(0, 2.45, 0, () => s.cyl(0, -0.32, 0, 0.025, 0.025, 0.64, iron, { seg: 5 }), { rz: Math.PI / 2 });
}

export function crate(s: Sculpt) {
  s.box(0, 0, 0, 0.8, 0.8, 0.8, C.woodLight, { bevel: 0.03, shade: [0.82, 1] });
  if (!s.mid) return;
  for (const y of [0, 0.68]) for (const [w, d, z] of [[0.86, 0.1, 0.38], [0.86, 0.1, -0.38]]) { s.box(0, y, z, w, 0.12, d, C.wood, { bevel: 0.02 }); s.at(0, y, 0, () => s.box(0, 0, z, w, 0.12, d, C.wood, { bevel: 0.02 }), { ry: Math.PI / 2 }); }
  for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) s.box(x, 0, z, 0.1, 0.8, 0.1, C.wood, { bevel: 0.02 });
  if (s.fine) for (let i = 0; i < 4; i++) s.at(0, 0.4, 0, () => s.at(0, 0, 0.405, () => s.box(0, 0, 0, 0.1, 0.9, 0.04, C.wood, { centre: true, bevel: 0.01 }), { rz: 0.78 }), { ry: (i * Math.PI) / 2 });
}

/** Loot chest. accent is the colour of its grade. */
export function chest(s: Sculpt) {
  s.box(0, 0, 0, 1, 0.46, 0.66, C.wood, { bevel: 0.04, shade: [0.8, 1] });
  s.at(0, 0.46, 0, () => s.at(0, 0, 0, () => s.lathe(0, -0.5, 0, [[0, 0], [0.33, 0], [0.33, 1], [0, 1]], C.wood, { seg: 12, from: 0, arc: Math.PI }), { rz: Math.PI / 2 }));
  const band = metal(C.gold, 0.8);
  for (const x of [-0.4, 0, 0.4]) {
    s.box(x, 0, 0, 0.1, 0.47, 0.7, band, { bevel: 0.02 });
    s.at(x, 0.46, 0, () => s.lathe(0, -0.05, 0, [[0.3, 0], [0.355, 0], [0.355, 0.1], [0.3, 0.1]], band, { seg: 12, from: 0, arc: Math.PI }), { rz: Math.PI / 2 });
  }
  s.box(0, 0.42, 0, 1.03, 0.07, 0.7, band, { bevel: 0.02 });
  s.box(0, 0.3, 0.36, 0.22, 0.26, 0.08, { c: 0xffffff, slot: 5, glow: Glow.pulse }, { bevel: 0.03 });
}

export function sign(s: Sculpt) {
  s.box(0, 0, 0, 0.12, 2.2, 0.12, C.woodDark, { bevel: 0.02 });
  for (const [y, dir, c] of [[1.7, 1, C.woodLight], [1.3, -1, C.wood], [0.95, 1, C.woodLight]] as const) s.at(0, y, 0.08, () => s.slab(0, 0, 0, ([[-0.4, 0], [0.5, 0], [0.7, 0.14], [0.5, 0.28], [-0.4, 0.28]] as V2[]).map(([x, q]) => [x * dir, q] as const), 0.07, c, { bevel: 0.02 }), { ry: dir * 0.25 });
}

export function fence(s: Sculpt) {
  for (const x of [-0.95, 0.95]) s.box(x, 0, 0, 0.12, 0.95, 0.12, accent(), { bevel: 0.03 });
  for (const y of [0.25, 0.62]) s.box(0, y, 0, 2, 0.1, 0.06, accent(), { bevel: 0.02 });
  if (s.mid) for (let i = 0; i < 6; i++) s.slab(-0.7 + i * 0.28, 0.08, 0.045, [[-0.07, 0], [0.07, 0], [0.07, 0.68], [0, 0.78], [-0.07, 0.68]], 0.05, accent(), { bevel: 0.012 });
}

export function mailbox(s: Sculpt) {
  s.box(0, 0, 0, 0.1, 1, 0.1, C.woodDark, { bevel: 0.02 });
  s.at(0, 1.14, 0, () => s.at(0, 0, 0, () => s.cyl(0, -0.25, 0, 0.16, 0.16, 0.5, primary(), { seg: 12 }), { rx: Math.PI / 2 }));
  s.box(0, 0.98, 0, 0.32, 0.16, 0.5, primary(), { bevel: 0.02 });
  if (s.mid) s.box(0.19, 1.1, 0.05, 0.03, 0.24, 0.14, C.red, { bevel: 0.01 });
}

export function bin(s: Sculpt) {
  s.cyl(0, 0, 0, 0.25, 0.3, 0.75, C.green, { seg: 12 });
  s.cyl(0, 0.75, 0, 0.33, 0.28, 0.1, darker(C.green, 0.3), { seg: 12 });
}

export function planter(s: Sculpt, v: number) {
  s.box(0, 0, 0, 1.3, 0.45, 0.6, C.stoneLight, { taper: 1.06, bevel: 0.05 });
  s.blob(0, 0.55, 0, [0.6, 0.24, 0.28], C.leaf, { seed: v, shade: [0.7, 1.1] });
  const c = [C.red, C.yellow, C.pink, C.purple][v % 4];
  for (let i = 0; i < (s.fine ? 9 : s.mid ? 4 : 0); i++) s.ball(-0.48 + i * (s.fine ? 0.12 : 0.3), 0.74 + (i % 2) * 0.05, (i % 3) * 0.12 - 0.12, s.fine ? 0.07 : 0.1, c, { seg: 7 });
}

export function busStop(s: Sculpt) {
  for (const x of [-1.4, 1.4]) for (const z of [-0.55, 0.45]) s.box(x, 0, z, 0.09, 2.4, 0.09, C.navy, { bevel: 0.02 });
  s.box(0, 0.3, -0.55, 2.75, 1.8, 0.06, { c: 0x9fc9d6, shine: 0.5 }, { bevel: 0.01 });
  s.at(0, 2.36, -0.05, () => s.box(0, 0, 0, 3.2, 0.12, 1.5, secondary(), { bevel: 0.05 }), { rx: 0.06 });
  bench(s, 0, 0, -0.2);
  s.at(1.85, 0, 0.5, () => {
    s.cyl(0, 0, 0, 0.05, 0.05, 2.6, C.steelDark, { seg: 7 });
    s.at(0, 2.45, 0.05, () => s.cyl(0, -0.03, 0, 0.32, 0.32, 0.06, C.yellow, { seg: 18 }), { rx: Math.PI / 2 });
    if (s.mid) { s.box(0, 2.32, 0.09, 0.34, 0.24, 0.03, C.ink, { bevel: 0.03 }); s.box(0, 2.42, 0.1, 0.28, 0.09, 0.03, C.white, { bevel: 0.01 }); }
  });
}

export function table(s: Sculpt) {
  s.cyl(0, 0.68, 0, 0.55, 0.55, 0.07, C.woodLight, { seg: 16 });
  s.cyl(0, 0, 0, 0.07, 0.07, 0.7, C.woodDark, { seg: 8 });
  s.cyl(0, 0, 0, 0.3, 0.12, 0.08, C.woodDark, { seg: 10 });
  if (s.mid) { s.cyl(0.2, 0.75, 0.1, 0.07, 0.07, 0.16, C.yellow, { seg: 9 }); s.ball(0.2, 0.91, 0.1, [0.08, 0.04, 0.08], C.white, { seg: 8 }); s.cyl(-0.2, 0.75, -0.08, 0.15, 0.17, 0.03, C.white, { seg: 12 }); }
  for (const a of [0.4, 2.5, 4.6]) { const x = Math.sin(a) * 0.85, z = Math.cos(a) * 0.85; s.cyl(x, 0.42, z, 0.19, 0.19, 0.06, C.wood, { seg: 10 }); if (s.mid) for (let i = 0; i < 3; i++) s.at(x, 0.42, z, () => s.tube([[0.1, 0, 0], [0.17, -0.42, 0]], 0.025, C.woodDark, { seg: 5 }), { ry: i * 2.1 }); else s.cyl(x, 0, z, 0.06, 0.06, 0.42, C.woodDark); }
}

export function parasolTable(s: Sculpt) {
  table(s);
  s.cyl(0, 0.7, 0, 0.035, 0.035, 1.75, C.white, { seg: 6 });
  const n = 8;
  for (let i = 0; i < n; i++) s.lathe(0, 2.05, 0, [[1.35, 0], [1.33, 0.05], [0.7, 0.36], [0, 0.5]], i % 2 ? C.white : primary(), { seg: 4, from: (i / n) * Math.PI * 2, arc: (Math.PI * 2) / n });
  s.lathe(0, 2.03, 0, [[0, 0.44], [0.7, 0.32], [1.33, 0]], C.cream, { seg: 16 });
}

/** A camp fire with a pot. Cooks stand here. */
export function campfire(s: Sculpt) {
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; s.blob(Math.sin(a) * 0.5, 0.08, Math.cos(a) * 0.5, [0.15, 0.12, 0.13], C.stoneDark, { facet: true, seed: i, detail: 1 }); }
  for (const a of [0, 1.05, 2.1]) s.at(0, 0.12, 0, () => s.cyl(0, -0.4, 0, 0.06, 0.06, 0.8, C.bark, { seg: 6 }), { ry: a, rz: Math.PI / 2 });
  s.moving(Motion.sway, [0, -4, 0], () => {
    s.lathe(0, 0.12, 0, [[0.22, 0], [0.27, 0.16], [0.13, 0.42], [0, 0.66]], lit(C.orange, Glow.always), { seg: 7 });
    s.lathe(0.03, 0.12, 0.05, [[0.13, 0], [0.17, 0.13], [0.07, 0.3], [0, 0.46]], lit(C.yellow, Glow.always), { seg: 6 });
  });
  for (const a of [0.5, 2.6, 4.7]) s.tube([[Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72], [Math.sin(a) * -0.05, 1.5, Math.cos(a) * -0.05]], 0.03, C.woodDark, { seg: 5 });
  s.box(0, 0.95, 0, 0.02, 0.5, 0.02, C.ink);
  s.lathe(0, 0.62, 0, [[0, 0], [0.2, 0.02], [0.3, 0.16], [0.27, 0.34], [0.32, 0.38], [0.24, 0.38], [0.22, 0.3], [0, 0.3]], 0x39424a, { seg: 14 });
  s.cyl(0, 0.9, 0, 0.23, 0.23, 0.03, 0xd9853b, { seg: 12, bevel: 0.005 });
}

export function anvil(s: Sculpt) {
  s.cyl(0, 0, 0, 0.32, 0.29, 0.5, C.bark, { seg: 10 });
  const iron = metal(0x59636f, 0.7);
  s.box(0, 0.5, 0, 0.4, 0.09, 0.3, iron, { bevel: 0.03 });
  s.box(0, 0.58, 0, 0.24, 0.16, 0.2, iron, { bevel: 0.03 });
  s.box(-0.04, 0.72, 0, 0.6, 0.16, 0.28, iron, { bevel: 0.03 });
  s.at(0.25, 0.81, 0, () => s.cyl(0, 0, 0, 0.09, 0.01, 0.32, iron, { seg: 8 }), { rz: -Math.PI / 2 });
}

/** Hanging banner in a neighbourhood's colour. */
export function banner(s: Sculpt) {
  s.cyl(0, 0, 0, 0.07, 0.05, 4.2, C.woodDark, { seg: 7 });
  s.cyl(0, 0, 0, 0.26, 0.2, 0.22, C.stone, { seg: 10 });
  s.ball(0, 4.26, 0, 0.1, metal(C.gold), { seg: 8 });
  s.at(0.5, 3.9, 0, () => s.cyl(0, -0.55, 0, 0.03, 0.03, 1.1, C.woodDark, { seg: 5 }), { rz: Math.PI / 2 });
  s.moving(Motion.flag, [0.5, 3.88, 0], () => {
    s.cloth(4, 8, (u, v) => [0.08 + u * 0.86, 3.88 - v * 1.9 - (v > 0.99 ? -Math.abs(u - 0.5) * 0.5 : 0), 0.02], accent());
    if (s.mid) s.cloth(2, 6, (u, v) => [0.42 + u * 0.18, 3.7 - v * 1.35, 0.045], C.cream);
  });
}

/** String of bunting between two poles, 6 m long. */
export function bunting(s: Sculpt) {
  for (const x of [-3, 3]) s.cyl(x, 0, 0, 0.06, 0.045, 3.4, C.woodDark, { seg: 6 });
  const at = (t: number) => [-3 + 6 * t, 3.3 - Math.sin(t * Math.PI) * 0.55, 0] as const;
  s.tube(Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.015, C.ink, { seg: 4 });
  const cs = [C.red, C.yellow, C.teal, C.white, C.coral, C.blue];
  for (let i = 0; i < 14; i++) { const p = at((i + 0.5) / 14); s.moving(Motion.flag, [p[0], p[1], 0], () => s.slab(p[0], p[1], 0, [[-0.16, 0], [0.16, 0], [0, -0.34]], 0.02, cs[i % 6], { bevel: 0.004 })); }
}

export function well(s: Sculpt) {
  s.lathe(0, 0, 0, [[0.85, 0], [0.82, 0.75], [0.92, 0.78], [0.92, 0.9], [0.62, 0.9], [0.62, 0.3], [0, 0.3]], C.stone, { seg: 14, shade: [0.75, 1.05] });
  s.cyl(0, 0.3, 0, 0.62, 0.62, 0.2, { c: 0x3f7f98, shine: 0.6 }, { seg: 14 });
  for (const x of [-0.8, 0.8]) s.box(x, 0.8, 0, 0.12, 1.4, 0.12, C.woodDark, { bevel: 0.02 });
  for (const k of [1, -1]) s.at(0, 2.75, 0, () => s.at(0, 0, 0, () => s.box(0, -0.05, 0.42, 2.1, 0.09, 0.95, secondary(), { bevel: 0.03 }), { rx: 0.7 }), { ry: k > 0 ? 0 : Math.PI });
  s.at(0, 1.85, 0, () => s.cyl(0, -0.75, 0, 0.08, 0.08, 1.5, C.wood, { seg: 8 }), { rz: Math.PI / 2 });
  if (s.mid) { s.box(0, 1.35, 0, 0.02, 0.5, 0.02, 0xd8c08c); s.cyl(0, 1.08, 0, 0.14, 0.17, 0.28, C.wood, { seg: 9 }); }
}

export function barrelModel(s: Sculpt) { barrel(s, 0, 0, 0); }
export function benchModel(s: Sculpt) { bench(s); }

export function newsBoard(s: Sculpt) {
  for (const x of [-0.85, 0.85]) s.box(x, 0, 0, 0.12, 2, 0.12, C.woodDark, { bevel: 0.02 });
  s.box(0, 0.75, 0, 1.8, 1.15, 0.1, C.wood, { bevel: 0.03 });
  s.at(0, 1.98, 0, () => s.box(0, 0, 0.05, 2.2, 0.1, 0.55, secondary(), { bevel: 0.03 }), { rx: 0.2 });
  if (s.mid) [[-0.55, 1.2, C.white, 0.05], [-0.05, 1.3, C.yellow, -0.07], [0.5, 1.15, C.white, 0.03], [0.2, 0.86, 0xf3c9c0, 0.06]].forEach(([x, y, c, a]) => s.at(x, y, 0.06, () => s.box(0, 0, 0, 0.38, 0.46, 0.015, c, { bevel: 0.003 }), { rz: a }));
}

export { glass };
