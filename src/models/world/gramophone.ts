import { ARM, CASE, HORN, LIP, PLAYING, RECORD, SHELL, shellAt, STEPS, TERRACE, TIERS } from '../../engine/games/chairs/venue';
import { C, darker, Glow, lighter, lit, metal, mix, type Paint } from '../kit/paint';
import type { Sculpt, V2, V3 } from '../kit/sculpt';

/**
 * The Grand Gramophone, in the parts that move by themselves and the parts that repeat. Its measurements are in
 * engine/games/chairs/venue.ts. The case, the horn and the shell all have their origin on the lawn, under the middle of the record.
 */

const MAHOGANY = 0x8f4526, WALNUT = 0x5e2f20, HONEY = 0xb9702f, IVORY = 0xf7efda, CORAL = 0xe2543f, TEAL = 0x1f6f7c, DEEP = 0x174f63, STONE = 0xefe0c0;
const BRASS = metal(C.brass, 0.75), GOLD = metal(C.gold, 0.8), BULB = lit(0xffd98c);
const TURN = Math.PI * 2;

/** An outline lying flat: the points are x and z, and it goes from `y` up by `h`. */
const flat = (s: Sculpt, outline: V2[], y: number, h: number, paint: Paint, bevel = 0.05) =>
  s.at(0, y + h / 2, 0, () => s.slab(0, 0, 0, outline.map(([x, z]): V2 => [x, -z]), h, paint, { bevel }), { rx: -Math.PI / 2 });

/** The outline of the case, `out` metres larger on all sides. */
function caseOutline(s: Sculpt, out = 0): V2[] {
  const { half, front, back, corner, behind } = CASE, points: V2[] = [];
  const round = (x: number, z: number, r: number, from: number) => {
    const n = s.mid ? 10 : 5;
    for (let i = 0; i <= n; i++) { const a = from + (i / n) * (Math.PI / 2); points.push([x + Math.sin(a) * (r + out), z + Math.cos(a) * (r + out)]); }
  };
  round(half - corner, front - corner, corner, 0);
  round(half - behind, back + behind, behind, Math.PI / 2);
  round(-half + behind, back + behind, behind, Math.PI);
  round(-half + corner, front - corner, corner, -Math.PI / 2);
  return points;
}

