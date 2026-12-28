import { accent, C, Glow, lit, metal, primary, secondary } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';
import { awning, bush, chimney, door, gableRoof, glass, hangingSign, hipRoof, lantern, ROOF, TRIM, WALL, walls, window } from './parts';

/** Homes and shops. Every front door is in the middle of the front, or where the catalogue says. */

/** Cottage with the ridge along the street and a small porch. */
export function house1(s: Sculpt) {
  const w = 5.6, d = 5, h = 3.1;
  walls(s, w, h, d);
  gableRoof(s, w, d, h, 2.4);
  chimney(s, 1.7, h + 0.9, -0.9, 2.1);
  door(s, 0, 0.16, d / 2, { light: true });
  for (const x of [-1.8, 1.8]) window(s, x, 1.7, d / 2, 0.95, 1.15, { shutters: true, box: x < 0 });
  for (const x of [-1.6, 0, 1.6]) window(s, x, 1.8, -d / 2, 0.8, 1, {}, Math.PI);
  for (const k of [1, -1]) {
    window(s, (k * w) / 2, 1.7, 0.9, 0.85, 1.05, {}, (k * Math.PI) / 2);
    window(s, (k * w) / 2, h + 1, 0, 0.7, 0.8, { sill: false }, (k * Math.PI) / 2);
  }
  // Porch roof on two posts.
  s.at(0, 2.5, d / 2 + 0.4, () => s.box(0, 0, 0, 2, 0.14, 1, ROOF, { bevel: 0.04 }), { rx: 0.25 });
  if (s.mid) for (const x of [-0.85, 0.85]) s.box(x, 0, d / 2 + 0.75, 0.12, 2.42, 0.12, TRIM, { bevel: 0.02 });
  if (s.mid) { bush(s, -2.2, 0, d / 2 + 0.32, 0.42, 1); bush(s, 2.25, 0, d / 2 + 0.32, 0.36, 4); }
  s.grounded();
}

/** Two storeys, with a front wing whose gable faces the street. */
export function house2(s: Sculpt) {
  const w = 6.2, d = 4, h = 3.9;
  s.at(0, 0, -0.75, () => {
    walls(s, w, h, d);
    gableRoof(s, w, d, h, 2);
    for (const x of [-2, 0, 2]) window(s, x, 2.7, -d / 2, 0.8, 1, {}, Math.PI);
    for (const x of [-2, 2]) window(s, x, 1.2, -d / 2, 0.8, 0.9, {}, Math.PI);
    for (const k of [1, -1]) {
      window(s, (k * w) / 2, 2.8, 0, 0.8, 1, {}, (k * Math.PI) / 2);
      window(s, (k * w) / 2, 1.2, 0, 0.8, 1, {}, (k * Math.PI) / 2);
    }
    window(s, 2, 2.8, d / 2, 0.85, 1, { shutters: s.mid });
    chimney(s, 2.2, h + 1, -0.4, 1.9);
  });
  // Front wing.
  s.at(-1.35, 0, 1.2, () => {
    walls(s, 2.9, h, 2.7);
    s.at(0, 0, 0, () => gableRoof(s, 2.7, 2.9, h, 1.7, { overEnd: 0.28 }), { ry: Math.PI / 2 });
    window(s, 0, 2.9, 1.35, 1, 1.1, { box: true });
    window(s, 0, 1.25, 1.35, 1.5, 1.2, { panes: [3, 2] });
    window(s, 0, h + 0.75, 1.35, 0.5, 0.6, { arch: true, sill: false });
  });
  // Porch in the corner, with the door behind it.
  door(s, 1.1, 0.32, 1.25, { steps: 2, light: true });
  s.box(1.65, 0, 1.95, 3, 0.3, 1.4, C.woodLight, { bevel: 0.04 });
  s.at(1.65, 2.72, 1.9, () => s.box(0, 0, 0, 3.1, 0.14, 1.65, ROOF, { bevel: 0.04 }), { rx: 0.2 });
  if (s.mid) for (const x of [0.4, 2.95]) s.box(x, 0.3, 2.5, 0.13, 2.3, 0.13, TRIM, { bevel: 0.02 });
  if (s.fine) for (const x of [2.1, 2.35, 2.6, 2.85]) s.box(x, 0.3, 2.55, 0.05, 0.7, 0.05, TRIM, { bevel: 0.01 });
  if (s.mid) s.box(2.45, 1, 2.55, 1, 0.07, 0.1, TRIM, { bevel: 0.02 });
  s.grounded();
}

