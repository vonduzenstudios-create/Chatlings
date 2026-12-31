import { accent, C, darker, Glow, lit, metal, primary, secondary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2 } from '../kit/sculpt';
import { glass } from './parts';

/** Vehicles face +z. Their wheels turn as the vehicle moves. */

function wheel(s: Sculpt, x: number, z: number, r: number, w: number, hub: Paint = C.steel) {
  s.moving(Motion.roll, [x, r, z], () => s.at(x, r, z, () => {
    s.cyl(0, -w / 2, 0, r, r, w, 0x2b2f36, { seg: 16, bevel: 0.05 });
    if (!s.mid) return;
    for (const k of [1, -1]) {
      s.cyl(0, k > 0 ? w / 2 - 0.02 : -w / 2 - 0.02, 0, r * 0.6, r * 0.55, 0.04, hub, { seg: 14, bevel: 0.01 });
      if (s.fine) for (let i = 0; i < 5; i++) s.cyl(Math.sin(i * 1.257) * r * 0.36, k > 0 ? w / 2 : -w / 2 - 0.03, Math.cos(i * 1.257) * r * 0.36, r * 0.08, r * 0.08, 0.03, C.steelDark, { seg: 6, bevel: 0.004 });
    }
  }, { rz: Math.PI / 2 }));
}

export function bus(s: Sculpt) {
  const w = 2.4, L = 6.8;
  s.box(0, 0.42, 0, w, 1.05, L, primary(), { bevel: 0.16 });
  s.box(0, 1.35, 0, w - 0.02, 1.35, L - 0.02, primary(), { bevel: 0.3, taper: [0.94, 0.97] });
  s.box(0, 2.62, 0, w - 0.36, 0.14, L - 0.6, C.white, { bevel: 0.06 });
  s.box(0, 1.2, 0, w + 0.03, 0.14, L + 0.03, C.white, { bevel: 0.05 });
  s.box(0, 0.36, 0, w + 0.04, 0.16, L - 0.1, C.ink, { bevel: 0.05 });
  // Side windows, and the doors on the kerb side.
  for (const k of [1, -1]) for (let i = 0; i < 5; i++) {
    const z = -2.55 + i * 1.18;
    if (k < 0 && i === 4) continue;
    s.at(k * (w / 2 - 0.015), 1.92, z, () => s.box(0, 0, 0, 1, 0.78, 0.06, glass, { centre: true, bevel: 0.025 }), { ry: (k * Math.PI) / 2, rx: -0.05 });
  }
  s.at(-(w / 2 + 0.005), 0.5, 2.2, () => { s.box(0, 0, 0, 1, 1.85, 0.08, C.ink, { bevel: 0.03 }); for (const x of [-0.24, 0.24]) s.box(x, 0.14, 0.03, 0.4, 1.6, 0.06, glass, { bevel: 0.02 }); }, { ry: -Math.PI / 2 });
  // Front and back.
  s.at(0, 1.92, L / 2 - 0.02, () => s.box(0, 0, 0, 1.95, 0.86, 0.08, glass, { centre: true, bevel: 0.05 }), { rx: -0.04 });
  s.box(0, 1.92, -L / 2 + 0.02, 1.7, 0.7, 0.08, glass, { centre: true, bevel: 0.05 });
  s.box(0, 2.42, L / 2 - 0.06, 1.35, 0.24, 0.12, lit(0xffb347, Glow.always), { centre: true, bevel: 0.03 });
  for (const x of [-0.85, 0.85]) {
    s.at(x, 0.86, L / 2 - 0.02, () => s.cyl(0, 0, 0, 0.17, 0.15, 0.08, lit(0xfff3cf), { seg: 12 }), { rx: Math.PI / 2 });
    s.box(x, 0.86, -L / 2, 0.26, 0.2, 0.06, lit(C.red), { centre: true, bevel: 0.03 });
  }
  if (s.mid) {
    s.box(0, 0.5, L / 2 + 0.02, w - 0.1, 0.18, 0.16, C.steel, { bevel: 0.06 });
    s.box(0, 0.8, L / 2, 0.85, 0.2, 0.05, C.ink, { bevel: 0.03 });
    for (const k of [1, -1]) { s.box(k * (w / 2 + 0.16), 1.75, L / 2 - 0.25, 0.1, 0.34, 0.2, C.ink, { bevel: 0.03 }); s.box(k * (w / 2 + 0.06), 2.05, L / 2 - 0.25, 0.22, 0.05, 0.05, C.ink); }
    for (const z of [-2.15, 2.05]) for (const k of [1, -1]) s.at(k * (w / 2 - 0.1), 0.5, z, () => s.cyl(0, -0.12, 0, 0.6, 0.6, 0.24, C.ink, { seg: 16 }), { rz: Math.PI / 2 });
  }
  for (const z of [-2.15, 2.05]) for (const x of [-1.06, 1.06]) wheel(s, x, z, 0.48, 0.34);
}

