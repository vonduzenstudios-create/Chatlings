import { TILE } from '../fine/tiles';
import { C, metal, primary } from '../kit/paint';
import type { V3 } from '../kit/sculpt';
import { coat, HOOF, INK, mark, neckBend } from './magicKit';
import type { Pelt } from './pelt';
import { fourLegs, Q } from './rig';
import { between } from './shapes';

/** The bulls that run through town. `primary` is the coat and `secondary` the markings. */
export const BULL_RIG = fourLegs({ top: 0.74, side: 0.27, front: 0.42, back: -0.62, knee: 0.4, ankle: 0.1, neck: [0, 1.12, 0.6], head: [0, 1.22, 0.92], ear: [0.24, 1.38, 0.9], tail: [0, 1.2, -0.9], tip: [0, 0.75, -1.04], eyes: [0, 1.32, 1.12], jaw: [0, 1.04, 1.16] });
/** All shoulders, with a small temper on top. Variant 1 has patches, and 2 is a cow: milder in every way. */
export function bull(s: Pelt, v: number) {
  const nose = v ? 0xe3aaa0 : 0xb99387, cow = v === 2;
  s.melt(0.13, 0.05, () => {
    s.bone(between(Q.body, Q.chest, -0.3, 0.25), () => {
      // All chest and shoulders, on hips that hardly keep up.
      s.tube([[0, 1.0, -0.8], [0, 0.99, -0.45], [0, 0.96, 0.05], [0, 1.06, 0.48]], [0.32, 0.36, 0.41, 0.47], coat, { smooth: 8 });
      s.ball(0, cow ? 1.2 : 1.36, 0.32, [0.33, 0.29, 0.44], coat); s.ball(0, 0.86, 0.66, [0.3, 0.34, 0.26], coat);
      s.both(() => { if (!cow) s.ball(0.3, 1.05, 0.45, [0.2, 0.33, 0.27], coat); s.ball(0.2, 1.14, -0.72, [0.19, 0.24, 0.24], coat); });
    });
    s.bone(neckBend(1.05, 1.3), () => s.tube([[0, 1.18, 0.45], [0, 1.26, 0.72], [0, 1.28, 0.92]], [0.4, 0.33, 0.24], coat));
    s.bone(Q.head, () => {
      s.ball(0, 1.32, 1.0, [0.245, 0.22, 0.22], coat, { pow: 2.4 });
      s.tube([[0, 1.28, 1.08], [0, 1.12, 1.3]], [0.19, 0.15], coat);
      // Heavy brows, and a wide wet nose.
      s.both(() => { s.ball(0.13, 1.42, 1.15, [0.105, 0.05, 0.075], coat); s.ball(0.085, 1.11, 1.38, [0.1, 0.095, 0.085], coat); s.ball(0.2, 1.24, 1.06, [0.07, 0.13, 0.12], coat); });
    });
    [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.tube([[k * 0.22, 1.39, 0.94], [k * 0.33, 1.35, 0.93], [k * 0.44, 1.29, 0.95]], [0.05, 0.085, 0.025], coat)));
    s.bone(between(Q.tip, Q.tail, -1.03, -0.93), () => s.tube([[0, 1.24, -0.86], [0, 1.18, -1.04], [0, 0.8, -1.1], [0, 0.6, -1.08]], [0.06, 0.045, 0.036, 0.05], coat, { smooth: 8 }));
    s.bone(Q.tip, () => s.ball(0, 0.54, -1.08, [0.06, 0.13, 0.06], mark));
    BULL_RIG.legs.forEach(({ bone }, i) => s.limbPart(() => {
      const at = (k: number) => BULL_RIG.joints[bone + k].at, top = at(0), [x, y, z] = at(2), hind = i > 1;
      s.bone(bone, () => { s.tube([top, at(1)], [0.17, 0.105], coat); s.ball(top[0], top[1] - 0.05, top[2] + (hind ? 0.02 : 0), [0.14, 0.26, 0.2], coat); });
      s.bone(bone + 1, () => { s.tube([at(1), [x, y + 0.03, z]], [0.1, 0.07], coat); s.ball(x, y + 0.05, z, [0.09, 0.07, 0.1], coat); });
    }));
    s.patch(() => {
      s.of(TILE.skin, () => { s.ball(0, 1.07, 1.45, [0.24, 0.115, 0.13], nose); [1, -1].forEach((k) => s.ball(k * 0.35, 1.34, 1.02, [0.08, 0.055, 0.07], nose)); });
      s.ball(0, 0.66, 0.1, [0.3, 0.12, 0.75], primary(1.25));
      if (cow) s.of(TILE.skin, () => s.ball(0, 0.66, -0.5, [0.26, 0.16, 0.24], nose));
      if (v) {
        s.ball(0.32, 1.2, -0.42, [0.3, 0.27, 0.3], mark); s.ball(-0.36, 0.98, -0.05, [0.24, 0.32, 0.27], mark); s.ball(-0.1, 1.42, -0.62, [0.2, 0.2, 0.16], mark);
        s.ball(0, 1.36, 1.2, [0.075, 0.2, 0.2], mark); s.ball(0, 0.75, 0.78, [0.28, 0.34, 0.3], mark);
        for (const { bone } of BULL_RIG.legs) { const [x, , z] = BULL_RIG.joints[bone].at; s.ball(x, 0.1, z, [0.2, 0.32, 0.24], mark); }
      }
    });
  }, [
    { count: 1500, long: 0.12, wide: 0.045, lift: 0.18, where: (_x, y, z) => (z > 1.12 || y < 0.3 ? 0 : 0.6) },
    // A shaggy hump and beard, and a mop between the horns.
    { count: 1300, long: 0.21, wide: 0.055, lift: 0.3, tips: 0.22, where: (_x, y, z) => (z > 0.1 && z < 0.95 && y > 1.38 ? 1 : z > 0.55 && z < 0.95 && y < 0.95 && y > 0.5 ? 0.9 : z < -1 && y < 0.75 ? 1 : 0), way: (x, y, z) => (y < 0.95 ? [0, -1, 0] : [x * 2.4, -0.45, z > 0.5 ? 0.3 : -1]) },
    { count: 1500, long: 0.17, wide: 0.05, lift: 0.4, tips: 0.25, where: (x, y, z) => (y > 1.45 && z > 0.88 && Math.abs(x) < 0.17 ? 1 : 0), way: (x) => [x * 6, -0.35, 1] },
  ], [[0.152, 1.345, 1.248], 0.12]);
  s.bone(Q.head, () => {
    s.both(() => s.ball(0.07, 1.115, 1.474, [0.036, 0.03, 0.022], INK, { seg: 10 }));
    // A brass ring.
    if (s.mid && !cow) s.tube(Array.from({ length: 13 }, (_, i): V3 => { const a = 0.5 + (i / 12) * (Math.PI * 2 - 1); return [Math.sin(a) * 0.064, 1.015 + Math.cos(a) * 0.064, 1.487]; }), 0.0135, metal(0xe9b949), { seg: 8 });
    // Horns: out to the sides, forwards and up, with rings at the root and dark tips.
    s.both(() => {
      const horn: V3[] = cow ? [[0.16, 1.47, 0.95], [0.27, 1.5, 0.95], [0.33, 1.56, 0.99], [0.34, 1.64, 1.03]] : [[0.16, 1.47, 0.95], [0.37, 1.51, 0.96], [0.52, 1.6, 1.06], [0.54, 1.79, 1.17]];
      s.of(TILE.wood, () => s.tube(horn, [0.078, 0.066, 0.045, 0.02], 0xf0e6cf, { seg: 13, smooth: s.mid ? 12 : 5 }));
      if (cow) return;
      s.tube([[0.548, 1.72, 1.135], [0.542, 1.79, 1.17], [0.525, 1.86, 1.195]], [0.031, 0.024, 0.004], 0x4b3f38, { seg: 11 });
      if (s.fine) for (const q of [0.2, 0.235, 0.27]) s.at(q, 1.473 + (q - 0.16) * 0.2, 0.953, () => s.lathe(0, 0, 0, [[0.068, -0.012], [0.08, 0], [0.068, 0.012]], 0xd9c9a6, { seg: 14, smooth: true }), { rz: Math.PI / 2 - 0.15 });
    });
  });
  s.bone(Q.jaw, () => s.ball(0, 1.02, 1.29, [0.115, 0.05, 0.13], coat, { seg: 13 }));
  s.bone(Q.eyes, () => s.both(() => s.at(0.152, 1.345, 1.248, () => {
    s.ball(0, 0, 0, [0.056, 0.058, 0.026], INK, { seg: 14 });
    s.ball(0, 0, 0.008, [0.049, 0.051, 0.027], 0xf4ecda, { seg: 14 });
    s.ball(-0.008, -0.006, 0.022, [0.03, 0.033, 0.017], { c: 0x3a211a, shine: 0.4 }, { seg: 12 });
    if (s.mid) s.ball(-0.018, 0.012, 0.036, [0.009, 0.01, 0.005], C.white, { seg: 7 });
    // Brows that mean it.
    if (s.mid && !cow) s.at(0, 0.01, 0, () => s.ball(0, 0, 0, [0.066, 0.066, 0.042], primary(0.75), { seg: 14, to: 0.38 }), { rx: 0.5, rz: 0.4 });
  }, { ry: 0.5 })));
  // Hooves, split in two.
  for (const { bone } of BULL_RIG.legs) s.bone(bone + 2, () => { const [x, , z] = BULL_RIG.joints[bone + 2].at; for (const k of s.mid ? [-1, 1] : [0]) s.at(x + k * 0.048, 0, z + 0.035, () => s.cyl(0, 0, 0, s.mid ? 0.064 : 0.11, s.mid ? 0.05 : 0.09, 0.115, { c: HOOF, shine: 0.25 }, { seg: 12, flat: 1.5, bevel: 0.015 }), { ry: k * 0.12 }); });
}
