import { TILE } from '../fine/tiles';
import { accent, C, darker, primary, secondary, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
import type { Fuzz, Pelt } from './pelt';
import { bird, F, fourLegs, Q, type Rig } from './rig';

/** What each animal looks like. `primary` is its coat, `secondary` its markings and `accent` its collar. */

const INK = 0x26212b;
const coat = primary(), mark = secondary();

/** Big dark eyes with a glint, like the people have. */
export function eyes(s: Sculpt, bone: number, x: number, y: number, z: number, r: number, turn: number) {
  s.bone(bone, () => s.both(() => s.at(x, y, z, () => {
    s.ball(0, 0, 0, [r * 0.8, r, r * 0.45], { c: INK, shine: 0.3 }, { seg: 10 });
    if (s.fine) s.ball(-r * 0.22, r * 0.38, r * 0.36, [r * 0.27, r * 0.27, r * 0.14], C.white, { seg: 6 });
  }, { ry: turn })));
}

// ---- four legs -----------------------------------------------------------------------------

export const CAT_RIG = fourLegs({ top: 0.24, side: 0.052, front: 0.12, back: -0.14, knee: 0.13, ankle: 0.03, neck: [0, 0.27, 0.13], head: [0, 0.35, 0.18], ear: [0.068, 0.47, 0.19], tail: [0, 0.27, -0.19], tip: [0, 0.29, -0.36], eyes: [0, 0.4, 0.3], jaw: [0, 0.36, 0.29] });
export const DOG_RIG = fourLegs({ top: 0.36, side: 0.082, front: 0.17, back: -0.2, knee: 0.2, ankle: 0.045, neck: [0, 0.42, 0.19], head: [0, 0.55, 0.27], ear: [0.115, 0.71, 0.27], tail: [0, 0.41, -0.27], tip: [0, 0.5, -0.38], eyes: [0, 0.65, 0.42], jaw: [0, 0.55, 0.4] });

export interface Legs { top: number; knee: number; foot: number; paw: number; paint: Paint; sock: Paint; /** Something else than the sock for the foot itself. */ hoof?: Paint }

export function legs(s: Sculpt, rig: Rig, o: Legs) {
  rig.legs.forEach(({ bone }, i) => {
    const at = (k: number) => rig.joints[bone + k].at, fat = i > 1 ? 1.25 : 1;
    s.bone(bone, () => s.tube([at(0), at(1)], [o.top * fat, o.knee], o.paint, { seg: 9 }));
    s.bone(bone + 1, () => s.tube([at(1), at(2)], [o.knee * 0.93, o.foot], o.sock, { seg: 8 }));
    const [x, y, z] = at(2);
    s.bone(bone + 2, () => s.ball(x, Math.max(y, o.paw * 0.72), z + o.paw * 0.35, [o.paw, o.paw * 0.72, o.paw * 1.3], o.hoof ?? o.sock, { seg: 10 }));
  });
}

/** Bends smoothly between two bones over a stretch along z. */
export const between = (a: number, b: number, from: number, to: number) => (_x: number, _y: number, z: number) => {
  const t = Math.min(1, Math.max(0, (z - from) / (to - from)));
  return [a, b, t * t * (3 - 2 * t)] as const;
};

/** The top of a leg and its paw, for `melt`. The front legs are straight, the back ones have a thigh. */
export function clayLegs(s: Pelt, rig: Rig, o: { top: number; knee: number; foot: number; paw: number; thigh: number; paint: Paint; sock?: Paint; /** How far up the sock goes. */ high?: number }) {
  rig.legs.forEach(({ bone }, i) => s.limbPart(() => {
    const at = (k: number) => rig.joints[bone + k].at, hind = i > 1, [x, y, z] = at(2), top = at(0), out = Math.sign(x);
    s.bone(bone, () => {
      s.tube([top, at(1)], [o.top * (hind ? 1.15 : 1), o.knee], o.paint);
      if (hind) s.ball(top[0] + out * o.thigh * 0.12, top[1] - o.thigh * 0.35, top[2] + o.thigh * 0.1, [o.thigh * 0.62, o.thigh * 1.15, o.thigh], o.paint);
    });
    s.bone(bone + 1, () => s.tube([at(1), at(2)], [o.knee, o.foot], o.paint));
    s.bone(bone + 2, () => {
      s.ball(x, Math.max(y, o.paw * 0.66), z + o.paw * 0.32, [o.paw, o.paw * 0.74, o.paw * 1.22], o.paint);
      // Toes.
      if (s.fine) for (const k of [-1, 0, 1]) s.ball(x + k * o.paw * 0.52, o.paw * 0.44, z + o.paw * (1.2 - Math.abs(k) * 0.16), [o.paw * 0.34, o.paw * 0.44, o.paw * 0.44], o.paint);
    });
    if (o.sock) s.patch(() => s.tube([[x, 0, z + o.paw * 0.4], [x, o.high ?? o.paw * 2.4, z]], [o.paw * 2, o.paw * 1.7], o.sock!));
  }));
}

/** The eye of a bird: a bead in a ring, on the side of its head. */
function bead(s: Pelt, x: number, y: number, z: number, r: number, turn: number, ring: Paint, lid?: Paint) {
  s.bone(F.eyes, () => s.both(() => s.at(x, y, z, () => {
    s.ball(0, 0, 0, [r * 1.3, r * 1.3, r * 0.5], ring, { seg: 13 });
    s.ball(0, 0, r * 0.2, [r, r, r * 0.55], { c: INK, shine: 0.35 }, { seg: 12 });
    if (s.mid) s.ball(-r * 0.3, r * 0.38, r * 0.6, [r * 0.28, r * 0.28, r * 0.14], C.white, { seg: 7 });
    if (s.fine && lid) s.at(0, r * 0.1, 0, () => s.ball(0, 0, 0, [r * 1.42, r * 1.4, r * 0.8], lid, { seg: 13, to: 0.33 }), { rx: 0.12, rz: -0.12 });
  }, { ry: turn })));
}
/** Small round feathers all over, and longer ones where `more` says so. */
const plumage = (size: number, count: number, from: number, /** Above this they are small. */ neck: number, more: Fuzz['where'] = () => 0): Fuzz[] => [
  { count, long: size, wide: size * 0.62, lift: 0.16, round: true, where: (x, y, z) => (y < from ? 0 : y > neck ? 0.3 : 0.7 + 0.3 * more(x, y, z)) },
  { count: count * 0.4, long: size * 1.7, wide: size * 0.6, lift: 0.3, round: true, where: more },
];

/** Eyes with a coloured ring, a lid that the light catches, and a glint. Slits instead of round pupils for cats. */
function gaze(s: Pelt, x: number, y: number, z: number, r: number, turn: number, o: { iris: Paint; slit?: boolean; lid: Paint; tilt?: number }) {
  s.bone(Q.eyes, () => s.both(() => s.at(x, y, z, () => {
    s.ball(0, 0, 0, [r * 1.12, r * 1.14, r * 0.5], INK, { seg: 14 });
    s.ball(0, 0, r * 0.12, [r, r, r * 0.52], o.iris, { seg: 14 });
    s.ball(0, 0, r * 0.38, [r * (o.slit ? 0.34 : 0.66), r * (o.slit ? 0.86 : 0.7), r * 0.32], { c: INK, shine: 0.35 }, { seg: 12 });
    if (s.mid) s.ball(-r * 0.3, r * 0.4, r * 0.6, [r * 0.24, r * 0.26, r * 0.12], C.white, { seg: 7 });
    if (s.fine) s.at(0, r * 0.12, -r * 0.05, () => s.ball(0, 0, 0, [r * 1.3, r * 1.25, r * 0.72], o.lid, { seg: 14, to: 0.34 }), { rx: 0.5, rz: o.tilt ?? 0 });
  }, { ry: turn })));
}

export function cat(s: Pelt, v: number) {
  const tabby = v === 0, socks = v === 1, pale = v === 2, iris = { c: tabby ? 0xb8cf4a : socks ? 0xf0c93c : 0x7fc3e0, shine: 0.3 };
  s.melt(0.024, 0.0122, () => {
    s.bone(between(Q.body, Q.chest, -0.08, 0.06), () => {
      s.tube([[0, 0.25, -0.16], [0, 0.232, -0.05], [0, 0.236, 0.06], [0, 0.262, 0.135]], [0.084, 0.096, 0.084, 0.07], coat, { smooth: 8 });
      s.ball(0, 0.232, 0.15, [0.056, 0.068, 0.05], coat);
    });
    s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 0.28) / 0.07))], () => s.tube([[0, 0.26, 0.12], [0, 0.36, 0.185]], [0.066, 0.064], coat));
    s.bone(Q.head, () => {
      // A wide head with full cheeks, and a small muzzle in two halves.
      s.ball(0, 0.418, 0.195, [0.138, 0.108, 0.108], coat, { pow: 2.25 });
      s.both(() => { s.ball(0.082, 0.378, 0.212, [0.064, 0.054, 0.066], coat); s.ball(0.025, 0.374, 0.296, [0.034, 0.027, 0.03], coat); });
      s.ball(0, 0.4, 0.29, [0.026, 0.026, 0.026], coat);
      s.ball(0, 0.35, 0.283, [0.026, 0.018, 0.022], coat);
    });
    [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.084, 0.476, 0.19, () => {
      s.tube([[0, 0, 0], [k * 0.012, 0.05, 0], [k * 0.02, 0.094, -0.004]], [0.046, 0.033, 0.01], coat);
    }, { rz: -k * 0.12 })));
    s.bone(between(Q.tip, Q.tail, -0.38, -0.32), () => s.tube([[0, 0.272, -0.19], [0, 0.275, -0.27], [0, 0.29, -0.36], [0, 0.315, -0.46], [0, 0.35, -0.53]], [0.032, 0.034, 0.037, 0.039, 0.028], coat, { smooth: 8 }));
    clayLegs(s, CAT_RIG, { top: 0.042, knee: 0.029, foot: 0.023, paw: 0.031, thigh: 0.075, paint: coat, sock: socks ? mark : undefined, high: 0.075 });
    s.patch(() => {
      // Whatever its coat, the inside of the ears is pink.
      [1, -1].forEach((k) => s.at(k * 0.084, 0.476, 0.19, () => s.of(TILE.skin, () => s.ball(k * 0.01, 0.036, 0.05, [0.026, 0.05, 0.028], 0xe9a9a4)), { rz: -k * 0.12 }));
      const belly = socks ? mark : primary(1.22);
      s.ball(0, 0.36, 0.33, [0.07, 0.045, 0.06], belly);
      s.ball(0, 0.215, 0.2, [0.055, 0.11, 0.08], belly);
      if (socks) { s.ball(0, 0.42, 0.33, [0.02, 0.07, 0.06], belly); s.tube([[0, 0.33, -0.5], [0, 0.37, -0.58]], [0.05, 0.06], mark); }
      if (tabby) {
        for (const z of [-0.2, -0.13, -0.06, 0.01]) for (const k of [1, -1]) s.tube([[k * 0.012, 0.36, z], [k * 0.08, 0.31, z - 0.012], [k * 0.11, 0.22, z - 0.03]], [0.011, 0.014, 0.003], mark);
        for (const x of [-0.034, 0, 0.034]) s.tube([[x, 0.535, 0.2], [x * 0.8, 0.488, 0.292]], [0.01, 0.006], mark);
        for (const k of [1, -1]) for (const e of [0, 1]) s.tube([[k * 0.095, 0.4 - e * 0.028, 0.29], [k * 0.155, 0.412 - e * 0.036, 0.2]], [0.004, 0.011], mark);
        for (const z of [-0.27, -0.34, -0.41, -0.48]) { const y = 0.275 + Math.max(0, -0.3 - z) ** 1.3 * 0.55; s.ball(0, y, z, [0.06, 0.06, 0.014], mark); }
        s.tube([[0, 0.342, -0.515], [0, 0.37, -0.57]], [0.05, 0.05], mark);
        CAT_RIG.legs.forEach(({ bone }, i) => { const [x, , z] = CAT_RIG.joints[bone].at; for (const y of i > 1 ? [0.2, 0.15] : [0.17, 0.12]) s.ball(x * 1.5, y, z, [0.05, 0.01, 0.09], mark); });
      }
      if (pale) { s.ball(0, 0.4, 0.33, [0.085, 0.075, 0.07], mark); s.tube([[0, 0.29, -0.36], [0, 0.36, -0.56]], [0.05, 0.07], mark); [1, -1].forEach((k) => s.ball(k * 0.1, 0.56, 0.18, [0.05, 0.055, 0.03], mark)); CAT_RIG.legs.forEach(({ bone }) => { const [x, , z] = CAT_RIG.joints[bone].at; s.ball(x, 0.02, z, [0.06, 0.07, 0.09], mark); }); }
    });
  }, [
    { count: 900, long: 0.036, wide: 0.012, lift: 0.22, where: (_x, y, z) => (z > 0.27 || y < 0.07 ? 0 : z < -0.24 ? 0.75 : y > 0.5 ? 0 : 0.45) },
    // Cheeks, chest and the end of the tail are fluffier.
    { count: 700, long: 0.062, wide: 0.016, lift: 0.35, where: (x, y, z) => (y > 0.34 && y < 0.42 && Math.abs(x) > 0.1 && z < 0.27 ? 1 : y < 0.3 && y > 0.17 && z > 0.15 ? 0.8 : 0), way: (x, y) => (y > 0.33 ? [Math.sign(x), -0.7, -0.5] : [0, -1, 0.15]) },
  ]);
  if (!pale) s.bone(Q.neck, () => s.at(0, 0.312, 0.158, () => { s.lathe(0, 0, 0, [[0.074, -0.013], [0.082, 0], [0.074, 0.013]], accent(), { seg: 18, smooth: true }); if (s.mid) s.ball(0, -0.016, 0.084, 0.016, { c: C.gold, shine: 0.8 }, { seg: 9 }); }, { rx: 0.6 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.396, 0.317, [0.0135, 0.0095, 0.008], { c: 0xd9797f, shine: 0.2 }, { seg: 9 });
    if (s.fine) {
      s.both(() => { for (const k of [-1, 0, 1]) s.tube([[0.046, 0.374 + k * 0.007, 0.308], [0.1, 0.374 + k * 0.016, 0.305], [0.158, 0.366 + k * 0.03, 0.275]], [0.0017, 0.0014, 0.0007], C.white, { seg: 4, smooth: 5 }); });
      // The corners of its smile.
      s.both(() => s.tube([[0, 0.366, 0.3235], [0.012, 0.357, 0.323], [0.03, 0.357, 0.319], [0.043, 0.366, 0.309]], 0.0019, 0x6b4038, { seg: 5, smooth: 6 }));
    }
  });
  gaze(s, 0.062, 0.428, 0.293, 0.032, 0.42, { iris, slit: true, lid: coat, tilt: -0.1 });
}