/** Small car. v: 0 hatchback, 1 pickup, 2 round taxi. */
export function car(s: Sculpt, v: number) {
  const w = 1.6, L = 3.4;
  const body = v === 2 ? C.yellow : primary();
  s.box(0, 0.3, 0, w, 0.5, L, body, { bevel: 0.16 });
  if (v === 1) {
    s.box(0, 0.75, 0.25, w - 0.12, 0.66, 1.15, body, { bevel: 0.14, taper: [0.88, 0.72] });
    s.box(0, 0.72, -1.05, w, 0.26, 1.3, body, { bevel: 0.05 });
    s.box(0, 0.9, -1.05, w - 0.24, 0.09, 1.1, C.woodDark);
    if (s.mid) for (const [x, z] of [[-0.3, -0.85], [0.32, -1.2]]) s.box(x, 0.92, z, 0.5, 0.42, 0.5, C.woodLight, { bevel: 0.03 });
  } else s.box(0, 0.75, -0.25, w - 0.12, 0.66, 1.95, body, { bevel: 0.2, taper: [0.86, 0.68] });
  const cz = v === 1 ? 0.25 : -0.25, cl = v === 1 ? 1.15 : 1.95;
  s.at(0, 1.06, cz + cl * 0.42, () => s.box(0, 0, 0, 1.18, 0.42, 0.05, glass, { centre: true, bevel: 0.02 }), { rx: v === 1 ? -0.24 : -0.44 });
  s.at(0, 1.06, cz - cl * 0.42, () => s.box(0, 0, 0, 1.1, 0.38, 0.05, glass, { centre: true, bevel: 0.02 }), { rx: v === 1 ? 0.24 : 0.44 });
  for (const k of [1, -1]) for (const z of v === 1 ? [cz] : [cz - 0.36, cz + 0.36]) s.at(k * (w / 2 - 0.115), 1.06, z, () => s.box(0, 0, 0, v === 1 ? 0.7 : 0.58, 0.36, 0.05, glass, { centre: true, bevel: 0.02 }), { ry: (k * Math.PI) / 2, rx: -0.14 });
  for (const x of [-0.55, 0.55]) {
    s.at(x, 0.62, L / 2 - 0.03, () => s.cyl(0, 0, 0, 0.13, 0.12, 0.07, lit(0xfff3cf), { seg: 10 }), { rx: Math.PI / 2 });
    s.box(x, 0.62, -L / 2, 0.24, 0.13, 0.05, lit(C.red), { centre: true, bevel: 0.02 });
  }
  if (s.mid) {
    for (const k of [1, -1]) s.box(0, 0.33, k * (L / 2 + 0.01), w - 0.08, 0.13, 0.13, C.steel, { bevel: 0.05 });
    s.box(0, 0.56, L / 2, 0.55, 0.13, 0.04, C.ink, { bevel: 0.02 });
  }
  if (v === 2) { s.box(0, 1.41, -0.25, 0.5, 0.17, 0.2, lit(C.white), { bevel: 0.04 }); if (s.mid) for (const k of [1, -1]) for (let i = 0; i < 10; i++) s.box(k * (w / 2 + 0.002), i % 2 ? 0.6 : 0.68, -1.1 + i * 0.22, 0.02, 0.08, 0.22, C.ink); }
  for (const z of [-1.05, 1.08]) for (const x of [-0.7, 0.7]) wheel(s, x, z, 0.32, 0.24, C.white);
}

