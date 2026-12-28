import { C, darker, lighter, metal } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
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
/** Where the chain is fastened: the ring at the back of the collar, on the neck bone. */
export const RING: V3 = [0, 1.62, 0.44];

const COAT = 0xa27a52, DARK = 0x5e4638, CREAM = 0xe9d8b8, INK = 0x26212b, LEATHER = 0xb8402f;

const between = (a: number, b: number, from: number, to: number) => (_x: number, _y: number, z: number) => {
  const t = Math.min(1, Math.max(0, (z - from) / (to - from)));
  return [a, b, t * t * (3 - 2 * t)] as const;
};

export function guardDog(s: Sculpt) {
  // Barrel of a body, with a saddle of dark fur that no brush has ever been through.
  s.bone(between(Q.body, Q.chest, -0.32, 0.22), () => {
    s.tube([[0, 1.05, -0.8], [0, 1.08, -0.35], [0, 1.08, 0.2], [0, 1.14, 0.62]], [0.4, 0.46, 0.55, 0.52], COAT, { seg: 20, smooth: 12, shade: [0.8, 1.05] });
    s.ball(0, 0.98, 0.78, [0.4, 0.46, 0.34], CREAM, { seg: 14 });
    for (let i = 0; i < (s.mid ? 15 : 7); i++) { const a = Math.sin(i * 2.4) * 0.85, z = -0.85 + (i / 15) * (s.mid ? 1.45 : 3); s.blob(Math.sin(a) * 0.44, 1.12 + Math.cos(a) * 0.4, z, [0.24, 0.15, 0.27], i % 3 ? DARK : darker(COAT, 0.12), { seed: i, detail: 1, lumps: 0.22 }); }
    if (s.mid) for (let i = 0; i < 9; i++) { const z = -0.75 + i * 0.16; s.at(Math.sin(i * 2) * 0.12, 1.48 + (i / 9) * 0.1, z, () => s.cyl(0, 0, 0, 0.075, 0.008, 0.2, DARK, { seg: 5 }), { rx: -0.7, rz: Math.sin(i * 3) * 0.4 }); }
    // A plaster on its flank, from an earlier night.
    if (s.fine) s.at(0.545, 1.14, 0.12, () => { for (const r of [0.6, -0.6]) s.at(0, 0, 0, () => s.box(0, -0.13, 0, 0.03, 0.26, 0.08, 0xf0c9a0, { bevel: 0.012 }), { rx: r }); }, { rz: 0.1 });
  });
  s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 1.4) / 0.3))], () => s.tube([[0, 1.14, 0.55], [0, 1.68, 0.92]], [0.46, 0.4], COAT, { seg: 16 }));
  // The collar, with studs and a tag as big as a plate.
  s.bone(Q.neck, () => s.at(0, 1.4, 0.73, () => {
    s.lathe(0, 0, 0, [[0.43, -0.085], [0.49, -0.07], [0.49, 0.07], [0.43, 0.085]], LEATHER, { seg: 22 });
    for (let i = 0; i < (s.mid ? 11 : 6); i++) { const a = 0.45 + (i / 10) * (Math.PI * 2 - 0.9) * (s.mid ? 1 : 2); s.at(Math.sin(a) * 0.48, 0, Math.cos(a) * 0.48, () => s.cyl(0, 0, 0, 0.055, 0.008, 0.17, metal(0xd5dbe2), { seg: 7 }), { rx: Math.PI / 2, ry: a }); }
    s.at(0, -0.16, 0.5, () => { s.cyl(0, 0, 0, 0.14, 0.14, 0.03, metal(C.gold), { seg: 16, bevel: 0.01 }); if (s.fine) { s.ball(0, 0.03, 0.02, [0.05, 0.012, 0.04], C.ink, { seg: 8 }); for (const k of [-1, 0, 1]) s.ball(k * 0.05, 0.03, -0.045, [0.02, 0.012, 0.025], C.ink, { seg: 6 }); } }, { rx: Math.PI / 2 - 0.3 });
  }, { rx: 0.62 }));
  s.bone(Q.neck, () => { if (s.mid) s.at(RING[0], RING[1] - 0.02, RING[2] - 0.02, () => s.tube(Array.from({ length: 11 }, (_, i): V3 => [Math.sin((i / 10) * 6.283) * 0.085, Math.cos((i / 10) * 6.283) * 0.085, 0]), 0.022, metal(0xd5dbe2), { seg: 6 })); });

  s.bone(Q.head, () => {
    s.ball(0, 1.84, 1.02, [0.56, 0.46, 0.47], COAT, { seg: 22, pow: 2.4 });
    // The snout: a broad bridge and two jowls that hang past the chin.
    s.ball(0, 1.7, 1.52, [0.27, 0.2, 0.36], CREAM, { seg: 15, pow: 2.3 });
    s.both(() => { s.ball(0.19, 1.57, 1.56, [0.18, 0.23, 0.28], CREAM, { seg: 14 }); if (s.fine) for (const [y, z] of [[1.6, 1.74], [1.53, 1.68], [1.62, 1.62]]) s.ball(0.32 - (z - 1.6) * 0.55, y, z, 0.017, DARK, { seg: 5 }); });
    s.ball(0, 1.8, 1.86, [0.15, 0.105, 0.085], { c: INK, shine: 0.6 }, { seg: 12 });
    // Eyebrows like two caterpillars that don't get on.
    s.both(() => s.at(0.23, 2.07, 1.43, () => { for (const k of [-1, 0, 1]) s.blob(k * 0.09, Math.abs(k) * -0.012, 0, [0.1, 0.065, 0.075], darker(DARK, 0.15), { seed: k + 3, detail: 1, lumps: 0.2 }); }, { rz: 0.3, ry: 0.25 }));
    // Whatever that is on its head was once a haircut.
    for (let i = 0; i < (s.mid ? 8 : 4); i++) { const a = i * 2.4; s.at(Math.sin(a) * 0.17, 2.22, 0.98 + Math.cos(a) * 0.15, () => s.cyl(0, 0, 0, 0.1, 0.012, 0.3 + (i % 3) * 0.07, i % 2 ? DARK : COAT, { seg: 6 }), { rx: Math.cos(a) * 0.6 - 0.2, rz: -Math.sin(a) * 0.7 }); }
    if (s.mid) s.both(() => { for (const k of [0, 1, 2]) s.blob(0.5, 1.62 + k * 0.13, 0.95 - k * 0.05, [0.13, 0.11, 0.16], k % 2 ? COAT : darker(COAT, 0.14), { seed: k + 8, detail: 1, lumps: 0.25 }); });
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
  // The left ear hangs. The right one stands up, with a bite out of it.
  s.bone(Q.earL, () => s.at(0.6, 1.8, 0.92, () => s.ball(0, 0, 0, [0.09, 0.32, 0.2], DARK, { seg: 13 }), { rz: 0.22 }));
  s.bone(Q.earR, () => s.at(-0.38, 2.08, 0.88, () => {
    const pts: [number, number][] = [[-0.17, 0], [0.17, 0], [0.13, 0.22], [0.03, 0.27], [0.08, 0.35], [0.0, 0.5], [-0.12, 0.28]];
    s.slab(0, 0, 0, pts, 0.09, COAT, { bevel: 0.025 });
    if (s.mid) s.slab(-0.01, 0.03, 0.05, pts.map(([x, y]) => [x * 0.62, y * 0.72]), 0.03, 0xd99a92, { bevel: 0.01 });
  }, { rz: 0.32, ry: -0.3 }));
  s.bone(between(Q.tip, Q.tail, -1.18, -1.04), () => s.tube([[0, 1.2, -0.8], [0, 1.4, -1.1], [0, 1.62, -1.22]], [0.13, 0.12, 0.08], COAT, { seg: 10, smooth: 8 }));
  s.bone(Q.tip, () => { for (let i = 0; i < 4; i++) s.at(0, 1.6, -1.21, () => s.cyl(0, 0, 0, 0.08, 0.01, 0.26, DARK, { seg: 5 }), { rx: -0.6 + (i % 2) * 0.8, rz: (i - 1.5) * 0.45 }); });

  DOG.legs.forEach(({ bone }, i) => {
    const at = (k: number) => DOG.joints[bone + k].at, hind = i > 1, sock = i === 1 ? DARK : CREAM, [x, , z] = at(2);
    s.bone(bone, () => { s.tube([at(0), at(1)], [hind ? 0.27 : 0.23, 0.17], COAT, { seg: 12 }); if (hind) s.ball(at(0)[0] - Math.sign(x) * 0.03, at(0)[1] - 0.08, z, [0.22, 0.32, 0.3], COAT, { seg: 12 }); });
    s.bone(bone + 1, () => { s.tube([at(1), at(2)], [0.158, 0.135], COAT, { seg: 11 }); if (s.mid) for (const a of [-0.5, 0.6]) s.at(x + Math.sin(a) * 0.05, 0.5, z - 0.13, () => s.cyl(0, 0, 0, 0.05, 0.006, 0.16, darker(COAT, 0.12), { seg: 5 }), { rx: -2.2, rz: a }); });
    s.bone(bone + 2, () => {
      s.ball(x, 0.13, z + 0.06, [0.19, 0.13, 0.25], sock, { seg: 13 });
      if (s.mid) for (const k of [-1, 0, 1]) { s.ball(x + k * 0.105, 0.09, z + 0.25 - Math.abs(k) * 0.03, [0.07, 0.085, 0.09], lighter(sock, 0.08), { seg: 8 }); if (s.fine) s.ball(x + k * 0.11, 0.075, z + 0.34 - Math.abs(k) * 0.03, [0.022, 0.024, 0.04], INK, { seg: 6 }); }
    });
  });
  // The bubble is there only while it sleeps.
  s.bone(BUBBLE, () => { const [x, y, z] = DOG.joints[BUBBLE].at; s.ball(x + 0.02, y - 0.03, z + 0.1, 0.14, { c: 0xc4e6f0, shine: 0.7 }, { seg: 14 }); if (s.mid) s.ball(x + 0.08, y + 0.035, z + 0.195, [0.034, 0.04, 0.02], C.white, { seg: 6 }); });
}
