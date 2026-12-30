import { C, metal } from '../kit/paint';
import type { V3 } from '../kit/sculpt';
import type { Pelt } from '../animals/pelt';
import { TILE } from '../fine/tiles';
import { fourLegs, Q } from '../animals/rig';

/**
 * The scrapyard's guard dog: as big as a small car, badly brushed, and very serious about its work.
 * It has the same skeleton as the other animals and one bone more, for the bubble at its nose when it sleeps.
 */
export const DOG = fourLegs({
  top: 1.02, side: 0.36, front: 0.55, back: -0.62, knee: 0.56, ankle: 0.15,
  neck: [0, 1.2, 0.66], head: [0, 1.5, 0.92], ear: [0.4, 2.0, 0.86], tail: [0, 1.2, -0.86], tip: [0, 1.42, -1.12], eyes: [0, 1.88, 1.4], jaw: [0, 1.46, 1.12],
});
export const BUBBLE = DOG.joints.length;
DOG.joints.push({ at: [0.07, 1.76, 1.93], parent: Q.head });
/** Where the chain is fastened: a ring on the left side of the collar. There is one on the right side as well. */
export const RING: V3 = [0.56, 1.4, 0.68];

const COAT = 0xa27a52, DARK = 0x5e4638, CREAM = 0xe9d8b8, INK = 0x26212b, LEATHER = 0xb8402f;

const between = (a: number, b: number, from: number, to: number) => (_x: number, _y: number, z: number) => {
  const t = Math.min(1, Math.max(0, (z - from) / (to - from)));
  return [a, b, t * t * (3 - 2 * t)] as const;
};