/** Tall steep roof with dormer windows. */
export function house3(s: Sculpt) {
  const w = 5.2, d = 4.7, h = 2.7;
  walls(s, w, h, d);
  gableRoof(s, w, d, h, 3.1, { over: 0.5 });
  chimney(s, -1.6, h + 1.6, -0.6, 2);
  for (const x of [-1.15, 1.15]) s.at(x, h + 0.35, 1.45, () => {
    s.box(0, 0, 0, 1.15, 1.35, 1.5, WALL, { bevel: 0.03 });
    s.at(0, 0, 0, () => gableRoof(s, 1.6, 1.15, 1.35, 0.6, { over: 0.18, overEnd: 0.08, thick: 0.12 }), { ry: Math.PI / 2 });
    window(s, 0, 0.75, 0.75, 0.6, 0.75);
  });
  door(s, 0, 0.16, d / 2, { arch: true, h: 2.15, light: true });
  for (const x of [-1.65, 1.65]) window(s, x, 1.5, d / 2, 1, 1.1, { box: true });
  for (const x of [-1.4, 1.4]) window(s, x, 1.55, -d / 2, 0.9, 1, {}, Math.PI);
  for (const k of [1, -1]) {
    window(s, (k * w) / 2, 1.5, 0, 0.9, 1.05, { shutters: true }, (k * Math.PI) / 2);
    window(s, (k * w) / 2, h + 1.2, 0, 0.75, 0.95, {}, (k * Math.PI) / 2);
  }
  if (s.mid) bush(s, -2.1, 0, d / 2 + 0.35, 0.4, 7);
  s.grounded();
}

/** Narrow house with a stepped gable, like a canal house. */
export function house4(s: Sculpt) {
  const w = 4.6, d = 5.2, h = 5.4;
  walls(s, w, h, d);
  s.at(0, 0, 0, () => gableRoof(s, d - 0.5, w, h, 2.3, { over: 0.06, overEnd: 0 }), { ry: Math.PI / 2 });
  for (const k of [1, -1]) s.at(0, 0, k * (d / 2 - 0.12), () => {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const sw = w * (1 - i / steps) + 0.12;
      s.box(0, h + i * 0.66 - 0.02, 0, sw, 0.7, 0.34, WALL, { bevel: 0.03 });
      if (s.mid) s.box(0, h + i * 0.66 + 0.62, 0, sw + 0.12, 0.12, 0.44, TRIM, { bevel: 0.03 });
    }
  });
  door(s, -1, 0.32, d / 2, { steps: 2, light: true, arch: true, h: 2.3 });
  window(s, 1, 1.55, d / 2, 1.2, 1.4, { panes: [3, 2] });
  for (const y of [3.7, 5.6]) for (const x of [-1.2, 0, 1.2]) window(s, x, y, d / 2, 0.75, 1.15, { hood: y < 4, arch: y > 4, sill: y < 4 });
  window(s, 0, 7, d / 2 + 0.05, 0.55, 0.7, { arch: true, sill: false });
  for (const y of [1.5, 3.7]) for (const x of [-1.1, 1.1]) window(s, x, y, -d / 2, 0.8, 1.1, {}, Math.PI);
  for (const k of [1, -1]) for (const y of [1.7, 3.8]) for (const z of [-1.2, 1.2]) window(s, (k * w) / 2, y, z, 0.75, 1.1, {}, (k * Math.PI) / 2);
  if (s.fine) s.box(0, 8.1, d / 2 + 0.15, 0.1, 0.1, 0.7, C.woodDark, { bevel: 0.02 });
  s.grounded();
}

/** Cottage with a round tower. */
export function house5(s: Sculpt) {
  const w = 4.4, d = 4.4, h = 3.2;
  s.at(-0.8, 0, -0.3, () => {
    walls(s, w, h, d);
    gableRoof(s, w, d, h, 2.1);
    window(s, -0.95, 1.65, d / 2, 1.1, 1.2, { box: true, shutters: true });
    for (const x of [-1.1, 1.1]) window(s, x, 1.7, -d / 2, 0.85, 1.05, {}, Math.PI);
    window(s, -w / 2, 1.65, 0, 0.9, 1.05, {}, -Math.PI / 2);
    window(s, -w / 2, h + 0.9, 0, 0.6, 0.7, { sill: false }, -Math.PI / 2);
    chimney(s, -1.3, h + 0.7, -0.8, 1.9);
  });
  s.at(1.65, 0, 1.05, () => {
    s.cyl(0, 0, 0, 1.5, 1.42, 5, WALL, { seg: 18, shade: [0.86, 1] });
    s.cyl(0, 0, 0, 1.6, 1.58, 0.4, C.stone, { seg: 18 });
    s.cyl(0, 4.9, 0, 1.72, 1.72, 0.16, TRIM, { seg: 18 });
    const cone = s.mid ? 6 : 1;
    for (let i = 0; i < cone; i++) {
      const a = 1.86 * (1 - i / cone), b = 1.86 * (1 - (i + 1) / cone);
      s.cyl(0, 5.02 + (2.5 * i) / cone, 0, a + 0.03, b + 0.01, 2.5 / cone + 0.02, i % 2 ? secondary(0.9) : ROOF, { seg: 18, bevel: 0.02 });
    }
    s.ball(0, 7.6, 0, 0.13, metal(C.brass), { seg: 8 });
    for (const a of [0.55, 1.7, -0.6]) window(s, Math.sin(a) * 1.42, 3.8, Math.cos(a) * 1.42, 0.62, 1.05, { arch: true }, a);
    window(s, 1.45, 1.6, 0.15, 0.62, 1.05, { arch: true }, Math.PI / 2);
  });
  door(s, 0.62, 0.16, 2.35, { arch: true, w: 0.95, light: false }, 0.05);
  if (s.mid) lantern(s, -0.05, 1.85, 2.05);
  s.grounded();
}