/** A car of the express: open on top, with seats upstairs, and a rounded cab at both ends, because it never turns round. It rides astride its beam. */
export function expressCar(s: Sculpt) {
  const w = 2.62, L = 9.9, deck = 2.5, body = primary(), nose = 1.5, long = L - nose * 2;
  // Skirts that reach down beside the beam, and rollers under them.
  for (const k of [1, -1]) s.box(k * 1.2, -0.62, 0, 0.2, 1.2, long + 0.7, C.cream, { bevel: 0.08 });
  s.box(0, 0.12, 0, w - 0.1, 0.3, long + 1.6, C.ink, { bevel: 0.05 });
  s.box(0, 0.4, 0, w, 1.02, long, body, { bevel: 0.1 });
  s.box(0, 1.3, 0, w - 0.03, 1.2, long, body, { bevel: 0.06 });
  s.box(0, 1.14, 0, w + 0.03, 0.16, long, C.cream, { bevel: 0.05 });
  s.box(0, 2.38, 0, w + 0.05, 0.14, long + 0.4, C.cream, { bevel: 0.05 });
  // One long window on each side, with slim posts in it.
  for (const k of [1, -1]) {
    s.at(k * (w / 2 + 0.004), 1.84, 0, () => s.box(0, 0, 0, long - 0.5, 0.78, 0.05, glass, { centre: true, bevel: 0.03 }), { ry: (k * Math.PI) / 2 });
    for (let i = 1; i < 5; i++) s.box(k * (w / 2 + 0.03), 1.45, -long / 2 + (i * long) / 5, 0.03, 0.78, 0.09, body, { bevel: 0.01 });
    // Doors on both sides, near the front.
    s.at(k * (w / 2 + 0.02), 0.42, 2.7, () => { s.box(0, 0, 0, 1.1, 1.9, 0.08, C.ink, { bevel: 0.03 }); for (const x of [-0.26, 0.26]) s.box(x, 0.1, 0.03, 0.44, 1.68, 0.06, glass, { bevel: 0.02 }); }, { ry: (k * Math.PI) / 2 });
  }
  // The two noses, lower towards the front, with a wide windscreen and a bright lamp.
  for (const k of [1, -1]) s.at(0, 0, 0, () => {
    const z = long / 2 + nose / 2;
    s.box(0, 0.3, z, w - 0.04, 1.02, nose, body, { bevel: 0.22, taper: [0.94, 0.9], lean: [0, -0.06] });
    s.box(0, 1.22, z - 0.08, w - 0.16, 1.16, nose - 0.16, body, { bevel: 0.16, taper: [0.9, 0.62], lean: [0, -0.28] });
    s.box(0, 1.14, z - 0.02, w - 0.02, 0.12, nose - 0.04, C.cream, { bevel: 0.05 });
    s.at(0, 1.76, long / 2 + nose - 0.34, () => s.box(0, 0, 0, w - 0.7, 0.74, 0.08, glass, { centre: true, bevel: 0.05 }), { rx: -0.42 });
    for (const x of [-0.82, 0.82]) s.at(x, 0.86, long / 2 + nose - 0.05, () => s.cyl(0, 0, 0, 0.17, 0.15, 0.08, lit(0xfff3cf), { seg: 12 }), { rx: Math.PI / 2 });
    s.box(0, 0.62, long / 2 + nose - 0.04, 0.7, 0.13, 0.08, metal(C.brass, 0.5), { centre: true, bevel: 0.03 });
    // Upstairs: a windscreen in front of the first row.
    s.box(0, deck, long / 2 + 0.12, w - 0.1, 0.5, 0.1, body, { bevel: 0.03 });
    s.at(0, deck + 0.8, long / 2 + 0.02, () => s.box(0, 0, 0, w - 0.3, 0.62, 0.05, glass, { centre: true, bevel: 0.02 }), { rx: -0.34 });
  }, { ry: k > 0 ? 0 : Math.PI });
  for (const k of [1, -1]) {
    s.box(k * (w / 2 - 0.06), deck, 0, 0.09, 0.56, long + 0.2, body, { bevel: 0.03 });
    s.box(k * (w / 2 - 0.06), deck + 0.58, 0, 0.12, 0.07, long + 0.2, metal(C.brass, 0.5), { bevel: 0.02 });
  }
  for (const z of [2.7, 1.55, 0.4, -0.75, -1.9, -3.05]) for (const k of [1, -1]) {
    s.box(k * 0.64, deck, z - 0.05, 1, 0.42, 0.42, C.ink, { bevel: 0.03 });
    s.box(k * 0.64, deck + 0.4, z - 0.02, 1.02, 0.1, 0.5, secondary(), { bevel: 0.03 });
    s.box(k * 0.64, deck + 0.46, z - 0.3, 1.02, 0.5, 0.1, secondary(), { bevel: 0.03 });
  }
  // A bellows towards the next car.
  s.box(0, 0.5, -L / 2 - 0.2, 1.5, 1.5, 0.45, C.ink, { bevel: 0.04 });
}

