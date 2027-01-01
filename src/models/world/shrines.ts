import { C, darker, Glow, lighter, lit, metal, mix, type Paint } from '../kit/paint';
import { rng } from '../kit/rng';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';

/**
 * The shrines of the three faiths: an idol each that is seen from far away, a round court where people kneel, and the candles
 * they leave there. What people can believe in is in shared/faiths.ts, and where it all stands in engine/faith/shrines.ts.
 */

const flood = (c: number): Paint => ({ c, glow: Glow.flood });

/** Blue stone, paler and greener towards the middle of the spiral. */
const SHELL = [0x8fd0c4, 0x74b6c6, 0x5f97c4, 0x5079b4, 0x46629c];
const ROCK = 0x8d8479;

/** The Helix Fossil: the shell of something that lived long ago, as tall as a house, half out of the rock that kept it. 14 m tall. */
export function helixIdol(s: Sculpt) {
  const r = rng(41), TAU = Math.PI * 2;
  // Each turn is twice as wide as the one inside it, and every rib of the shell is a piece of its own.
  const turns = s.mid ? 3.1 : 2.3, ribs = s.mid ? 17 : 11, far = 4.55, end = 0.34 * TAU, n = Math.round(turns * ribs);
  const on = (k: number): V3 => { const back = (1 - k) * turns, d = far * 2 ** -back, a = end - back * TAU; return [Math.cos(a) * d, 7.1 + Math.sin(a) * d, 0]; };
  const wide = (k: number) => 0.45 * far * 2 ** -((1 - k) * turns);
  for (let i = 0; i < n; i++) {
    const k0 = i / n, k1 = (i + 1) / n, kc = (k0 + k1) / 2, t = (1 - k1) * turns, shade = SHELL[Math.min(4, Math.max(0, Math.round(4 - t * 1.5)))];
    s.tube([on(Math.max(0, k0 - 0.3 / n)), on(k0), on(kc), on(k1), on(Math.min(1, k1 + 0.3 / n))], [wide(k0) * 0.72, wide(k0) * 0.95, wide(kc) * 1.08, wide(k1) * 0.95, wide(k1) * (i === n - 1 ? 0.95 : 0.72)], flood(i % 2 ? shade : lighter(shade, 0.16)), { seg: 16, caps: i === n - 1 ? 'none' : 'flat', shade: [0.86, 1.06] });
  }
  // The heart of it is amber, and glows slowly.
  s.both(() => s.ball(0, 7.1, 0, [0.62, 0.62, 0.95], { c: 0xffb347, glow: Glow.pulse }, { seg: 14 }));
  // The mouth of the shell, with a thick lip, and the dark inside.
  const [x, y] = on(1), lip = wide(1);
  s.at(x, y, 0, () => {
    s.lathe(0, 0, 0, [[lip * 0.84, -0.1], [lip * 0.95, -0.35], [lip * 1.17, 0], [lip * 1.13, 0.42], [lip * 0.92, 0.5], [lip * 0.84, 0.1], [lip * 0.84, -0.1]], flood(0xd9cdb0), { seg: 22 });
    s.cyl(0, -0.25, 0, lip * 0.9, lip * 0.9, 0.2, 0x27304c, { seg: 18 });
  }, { rz: end });
  // The rock that it came out of, in layers, with smaller shells in it.
  for (const [w, h, d, up, turn, c] of [[15.5, 1.5, 10, 0, 0.05, darker(ROCK, 0.15)], [13, 1.5, 8, 1.3, -0.07, ROCK], [9.6, 1.5, 6, 2.6, 0.06, lighter(ROCK, 0.14)]]) s.at(0, up - 0.2, 0, () => s.box(0, 0, 0, w, h + 0.1, d, c, { bevel: 0.32, taper: [0.93, 0.9] }), { ry: turn });
  for (const side of [-1, 1]) { s.at(side * 4.3, 3.2, 0.2, () => s.box(0, 0, 0, 3, 2.7, 4.6, lighter(ROCK, 0.06), { bevel: 0.3, taper: [0.55, 0.62], lean: [-side * 0.5, 0] }), { ry: side * 0.16 }); s.at(side * 6.4, 1.1, 2.4, () => s.box(0, 0, 0, 2.2, 1.9, 2.4, darker(ROCK, 0.08), { bevel: 0.26, taper: 0.6 }), { ry: side * 0.5 }); }
  const small = (px: number, py: number, pz: number, size: number, turn: number) => s.at(px, py, pz, () => {
    const at = (k: number): V3 => { const d = size * 2 ** (-(1 - k) * 2), a = k * 2 * TAU; return [Math.cos(a) * d * 0.66, Math.sin(a) * d * 0.66, 0]; }, m = s.fine ? 30 : 18;
    s.tube(Array.from({ length: m }, (_, i) => at(i / (m - 1))), Array.from({ length: m }, (_, i) => size * 0.32 * 2 ** (-(1 - i / (m - 1)) * 2)), 0xd9cdb0, { seg: 7 });
  }, { rz: turn });
  if (s.mid) { small(-4.6, 0.72, 4.72, 0.62, 0.4); small(3.3, 2.08, 3.72, 0.5, 2.1); small(5.5, 0.66, 4.62, 0.42, 1.2); small(-2.4, 2.02, 3.78, 0.4, 3.3); small(0.9, 0.7, 4.84, 0.5, 5); }
  // Rubble round it, as nobody has swept up since the digging.
  for (let i = 0; i < (s.mid ? 14 : 5); i++) { const a = r() * TAU, size = 0.35 + r() * 0.75; s.at(Math.sin(a) * (7.4 + r() * 1.2), -0.1, Math.cos(a) * (5.2 + r() * 1.4), () => s.box(0, 0, 0, size * 1.3, size, size, r() < 0.5 ? ROCK : darker(ROCK, 0.18), { bevel: 0.09, taper: 0.7 }), { ry: r() * 6 }); }
  if (s.mid) s.at(6.9, 0, 5.6, () => { s.cyl(0, 0, 0, 0.09, 0.09, 2.3, C.wood, { seg: 7 }); s.tube([[-1, 2, 0], [0, 2.35, 0], [1, 2, 0]], [0.06, 0.16, 0.06], metal(0x9fa8b2, 0.6), { seg: 6, smooth: 7 }); }, { rz: 0.5, rx: -0.3 });
}

