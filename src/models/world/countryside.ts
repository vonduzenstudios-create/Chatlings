import { C, darker, lit, metal, secondary } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt } from '../kit/sculpt';
import { TILE } from '../fine/tiles';
import { bush, chimney, door, gableRoof, glass, ROOF, TRIM, WALL, walls, window } from './parts';

/** What small towns, hamlets and farms in the country are made of. Every landscape builds with what it has. */

const TAU = Math.PI * 2;
const STRAW = 0xc9a55c, STRAW_DARK = 0xa8854a, LOG = 0x9a6b42, RUST = 0x9c5a3c;

/** A thick roof of straw, rounded at the top, that hangs far over the walls. The ridge runs along x. */
function thatch(s: Sculpt, w: number, d: number, y: number, rise: number, over = 0.55) {
  const half = d / 2 + over, low = y - (rise / (d / 2)) * over;
  s.at(0, 0, 0, () => s.slab(0, 0, 0, [[-half, low - 0.3], [half, low - 0.3], [half + 0.04, low], [0.5, y + rise + 0.16], [0, y + rise + 0.36], [-0.5, y + rise + 0.16], [-half - 0.04, low]], w + 0.9, STRAW, { bevel: 0.12 }), { ry: Math.PI / 2 });
  if (!s.mid) return;
  // Layers of straw, and a woven ridge.
  const run = half - 0.46, fall = y + rise + 0.16 - low, len = Math.hypot(run, fall), rows = s.fine ? 9 : 4;
  for (const k of [0, Math.PI]) s.at(0, 0, 0, () => s.at(0, y + rise + 0.16, 0.5, () => {
    for (let i = 0; i < rows; i++) s.box(0, 0, ((i + 0.6) / rows) * len, w + 0.96, 0.05, (len / rows) * 0.5, i % 2 ? STRAW : darker(STRAW, 0.1), { bevel: 0.02 });
  }, { rx: Math.atan2(fall, run) }), { ry: k });
  s.box(0, y + rise + 0.2, 0, w + 1, 0.26, 0.9, STRAW_DARK, { bevel: 0.12 });
  if (s.fine) for (let i = 0, n = Math.round(w * 2.2); i < n; i++) s.at(-w / 2 + (w * (i + 0.5)) / n, y + rise + 0.45, 0, () => s.box(0, 0, 0, 0.07, 0.06, 0.95, C.woodDark, { bevel: 0.02 }), { ry: i % 2 ? 0.5 : -0.5 });
}

/** A whitewashed cottage with dark beams under a roof of straw. */
export function cottage(s: Sculpt) {
  const w = 7, d = 4.8, h = 2.6;
  walls(s, w, h, d, WALL, { corners: false });
  s.at(0, h, 0, () => s.slab(0, 0, 0, [[-d / 2, 0], [d / 2, 0], [0, 2.7]], w - 0.05, WALL, { bevel: 0.01 }), { ry: Math.PI / 2 });
  thatch(s, w, d, h, 2.8);
  s.of(TILE.wood, () => {
    if (!s.mid) return;
    for (const z of [-1, 1]) for (const x of [-3.4, -1.75, 1.75, 3.4]) s.box(x, 0.35, z * (d / 2 + 0.01), 0.17, h - 0.35, 0.1, TRIM, { bevel: 0.02 });
    for (const z of [-1, 1]) s.box(0, h - 0.25, z * (d / 2 + 0.01), w, 0.17, 0.12, TRIM, { bevel: 0.02 });
    for (const x of [-1, 1]) { for (const z of [-1.6, 0, 1.6]) s.box(x * (w / 2), 0.35, z, 0.1, h - 0.3, 0.17, TRIM, { bevel: 0.02 }); s.box(x * (w / 2), h, 0, 0.1, 0.17, d, TRIM, { bevel: 0.02 }); }
  });
  chimney(s, -2.4, h + 1.2, -0.7, 2.4, C.stone);
  door(s, 0.7, 0.16, d / 2, { arch: true, h: 2.05, light: true });
  window(s, -0.75, 1.5, d / 2, 0.95, 0.95, { box: true });
  for (const x of [-2.6, 2.6]) window(s, x, 1.5, d / 2, 0.85, 0.9, { shutters: false, box: x > 0 });
  for (const x of [-2.6, 0, 2.6]) window(s, x, 1.55, -d / 2, 0.8, 0.85, {}, Math.PI);
  for (const k of [1, -1]) window(s, (k * w) / 2, 1.5, 0.8, 0.8, 0.85, {}, (k * Math.PI) / 2);
  if (s.mid) { bush(s, -1.75, 0, d / 2 + 0.45, 0.42, 2); bush(s, 3.4, 0, d / 2 + 0.4, 0.5, 5); }
  s.grounded();
}