/** The case of the record player, with its terrace. */
export function gramophoneCase(s: Sculpt) {
  const { top } = CASE;
  flat(s, caseOutline(s, 0.7), -1, 1.9, WALNUT, 0.15);
  flat(s, caseOutline(s), 0.8, top - 1.5, { c: MAHOGANY, shine: 0.22 });
  flat(s, caseOutline(s, 0.12), 1.5, 0.28, BRASS, 0.06);
  flat(s, caseOutline(s, 0.12), top - 1.35, 0.28, BRASS, 0.06);
  flat(s, caseOutline(s, 0.6), top - 0.75, 0.75, { c: WALNUT, shine: 0.25 }, 0.2);
  // Inlaid wood on top, in two tones, with a brass ring round the hole that the record comes out of.
  flat(s, caseOutline(s, -0.5), top - 0.05, 0.09, { c: HONEY, shine: 0.18 }, 0.02);
  s.lathe(0, top, 0, [[RECORD + 1.1, 0.02], [RECORD + 1, 0.22], [RECORD + 0.45, 0.24], [RECORD + 0.35, 0.02]], BRASS, { seg: 96 });
  s.lathe(0, top, 0, [[RECORD + 0.4, 0.05], [0, 0.05]], C.ink, { seg: 48 });
  s.lathe(0, top + 0.05, 0, [[RECORD + 2.5, 0], [RECORD + 2, 0.001]], WALNUT, { seg: 96 });
  const lamps = s.mid ? 60 : 30;
  for (let i = 0; i < lamps; i++) { const a = ((i + 0.5) / lamps) * TURN; s.ball(Math.sin(a) * (RECORD + 1.65), top + 0.12, Math.cos(a) * (RECORD + 1.65), 0.19, BULB, { seg: 6 }); }
  // Panels in the sides, with ordinary doors for whoever looks after it.
  const panel = (long: number) => {
    s.box(0, 1.95, 0, long, 2.45, 0.16, darker(MAHOGANY, 0.22), { bevel: 0.05 });
    s.box(0, 2.15, 0.05, long - 0.5, 2.05, 0.16, lighter(MAHOGANY, 0.08), { bevel: 0.05 });
  };
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) s.at(side * CASE.half, 0, 7 - i * 11, () => panel(9.6), { ry: (side * Math.PI) / 2 });
  for (const side of [-1, 1]) s.at(side * CASE.half, 0, 12.8, () => {
    s.box(0, 0.8, 0.05, 1.3, 2.3, 0.2, CORAL, { bevel: 0.04 });
    s.box(0, 2.35, 0.12, 0.8, 0.5, 0.12, { c: C.glass, glow: Glow.window }, { bevel: 0.02 });
    s.ball(0.45, 1.85, 0.2, 0.07, GOLD, { seg: 6 });
  }, { ry: (side * Math.PI) / 2 });
  for (let i = 0; i < 4; i++) s.at((i - 1.5) * 11, 0, CASE.back, () => panel(9.6), { ry: Math.PI });
  // The terrace over the front doors.
  const { half, to } = TERRACE;
  s.box(0, -1, (to + 28) / 2, half * 2, top - 0.1 + 1, to - 28, { c: MAHOGANY, shine: 0.2 }, { bevel: 0.1 });
  s.box(0, top - 0.55, (to + 28) / 2, half * 2 + 0.6, 0.56, to - 28 + 0.6, { c: WALNUT, shine: 0.25 }, { bevel: 0.14 });
  s.box(0, top - 0.02, (to + 28) / 2, half * 2 - 0.4, 0.05, to - 28 - 0.4, { c: HONEY, shine: 0.18 }, { bevel: 0.01 });
  // The volume and the tone, on either side of the steps, each three times as tall as a person.
  for (const side of [-1, 1]) s.at(side * (half - 1.75), 3.1, to + 0.05, () => {
    s.at(0, 0, 0, () => {
      s.cyl(0, 0, 0, 1.55, 1.55, 0.2, WALNUT, { seg: 24 });
      s.cyl(0, 0.2, 0, 1.25, 1.08, 0.75, GOLD, { seg: 24, bevel: 0.12 });
      if (s.mid) for (let i = 0; i < 16; i++) { const a = (i / 16) * TURN; s.box(Math.sin(a) * 1.2, 0.25, Math.cos(a) * 1.2, 0.12, 0.6, 0.12, BRASS, { bevel: 0.02 }); }
      s.box(0, 0.9, -0.62, 0.17, 0.12, 0.7, CORAL, { bevel: 0.02 });
    }, { rx: Math.PI / 2 });
  });
}

/** The steps up to it are the keys of a piano, a white one for each step. Origin at their middle on the ground. */
export function pianoSteps(s: Sculpt) {
  const { half, count, run } = STEPS, rise = CASE.top / count, long = count * run;
  for (let i = 0; i < count; i++) {
    const h = CASE.top - i * rise, z = -long / 2 + (i + 0.5) * run;
    s.box(0, h - rise - 0.25, z, half * 2, rise + 0.25, run + (s.mid ? -0.03 : 0), IVORY, { bevel: 0.05 });
    // Black keys in twos and threes, across the join of two white ones.
    if ([0, 2, 3].includes(i % 7) || i % 7 === 5) continue;
    for (const side of [-1, 1]) s.box(side * half * 0.68, h - rise * 0.5, z + run * 0.5, half * 0.6, rise * 0.62, run * 0.62, { c: 0x1c1d24, shine: 0.4 }, { bevel: 0.05 });
  }
  // Solid underneath, with cheeks of polished wood.
  s.at(0, 0, 0, () => s.slab(0, 0, 0, [[-long / 2, -1], [long / 2, -1], [long / 2, 0.02], [-long / 2, CASE.top - rise - 0.1]], half * 2 - 0.1, C.ink, { bevel: 0.02 }), { ry: -Math.PI / 2 });
  for (const side of [-1, 1]) s.at(side * (half + 0.45), 0, 0, () => {
    s.slab(0, 0, 0, [[-long / 2 - 0.1, -1], [long / 2 + 0.9, -1], [long / 2 + 0.9, 1.15], [long / 2, 1.35], [-long / 2 - 0.1, CASE.top + 1]], 0.9, { c: MAHOGANY, shine: 0.25 }, { bevel: 0.12 });
    s.tube([[long / 2 + 0.75, 1.35, 0], [long / 2, 1.5, 0], [-long / 2 - 0.05, CASE.top + 1.15, 0]], 0.2, GOLD, { seg: 8 });
  }, { ry: -Math.PI / 2 });
}

