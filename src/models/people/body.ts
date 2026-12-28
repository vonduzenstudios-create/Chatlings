import { C, hair, skin, Slot, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { B, HEAD_Y } from './rig';

/** Shape of the head. Hair and hats are fitted to this. */
export const HEAD: V3 = [0.262, 0.28, 0.248];
const POW = 2.35;

/** A point on the head: `turn` goes round from the face (0) to its left (+), `down` from the crown (0) to the chin (pi). */
export function headPoint(turn: number, down: number, k = 1): V3 {
  const dx = Math.sin(down) * Math.sin(turn), dy = Math.cos(down), dz = Math.sin(down) * Math.cos(turn);
  const f = k / (Math.abs(dx) ** POW + Math.abs(dy) ** POW + Math.abs(dz) ** POW) ** (1 / POW);
  const [x, y, z] = jaw(dx * f * HEAD[0], dy * f * HEAD[1], dz * f * HEAD[2]);
  return [x, HEAD_Y + y, z];
}
function jaw(x: number, y: number, z: number): V3 {
  const t = Math.max(0, -y / HEAD[1]);
  return [x * (1 - t * t * 0.16), y, z * (1 - t * t * 0.1) + t * 0.012];
}
/** How far forward the face is at (x, y). y is measured from the ground. */
export function faceZ(x: number, y: number): number {
  const ny = Math.abs((y - HEAD_Y) / HEAD[1]);
  const t = Math.max(0, -(y - HEAD_Y) / HEAD[1]);
  const nx = Math.abs(x / (HEAD[0] * (1 - t * t * 0.16)));
  return HEAD[2] * Math.max(0.02, 1 - nx ** POW - ny ** POW) ** (1 / POW) * (1 - t * t * 0.1) + t * 0.012;
}

const HANDS = [[B.handL, 1], [B.handR, -1]] as const;

/** Head, neck and hands. `shape` counts through FACES. */
export function head(s: Sculpt, shape: number, withHands = true) {
  s.bone(B.head, () => {
    const wide = [1, 0.95, 1.05][shape], long = [1, 1.03, 0.98][shape];
    s.ball(0, HEAD_Y, 0, HEAD, skin(), { pow: POW, seg: 20, shade: [0.9, 1.02], bend: (x, y, z) => { const q = jaw(x, y, z); return y < 0 ? [q[0] * (1 + (wide - 1) * (-y / HEAD[1])), q[1] * long, q[2]] : q; } });
    s.cyl(0, 1.0, 0, 0.082, 0.085, 0.14, skin(0.88), { seg: 10, open: true });
    if (s.mid) {
      for (const x of [-1, 1]) {
        s.ball(x * 0.258, 1.345, -0.01, [0.036, 0.056, 0.042], skin(0.95), { seg: 8 });
        if (s.fine) s.ball(x * 0.276, 1.345, 0.006, [0.022, 0.034, 0.026], skin(0.78), { seg: 7 });
      }
      const n = [[0.029, 0.025], [0.026, 0.032], [0.037, 0.03]][shape];
      s.ball(0, 1.318, faceZ(0, 1.318) + 0.006, [n[0], n[1], 0.034], skin(0.93), { seg: 9 });
    }
    if (s.fine) for (const x of [-0.152, 0.152]) s.at(x, 1.286, faceZ(x, 1.286) - 0.0035, () => s.ball(0, 0, 0, [0.037, 0.025, 0.006], { c: 0xffd0c4, slot: Slot.skin }, { seg: 12 }), { ry: x * 4.6, rx: 0.12 });
  });
  if (withHands) hands(s, skin());
}

export function hands(s: Sculpt, paint: Paint, grow = 1) {
  for (const [bone, x] of HANDS) s.bone(bone, () => {
    s.ball(x * 0.246, 0.553, 0.004, [0.05 * grow, 0.066 * grow, 0.058 * grow], paint, { seg: 10, pow: 2.3 });
    if (s.fine) {
      s.at(x * 0.222, 0.565, 0.05, () => s.ball(0, 0, 0, [0.021 * grow, 0.036 * grow, 0.021 * grow], paint, { seg: 7 }), { rx: -0.5, rz: x * 0.35 });
      // Hints of fingers.
      for (let i = 0; i < 3; i++) s.ball(x * (0.268 + 0.004 * grow), 0.527, -0.03 + i * 0.032, [0.03 * grow, 0.03 * grow, 0.018 * grow], paint, { seg: 7 });
    }
  });
}

/** The far-away body: a few blocks in the colours of the clothes. Slots 6 to 8 hold the average colour of each garment. */
export function farBody(s: Sculpt) {
  const top = { c: 0xffffff, slot: 6 as never }, legs = { c: 0xffffff, slot: 7 as never }, crown = { c: 0xffffff, slot: 8 as never };
  s.bone(B.head, () => {
    s.lathe(0, HEAD_Y, 0, [[0, -0.27], [0.19, -0.24], [0.25, 0]], skin(), { seg: 18 });
    s.lathe(0, HEAD_Y, 0, [[0.262, 0], [0.24, 0.16], [0, 0.29]], crown, { seg: 18 });
    s.box(0, HEAD_Y - 0.03, -0.17, 0.42, 0.3, 0.2, crown, { centre: true });
  });
  s.bone(B.chest, () => s.box(0, 0.6, 0, 0.35, 0.46, 0.25, top, { taper: [0.9, 0.9] }));
  s.bone(B.armL, () => s.box(0.24, 0.55, 0, 0.11, 0.46, 0.12, top));
  s.bone(B.armR, () => s.box(-0.24, 0.55, 0, 0.11, 0.46, 0.12, top));
  s.bone(B.thighL, () => s.box(0.1, 0, 0, 0.16, 0.62, 0.17, legs));
  s.bone(B.thighR, () => s.box(-0.1, 0, 0, 0.16, 0.62, 0.17, legs));
}

// ---- faces ---------------------------------------------------------------------------------

const EYE_X = 0.098, EYE_Y = 1.37;
const INK = 0x26212b;

/** Eyes and brows, in the order of EYE_SHAPES. */
export const EYES: ((s: Sculpt) => void)[] = [
  (s) => { eyes(s, [0.031, 0.047]); brows(s, 0.014, 0.012, 0.055); },
  (s) => { eyes(s, [0.038, 0.043]); brows(s, 0.011, 0.02, 0.05); },
  (s) => { eyes(s, [0.027, 0.041], { lid: 0.42 }); brows(s, 0.015, 0.004, 0.055); },
  (s) => { eyes(s, [0.033, 0.05], { lashes: true }); brows(s, 0.009, 0.02, 0.045); },
  (s) => { eyes(s, [0.029, 0.034]); brows(s, 0.02, 0.006, 0.062); },
  (s) => { eyes(s, [0.038, 0.045], { lashes: true }); brows(s, 0.008, 0.022, 0.045); },
  (s) => { eyes(s, [0.029, 0.043], { lid: 0.42, lashes: true }); brows(s, 0.009, 0.012, 0.05); },
];

function eyes(s: Sculpt, [w, h]: V2, o: { lid?: number; lashes?: boolean } = {}) {
  s.bone(B.eyes, () => s.both(() => {
    const z = faceZ(EYE_X, EYE_Y);
    s.at(EYE_X, EYE_Y, z - 0.004, () => {
      s.ball(0, 0, 0, [w, h, 0.015], { c: INK, shine: 0.25 }, { seg: 12 });
      if (!s.fine) return;
      s.ball(-w * 0.28, h * 0.38, 0.0135, [w * 0.32, h * 0.26, 0.005], C.white, { seg: 7 });
      s.ball(w * 0.3, -h * 0.35, 0.0125, [w * 0.16, h * 0.13, 0.004], 0xb9b4c4, { seg: 6 });
      if (o.lid) s.ball(0, h * (1 - o.lid * 0.4), 0.004, [w * 1.18, h * o.lid * 1.05, 0.018], skin(0.94), { seg: 10 });
      if (o.lashes) for (const k of [0, 1]) s.tube([[w * 0.75, h * (0.55 - k * 0.32), 0.006], [w * 1.35, h * (0.95 - k * 0.42), 0.002]], [0.007, 0.003], INK, { seg: 5 });
    }, { ry: 0.36 });
  }));
}
function brows(s: Sculpt, thick: number, arch: number, len: number) {
  if (!s.mid) return;
  s.bone(B.brows, () => s.both(() => {
    const y = 1.452;
    const pts = [-1, 0, 1].map((k): V3 => {
      const x = EYE_X + 0.004 + (k * len) / 1.4, yy = y + (k === 0 ? arch : k > 0 ? -0.002 : 0);
      return [x, yy, faceZ(x, yy) + 0.004];
    });
    s.tube(pts, [thick * 0.85, thick, thick * 0.6], hair(0.8), { seg: 6, smooth: 5 });
  }));
}

const MOUTH_Y = 1.235;
const line = (s: Sculpt, pts: V2[], r = 0.0085) => s.tube(pts.map(([x, y]): V3 => [x, MOUTH_Y + y, faceZ(x, MOUTH_Y + y) + 0.002]), r, 0x6d2f33, { seg: 5, smooth: 8 });

export type Mood = 'calm' | 'happy' | 'joy' | 'sad' | 'angry' | 'gasp' | 'talk' | 'wail';

/** Mouths. The clip that is playing picks one. */
export const MOUTHS: Record<Mood, (s: Sculpt) => void> = {
  calm: (s) => mouth(s, () => line(s, [[-0.034, 0.002], [0, -0.006], [0.034, 0.002]])),
  happy: (s) => mouth(s, () => line(s, [[-0.056, 0.014], [-0.03, -0.009], [0, -0.016], [0.03, -0.009], [0.056, 0.014]], 0.0095)),
  joy: (s) => mouth(s, () => openMouth(s, 0.06, 0.05, true)),
  talk: (s) => mouth(s, () => openMouth(s, 0.036, 0.034, false)),
  sad: (s) => mouth(s, () => line(s, [[-0.045, -0.014], [0, 0.006], [0.045, -0.014]], 0.0095)),
  angry: (s) => mouth(s, () => {
    const z = faceZ(0, MOUTH_Y);
    s.ball(0, MOUTH_Y, z - 0.007, [0.056, 0.024, 0.013], 0x6d2f33, { seg: 10, pow: 3 });
    s.ball(0, MOUTH_Y, z - 0.003, [0.048, 0.016, 0.013], C.white, { seg: 10, pow: 3 });
    if (s.fine) for (const x of [-0.024, 0, 0.024]) s.box(x, MOUTH_Y, z + 0.0095, 0.003, 0.03, 0.002, 0x9a8f90, { centre: true });
  }),
  // Wide open and pulled down at the corners.
  wail: (s) => mouth(s, () => {
    const shape = (w: number, h: number, up: number, c: number, out: number) => s.cloth(10, 4, (u, v) => {
      const k = u * 2 - 1, x = k * w * (0.72 + 0.28 * v), top = up - k * k * 0.026, low = -0.036 - k * k * 0.004;
      const y = MOUTH_Y + top + (low * h - top) * v;
      return [x, y, faceZ(x, y) + out];
    }, c, { centre: [0, MOUTH_Y, 0] });
    shape(0.056, 1, 0.026, 0x5a2229, 0.004);
    if (s.fine) s.ball(0, MOUTH_Y - 0.026, faceZ(0, MOUTH_Y - 0.026) + 0.002, [0.027, 0.01, 0.006], 0xe0707a, { seg: 8 });
  }),
  gasp: (s) => mouth(s, () => s.ball(0, MOUTH_Y - 0.006, faceZ(0, MOUTH_Y) - 0.004, [0.026, 0.034, 0.011], 0x5a2229, { seg: 10 })),
};
const mouth = (s: Sculpt, fn: () => void) => { if (s.mid) s.bone(B.mouth, fn); };
function openMouth(s: Sculpt, w: number, h: number, teeth: boolean) {
  // A half moon that follows the curve of the face.
  const z = (x: number, y: number) => faceZ(x, y) + 0.004;
  s.cloth(10, 4, (u, v) => {
    const x = (u * 2 - 1) * w, drop = Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)) * h;
    const y = MOUTH_Y + 0.014 - v * drop;
    return [x, y, z(x, y)];
  }, 0x5a2229, { centre: [0, MOUTH_Y, 0] });
  if (!s.fine) return;
  if (teeth) s.cloth(8, 1, (u, v) => { const x = (u * 2 - 1) * w * 0.86, y = MOUTH_Y + 0.013 - v * 0.013; return [x, y, z(x, y) + 0.002]; }, C.white, { centre: [0, MOUTH_Y, 0] });
  s.ball(0, MOUTH_Y + 0.014 - h * 0.78, faceZ(0, MOUTH_Y - h * 0.6) + 0.001, [w * 0.5, h * 0.22, 0.006], 0xe0707a, { seg: 8 });
}