/** A wall of round logs along x, with its middle at z. */
function logs(s: Sculpt, w: number, z: number, h: number, ry = 0) {
  const r = 0.19, n = Math.round(h / (r * 1.8));
  s.at(0, 0, 0, () => {
    if (!s.mid) { s.box(0, 0, z, w, h, 0.3, LOG, { shade: [0.86, 1] }); return; }
    for (let i = 0; i < n; i++) s.tube([[-w / 2 - 0.3, r + i * r * 1.8, z], [w / 2 + 0.3, r + i * r * 1.8, z]], r, [LOG, darker(LOG, 0.08), 0xa87a4e][i % 3], { seg: s.fine ? 9 : 6, caps: 'flat' });
  }, { ry });
}

/** Built of whole logs, with a deep roof against the snow and a stone chimney at the end. */
export function logCabin(s: Sculpt) {
  const w = 6, d = 4.8, h = 2.5;
  s.box(0, 0, 0, w + 0.7, 0.34, d + 0.7, C.stone, { bevel: 0.06 });
  s.at(0, 0.3, 0, () => {
    s.of(TILE.bark, () => {
      for (const k of [0, Math.PI]) logs(s, w, d / 2, h, k);
      for (const k of [-1, 1]) logs(s, d, w / 2, h, (k * Math.PI) / 2);
    });
    s.box(0, 0, 0, w - 0.1, h, d - 0.1, darker(LOG, 0.3));
    gableRoof(s, w, d, h, 2.1, { over: 0.75, overEnd: 0.7, thick: 0.24, gable: { c: LOG }, paint: ROOF });
    if (s.mid) for (const k of [-1, 1]) for (let i = 1; i < 4; i++) s.box(k * (w / 2 + 0.02), h + i * 0.45, 0, 0.08, 0.06, d * (1 - i / 4.7), darker(LOG, 0.3), { bevel: 0.01 });
    door(s, -0.9, 0, d / 2 + 0.16, { light: true, paint: C.woodDark });
    window(s, 1.3, 1.35, d / 2 + 0.16, 1.1, 0.95, { shutters: true, box: true });
    for (const x of [-1.4, 1.4]) window(s, x, 1.4, -d / 2 - 0.16, 0.8, 0.85, {}, Math.PI);
    window(s, -w / 2 - 0.16, 1.4, 0, 0.9, 0.9, {}, -Math.PI / 2);
    window(s, -w / 2 - 0.03, h + 0.85, 0, 0.55, 0.6, { sill: false }, -Math.PI / 2);
  });
  // The chimney goes all the way down.
  s.box(w / 2 + 0.62, 0, -0.3, 0.9, 2.9, 1.5, C.stone, { bevel: 0.08, taper: [0.8, 0.62] });
  chimney(s, w / 2 + 0.62, 2.8, -0.3, 2.7, C.stone);
  if (s.mid) s.at(-w / 2 - 0.55, 0.3, 1.1, () => { for (let i = 0; i < 12; i++) s.at(0, 0.1 + Math.floor(i / 4) * 0.19, ((i % 4) - 1.5) * 0.2, () => s.tube([[-0.24, 0, 0], [0.24, 0, 0]], 0.095, i % 2 ? 0xb98a58 : LOG, { seg: 6, caps: 'flat' })); });
  s.grounded();
}