export function guardDog(s: Pelt) {
  const rough = (x: number, y: number, z: number) => Math.sin(x * 9 + y * 4) * Math.cos(z * 7 - x * 3);
  s.melt(0.14, 0.063, () => {
    // Barrel of a body, with a saddle of dark fur that no brush has ever been through.
    s.bone(between(Q.body, Q.chest, -0.32, 0.22), () => {
      s.tube([[0, 1.06, -0.78], [0, 1.07, -0.35], [0, 1.07, 0.2], [0, 1.15, 0.6]], [0.38, 0.41, 0.52, 0.5], COAT, { smooth: 8 });
      s.ball(0, 0.98, 0.76, [0.38, 0.44, 0.32], COAT);
    });
    s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 1.4) / 0.3))], () => s.tube([[0, 1.14, 0.55], [0, 1.68, 0.92]], [0.45, 0.39], COAT));
    s.bone(Q.head, () => {
      s.ball(0, 1.84, 1.02, [0.55, 0.44, 0.45], COAT, { pow: 2.4 });
      // The snout: a broad bridge and two jowls that hang past the chin.
      s.ball(0, 1.71, 1.5, [0.25, 0.18, 0.34], COAT, { pow: 2.3 });
      s.both(() => { s.tube([[0.15, 1.66, 1.62], [0.2, 1.55, 1.55], [0.23, 1.45, 1.42]], [0.15, 0.17, 0.12], COAT); s.ball(0.24, 2.08, 1.36, [0.17, 0.075, 0.11], COAT); s.ball(0.36, 1.7, 1.2, [0.2, 0.22, 0.22], COAT); });
    });
    // The left ear hangs. The right one stands up.
    s.bone(Q.earL, () => s.tube([[0.44, 2.08, 0.9], [0.62, 1.95, 0.93], [0.68, 1.62, 0.96]], [0.13, 0.17, 0.12], DARK, { smooth: 6 }));
    s.bone(Q.earR, () => s.tube([[-0.38, 2.1, 0.9], [-0.45, 2.3, 0.88], [-0.53, 2.55, 0.86]], [0.17, 0.12, 0.035], COAT));
    s.bone(between(Q.tip, Q.tail, -1.18, -1.04), () => s.tube([[0, 1.2, -0.8], [0, 1.4, -1.1], [0, 1.66, -1.24]], [0.14, 0.13, 0.1], COAT, { smooth: 7 }));
    DOG.legs.forEach(({ bone }, i) => s.limbPart(() => {
      const at = (k: number) => DOG.joints[bone + k].at, hind = i > 1, [x, , z] = at(2);
      s.bone(bone, () => { s.tube([at(0), at(1)], [hind ? 0.26 : 0.23, 0.16], COAT); if (hind) s.ball(at(0)[0] - Math.sign(x) * 0.03, at(0)[1] - 0.08, z + 0.02, [0.21, 0.32, 0.3], COAT); });
      s.bone(bone + 1, () => s.tube([at(1), at(2)], [0.15, 0.12], COAT));
      s.bone(bone + 2, () => { s.ball(x, 0.14, z + 0.06, [0.18, 0.13, 0.23], COAT); for (const k of [-1, 0, 1]) s.ball(x + k * 0.108, 0.1, z + 0.25 - Math.abs(k) * 0.03, [0.075, 0.09, 0.1], COAT); });
      s.patch(() => s.tube([[x, 0, z + 0.1], [x, i === 1 ? 0.42 : 0.26, z]], [0.36, 0.24], i === 1 ? DARK : CREAM));
    }));
    s.patch(() => {
      s.ball(0, 0.95, 0.92, [0.4, 0.55, 0.36], CREAM);
      s.ball(0, 1.62, 1.62, [0.5, 0.3, 0.42], CREAM); s.ball(0, 2.0, 1.44, [0.09, 0.3, 0.2], CREAM);
      s.ball(0, 1.6, -0.2, [0.5, 0.42, 0.82], DARK); s.ball(0, 2.1, 0.62, [0.62, 0.62, 0.36], DARK);
      s.tube([[0, 1.62, -1.2], [0, 1.85, -1.35]], [0.18, 0.2], DARK);
      if (s.mid) s.of(TILE.skin, () => s.ball(-0.45, 2.3, 1.0, [0.085, 0.17, 0.08], 0xd99a92));
    });
  }, [
    // Matted locks that lie every way, longest over its back, its neck and the back of its head.
    { count: 2000, long: 0.2, wide: 0.062, lift: 0.28, tips: 0.2, where: (_x, y, z) => (y < 0.25 || (z > 1.22 && y > 1.3) ? 0 : 0.7), way: (x, y, z) => [x * 0.8 + rough(x, y, z) * 0.9, -0.7, -1 + rough(z, x, y) * 0.5] },
    { count: 1900, long: 0.4, wide: 0.1, lift: 0.3, tips: 0.24, where: (x, y, z) => (z < 0.75 && y > 1.32 ? 1 : z < -1.05 ? 0.7 : z < 1.12 && Math.abs(x) > 0.3 && y > 1.45 && y < 1.75 ? 0.9 : z > 0.7 && y < 1.15 && y > 0.6 ? 0.8 : 0), way: (x, y, z) => (z < -1.05 ? [x * 4, 0.8, -1] : y < 1.2 ? [x, -1, 0.05] : [x * 1.5 + rough(x, y, z), -0.8, -1]) },
    // Whatever that is on its head was once a haircut, above eyebrows that don't get on.
    { count: 1200, long: 0.34, wide: 0.085, lift: 0.75, tips: 0.25, where: (x, y, z) => (y > 2.16 && Math.abs(x) < 0.33 && z < 1.3 ? 1 : 0), way: (x, y, z) => [x * 3 + rough(x, z, y), 0.2, (z - 0.95) * 2 + rough(z, x, y)] },
    { count: 1100, long: 0.17, wide: 0.055, lift: 0.5, where: (x, y, z) => (y > 2.04 && y < 2.2 && z > 1.3 && Math.abs(x) > 0.08 ? 1 : 0), way: (x) => [x * 5, 0.25, 0.6] },
  ], [[0.235, 1.89, 1.45], 0.17]);
  s.bone(between(Q.body, Q.chest, -0.32, 0.22), () => {
    // A plaster on its flank, from an earlier night.
    if (s.fine) s.of(TILE.canvas, () => s.at(0.545, 0.98, 0.0, () => { for (const r of [0.6, -0.6]) s.at(0, 0, 0, () => s.box(0, -0.15, 0, 0.05, 0.3, 0.09, 0xf0c9a0, { bevel: 0.015 }), { rx: r }); }, { rz: -0.1 }));
  });
  // The collar, with studs and a tag as big as a plate.
  s.bone(Q.neck, () => s.at(0, 1.4, 0.73, () => {
    s.of(TILE.leather, () => s.lathe(0, 0, 0, [[0.46, -0.09], [0.53, -0.07], [0.53, 0.07], [0.46, 0.09]], LEATHER, { seg: 26 }));
    for (let i = 0; i < (s.mid ? 11 : 6); i++) { const a = 0.45 + (i / 10) * (Math.PI * 2 - 0.9) * (s.mid ? 1 : 2); s.at(Math.sin(a) * 0.51, 0, Math.cos(a) * 0.51, () => s.cyl(0, 0, 0, 0.055, 0.008, 0.17, metal(0xd5dbe2), { seg: 7 }), { rx: Math.PI / 2, ry: a }); }
    s.at(0, -0.16, 0.5, () => { s.cyl(0, 0, 0, 0.14, 0.14, 0.03, metal(C.gold), { seg: 16, bevel: 0.01 }); if (s.fine) { s.ball(0, 0.03, 0.02, [0.05, 0.012, 0.04], C.ink, { seg: 8 }); for (const k of [-1, 0, 1]) s.ball(k * 0.05, 0.03, -0.045, [0.02, 0.012, 0.025], C.ink, { seg: 6 }); } }, { rx: Math.PI / 2 - 0.3 });
  }, { rx: 0.62 }));
  if (s.mid) s.bone(Q.neck, () => s.both(() => s.at(RING[0] - 0.03, RING[1], RING[2], () => s.tube(Array.from({ length: 11 }, (_, i): V3 => [0, Math.cos((i / 10) * 6.283) * 0.09, Math.sin((i / 10) * 6.283) * 0.09]), 0.022, metal(0xd5dbe2), { seg: 6 }))));

  s.bone(Q.head, () => {
    s.ball(0, 1.81, 1.83, [0.155, 0.11, 0.09], { c: INK, shine: 0.6 }, { seg: 16, pow: 2.4 });
    if (s.fine) s.both(() => { s.ball(0.06, 1.79, 1.905, [0.028, 0.024, 0.02], 0x0f0c12, { seg: 8 }); for (const [y, z] of [[1.62, 1.72], [1.54, 1.66], [1.63, 1.6]]) s.ball(0.345 - (z - 1.6) * 0.62, y, z, 0.015, DARK, { seg: 5 }); });
  });
  // The lower jaw sticks out, and so does one tooth.
  s.bone(Q.jaw, () => {
    s.ball(0, 1.41, 1.5, [0.25, 0.1, 0.36], CREAM, { seg: 14, pow: 2.4 });
    s.ball(0, 1.475, 1.52, [0.19, 0.045, 0.3], 0x7a2f3a, { seg: 12 });
    s.at(0.02, 1.5, 1.6, () => s.ball(0, 0, 0, [0.12, 0.028, 0.24], 0xe57f8a, { seg: 10 }), { rx: -0.06 });
    s.at(-0.17, 1.44, 1.79, () => s.cyl(0, 0, 0, 0.048, 0.012, 0.2, C.white, { seg: 7 }), { rz: 0.1 });
    s.at(0.17, 1.45, 1.78, () => s.cyl(0, 0, 0, 0.034, 0.01, 0.1, C.white, { seg: 7 }));
  });
  s.bone(Q.eyes, () => s.both(() => s.at(0.235, 1.89, 1.42, () => {
    s.ball(0, 0, 0, [0.13, 0.14, 0.1], { c: 0xfaf6ea, shine: 0.25 }, { seg: 14 });
    s.ball(-0.02, -0.01, 0.08, [0.058, 0.066, 0.032], { c: INK, shine: 0.4 }, { seg: 10 });
  }, { ry: 0.2 })));
  if (s.fine) DOG.legs.forEach(({ bone }) => { const [x, , z] = DOG.joints[bone + 2].at; s.bone(bone + 2, () => { for (const k of [-1, 0, 1]) s.tube([[x + k * 0.112, 0.085, z + 0.33 - Math.abs(k) * 0.03], [x + k * 0.116, 0.075, z + 0.38 - Math.abs(k) * 0.03], [x + k * 0.118, 0.035, z + 0.4 - Math.abs(k) * 0.03]], [0.026, 0.02, 0.004], { c: INK, shine: 0.3 }, { seg: 7 }); }); });
  // The bubble is there only while it sleeps.
  s.bone(BUBBLE, () => { const [x, y, z] = DOG.joints[BUBBLE].at; s.ball(x + 0.02, y - 0.03, z + 0.1, 0.14, { c: 0xc4e6f0, shine: 0.7 }, { seg: 14 }); if (s.mid) s.ball(x + 0.08, y + 0.035, z + 0.195, [0.034, 0.04, 0.02], C.white, { seg: 6 }); });
}