/** 0 has hanging ears and a plumed tail, 1 has upright ears and a curled tail, 2 is shaggy. */
export function dog(s: Pelt, v: number) {
  const pointed = v === 1, shaggy = v === 2;
  s.melt(0.038, 0.0168, () => {
    s.bone(between(Q.body, Q.chest, -0.1, 0.08), () => {
      s.tube([[0, 0.38, -0.22], [0, 0.375, -0.09], [0, 0.368, 0.06], [0, 0.39, 0.17]], [0.108, 0.108, 0.13, 0.13], coat, { smooth: 8 });
      s.ball(0, 0.352, 0.2, [0.1, 0.115, 0.085], coat);
    });
    s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 0.45) / 0.1))], () => s.tube([[0, 0.4, 0.16], [0, 0.57, 0.26]], [0.105, 0.092], coat));
    s.bone(Q.head, () => {
      s.ball(0, 0.668, 0.272, [0.158, 0.135, 0.135], coat, { pow: 2.3 });
      // Brows over the eyes, a long nose, and lips that hang.
      s.both(() => { s.ball(0.07, 0.742, 0.362, [0.045, 0.026, 0.034], coat); s.ball(0.042, 0.594, 0.435, [0.052, pointed ? 0.04 : 0.056, 0.078], coat); s.ball(0.1, 0.62, 0.32, [0.065, 0.07, 0.075], coat); });
      s.ball(0, 0.628, 0.44, [0.056, 0.05, 0.09], coat, { pow: 2.4 });
    });
    if (pointed) [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.tube([[k * 0.098, 0.735, 0.262], [k * 0.118, 0.8, 0.258], [k * 0.128, 0.875, 0.25]], [0.056, 0.042, 0.012], coat)));
    else [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.tube([[k * 0.118, 0.76, 0.262], [k * 0.172, 0.7, 0.275], [k * 0.186, 0.6, 0.285]], [0.034, 0.05, 0.046], primary(0.7), { smooth: 6 })));
    s.bone(between(Q.tip, Q.tail, -0.41, -0.35), () => {
      if (pointed) s.tube([[0, 0.41, -0.25], [0, 0.51, -0.36], [0, 0.61, -0.36], [0, 0.63, -0.27], [0, 0.57, -0.23]], [0.05, 0.062, 0.066, 0.058, 0.03], coat, { smooth: 9 });
      else s.tube([[0, 0.41, -0.25], [0, 0.47, -0.36], [0, 0.57, -0.46], [0, 0.67, -0.5]], [0.04, 0.05, 0.054, 0.026], coat, { smooth: 7 });
    });
    clayLegs(s, DOG_RIG, { top: 0.064, knee: 0.043, foot: 0.035, paw: 0.047, thigh: 0.105, paint: coat, sock: pointed ? mark : undefined, high: 0.13 });
    s.patch(() => {
      s.ball(0, 0.585, 0.5, [0.12, 0.085, 0.13], mark);
      s.ball(0, 0.33, 0.27, [0.1, 0.17, 0.12], mark);
      if (pointed) { s.both(() => { s.ball(0.13, 0.6, 0.36, [0.075, 0.075, 0.1], mark); s.ball(0.07, 0.752, 0.4, [0.03, 0.02, 0.04], mark); }); s.tube([[0, 0.65, -0.24], [0, 0.55, -0.2]], [0.045, 0.06], mark); s.ball(0, 0.24, 0, [0.1, 0.05, 0.3], mark); }
      if (v === 0) { s.ball(0.085, 0.71, 0.39, [0.07, 0.08, 0.09], mark); s.tube([[0, 0.66, -0.49], [0, 0.72, -0.52]], [0.06, 0.07], mark); }
      if (shaggy) { s.ball(0.1, 0.42, -0.1, [0.1, 0.13, 0.12], mark); s.ball(-0.1, 0.45, 0.08, [0.09, 0.12, 0.1], mark); s.ball(0, 0.46, -0.24, [0.12, 0.1, 0.07], mark); s.ball(0.12, 0.78, 0.25, [0.12, 0.11, 0.2], mark); }
      if (pointed && s.mid) s.of(TILE.skin, () => [1, -1].forEach((k) => s.ball(k * 0.122, 0.785, 0.315, [0.03, 0.065, 0.04], 0xe2a3a0)));
    });
  }, shaggy ? [
    { count: 1700, long: 0.115, wide: 0.03, lift: 0.3, tips: 0.2, where: (_x, y, z) => (z > 0.4 && y > 0.52 ? 0 : y < 0.1 ? 0 : 1), way: (x, y, z) => (y > 0.7 ? [x * 5, -0.4, z > 0.3 ? 0.9 : -0.6] : y > 0.5 ? [x * 4, -1, -0.2] : [x * 3, -0.9, -0.7]) },
    { count: 500, long: 0.075, wide: 0.022, lift: 0.3, where: (_x, y, z) => (z > 0.38 && y < 0.6 && y > 0.5 ? 1 : 0), way: () => [0, -1, 0.1] },
  ] : [
    { count: 1300, long: 0.05, wide: 0.018, lift: 0.26, where: (_x, y, z) => (z > 0.36 && y > 0.5 ? 0 : y < 0.12 || y > 0.78 ? 0 : 0.6) },
    { count: 1100, long: pointed ? 0.075 : 0.1, wide: 0.024, lift: 0.32, where: (x, y, z) => (z < -0.3 ? 1 : z > 0.16 && y < 0.5 && y > 0.25 ? 0.75 : pointed && y > 0.55 && y < 0.68 && Math.abs(x) > 0.12 ? 0.8 : 0), way: (x, y, z) => (z < -0.3 ? (pointed ? [0, 1, 0.4] : [0, -0.2, -1]) : y > 0.52 ? [Math.sign(x), -0.6, -0.8] : [0, -1, 0.1]) },
  ]);
  s.bone(Q.neck, () => s.at(0, 0.487, 0.217, () => { s.lathe(0, 0, 0, [[0.108, -0.02], [0.119, 0], [0.108, 0.02]], accent(), { seg: 20, smooth: true }); if (s.mid) s.ball(0, -0.03, 0.12, [0.024, 0.027, 0.009], { c: C.gold, shine: 0.8 }, { seg: 11 }); }, { rx: 0.58 }));
  s.bone(Q.head, () => s.ball(0, 0.655, 0.523, [0.036, 0.026, 0.024], { c: INK, shine: 0.5 }, { seg: 12, pow: 2.4 }));
  s.bone(Q.jaw, () => {
    s.ball(0, 0.55, 0.415, [0.05, 0.024, 0.075], mark, { seg: 12 });
    if (s.mid) s.at(0.004, 0.556, 0.482, () => s.ball(0, 0, 0, [0.028, 0.009, 0.05], { c: 0xe57f8a, shine: 0.25 }, { seg: 10 }), { rx: 0.45 });
  });
  gaze(s, 0.066, 0.692, 0.402, 0.033, 0.34, { iris: { c: 0x6b3f22, shine: 0.3 }, lid: shaggy || v === 0 ? coat : primary(0.8), tilt: -0.3 });
}

