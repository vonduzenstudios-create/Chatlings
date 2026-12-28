import { C, darker, lighter } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';

/** The cheese that people run after, and the gate at the bottom of its hill. */

const WAX = 0xd9403a, PASTE = 0xf6cf5b, HOLE = 0xdba638;
const TAU = Math.PI * 2;

/** A wheel standing on its rim: its middle at the origin, its axle along x, 2.2 m across and 1 m wide. A wedge is missing. */
export function cheeseWheel(s: Sculpt) {
  const R = 1.1, cut = 0.72, from = -cut / 2;
  s.at(0, 0, 0, () => {
    s.lathe(0, 0, 0, [[0, -0.5], [0.94, -0.5], [1.06, -0.45], [R, -0.32], [R, 0.32], [1.06, 0.45], [0.94, 0.5], [0, 0.5]], WAX, { seg: s.fine ? 40 : 22, smooth: true, from: from + cut, arc: TAU - cut });
    // A band of bare cheese runs round the rim, with holes in it.
    s.lathe(0, 0, 0, [[R + 0.004, -0.2], [R + 0.012, -0.18], [R + 0.012, 0.18], [R + 0.004, 0.2]], PASTE, { seg: s.fine ? 40 : 22, from: from + cut, arc: TAU - cut });
    if (s.mid) for (let i = 0; i < 13; i++) {
      const a = from + cut + 0.25 + (i / 13) * (TAU - cut - 0.2), r = 0.05 + ((i * 7) % 5) * 0.012;
      s.at(Math.sin(a) * (R + 0.012), ((i * 5) % 7) * 0.045 - 0.13, Math.cos(a) * (R + 0.012), () => s.ball(0, 0, 0, [r, r, 0.01], HOLE, { seg: 10 }), { ry: a });
    }
    // The two sides of the cut.
    for (const k of [0, 1]) s.at(0, 0, 0, () => {
      const edge: V2[] = [[0, -0.49], [0.94, -0.49], [1.05, -0.44], [R - 0.01, -0.32], [R - 0.01, 0.32], [1.05, 0.44], [0.94, 0.49], [0, 0.49]];
      s.slab(0, 0, 0, edge, 0.03, PASTE, { bevel: 0.004 });
      if (s.mid) for (const [x, y, r] of [[0.32, 0.18, 0.1], [0.62, -0.2, 0.13], [0.86, 0.22, 0.08], [0.24, -0.3, 0.06], [0.93, -0.06, 0.05]]) s.ball(x, y, k ? 0.016 : -0.016, [r, r * 0.9, 0.012], HOLE, { seg: 10 });
    }, { ry: (k ? from + cut : from) - Math.PI / 2 });
  }, { rz: Math.PI / 2 });
  // Both sides carry the maker's label: a face that has seen this hill before.
  for (const side of [1, -1]) s.at(side * 0.5, 0, 0, () => {
    s.at(0, 0, 0.004, () => s.cyl(0, 0, 0, 0.66, 0.66, 0.016, C.cream, { seg: 28, bevel: 0.006 }), { rx: Math.PI / 2 });
    s.at(0, 0, 0.014, () => s.lathe(0, 0, 0, [[0.6, 0], [0.6, 0.012], [0.56, 0.012], [0.56, 0]], WAX, { seg: 28 }), { rx: Math.PI / 2 });
    if (!s.mid) return;
    s.both(() => {
      s.ball(0.19, 0.12, 0.024, [0.075, 0.105, 0.02], C.ink, { seg: 12 });
      s.ball(0.17, 0.16, 0.042, [0.024, 0.03, 0.008], C.white, { seg: 8 });
      s.tube([[0.1, 0.31, 0.026], [0.2, 0.34, 0.026], [0.3, 0.29, 0.026]], 0.018, C.ink, { seg: 5 });
      s.ball(0.34, -0.06, 0.02, [0.08, 0.05, 0.012], 0xf0a08a, { seg: 10 });
    });
    s.tube([[-0.16, -0.2, 0.026], [0, -0.17, 0.026], [0.16, -0.2, 0.026]], 0.022, C.ink, { seg: 6 });
    // Turned so that the missing wedge is at its mouth's side, like something it ate.
  }, { ry: side * Math.PI / 2 });
}

/** A wedge with its thin end to the left, lying on its side towards +z. For the sign. */
function wedge(s: Sculpt, len: number) {
  const h = len * 0.62;
  s.slab(0, 0, 0, [[-len / 2, -h * 0.42], [len / 2, -h * 0.42], [len / 2, h * 0.5], [len * 0.2, h * 0.36]], 0.42, PASTE, { bevel: 0.05 });
  s.slab(0, 0, 0, [[len / 2 - 0.02, -h * 0.44], [len / 2 + 0.1, -h * 0.4], [len / 2 + 0.1, h * 0.5], [len / 2 - 0.02, h * 0.53]], 0.46, WAX, { bevel: 0.04 });
  if (s.mid) for (const [x, y, r] of [[-0.12, -0.16, 0.12], [0.2, 0.05, 0.17], [0.34, -0.26, 0.09], [0.4, 0.3, 0.08], [-0.33, -0.3, 0.06]]) for (const z of [0.215, -0.215]) s.ball(x * len, y * h, z, [r * len * 0.55, r * len * 0.55, 0.02], HOLE, { seg: 12 });
}

