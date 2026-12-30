import { accent, C, darker, primary, secondary, type Paint } from '../kit/paint';
import type { Sculpt, V3 } from '../kit/sculpt';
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

export function cat(s: Sculpt, v: number) {
  const tabby = v === 0, socks = v === 1;
  s.bone(between(Q.body, Q.chest, -0.08, 0.06), () => {
    s.tube([[0, 0.245, -0.17], [0, 0.25, -0.08], [0, 0.24, 0.04], [0, 0.255, 0.13]], [0.082, 0.09, 0.083, 0.078], coat, { seg: 14, smooth: 10, shade: [0.84, 1.04] });
    s.ball(0, 0.225, 0.155, [0.06, 0.07, 0.055], socks ? mark : coat, { seg: 10 });
    if (tabby && s.mid) for (const z of [-0.15, -0.09, -0.03, 0.03]) s.tube(Array.from({ length: 7 }, (_, i): V3 => { const a = -1.15 + (i / 6) * 2.3; return [Math.sin(a) * 0.09, 0.247 + Math.cos(a) * 0.09, z - Math.abs(a) * 0.012]; }), [0.002, 0.009, 0.011, 0.012, 0.011, 0.009, 0.002], mark, { seg: 5 });
  });
  s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 0.28) / 0.07))], () => s.tube([[0, 0.26, 0.12], [0, 0.36, 0.19]], [0.068, 0.062], coat, { seg: 11 }));
  if (v !== 2) s.bone(Q.neck, () => s.at(0, 0.312, 0.158, () => { s.lathe(0, 0, 0, [[0.066, -0.012], [0.075, 0], [0.066, 0.012]], accent(), { seg: 14, smooth: true }); if (s.mid) s.ball(0, -0.012, 0.075, 0.014, { c: C.gold, shine: 0.8 }, { seg: 7 }); }, { rx: 0.6 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.405, 0.2, [0.128, 0.108, 0.108], coat, { seg: 18, pow: 2.2 });
    s.both(() => s.ball(0.024, 0.37, 0.298, [0.034, 0.026, 0.026], socks || !s.fine ? mark : secondary(1.15), { seg: 9 }));
    s.ball(0, 0.386, 0.318, [0.013, 0.009, 0.009], 0xd98a8f, { seg: 7 });
    if (tabby && s.mid) for (const x of [-0.032, 0, 0.032]) s.tube([[x, 0.5 - Math.abs(x) * 0.35, 0.235], [x * 0.85, 0.462, 0.284]], [0.006, 0.008], mark, { seg: 5 });
    if (s.fine) s.both(() => { for (const k of [-1, 0, 1]) s.tube([[0.05, 0.372 + k * 0.006, 0.296], [0.135, 0.376 + k * 0.022, 0.27]], [0.0022, 0.0012], C.white, { seg: 4 }); });
  });
  eyes(s, Q.eyes, 0.054, 0.414, 0.294, 0.022, 0.42);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => s.at(k * 0.07, 0.468, 0.195, () => {
    s.cyl(0, 0, 0, 0.043, 0.006, 0.088, coat, { seg: 7, flat: 0.55, bevel: 0.004 });
    if (s.mid) s.cyl(0, 0.006, 0.012, 0.028, 0.003, 0.06, 0xe2a3a0, { seg: 6, flat: 0.5, bevel: 0.003 });
  }, { rz: -k * 0.3, ry: k * 0.25 })));
  s.bone(between(Q.tip, Q.tail, -0.38, -0.32), () => s.tube([[0, 0.27, -0.18], [0, 0.275, -0.27], [0, 0.29, -0.36], [0, 0.31, -0.46], [0, 0.34, -0.53]], [0.024, 0.026, 0.026, 0.026, 0.02], coat, { seg: 9, smooth: 9 }));
  s.bone(Q.tip, () => s.tube([[0, 0.312, -0.467], [0, 0.342, -0.535]], [0.0275, 0.0225], mark, { seg: 9 }));
  legs(s, CAT_RIG, { top: 0.042, knee: 0.03, foot: 0.025, paw: 0.031, paint: coat, sock: socks ? mark : coat });
}