/** The record on its turntable. Origin in the middle of its upper side. It turns, so nothing about it is quite the same all the way round. */
export function gramophoneRecord(s: Sculpt) {
  // It turns too often for snow to stay on it.
  const bare = (c: number, shine = 0) => ({ c, shine, glow: Glow.bare }), VINYL = 0x1a1b21, down = PLAYING - LIP - CASE.top;
  s.lathe(0, 0, 0, [[RECORD - 0.7, -0.32], [RECORD - 0.05, -0.3], [RECORD, -0.16], [RECORD - 0.25, 0], [0, 0]], bare(VINYL, 0.35), { seg: 120 });
  // The turntable underneath, with dots along its side for telling the speed by.
  s.lathe(0, 0, 0, [[RECORD - 0.35, -down - 0.4], [RECORD - 0.35, -0.34]], metal(C.steel, 0.5), { seg: 120 });
  const dots = s.mid ? 80 : 40;
  for (let i = 0; i < dots; i++) for (const row of s.mid ? [0, 1] : [0]) { const a = ((i + row / 2) / dots) * TURN; s.at(Math.sin(a) * (RECORD - 0.35), -0.75 - row * 0.62, Math.cos(a) * (RECORD - 0.35), () => s.box(0, 0, 0, 0.62, 0.36, 0.14, row ? C.ink : lit(0xffb45c, Glow.always), { centre: true, bevel: 0.02 }), { ry: a }); }
  // Wide grooves between the tunes, and fine ones in them.
  for (const r of [25.6, 21.8, 18.1, 14.3, 11.2]) s.lathe(0, 0.012, 0, [[r + 0.16, 0], [r - 0.16, 0.001]], bare(0x44464f), { seg: 120 });
  if (s.mid) for (let r = 10.2; r < RECORD - 0.8; r += 0.62) s.lathe(0, 0.008, 0, [[r + 0.055, 0], [r - 0.055, 0.001]], bare(0x2b2d35), { seg: 96 });
  // Light catches it in a few beams, wide on the outside.
  for (const [a, w, c] of [[0.3, 0.17, 0x3b3e49], [0.3 + Math.PI, 0.17, 0x3b3e49], [1.5, 0.07, 0x31343d], [1.5 + Math.PI, 0.07, 0x31343d], [2.35, 0.04, 0x565a68]] as const)
    s.lathe(0, 0.016, 0, [[RECORD - 0.9, 0], [9.6, 0.001]], bare(c, 0.55), { seg: 24, from: a - w / 2, arc: w });
}