/** Of sun-baked clay, with a flat roof one can sleep on and beams that stick out. */
export function adobeHouse(s: Sculpt) {
  const w = 5.8, d = 5, h = 3.1;
  s.box(0, 0, 0, w, h, d, WALL, { bevel: 0.28, shade: [0.84, 1], taper: 0.96 });
  s.box(0, h - 0.06, 0, w - 0.1, 0.5, d - 0.1, WALL, { bevel: 0.2 });
  s.box(0, h + 0.2, 0, w - 0.7, 0.26, d - 0.7, darker(C.sand, 0.12));
  // A smaller room on top, at the back.
  s.box(-1.2, h, -0.95, 3, 2, 2.7, WALL, { bevel: 0.24, shade: [0.9, 1], taper: 0.95 });
  s.box(-1.2, h + 1.9, -0.95, 2.7, 0.3, 2.4, WALL, { bevel: 0.14 });
  if (s.mid) s.of(TILE.wood, () => {
    for (let i = 0; i < 6; i++) s.at(-2.3 + i * 0.92, h - 0.35, d / 2 - 0.1, () => s.tube([[0, 0, 0], [0, 0, 0.5]], 0.09, C.woodDark, { seg: 7, caps: 'flat' }));
    for (let i = 0; i < 3; i++) s.at(-2.1 + i * 0.9, h + 1.55, 0.35, () => s.tube([[0, 0, 0], [0, 0, 0.42]], 0.075, C.woodDark, { seg: 7, caps: 'flat' }));
    // A ladder up to the roof.
    s.at(w / 2 + 0.55, 0, 0.4, () => { for (const z of [-0.24, 0.24]) s.box(0, 0, z, 0.08, 3.9, 0.08, C.wood, { bevel: 0.02 }); for (let i = 0; i < 8; i++) s.box(0, 0.35 + i * 0.44, 0, 0.06, 0.06, 0.5, C.woodLight, { bevel: 0.015 }); }, { rz: 0.16 });
  });
  door(s, 0.9, 0.16, d / 2 - 0.03, { arch: true, w: 1.1, h: 2.2, paint: secondary() });
  window(s, -1.3, 1.65, d / 2 - 0.05, 0.85, 1, { arch: true, sill: false, frame: secondary(0.9) });
  window(s, -1.2, h + 1.05, 0.38, 0.6, 0.75, { arch: true, sill: false, frame: secondary(0.9) });
  for (const k of [1, -1]) window(s, k * (w / 2 - 0.05), 1.75, -0.6, 0.65, 0.8, { sill: false, frame: secondary(0.9) }, (k * Math.PI) / 2);
  for (const x of [-1.4, 1.4]) window(s, x, 1.75, -d / 2 + 0.05, 0.65, 0.8, { sill: false, frame: secondary(0.9) }, Math.PI);
  // A shade of cloth over the door, and big jars.
  if (s.mid) {
    s.at(0.9, 2.65, d / 2, () => s.at(0, 0, 0, () => s.box(0, 0, 0.75, 2.2, 0.05, 1.5, ROOF, { bevel: 0.01 }), { rx: 0.2 }));
    for (const x of [-0.15, 1.95]) s.cyl(x, 0, d / 2 + 1.4, 0.045, 0.045, 2.35, C.woodDark, { seg: 6 });
    for (const [x, z, k] of [[-2.5, 2.75, 1], [-1.95, 2.95, 0.75]]) s.lathe(x, 0, z, [[0.14 * k, 0], [0.3 * k, 0.3 * k], [0.26 * k, 0.62 * k], [0.13 * k, 0.76 * k], [0.18 * k, 0.86 * k]], k === 1 ? 0xb8603c : 0xc97a4a, { seg: 12, smooth: true });
  }
  s.grounded();
}