const DUCK = 0xffd21f, BEAK = 0xff8a2b, TUB = 0xf3f6f8, FOAM = 0xffffff;

/** The giant rubber duck, in a bath of its own that is full to the brim. 14 m tall. */
export function duckIdol(s: Sculpt) {
  const r = rng(17), yellow = flood(DUCK), rubber = (c: number): Paint => ({ c, glow: Glow.flood, shine: 0.25 });
  // A round tub on four golden feet, pink outside.
  s.lathe(0, 0, 0, [[0, 0.75], [5, 0.75], [6.2, 1.4], [6.75, 2.6], [6.9, 3.5], [7.25, 3.62], [7.3, 3.95], [7, 4.08], [6.55, 3.95], [6.45, 3.3]], rubber(0xf59bb6), { seg: 34, shade: [0.84, 1.05] });
  s.lathe(0, 0, 0, [[6.9, 3.52], [7.25, 3.6], [7.34, 3.85], [7.2, 4.05], [6.85, 4.1], [6.5, 3.95]], rubber(TUB), { seg: 34 });
  for (const a of [0.62, 2.2, 4.08, 5.66]) s.at(Math.sin(a) * 5.6, 0, Math.cos(a) * 5.6, () => { s.ball(0, 1.15, 0, [0.75, 0.95, 0.75], metal(0xf0b63a, 0.6), { seg: 10 }); s.ball(0, 0.35, 0.4, [0.7, 0.45, 0.85], metal(0xf0b63a, 0.6), { seg: 10 }); }, { ry: a });
  s.cyl(0, 3.45, 0, 6.6, 6.6, 0.14, { c: 0x6fd3ee, shine: 0.6 }, { seg: 30 });
  // Foam all round the duck, some of it over the edge.
  for (let i = 0; i < (s.mid ? 42 : 16); i++) { const a = (i / (s.mid ? 42 : 16)) * 6.28 + r() * 0.2, d = 4.9 + r() * 1.7, size = 0.45 + r() * 0.75; s.ball(Math.sin(a) * d, 3.65 + r() * 0.35, Math.cos(a) * d, size, i % 7 === 3 ? 0xdff3fb : FOAM, { seg: 8 }); }
  for (const [a, down] of [[0.35, 1], [0.5, 2.1], [-1.1, 1.2], [2.5, 1.5], [-0.25, 0.7], [0.2, 2.9]]) s.ball(Math.sin(a) * 7.05, 4 - down, Math.cos(a) * 7.05, 0.72 - down * 0.1, FOAM, { seg: 8 });
  s.moving(Motion.bob, [0, 3.5, 0], () => {
    // Round and hollow, with a tail that turns up.
    s.ball(0, 5.15, -0.35, [4.05, 2.75, 4.7], yellow, { seg: 26, pow: 2.15, shade: [0.82, 1.04], bend: (x, y, z) => [x, z < -1.5 ? y + ((-z - 1.5) / 3) ** 2 * 1.5 : y, z] });
    s.both(() => { s.at(3.7, 5.5, -0.7, () => s.ball(0, 0, 0, [0.85, 1.55, 2.5], rubber(darker(DUCK, 0.06)), { seg: 14, bend: (x, y, z) => [x, z < 0 ? y + z * z * 0.16 : y, z] }), { rz: 0.16, ry: -0.14 }); });
    s.ball(0, 9.9, 1.35, [3.05, 2.95, 2.95], yellow, { seg: 26, shade: [0.88, 1.04] });
    s.cyl(0, 6.7, 1.1, 2.75, 2.35, 1.2, yellow, { seg: 22, bevel: 0.3 });
    // The beak, a little open, as if it were about to say something wise.
    s.ball(0, 9.62, 4.5, [1.55, 0.5, 1.5], rubber(BEAK), { seg: 16, pow: 2.4, bend: (x, y, z) => [x, y + (z > 0 ? z * z * 0.12 : 0), z] });
    s.ball(0, 8.98, 4.2, [1.2, 0.34, 1.15], rubber(darker(BEAK, 0.14)), { seg: 14, pow: 2.4 });
    s.both(() => { s.ball(1.32, 10.75, 3.62, [0.56, 0.72, 0.44], C.ink, { seg: 14 }); s.ball(1.2, 11.02, 4, [0.2, 0.24, 0.14], C.white, { seg: 8 }); s.ball(2.1, 9.35, 3.55, [0.5, 0.34, 0.24], 0xffab3d, { seg: 8 }); });
    s.at(0, 12.55, 0.9, () => s.tube([[0, 0, 0.3], [0.1, 0.75, 0.15], [0, 1.15, -0.55]], [0.5, 0.36, 0.06], yellow, { seg: 8, smooth: 6 }));
  });
  // The tap behind it, which has never been turned off.
  s.tube([[0, 3.2, -7.4], [0, 6.6, -7.5], [0, 7.5, -6.6], [0, 6.9, -5.9]], [0.42, 0.42, 0.42, 0.5], metal(0xf0b63a, 0.7), { seg: 10, smooth: 12 });
  for (const side of [-1, 1]) s.at(side * 1.25, 5.1, -7.45, () => { s.cyl(0, 0, 0, 0.2, 0.2, 0.6, metal(0xf0b63a, 0.7), { seg: 8 }); s.ball(0, 0.75, 0, [0.5, 0.3, 0.5], side < 0 ? 0xe8604c : 0x4aa8e0, { seg: 10 }); });
  s.box(0, 4.9, -7.45, 3, 0.35, 0.4, metal(0xf0b63a, 0.7), { bevel: 0.1 });
  // A bar of soap on the floor, and a long brush that leans on the tub.
  if (s.mid) {
    s.at(7.5, 0, 3.9, () => s.box(0, 0, 0, 1.5, 0.5, 1, 0x9fe0c8, { bevel: 0.2 }), { ry: 0.5 });
    s.at(-7.6, 0, 3, () => { s.cyl(0, 0, 0, 0.14, 0.12, 4.6, C.woodLight, { seg: 8 }); s.box(0, 4.3, 0, 0.55, 1.7, 0.4, C.woodLight, { bevel: 0.14 }); s.box(0, 4.45, 0.36, 0.44, 1.4, 0.35, C.cream, { bevel: 0.06 }); }, { rz: -0.2, rx: -0.16, ry: -0.9 });
  }
}

