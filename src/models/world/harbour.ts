import { C, darker, Glow, lit, metal, primary, secondary } from '../kit/paint';
import { Motion, type Sculpt } from '../kit/sculpt';
import { barrel } from './houses';
import { gableRoof, lantern, walls, window } from './parts';

/** The harbours on both sides of the sea, and the yard where ships are built. */

const PLANKS = [C.wood, 0xb27c48, 0x9f6b3c, 0xb98452];
/** Boards side by side along x, each reaching from the front to the back. Their tops are at `top`. */
export function boards(s: Sculpt, w: number, d: number, top: number, wide = 0.42) {
  if (!s.mid) { s.box(0, top - 0.14, 0, w, 0.14, d, C.wood); return; }
  const n = Math.round(w / (s.fine ? wide : wide * 2.5)), pw = w / n;
  for (let i = 0; i < n; i++) s.box(-w / 2 + pw * (i + 0.5), top - 0.14, 0, pw * 0.93, 0.14, d - ((i * 7) % 5) * 0.03, PLANKS[(i * 5) % 4], { bevel: 0.02 });
}
const post = (s: Sculpt, x: number, z: number, top: number, deep = 4) => s.cyl(x, -deep, z, 0.21, 0.19, deep + top, C.woodDark, { seg: 8, shade: [0.55, 1.05] });
/** Something to tie a ship to. */
function bollard(s: Sculpt, x: number, y: number, z: number) {
  s.lathe(x, y, z, [[0.2, 0], [0.16, 0.08], [0.14, 0.42], [0.24, 0.5], [0.22, 0.6], [0, 0.64]], metal(0x39424c, 0.4), { seg: 10 });
}

/** 48 x 12.5 m of boards on posts, half a metre up. The water is towards +z. */
export function quay(s: Sculpt) {
  const w = 48, d = 12.5, top = 0.5;
  boards(s, w, d, top);
  for (const z of [-5.6, -1.5, 2.6, 6]) s.box(0, 0.08, z, w - 0.2, 0.3, 0.26, C.woodDark, { bevel: 0.04 });
  for (let i = 0; i < 13; i++) { const x = -23.6 + i * (47.2 / 12); post(s, x, 6, i % 2 ? 0.4 : 0.95); post(s, x, 1, 0.3, 3); }
  s.box(0, top, 6.12, w, 0.16, 0.22, C.woodDark, { bevel: 0.04 });
  // Steps up from the sand.
  s.box(0, -0.35, -6.65, 5, 0.42, 0.9, C.wood, { bevel: 0.03 });
}

/** 4 x 29 m, straight out into deep water. */
export function jetty(s: Sculpt) {
  const w = 4, d = 29, top = 0.5;
  s.at(0, 0, 0, () => boards(s, d, w, top), { ry: Math.PI / 2 });
  for (const x of [-1.3, 1.3]) s.box(x, 0.1, 0, 0.24, 0.28, d - 0.2, C.woodDark, { bevel: 0.04 });
  for (let z = -13; z <= 14; z += 5.4) for (const x of [-1.85, 1.85]) {
    post(s, x, z, 0.85, 5);
    if (s.mid) s.cyl(x, 0.86, z, 0.22, 0.1, 0.1, C.white, { seg: 8 });
  }
  if (s.mid) for (const z of [-9, 1.5, 11]) for (const x of [-1.62, 1.62]) bollard(s, x, top, z);
  if (s.mid) for (const z of [-12, 13.2]) s.at(1.75, top, z, () => { s.box(0, 0, 0, 0.12, 2.5, 0.12, C.woodDark, { bevel: 0.02 }); lantern(s, 0, 2.3, 0.18); });
}

/** Two rails down into the water, with the blocks a hull is built on. The water is towards +z. */
export function slipway(s: Sculpt) {
  const w = 34, d = 15;
  // Beams laid across the sand, going down into the sea.
  const y = (z: number) => -0.12 - Math.max(0, z - 2.5) * 0.2;
  for (let i = 0; i < 5; i++) {
    const x = -13.2 + i * 6.6;
    s.tube([[x, y(-7.4), -7.4], [x, y(2.5), 2.5], [x, y(9.5), 9.5]], 0.24, C.woodDark, { seg: 6 });
    s.tube([[x + 0.7, y(-7.4), -7.4], [x + 0.7, y(2.5), 2.5], [x + 0.7, y(9.5), 9.5]], 0.24, darker(C.woodDark, 0.1), { seg: 6 });
  }
  boards(s, w, 2.6, 0, 0.5);
  s.at(0, -0.02, -d / 2 + 1.1, () => boards(s, w, 2.4, 0, 0.5));
  // Poles on both ends, with a string of flags for the launch.
  for (const k of [-1, 1]) { s.cyl(k * (w / 2 - 0.4), -0.6, -6.4, 0.13, 0.09, 6.4, C.woodDark, { seg: 8 }); s.ball(k * (w / 2 - 0.4), 5.9, -6.4, 0.16, C.gold, { seg: 8 }); }
  const at = (t: number) => [(t - 0.5) * (w - 0.8), 5.6 - Math.sin(t * Math.PI) * 1.3, -6.4] as const;
  s.tube(Array.from({ length: 17 }, (_, i) => at(i / 16)), 0.02, C.ink, { seg: 4 });
  if (s.mid) for (let i = 0; i < 26; i++) { const p = at((i + 0.5) / 26); s.moving(Motion.flag, p, () => s.slab(p[0], p[1], p[2], [[-0.22, 0], [0.22, 0], [0, -0.5]], 0.02, [C.red, C.cream, C.teal, C.yellow][i % 4], { bevel: 0.004 })); }
}