/** Cartoon tears for the sob clip: a stream down each cheek, and drops that fly off to the sides. */
export function tears(s: Sculpt) {
  const water = { c: 0x8fd8f7, shine: 0.7 };
  s.bone(B.head, () => s.both(() => {
    const cheek = (y: number, x: number, out: number): V3 => [x, y, faceZ(x, y) + out];
    s.tube([cheek(1.335, 0.108, 0.002), cheek(1.27, 0.118, 0.006), cheek(1.2, 0.112, 0.006), cheek(1.135, 0.096, 0.004)], [0.01, 0.016, 0.018, 0.021], water, { seg: 7, smooth: 6 });
    if (!s.mid) return;
    s.moving(Motion.bob, [0.2, 1.4, 0.2], () => {
      for (const [x, y, z, r] of [[0.2, 1.43, 0.3, 0.019], [0.265, 1.455, 0.32, 0.023], [0.33, 1.42, 0.32, 0.018], [0.37, 1.35, 0.31, 0.014]]) s.ball(x, y, z, [r, r * 1.25, r], water, { seg: 8 });
    });
  }));
}

/** Beards and moustaches, in the order of BEARD_STYLES. */
export const BEARDS: ((s: Sculpt) => void)[] = [
  () => {},
  // Full beard.
  (s) => s.bone(B.head, () => {
    s.cloth(16, 5, (u, v) => {
      const a = (u * 2 - 1) * 1.62, side = Math.abs(u * 2 - 1);
      const top = 1.86 - side ** 3 * 0.5;
      return headPoint(a, top + v * (2.75 - top), 1.03 + 0.1 * Math.sin(Math.min(1, v * 1.3) * Math.PI) * (1 - side * 0.5) + (v > 0.6 ? 0.05 * (1 - side) : 0));
    }, hair(0.95), { centre: [0, HEAD_Y, 0], shade: [0.8, 1.05] });
    moustache(s, 0.06, 0.02);
  }),
  (s) => s.bone(B.head, () => moustache(s, 0.085, 0.024, 0.02)),
  // Goatee.
  (s) => s.bone(B.head, () => { s.ball(0, 1.13, faceZ(0, 1.16) - 0.01, [0.05, 0.062, 0.035], hair(0.95), { seg: 9 }); moustache(s, 0.055, 0.014); }),
  // Mutton chops.
  (s) => s.bone(B.head, () => s.both(() => s.tube([headPoint(1.35, 1.5, 1.02), headPoint(1.15, 1.95, 1.02), headPoint(0.8, 2.2, 1.01)], [0.035, 0.05, 0.035], hair(0.95), { seg: 7, smooth: 6, flat: 0.7 }))),
];
function moustache(s: Sculpt, w: number, r: number, curl = 0) {
  if (!s.mid) return;
  s.both(() => s.tube([[0.004, 1.277, faceZ(0, 1.277) + 0.008], [w * 0.55, 1.27, faceZ(w * 0.55, 1.27) + 0.008], [w, 1.255 + curl, faceZ(w, 1.255) + 0.006]], [r, r * 0.95, r * 0.35], hair(0.9), { seg: 7, smooth: 5 }));
}