/** Steam engine with a red boiler. */
export function trainEngine(s: Sculpt) {
  const red = primary(), dark = 0x2d3640;
  s.box(0, 0.55, 0, 2, 0.3, 6.6, dark, { bevel: 0.05 });
  s.at(0, 1.72, 1.05, () => {
    s.cyl(0, -1.95, 0, 0.82, 0.82, 3.9, red, { seg: 18, bevel: 0.05 });
    s.cyl(0, 1.95, 0, 0.86, 0.8, 0.22, dark, { seg: 18, bevel: 0.05 });
    if (s.mid) { for (const y of [-1.1, 0, 1.1]) s.cyl(0, y, 0, 0.85, 0.85, 0.11, metal(C.brass), { seg: 18, bevel: 0.02 }); s.cyl(0, 2.14, 0, 0.5, 0.46, 0.06, metal(C.brass), { seg: 16 }); }
  }, { rx: Math.PI / 2 });
  // Cab.
  s.box(0, 0.85, -2.05, 2.1, 1.9, 1.9, red, { bevel: 0.08 });
  s.box(0, 2.75, -2.05, 2.4, 0.18, 2.3, dark, { bevel: 0.08, taper: [0.8, 0.96] });
  for (const k of [1, -1]) s.at(k * 1.06, 2.05, -2.05, () => s.box(0, 0, 0, 1.1, 0.8, 0.05, glass, { centre: true, bevel: 0.02 }), { ry: (k * Math.PI) / 2 });
  for (const x of [-0.62, 0.62]) s.box(x, 2.45, -1.08, 0.5, 0.36, 0.05, glass, { centre: true, bevel: 0.02 });
  // Chimney, domes, lamp and cow-catcher.
  s.lathe(0, 2.42, 2.45, [[0.26, 0], [0.2, 0.18], [0.2, 0.6], [0.42, 0.98], [0.44, 1.1], [0.3, 1.1], [0.28, 0.9], [0, 0.9]], dark, { seg: 14 });
  s.lathe(0, 2.42, 1.2, [[0.32, 0], [0.32, 0.28], [0.22, 0.45], [0, 0.5]], metal(C.brass), { seg: 14, smooth: true });
  if (s.mid) s.lathe(0, 2.45, 0.1, [[0.24, 0], [0.24, 0.2], [0.14, 0.34], [0, 0.36]], metal(C.brass), { seg: 12, smooth: true });
  s.at(0, 2.55, 3.05, () => { s.cyl(0, -0.12, 0, 0.22, 0.24, 0.26, dark, { seg: 12 }); s.cyl(0, 0.13, 0, 0.19, 0.19, 0.03, lit(0xfff3cf), { seg: 12 }); }, { rx: Math.PI / 2 });
  s.box(0, 0.12, 3.35, 2, 0.5, 0.5, red, { bevel: 0.05, taper: [0.9, 0.3], lean: [0, -0.14] });
  if (s.fine) for (let i = -4; i <= 4; i++) s.at(i * 0.21, 0.36, 3.44, () => s.box(0, 0, 0, 0.07, 0.52, 0.07, metal(C.steel, 0.5), { centre: true }), { rx: -0.45 });
  for (const z of [-2.4, -0.95, 0.5]) for (const k of [1, -1]) bigWheel(s, k * 0.86, z, 0.56);
  for (const z of [1.75, 2.75]) for (const k of [1, -1]) bigWheel(s, k * 0.86, z, 0.36);
  if (s.mid) for (const k of [1, -1]) { s.box(k * 1.02, 0.52, -0.95, 0.07, 0.12, 3.2, metal(C.steel), { centre: true, bevel: 0.02 }); s.box(k * 1, 0.42, 1.62, 0.3, 0.42, 0.75, red, { bevel: 0.06 }); }
}