/** A stack of planks and beams, sawn and waiting. */
export function timberStack(s: Sculpt) {
  for (const z of [-1.4, 1.4]) s.box(0, 0, z, 2, 0.16, 0.2, C.woodDark, { bevel: 0.03 });
  for (let row = 0; row < 4; row++) for (let i = 0; i < 5 - (row === 3 ? 2 : 0); i++) s.box(-0.8 + i * 0.4 + ((row * 3) % 2) * 0.03, 0.16 + row * 0.24, ((i * 7 + row) % 3) * 0.08, 0.36, 0.22, 4 - ((i + row) % 3) * 0.2, [C.woodLight, 0xc99a5e, 0xdcb277][(i + row * 2) % 3], { bevel: 0.03 });
}

/** A treadwheel crane that swings goods aboard. Its arm is over +z. */
export function harbourCrane(s: Sculpt) {
  s.box(0, 0, 0, 2.2, 0.3, 2.2, C.stone, { bevel: 0.06 });
  s.box(0, 0.3, 0, 0.5, 4.4, 0.5, C.woodDark, { bevel: 0.05 });
  for (const k of [1, -1]) s.tube([[k * 0.95, 0.3, 0], [0, 2.4, 0]], 0.11, C.wood, { seg: 6 });
  s.tube([[0, 4.5, -1.7], [0, 6.2, 4.2]], 0.17, C.wood, { seg: 7 });
  s.tube([[0, 1.8, 0.1], [0, 5.3, 1.7]], 0.12, C.wood, { seg: 6 });
  s.tube([[0, 4.55, -1.6], [0, 0.9, -1.3]], 0.03, C.ink, { seg: 4 });
  s.at(0.55, 1.35, -0.2, () => s.at(0, 0, 0, () => { s.lathe(0, -0.3, 0, [[0.95, 0], [1.05, 0], [1.05, 0.6], [0.95, 0.6]], C.woodLight, { seg: 16 }); if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => s.box(0, -0.05, 0, 1.95, 0.1, 0.12, C.woodDark), { ry: (i * Math.PI) / 4 }); }, { rz: Math.PI / 2 }));
  // A crate that has been on its way for a while now.
  s.moving(Motion.bob, [0, 0, 0], () => {
    s.tube([[0, 6.1, 4.05], [0, 3.1, 4.05]], 0.025, C.ink, { seg: 4 });
    s.box(0, 2.1, 4.05, 1, 0.85, 1, C.woodLight, { bevel: 0.04 });
    if (s.mid) for (const y of [2.1, 2.83]) s.box(0, y, 4.05, 1.06, 0.12, 1.06, C.wood, { bevel: 0.02 });
    for (const k of [1, -1]) s.tube([[k * 0.5, 2.95, 4.05], [0, 3.4, 4.05]], 0.02, C.ink, { seg: 4 });
  });
}

/** The harbour master's office: a tower with a clear view of who is late. */
export function harbourOffice(s: Sculpt) {
  s.at(0, 0, 0, () => {
    walls(s, 5.4, 3.2, 4.4, primary(), { foot: 0.35 });
    gableRoof(s, 5.4, 4.4, 3.2, 1.7);
    window(s, -1.55, 1.9, 2.2, 0.9, 1);
    window(s, 1.75, 1.9, 2.2, 0.9, 1);
    window(s, 0.4, 1.9, -2.2, 0.9, 1, {}, Math.PI);
    s.box(0.1, 0.1, 2.16, 1, 2.05, 0.14, C.navy, { bevel: 0.03 });
    s.box(0.1, 0, 2.6, 1.6, 0.14, 0.8, C.stoneLight, { bevel: 0.03 });
    // The lookout on top.
    s.box(-1.5, 3, 0, 2.1, 3.4, 2.1, primary(), { bevel: 0.05, shade: [0.92, 1.05] });
    s.box(-1.5, 6.4, 0, 2.6, 0.16, 2.6, C.woodLight, { bevel: 0.04 });
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(-1.5 + x * 0.95, 6.5, z * 0.95, 0.16, 1.4, 0.16, C.white, { bevel: 0.02 });
    s.box(-1.5, 6.56, 0, 1.76, 1.2, 1.76, { c: 0x9fd0e0, glow: Glow.window }, { bevel: 0.03 });
    s.box(-1.5, 7.85, 0, 2.7, 1.15, 2.7, secondary(), { taper: 0.12, bevel: 0.05 });
    s.cyl(-1.5, 8.9, 0, 0.05, 0.04, 2.1, C.white, { seg: 6 });
    s.moving(Motion.flag, [-1.5, 10.9, 0], () => { s.cloth(6, 2, (u, v) => [-1.45 + u * 1.35, 10.9 - v * 0.75, 0], C.teal); });
    // An anchor over the door.
    if (s.mid) s.at(0.1, 2.75, 2.3, () => {
      s.cyl(0, -0.4, 0, 0.05, 0.05, 0.85, metal(C.gold, 0.6), { seg: 6 });
      s.box(0, 0.22, 0, 0.5, 0.08, 0.08, metal(C.gold, 0.6));
      s.tube([[-0.36, -0.1, 0], [-0.2, -0.36, 0], [0, -0.42, 0], [0.2, -0.36, 0], [0.36, -0.1, 0]], 0.05, metal(C.gold, 0.6), { seg: 5 });
    });
  });
  s.box(2.95, 2.1, 1.9, 0.5, 0.06, 0.06, C.ink);
  lantern(s, 3.1, 2.05, 1.9);
  barrel(s, 2.3, 0, 2.75);
  s.ball(-2.95, 1.7, 1, [0.12, 0.36, 0.36], lit(C.coral, Glow.none), { seg: 14 });
  s.grounded();
}