const CHEESE = 0xf6c445, PASTE = 0xffdf7e, RIND = 0xd98f35, MOULD = 0x5f9c8a, STINK = 0x9ccf3a;

/** The big stinky cheese: a whole wheel, ripe beyond measure, with a slice taken out of the front. The smell stands 13 m high. */
export function cheeseIdol(s: Sculpt) {
  const r = rng(23), R = 6.3, H = 6.2, up = 0.75, seg = s.mid ? 40 : 22;
  // On a round board with a handle, like any other cheese.
  s.cyl(0, 0, 0, 7.5, 7.6, 0.7, C.wood, { seg: 32, bevel: 0.14 });
  s.cyl(0, 0.66, 0, 7.1, 7.05, 0.1, C.woodLight, { seg: 32 });
  // The wheel, without a slice of about a seventh to the right of the front.
  const open = [0.1, 1.06], arc = Math.PI * 2 - (open[1] - open[0]);
  const side: [number, number][] = [[R - 0.4, 0], [R + 0.12, 0.45], [R + 0.3, H * 0.4], [R + 0.16, H * 0.72], [R - 0.16, H - 0.34]], top: [number, number][] = [[R - 0.16, H - 0.34], [R - 0.75, H + 0.02], [R * 0.6, H + 0.1], [0, H]];
  s.at(0, up, 0, () => {
    // Its rind runs over the edge here and there, so the side and the top are two colours.
    s.lathe(0, 0, 0, side, flood(RIND), { seg, arc, from: open[1], shade: [0.84, 1.04] });
    s.lathe(0, 0, 0, top, flood(CHEESE), { seg, arc, from: open[1] });
    for (let i = 0; i < (s.mid ? 15 : 7); i++) { const a = open[1] + 0.25 + ((i + r() * 0.5) / (s.mid ? 15 : 7)) * (arc - 0.45), long = 0.9 + r() * 2.5; s.tube([[Math.sin(a) * (R - 0.8), H - 0.05, Math.cos(a) * (R - 0.8)], [Math.sin(a) * (R - 0.05), H - 0.25, Math.cos(a) * (R - 0.05)], [Math.sin(a) * (R + 0.22), H - long, Math.cos(a) * (R + 0.22)]], [0.55, 0.5, 0.42], flood(CHEESE), { seg: 8, smooth: 6 }); }
    // The cut faces, paler, with holes in them.
    for (const [a, side] of [[open[0], 1], [open[1], -1]]) s.at(0, 0, 0, () => {
      s.box(-side * 0.12, 0.05, R / 2 - 0.05, 0.28, H - 0.16, R - 0.12, flood(PASTE), { bevel: 0.06 });
      for (const [y, z, size] of [[1.3, 4.7, 0.62], [3.9, 3.9, 0.85], [2.3, 2.7, 0.55], [5, 5.3, 0.42], [1, 1.7, 0.4], [4.7, 1.6, 0.5], [2.9, 5.5, 0.36]]) s.at(side * 0.02, y, z, () => s.ball(0, 0, 0, [0.06, size, size * 1.05], darker(CHEESE, 0.22), { seg: 12 }));
    }, { ry: a });
    // Holes in the top, and mould that has come to stay.
    for (const [x, z, size] of [[-2.6, 1.2, 0.85], [1.1, -2.9, 0.95], [-0.9, -0.6, 0.5], [3.4, -1.3, 0.6], [-3.5, -2.3, 0.6], [-1.3, 3.9, 0.55]]) s.ball(x, H + 0.07, z, [size, 0.07, size], darker(CHEESE, 0.24), { seg: 12 });
    for (let i = 0; i < (s.mid ? 22 : 8); i++) { const a = open[1] + 0.3 + r() * (arc - 0.5), y = 0.6 + r() * (H - 2), size = 0.35 + r() * 0.65; s.ball(Math.sin(a) * (R + 0.1), y, Math.cos(a) * (R + 0.1), [size, size * 0.8, size * 0.34], i % 3 ? MOULD : lighter(MOULD, 0.3), { seg: 8 }); }
    for (const [x, z, size] of [[-4.1, 0.1, 0.8], [2.6, -3.9, 0.9], [-1.9, -4.2, 0.6]]) s.ball(x, H, z, [size, 0.22, size * 0.8], MOULD, { seg: 9 });
  });
  // The slice lies on the board in front of it, for whoever dares.
  s.at(3.3, up, 5.2, () => s.lathe(0, 0, -2, [[0, 0], [2.9, 0], [3.1, 0.8], [2.9, 1.5], [0, 1.5]], flood(PASTE), { seg: 8, arc: 0.8, from: -0.4 }), { ry: 0.6 });
  // What can be smelled from here to the sea. It wavers in the wind.
  for (const [i, [x, z, tall, size]] of ([[-2.9, 0.3, 5.6, 0.44], [0.4, -1.8, 6.6, 0.52], [3, 0.1, 5, 0.4]] as const).entries()) s.moving(Motion.sway, [x, up + H, z], () => {
    const m = s.mid ? 16 : 9;
    s.tube(Array.from({ length: m }, (_, k) => { const t = k / (m - 1); return [x + Math.sin(t * 8 + i * 2) * (0.35 + t * 0.6), up + H + 0.5 + t * tall, z + Math.cos(t * 5 + i) * 0.3] as V3; }), Array.from({ length: m }, (_, k) => size * Math.sin(0.25 + (k / (m - 1)) * 2.7) + 0.05), { c: i === 1 ? lighter(STINK, 0.2) : STINK, glow: Glow.lamp }, { seg: 8 });
  });
  // Flies, on their rounds.
  if (s.mid) for (const [y, d, size] of [[9.4, 3.4, 1], [11.2, 2.2, 0.8], [8.3, 5, 1.1], [10.3, 4.2, 0.9]]) s.moving(Motion.spinY, [0, y, 0], () => s.at(Math.sin(y * 3) * d, y, Math.cos(y * 3) * d, () => { s.ball(0, 0, 0, [0.17, 0.15, 0.24], C.ink, { seg: 7 }); s.both(() => s.ball(0.2, 0.13, -0.06, [0.2, 0.03, 0.12], 0xdfe9ef, { seg: 6 })); }, { s: size }));
}