function bigWheel(s: Sculpt, x: number, z: number, r: number) {
  s.moving(Motion.roll, [x, r, z], () => s.at(x, r, z, () => {
    if (!s.mid) { s.cyl(0, -0.07, 0, r, r, 0.14, C.steelDark, { seg: 12 }); return; }
    s.lathe(0, -0.07, 0, [[r * 0.8, 0], [r, 0], [r, 0.14], [r * 0.8, 0.14], [r * 0.8, 0]], metal(C.steelDark, 0.5), { seg: 18 });
    s.cyl(0, -0.08, 0, r * 0.24, r * 0.24, 0.16, primary(), { seg: 10 });
    for (let i = 0; i < (s.fine ? 6 : 3); i++) s.box(0, 0, 0, 0.08, 0.07, r * 1.7, primary(), { centre: true, bevel: 0.01 }), s.at(0, 0, 0, () => s.box(0, 0, 0, 0.07, 0.07, r * 1.7, primary(), { centre: true, bevel: 0.01 }), { ry: (i * Math.PI) / (s.fine ? 6 : 3) });
  }, { rz: Math.PI / 2 }));
}

export function trainCarriage(s: Sculpt) {
  const w = 2.2, L = 6.5;
  s.box(0, 0.55, 0, 1.9, 0.25, L + 0.2, 0x2d3640, { bevel: 0.05 });
  s.box(0, 0.8, 0, w, 0.95, L, primary(), { bevel: 0.07 });
  s.box(0, 1.72, 0, w, 1.2, L, C.cream, { bevel: 0.07 });
  s.box(0, 1.68, 0, w + 0.05, 0.12, L + 0.05, metal(C.brass, 0.5), { bevel: 0.03 });
  s.box(0, 2.88, 0, w + 0.24, 0.3, L + 0.2, secondary(), { bevel: 0.12, taper: [0.72, 0.97] });
  s.box(0, 3.15, 0, 1, 0.24, L - 1.2, secondary(0.85), { bevel: 0.06 });
  for (const k of [1, -1]) for (let i = 0; i < 5; i++) s.at(k * (w / 2 + 0.005), 2.27, -2.4 + i * 1.2, () => {
    if (s.mid) s.box(0, 0, -0.01, 0.98, 0.88, 0.06, C.woodDark, { centre: true, bevel: 0.02 });
    s.box(0, 0, 0.01, 0.84, 0.74, 0.07, glass, { centre: true, bevel: 0.02 });
  }, { ry: (k * Math.PI) / 2 });
  for (const k of [1, -1]) s.at(0, 0.82, k * (L / 2 + 0.01), () => { s.box(0, 0, 0, 0.8, 1.9, 0.06, C.woodDark, { bevel: 0.02 }); s.box(0, 1, 0.02, 0.52, 0.65, 0.06, glass, { bevel: 0.02 }); }, { ry: k > 0 ? 0 : Math.PI });
  for (const z of [-2.35, -1.45, 1.45, 2.35]) for (const k of [1, -1]) bigWheel(s, k * 0.86, z, 0.38);
}

/** A carriage without walls, so that everyone can see who is on board. */
export function trainOpenCarriage(s: Sculpt) {
  const w = 2.2, L = 6.5;
  s.box(0, 0.55, 0, 1.9, 0.25, L + 0.2, 0x2d3640, { bevel: 0.05 });
  s.box(0, 0.8, 0, w, 0.16, L, C.woodDark, { bevel: 0.04 });
  for (const k of [1, -1]) {
    s.box(k * 1.05, 0.92, 0, 0.09, 0.5, L, primary(), { bevel: 0.03 });
    s.box(k * 1.05, 1.42, 0, 0.13, 0.07, L + 0.05, metal(C.brass, 0.5), { bevel: 0.02 });
    s.box(0, 0.92, k * (L / 2 - 0.05), w, 0.62, 0.1, primary(), { bevel: 0.03 });
  }
  for (const z of ROWS) {
    s.box(0, 0.94, z - 0.05, 1.8, 0.4, 0.42, C.wood, { bevel: 0.03 });
    s.box(0, 1.34, z - 0.02, 1.86, 0.07, 0.52, C.woodLight, { bevel: 0.02 });
    s.box(0, 1.4, z - 0.3, 1.86, 0.5, 0.07, C.woodLight, { bevel: 0.02 });
  }
  for (const z of [-2.35, -1.45, 1.45, 2.35]) for (const k of [1, -1]) bigWheel(s, k * 0.86, z, 0.38);
}
const ROWS = [-2.3, -1.15, 0, 1.15, 2.3];