/** On posts above the wet ground, with a gallery all along the front and steps up to it. */
export function stiltHouse(s: Sculpt) {
  const w = 5.2, d = 3.8, h = 2.4, up = 1.15;
  s.of(TILE.wood, () => {
    for (const x of [-2.5, 0, 2.5]) for (const z of [-1.9, 0.4, 2.9]) s.cyl(x, -0.5, z, 0.14, 0.12, up + 0.5 + (z > 2 ? 0.9 : 0), C.woodDark, { seg: 7 });
    s.box(0, up - 0.16, 0.45, w + 0.7, 0.18, d + 1.9, C.wood, { bevel: 0.03 });
    if (s.fine) for (let i = 0; i < 14; i++) s.box(0, up + 0.01, -2.2 + i * 0.41, w + 0.7, 0.03, 0.36, i % 2 ? C.wood : darker(C.wood, 0.1), { bevel: 0.01 });
    if (s.mid) for (const k of [-1, 1]) s.box(k * 2.07, up + 0.75, 3.25, 1.6, 0.08, 0.08, C.woodDark, { bevel: 0.02 });
    // Steps down to the ground.
    for (let i = 0; i < 4; i++) s.box(0, up - 0.27 - i * 0.28, 3.55 + i * 0.3, 1.5, 0.1, 0.36, C.woodLight, { bevel: 0.02 });
  });
  s.at(0, up, -0.3, () => {
    s.box(0, 0, 0, w, h, d, WALL, { bevel: 0.05, shade: [0.86, 1] });
    s.at(0, h, 0, () => s.slab(0, 0, 0, [[-d / 2, 0], [d / 2, 0], [0, 1.9]], w - 0.05, WALL, { bevel: 0.01 }), { ry: Math.PI / 2 });
    thatch(s, w, d, h, 2, 0.7);
    door(s, 0, 0.02, d / 2, { steps: 0, light: true });
    for (const x of [-1.7, 1.7]) { window(s, x, 1.35, d / 2, 0.85, 0.95, { shutters: true }); window(s, x, 1.4, -d / 2, 0.8, 0.9, {}, Math.PI); }
    for (const k of [1, -1]) window(s, (k * w) / 2, 1.4, 0, 0.8, 0.9, {}, (k * Math.PI) / 2);
  });
  // Nets and floats hung up to dry.
  if (s.mid) [C.red, C.yellow, C.white, C.teal, C.orange].forEach((c, i) => s.ball(-2.6 + (i % 2) * 0.02, up + 0.45 - (i % 2) * 0.35, 1.2 + i * 0.34, [0.11, 0.17, 0.11], c, { seg: 8 }));
}

