import { C, darker, Glow, lighter, lit, metal, mix, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { HULLS, STAGES, type Hull, type ShipType } from './hulls';

/** The ships. All of them come from one drawing: what differs is the size, the colours and how much is on board. */

interface Look { below: number; side: number; stripe: number; trim: number; deck: number; sail: number; flag: number }
const LOOKS: Record<ShipType, Look> = {
  tub: { below: 0x6b5a4c, side: 0x7fa3a0, stripe: 0xc98f5a, trim: 0xb7a88c, deck: 0xb08a5a, sail: 0xe3d6b4, flag: C.orange },
  sloop: { below: 0x9c4a3a, side: 0xf0e6cf, stripe: C.blue, trim: C.wood, deck: C.woodLight, sail: C.cream, flag: C.blue },
  brig: { below: 0x54413a, side: 0xa8683a, stripe: C.red, trim: C.cream, deck: 0xcf9d63, sail: C.cream, flag: C.red },
  galleon: { below: 0x4a3a38, side: 0x8a5230, stripe: C.teal, trim: C.gold, deck: 0xc9965c, sail: C.cream, flag: C.teal },
  pirate: { below: 0x2c2630, side: 0x453a44, stripe: 0x8c2f38, trim: 0x9b8a6a, deck: 0x84664a, sail: 0x35313c, flag: 0x1d1b22 },
  'pirate-galleon': { below: 0x28222b, side: 0x3c323c, stripe: 0xa3303a, trim: C.brass, deck: 0x7d6047, sail: 0x2e2a36, flag: 0x1d1b22 },
};

/** Which kinds are after everybody else's cargo. */
const isPirate = (type: ShipType) => type.startsWith('pirate');

/** Half the width of the hull, by how far along it is (0 at the stern) and how high. */
function widthAt(h: Hull, z: number, y: number): number {
  const u = z / h.length + 0.5;
  const bow = Math.max(0, (u - 0.52) / 0.48), stern = Math.max(0, (0.22 - u) / 0.22);
  const up = Math.max(0, Math.min(1, (y + h.draft) / (h.draft + h.deck * 0.6)));
  // Sharper below than above, and drawn in a little towards the rail.
  const plan = (1 - Math.min(1, bow) ** (1.7 + up * 0.9)) * (1 - 0.2 * stern ** 2 - 0.35 * stern ** 3 * (1 - up));
  return Math.max(0.02, (h.beam / 2) * plan * (0.1 + 0.9 * Math.sqrt(up)) * (1 - 0.05 * Math.max(0, y - h.deck * 0.6)));
}

/** The top of the side: up at the raised deck, and rising towards the bow. */
function railAt(h: Hull, z: number): number {
  const bow = Math.max(0, z / (h.length / 2) - 0.45) / 0.55;
  return (z < h.aft && h.poop > h.deck ? h.poop : h.deck) + h.rail + bow * bow * h.deck * 0.45;
}
const keelAt = (h: Hull, z: number) => -h.draft + Math.max(0, z / (h.length / 2) - 0.62) ** 2 * h.draft * 6;

/** `stage` is how far it has been built, up to STAGES - 1 for a ship that can sail. Sails are extra. */
export function ship(s: Sculpt, type: ShipType, stage = STAGES - 1) {
  const h = HULLS[type], look = LOOKS[type], L = h.length, end = L / 2, big = h.length > 20;
  const timber = 0xc79a62;
  const done = stage === STAGES - 1;

  // The keel, with its stem and sternpost.
  s.tube(Array.from({ length: 9 }, (_, i) => { const z = -end * 0.97 + (i / 8) * L * 0.97; return [0, keelAt(h, z) - 0.05, z] as const; }), h.beam * 0.035, done ? look.below : timber, { seg: 6 });
  const stem = (top: number): V3[] => [[0, keelAt(h, end * 0.9), end * 0.9], [0, 0, end * 0.985], [0, top, end * 1.04]];
  s.tube(stem(railAt(h, end) + 0.15), h.beam * 0.035, done ? look.trim : timber, { seg: 6 });
  s.box(0, -h.draft, -end * 0.97, h.beam * 0.05, h.draft + (stage > 1 ? h.poop : h.deck), 0.3, done ? look.below : timber, { bevel: 0.03 });
  if (stage === 0) return;

  if (stage < 3) {
    // Ribs, waiting for their planks.
    const ribs = Math.round(L / 1.5);
    for (let i = 1; i < ribs; i++) {
      const z = -end * 0.95 + (i / ribs) * L * 0.93, top = h.deck + h.rail, low = keelAt(h, z);
      s.tube(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * 2 - 1, y = low + (top - low) * Math.abs(a) ** 1.7; return [Math.sign(a) * widthAt(h, z, y) * (a ? 1 : 0) * 0.97, y, z] as const; }), 0.1 + h.beam * 0.008, i % 2 ? timber : darker(timber, 0.1), { seg: 5 });
    }
  }
  /** One band of the hull, on both sides, between two heights. */
  const band = (from: (z: number) => number, to: (z: number) => number, paint: Paint, inside: Paint, out = 0, z0 = -end, z1 = end * 0.995) => {
    for (const k of [1, -1]) s.cloth(Math.round(L * 1.3), 4, (u, v) => {
      const z = z0 + (z1 - z0) * u, y = from(z) + (to(z) - from(z)) * v;
      return [k * (widthAt(h, z, y) + out), y, z + Math.max(0, z / end - 0.7) * (y / h.deck) * 0.5];
    }, k > 0 ? inside : paint, { back: k > 0 ? paint : inside });
  };
  const low = (z: number) => keelAt(h, z), water = () => 0.12;
  if (stage === 1) return;
  if (stage === 2) {
    band(low, () => h.deck * 0.55, timber, darker(timber, 0.2));
    return;
  }
  band(low, water, look.below, look.below);
  const under = (z: number) => railAt(h, z) - h.rail * 1.05;
  band(water, under, done ? look.side : timber, look.deck);
  band(under, (z) => railAt(h, z), done ? look.stripe : timber, darker(look.deck, 0.12));
  // Mouldings along the side, and the rail on top of it.
  for (const k of [1, -1]) {
    const along = (y: (z: number) => number, r: number, paint: Paint, out = 0.03) => {
      const n = s.fine ? 34 : 18;
      s.tube(Array.from({ length: n + 1 }, (_, i) => { const z = -end + (i / n) * L * 0.995, at = y(z); return [k * (widthAt(h, z, at) + out), at, z + Math.max(0, z / end - 0.7) * (at / h.deck) * 0.5] as const; }), r, paint, { seg: 5 });
    };
    along((z) => railAt(h, z), 0.09, look.trim, 0);
    along(under, 0.06, look.trim);
    if (big) along(() => h.deck * 0.45, 0.07, darker(look.side, 0.25));
  }

  // The deck, in planks.
  const strips = s.fine ? 12 : s.mid ? 4 : 1;
  const deck = (y: number, z0: number, z1: number) => {
    for (let i = 0; i < strips; i++) s.cloth(10, 1, (u, v) => {
      const z = z0 + (z1 - z0) * u;
      return [((i + v) / strips - 0.5) * 2 * widthAt(h, z, y) * 0.985, y, z];
    }, i % 2 ? look.deck : darker(look.deck, 0.09), {});
  };
  deck(h.deck, h.poop > h.deck ? h.aft - 0.1 : -end, end * 0.97);
  // The flat stern, with windows on the larger ones.
  const back = -end + 0.02;
  s.cloth(8, 6, (u, v) => { const y = keelAt(h, -end) + (railAt(h, -end) - keelAt(h, -end)) * v; return [(u - 0.5) * 2 * widthAt(h, -end, y), y, back]; }, done ? look.side : timber);
  if (big && done) {
    const w = widthAt(h, -end, h.deck);
    for (const row of h.poop > 4 ? [h.deck + 0.4, h.deck - 1.1] : [h.deck + 0.05]) {
      s.box(0, row - 0.22, back - 0.12, w * 1.75, 0.14, 0.4, look.trim, { bevel: 0.04 });
      for (const x of [-1.2, -0.4, 0.4, 1.2]) s.box(x * w * 0.52, row, back - 0.06, w * 0.3, 0.85, 0.12, { c: 0xffd27a, glow: Glow.window }, { bevel: 0.05 });
      s.box(0, row + 0.95, back - 0.12, w * 1.75, 0.12, 0.4, look.trim, { bevel: 0.04 });
    }
  }
  if (!done) return;

  if (h.poop > h.deck) {
    deck(h.poop, -end, h.aft);
    // The wall under the raised deck, a door in it, and stairs up on both sides.
    const w = widthAt(h, h.aft, h.deck) * 0.98, up = h.poop - h.deck;
    s.box(0, h.deck, h.aft, w * 2, up, 0.16, look.side, { bevel: 0.03 });
    if (up > 1.1) {
      s.box(0, h.deck, h.aft + 0.08, 0.95, Math.min(1.85, up - 0.15), 0.1, darker(look.side, 0.35), { bevel: 0.03 });
      if (s.mid) for (const x of [-1.3, 1.3]) s.box(x, h.deck + up * 0.42, h.aft + 0.08, 0.5, 0.5, 0.1, { c: 0xffd27a, glow: Glow.window }, { bevel: 0.03 });
    }
    const steps = Math.max(2, Math.round(up / 0.33));
    for (const k of [1, -1]) for (let i = 0; i < steps; i++) s.box(k * (w - 0.62), h.deck + (i * up) / steps, h.aft + 0.14 + (steps - i - 0.5) * 0.27, 0.85, up / steps, 0.3, i % 2 ? look.deck : darker(look.deck, 0.1), { bevel: 0.02 });
    // Its rail, open where the stairs come up.
    s.box(0, h.poop + 0.72, h.aft - 0.05, (w - 1.15) * 2, 0.1, 0.14, look.trim, { bevel: 0.03 });
    if (s.mid) for (let i = 0, n = Math.round(w * 2.4); i <= n; i++) s.cyl(((i / n) * 2 - 1) * (w - 1.2), h.poop, h.aft - 0.05, 0.05, 0.04, 0.75, look.trim, { seg: 6 });
  }

  // The wheel, a lantern at the stern and a hatch amidships.
  s.at(0, h.poop, h.helm + 0.75, () => {
    s.box(0, 0, 0, 0.22, 0.85, 0.3, C.woodDark, { bevel: 0.03 });
    s.at(0, 1, -0.2, () => {
      s.tube(Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * Math.PI * 2) * 0.48, Math.sin((i / 14) * Math.PI * 2) * 0.48, 0] as const), 0.045, C.wood, { closed: true, seg: 6 });
      if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => s.cyl(0, -0.66, 0, 0.026, 0.026, 1.32, C.woodDark, { seg: 5 }), { rz: (i * Math.PI) / 4 });
    });
  });
  for (const x of big ? [-h.beam * 0.26, h.beam * 0.26] : [0]) {
    s.cyl(x, railAt(h, -end), back + 0.1, 0.05, 0.05, 0.6, C.ink, { seg: 6 });
    s.box(x, railAt(h, -end) + 0.6, back + 0.1, 0.34, 0.46, 0.34, lit(isPirate(type) ? 0x9dffb0 : C.lampLight), { taper: 1.2, bevel: 0.04 });
    s.box(x, railAt(h, -end) + 1.06, back + 0.1, 0.5, 0.18, 0.5, C.ink, { taper: 0.3, bevel: 0.03 });
  }
  const hatch = h.masts.length > 1 ? (h.masts[0].z + h.masts[1].z) / 2 : h.masts[0].z - 2.6;
  const hw = h.half * 0.45;
  s.box(0, h.deck, hatch, hw * 2, 0.12, hw * 1.6, darker(look.trim, 0.2), { bevel: 0.03 });
  if (s.mid) for (let i = -2; i <= 2; i++) { s.box(i * hw * 0.36, h.deck + 0.1, hatch, 0.08, 0.05, hw * 1.4, C.ink, { bevel: 0 }); s.box(0, h.deck + 0.11, hatch + i * hw * 0.29, hw * 1.8, 0.05, 0.08, C.ink, { bevel: 0 }); }

  // Masts with their yards, the lookout's basket, the flag and the ropes.
  for (const [i, m] of h.masts.entries()) {
    const main = m.h === Math.max(...h.masts.map((q) => q.h)), foot = m.z < h.aft ? h.poop : h.deck;
    s.cyl(0, foot, m.z, 0.012 * m.h + 0.06, 0.07, m.h - foot, C.wood, { seg: 10 });
    for (const y of yardsOf(type, i)) s.at(0, y.y, m.z + 0.22, () => { s.cyl(0, -y.w / 2, 0, 0.07, 0.07, y.w, C.woodDark, { seg: 7 }); }, { rz: Math.PI / 2 });
    if (main && big) s.lathe(0, m.h * 0.76, m.z, [[0.1, 0], [0.62, 0.05], [0.78, 0.75], [0.7, 0.75], [0.56, 0.12], [0.1, 0.12]], C.wood, { seg: 12 });
    const flag = [0, m.h - 0.05, m.z] as const;
    s.ball(0, m.h, m.z, 0.12, look.trim, { seg: 8 });
    if (main) s.moving(Motion.flag, flag, () => {
      s.cloth(8, 2, (u, v) => [0, m.h - 0.1 - v * 1.05 * (1 - u * 0.25), m.z - 0.08 - u * 2.1], look.flag);
      if (isPirate(type) && s.mid) for (const k of [0.03, -0.03]) skull(s, k, m.h - 0.55, m.z - 0.8, 0.3, 'side');
    });
    if (!s.mid) continue;
    // Shrouds from the sides up to the mast, with rungs to climb.
    for (const k of [1, -1]) {
      const feet = [-1.1, 0, 1.1].map((d) => { const z = m.z - 0.6 + d * (big ? 1 : 0.7), y = railAt(h, z); return [k * widthAt(h, z, y), y, z] as const; }), top = [k * 0.12, m.h * 0.74, m.z] as const;
      for (const f of feet) s.tube([f, top], 0.028, C.ink, { seg: 4, caps: 'none' });
      if (s.fine) for (let r = 1; r < 9; r++) { const t = r / 11, a = feet[0], b = feet[2]; s.tube([a, b].map((f) => [f[0] + (top[0] - f[0]) * t, f[1] + (top[1] - f[1]) * t, f[2] + (top[2] - f[2]) * t] as const), 0.018, C.ink, { seg: 3, caps: 'none' }); }
    }
  }
  // The bowsprit, with a line back to the first mast, and somebody to look ahead.
  const nose = railAt(h, end), first = h.masts[0];
  s.tube([[0, nose - 0.3, end * 0.86], [0, nose + L * 0.075, end + L * 0.17]], [0.16, 0.07], C.wood, { seg: 8 });
  if (s.mid) s.tube([[0, nose + L * 0.073, end + L * 0.165], [0, first.h * 0.86, first.z]], 0.025, C.ink, { seg: 4, caps: 'none' });
  if (big) figurehead(s, type, nose, end);

  // Guns along the sides, on their little carriages.
  const guns = gunsOf(type);
  for (const z of guns) for (const k of [1, -1]) {
    const x = k * (widthAt(h, z, h.deck) - 0.62);
    s.at(x, h.deck, z, () => {
      s.box(0, 0.12, 0, 0.5, 0.26, 0.75, C.woodDark, { bevel: 0.04 });
      s.at(0, 0.5, 0.05, () => s.cyl(0, -0.45, 0, 0.17, 0.12, 1.25, metal(0x39424c, 0.6), { seg: 10 }), { rx: Math.PI / 2 });
      if (s.fine) for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) s.at(a, 0.12, b, () => s.cyl(0, -0.05, 0, 0.12, 0.12, 0.1, C.ink, { seg: 8 }), { rz: Math.PI / 2 });
    }, { ry: (k * Math.PI) / 2 });
    s.box(k * (widthAt(h, z, h.deck + 0.4) + 0.02), h.deck + 0.14, z, 0.1, 0.55, 0.6, C.ink, { bevel: 0.02 });
  }
  if (type === 'tub' && s.mid) {
    // It has been mended before, by whoever was nearest.
    for (const [z, y, w, hh, c, r] of [[1.6, 0.55, 1, 0.6, C.woodLight, 0.1], [-2.2, 0.6, 1.2, 0.5, 0xc97a55, -0.12], [-0.6, 0.35, 0.7, 0.5, 0x8fa06a, 0.2]] as const) for (const k of [1, -1]) s.at(k * (widthAt(h, z, y) + 0.03), y, z, () => s.box(0, 0, 0, 0.06, hh, w, c, { centre: true, bevel: 0.015 }), { rx: r });
    s.at(0.7, h.deck, -2.7, () => { s.cyl(0, 0, 0, 0.32, 0.3, 0.5, metal(C.steelDark, 0.4), { seg: 12, open: true }); s.tube([[-0.31, 0.45, 0], [0, 0.85, 0], [0.31, 0.45, 0]], 0.02, C.ink, { seg: 4 }); });
  }
  for (const [x, z, k] of [[h.half * 0.8, h.aft + 1.4, 1], [-h.half * 0.8, h.aft + 1.2, 0.9], [-h.half * 0.72, h.aft + 2, 0.8]] as const) if (s.mid && big) s.lathe(x, h.deck, z, [[0.24 * k, 0], [0.34 * k, 0.42 * k], [0.24 * k, 0.84 * k], [0, 0.84 * k]], C.wood, { seg: 10 });
}

