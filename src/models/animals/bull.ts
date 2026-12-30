import { darker, metal } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import { coat, HOOF, INK, mark, neckBend } from './magicKit';
import { fourLegs, Q } from './rig';
import { between, eyes, legs } from './shapes';

/** The bulls that run through town. `primary` is the coat and `secondary` the markings. */
export const BULL_RIG = fourLegs({ top: 0.74, side: 0.27, front: 0.42, back: -0.62, knee: 0.4, ankle: 0.1, neck: [0, 1.12, 0.6], head: [0, 1.22, 0.92], ear: [0.24, 1.38, 0.9], tail: [0, 1.2, -0.9], tip: [0, 0.75, -1.04], eyes: [0, 1.32, 1.12], jaw: [0, 1.04, 1.16] });
/** All shoulders, with a small temper on top. Variant 1 has patches. */
export function bull(s: Sculpt, v: number) {
  s.bone(between(Q.body, Q.chest, -0.3, 0.25), () => {
    s.tube([[0, 0.98, -0.82], [0, 0.98, -0.45], [0, 0.95, 0.05], [0, 1.05, 0.5]], [0.34, 0.41, 0.44, 0.47], coat, { seg: 20, smooth: 12, shade: [0.8, 1.05] });
    // The hump over its shoulders, and a broad chest below.
    s.ball(0, 1.32, 0.34, [0.34, 0.3, 0.42], coat, { seg: 16, shade: [0.9, 1.05] });
    s.ball(0, 0.86, 0.68, [0.31, 0.34, 0.26], v ? mark : coat, { seg: 14 });
    if (v && s.mid) { s.ball(0.2, 1.1, -0.4, [0.27, 0.27, 0.33], mark, { seg: 13 }); s.ball(-0.22, 1.0, -0.05, [0.25, 0.3, 0.27], mark, { seg: 13 }); }
  });
  s.bone(neckBend(1.05, 1.3), () => s.tube([[0, 1.16, 0.45], [0, 1.26, 0.72], [0, 1.27, 0.95]], [0.4, 0.33, 0.25], coat, { seg: 15, smooth: 8 }));
  s.bone(Q.head, () => {
    s.ball(0, 1.3, 1.0, [0.25, 0.23, 0.23], coat, { seg: 18, pow: 2.3 });
    s.at(0, 1.18, 1.18, () => s.ball(0, 0, 0, [0.17, 0.16, 0.24], coat, { seg: 15 }), { rx: 0.5 });
    s.ball(0, 1.1, 1.34, [0.165, 0.12, 0.11], v ? 0xe3aaa0 : 0xc9a99a, { seg: 15, pow: 2.3 });
    s.both(() => s.ball(0.07, 1.13, 1.435, [0.032, 0.026, 0.02], INK, { seg: 8 }));
    // A brass ring.
    if (s.mid) s.tube(Array.from({ length: 11 }, (_, i): V3 => { const a = 0.5 + (i / 10) * (Math.PI * 2 - 1); return [Math.sin(a) * 0.06, 1.035 + Math.cos(a) * 0.06, 1.45]; }), 0.013, metal(0xe9b949), { seg: 6 });
    // Horns: out to the sides, forwards and up.
    s.both(() => s.tube([[0.17, 1.46, 0.95], [0.36, 1.5, 0.96], [0.5, 1.58, 1.06], [0.52, 1.74, 1.16]], [0.068, 0.06, 0.042, 0.008], 0xf0e6cf, { seg: 10, smooth: s.mid ? 10 : 5 }));
    // Its fringe.
    for (let i = 0; i < (s.mid ? 6 : 3); i++) s.blob(((i % 3) - 1) * 0.09, 1.5 - Math.floor(i / 3) * 0.04, 1.02 + Math.floor(i / 3) * 0.07, 0.085, mark, { seed: i + 3, detail: 1, lumps: 0.2 });
    // Brows that mean it.
    if (s.mid) s.both(() => s.at(0.12, 1.405, 1.19, () => s.box(0, 0, 0, 0.13, 0.035, 0.05, darker(0x2b1d1c, 0.1), { bevel: 0.012 }), { rz: 0.42, ry: 0.3 }));
  });
  s.bone(Q.jaw, () => s.ball(0, 1.02, 1.27, [0.12, 0.05, 0.13], coat, { seg: 10 }));
  eyes(s, Q.eyes, 0.13, 1.34, 1.2, 0.045, 0.5);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.3, 1.36, 0.93, () => s.ball(0, 0, 0, [0.13, 0.045, 0.075], coat, { seg: 10 }), { rz: -k * 0.35 })));
  s.bone(between(Q.tip, Q.tail, -1.03, -0.93), () => s.tube([[0, 1.24, -0.86], [0, 1.18, -1.02], [0, 0.8, -1.08], [0, 0.6, -1.07]], [0.05, 0.04, 0.03, 0.028], coat, { seg: 8, smooth: 9 }));
  s.bone(Q.tip, () => s.ball(0, 0.54, -1.07, [0.06, 0.13, 0.06], mark, { seg: 9 }));
  legs(s, BULL_RIG, { top: 0.185, knee: 0.105, foot: 0.08, paw: 0.115, paint: coat, sock: v ? mark : coat, hoof: HOOF });
}