/** Low, wide house with a veranda along the whole front. */
export function house6(s: Sculpt) {
  const w = 6.3, d = 4.1, h = 2.8;
  s.at(0, 0, -0.75, () => {
    walls(s, w, h, d);
    hipRoof(s, w, d, h, 1.9, 0.34, { over: 0.3 });
    chimney(s, 1.9, h + 0.7, -0.5, 1.7);
    door(s, 0, 0.3, d / 2, { steps: 0, light: true });
    for (const x of [-2, 2]) window(s, x, 1.65, d / 2, 1.3, 1.15, { panes: [3, 2], shutters: false });
    for (const x of [-2, 0, 2]) window(s, x, 1.6, -d / 2, 0.85, 1, {}, Math.PI);
    for (const k of [1, -1]) window(s, (k * w) / 2, 1.6, 0, 1, 1.05, { shutters: true }, (k * Math.PI) / 2);
  });
  s.box(0, 0, 2.05, w + 0.1, 0.28, 1.6, C.woodLight, { bevel: 0.04 });
  if (s.fine) for (let i = 0; i < 15; i++) s.box(-3.05 + i * 0.436, 0.275, 2.05, 0.4, 0.02, 1.58, i % 2 ? C.woodLight : 0xc99a5e, { bevel: 0.005 });
  s.box(0, 0, 2.95, 1.7, 0.14, 0.4, C.stoneLight, { bevel: 0.03 });
  s.at(0, 2.72, 2.08, () => {
    s.box(0, 0, 0, w + 0.5, 0.14, 1.85, ROOF, { bevel: 0.05 });
    if (s.mid) for (const z of [-0.5, 0, 0.5]) s.box(0, 0.12, z, w + 0.5, 0.05, 0.22, secondary(0.9), { bevel: 0.02 });
  }, { rx: 0.22 });
  if (s.mid) for (const x of [-3.05, -1.05, 1.05, 3.05]) s.box(x, 0.28, 2.74, 0.14, 2.24, 0.14, TRIM, { bevel: 0.02 });
  if (s.mid) for (const k of [-1, 1]) {
    s.box(k * 2.05, 0.98, 2.74, 2, 0.08, 0.1, TRIM, { bevel: 0.02 });
    if (s.fine) for (let i = 0; i < 6; i++) s.box(k * (1.25 + i * 0.31), 0.28, 2.74, 0.06, 0.72, 0.06, TRIM, { bevel: 0.01 });
  }
  if (s.fine) {
    // Rocking chair.
    s.at(-2, 0.3, 2.1, () => {
      s.box(0, 0.4, 0, 0.5, 0.07, 0.46, C.wood, { bevel: 0.02 });
      s.at(0, 0.44, -0.2, () => s.box(0, 0, 0, 0.5, 0.65, 0.06, C.wood, { bevel: 0.02 }), { rx: -0.2 });
      for (const x of [-0.22, 0.22]) s.tube([[x, 0.12, -0.42], [x, 0.02, -0.1], [x, 0.03, 0.2], [x, 0.12, 0.45]], 0.03, C.woodDark, { smooth: 6, seg: 5 });
      for (const x of [-0.22, 0.22]) for (const z of [-0.18, 0.18]) s.box(x, 0.03, z, 0.05, 0.4, 0.05, C.wood);
    }, { ry: 0.4 });
  }
  s.grounded();
}