/** The tone arm, as long as a bridge, along +z. Origin where it turns, high up on its tower. */
export function toneArm(s: Sculpt) {
  const { long, hangs } = ARM;
  s.at(-1.5, 0, 0, () => s.cyl(0, 0, 0, 0.75, 0.75, 3, GOLD, { seg: 18 }), { rz: -Math.PI / 2 });
  // Curved like a swan's neck, first to one side and then to the other.
  s.tube([[0, 0, -4.5], [0, 0, 0], [0.9, 0.5, long * 0.3], [0.8, 0.55, long * 0.55], [-0.4, 0.1, long * 0.78], [0, -1.3, long - 3.6]], [0.62, 0.72, 0.64, 0.6, 0.55, 0.5], metal(0xe9c069, 0.85), { seg: 14, smooth: 26 });
  for (const [z, r] of [[-7.6, 1.55], [-6, 1.35]] as const) s.at(0, 0, z, () => s.cyl(0, 0, 0, r, r, 1.4, metal(C.steel, 0.6), { seg: 22, bevel: 0.15 }), { rx: Math.PI / 2 });
  // A string of lamps on top of it.
  const lamps = s.mid ? 11 : 6;
  for (let i = 0; i < lamps; i++) { const k = (i + 0.7) / (lamps + 0.6), z = k * (long - 5); s.ball(0.9 * Math.sin(k * 5.4) * (1 - k * 0.4), 1.15 - k * k * 1.4, z, 0.2, BULB, { seg: 7 }); }
  // The head, as large as a bus, and the needle.
  s.at(0, -1.5, long - 1.4, () => {
    s.box(0, -0.75, 0, 2.5, 1.35, 4.8, CORAL, { bevel: 0.3, taper: [0.82, 0.9] });
    s.box(0, 0.58, 0, 1.5, 0.22, 3.6, GOLD, { bevel: 0.08 });
    s.box(0, -0.95, 0.1, 2.05, 0.25, 4.2, WALNUT, { bevel: 0.06 });
    for (const x of [-0.75, 0.75]) s.ball(x, 0.05, 2.42, 0.27, BULB, { seg: 8 });
    s.tube([[0, 0, 2.3], [0, 0.35, 3.4], [0, 1.1, 3.9]], 0.16, GOLD, { seg: 8, smooth: 6 });
    s.cyl(0, 1.5 - hangs, 1.4, 0.04, 0.42, hangs - 2.4, metal(0xdfe8ef, 0.9), { seg: 10 });
  });
}

/** What the arm turns on, and the rest that it lies on while nobody plays. Origin under the pivot, on top of the case. */
export function armTower(s: Sculpt) {
  const high = ARM.y - CASE.top;
  s.lathe(0, 0, 0, [[3.3, 0], [3.3, 0.45], [2.7, 0.7], [2.5, 1.5], [1.7, 1.9], [1.45, high - 1.4], [1.9, high - 1.1], [0, high - 1.05]], BRASS, { seg: 32 });
  for (const x of [-1.75, 1.75]) s.box(x, high - 1.3, 0, 0.55, 2.3, 1.5, GOLD, { bevel: 0.12 });
  s.lathe(0, 0.75, 0, [[2.72, 0], [2.72, 0.22]], CORAL, { seg: 32 });
}

export function armRest(s: Sculpt) {
  s.lathe(0, 0, 0, [[0.9, 0], [0.8, 0.3], [0.32, 0.55], [0.28, 3.1], [0, 3.1]], BRASS, { seg: 14 });
  s.at(0, 3.6, 0, () => s.lathe(0, -0.35, 0, [[1.1, 0], [1.1, 0.7], [0.82, 0.7], [0.82, 0]], WALNUT, { seg: 14, from: Math.PI * 0.55, arc: Math.PI * 0.9 }), { rx: Math.PI / 2 });
}

/** It winds the whole thing up. Origin where it turns, with the case on its left. */
export function gramophoneCrank(s: Sculpt) {
  s.at(0, 0, 0, () => { s.cyl(0, 0, 0, 1.3, 1.1, 0.5, GOLD, { seg: 20 }); s.cyl(0, 0, 0, 0.42, 0.42, 3.4, BRASS, { seg: 12 }); }, { rz: -Math.PI / 2 });
  s.box(3.1, -0.45, 0, 0.55, 4, 0.9, BRASS, { bevel: 0.16 });
  s.at(3.3, 3.3, 0, () => { s.cyl(0, 0, 0, 0.2, 0.2, 2.9, metal(C.steel), { seg: 8 }); s.lathe(0, 0.5, 0, [[0.3, 0], [0.62, 0.5], [0.66, 1.3], [0.4, 2.2], [0, 2.3]], CORAL, { seg: 14, smooth: true }); }, { rz: -Math.PI / 2 });
}