export function trainWagon(s: Sculpt, v: number) {
  s.box(0, 0.55, 0, 1.9, 0.25, 6.7, 0x2d3640, { bevel: 0.05 });
  s.box(0, 0.8, 0, 2.2, 0.16, 6.5, C.woodDark, { bevel: 0.04 });
  for (const k of [1, -1]) { s.box(k * 1.05, 0.9, 0, 0.1, 0.85, 6.5, primary(), { bevel: 0.03 }); s.box(0, 0.9, k * 3.2, 2.2, 0.85, 0.1, primary(), { bevel: 0.03 }); }
  if (s.mid) for (const k of [1, -1]) for (let i = 0; i < 6; i++) s.box(k * 1.12, 0.85, -2.75 + i * 1.1, 0.08, 0.92, 0.12, C.ink, { bevel: 0.02 });
  if (v % 2) for (let i = 0; i < 5; i++) s.blob((i % 2) * 0.5 - 0.25, 1.45, -2.4 + i * 1.2, [0.85, 0.55, 0.8], 0x3b3f47, { facet: true, seed: i, detail: 1 });
  else for (const [x, y] of [[-0.62, 1], [0, 1], [0.62, 1], [-0.31, 1.5], [0.31, 1.5], [0, 2]]) s.at(x, y + 0.2, 0, () => { s.cyl(0, -3, 0, 0.29, 0.27, 6, C.bark, { seg: 9 }); for (const q of [-3.01, 2.99]) s.cyl(0, q, 0, 0.2, 0.2, 0.02, C.woodLight, { seg: 9, bevel: 0.004 }); }, { rx: Math.PI / 2 });
  for (const z of [-2.35, -1.45, 1.45, 2.35]) for (const k of [1, -1]) bigWheel(s, k * 0.86, z, 0.38);
}

/** Shape of a boat hull seen from inside: v runs from the keel to the rail. */
function hull(s: Sculpt, w: number, L: number, h: number, outside: Paint, inside: Paint, y0 = 0) {
  const f = (k: number, grow: number) => (u: number, v: number) => {
    const z = (u * 2 - 1) * (L / 2);
    const bow = Math.max(0, u * 2 - 1), stern = Math.max(0, 1 - u * 2);
    const width = (w / 2) * (1 - bow ** 2.4) * (1 - stern ** 5 * 0.35) * (0.45 + 0.55 * Math.sqrt(v));
    return [k * (width + grow * (width > 0.02 ? 1 : 0)), y0 + v * h * (1 + bow ** 2 * 0.35 + stern ** 3 * 0.08) + (1 - v) * bow ** 3 * h * 0.5, z + bow * v * 0.25] as const;
  };
  for (const k of [1, -1]) {
    s.cloth(14, 4, f(k, 0), k > 0 ? inside : outside, { back: k > 0 ? outside : inside });
    const rim = Array.from({ length: 15 }, (_, i) => f(k, 0.02)(i / 14, 1));
    s.tube(rim, 0.06, inside, { seg: 5 });
  }
  s.cloth(14, 1, (u, v) => { const a = f(-1, 0)(u, 0), b = f(1, 0)(u, 0); return [a[0] + (b[0] - a[0]) * v, a[1], a[2]]; }, outside, { back: inside });
  // Flat stern.
  const a = [1, 0.5, 0].map((v) => f(1, 0)(0, v)), b = [1, 0.5, 0].map((v) => f(-1, 0)(0, v));
  for (let i = 0; i < 2; i++) s.sheet(a[i], b[i], b[i + 1], a[i + 1], outside);
}

export function rowboat(s: Sculpt) {
  s.moving(Motion.bob, [0, 0, 0], () => {
    hull(s, 1.4, 3.4, 0.62, primary(), C.woodLight, -0.18);
    s.box(0, 0, -0.1, 1, 0.05, 2.5, C.wood);
    for (const z of [-0.95, 0.2]) s.box(0, 0.24, z, 1.22, 0.07, 0.3, C.wood, { bevel: 0.02 });
    if (s.mid) for (const k of [1, -1]) s.at(k * 0.62, 0.5, -0.3, () => { s.tube([[-0.5, 0.05, 0], [1.1, -0.2, 0]], 0.03, C.woodDark, { seg: 5 }); s.ball(1.25, -0.23, 0, [0.28, 0.03, 0.09], C.woodDark, { seg: 8 }); }, { s: [k, 1, 1], ry: k * 0.5 });
  });
}