/** Where the guns stand, on both sides. */
export function gunsOf(type: ShipType): number[] {
  const { length, aft, fore } = HULLS[type];
  const n = length > 30 ? 6 : length > 20 ? 4 : length > 12 ? 2 : 0;
  return Array.from({ length: n }, (_, i) => aft + 2.6 + ((i + 0.5) / n) * (fore - aft - 5));
}

interface Yard { y: number; w: number; /** How far down its sail comes. */ drop: number }
/** The yards on a mast, from the lowest up. */
export function yardsOf(type: ShipType, mast: number): Yard[] {
  const { masts, beam, deck } = HULLS[type], { h, z } = masts[mast], foot = Math.max(deck, z < HULLS[type].aft ? HULLS[type].poop : deck);
  const levels = h > 18 ? [0.42, 0.68, 0.9] : h > 14 ? [0.5, 0.84] : [0.8];
  return levels.map((k, i) => {
    const y = h * k, below = i ? h * levels[i - 1] + 0.35 : foot + 2.7;
    return { y, w: beam * (levels.length === 1 ? 1.15 : 1.35 - i * 0.24), drop: y - below };
  });
}

/** One sail as it hangs from its yard: the middle of the yard is at the origin, and the wind fills it towards +z. */
export function sail(s: Sculpt, type: ShipType, { w, drop }: Yard, emblem: boolean) {
  const look = LOOKS[type], stripe = isPirate(type) ? darker(look.sail, 0.3) : mix(look.sail, look.stripe, 0.75);
  const at = (u: number, v: number, out = 0): V3 => {
    const belly = Math.sin(u * Math.PI) ** 0.7 * Math.sin((0.12 + v * 0.8) * Math.PI) * w * 0.16;
    return [(u - 0.5) * w * (0.94 + v * 0.1), -v * drop + Math.sin(u * Math.PI) * v * drop * 0.06, belly + out];
  };
  const striped = type === 'sloop' || type === 'brig', n = striped ? 5 : 1;
  for (let i = 0; i < n; i++) s.cloth(Math.ceil(12 / n), 8, (u, v) => at((i + u) / n, v), striped && i % 2 ? stripe : look.sail);
  if (type === 'tub') s.cloth(2, 2, (u, v) => at(0.62 + u * 0.18, 0.4 + v * 0.22, 0.02), 0xc97a55);
  if (!emblem) return;
  if (isPirate(type)) for (const k of [0.1, -0.06]) { const p = at(0.5, 0.45, k); skull(s, p[0], p[1], p[2], Math.min(w, drop) * 0.3, 'front'); }
  else if (type === 'galleon') {
    // The town's speech bubble.
    const p = at(0.5, 0.45), r = Math.min(w, drop) * 0.27;
    for (const k of [1, -1]) {
      s.ball(p[0], p[1], p[2] + k * 0.04 + 0.05, [r, r * 0.9, 0.1], look.stripe, { seg: 20 });
      s.slab(p[0] - r * 0.4, p[1] - r * 0.95, p[2] + 0.05, [[-r * 0.3, r * 0.4], [r * 0.35, r * 0.35], [-r * 0.45, -r * 0.45]], 0.16, look.stripe, { bevel: 0.02 });
      for (const x of [-0.42, 0, 0.42]) s.ball(p[0] + x * r, p[1], p[2] + 0.05 + k * 0.1, [r * 0.12, r * 0.12, 0.06], C.cream, { seg: 10 });
    }
  }
}