/** 0 has hanging ears and a plumed tail, 1 has upright ears and a curled tail, 2 is shaggy. */
export function dog(s: Sculpt, v: number) {
  const pointed = v === 1, shaggy = v === 2;
  s.bone(between(Q.body, Q.chest, -0.1, 0.08), () => {
    s.tube([[0, 0.375, -0.23], [0, 0.375, -0.1], [0, 0.37, 0.06], [0, 0.385, 0.18]], [0.115, 0.122, 0.13, 0.128], coat, { seg: 16, smooth: 10, shade: [0.84, 1.04] });
    s.ball(0, 0.345, 0.215, [0.095, 0.11, 0.085], mark, { seg: 12 });
    if (shaggy) for (let i = 0; i < (s.mid ? 9 : 4); i++) { const a = i * 2.4; s.blob(Math.sin(a) * 0.09, 0.39 + Math.cos(a) * 0.06, -0.24 + (i / 9) * 0.42, 0.075, i % 3 ? coat : mark, { seed: i, detail: 1, lumps: 0.18 }); }
  });
  s.bone((_x, y) => [Q.neck, Q.head, Math.min(1, Math.max(0, (y - 0.45) / 0.1))], () => s.tube([[0, 0.4, 0.16], [0, 0.57, 0.27]], [0.105, 0.09], coat, { seg: 12 }));
  s.bone(Q.neck, () => s.at(0, 0.487, 0.217, () => { s.lathe(0, 0, 0, [[0.098, -0.018], [0.11, 0], [0.098, 0.018]], accent(), { seg: 16, smooth: true }); if (s.mid) s.ball(0, -0.025, 0.108, [0.022, 0.024, 0.008], { c: C.gold, shine: 0.8 }, { seg: 9 }); }, { rx: 0.58 }));
  s.bone(Q.head, () => {
    s.ball(0, 0.65, 0.29, [0.152, 0.14, 0.14], coat, { seg: 18, pow: 2.3 });
    s.ball(0, 0.602, 0.425, [0.076, 0.058, 0.088], mark, { seg: 13, pow: 2.3 });
    s.ball(0, 0.634, 0.505, [0.032, 0.023, 0.02], { c: INK, shine: 0.5 }, { seg: 9 });
    if (v === 0 && s.mid) s.ball(0.062, 0.685, 0.355, [0.066, 0.072, 0.072], mark, { seg: 11 });
    if (shaggy) for (let i = 0; i < (s.mid ? 7 : 3); i++) { const a = -1.5 + i * 0.5; s.blob(Math.sin(a) * 0.1, 0.765 - Math.abs(a) * 0.025, 0.3 + Math.cos(a) * 0.04, 0.062, i % 2 ? coat : mark, { seed: i + 4, detail: 1, lumps: 0.2 }); }
    if (s.fine) s.both(() => s.tube([[0.045, 0.744, 0.402], [0.082, 0.74, 0.386]], [0.008, 0.006], darker(C.bark, 0.3), { seg: 5 }));
  });
  s.bone(Q.jaw, () => {
    s.ball(0, 0.558, 0.415, [0.052, 0.024, 0.066], mark, { seg: 10 });
    if (s.mid) s.at(0, 0.572, 0.465, () => s.ball(0, 0, 0, [0.026, 0.008, 0.045], 0xe57f8a, { seg: 8 }), { rx: 0.35 });
  });
  eyes(s, Q.eyes, 0.064, 0.682, 0.413, 0.024, 0.36);
  [1, -1].forEach((k, i) => s.bone(i ? Q.earR : Q.earL, () => {
    if (pointed) s.at(k * 0.092, 0.74, 0.27, () => {
      s.cyl(0, 0, 0, 0.055, 0.008, 0.125, coat, { seg: 8, flat: 0.5, bevel: 0.005 });
      if (s.mid) s.cyl(0, 0.008, 0.015, 0.036, 0.004, 0.088, 0xe2a3a0, { seg: 7, flat: 0.45, bevel: 0.003 });
    }, { rz: -k * 0.22, ry: k * 0.25 });
    else s.at(k * 0.148, 0.65, 0.268, () => s.ball(0, 0, 0, [0.03, 0.095, 0.06], primary(0.72), { seg: 11 }), { rz: k * 0.18 });
  }));
  s.bone(between(Q.tip, Q.tail, -0.41, -0.35), () => {
    if (pointed) s.tube([[0, 0.4, -0.25], [0, 0.5, -0.36], [0, 0.6, -0.36], [0, 0.625, -0.27], [0, 0.57, -0.23]], [0.04, 0.05, 0.052, 0.045, 0.02], coat, { seg: 9, smooth: 12 });
    else s.tube([[0, 0.4, -0.25], [0, 0.47, -0.36], [0, 0.57, -0.46], [0, 0.67, -0.5]], [0.033, 0.045, 0.05, 0.012], coat, { seg: 9, smooth: 10 });
  });
  legs(s, DOG_RIG, { top: 0.062, knee: 0.046, foot: 0.038, paw: 0.05, paint: coat, sock: v === 1 ? mark : coat });
}