/** A round court of flagstones with a ring of colour in it and the sign of its god in the middle, which glows at night. 24 m across. */
const court = (stone: number, colour: number, sign: (s: Sculpt, paint: Paint) => void, skew: number) => (s: Sculpt) => {
  const r = rng(stone & 255);
  s.cyl(0, -0.12, 0, 12, 11.9, 0.16, darker(stone, 0.22), { seg: 40, bevel: 0.03 });
  const rings = s.mid ? [[3.2, 5, 12], [5.1, 6.9, 18], [7.7, 9.6, 24], [9.7, 11.6, 30]] : [[3.2, 6.9, 8], [7.7, 11.6, 12]];
  for (const [a, b, n] of rings) for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n) * 6.283, mid = (a + b) / 2, wide = (mid * 6.283) / n - 0.14;
    s.at(Math.sin(at) * mid, 0, Math.cos(at) * mid, () => s.box(0, 0, 0, wide, 0.052 + r() * 0.014, b - a - 0.08, mix(stone, r() < 0.5 ? C.white : darker(stone, 0.5), r() * 0.25), { bevel: 0.03, taper: [1, 1] }), { ry: at + (r() - 0.5) * skew });
  }
  s.lathe(0, 0, 0, [[7.6, 0], [7.6, 0.066], [7, 0.066], [7, 0]], colour, { seg: 40 });
  s.cyl(0, 0, 0, 3.05, 3, 0.055, lighter(stone, 0.3), { seg: 28, bevel: 0.02 });
  s.at(0, 0.04, 0, () => sign(s, { c: lighter(colour, 0.12), glow: Glow.lamp }));
};