/** Flat-topped town building with a shop at street level. */
export function townhouse1(s: Sculpt) {
  const w = 5.9, d = 5.2, h = 8.3;
  walls(s, w, h, d, WALL, { corners: false });
  // Shop front.
  s.box(0, 0, d / 2 - 0.05, w + 0.1, 2.75, 0.3, secondary(0.9), { bevel: 0.04 });
  door(s, 0, 0.16, d / 2 + 0.12, { double: true, w: 1.35, h: 2.05, paint: secondary(0.7) });
  for (const x of [-1.9, 1.9]) window(s, x, 1.35, d / 2 + 0.1, 1.5, 1.5, { panes: [2, 1] });
  awning(s, 0, 2.95, d / 2 + 0.05, w - 0.2, 1.05, ROOF, C.white);
  s.box(0, 3.02, d / 2 + 0.02, w + 0.24, 0.2, 0.3, TRIM, { bevel: 0.04 });
  for (const y of [4.3, 6.5]) {
    for (const x of [-1.85, 0, 1.85]) window(s, x, y, d / 2, 0.95, 1.35, { hood: true, box: y < 5 && x === 0 });
    for (const x of [-1.6, 1.6]) window(s, x, y, -d / 2, 0.9, 1.2, {}, Math.PI);
    for (const k of [1, -1]) for (const z of [-1.2, 1.2]) window(s, (k * w) / 2, y, z, 0.85, 1.2, {}, (k * Math.PI) / 2);
  }
  // Cornice and roof.
  s.box(0, h - 0.35, 0, w + 0.3, 0.22, d + 0.3, TRIM, { bevel: 0.05 });
  s.box(0, h - 0.1, 0, w + 0.55, 0.3, d + 0.55, TRIM, { bevel: 0.06 });
  if (s.mid) for (let i = 0; i < 9; i++) s.box(-w / 2 + 0.3 + i * 0.66, h - 0.42, d / 2 + 0.16, 0.16, 0.34, 0.24, TRIM, { bevel: 0.03 });
  s.box(0, h + 0.19, 0, w + 0.1, 0.03, d + 0.1, 0x6e6a66);
  roofKit(s, h + 0.2);
  s.grounded(1.6);
}

/** Taller brick building with bay windows and a steep slate top. */
export function townhouse2(s: Sculpt) {
  const w = 6, d = 5.3, h = 8.2;
  walls(s, w, h, d, WALL);
  door(s, 0, 0.48, d / 2, { steps: 3, light: true, arch: true, w: 1.15, h: 2.4 });
  for (const x of [-1.95, 1.95]) {
    window(s, x, 1.65, d / 2, 1.1, 1.5, { hood: true });
    // Bays run up two storeys.
    s.box(x, 3.15, d / 2 + 0.2, 1.7, 4.4, 0.72, WALL, { bevel: 0.05 });
    s.box(x, 3, d / 2 + 0.2, 1.86, 0.2, 0.86, TRIM, { bevel: 0.05 });
    s.box(x, 7.5, d / 2 + 0.2, 1.86, 0.2, 0.86, TRIM, { bevel: 0.05 });
    for (const y of [4.25, 6.4]) window(s, x, y, d / 2 + 0.56, 1.1, 1.35, { panes: [3, 2] });
  }
  for (const y of [4.25, 6.4]) window(s, 0, y, d / 2, 0.8, 1.35, { hood: true });
  for (const y of [1.6, 4.2, 6.4]) {
    for (const x of [-1.7, 0, 1.7]) window(s, x, y, -d / 2, 0.85, 1.2, {}, Math.PI);
    for (const k of [1, -1]) for (const z of [-1.3, 1.3]) window(s, (k * w) / 2, y, z, 0.85, 1.2, {}, (k * Math.PI) / 2);
  }
  s.box(0, h - 0.12, 0, w + 0.4, 0.28, d + 0.4, TRIM, { bevel: 0.06 });
  // Steep roof with dormers and a flat top.
  s.box(0, h + 0.14, 0, w + 0.2, 2.2, d + 0.2, ROOF, { taper: [0.74, 0.7], bevel: 0.06 });
  if (s.mid) for (let i = 1; i < 6; i++) {
    const t = i / 6;
    s.box(0, h + 0.14 + 2.2 * t, 0, (w + 0.2) * (1 - 0.26 * t) + 0.06, 0.06, (d + 0.2) * (1 - 0.3 * t) + 0.06, secondary(0.86), { bevel: 0.02 });
  }
  s.box(0, h + 2.32, 0, w * 0.8, 0.16, d * 0.76, TRIM, { bevel: 0.05 });
  for (const x of [-1.7, 0, 1.7]) s.at(x, h + 0.35, d / 2 - 0.3, () => {
    s.box(0, 0, 0, 0.95, 1.3, 0.9, TRIM, { bevel: 0.04 });
    window(s, 0, 0.68, 0.45, 0.58, 0.85, { sill: false });
    s.box(0, 1.28, 0, 1.12, 0.16, 1.05, secondary(0.8), { bevel: 0.05 });
  });
  chimney(s, -2.2, h + 1.6, -1.2, 1.35);
  if (s.fine) s.tube([[2.2, h + 2.4, 0], [2.2, h + 3.2, 0]], 0.03, C.steelDark, { seg: 5 });
  s.grounded(1.6);
}