/** A golden flower, as tall as a church tower. It swells and nods with the music, about its foot, which is its origin. */
export function gramophoneHorn(s: Sculpt) {
  const { foot, mouth, r, up } = HORN, at = (y: number, z: number): V3 => [0, y - foot.y, z - foot.z];
  s.lathe(0, 0, 0, [[4.6, 0], [4.6, 0.6], [3.9, 1], [3.3, 2.2], [2.4, 2.7], [2.2, 3.4], [0, 3.4]], { c: WALNUT, shine: 0.25 }, { seg: 32 });
  s.lathe(0, 2.6, 0, [[2.75, 0], [2.95, 0.35], [2.75, 0.7]], GOLD, { seg: 32, smooth: true });
  // Out of the case, round the bend, and into the flower.
  const deep = 14.5, dir: V3 = [0, Math.sin(up), Math.cos(up)], throat = at(mouth.y - dir[1] * deep, mouth.z - dir[2] * deep);
  s.tube([[0, 2.8, 0], [0, 7, -1.5], [0, 12, -2.2], [0, throat[1] - 1.6, throat[2] - 2.4], throat], [1.3, 1.45, 1.65, 1.9, 2.15], GOLD, { seg: 24, smooth: 20, caps: 'none' });
  for (const [y, z, k] of [[7.2, -1.5, 1.75], [12.2, -2.2, 1.95]] as const) s.lathe(0, y, z, [[k - 0.25, -0.35], [k, 0], [k - 0.25, 0.35]], BRASS, { seg: 24, smooth: true });
  const petals = 11;
  const rings: V2[] = [[2.15, 0], [2.7, 3], [3.7, 6], [5.4, 9], [8.2, 11.8], [11.6, 13.7], [r, deep]];
  const flower = (v: number, a: number, inner: number): V3 => {
    const f = v * (rings.length - 1), i = Math.min(rings.length - 2, Math.floor(f)), t = f - i, [p, q, n, m] = [rings[Math.max(0, i - 1)], rings[i], rings[i + 1], rings[Math.min(rings.length - 1, i + 2)]];
    // A smooth line through all of them.
    const c = (k: 0 | 1) => 0.5 * (2 * q[k] + (n[k] - p[k]) * t + (2 * p[k] - 5 * q[k] + 4 * n[k] - m[k]) * t * t + (3 * q[k] - p[k] - 3 * n[k] + m[k]) * t ** 3);
    const wave = Math.abs(Math.cos((a * petals) / 2)), rr = (c(0) - inner) * (1 + 0.13 * v ** 3 * (wave - 0.45));
    return [Math.sin(a) * rr, Math.cos(a) * rr, c(1) - 0.9 * v ** 4 * (wave - 0.5)];
  };
  s.at(...throat, () => {
    // The seams between the petals run all the way down.
    s.cloth(petals * 10, 22, (u, v) => flower(v, u * TURN, 0), GOLD, { closed: true });
    // Red deep inside, where it glows at night, and dark at the very end.
    const glows = (c: number, shine: number) => ({ c, shine, glow: Glow.lamp });
    for (const [v0, v1, paint] of [[0, 0.3, glows(0xb8402c, 0.4)], [0.3, 0.46, glows(CORAL, 0.5)], [0.46, 0.56, metal(0xf08a3e, 0.6)]] as const) s.cloth(petals * 6, 5, (u, v) => flower(v0 + (v1 - v0) * v, u * TURN, 0.09), paint, { closed: true });
    s.at(0, 0, 0.4, () => s.cyl(0, 0, 0, 2.2, 2.2, 0.3, 0x2a0d12, { seg: 20, bevel: 0 }), { rx: Math.PI / 2 });
    for (let i = 0; i < petals; i++) {
      const a = ((i + 0.5) / petals) * TURN, line = Array.from({ length: s.mid ? 9 : 5 }, (_, k, n = s.mid ? 8 : 4): V3 => flower(0.1 + (k / n) * 0.9, a, 0.03));
      s.tube(line, line.map((_, k) => 0.1 + 0.2 * (k / line.length)), GOLD, { seg: 6 });
    }
    // Pearls along its edge, that light up.
    const pearls = petals * (s.mid ? 4 : 2);
    for (let i = 0; i < pearls; i++) s.ball(...flower(1, (i / pearls) * TURN, 0), 0.34, BULB, { seg: 7 });
  }, { rx: -up });
}