export function fishingBoat(s: Sculpt) {
  s.moving(Motion.bob, [0, 0, 0], () => {
    hull(s, 2.7, 7.4, 1.5, primary(), C.woodLight, -0.6);
    if (s.mid) for (const k of [1, -1]) s.tube(Array.from({ length: 12 }, (_, i) => { const u = i / 11, bow = Math.max(0, u * 2 - 1), st = Math.max(0, 1 - u * 2); return [k * 1.35 * (1 - bow ** 2.4) * (1 - st ** 5 * 0.35) * 0.96, 0.55 + bow ** 2 * 0.42, (u * 2 - 1) * 3.7 + bow * 0.2] as const; }), 0.05, C.white, { seg: 5 });
    s.box(0, 0.35, -0.3, 2.25, 0.08, 5.4, C.wood);
    s.box(0, 0.4, -0.9, 1.6, 1.85, 1.9, C.white, { bevel: 0.06 });
    s.box(0, 2.25, -0.9, 1.95, 0.14, 2.3, secondary(), { bevel: 0.05 });
    s.box(0, 1.65, 0.07, 1.2, 0.6, 0.05, glass, { centre: true, bevel: 0.02 });
    for (const k of [1, -1]) s.at(k * 0.81, 1.65, -0.9, () => s.box(0, 0, 0, 1.1, 0.55, 0.05, glass, { centre: true, bevel: 0.02 }), { ry: (k * Math.PI) / 2 });
    s.cyl(0, 2.3, -0.5, 0.07, 0.04, 2.6, C.woodDark, { seg: 7 });
    s.at(0, 2.7, -0.5, () => s.tube([[0, 0, 0], [0, 1.1, -2.4]], 0.045, C.woodDark, { seg: 5 }));
    s.ball(0, 4.95, -0.5, 0.1, lit(0xff5a3c, Glow.always), { seg: 8 });
    if (s.mid) {
      s.tube([[0, 4.8, -0.5], [0, 3.8, -2.9], [0, 0.95, -3.4]], 0.015, C.ink, { seg: 4 });
      s.cloth(6, 5, (u, v) => [(u - 0.5) * 1.6 * (1 - v * 0.3), 3.55 - v * 2.3 + Math.sin(u * 3.1) * 0.12, -2.75 - v * 0.3 + Math.sin(v * 3) * 0.2], 0x86b0a0);
      s.box(0.6, 0.42, 1.5, 0.7, 0.45, 0.55, C.blue, { bevel: 0.04 }); s.box(-0.5, 0.42, 1.8, 0.6, 0.4, 0.5, C.woodLight, { bevel: 0.03 });
      for (const k of [1, -1]) for (const z of [-2.2, 0.8]) s.moving(Motion.bob, [0, 0, 0], () => s.at(k * 1.37, 0.2, z, () => s.tube([[0.22, 0, 0], [0.15, 0.15, 0], [0, 0.22, 0], [-0.15, 0.15, 0], [-0.22, 0, 0], [-0.15, -0.15, 0], [0, -0.22, 0], [0.15, -0.15, 0]], 0.09, C.ink, { closed: true, seg: 6 }), { ry: Math.PI / 2 }));
    }
  });
}