/** A big barn with a bent roof, tall doors with white crosses and a hatch for the hay. */
export function barn(s: Sculpt) {
  const w = 8.4, d = 11, h = 3.8;
  s.box(0, 0, 0, w + 0.2, 0.4, d + 0.2, C.stone, { bevel: 0.05 });
  s.of(TILE.wood, () => {
    const front = [[-w / 2, 0.3], [w / 2, 0.3], [w / 2, h], [w * 0.31, h + 2.3], [0, h + 3.4], [-w * 0.31, h + 2.3], [-w / 2, h]] as const;
    s.slab(0, 0, 0, front, d, WALL, { bevel: 0.05 });
    if (s.mid) for (const k of [0, Math.PI]) s.at(0, 0, 0, () => {
      if (s.fine) for (let x = -w / 2 + 0.35; x < w / 2; x += 0.52) s.box(x, 0.4, d / 2 + 0.01, 0.05, (Math.abs(x) < w * 0.31 ? h + 2.3 : h) - 0.4, 0.03, darker(RUST, 0.15));
      s.box(0, h - 0.1, d / 2 + 0.03, w, 0.2, 0.1, TRIM, { bevel: 0.02 });
      for (const x of [-1, 1]) s.box(x * (w / 2 - 0.08), 0.3, d / 2 + 0.03, 0.22, h - 0.3, 0.12, TRIM, { bevel: 0.02 });
    }, { ry: k });
    // The doors.
    for (const x of [-1, 1]) s.at(x * 1.12, 0.05, d / 2 + 0.08, () => {
      s.box(0, 0, 0, 2.16, 3.1, 0.12, secondary(0.8), { bevel: 0.02 });
      if (!s.mid) return;
      for (const y of [0.05, 2.9]) s.box(0, y, 0.08, 2.16, 0.17, 0.08, TRIM, { bevel: 0.02 });
      for (const e of [-1, 1]) { s.box(e * 1, 0, 0.08, 0.17, 3.1, 0.08, TRIM, { bevel: 0.02 }); s.at(0, 1.56, 0.08, () => s.box(0, 0, 0, 0.16, 3.3, 0.06, TRIM, { centre: true, bevel: 0.02 }), { rz: e * 0.59 }); }
    });
    s.box(0, h + 0.7, d / 2 + 0.05, 1.5, 1.5, 0.12, darker(C.woodDark, 0.3), { bevel: 0.02 });
    if (s.mid) { for (const x of [-1, 1]) s.box(x * 0.82, h + 0.6, d / 2 + 0.1, 0.16, 1.7, 0.1, TRIM, { bevel: 0.02 }); for (const y of [0.6, 2.2]) s.box(0, h + y, d / 2 + 0.1, 1.8, 0.16, 0.1, TRIM, { bevel: 0.02 }); s.box(0, h + 2.75, d / 2 + 0.5, 0.16, 0.16, 1.2, C.woodDark, { bevel: 0.02 }); }
    if (s.fine) for (let i = 0; i < 6; i++) s.ball(-0.5 + (i % 3) * 0.5, h + 0.9 + Math.floor(i / 3) * 0.3, d / 2 + 0.12, [0.3, 0.2, 0.12], i % 2 ? STRAW : 0xdcbd74, { seg: 7 });
  });
  // The roof: steep below, flat above.
  for (const k of [-1, 1]) {
    const piece = (x0: number, y0: number, x1: number, y1: number) => s.at(((x0 + x1) / 2) * k, (y0 + y1) / 2, 0, () => {
      const long = Math.hypot(x1 - x0, y1 - y0);
      s.box(0, 0, 0, long + 0.12, 0.2, d + 1, ROOF, { centre: true, bevel: 0.05 });
      if (s.mid) for (let i = 0; i < (s.fine ? 14 : 7); i++) s.box(0, 0.11, -d / 2 - 0.3 + (i * (d + 0.6)) / (s.fine ? 13 : 6), long + 0.1, 0.06, 0.09, secondary(0.85), { centre: true, bevel: 0.01 });
    }, { rz: -k * Math.atan2(y1 - y0, x1 - x0) * -1 });
    piece(w / 2 + 0.35, h - 0.38, w * 0.31, h + 2.42);
    piece(w * 0.31, h + 2.42, 0, h + 3.52);
  }
  for (const k of [1, -1]) for (const z of [-3.4, 0, 3.4]) window(s, (k * w) / 2, 2.2, z, 0.9, 0.9, { panes: [2, 2] }, (k * Math.PI) / 2);
  s.grounded();
}

/** A tall round store for grain with a tin cap. */
export function silo(s: Sculpt) {
  s.cyl(0, 0, 0, 1.95, 1.95, 0.4, C.stone, { seg: 18 });
  s.cyl(0, 0.3, 0, 1.75, 1.75, 8.2, 0xc3c9c8, { seg: 18, shade: [0.86, 1] });
  if (s.mid) for (let i = 0; i < 9; i++) s.cyl(0, 0.9 + i * 0.9, 0, 1.8, 1.8, 0.1, C.steelDark, { seg: 18 });
  s.lathe(0, 8.5, 0, [[1.9, 0], [1.75, 0.5], [1.1, 1.15], [0.25, 1.45], [0, 1.5]], ROOF, { seg: 18, smooth: true });
  if (s.mid) { for (const x of [-0.22, 0.22]) s.box(x, 0.4, 1.86, 0.06, 8.3, 0.06, C.steelDark); for (let i = 0; i < (s.fine ? 24 : 9); i++) s.box(0, 0.7 + (i * 7.9) / (s.fine ? 23 : 8), 1.88, 0.44, 0.05, 0.05, C.steelDark); }
  s.grounded();
}