// ---- birds ---------------------------------------------------------------------------------

interface Spread { root: V3; length: number; chord: number; paint: Paint; end: Paint }

/** One feather: flat, round at the end and a little hollow, from `at` along `way` (seen from above: out and back). */
function feather(s: Pelt, at: V3, out: number, back: number, long: number, wide: number, paint: Paint) {
  s.at(at[0], at[1], at[2], () => s.ball(0, 0, -long * 0.5, [wide * 0.5, 0.0035 + wide * 0.03, long * 0.5], paint, { seg: 8, bend: (x, y, z) => [x * (1 - z / long * 0.5), y - Math.abs(x) * 0.12, z] }), { ry: Math.atan2(-out, back) });
}

/** Spread wings for flying. They are shrunk to nothing on the ground. */
export function wings(s: Pelt, rig: Rig, o: Spread) {
  const elbow = rig.joints[F.tipL].at[0], mid = (elbow - o.root[0]) / o.length;
  for (const k of [1, -1]) {
    const inner = k > 0 ? F.wingL : F.wingR, outer = k > 0 ? F.tipL : F.tipR;
    const skin = (x: number) => [inner, outer, Math.abs(x) > elbow - 0.005 ? 1 : 0] as const, chord = (t: number) => o.chord * (1 - t ** 3 * 0.6);
    // The arm and its short feathers, then two rows of long ones along the back edge, which fan out at the tip.
    for (const [from, to] of [[0, mid], [mid, 0.86]]) s.bone(skin, () => s.cloth(5, 3, (u, v) => {
      const t = from + (to - from) * u;
      return [k * (o.root[0] + t * o.length), o.root[1] + 0.004 + Math.sin(Math.min(1, v * 1.2) * Math.PI) * 0.011 * (1 - t * 0.7), o.root[2] + (0.3 - v * 0.62) * chord(t) - t * t * o.chord * 0.3];
    }, o.paint));
    const n = s.lod === 0 ? 13 : s.mid ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const t = 0.04 + (i / (n - 1)) * 0.88, tip = Math.max(0, (t - 0.55) / 0.37), x = k * (o.root[0] + t * o.length), long = chord(t) * (0.72 + tip * 0.75), z = o.root[2] - 0.16 * chord(t) - t * t * o.chord * 0.3;
      s.bone(() => [Math.abs(x) > elbow ? outer : inner, 0, 0], () => feather(s, [x, o.root[1] - 0.002 - (i % 2) * 0.002, z], k * tip * 1.5, 1, long, (o.length / n) * 1.9, t > 0.62 ? o.end : o.paint));
    }
  }
}