/** Corner bakery with a round window and a big loaf over the door. */
export function townhouse3(s: Sculpt) {
  const w = 5.8, d = 5.2, h = 6.2;
  walls(s, w, h, d);
  s.box(0, 0, d / 2 - 0.05, w + 0.06, 2.8, 0.24, TRIM, { bevel: 0.04 });
  door(s, 1.75, 0.16, d / 2 + 0.08, { w: 1.1, h: 2.1, light: false });
  window(s, -0.85, 1.4, d / 2 + 0.06, 3, 1.55, { panes: [4, 1] });
  if (s.fine) for (let i = 0; i < 6; i++) s.ball(-2 + i * 0.46, 0.86, d / 2 + 0.25, [0.2, 0.1, 0.1], i % 2 ? 0xd9943f : 0xc27a30, { seg: 8 });
  awning(s, 0, 3, d / 2 + 0.02, w - 0.1, 1, C.white, ROOF);
  s.at(0, 3.45, d / 2 + 0.18, () => {
    s.ball(0, 0, 0, [0.95, 0.3, 0.2], 0xd9943f, { seg: 14, pow: 2.4 });
    if (s.mid) for (const x of [-0.5, -0.17, 0.17, 0.5]) s.box(x, 0.02, 0.17, 0.07, 0.32, 0.06, 0xf1c67a, { centre: true, bevel: 0.02 });
  });
  for (const x of [-1.9, 0, 1.9]) window(s, x, 4.75, d / 2, 0.9, 1.25, { shutters: x !== 0, box: x === 0 });
  for (const y of [1.6, 4.6]) {
    for (const x of [-1.6, 1.6]) window(s, x, y, -d / 2, 0.9, 1.15, {}, Math.PI);
    for (const k of [1, -1]) for (const z of [-1.1, 1.1]) window(s, (k * w) / 2, y, z, 0.8, 1.1, {}, (k * Math.PI) / 2);
  }
  hipRoof(s, w, d, h, 2.1, 0.3);
  chimney(s, -1.4, h + 0.9, -0.9, 2.2);
  chimney(s, -0.6, h + 0.9, -0.9, 1.9);
  s.grounded(1.6);
}

function roofKit(s: Sculpt, y: number) {
  if (!s.mid) { s.box(1.4, y, -1, 1.5, 1.3, 1.5, C.stone); return; }
  // Water tank, a vent and a line of washing.
  s.at(1.5, y, -1.1, () => {
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) s.box(x, 0, z, 0.1, 0.7, 0.1, C.steelDark, { bevel: 0.02 });
    s.cyl(0, 0.65, 0, 0.75, 0.75, 1.1, C.wood, { seg: 12 });
    for (const h of [0.85, 1.5]) s.cyl(0, h, 0, 0.78, 0.78, 0.07, C.steelDark, { seg: 12 });
    s.cyl(0, 1.75, 0, 0.85, 0.05, 0.42, secondary(0.8), { seg: 12, bevel: 0.01 });
  });
  s.box(-1.7, y, -1.3, 0.8, 0.5, 0.7, C.steel, { bevel: 0.05 });
  if (s.fine) {
    for (const x of [-2.2, 0.2]) s.box(x, y, 1, 0.07, 1.5, 0.07, C.woodDark);
    s.tube([[-2.2, y + 1.42, 1], [-1, y + 1.3, 1], [0.2, y + 1.42, 1]], 0.012, C.white, { seg: 4, smooth: 6 });
    const cloth = [C.red, C.white, C.blue, C.yellow];
    cloth.forEach((c, i) => s.moving(5, [-1.85 + i * 0.55, y + 1.33, 1], () => s.box(-1.75 + i * 0.52, y + 0.75, 1, 0.4, 0.56, 0.03, c, { bevel: 0.01 })));
  }
}