/** Glasses, in the order of GLASSES_STYLES. */
export const GLASSES: ((s: Sculpt) => void)[] = [
  () => {},
  (s) => glasses(s, 0.062, 0x2b2b33, 20),
  (s) => glasses(s, 0.068, C.red, 6),
];
function glasses(s: Sculpt, r: number, c: number, n: number) {
  if (!s.mid) return;
  s.bone(B.head, () => {
    s.both(() => {
      s.at(EYE_X, EYE_Y, faceZ(EYE_X, EYE_Y) + 0.022, () => s.tube(Array.from({ length: n }, (_, i): V3 => [Math.cos((i / n) * 6.2832) * r, Math.sin((i / n) * 6.2832) * r * 0.92, 0]), 0.008, c, { closed: true, seg: 5 }), { ry: 0.25 });
      s.tube([[EYE_X + r * 0.93, EYE_Y + 0.01, faceZ(EYE_X, EYE_Y) + 0.002], [0.24, EYE_Y + 0.012, 0.16], [0.272, EYE_Y + 0.008, 0.02]], 0.007, c, { seg: 5, smooth: 6 });
    });
    const z = faceZ(0, EYE_Y) + 0.022;
    s.tube([[-0.038, EYE_Y + 0.006, z], [0, EYE_Y + 0.016, z + 0.004], [0.038, EYE_Y + 0.006, z]], 0.008, c, { seg: 5 });
  });
}