/** The chapel of a small town, with a bell in its steeple. */
export function chapel(s: Sculpt) {
  const w = 6, d = 9, h = 4.2;
  s.at(0, 0, -1.4, () => {
    walls(s, w, h, d);
    s.at(0, 0, 0, () => gableRoof(s, d, w, h, 3.4, { overEnd: 0.3 }), { ry: Math.PI / 2 });
    for (const k of [1, -1]) for (const z of [-3, 0, 3]) {
      window(s, (k * w) / 2, 2.2, z, 0.85, 2, { arch: true, sill: false }, (k * Math.PI) / 2);
      if (s.mid) s.box(k * (w / 2 + 0.2), 0, z + 1.5, 0.5, 2.8, 0.42, C.stone, { bevel: 0.05, taper: [0.5, 0.9] });
    }
    window(s, 0, 2.6, -d / 2, 1.4, 2.4, { arch: true, sill: false }, Math.PI);
  });
  // The steeple in front.
  s.at(0, 0, 3.6, () => {
    walls(s, 2.7, 7.4, 2.7);
    door(s, 0, 0.32, 1.35, { arch: true, w: 1.2, h: 2.4, steps: 2, light: true });
    s.at(0, 4.2, 1.36, () => { s.at(0, 0, 0, () => s.cyl(0, 0, 0, 0.62, 0.62, 0.1, TRIM, { seg: 20 }), { rx: Math.PI / 2 }); s.at(0, 0, 0.07, () => s.cyl(0, 0, 0, 0.5, 0.5, 0.08, lit(C.windowLight), { seg: 20 }), { rx: Math.PI / 2 }); });
    // Open on all sides round the bell.
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * 1.1, 7.4, z * 1.1, 0.4, 1.7, 0.4, WALL, { bevel: 0.04 });
    s.box(0, 7.3, 0, 2.95, 0.2, 2.95, TRIM, { bevel: 0.05 });
    s.lathe(0, 7.75, 0, [[0.55, 0], [0.42, 0.2], [0.34, 0.65], [0.12, 0.8], [0, 0.82]], metal(C.brass), { seg: 14, smooth: true });
    s.box(0, 9.05, 0, 3, 0.2, 3, TRIM, { bevel: 0.05 });
    s.lathe(0, 9.2, 0, [[2.1, 0], [1.5, 0.75], [0.12, 4.6], [0, 4.7]], ROOF, { seg: 4, from: Math.PI / 4 });
    s.ball(0, 14, 0, 0.2, metal(C.gold), { seg: 10 });
  });
  s.grounded();
}