export function birdLegs(s: Pelt, rig: Rig, r: number, toe: number, paint: Paint, webbed = false) {
  for (const { bone } of rig.legs) {
    const at = (k: number) => rig.joints[bone + k].at, [x, y, z] = at(2);
    s.bone(bone, () => s.tube([at(0), at(1)], [r * 1.9, r], paint, { seg: 7 }));
    s.bone(bone + 1, () => s.tube([at(1), at(2)], r, paint, { seg: 6 }));
    s.bone(bone + 2, () => {
      if (webbed) s.at(x, y - 0.006, z, () => s.slab(0, 0, 0, [[-0.25 * toe, -0.2 * toe], [0.25 * toe, -0.2 * toe], [0.7 * toe, toe], [0, 1.15 * toe], [-0.7 * toe, toe]], 0.012, paint, { bevel: 0.003 }), { rx: Math.PI / 2 });
      else for (const a of s.mid ? [-0.55, 0, 0.55, Math.PI] : [0]) s.tube([[x, y - 0.005, z], [x + Math.sin(a) * toe, y - 0.008, z + Math.cos(a) * toe * (a > 1 ? 0.5 : 1)]], [r * 0.95, r * 0.6], paint, { seg: 5 });
    });
  }
}

/** Folded wings: a shoulder of small feathers, and long ones that lie over each other towards the tail. `r` is its half width, height and length. */
export const folded = (s: Pelt, at: V3, r: V3, paint: Paint, tilt = 0.12, o: { ends?: Paint; bars?: Paint; more?: () => void } | (() => void) = {}) => {
  const { ends, bars, more } = typeof o === 'function' ? { more: o, ends: undefined, bars: undefined } : o;
  for (const k of [1, -1]) s.bone(k > 0 ? F.foldL : F.foldR, () => s.at(k * at[0], at[1], at[2], () => {
    s.ball(0, 0, r[2] * 0.12, [r[0], r[1], r[2] * 0.86], paint, { seg: 14, bend: (x, y, z) => [x, y * (1 - Math.max(0, -z) / r[2] * 0.5) - Math.max(0, -z) * 0.18, z] });
    more?.();
    if (!s.mid) return;
    const n = s.fine ? 6 : 3;
    for (let i = 0; i < n; i++) { const q = i / (n - 1); s.at(k * r[0] * (0.62 - q * 0.3), r[1] * (0.5 - q * 0.95), -r[2] * 0.15, () => s.ball(0, 0, -r[2] * 0.42, [r[0] * 0.22, r[1] * 0.24, r[2] * (0.62 - q * 0.17)], q < 0.55 && ends ? ends : paint, { seg: 9 }), { rx: -0.16 + q * 0.12, ry: k * 0.1 }); }
    if (bars) for (const z of [-0.12, -0.42]) s.ball(k * r[0] * 0.25, -r[1] * 0.1, r[2] * z, [r[0] * 0.95, r[1] * 0.74, r[2] * 0.075], bars, { seg: 9 });
  }, { rx: tilt, ry: -k * 0.12 }));
};
export const neckTo = (a: number, b: number) => (_x: number, y: number) => [F.neck, F.head, Math.min(1, Math.max(0, (y - a) / (b - a)))] as const;

