import { C, darker } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/** The running track: its hurdles, and the arch over the line where every lap begins and ends. */

const RED = 0xd8492f, GOLD = 0xf0b63c;

/** One hurdle, 1.36 m wide. Three of them stand side by side. The feet point at whoever comes running, so that it tips over instead of tripping them for good. */
export function hurdle(s: Sculpt) {
  s.both(() => {
    s.box(0.61, 0, -0.2, 0.07, 0.05, 0.62, C.steelDark, { bevel: 0.015 });
    s.box(0.61, 0, 0, 0.055, 0.62, 0.055, C.white, { bevel: 0.012 });
  });
  s.box(0, 0.5, 0, 1.36, 0.17, 0.05, C.white, { bevel: 0.015 });
  if (s.mid) for (let i = 0; i < 4; i++) s.box(-0.51 + i * 0.34, 0.503, 0, 0.17, 0.164, 0.058, RED, { bevel: 0.012 });
}

/** The start and finish, 5.4 m free between the posts. It faces +z, the way people run, and looks the same from behind. */
export function trackArch(s: Sculpt) {
  const X = 2.95, top = 3.55;
  s.both(() => {
    // Each post stands in a pot of sand, and is striped like a barber's pole.
    s.cyl(X, 0, 0, 0.42, 0.36, 0.42, C.woodDark, { seg: 14, bevel: 0.04 });
    for (let i = 0; i < 8; i++) s.cyl(X, 0.4 + i * 0.4, 0, 0.13, 0.13, 0.4, i % 2 ? C.white : RED, { seg: 12, bevel: 0 });
    s.ball(X, top + 0.28, 0, 0.2, GOLD, { seg: 12 });
    // A pennant on each, for the wind.
    if (s.mid) s.moving(Motion.flag, [X + 0.1, top + 0.4, 0], () => s.slab(X + 0.1, top + 0.1, 0, [[0, -0.2], [0, 0.2], [0.75, 0]], 0.02, GOLD, { bevel: 0.004 }));
  });
  s.box(0, top - 0.06, 0, X * 2, 0.16, 0.2, C.wood, { bevel: 0.03 });
  // A chequered board under the beam.
  const n = 16, w = (X * 2 - 0.5) / n;
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) s.box((i - (n - 1) / 2) * w, top - 0.76 + j * 0.34, 0, w, 0.34, 0.08, (i + j) % 2 ? C.ink : C.white, { bevel: 0 });
  // A stopwatch as large as a cartwheel stands on top, with a face on both sides.
  s.at(0, top + 0.98, 0, () => {
    s.at(0, 0, -0.14, () => s.cyl(0, 0, 0, 0.82, 0.82, 0.28, GOLD, { seg: 28, bevel: 0.06 }), { rx: Math.PI / 2 });
    s.cyl(0, 0.78, 0, 0.13, 0.13, 0.22, GOLD, { seg: 10, bevel: 0.02 });
    s.cyl(0, 0.98, 0, 0.22, 0.2, 0.13, RED, { seg: 12, bevel: 0.03 });
    for (const side of [0, Math.PI]) s.at(0, 0, 0, () => {
      s.at(0, 0, 0.13, () => s.cyl(0, 0, 0, 0.68, 0.68, 0.03, C.cream, { seg: 28, bevel: 0.006 }), { rx: Math.PI / 2 });
      if (s.mid) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, long = i % 3 ? 0.07 : 0.14; s.at(Math.sin(a) * 0.56, Math.cos(a) * 0.56, 0.165, () => s.box(0, 0, 0, 0.045, long, 0.02, C.ink, { centre: true, bevel: 0 }), { rz: -a }); }
      s.at(0, 0, 0.18, () => s.box(0, -0.1, 0, 0.055, 0.6, 0.02, RED, { bevel: 0.006 }), { rz: -0.7 });
      s.at(0, 0, 0.18, () => s.cyl(0, 0, -0.02, 0.07, 0.07, 0.05, C.ink, { seg: 10, bevel: 0.01 }), { rx: Math.PI / 2 });
    }, { ry: side });
  });
  s.box(0, top + 0.08, 0, 0.7, 0.14, 0.4, C.woodDark, { bevel: 0.03 });
  // Bunting from the posts to the stopwatch.
  if (s.mid) s.both(() => {
    const at = (t: number): V3 => [X - 0.15 - t * (X - 0.95), top + 0.3 + t * 0.6 - Math.sin(t * Math.PI) * 0.18, 0];
    s.tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.012, C.ink, { seg: 4 });
    for (let i = 0; i < 6; i++) { const p = at((i + 0.5) / 6); s.moving(Motion.flag, p, () => s.slab(p[0], p[1], p[2], [[-0.12, 0], [0.12, 0], [0, -0.26]], 0.02, [RED, C.white, darker(GOLD, 0.05)][i % 3], { bevel: 0.004 })); }
  });
}