/** A wheel on a tower of iron rods that pumps up water, turning in the wind. */
export function windPump(s: Sculpt) {
  const H = 8.6, foot = 1.35, top = 0.28, at = (y: number) => foot + (top - foot) * (y / H);
  const rod = (a: readonly [number, number, number], b: readonly [number, number, number], r: number) => s.tube([[...a], [...b]], r, C.steelDark, { seg: 5, caps: 'flat' });
  for (let k = 0; k < 4; k++) s.at(0, 0, 0, () => {
    rod([foot, 0, foot], [top, H, top], 0.07);
    if (!s.mid) return;
    for (let i = 0; i < 4; i++) { const [y0, y1] = [(i * H) / 4, ((i + 1) * H) / 4]; rod([-at(y0), y0, at(y0)], [at(y1), y1, at(y1)], 0.035); rod([-at(y1), y1, at(y1)], [at(y1), y1, at(y1)], 0.04); }
  }, { ry: (k * Math.PI) / 2 });
  s.at(0, H + 0.2, 0, () => {
    s.box(0, -0.2, 0, 0.5, 0.4, 1, C.steelDark, { bevel: 0.05 });
    s.box(0, -0.1, -1.4, 0.05, 0.16, 1.9, C.steelDark);
    s.at(0, 0, -2.4, () => s.slab(0, 0, 0, [[-0.7, -0.55], [0.5, -0.3], [0.5, 0.3], [-0.7, 0.55]], 0.05, ROOF, { bevel: 0.01 }), { ry: Math.PI / 2 });
  });
  s.moving(Motion.spinZ, [0, H + 0.2, 0.7], () => s.at(0, H + 0.2, 0.7, () => {
    s.ball(0, 0, 0, 0.16, C.steelDark, { seg: 8 });
    const n = s.mid ? 14 : 8;
    for (let i = 0; i < n; i++) s.at(0, 0, 0, () => s.at(0, 0.95, 0, () => s.box(0, 0, 0, n > 8 ? 0.34 : 0.6, 1.05, 0.03, i % 7 ? C.steel : ROOF, { centre: true, taper: [0.55, 1] }), { ry: 0.45 }), { rz: (i / n) * TAU });
    if (s.mid) for (const r of [0.55, 1.35]) s.tube(Array.from({ length: 21 }, (_, i) => [Math.sin((i / 20) * TAU) * r, Math.cos((i / 20) * TAU) * r, -0.03]), 0.022, C.steelDark, { seg: 4, caps: 'none' });
  }));
  // The trough it fills.
  s.box(1.9, 0, 0.6, 1.1, 0.6, 2.4, C.wood, { bevel: 0.05 });
  s.box(1.9, 0.5, 0.6, 0.86, 0.06, 2.16, { c: 0x5aa7c0, shine: 0.7 });
}

/** Two sticks, old clothes, a head of sacking and a hat. */
export function scarecrow(s: Sculpt) {
  s.cyl(0, 0, 0, 0.05, 0.05, 1.7, C.woodDark, { seg: 6 });
  s.box(0, 1.28, 0, 1.7, 0.07, 0.07, C.woodDark, { bevel: 0.02 });
  s.of(TILE.canvas, () => {
    s.box(0, 0.75, 0, 0.5, 0.72, 0.3, WALL, { bevel: 0.1, taper: 1.15 });
    for (const k of [-1, 1]) { s.at(k * 0.48, 1.31, 0, () => s.box(0, 0, 0, 0.62, 0.22, 0.22, WALL, { centre: true, bevel: 0.06 }), { rz: k * -0.12 }); s.box(k * 0.13, 0.3, 0, 0.2, 0.55, 0.22, 0x4a5a72, { bevel: 0.06 }); }
    s.ball(0, 1.72, 0, [0.23, 0.26, 0.23], 0xd9bd84, { seg: 10 });
  });
  if (s.mid) {
    for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) s.at(k * 0.84, 1.26, 0, () => s.box(k * 0.09, 0, 0, 0.2, 0.025, 0.025, STRAW), { rz: (i - 1.5) * 0.28 }); s.ball(k * 0.08, 1.75, 0.21, 0.03, C.ink, { seg: 6 }); }
    s.box(0, 1.63, 0.21, 0.16, 0.02, 0.03, C.ink);
  }
  s.cyl(0, 1.88, 0, 0.42, 0.38, 0.05, ROOF, { seg: 12 });
  s.cyl(0, 1.9, 0, 0.24, 0.17, 0.26, ROOF, { seg: 12 });
}