export const HEN_RIG = bird({ body: [0, 0.23, 0], neck: [0, 0.29, 0.09], head: [0, 0.4, 0.14], wing: [0.1, 0.27, 0.05], tip: [0.24, 0.27, 0.03], tail: [0, 0.3, -0.13], eyes: [0, 0.44, 0.18], hip: [0.055, 0.15, 0], knee: 0.085, ankle: 0.015, fold: [0.12, 0.25, 0] });
export function hen(s: Pelt) {
  s.melt(0.05, 0.0125, () => {
    s.bone(F.body, () => {
      // Broad and low, with a big soft behind.
      s.ball(0, 0.235, 0.0, [0.128, 0.115, 0.15], coat); s.ball(0, 0.245, 0.085, [0.1, 0.105, 0.085], coat);
      s.tube([[0, 0.255, -0.06], [0, 0.31, -0.16]], [0.105, 0.05], coat);
      s.both(() => s.ball(0.05, 0.17, -0.005, [0.056, 0.062, 0.072], coat));
    });
    s.bone(neckTo(0.32, 0.41), () => s.tube([[0, 0.27, 0.08], [0, 0.35, 0.118], [0, 0.43, 0.14]], [0.085, 0.058, 0.05], coat));
    s.bone(F.head, () => s.ball(0, 0.44, 0.145, [0.06, 0.06, 0.064], coat));
    s.patch(() => s.at(0, 0.36, 0.12, () => s.ball(0, 0, 0, [0.12, 0.035, 0.12], mark), { rx: 0.35 }));
  }, plumage(0.044, 850, 0.15, 0.38, (_x, y, z) => (y > 0.28 && y < 0.4 && z > 0.03 ? 0.9 : z < -0.08 ? 0.8 : 0)), [[0.052, 0.45, 0.18], 0.034]);
  // Its tail stands up like a fan.
  s.bone(F.tail, () => { for (const [a, l, z] of s.mid ? [[-0.75, 0.1, 0], [-0.42, 0.13, 0.008], [-0.14, 0.15, 0.016], [0.14, 0.15, 0.016], [0.42, 0.13, 0.008], [0.75, 0.1, 0]] : [[-0.4, 0.12, 0], [0, 0.15, 0], [0.4, 0.12, 0]]) s.at(0, 0.295, -0.13, () => s.ball(0, l * 0.62, -z, [0.034, l * 0.66, 0.012], mark, { seg: 10, bend: (x, y, q) => [x * (1 + y * 4), y, q - y * y * 3] }), { rx: -0.6, rz: a }); });
  s.bone(F.head, () => {
    // A wobbly comb, a sharp beak and two wattles.
    for (const [y, z, r] of [[0.5, 0.186, 0.018], [0.518, 0.16, 0.025], [0.518, 0.128, 0.026], [0.5, 0.1, 0.02]]) s.ball(0, y, z, [0.011, r * 1.4, r * 0.86], { c: C.red, shine: 0.15 }, { seg: 10 });
    s.tube([[0, 0.436, 0.192], [0, 0.434, 0.222], [0, 0.42, 0.246]], [0.022, 0.016, 0.003], C.orange, { seg: 9, smooth: 5 });
    s.tube([[0, 0.42, 0.195], [0, 0.413, 0.228]], [0.014, 0.004], darker(C.orange, 0.18), { seg: 8 });
    s.both(() => { s.ball(0.013, 0.388, 0.202, [0.013, 0.028, 0.012], { c: C.red, shine: 0.15 }, { seg: 9 }); s.ball(0.05, 0.436, 0.172, [0.016, 0.026, 0.024], C.red, { seg: 9 }); });
  });
  bead(s, 0.052, 0.458, 0.18, 0.0165, 0.8, 0xf2b44a, primary(0.9));
  folded(s, [0.115, 0.25, -0.01], [0.03, 0.078, 0.125], mark);
  wings(s, HEN_RIG, { root: [0.09, 0.27, 0.05], length: 0.27, chord: 0.17, paint: coat, end: mark });
  birdLegs(s, HEN_RIG, 0.0105, 0.06, C.orange);
}