/** A sail rolled up on its yard. */
export function furled(s: Sculpt, type: ShipType, { w }: Yard) {
  const n = 9;
  s.tube(Array.from({ length: n }, (_, i) => [((i / (n - 1)) - 0.5) * w * 0.92, -0.16 + Math.sin((i / (n - 1)) * Math.PI * 4) * 0.03, 0.02] as const), Array.from({ length: n }, (_, i) => 0.1 + 0.09 * Math.sin((i / (n - 1)) * Math.PI)), LOOKS[type].sail, { seg: 7 });
}

function skull(s: Sculpt, x: number, y: number, z: number, r: number, facing: 'front' | 'side') {
  s.at(x, y, z, () => {
    for (const k of [1, -1]) s.at(0, -r * 0.35, 0, () => s.box(0, -r * 0.09, 0, r * 2.7, r * 0.2, 0.04, C.cream, { bevel: 0.01 }), { rz: k * 0.6 });
    s.ball(0, r * 0.15, 0, [r * 0.75, r * 0.68, 0.06], C.cream, { seg: 14 });
    s.box(0, -r * 0.72, 0, r * 0.78, r * 0.42, 0.08, C.cream, { bevel: 0.02 });
    for (const k of [1, -1]) for (const side of [1, -1]) s.ball(k * r * 0.28, r * 0.12, side * 0.06, [r * 0.19, r * 0.22, 0.03], 0x1d1b22, { seg: 10 });
  }, { ry: facing === 'side' ? Math.PI / 2 : 0 });
}

/** Whoever leads the way: a gull for the brig, a golden fish for the galleon, a skeleton of one for the pirates. */
function figurehead(s: Sculpt, type: ShipType, y: number, end: number) {
  const gold = metal(C.gold, 0.6), c: Paint = isPirate(type) ? 0xe9e0cc : type === 'galleon' ? gold : C.white;
  s.at(0, y - 0.75, end * 1.05, () => {
    s.ball(0, 0, 0, [0.26, 0.42, 0.62], c, { seg: 12 });
    s.ball(0, 0.36, 0.42, [0.22, 0.24, 0.3], c, { seg: 12 });
    s.box(0, 0.26, 0.74, 0.12, 0.12, 0.34, type === 'galleon' ? gold : C.orange, { taper: 0.6, bevel: 0.03 });
    s.both(() => { s.ball(0.19, 0.42, 0.5, 0.05, C.ink, { seg: 6 }); s.at(0.24, 0.08, -0.2, () => s.ball(0, 0, -0.3, [0.07, 0.24, 0.6], lighterOf(c), { seg: 10 }), { rx: 0.35, ry: -0.2 }); });
  }, { rx: -0.35 });
}
const lighterOf = (p: Paint): Paint => (typeof p === 'number' ? lighter(p, 0.15) : p);
