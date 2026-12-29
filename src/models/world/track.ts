import { C } from '../kit/paint';
import type { Sculpt } from '../kit/sculpt';

/** The running track: its hurdles, and the stopwatch over the line. The rest of the stadium is in stadium.ts. */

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

/** A stopwatch with a face on both sides, 1.7 m wide, round its own middle. */
export function stopwatch(s: Sculpt) {
  s.at(0, 0, -0.14, () => s.cyl(0, 0, 0, 0.82, 0.82, 0.28, GOLD, { seg: 28, bevel: 0.06 }), { rx: Math.PI / 2 });
  s.cyl(0, 0.78, 0, 0.13, 0.13, 0.22, GOLD, { seg: 10, bevel: 0.02 });
  s.cyl(0, 0.98, 0, 0.22, 0.2, 0.13, RED, { seg: 12, bevel: 0.03 });
  for (const side of [0, Math.PI]) s.at(0, 0, 0, () => {
    s.at(0, 0, 0.13, () => s.cyl(0, 0, 0, 0.68, 0.68, 0.03, C.cream, { seg: 28, bevel: 0.006 }), { rx: Math.PI / 2 });
    if (s.mid) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, long = i % 3 ? 0.07 : 0.14; s.at(Math.sin(a) * 0.56, Math.cos(a) * 0.56, 0.165, () => s.box(0, 0, 0, 0.045, long, 0.02, C.ink, { centre: true, bevel: 0 }), { rz: -a }); }
    s.at(0, 0, 0.18, () => s.box(0, -0.1, 0, 0.055, 0.6, 0.02, RED, { bevel: 0.006 }), { rz: -0.7 });
    s.at(0, 0, 0.18, () => s.cyl(0, 0, -0.02, 0.07, 0.07, 0.05, C.ink, { seg: 10, bevel: 0.01 }), { rx: Math.PI / 2 });
  }, { ry: side });
}