export const CHICK_RIG = bird({ body: [0, 0.08, 0], neck: [0, 0.1, 0.02], head: [0, 0.12, 0.03], wing: [0.045, 0.09, 0.01], tip: [0.07, 0.09, 0.01], tail: [0, 0.09, -0.05], eyes: [0, 0.145, 0.07], hip: [0.024, 0.05, 0], knee: 0.03, ankle: 0.008, fold: [0.055, 0.085, 0] });
/** A chick, or a duckling with a flat bill. */
export function chick(s: Pelt, v: number) {
  s.melt(0.02, 0.0052, () => {
    s.bone(F.body, () => { s.ball(0, 0.08, -0.005, [0.057, 0.052, 0.062], coat); s.ball(0, 0.098, -0.062, [0.017, 0.017, 0.02], coat); });
    s.bone(F.head, () => { s.ball(0, 0.144, 0.032, [0.049, 0.045, 0.046], coat); s.both(() => s.ball(0.028, 0.13, 0.05, [0.02, 0.018, 0.02], coat)); });
    if (v === 1) s.patch(() => { s.ball(0, 0.185, 0.015, [0.034, 0.035, 0.045], mark); s.both(() => s.ball(0.05, 0.15, 0.03, [0.03, 0.006, 0.05], mark)); s.ball(0, 0.12, -0.06, [0.05, 0.035, 0.05], mark); });
  }, [{ count: 1100, long: 0.019, wide: 0.005, lift: 0.6, tips: 0.22, where: (x, y, z) => (y < 0.045 || (z > 0.06 && y > 0.115 && Math.abs(x) < 0.04) ? 0 : 0.8), way: (x, y, z) => [x * 6, y > 0.16 ? 0.4 : -0.7, z > 0.03 ? 0.2 : -1] }]);
  s.bone(F.head, () => {
    if (v === 1) { s.ball(0, 0.132, 0.086, [0.02, 0.007, 0.023], C.orange, { seg: 11 }); s.ball(0, 0.127, 0.082, [0.017, 0.005, 0.019], darker(C.orange, 0.18), { seg: 9 }); }
    else s.tube([[0, 0.138, 0.072], [0, 0.135, 0.09], [0, 0.129, 0.1]], [0.0115, 0.008, 0.0015], C.orange, { seg: 8 });
    // A few hairs that won't lie down.
    if (s.fine) for (const k of [-1, 0, 1]) s.tube([[k * 0.004, 0.184, 0.03], [k * 0.01, 0.2, 0.026], [k * 0.017, 0.209, 0.016]], [0.003, 0.002, 0.0006], primary(1.1), { seg: 4 });
  });
  bead(s, 0.031, 0.152, 0.064, 0.0105, 0.6, coat);
  folded(s, [0.053, 0.083, -0.008], [0.011, 0.024, 0.034], primary(0.92));
  birdLegs(s, CHICK_RIG, 0.0052, 0.024, C.orange, v === 1);
}