/** Ribs in a fan, with panels between them, like a sea shell on its edge or a concert hall that somebody forgot to close. */
export function gramophoneShell(s: Sculpt) {
  const { ribs, from, to } = SHELL, wide = (to - from) / ribs;
  const point = (turn: number, out: number): V3 => { const p = shellAt(turn, out); return [p.x, p.y, p.z]; };
  for (let i = 0; i < ribs; i++) {
    const a = from + i * wide, deep = i % 2 ? TEAL : DEEP;
    // Lighter towards the rim, in bands, so that its shape shows from far away.
    const bands = 4;
    for (let k = 0; k < bands; k++) s.cloth(8, 5, (u, v) => point(a + u * wide, 0.06 + ((k + v) / bands) * 0.94), mix(deep, 0x9fdccb, (k / bands) ** 1.6 * 0.75), { back: mix(0xf3dcb4, CORAL, (k / bands) * 0.55 + (i % 2) * 0.08) });
    const rim = Array.from({ length: s.mid ? 9 : 5 }, (_, k, n = s.mid ? 8 : 4) => point(a + (k / n) * wide, 1));
    s.tube(rim, 0.42, GOLD, { seg: 7 });
  }
  for (let i = 0; i <= ribs; i++) {
    const a = from + i * wide, line = Array.from({ length: 11 }, (_, k) => point(a, 0.03 + (k / 10) * 0.97));
    s.tube(line, line.map((_, k) => 1.05 - k * 0.05), IVORY, { seg: 9 });
    // Lamps up the front of every rib.
    if (s.mid) for (let k = 3; k < 10; k++) { const [x, y, z] = line[k]; s.ball(x, y, z + 0.95, 0.24, BULB, { seg: 5 }); }
  }
  // The stage that it stands on.
  s.at(0, 0, SHELL.z + 1.5, () => {
    s.box(0, -1, 0, SHELL.r * 2 + 3, 2.6, 5, STONE, { bevel: 0.2 });
    s.box(0, 1.6, 0, SHELL.r * 2 + 3.6, 0.45, 5.6, CORAL, { bevel: 0.12 });
    s.at(0, 1.8, -1.2, () => s.lathe(0, 0, 0, [[7, 0], [7, 1.2], [5.6, 2], [5.2, 4.4], [2.5, 6], [0, 6.2]], GOLD, { seg: 32, from: -Math.PI / 2, arc: Math.PI }));
  });
}

const BAY = (TIERS.to - TIERS.from) / TIERS.bays, OUTER = TIERS.r + TIERS.rows * TIERS.deep, MIDDLE = 45;
const HIGH = TIERS.y + TIERS.rows * TIERS.rise;
/** What the tiers look like from the side: from the wall at the back, down the steps, to the lawn in front. */
const sideOfTiers = (): V2[] => {
  const line: V2[] = [[OUTER, HIGH + 0.7], [OUTER - 0.35, HIGH + 0.7]];
  for (let k = TIERS.rows - 1; k >= 0; k--) {
    const y = TIERS.y + k * TIERS.rise, r = TIERS.r + k * TIERS.deep;
    line.push([k === TIERS.rows - 1 ? OUTER - 0.35 : r + TIERS.deep / 2, y], [k ? r - TIERS.deep / 2 : TIERS.r - 1, y]);
  }
  return [...line, [TIERS.r - 1, TIERS.y + 0.75], [TIERS.r - 1.35, TIERS.y + 0.75], [TIERS.r - 1.35, -1]];
};