/** A spiral. */
export const helixCourt = court(0xa9b0bd, 0x4f78c9, (s, p) => { const m = 40; s.tube(Array.from({ length: m }, (_, i) => { const t = i / (m - 1), a = t * 15.7, d = 0.12 + t * 2.1; return [Math.cos(a) * d, 0, Math.sin(a) * d] as V3; }), Array.from({ length: m }, (_, i) => 0.1 + (i / m) * 0.16), p, { seg: 6, flat: 0.25 }); }, 0.03);
/** A duck, from the side. */
export const duckCourt = court(0xe3d5b0, 0xffc21a, (s, p) => {
  s.cyl(0.15, 0, 0.55, 1.35, 1.3, 0.05, p, { seg: 20, flat: 0.66 });
  s.cyl(-0.75, 0, -0.75, 0.85, 0.82, 0.055, p, { seg: 18 });
  s.at(-1.75, 0, -0.65, () => s.box(0, 0, 0, 0.75, 0.05, 0.42, { c: 0xff8a2b, glow: Glow.lamp }, { bevel: 0.02 }));
  s.at(1.5, 0, 0.1, () => s.box(0, 0, 0, 0.5, 0.05, 0.8, p, { bevel: 0.02 }), { ry: -0.5 });
  s.cyl(-0.9, 0.05, -0.9, 0.13, 0.13, 0.03, C.ink, { seg: 8 });
}, 0.05);
/** A slice of cheese with holes in it. */
export const cheeseCourt = court(0xcfc39a, 0x86b52f, (s, p) => {
  s.lathe(0, 0, 1.7, [[3.6, 0], [3.6, 0.05], [0, 0.05]], { c: CHEESE, glow: Glow.lamp }, { seg: 10, arc: 0.95, from: Math.PI - 0.475 });
  for (const [x, z, size] of [[0.1, -0.9, 0.42], [-0.55, -1.4, 0.24], [0.15, 0.1, 0.22], [0.75, -1.35, 0.2]]) s.cyl(x, 0.05, z, size, size, 0.02, p, { seg: 10 });
}, 0.12);
/** Candles that people have left: a few on a low step, burning day and night. 1.6 m wide. */
export function prayerCandles(s: Sculpt) {
  const r = rng(5);
  s.box(0, 0, 0, 1.6, 0.16, 0.8, C.stoneDark, { bevel: 0.05 });
  for (let i = 0; i < (s.mid ? 9 : 4); i++) {
    const x = -0.62 + (i % 5) * 0.31 + r() * 0.06, z = i < 5 ? -0.16 : 0.18, h = 0.16 + r() * 0.34, w = 0.06 + r() * 0.03;
    s.cyl(x, 0.15, z, w, w * 0.94, h, [C.cream, 0xf3d9bd, 0xe9c9c0][i % 3], { seg: 8, bevel: 0.01 });
    s.ball(x, 0.15 + h + 0.09, z, [0.035, 0.085, 0.035], lit(0xffc860, Glow.always), { seg: 6 });
  }
}