export const DUCK_RIG = bird({ body: [0, 0.18, 0], neck: [0, 0.23, 0.13], head: [0, 0.36, 0.17], wing: [0.095, 0.23, 0.05], tip: [0.26, 0.23, 0.03], tail: [0, 0.22, -0.19], eyes: [0, 0.4, 0.21], hip: [0.055, 0.11, 0], knee: 0.065, ankle: 0.014, fold: [0.115, 0.21, 0] });
/** 0 is a mallard drake, 1 is a plain duck. */
export function duck(s: Pelt, v: number) {
  const drake = v === 0, head: Paint = drake ? { c: 0x2b7a54, shine: 0.45 } : coat;
  s.melt(0.045, 0.012, () => {
    s.bone(F.body, () => {
      s.ball(0, 0.178, 0.0, [0.126, 0.1, 0.17], coat); s.ball(0, 0.185, 0.1, [0.1, 0.095, 0.09], coat);
      s.tube([[0, 0.19, -0.1], [0, 0.245, -0.225]], [0.09, 0.026], coat);
    });
    s.bone(neckTo(0.27, 0.36), () => s.tube([[0, 0.2, 0.12], [0, 0.29, 0.15], [0, 0.39, 0.165]], [0.075, 0.046, 0.05], coat, { smooth: 6 }));
    s.bone(F.head, () => { s.ball(0, 0.402, 0.176, [0.066, 0.064, 0.074], coat); s.both(() => s.ball(0.034, 0.385, 0.2, [0.034, 0.032, 0.036], coat)); });
    s.patch(() => {
      if (drake) { s.ball(0, 0.2, 0.17, [0.16, 0.13, 0.115], 0x7a4a36); s.ball(0, 0.4, 0.17, [0.13, 0.13, 0.15], head); s.at(0, 0.277, 0.15, () => s.ball(0, 0, 0, [0.1, 0.013, 0.1], C.white), { rx: 0.35 }); s.ball(0, 0.25, -0.22, [0.07, 0.06, 0.06], 0x2c2a30); }
      else { s.ball(0, 0.43, 0.15, [0.045, 0.06, 0.12], mark); s.both(() => s.ball(0.07, 0.402, 0.2, [0.04, 0.007, 0.08], mark)); }
    });
  }, plumage(0.042, 850, 0.09, 0.25, (_x, _y, z) => (z < -0.12 ? 0.7 : 0)), [[0.052, 0.418, 0.215], 0.034]);
  if (drake && s.mid) s.bone(F.tail, () => { for (const k of [-1, 1]) s.tube([[k * 0.012, 0.25, -0.2], [k * 0.016, 0.29, -0.23], [k * 0.018, 0.3, -0.2], [k * 0.018, 0.28, -0.195]], [0.012, 0.01, 0.008, 0.002], 0x2c2a30, { seg: 6, smooth: 6 }); });
  s.bone(F.head, () => {
    // A bill like a spoon, that always seems to smile.
    const bill = drake ? C.yellow : C.orange;
    s.ball(0, 0.39, 0.272, [0.039, 0.013, 0.06], bill, { seg: 14, bend: (x, y, z) => [x * (1 + z * 3), y + Math.max(0, -z) * 0.35 + Math.max(0, z) ** 2 * 5, z] });
    s.ball(0, 0.378, 0.264, [0.034, 0.009, 0.048], darker(C.orange, 0.2), { seg: 11, bend: (x, y, z) => [x * (1 + z * 3), y + z * z * 5, z] });
    if (s.fine) s.both(() => s.ball(0.012, 0.404, 0.262, [0.004, 0.003, 0.007], INK, { seg: 6 }));
  });
  bead(s, 0.052, 0.418, 0.215, 0.0165, 0.8, drake ? 0x1d5239 : 0xe9d8b8, head);
  folded(s, [0.112, 0.212, -0.02], [0.03, 0.066, 0.165], mark, 0.1, { ends: secondary(0.72), bars: undefined });
  if (drake && s.mid) for (const k of [1, -1]) s.bone(k > 0 ? F.foldL : F.foldR, () => s.ball(k * 0.127, 0.187, -0.085, [0.02, 0.02, 0.045], { c: C.blue, shine: 0.45 }, { seg: 10 }));
  wings(s, DUCK_RIG, { root: [0.09, 0.23, 0.06], length: 0.38, chord: 0.17, paint: mark, end: secondary(0.7) });
  birdLegs(s, DUCK_RIG, 0.0125, 0.06, C.orange, true);
}