/** A ferry big enough to carry a crowd to the arena island. */
export function ferry(s: Sculpt) {
  s.moving(Motion.bob, [0, 0, 0], () => {
    hull(s, 6, 18, 2.6, primary(), C.woodLight, -1);
    s.box(0, 1.1, -0.8, 5.4, 0.12, 14, C.wood);
    s.box(0, 1.2, -1.2, 4.4, 2.2, 9.5, C.white, { bevel: 0.1 });
    s.box(0, 3.4, -1.2, 5.2, 0.16, 11, C.woodLight, { bevel: 0.05 });
    s.box(0, 3.5, 1.4, 3.2, 1.9, 2.6, C.white, { bevel: 0.1 });
    s.box(0, 5.4, 1.4, 3.7, 0.18, 3.1, secondary(), { bevel: 0.06 });
    s.box(0, 4.7, 2.72, 2.7, 0.8, 0.06, glass, { centre: true, bevel: 0.02 });
    for (const k of [1, -1]) {
      for (let i = 0; i < 7; i++) s.at(k * 2.21, 2.5, -5 + i * 1.25, () => s.box(0, 0, 0, 0.8, 0.7, 0.06, glass, { centre: true, bevel: 0.03 }), { ry: (k * Math.PI) / 2 });
      s.at(k * 1.61, 4.65, 1.4, () => s.box(0, 0, 0, 1.6, 0.7, 0.06, glass, { centre: true, bevel: 0.03 }), { ry: (k * Math.PI) / 2 });
      if (s.mid) { s.box(k * 2.5, 4.35, -1.7, 0.07, 0.07, 9.6, C.white); for (let i = 0; i < 11; i++) s.box(k * 2.5, 3.5, -6.4 + i * 0.95, 0.06, 0.9, 0.06, C.white); }
    }
    for (const z of [-1.6, -3.6]) { s.cyl(0, 3.5, z, 0.62, 0.58, 2.7, C.red, { seg: 14, flat: 1.3 }); s.cyl(0, 5.6, z, 0.63, 0.62, 0.42, C.ink, { seg: 14, flat: 1.3 }); }
    if (s.mid) for (const k of [1, -1]) for (const z of [-5, -2.5, 0]) s.at(k * 2.72, 1.75, z, () => s.tube(Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * 0.3, Math.sin(i * 0.628) * 0.3, 0] as const), 0.09, C.coral, { closed: true, seg: 6 }), { ry: Math.PI / 2 });
  });
}

export function handcart(s: Sculpt) {
  s.box(0, 0.55, 0, 0.95, 0.1, 1.5, C.wood, { bevel: 0.03 });
  for (const k of [1, -1]) { s.box(k * 0.47, 0.6, 0, 0.07, 0.36, 1.5, C.woodLight, { bevel: 0.02 }); s.tube([[k * 0.35, 0.62, -0.7], [k * 0.33, 0.85, -1.5]], 0.035, C.woodDark, { seg: 6 }); wheel(s, k * 0.58, 0.15, 0.42, 0.1, C.woodLight); }
  for (const k of [1, -1]) s.box(0, 0.6, k * 0.74, 0.95, 0.36, 0.07, C.woodLight, { bevel: 0.02 });
  if (s.mid) for (let i = 0; i < 6; i++) s.ball((i % 2) * 0.4 - 0.2, 0.85, -0.45 + Math.floor(i / 2) * 0.42, 0.2, i % 3 ? 0xd98b3a : 0xb8763a, { seg: 8 });
}

export function tram(s: Sculpt) {
  s.box(0, 0.35, 0, 2.1, 1.05, 6.4, primary(), { bevel: 0.1 });
  s.box(0, 1.4, 0, 2.05, 1.2, 6.2, C.cream, { bevel: 0.08 });
  s.box(0, 2.58, 0, 2.3, 0.3, 6.6, darker(C.red, 0.1), { bevel: 0.12, taper: [0.75, 0.94] });
  for (const k of [1, -1]) {
    for (let i = 0; i < 5; i++) s.at(k * 1.03, 1.98, -2.3 + i * 1.15, () => s.box(0, 0, 0, 0.88, 0.8, 0.05, glass, { centre: true, bevel: 0.02 }), { ry: (k * Math.PI) / 2 });
    s.at(0, 1.98, k * 3.1, () => s.box(0, 0, 0, 1.6, 0.8, 0.06, glass, { centre: true, bevel: 0.02 }), { ry: k > 0 ? 0 : Math.PI });
    s.at(0, 0.9, k * 3.2, () => s.cyl(0, 0, 0, 0.18, 0.16, 0.08, lit(0xfff3cf), { seg: 12 }), { rx: (k * Math.PI) / 2 });
  }
  s.box(0, 1.33, 0, 2.14, 0.1, 6.44, accent(), { bevel: 0.03 });
  s.tube([[0, 2.85, -0.4], [0, 4.4, -1.7]], 0.04, C.ink, { seg: 5 });
  for (const z of [-1.6, 1.6]) for (const k of [1, -1]) bigWheel(s, k * 0.8, z, 0.36);
}

export type { V2 };