/** The shared house where newcomers sleep until they can buy a home. */
export function boardingHouse(s: Sculpt) {
  const w = 12.6, d = 5.6, h = 6;
  walls(s, w, h, d);
  gableRoof(s, w, d, h, 2.5);
  for (let i = 0; i < 6; i++) {
    const x = -5 + i * 2;
    window(s, x, 4.5, d / 2, 0.95, 1.2, { shutters: false, box: i % 2 === 0, hood: true });
    if (i !== 2 && i !== 3) window(s, x, 1.65, d / 2, 0.95, 1.25, { hood: true });
    for (const y of [1.65, 4.5]) window(s, x, y, -d / 2, 0.85, 1.1, {}, Math.PI);
  }
  for (const k of [1, -1]) {
    for (const y of [1.65, 4.5]) for (const z of [-1.2, 1.2]) window(s, (k * w) / 2, y, z, 0.85, 1.1, {}, (k * Math.PI) / 2);
    window(s, (k * w) / 2, h + 1.1, 0, 0.9, 0.9, { arch: true }, (k * Math.PI) / 2);
  }
  // Front gable over a double door.
  s.at(0, 0, d / 2 + 0.25, () => {
    s.box(0, 0, 0, 3, h + 0.2, 0.7, WALL, { bevel: 0.05 });
    s.at(0, 0, 0, () => gableRoof(s, 0.9, 3, h + 0.2, 1.5, { overEnd: 0.2, over: 0.2 }), { ry: Math.PI / 2 });
    door(s, 0, 0.32, 0.35, { double: true, w: 1.5, h: 2.2, steps: 2, light: true });
    window(s, 0, 4.4, 0.35, 1.5, 1.3, { panes: [3, 2], box: true });
    s.box(0, 2.9, 0.4, 2.4, 0.42, 0.14, C.woodDark, { bevel: 0.04 });
    // A bed on the sign: rooms to let.
    if (s.mid) {
      s.box(0, 3.02, 0.5, 0.8, 0.1, 0.06, C.cream, { bevel: 0.02 });
      s.box(-0.36, 3.02, 0.5, 0.08, 0.24, 0.06, C.cream, { bevel: 0.02 });
      s.ball(-0.2, 3.17, 0.5, [0.11, 0.06, 0.04], C.cream, { seg: 8 });
    }
  });
  for (const x of [-4.6, 4.6]) chimney(s, x, h + 1.2, -0.8, 2);
  s.grounded(1.6);
}

/** Half-timbered tavern with a beer mug sign. */
export function tavern(s: Sculpt) {
  const w = 6.4, d = 5, h = 2.9;
  s.box(0, 0, -0.2, w - 0.2, h, d - 0.3, C.stoneLight, { bevel: 0.06, shade: [0.82, 1] });
  s.box(0, 0, -0.2, w, 0.4, d - 0.1, C.stone, { bevel: 0.05 });
  // Upper floor sticks out over the street.
  s.box(0, h, -0.05, w + 0.2, 2.3, d + 0.3, primary(), { bevel: 0.05 });
  const timber = C.woodDark;
  s.box(0, h - 0.12, -0.05, w + 0.36, 0.28, d + 0.46, timber, { bevel: 0.05 });
  s.box(0, h + 2.2, -0.05, w + 0.32, 0.2, d + 0.42, timber, { bevel: 0.04 });
  if (s.mid) {
    const zf = d / 2 + 0.1;
    for (const x of [-3.2, -1.7, -0.62, 0.62, 1.7, 3.2]) s.box(x, h, zf, 0.2, 2.3, 0.14, timber, { bevel: 0.03 });
    for (const k of [-1, 1]) s.at(k * 2.45, h + 1.15, zf + 0.02, () => s.box(0, 0, 0, 0.16, 2.4, 0.1, timber, { centre: true, bevel: 0.03 }), { rz: k * 0.56 });
    for (const k of [-1, 1]) for (const z of [-2.5, -1.2, 0, 1.2, 2.4]) s.box(k * (w / 2 + 0.1), h, z - 0.05, 0.14, 2.3, 0.2, timber, { bevel: 0.03 });
    for (const x of [-3, -1, 1, 3]) s.box(x, h, -d / 2 - 0.2, 0.2, 2.3, 0.14, timber, { bevel: 0.03 });
  }
  s.at(0, 0, -0.05, () => gableRoof(s, w + 0.2, d + 0.3, h + 2.3, 2.3, { over: 0.4, gable: primary(0.94) }));
  chimney(s, 2, h + 3.3, -1, 1.5, C.stone);
  window(s, 0, h + 1.2, d / 2 + 0.1, 0.9, 1.1, { box: true, frame: timber });
  for (const k of [1, -1]) for (const z of [-0.65, 0.55]) window(s, k * (w / 2 + 0.1), h + 1.2, z, 0.7, 1, { frame: timber }, (k * Math.PI) / 2);
  door(s, 0, 0.16, d / 2 - 0.35, { arch: true, w: 1.25, h: 2.3, paint: C.woodDark });
  for (const x of [-2.05, 2.05]) {
    window(s, x, 1.5, d / 2 - 0.35, 1.35, 1.2, { panes: [4, 3], frame: timber });
    lantern(s, x > 0 ? 1.02 : -1.02, 2.05, d / 2 - 0.2);
  }
  for (const x of [-1.8, 1.8]) window(s, x, 1.5, -d / 2 + 0.05, 0.9, 1, { frame: timber }, Math.PI);
  hangingSign(s, 2.95, h + 0.35, d / 2 + 0.05, C.green, () => {
    s.cyl(0, -0.2, 0, 0.14, 0.14, 0.32, C.yellow, { seg: 8 });
    s.ball(0, 0.15, 0, [0.17, 0.08, 0.1], C.white, { seg: 8 });
    s.tube([[0.13, 0.04, 0], [0.24, 0, 0], [0.24, -0.1, 0], [0.13, -0.14, 0]], 0.025, C.yellow, { seg: 5, smooth: 6 });
  });
  if (s.mid) for (const [x, z] of [[-2.9, 2.55], [-2.35, 2.6]]) barrel(s, x, 0, z);
  s.grounded();
}