/** One bay of the seats. Its front, +z, faces the record, and its origin is on the lawn 45 m from the middle of it. */
export function tierBay(s: Sculpt, v: number) {
  s.at(0, 0, MIDDLE, () => {
    const round = { seg: s.mid ? 4 : 6, from: Math.PI - BAY / 2, arc: BAY };
    s.lathe(0, 0, 0, sideOfTiers(), STONE, round);
    // Red velvet on the edges that people sit on, and a rail in front of the first row.
    for (let k = 1; k < TIERS.rows; k++) { const y = TIERS.y + k * TIERS.rise, r = TIERS.r + (k - 0.5) * TIERS.deep; s.lathe(0, 0, 0, [[r + 0.42, y + 0.02], [r - 0.03, y + 0.05], [r - 0.04, y - 0.16]], k === 1 ? 0xb3283a : CORAL, round); }
    s.lathe(0, TIERS.y + 0.72, 0, [[TIERS.r - 0.9, 0], [TIERS.r - 0.95, 0.16], [TIERS.r - 1.4, 0.16], [TIERS.r - 1.45, 0]], GOLD, round);
  });
  // The outside: an arcade that people can walk along, with round windows above it.
  s.at(0, 0, MIDDLE - OUTER, () => {
    const w = 2 * OUTER * Math.sin(BAY / 2) + 0.05, a = 2.1, spring = 4.4, n = s.mid ? 10 : 5, top = HIGH + 0.7;
    const arch: V2[] = Array.from({ length: n + 1 }, (_, i) => [-Math.cos((i / n) * Math.PI) * a, spring + Math.sin((i / n) * Math.PI) * a]);
    s.slab(0, 0, -0.35, [[-w / 2, -1], [-a, -1], ...arch, [a, -1], [w / 2, -1], [w / 2, top], [-w / 2, top]], 0.9, STONE, { bevel: 0.05 });
    s.box(0, -1, 0.35, w, top, 0.2, darker(CORAL, 0.35), { bevel: 0 });
    // A lit doorway at the back of the arch, the size of a person.
    s.box(0, 0, 0.2, 2, 2.9, 0.2, { c: C.glass, glow: Glow.window }, { bevel: 0.02 });
    s.box(0, 0, 0.1, 0.14, 2.9, 0.16, WALNUT, { bevel: 0.02 });
    s.box(-w / 2, -1, -0.9, 0.95, top + 0.6, 0.6, IVORY, { bevel: 0.08 });
    s.box(-w / 2, top - 0.5, -0.95, 1.3, 0.4, 0.95, GOLD, { bevel: 0.08 });
    s.box(0, 7.4, -0.85, w, 0.32, 0.4, GOLD, { bevel: 0.06 });
    s.box(0, top - 0.1, -0.5, w, 0.5, 1.5, CORAL, { bevel: 0.1 });
    // Records on the wall, instead of windows.
    s.at(0, 9.55, -0.8, () => { s.cyl(0, 0, 0, 1.25, 1.25, 0.16, { c: 0x1f2027, shine: 0.35 }, { seg: 24 }); s.cyl(0, 0.14, 0, 0.46, 0.46, 0.08, v ? lit(0xffb45c, Glow.lamp) : lit(0xff8a5c, Glow.lamp), { seg: 14 }); }, { rx: -Math.PI / 2 });
    // A globe on every pillar, and a flag on every other.
    s.at(-w / 2, top + 0.4, -0.5, () => {
      s.lathe(0, 0, 0, [[0.5, 0], [0.3, 0.3], [0.2, 0.9], [0, 0.9]], GOLD, { seg: 10 });
      s.ball(0, 1.45, 0, 0.62, lit(0xffe0a0), { seg: 12 });
    });
  });
}