/** A small house for hens, with a ramp. */
export function henHouse(s: Sculpt) {
  s.of(TILE.wood, () => {
    for (const x of [-0.75, 0.75]) for (const z of [-0.5, 0.5]) s.box(x, 0, z, 0.1, 0.6, 0.1, C.woodDark);
    s.box(0, 0.55, 0, 1.8, 0.95, 1.3, WALL, { bevel: 0.03 });
    s.at(0, 1.5, 0, () => gableRoof(s, 1.8, 1.3, 0, 0.55, { over: 0.2, overEnd: 0.18, thick: 0.08 }));
    s.box(-0.35, 0.6, 0.66, 0.42, 0.55, 0.04, C.ink);
    s.at(-0.35, 0.58, 0.66, () => { s.box(0, -0.03, 0.55, 0.4, 0.05, 1.2, C.woodLight, { bevel: 0.01 }); if (s.mid) for (let i = 0; i < 5; i++) s.box(0, 0.02, 0.15 + i * 0.22, 0.4, 0.03, 0.04, C.woodDark); }, { rx: 0.52 });
    s.box(0.45, 0.95, 0.66, 0.4, 0.3, 0.04, glass);
  });
}

/** Three hives on a stand. */
export function beehives(s: Sculpt) {
  s.box(0, 0.25, 0, 2.6, 0.1, 0.8, C.wood, { bevel: 0.02 });
  for (const x of [-1.1, 1.1]) for (const z of [-0.3, 0.3]) s.box(x, 0, z, 0.1, 0.28, 0.1, C.woodDark);
  for (const x of [-0.85, 0, 0.85]) {
    s.lathe(x, 0.35, 0, [[0.34, 0], [0.37, 0.16], [0.33, 0.4], [0.2, 0.62], [0, 0.7]], 0xd9b25e, { seg: 14, smooth: true });
    if (s.mid) for (let i = 0; i < 4; i++) s.cyl(x, 0.42 + i * 0.13, 0, [0.385, 0.375, 0.345, 0.29][i], [0.385, 0.365, 0.33, 0.27][i], 0.05, 0xc0964a, { seg: 14 });
    s.box(x, 0.38, 0.35, 0.16, 0.1, 0.06, C.ink);
  }
}

/** An old stone that somebody stood on its end long ago. */
export function standingStone(s: Sculpt, variant: number) {
  const r = rng(40 + variant), h = [3.4, 2.7, 4.2][variant], w = [1.2, 1.5, 1.05][variant];
  s.of(TILE.stone, () => s.at(0, 0, 0, () => s.box(0, -0.5, 0, w, h + 0.5, 0.62, C.stone, { bevel: 0.2, taper: [0.62, 0.8], shade: [0.76, 1] }), { rz: (r() - 0.5) * 0.22, rx: (r() - 0.5) * 0.12 }));
  // Moss on its foot, and rings cut into it.
  s.blob(0.2, 0.05, 0.25, [w * 0.62, 0.3, 0.5], 0x6f9a4c, { seed: variant, detail: 1 });
  if (s.mid && variant !== 1) for (const q of [0.12, 0.22, 0.32]) s.tube(Array.from({ length: 17 }, (_, i) => [Math.sin((i / 16) * TAU) * q, h * 0.62 + Math.cos((i / 16) * TAU) * q, 0.3]), 0.018, C.stoneDark, { seg: 4, caps: 'none' });
}

/** Stones that everybody who came by has added one to. */
export function cairn(s: Sculpt) {
  const r = rng(9);
  for (let j = 0; j < 7; j++) {
    const n = Math.max(1, 7 - j), ring = 0.95 * (1 - j / 7.5);
    for (let i = 0; i < n; i++) { const a = ((i + (j % 2) / 2) / n) * TAU; s.blob(n > 1 ? Math.sin(a) * ring : 0, 0.16 + j * 0.27, n > 1 ? Math.cos(a) * ring : 0, [0.36 - j * 0.02, 0.2, 0.33 - j * 0.02], [C.stone, C.stoneDark, 0xb7b2a4][Math.floor(r() * 3)], { seed: j * 9 + i, detail: 1, facet: true }); }
  }
}