// ---- birds ---------------------------------------------------------------------------------

interface Spread { root: V3; length: number; chord: number; paint: Paint; end: Paint }

/** Spread wings for flying. They are shrunk to nothing on the ground. */
export function wings(s: Sculpt, rig: Rig, o: Spread) {
  const elbow = rig.joints[F.tipL].at[0];
  for (const k of [1, -1]) {
    const inner = k > 0 ? F.wingL : F.wingR, outer = k > 0 ? F.tipL : F.tipR;
    const piece = (from: number, to: number, paint: Paint) => s.bone((x) => [inner, outer, Math.abs(x) > elbow - 0.005 ? 1 : 0], () => s.cloth(6, 3, (u, v) => {
      const t = from + (to - from) * u, chord = o.chord * (1 - t ** 3 * 0.75);
      return [k * (o.root[0] + t * o.length), o.root[1] + Math.sin(v * Math.PI) * 0.018 * (1 - t), o.root[2] + (0.3 - v) * chord - t * t * o.chord * 0.45];
    }, paint));
    const mid = (elbow - o.root[0]) / o.length;
    piece(0, mid, o.paint);
    piece(mid, 0.8, o.paint);
    piece(0.8, 1, o.end);
  }
}

export function birdLegs(s: Sculpt, rig: Rig, r: number, toe: number, paint: Paint, webbed = false) {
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

export const folded = (s: Sculpt, at: V3, r: V3, paint: Paint, tilt = 0.12, more?: () => void) => {
  for (const k of [1, -1]) s.bone(k > 0 ? F.foldL : F.foldR, () => s.at(k * at[0], at[1], at[2], () => { s.ball(0, 0, 0, r, paint, { seg: 12 }); more?.(); }, { rx: tilt, ry: -k * 0.12 }));
};
export const neckTo = (a: number, b: number) => (_x: number, y: number) => [F.neck, F.head, Math.min(1, Math.max(0, (y - a) / (b - a)))] as const;

export const HEN_RIG = bird({ body: [0, 0.23, 0], neck: [0, 0.29, 0.09], head: [0, 0.4, 0.14], wing: [0.1, 0.27, 0.05], tip: [0.24, 0.27, 0.03], tail: [0, 0.3, -0.13], eyes: [0, 0.44, 0.18], hip: [0.055, 0.15, 0], knee: 0.085, ankle: 0.015, fold: [0.12, 0.25, 0] });
export function hen(s: Sculpt) {
  s.bone(F.body, () => {
    s.ball(0, 0.235, 0, [0.128, 0.122, 0.168], coat, { seg: 16, shade: [0.8, 1.05], bend: (x, y, z) => [x * (1 - Math.max(0, -z) * 1.4), y + z * z * 1.3, z] });
    s.ball(0, 0.255, 0.09, [0.1, 0.105, 0.09], coat, { seg: 12 });
  });
  s.bone(F.tail, () => { for (const [a, l] of [[-0.3, 0.1], [0, 0.125], [0.3, 0.1]]) s.at(0, 0.29, -0.13, () => s.ball(0, l * 0.75, -0.015, [0.03, l, 0.045], mark, { seg: 9 }), { rx: -0.62, rz: a }); });
  s.bone(neckTo(0.32, 0.41), () => s.tube([[0, 0.27, 0.08], [0, 0.35, 0.12], [0, 0.43, 0.14]], [0.095, 0.068, 0.056], coat, { seg: 11, smooth: 6 }));
  s.bone(F.head, () => {
    s.ball(0, 0.435, 0.145, [0.064, 0.064, 0.066], coat, { seg: 13 });
    for (const [y, z, r] of [[0.5, 0.18, 0.02], [0.515, 0.15, 0.025], [0.505, 0.115, 0.021]]) s.ball(0, y, z, [0.013, r * 1.25, r], C.red, { seg: 8 });
    s.at(0, 0.428, 0.2, () => s.cyl(0, 0, 0, 0.021, 0.004, 0.044, C.orange, { seg: 7, bevel: 0.003 }), { rx: Math.PI / 2 + 0.12 });
    s.both(() => s.ball(0.014, 0.39, 0.198, [0.012, 0.024, 0.01], C.red, { seg: 7 }));
  });
  eyes(s, F.eyes, 0.044, 0.45, 0.188, 0.0145, 0.75);
  folded(s, [0.115, 0.25, -0.01], [0.03, 0.074, 0.115], mark);
  wings(s, HEN_RIG, { root: [0.09, 0.27, 0.05], length: 0.27, chord: 0.17, paint: coat, end: mark });
  birdLegs(s, HEN_RIG, 0.011, 0.055, C.orange);
}

export const CHICK_RIG = bird({ body: [0, 0.08, 0], neck: [0, 0.1, 0.02], head: [0, 0.12, 0.03], wing: [0.045, 0.09, 0.01], tip: [0.07, 0.09, 0.01], tail: [0, 0.09, -0.05], eyes: [0, 0.145, 0.07], hip: [0.024, 0.05, 0], knee: 0.03, ankle: 0.008, fold: [0.055, 0.085, 0] });
/** A chick, or a duckling with a flat bill. */
export function chick(s: Sculpt, v: number) {
  s.bone(F.body, () => { s.ball(0, 0.08, -0.005, [0.056, 0.052, 0.064], coat, { seg: 13, shade: [0.84, 1.03] }); s.ball(0, 0.095, -0.06, [0.018, 0.018, 0.02], coat, { seg: 7 }); });
  s.bone(F.head, () => {
    s.ball(0, 0.142, 0.032, [0.046, 0.043, 0.044], coat, { seg: 13 });
    if (v === 1) { s.ball(0, 0.131, 0.08, [0.02, 0.007, 0.02], C.orange, { seg: 8 }); s.ball(0, 0.172, 0.012, [0.032, 0.02, 0.034], mark, { seg: 9 }); }
    else s.at(0, 0.134, 0.07, () => s.cyl(0, 0, 0, 0.011, 0.002, 0.022, C.orange, { seg: 6, bevel: 0.002 }), { rx: Math.PI / 2 });
  });
  eyes(s, F.eyes, 0.028, 0.149, 0.064, 0.01, 0.6);
  folded(s, [0.053, 0.083, -0.008], [0.012, 0.026, 0.036], primary(0.9));
  birdLegs(s, CHICK_RIG, 0.0055, 0.022, C.orange, v === 1);
}

export const DUCK_RIG = bird({ body: [0, 0.18, 0], neck: [0, 0.23, 0.13], head: [0, 0.36, 0.17], wing: [0.095, 0.23, 0.05], tip: [0.26, 0.23, 0.03], tail: [0, 0.22, -0.19], eyes: [0, 0.4, 0.21], hip: [0.055, 0.11, 0], knee: 0.065, ankle: 0.014, fold: [0.115, 0.21, 0] });
/** 0 is a mallard drake, 1 is a plain duck. */
export function duck(s: Sculpt, v: number) {
  const drake = v === 0;
  s.bone(F.body, () => {
    s.ball(0, 0.18, 0, [0.125, 0.105, 0.2], coat, { seg: 16, shade: [0.84, 1.05], bend: (x, y, z) => [x * (1 - Math.max(0, -z) * 1.6), y + (z < 0 ? z * z * 1.6 : 0), z] });
    s.ball(0, 0.19, 0.105, [0.105, 0.1, 0.1], drake ? 0x7a4a36 : coat, { seg: 12 });
  });
  s.bone(F.tail, () => s.ball(0, 0.25, -0.215, [0.055, 0.022, 0.06], drake ? C.white : mark, { seg: 9 }));
  const head: Paint = drake ? { c: 0x2f7d57, shine: 0.45 } : coat;
  s.bone(neckTo(0.27, 0.36), () => s.tube([[0, 0.2, 0.12], [0, 0.29, 0.155], [0, 0.39, 0.17]], [0.08, 0.053, 0.056], head, { seg: 11, smooth: 6 }));
  if (drake) s.bone(neckTo(0.27, 0.36), () => s.at(0, 0.272, 0.15, () => s.lathe(0, 0, 0, [[0.056, -0.011], [0.063, 0], [0.055, 0.011]], C.white, { seg: 13, smooth: true }), { rx: 0.35 }));
  s.bone(F.head, () => {
    s.ball(0, 0.4, 0.178, [0.068, 0.067, 0.074], head, { seg: 14 });
    s.ball(0, 0.386, 0.268, [0.036, 0.013, 0.05], drake ? C.yellow : C.orange, { seg: 10 });
    s.ball(0, 0.378, 0.262, [0.031, 0.01, 0.042], darker(C.orange, 0.15), { seg: 8 });
  });
  eyes(s, F.eyes, 0.047, 0.414, 0.222, 0.0145, 0.75);
  folded(s, [0.112, 0.212, -0.02], [0.032, 0.064, 0.155], mark, 0.1, () => { if (drake && s.mid) s.ball(0.0, -0.022, -0.05, [0.0335, 0.018, 0.045], { c: C.blue, shine: 0.4 }, { seg: 8 }); });
  wings(s, DUCK_RIG, { root: [0.09, 0.23, 0.06], length: 0.38, chord: 0.17, paint: mark, end: secondary(0.7) });
  birdLegs(s, DUCK_RIG, 0.012, 0.055, C.orange, true);
}

export const PIGEON_RIG = bird({ body: [0, 0.13, 0], neck: [0, 0.16, 0.07], head: [0, 0.225, 0.1], wing: [0.055, 0.165, 0.03], tip: [0.16, 0.165, 0.02], tail: [0, 0.13, -0.11], eyes: [0, 0.25, 0.125], hip: [0.032, 0.08, 0], knee: 0.045, ankle: 0.01, fold: [0.066, 0.145, 0] });
export function pigeon(s: Sculpt) {
  s.bone(F.body, () => s.ball(0, 0.135, 0, [0.072, 0.068, 0.122], coat, { seg: 14, shade: [0.84, 1.05], bend: (x, y, z) => [x * (1 - Math.max(0, -z) * 2.6), y + z * 0.22, z] }));
  s.bone(F.tail, () => { s.at(0, 0.112, -0.14, () => { s.box(0, 0, 0, 0.06, 0.012, 0.1, coat, { bevel: 0.004 }); s.box(0, 0.001, -0.052, 0.062, 0.012, 0.024, primary(0.45), { bevel: 0.004 }); }, { rx: 0.12 }); });
  s.bone(neckTo(0.17, 0.225), () => { s.tube([[0, 0.15, 0.06], [0, 0.19, 0.088], [0, 0.24, 0.1]], [0.058, 0.042, 0.036], { c: 0x4d8f7c, shine: 0.55 }, { seg: 11, smooth: 6 }); });
  s.bone(F.neck, () => s.ball(0, 0.158, 0.082, [0.052, 0.036, 0.045], { c: 0x8a6aa3, shine: 0.5 }, { seg: 10 }));
  s.bone(F.head, () => {
    s.ball(0, 0.247, 0.104, [0.038, 0.037, 0.041], primary(0.8), { seg: 12 });
    s.at(0, 0.24, 0.138, () => s.cyl(0, 0, 0, 0.0095, 0.003, 0.03, 0x4a4652, { seg: 6, bevel: 0.002 }), { rx: Math.PI / 2 + 0.15 });
    if (s.mid) s.ball(0, 0.249, 0.144, [0.011, 0.007, 0.009], C.white, { seg: 6 });
  });
  s.bone(F.eyes, () => s.both(() => s.at(0.03, 0.253, 0.125, () => { s.ball(0, 0, 0, [0.0105, 0.012, 0.006], C.orange, { seg: 8 }); s.ball(0, 0, 0.0035, [0.006, 0.0075, 0.005], INK, { seg: 7 }); }, { ry: 0.95 })));
  folded(s, [0.064, 0.147, -0.022], [0.018, 0.04, 0.1], primary(1.12), 0.2, () => { if (s.mid) for (const z of [-0.03, -0.055]) s.ball(0, -0.004, z, [0.0195, 0.03, 0.008], primary(0.4), { seg: 7 }); });
  wings(s, PIGEON_RIG, { root: [0.05, 0.165, 0.035], length: 0.27, chord: 0.12, paint: primary(1.1), end: primary(0.45) });
  birdLegs(s, PIGEON_RIG, 0.0075, 0.032, 0xd9686a);
}

export const GULL_RIG = bird({ body: [0, 0.2, 0], neck: [0, 0.24, 0.1], head: [0, 0.32, 0.15], wing: [0.07, 0.24, 0.05], tip: [0.3, 0.24, 0.05], tail: [0, 0.2, -0.17], eyes: [0, 0.355, 0.18], hip: [0.045, 0.13, 0], knee: 0.075, ankle: 0.013, fold: [0.088, 0.215, 0] });
export function gull(s: Sculpt) {
  s.bone(F.body, () => s.ball(0, 0.2, 0, [0.094, 0.088, 0.182], C.white, { seg: 15, shade: [0.86, 1.03], bend: (x, y, z) => [x * (1 - Math.max(0, -z) * 2), y + z * 0.14, z] }));
  s.bone(F.tail, () => s.at(0, 0.178, -0.2, () => s.box(0, 0, 0, 0.08, 0.014, 0.12, C.white, { bevel: 0.005 }), { rx: 0.06 }));
  s.bone(neckTo(0.26, 0.33), () => s.tube([[0, 0.22, 0.09], [0, 0.29, 0.13], [0, 0.35, 0.15]], [0.078, 0.057, 0.05], C.white, { seg: 11, smooth: 6 }));
  s.bone(F.head, () => {
    s.ball(0, 0.355, 0.156, [0.057, 0.055, 0.062], C.white, { seg: 13 });
    s.at(0, 0.345, 0.205, () => { s.cyl(0, 0, 0, 0.016, 0.006, 0.068, C.yellow, { seg: 7, bevel: 0.004 }); if (s.mid) s.ball(0, 0.054, 0.006, [0.008, 0.01, 0.008], C.red, { seg: 6 }); }, { rx: Math.PI / 2 + 0.12 });
  });
  eyes(s, F.eyes, 0.041, 0.367, 0.191, 0.0125, 0.8);
  folded(s, [0.086, 0.216, -0.03], [0.024, 0.052, 0.15], coat, 0.12, () => s.ball(0, -0.008, -0.125, [0.018, 0.022, 0.07], INK, { seg: 9 }));
  wings(s, GULL_RIG, { root: [0.065, 0.24, 0.06], length: 0.56, chord: 0.17, paint: coat, end: INK });
  birdLegs(s, GULL_RIG, 0.0095, 0.045, C.yellow, true);
}