export const PIGEON_RIG = bird({ body: [0, 0.13, 0], neck: [0, 0.16, 0.07], head: [0, 0.225, 0.1], wing: [0.055, 0.165, 0.03], tip: [0.16, 0.165, 0.02], tail: [0, 0.13, -0.11], eyes: [0, 0.25, 0.125], hip: [0.032, 0.08, 0], knee: 0.045, ankle: 0.01, fold: [0.066, 0.145, 0] });
export function pigeon(s: Pelt) {
  s.melt(0.028, 0.0075, () => {
    s.bone(F.body, () => { s.ball(0, 0.132, 0.005, [0.071, 0.064, 0.098], coat); s.ball(0, 0.14, 0.055, [0.058, 0.062, 0.056], coat); s.tube([[0, 0.13, -0.05], [0, 0.113, -0.13]], [0.05, 0.022], coat); });
    s.bone(neckTo(0.17, 0.225), () => s.tube([[0, 0.15, 0.06], [0, 0.19, 0.085], [0, 0.24, 0.1]], [0.05, 0.036, 0.032], coat));
    s.bone(F.head, () => s.ball(0, 0.248, 0.104, [0.037, 0.036, 0.041], coat));
    s.patch(() => {
      // A neck that shines green and purple.
      s.ball(0, 0.185, 0.08, [0.08, 0.034, 0.08], { c: 0x4d9a80, shine: 0.55 }); s.ball(0, 0.153, 0.085, [0.09, 0.024, 0.07], { c: 0x9168ad, shine: 0.5 }); s.ball(0, 0.26, 0.1, [0.08, 0.05, 0.08], primary(0.78));
    });
  }, plumage(0.024, 620, 0.085, 0.2, () => 0), [[0.032, 0.255, 0.122], 0.024]);
  s.bone(F.tail, () => { for (const k of s.mid ? [-2, -1, 0, 1, 2] : [0]) s.at(k * 0.009, 0.113 - Math.abs(k) * 0.002, -0.12, () => { s.ball(0, 0, -0.045, [0.016, 0.004, 0.055], coat, { seg: 8 }); s.ball(0, 0.0005, -0.083, [0.0165, 0.0042, 0.02], primary(0.42), { seg: 8 }); }, { rx: 0.12, ry: k * 0.09 }); });
  s.bone(F.head, () => {
    s.tube([[0, 0.244, 0.136], [0, 0.243, 0.158], [0, 0.234, 0.172]], [0.0095, 0.0065, 0.0015], 0x4a4652, { seg: 8, smooth: 5 });
    if (s.mid) s.both(() => s.ball(0.005, 0.251, 0.145, [0.0075, 0.006, 0.0095], C.white, { seg: 8 }));
  });
  // Eyes as if it had just remembered something.
  s.bone(F.eyes, () => s.both(() => s.at(0.032, 0.255, 0.122, () => { s.ball(0, 0, 0, [0.0128, 0.0135, 0.006], 0xe9dcc8, { seg: 11 }); s.ball(0, 0, 0.0022, [0.0105, 0.0112, 0.0058], { c: C.orange, shine: 0.3 }, { seg: 11 }); s.ball(0, 0, 0.0052, [0.0052, 0.0056, 0.004], INK, { seg: 9 }); if (s.fine) s.ball(-0.003, 0.004, 0.0078, 0.0018, C.white, { seg: 5 }); }, { ry: 0.95 })));
  folded(s, [0.064, 0.147, -0.022], [0.017, 0.041, 0.105], primary(1.14), 0.2, { ends: primary(0.6), bars: primary(0.38) });
  wings(s, PIGEON_RIG, { root: [0.05, 0.165, 0.035], length: 0.27, chord: 0.12, paint: primary(1.1), end: primary(0.45) });
  birdLegs(s, PIGEON_RIG, 0.007, 0.034, 0xd9686a);
}

export const GULL_RIG = bird({ body: [0, 0.2, 0], neck: [0, 0.24, 0.1], head: [0, 0.32, 0.15], wing: [0.07, 0.24, 0.05], tip: [0.3, 0.24, 0.05], tail: [0, 0.2, -0.17], eyes: [0, 0.355, 0.18], hip: [0.045, 0.13, 0], knee: 0.075, ankle: 0.013, fold: [0.088, 0.215, 0] });
export function gull(s: Pelt) {
  s.melt(0.04, 0.0105, () => {
    s.bone(F.body, () => { s.ball(0, 0.198, 0.005, [0.092, 0.083, 0.15], C.white); s.ball(0, 0.21, 0.08, [0.077, 0.08, 0.075], C.white); s.tube([[0, 0.195, -0.08], [0, 0.178, -0.19]], [0.065, 0.026], C.white); });
    s.bone(neckTo(0.26, 0.33), () => s.tube([[0, 0.22, 0.09], [0, 0.29, 0.128], [0, 0.35, 0.15]], [0.068, 0.047, 0.044], C.white));
    s.bone(F.head, () => { s.ball(0, 0.358, 0.156, [0.056, 0.053, 0.062], C.white); s.ball(0, 0.35, 0.2, [0.03, 0.03, 0.03], C.white); });
  }, plumage(0.036, 560, 0.12, 0.27), [[0.044, 0.372, 0.186], 0.03]);
  s.bone(F.tail, () => { for (const k of s.mid ? [-2, -1, 0, 1, 2] : [0]) s.at(k * 0.013, 0.178, -0.18, () => s.of(TILE.feather, () => s.ball(0, 0, -0.045, [0.022, 0.005, 0.07], C.white, { seg: 8 })), { rx: 0.06, ry: k * 0.1 }); });
  s.bone(F.head, () => {
    // A long beak with a hook, a red spot, and a view on everybody's chips.
    s.tube([[0, 0.35, 0.206], [0, 0.35, 0.25], [0, 0.344, 0.276], [0, 0.33, 0.283]], [0.017, 0.0125, 0.009, 0.002], C.yellow, { seg: 10, smooth: 8 });
    s.tube([[0, 0.337, 0.205], [0, 0.334, 0.258]], [0.012, 0.005], darker(C.yellow, 0.12), { seg: 8 });
    if (s.mid) s.ball(0, 0.331, 0.252, [0.0085, 0.006, 0.009], C.red, { seg: 7 });
  });
  bead(s, 0.044, 0.372, 0.186, 0.014, 0.8, 0xe8c64a, 0xdedbd2);
  folded(s, [0.086, 0.216, -0.03], [0.022, 0.054, 0.16], coat, 0.12, { ends: INK });
  wings(s, GULL_RIG, { root: [0.065, 0.24, 0.06], length: 0.56, chord: 0.17, paint: coat, end: INK });
  birdLegs(s, GULL_RIG, 0.009, 0.05, C.yellow, true);
}