/** Closes the side of the seats, with a pillar at each corner. The same origin as a bay. */
export function tierEnd(s: Sculpt) {
  const top = HIGH + 0.7;
  s.at(0, 0, MIDDLE, () => {
    s.at(0, 0, 0, () => s.slab(0, 0, 0, [...sideOfTiers(), [OUTER, -1]].map(([r, y]): V2 => [r, y + 0.03]), 0.7, IVORY, { bevel: 0.06 }), { ry: Math.PI / 2 });
    s.box(0, -1, -TIERS.r + 1, 1.5, TIERS.y + 2.6, 1.5, IVORY, { bevel: 0.14 });
    s.box(0, TIERS.y + 1.5, -TIERS.r + 1, 1.8, 0.4, 1.8, GOLD, { bevel: 0.1 });
    s.ball(0, TIERS.y + 2.75, -TIERS.r + 1, 0.85, lit(0xffe0a0), { seg: 14 });
    s.box(0, -1, -OUTER + 0.2, 1.9, top + 2.2, 1.9, IVORY, { bevel: 0.16 });
    s.box(0, top + 1.1, -OUTER + 0.2, 2.3, 0.5, 2.3, GOLD, { bevel: 0.12 });
    s.ball(0, top + 2.6, -OUTER + 0.2, 1.1, lit(0xffe0a0), { seg: 16 });
  });
}

/** The lawn at the foot of the steps is paved like a record, squashed a little. */
export function gramophoneForecourt(s: Sculpt) {
  const rings: [number, Paint][] = [[23, CORAL], [22.2, STONE], [18, 0xd9c39a], [17.2, STONE], [13, 0xd9c39a], [12.2, STONE], [8, CORAL], [7.2, IVORY], [1.4, C.ink]];
  rings.forEach(([r, paint], i) => s.lathe(0, 0, 0, [[r + 0.05, -0.4], [r, 0.015 + i * 0.004], [0, 0.015 + i * 0.004]], paint, { seg: 72, flat: 0.4 }));
}

/** The gate posts: a tuning fork stuck into the lawn, 15 m tall. */
export function tuningFork(s: Sculpt) {
  s.lathe(0, 0, 0, [[1.9, -1], [1.9, 0.5], [1.5, 0.7], [1.3, 1.5], [0.7, 1.9], [0, 1.9]], { c: MAHOGANY, shine: 0.25 }, { seg: 24 });
  s.lathe(0, 1.8, 0, [[0.62, 0], [0.42, 0.3], [0.4, 3.4], [0.62, 3.8], [0, 4]], GOLD, { seg: 14 });
  s.tube([[-1.35, 15, 0], [-1.35, 8, 0], [-1.2, 6.7, 0], [-0.7, 5.95, 0], [0, 5.7, 0], [0.7, 5.95, 0], [1.2, 6.7, 0], [1.35, 8, 0], [1.35, 15, 0]], 0.42, GOLD, { seg: 12, caps: 'flat' });
}

/** A street lamp that is a quaver. */
export function noteLamp(s: Sculpt) {
  const iron = 0x23262f;
  s.lathe(0, 0, 0, [[0.32, 0], [0.3, 0.2], [0.14, 0.35], [0.1, 0.7], [0.085, 4.6], [0, 4.6]], iron, { seg: 10 });
  s.at(0.42, 4.65, 0, () => { s.ball(0, 0, 0, [0.56, 0.4, 0.4], lit(0xffdf9a), { seg: 14 }); s.lathe(0, -0.1, 0, [[0.5, 0], [0.53, 0.06], [0.5, 0.12]], GOLD, { seg: 14, flat: 0.75 }); }, { rz: 0.35 });
  s.tube([[0.02, 0.95, 0], [0.3, 1.35, 0], [0.72, 1.65, 0], [0.8, 2.2, 0], [0.62, 2.65, 0]], [0.13, 0.13, 0.11, 0.08, 0.03], iron, { seg: 7, smooth: 10 });
}