export function barrel(s: Sculpt, x: number, y: number, z: number, k = 1) {
  s.at(x, y, z, () => {
    s.lathe(0, 0, 0, [[0, 0], [0.24, 0], [0.31, 0.22], [0.32, 0.42], [0.31, 0.6], [0.24, 0.82], [0.2, 0.82], [0.2, 0.78], [0, 0.78]], C.wood, { seg: 12 });
    if (s.mid) for (const h of [0.14, 0.6]) s.cyl(0, h, 0, 0.315, 0.33, 0.07, metal(C.steelDark, 0.4), { seg: 12, bevel: 0.01 });
  }, { s: k });
}

/** Training hall with two sweeping roofs, open at the front. */
export function dojo(s: Sculpt) {
  const w = 13, d = 4.6;
  const red = 0xb8402f, plaster = 0xf3ead6;
  s.box(0, 0, 0.1, w + 1.4, 0.5, d + 0.7, C.stone, { bevel: 0.07 });
  s.box(0, 0, d / 2 + 0.28, 3.4, 0.26, 0.4, C.stoneLight, { bevel: 0.05 });
  s.box(0, 0.5, -0.25, w, 3, d - 0.7, plaster, { bevel: 0.04, shade: [0.88, 1] });
  // Dark hall behind paper screens.
  s.box(0, 0.5, d / 2 - 0.66, 4.4, 2.6, 0.14, 0x3a2c2a, { bevel: 0.02 });
  const paper = lit(0xfff2d0, Glow.window);
  for (let i = 0; i < 4; i++) {
    const x = [-5.1, -3.4, 3.4, 5.1][i];
    s.box(x, 0.75, d / 2 - 0.6, 1.5, 2.2, 0.08, paper, { bevel: 0.01 });
    if (s.fine) {
      for (const k of [-0.37, 0, 0.37]) s.box(x + k, 0.75, d / 2 - 0.55, 0.045, 2.2, 0.04, C.woodDark, { bevel: 0.005 });
      for (const k of [0.4, 0.95, 1.5]) s.box(x, 0.75 + k, d / 2 - 0.55, 1.5, 0.045, 0.04, C.woodDark, { bevel: 0.005 });
    }
    if (s.mid) s.box(x, 0.6, d / 2 - 0.58, 1.66, 0.14, 0.14, C.woodDark, { bevel: 0.02 });
  }
  for (const x of [-1.45, 1.45]) {
    s.box(x, 0.62, d / 2 - 0.57, 1.4, 2.4, 0.08, paper, { bevel: 0.01 });
    if (s.fine) for (const k of [0.6, 1.2, 1.8]) s.box(x, 0.62 + k, d / 2 - 0.52, 1.4, 0.045, 0.04, C.woodDark, { bevel: 0.005 });
  }
  for (const x of [-6.4, -4.25, -2.3, 2.3, 4.25, 6.4]) {
    s.cyl(x, 0.5, d / 2 - 0.2, 0.17, 0.16, 3.05, red, { seg: 10 });
    if (s.mid) s.box(x, 0.45, d / 2 - 0.2, 0.46, 0.2, 0.46, C.stoneDark, { bevel: 0.04 });
  }
  if (s.mid) s.box(0, 3.1, d / 2 - 0.2, w + 0.3, 0.26, 0.24, red, { bevel: 0.04 });
  for (const k of [1, -1]) window(s, k * (w / 2), 2.1, -0.3, 1.2, 1.2, { frame: C.woodDark }, (k * Math.PI) / 2);
  for (const x of [-4, 0, 4]) window(s, x, 2.1, -d / 2 + 0.1, 1.4, 1.1, { frame: C.woodDark, panes: [4, 2] }, Math.PI);
  sweptRoof(s, w + 1.9, d + 0.85, 3.45, 1.5, 0.52);
  s.box(0, 4.75, -0.05, w * 0.55, 1.05, d * 0.42, plaster, { bevel: 0.03 });
  if (s.mid) for (let i = -3; i <= 3; i++) s.box(i * 0.95, 4.85, d * 0.21 - 0.03, 0.55, 0.55, 0.08, paper, { bevel: 0.01 });
  sweptRoof(s, w * 0.55 + 1.7, d * 0.42 + 1.5, 5.7, 1.6, 0.5);
  // Ridge with curled ends.
  const y = 7.3;
  s.tube([[-3.2, y + 0.38, -0.05], [-2.7, y + 0.05, -0.05], [-1.4, y, -0.05], [1.4, y, -0.05], [2.7, y + 0.05, -0.05], [3.2, y + 0.38, -0.05]], [0.09, 0.16, 0.17, 0.17, 0.16, 0.09], metal(C.gold, 0.5), { smooth: 14, seg: 6 });
  // Sign over the entrance and two lanterns.
  s.box(0, 3.5, d / 2 + 0.32, 2.1, 0.8, 0.14, C.woodDark, { bevel: 0.04 });
  if (s.mid) {
    s.tube([[-0.25, 3.68, d / 2 + 0.42], [0.1, 3.95, d / 2 + 0.42], [0.35, 4.1, d / 2 + 0.42]], 0.06, C.gold, { seg: 5 });
    s.tube([[-0.42, 4.05, d / 2 + 0.42], [0, 3.92, d / 2 + 0.42], [0.42, 3.7, d / 2 + 0.42]], 0.05, C.gold, { seg: 5 });
    for (const x of [-1.9, 1.9]) {
      s.ball(x, 2.75, d / 2 + 0.05, [0.27, 0.34, 0.27], lit(0xf05a3c, Glow.lamp), { seg: 10 });
      for (const h of [2.38, 3.02]) s.cyl(x, h, d / 2 + 0.05, 0.15, 0.15, 0.08, C.ink, { seg: 8 });
      s.box(x, 3.1, d / 2 + 0.05, 0.03, 0.3, 0.03, C.ink);
    }
  }
  s.grounded(1, 0.8);
}