/** The finish: 14 m between two towers of cheese, with chequered cloth and bunting. It faces +z, and looks the same from behind. */
export function cheeseArch(s: Sculpt) {
  const X = 7.75, wheels = [0xf2c14b, WAX, 0xf0e2b8, 0xe8a03c, WAX, 0xf2c14b];
  s.both(() => {
    s.box(X, 0, 0, 1.75, 0.3, 1.75, C.woodDark, { bevel: 0.06 });
    wheels.forEach((c, i) => {
      const r = 0.74 - i * 0.022, y = 0.3 + i * 0.76, dx = Math.sin(i * 2.3) * 0.05;
      s.lathe(X + dx, y, dx, [[0, 0], [r * 0.9, 0], [r, 0.08], [r, 0.66], [r * 0.9, 0.74], [0, 0.74]], c, { seg: 18, smooth: true, shade: [0.86, 1.04] });
      if (s.mid && c !== WAX) for (let j = 0; j < 7; j++) { const a = j * 0.9 + i, q = 0.05 + ((j * 3 + i) % 4) * 0.018; s.at(X + dx + Math.sin(a) * r, y + 0.2 + ((j * 5 + i) % 5) * 0.09, dx + Math.cos(a) * r, () => s.ball(0, 0, 0, [q, q, 0.014], darker(c, 0.16), { seg: 8 }), { ry: a }); }
    });
    // A mouse on top of each, who has done well out of this.
    s.at(X, 4.86, 0.05, () => {
      s.ball(0, 0.2, 0, [0.2, 0.22, 0.22], 0x9a9aa6, { seg: 12 });
      s.ball(0, 0.45, 0.1, [0.15, 0.14, 0.17], 0xa6a6b2, { seg: 12 });
      if (!s.mid) return;
      s.both(() => { s.ball(0.12, 0.6, 0.05, [0.1, 0.1, 0.03], 0xe2a3a0, { seg: 10 }); s.ball(0.06, 0.49, 0.24, 0.022, C.ink, { seg: 6 }); s.ball(0.08, 0.26, 0.2, [0.04, 0.05, 0.06], 0xa6a6b2, { seg: 7 }); });
      s.ball(0, 0.43, 0.28, 0.026, 0xe2a3a0, { seg: 7 });
      s.tube([[0, 0.06, -0.18], [0.15, 0.03, -0.4], [0.02, 0.05, -0.62]], [0.025, 0.018, 0.008], 0xe2a3a0, { seg: 5 });
      s.at(0, 0.3, 0.27, () => s.slab(0, 0, 0, [[-0.1, -0.05], [0.1, -0.05], [0.1, 0.07]], 0.08, PASTE, { bevel: 0.01 }));
    });
  });
  // A chequered board hangs from the beam.
  s.box(0, 4.55, 0, X * 2 - 1.1, 0.24, 0.3, C.wood, { bevel: 0.04 });
  const n = 26, w = (X * 2 - 1.5) / n;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) s.box((i - (n - 1) / 2) * w, 4.02 + j * 0.265, 0, w, 0.265, 0.1, (i + j) % 2 ? C.ink : C.white, { bevel: s.fine ? 0.01 : 0 });
  // The sign stands on the beam.
  s.at(0, 5.22, 0, () => {
    s.box(0, -0.45, 0, 2.9, 0.14, 0.5, C.woodDark, { bevel: 0.03 });
    s.at(0.05, 0.14, 0, () => wedge(s, 2.1));
  });
  // Bunting from the towers to the sign, also in squares.
  if (s.mid) s.both(() => {
    const at = (t: number): V3 => [X - 0.55 - t * (X - 1.9), 4.95 + t * 0.35 - Math.sin(t * Math.PI) * 0.22, 0.42];
    s.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.014, C.ink, { seg: 4 });
    for (let i = 0; i < 12; i++) { const p = at((i + 0.5) / 12); s.moving(Motion.flag, p, () => s.slab(p[0], p[1], p[2], [[-0.17, 0], [0.17, 0], [0, -0.36]], 0.02, [C.ink, C.white, PASTE][i % 3], { bevel: 0.004 })); }
  });
  // The line itself, on the ground.
  for (let j = 0; j < 2; j++) for (let i = 0; i < 28; i++) s.box(-6.75 + i * 0.5, -0.06, (j - 0.5) * 0.5, 0.5, 0.085, 0.5, (i + j) % 2 ? lighter(C.ink, 0.1) : C.white, { bevel: 0 });
  s.grounded();
}