/** Roof whose corners sweep up. */
function sweptRoof(s: Sculpt, w: number, d: number, y: number, rise: number, top: number) {
  const nx = 12, nz = 6;
  const layer = (lift: number, shade: number, grow: number) => {
    for (const [side, along, across] of [[0, w, d], [1, d, w]] as const) for (const k of [1, -1]) s.at(0, y + lift, 0, () => {
      s.cloth(side ? nz : nx, 5, (u, v) => {
        const t = 1 - v; // 0 at the eaves, 1 at the top
        const curve = t * t * 0.55 + t * 0.45;
        const inset = across / 2 - (across / 2) * t * (1 - (side ? (w * top) / w : 0.12));
        const half = (along / 2) * (1 - t * (1 - (side ? 0.12 : top)));
        const px = (u * 2 - 1) * (half + grow * (1 - t));
        const corner = Math.abs(u * 2 - 1) ** 4 * (1 - t) ** 2 * 0.55;
        return [px, curve * rise + corner, k * (inset + grow * (1 - t))];
      }, secondary(shade));
    }, { ry: side ? Math.PI / 2 : 0 });
  };
  layer(0.12, 1, 0);
  layer(-0.06, 0.6, 0);
  if (s.mid) {
    // Rolls of tile running down the front and back.
    const n = s.fine ? Math.round(w / 0.5) : Math.round(w / 1.1);
    for (let i = 0; i <= n; i++) for (const k of [1, -1]) {
      const u = (i / n) * 2 - 1;
      const pts = [0, 0.35, 0.7, 1].map((t) => {
        const curve = t * t * 0.55 + t * 0.45;
        const inset = d / 2 - (d / 2) * t * 0.88;
        return [u * (w / 2) * (1 - t * (1 - top)), y + 0.15 + curve * rise + Math.abs(u) ** 4 * (1 - t) ** 2 * 0.55, k * inset] as const;
      });
      s.tube(pts, 0.055, secondary(0.85), { seg: 5, caps: 'round' });
    }
    // Thick eaves.
    for (const k of [1, -1]) {
      const pts = Array.from({ length: 13 }, (_, i) => { const u = (i / 12) * 2 - 1; return [u * (w / 2), y + 0.05 + Math.abs(u) ** 4 * 0.55, (k * d) / 2] as const; });
      s.tube(pts, 0.1, accent(0.9), { seg: 6 });
    }
    for (const k of [1, -1]) {
      const pts = Array.from({ length: 9 }, (_, i) => { const u = (i / 8) * 2 - 1; return [(k * w) / 2, y + 0.05 + Math.abs(u) ** 4 * 0.55, u * (d / 2)] as const; });
      s.tube(pts, 0.1, accent(0.9), { seg: 6 });
    }
  }
}

export { glass };
