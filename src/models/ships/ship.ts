import { TILE } from '../fine/tiles';
import { C, darker, lighter, lit, metal, mix, type Paint } from '../kit/paint';
import { Motion, type V3 } from '../kit/sculpt';
import { window } from '../world/parts';
import type { Shipwright } from './wright';
import { gunsOf, HULLS, STAGES, type Hull, type ShipType } from './hulls';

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

/** The top of the side: up at the raised deck, with a curve down to the main one, and rising boldly towards both ends. */
function railAt(h: Hull, z: number): number {
  const bow = Math.max(0, z / (h.length / 2) - 0.4) / 0.6, stern = Math.max(0, (h.aft - z) / (h.aft + h.length / 2)), t = Math.min(1, Math.max(0, (z - h.aft) / (0.5 + (h.poop - h.deck) * 0.8)));
  return h.poop + (h.deck - h.poop) * t * t * (3 - 2 * t) + h.rail + bow ** 2.1 * (0.5 + h.deck * 0.85) + stern ** 2 * (0.2 + h.deck * 0.2);
}
const keelAt = (h: Hull, z: number) => -h.draft + Math.max(0, z / (h.length / 2) - 0.62) ** 2 * h.draft * 6;

/** `stage` is how far it has been built, up to STAGES - 1 for a ship that can sail. Sails are extra. */
export function ship(s: Shipwright, type: ShipType, stage = STAGES - 1) {
  const h = HULLS[type], look = LOOKS[type], L = h.length, end = L / 2, big = h.length > 20;
  const timber = 0xc79a62;
  const done = stage === STAGES - 1;

  const grown = (z: number, y: number) => z + Math.max(0, z / end - 0.7) * (y / h.deck) * 0.5;
  // The keel, with its stem and sternpost.
  s.along(() => s.of(TILE.wood, () => s.tube(Array.from({ length: 9 }, (_, i) => { const z = -end * 0.97 + (i / 8) * L * 0.97; return [0, keelAt(h, z) - 0.05, z] as const; }), h.beam * 0.04, done ? look.below : timber, { seg: 7 })));
  const top = railAt(h, end);
  s.of(TILE.wood, () => {
    s.tube([[0, keelAt(h, end * 0.9), end * 0.9], [0, 0, end * 0.985], [0, top * 0.6, end * 1.03], [0, top + 0.08, end * 1.045]], [h.beam * 0.04, h.beam * 0.045, h.beam * 0.045, h.beam * 0.05], done ? look.trim : timber, { seg: 8, smooth: 10 });
    s.box(0, -h.draft, -end * 0.97, h.beam * 0.06, h.draft + (stage > 1 ? h.poop : h.deck), 0.34, done ? look.below : timber, { bevel: 0.03 });
  });
  if (stage === 0) return;

  if (stage < 3) {
    // Ribs, waiting for their planks.
    const ribs = Math.round(L / 1.5);
    for (let i = 1; i < ribs; i++) {
      const z = -end * 0.95 + (i / ribs) * L * 0.93, top = h.deck + h.rail, low = keelAt(h, z);
      s.tube(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * 2 - 1, y = low + (top - low) * Math.abs(a) ** 1.7; return [Math.sign(a) * widthAt(h, z, y) * (a ? 1 : 0) * 0.97, y, z] as const; }), 0.12 + h.beam * 0.008, i % 2 ? timber : darker(timber, 0.1), { seg: 5 });
    }
  }
  /** One band of the hull, on both sides, between two heights: planks that overlap a little, each in a shade of its own. */
  const band = (from: (z: number) => number, to: (z: number) => number, paint: number, planks: number) => {
    const n = s.fine ? planks : s.mid ? Math.ceil(planks / 3) : 1, lip = s.fine ? 0.06 : 0;
    for (const k of [1, -1]) for (let i = 0; i < n; i++) s.of(TILE.wood, () => s.along(() => s.cloth(Math.round(L * 1.2), lip ? 3 : 1, (u, v) => {
      // Its lower edge stands out over the plank below.
      const z = -end + L * 0.9975 * u, up = lip ? [0, 0, 0.12, 1][Math.round(v * 3)] : v, out = lip ? [0, lip, lip * 0.95, 0][Math.round(v * 3)] * Math.min(1, ((to(z) - from(z)) / n) * 5) : 0;
      const y = from(z) + ((to(z) - from(z)) * (i + up)) / n;
      return [k * (widthAt(h, z, y) + out), y, grown(z, y)];
    }, darker(paint, s.fine ? ((i * 7 + 3) % 5) * 0.028 : 0.05), { centre: [0, h.deck * 0.5, 0] })));
  };
  /** What one sees of the side from the deck. */
  const inside = (from: (z: number) => number, paint: number) => {
    for (const k of [1, -1]) s.of(TILE.wood, () => s.along(() => s.cloth(Math.round(L), 2, (u, v) => {
      const z = -end + L * 0.9975 * u, y = from(z) + (railAt(h, z) - from(z)) * v;
      return [k * (widthAt(h, z, y) - 0.07), y, grown(z, y)];
    }, paint)));
  };
  const low = (z: number) => keelAt(h, z), water = () => 0.12, rows = (high: number) => Math.max(2, Math.round(high / 0.3));
  if (stage === 1) return;
  if (stage === 2) {
    band(low, () => h.deck * 0.55, timber, rows(h.draft + h.deck * 0.55));
    return;
  }
  const under = (z: number) => railAt(h, z) - h.rail * 1.05, line = () => 0.12 + h.deck * 0.09;
  band(low, water, look.below, rows(h.draft));
  // Every ship has a bright line where the water should be.
  band(water, line, done ? look.trim : timber, 1);
  // The planks go on past the raised deck, which has more of them on top.
  const main = (z: number) => Math.min(under(z), h.deck + under(z) - under(Math.max(z, h.aft + 3)) - h.rail * 0.05);
  band(line, main, done ? look.side : timber, rows(h.deck * 0.95));
  if (h.poop > h.deck) band(main, under, done ? look.side : timber, rows(h.poop - h.deck));
  band(under, (z) => railAt(h, z), done ? look.stripe : timber, 2);
  inside(() => h.deck - 0.05, darker(look.deck, 0.14));
  // Heavy timbers along the side, and the rail on top of it.
  for (const k of [1, -1]) {
    const along = (y: (z: number) => number, r: number, paint: Paint, out = 0.03) => {
      const n = s.fine ? 40 : 18;
      s.of(TILE.wood, () => s.along(() => s.tube(Array.from({ length: n + 1 }, (_, i) => { const z = -end + (i / n) * L * 0.9975, at = y(z); return [k * (widthAt(h, z, at) + out), at, grown(z, at)] as const; }), r, paint, { seg: 6 })));
    };
    along((z) => railAt(h, z), 0.1 + h.beam * 0.006, look.trim, -0.03);
    along(under, 0.07 + h.beam * 0.004, look.trim, 0.05);
    if (big) along((z) => h.deck * 0.45 + Math.max(0, z / end - 0.45) ** 2 * h.deck * 0.5, 0.11, darker(look.side, 0.28), 0.05);
    // Knees that hold the side up from within.
    if (s.fine && done) for (let z = -end * 0.86; z < end * 0.8; z += 1.5) {
      const foot = z < h.aft ? h.poop : h.deck, at = railAt(h, z);
      if (at - foot > 0.35) s.tube([[k * (widthAt(h, z, foot) - 0.14), foot, z], [k * (widthAt(h, z, at) - 0.12), at - 0.04, z]], 0.055, darker(look.deck, 0.28), { seg: 5, caps: 'none' });
    }
  }

  // The deck, in planks.
  const deck = (y: number, z0: number, z1: number) => {
    const strips = s.fine ? Math.round(h.beam / 0.36) : s.mid ? 6 : 1;
    if (s.fine) s.cloth(12, 1, (u, v) => { const z = z0 + (z1 - z0) * u; return [(v - 0.5) * 2 * widthAt(h, z, y), y - 0.025, z]; }, darker(look.deck, 0.5));
    for (let i = 0; i < strips; i++) s.along(() => s.cloth(12, 1, (u, v) => {
      const z = z0 + (z1 - z0) * u, gap = s.fine ? 0.03 : 0;
      return [((i + gap + v * (1 - 2 * gap)) / strips - 0.5) * 2 * widthAt(h, z, y) * 0.985, y, z];
    }, darker(look.deck, ((i * 5 + 2) % 7) * 0.022), { centre: [0, -50, 0] }));
  };
  deck(h.deck, h.poop > h.deck ? h.aft - 0.1 : -end, end * 0.97);
  // The flat stern, with a crest on top, and windows with a balcony on the larger ones.
  const back = -end + 0.02, taff = railAt(h, -end), tw = widthAt(h, -end, taff);
  s.of(TILE.wood, () => s.cloth(8, 6, (u, v) => { const y = keelAt(h, -end) + (taff - keelAt(h, -end)) * v; return [(u - 0.5) * 2 * widthAt(h, -end, y), y, back]; }, done ? look.side : timber));
  // Posts at its corners.
  s.of(TILE.wood, () => s.both(() => s.tube(Array.from({ length: 9 }, (_, i) => { const y = keelAt(h, -end) + (taff - keelAt(h, -end)) * (i / 8); return [widthAt(h, -end, y) + 0.03, y, back + 0.03] as const; }), 0.1 + h.beam * 0.005, done ? darker(look.side, 0.2) : timber, { seg: 7 })));
  if (done) {
    const high = 0.3 + h.beam * 0.055;
    s.of(TILE.wood, () => s.slab(0, taff - 0.12, back - 0.02, [[-tw - 0.1, 0], [tw + 0.1, 0], [tw + 0.12, 0.2], [tw * 0.72, 0.24 + high * 0.15], [tw * 0.42, 0.2 + high * 0.75], [0, 0.2 + high], [-tw * 0.42, 0.2 + high * 0.75], [-tw * 0.72, 0.24 + high * 0.15], [-tw - 0.12, 0.2]], 0.2, look.stripe, { bevel: 0.05 }));
    if (big) for (const k of [1, -1]) s.at(0, taff + high * 0.42, back - 0.14 * k - 0.02, () => badge(s, type, high * 0.42), { ry: k > 0 ? Math.PI : 0 });
    if (s.mid) s.tube([[-tw - 0.1, taff + 0.1, back], [-tw * 0.7, taff + 0.12 + high * 0.17, back], [-tw * 0.4, taff + 0.1 + high * 0.75, back], [0, taff + 0.12 + high, back], [tw * 0.4, taff + 0.1 + high * 0.75, back], [tw * 0.7, taff + 0.12 + high * 0.17, back], [tw + 0.1, taff + 0.1, back]], 0.085, look.trim, { seg: 6, smooth: 18 });
  }
  if (big && done) {
    const w = widthAt(h, -end, h.deck), lights = h.beam > 8 ? 4 : 3;
    for (const [i, row] of (h.poop > 4 ? [h.deck + 0.95, h.deck - 0.75] : [h.deck + 0.55]).entries()) {
      const x = (n: number) => ((n + 0.5) / lights - 0.5) * w * 1.72;
      s.box(0, row - 0.72, back - 0.2, w * 1.94, 0.16, 0.62, look.trim, { bevel: 0.05 });
      for (let n = 0; n < lights; n++) window(s, x(n), row, back, (w * 1.72) / lights - 0.34, 0.98, { frame: look.trim, arch: i === 0, sill: false }, Math.PI);
      s.box(0, row + 0.66, back - 0.12, w * 1.9, 0.12, 0.42, look.trim, { bevel: 0.04 });
      if (s.fine) for (let n = 0; n <= lights; n++) s.box((n / lights - 0.5) * w * 1.72, row - 0.58, back - 0.1, 0.14, 1.26, 0.14, look.trim, { bevel: 0.03 });
      // Somewhere to stand and look back.
      if (i === 0 && s.mid) {
        s.box(0, row - 0.02, back - 0.47, w * 1.94, 0.09, 0.1, look.trim, { bevel: 0.03 });
        if (s.fine) for (let n = 0, all = Math.round(w * 5); n <= all; n++) s.lathe((n / all - 0.5) * w * 1.88, row - 0.58, back - 0.47, [[0.03, 0], [0.055, 0.16], [0.025, 0.34], [0.045, 0.56]], look.trim, { seg: 7, smooth: true });
      }
    }
  }
  if (!done) return;

  if (h.poop > h.deck) {
    deck(h.poop, -end, h.aft);
    // The wall under the raised deck, a door in it, and stairs up on both sides.
    const w = widthAt(h, h.aft, h.deck) * 0.98, up = h.poop - h.deck;
    s.of(TILE.wood, () => { for (let i = 0, n = s.fine ? Math.max(3, Math.round(up / 0.3)) : 1; i < n; i++) s.box(0, h.deck + (i * up) / n, h.aft, w * 2, up / n, 0.16, darker(look.side, (i % 3) * 0.05), { bevel: 0.03 }); });
    if (up > 1.1) {
      const high = Math.min(1.75, up - 0.2);
      s.box(0, h.deck, h.aft + 0.06, 1.15, high + 0.1, 0.12, look.trim, { bevel: 0.04 });
      s.of(TILE.wood, () => s.box(0, h.deck, h.aft + 0.1, 0.92, high, 0.12, look.stripe, { bevel: 0.03 }));
      if (s.fine) { for (const y of [0.25, 0.75]) s.box(0, h.deck + high * y, h.aft + 0.17, 0.86, 0.07, 0.02, C.ink, { centre: true, bevel: 0.008 }); s.ball(0.33, h.deck + high * 0.5, h.aft + 0.2, 0.05, metal(C.brass, 0.7), { seg: 8 }); }
      if (s.mid) for (const x of [-1.35, 1.35]) window(s, x, h.deck + up * 0.52, h.aft + 0.08, 0.55, 0.6, { frame: look.trim, sill: false });
    }
    const steps = Math.max(2, Math.round(up / 0.33));
    for (const k of [1, -1]) for (let i = 0; i < steps; i++) s.box(k * (w - 0.62), h.deck + (i * up) / steps, h.aft + 0.14 + (steps - i - 0.5) * 0.27, 0.85, up / steps, 0.3, i % 2 ? look.deck : darker(look.deck, 0.1), { bevel: 0.02 });
    // Its rail, open where the stairs come up.
    s.box(0, h.poop + 0.72, h.aft - 0.05, (w - 1.15) * 2, 0.1, 0.14, look.trim, { bevel: 0.03 });
    if (s.mid) for (let i = 0, n = Math.round(w * 2.8); i <= n; i++) s.lathe(((i / n) * 2 - 1) * (w - 1.2), h.poop, h.aft - 0.05, [[0.045, 0], [0.075, 0.2], [0.035, 0.45], [0.055, 0.74]], look.trim, { seg: 7, smooth: true });
  }

  // The wheel, a lantern at the stern and a hatch amidships.
  s.at(0, h.poop, h.helm + 0.75, () => {
    s.box(0, 0, 0, 0.22, 0.85, 0.3, C.woodDark, { bevel: 0.03 });
    s.at(0, 1, -0.2, () => {
      s.ball(0, 0, 0, 0.1, metal(C.brass, 0.7), { seg: 9 });
      s.tube(Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * Math.PI * 2) * 0.48, Math.sin((i / 14) * Math.PI * 2) * 0.48, 0] as const), 0.045, C.wood, { closed: true, seg: 6 });
      if (s.mid) for (let i = 0; i < 4; i++) s.at(0, 0, 0, () => { s.cyl(0, -0.62, 0, 0.026, 0.026, 1.24, C.woodDark, { seg: 5 }); for (const e of [-0.62, 0.62]) s.ball(0, e, 0, [0.045, 0.085, 0.045], C.wood, { seg: 7 }); }, { rz: (i * Math.PI) / 4 });
    });
  });
  for (const x of big ? [-h.beam * 0.27, h.beam * 0.27] : [0]) s.at(x, taff + (big ? 0.12 : 0.5), back - 0.05, () => {
    const light = lit(isPirate(type) ? 0x9dffb0 : C.lampLight);
    s.tube([[0, -0.2, 0], [0, 0.45, 0]], 0.05, C.ink, { seg: 6 });
    s.lathe(0, 0.42, 0, [[0.05, 0], [0.2, 0.06], [0.22, 0.12]], metal(look.trim === C.gold ? C.gold : C.brass, 0.5), { seg: 8 });
    s.cyl(0, 0.53, 0, 0.17, 0.25, 0.44, light, { seg: 8, bevel: 0.02 });
    s.lathe(0, 0.96, 0, [[0.3, 0], [0.24, 0.1], [0.1, 0.24], [0.04, 0.27], [0.06, 0.34], [0, 0.4]], metal(look.trim === C.gold ? C.gold : C.brass, 0.5), { seg: 8 });
    if (s.fine) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; s.tube([[Math.sin(a) * 0.18, 0.53, Math.cos(a) * 0.18], [Math.sin(a) * 0.26, 0.98, Math.cos(a) * 0.26]], 0.016, C.ink, { seg: 4, caps: 'none' }); }
  }, { s: big ? 1.25 : 0.9 });
  const hatch = h.masts.length > 1 ? (h.masts[0].z + h.masts[1].z) / 2 : h.masts[0].z - 2.6;
  const hw = h.half * 0.45;
  s.box(0, h.deck, hatch, hw * 1.9, 0.08, hw * 1.5, C.ink, { bevel: 0.01 });
  if (s.mid) {
    for (const k of [1, -1]) { s.box(k * hw, h.deck, hatch, 0.14, 0.2, hw * 1.6 + 0.14, darker(look.trim, 0.12), { bevel: 0.04 }); s.box(0, h.deck, hatch + k * hw * 0.8, hw * 2, 0.2, 0.14, darker(look.trim, 0.12), { bevel: 0.04 }); }
    const nx = s.fine ? 7 : 4;
    for (let i = 1; i < nx; i++) { s.box((i / nx - 0.5) * hw * 1.96, h.deck + 0.08, hatch, 0.09, 0.08, hw * 1.55, C.wood, { bevel: 0.015 }); s.box(0, h.deck + 0.09, hatch + (i / nx - 0.5) * hw * 1.56, hw * 1.95, 0.08, 0.09, C.woodLight, { bevel: 0.015 }); }
  }

  // Masts with their yards, the lookout's basket, the flag and the ropes.
  for (const [i, m] of h.masts.entries()) {
    const main = m.h === Math.max(...h.masts.map((q) => q.h)), foot = m.z < h.aft ? h.poop : h.deck;
    const thick = 0.014 * m.h + 0.08, wide = (y: number) => thick + (0.075 - thick) * ((y - foot) / (m.h - foot));
    s.of(TILE.wood, () => s.cyl(0, foot, m.z, thick, 0.075, m.h - foot, C.wood, { seg: 11 }));
    if (s.mid) {
      s.lathe(0, foot, m.z, [[thick + 0.16, 0], [thick + 0.14, 0.14], [thick + 0.02, 0.24]], C.woodDark, { seg: 12 });
      // Rope wound round it, and iron where the yards hang.
      for (const y of [foot + 1.1, foot + 1.22, foot + 1.34]) s.lathe(0, y, m.z, [[wide(y), 0], [wide(y) + 0.045, 0.06], [wide(y), 0.12]], ROPE, { seg: 10, smooth: true });
      for (const y of yardsOf(type, i)) s.cyl(0, y.y - 0.16, m.z, wide(y.y) + 0.035, wide(y.y) + 0.03, 0.3, metal(0x39424c, 0.4), { seg: 11 });
    }
    for (const y of yardsOf(type, i)) s.at(0, y.y, m.z + 0.22, () => { for (const k of [1, -1]) s.at(0, 0, 0, () => s.lathe(0, 0, 0, [[0.115, 0], [0.105, y.w * 0.25], [0.06, y.w * 0.5], [0, y.w * 0.5 + 0.05]], C.woodDark, { seg: 8 }), { rx: k > 0 ? 0 : Math.PI }); if (s.fine) for (const k of [1, -1]) s.cyl(0, k * y.w * 0.44 - 0.04, 0, 0.1, 0.1, 0.08, ROPE, { seg: 8 }); }, { rz: Math.PI / 2 });
    if (main && big) {
      // The lookout's basket, with a hoop round its staves.
      s.lathe(0, m.h * 0.76, m.z, [[0.1, -0.35], [0.66, 0.02], [0.86, 0.85], [0.76, 0.85], [0.6, 0.1], [0.1, 0.1]], C.wood, { seg: 16 });
      if (s.mid) for (const [y, q] of [[0.14, 0.72], [0.8, 0.885]]) s.lathe(0, m.h * 0.76 + y, m.z, [[q, 0], [q + 0.05, 0.05], [q + 0.01, 0.11]], look.trim, { seg: 16, smooth: true });
      if (s.fine) for (let q = 0; q < 14; q++) { const a = (q / 14) * Math.PI * 2; s.tube([[Math.sin(a) * 0.69, m.h * 0.76 + 0.06, m.z + Math.cos(a) * 0.69], [Math.sin(a) * 0.86, m.h * 0.76 + 0.8, m.z + Math.cos(a) * 0.86]], 0.03, C.woodDark, { seg: 4, caps: 'none' }); }
    }
    const flag = [0, m.h - 0.05, m.z] as const;
    s.ball(0, m.h + 0.04, m.z, 0.15, look.trim === C.gold ? metal(C.gold, 0.6) : look.trim, { seg: 10 });
    if (main) s.moving(Motion.flag, flag, () => {
      s.of(TILE.canvas, () => s.cloth(14, 4, (u, v) => { const fork = u * (1 - 0.2 * Math.max(0, 1 - Math.abs(v - 0.5) * 2.6)); return [0, m.h - 0.1 - v * 1.25 * (1 - u * 0.25), m.z - 0.08 - fork * 2.7]; }, look.flag));
      if (isPirate(type) && s.mid) for (const k of [1, -1]) s.at(k * 0.03, m.h - 0.62, m.z - 0.95, () => skull(s, 0.33, (x, y, out) => [x, y, out]), { ry: (k * Math.PI) / 2 });
    });
    if (!s.mid) continue;
    // Shrouds from the sides up to the mast, with rungs to climb, tied to blocks on the rail.
    for (const k of [1, -1]) {
      const n = big ? 5 : 3, feet = Array.from({ length: n }, (_, q) => { const z = m.z - 0.6 + (q / (n - 1) - 0.5) * (big ? 2.6 : 1.6), y = railAt(h, z); return [k * (widthAt(h, z, y) + 0.02), y + 0.32, z] as const; }), top = [k * 0.12, m.h * 0.74, m.z] as const;
      for (const f of s.fine ? feet : [feet[0], feet[n - 1]]) {
        s.tube([f, top], 0.032, ROPE, { seg: 5, caps: 'none' });
        if (s.fine) { s.ball(f[0], f[1], f[2], [0.05, 0.1, 0.09], C.woodDark, { seg: 7 }); s.tube([[f[0], f[1], f[2]], [f[0], f[1] - 0.45, f[2]]], 0.026, C.ink, { seg: 4, caps: 'none' }); }
      }
      if (s.fine) for (let q = 1; q < (big ? 17 : 11); q++) {
        const t = q / (big ? 21 : 14);
        s.tube(feet.map((f, e) => [f[0] + (top[0] - f[0]) * t, f[1] + (top[1] - f[1]) * t - (e % 2) * 0.03, f[2] + (top[2] - f[2]) * t] as const), 0.02, ROPE, { seg: 4, caps: 'none' });
      }
    }
  }
  // The bowsprit, with lines back to the first mast and down to the stem, and somebody to look ahead.
  const nose = railAt(h, end), first = h.masts[0], tip: V3 = [0, nose + 0.45 + L * 0.07, end + L * 0.17], heel: V3 = [0, Math.min(railAt(h, end * 0.74) - 0.15, h.deck + 0.9), end * 0.74];
  s.of(TILE.wood, () => s.tube([heel, [0, nose + 0.32, end * 1.04], tip], [0.2 + h.beam * 0.008, 0.18 + h.beam * 0.006, 0.08], C.wood, { seg: 9 }));
  if (s.mid) {
    s.tube([[0, tip[1] - 0.02, tip[2] - 0.2], [0, first.h * 0.86, first.z]], 0.03, ROPE, { seg: 5, caps: 'none' });
    s.tube([[0, tip[1] - 0.05, tip[2] - 0.35], [0, nose * 0.35, end * 1.0]], 0.028, C.ink, { seg: 5, caps: 'none' });
    // Rope that holds it down.
    s.at(0, h.deck, heel[2] + 0.1, () => { for (const k of [1, -1]) s.box(k * (0.3 + h.beam * 0.01), 0, 0, 0.18, heel[1] - h.deck + 0.35, 0.24, C.woodDark, { bevel: 0.04 }); });
    for (const t of [0.72, 0.79, 0.86]) s.at(0, heel[1] + (nose + 0.32 - heel[1]) * t, heel[2] + (end * 1.04 - heel[2]) * t, () => s.lathe(0, -0.04, 0, [[0.2, 0], [0.25 + h.beam * 0.006, 0.05], [0.2, 0.1]], ROPE, { seg: 10, smooth: true }), { rx: 1.2 });
  }
  if (big) figurehead(s, type, nose, end);
  if (type !== 'tub') s.both(() => anchor(s, h, end));

  // Guns along the sides, on their little carriages.
  const guns = gunsOf(type);
  for (const z of guns) for (const k of [1, -1]) {
    const x = k * (widthAt(h, z, h.deck) - 0.62);
    s.at(x, h.deck, z, () => {
      s.box(0, 0.12, -0.05, 0.5, 0.24, 0.8, C.woodDark, { bevel: 0.04 });
      if (s.fine) for (const e of [1, -1]) s.box(e * 0.21, 0.34, 0.08, 0.1, 0.18, 0.5, C.wood, { bevel: 0.03 });
      s.at(0, 0.5, 0.05, () => { s.lathe(0, -0.5, 0, [[0, -0.12], [0.07, -0.08], [0.05, 0], [0.2, 0.04], [0.21, 0.3], [0.165, 0.34], [0.14, 1.12], [0.19, 1.2], [0.17, 1.36], [0.1, 1.36], [0.09, 1.1], [0, 1.1]], metal(0x39424c, 0.55), { seg: 12 }); }, { rx: Math.PI / 2 });
      if (s.fine) for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) s.at(a, 0.12, b, () => s.cyl(0, -0.05, 0, 0.12, 0.12, 0.1, C.ink, { seg: 8 }), { rz: Math.PI / 2 });
    }, { ry: (k * Math.PI) / 2 });
    // Its port: a frame, the dark behind it, and a lid that hangs open above.
    s.at(k * (widthAt(h, z, h.deck + 0.4) + 0.05), h.deck + 0.44, z, () => {
      s.box(0, 0, 0, 0.86, 0.78, 0.12, look.trim, { centre: true, bevel: 0.03 });
      s.box(0, 0, 0.03, 0.62, 0.56, 0.12, 0x17131b, { centre: true, bevel: 0.01 });
      if (s.mid) s.at(0, 0.4, 0.08, () => s.of(TILE.wood, () => { s.box(0, 0, 0.3, 0.7, 0.07, 0.6, look.side, { bevel: 0.02 }); s.box(0, -0.02, 0.3, 0.6, 0.04, 0.5, look.stripe, { bevel: 0.01 }); }), { rx: -0.35 });
    }, { ry: (k * Math.PI) / 2 });
  }
  if (type === 'tub' && s.mid) {
    // It has been mended before, by whoever was nearest.
    for (const [z, y, w, hh, c, r] of [[1.6, 0.55, 1, 0.6, C.woodLight, 0.1], [-2.2, 0.6, 1.2, 0.5, 0xc97a55, -0.12], [-0.6, 0.35, 0.7, 0.5, 0x8fa06a, 0.2]] as const) for (const k of [1, -1]) s.at(k * (widthAt(h, z, y) + 0.03), y, z, () => s.box(0, 0, 0, 0.06, hh, w, c, { centre: true, bevel: 0.015 }), { rx: r });
    s.at(0.7, h.deck, -2.7, () => { s.cyl(0, 0, 0, 0.32, 0.3, 0.5, metal(C.steelDark, 0.4), { seg: 12, open: true }); s.tube([[-0.31, 0.45, 0], [0, 0.85, 0], [0.31, 0.45, 0]], 0.02, C.ink, { seg: 4 }); });
  }
  if (s.mid) {
    if (big) for (const [x, z, k] of [[h.half * 0.8, h.aft + 1.4, 1], [-h.half * 0.8, h.aft + 1.2, 0.9], [-h.half * 0.72, h.aft + 2, 0.8]] as const) barrel(s, x, h.deck, z, k);
    // Right at the bow nobody walks, so that's where things are kept.
    const z = h.fore + (end - h.fore) * 0.12, w = widthAt(h, z, h.deck) * 0.5, k = big ? 1 : 0.75;
    coil(s, w, h.deck, z, 0.42 * k);
    s.at(-w * 0.8, h.deck, z + 0.15, () => { s.box(0, 0, 0, 0.7, 0.6, 0.7, C.woodLight, { bevel: 0.03 }); for (const e of [1, -1]) { s.box(e * 0.3, 0, 0.36, 0.1, 0.6, 0.05, C.wood, { bevel: 0.015 }); s.box(0, 0.25 + e * 0.25, 0.36, 0.7, 0.1, 0.05, C.wood, { centre: true, bevel: 0.015 }); } }, { ry: 0.3, s: k });
    if (big && s.fine) for (const [x, y, q] of [[-0.15, 0, 0], [0.15, 0, 0], [0, 0, 0.26], [0, 0.22, 0.09]]) s.ball(h.half * 0.55 + x, h.deck + 0.13 + y, h.masts[0].z + 0.4 + q, 0.14, metal(0x2f343c, 0.5), { seg: 9 });
  }
  if (isPirate(type) && s.fine) {
    // Nobody has scraped this hull in years.
    for (let i = 0; i < 70; i++) {
      const z = (((i * 37) % 100) / 100 - 0.5) * L * 0.86, y = -0.35 + ((i * 13) % 17) * 0.05, k = i % 2 ? 1 : -1, r = 0.05 + ((i * 7) % 5) * 0.018;
      s.at(k * (widthAt(h, z, y) + 0.04), y, z, () => s.lathe(0, 0, 0, [[r, 0], [r * 0.6, r * 0.9], [r * 0.35, r * 0.7]], 0xb9b3a2, { seg: 7 }), { rz: -k * Math.PI / 2 });
    }
  }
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
export function sail(s: Shipwright, type: ShipType, { w, drop }: Yard, emblem: boolean) {
  const look = LOOKS[type], pirate = isPirate(type), stripe = pirate ? darker(look.sail, 0.3) : mix(look.sail, look.stripe, 0.75);
  // The pirates' ones have seen better days.
  const torn = (u: number) => (pirate ? 0.05 * Math.abs(Math.sin(u * 37)) + 0.05 * Math.abs(Math.sin(u * 17 + 1)) : 0);
  const at = (u: number, v: number, out = 0): V3 => {
    const belly = Math.max(0, Math.sin(u * Math.PI)) ** 0.7 * Math.sin((0.1 + v * 0.82) * Math.PI) * w * 0.21, hang = v * (1 - (v > 0.9 ? torn(u) : 0));
    return [(u - 0.5) * w * (0.93 + v * 0.12), -hang * drop + Math.sin(u * Math.PI) * v * v * drop * 0.1, belly + out];
  };
  const striped = type === 'sloop' || type === 'brig', n = striped ? 5 : s.fine ? Math.max(4, Math.round(w / 1.05)) : 1;
  s.of(TILE.canvas, () => {
    for (let i = 0; i < n; i++) s.cloth(s.fine ? 4 : Math.ceil(16 / n), 12, (u, v) => at((i + u) / n, v), striped && i % 2 ? stripe : darker(look.sail, ((i * 5 + 1) % 3) * 0.03));
    // Seams, and a hem along the top and the bottom.
    if (s.fine) {
      for (let i = 1; i < n; i++) for (const k of [1, -1]) s.cloth(1, 12, (u, v) => at(i / n + ((u - 0.5) * 0.06) / w, v, k * 0.012), darker(look.sail, 0.22), { centre: [0, -drop / 2, -k * 60] });
      for (const v of [0.02, 0.9]) for (const k of [1, -1]) s.cloth(12, 1, (u, q) => at(u, v + q * 0.045, k * 0.014), darker(look.sail, 0.13), { centre: [0, -drop / 2, -k * 60] });
    }
    // Mended, with whatever was at hand.
    const patches: [number, number, number, number][] = type === 'tub' ? [[0.62, 0.4, 0.18, 0xc97a55], [0.2, 0.62, 0.13, 0x8fa06a]] : pirate && !emblem ? [[0.2 + ((w * 7) % 1) * 0.3, 0.25, 0.13, 0x5a4a52], [0.68, 0.58, 0.11, 0x6a3a40]] : [];
    for (const [u0, v0, size, c] of patches) for (const k of [1, -1]) s.cloth(4, 4, (u, v) => at(u0 + (u + v * 0.12) * size, v0 + ((v - u * 0.1) * size * w) / drop, k * 0.03), c, { centre: [0, -drop / 2, -k * 60] });
  });
  if (s.mid) {
    // A rope sewn in all around, and more of it that ties the sail to its yard.
    const edge = (f: (t: number) => V3) => s.tube(Array.from({ length: 13 }, (_, i) => f(i / 12)), 0.04, ROPE, { seg: 5 });
    edge((t) => at(t, 0)); edge((t) => at(0, t)); edge((t) => at(1, t));
    if (!pirate) edge((t) => at(t, 1));
    if (s.fine) {
      for (let i = 0, k = Math.round(w * 1.3); i <= k; i++) s.at(((i / k) - 0.5) * w * 0.93, 0.03, -0.05, () => s.tube(Array.from({ length: 7 }, (_, q) => [0, Math.sin((q / 7) * Math.PI * 2) * 0.14, Math.cos((q / 7) * Math.PI * 2) * 0.14] as const), 0.022, ROPE, { closed: true, seg: 4 }));
      // Short ends to tie it up with when it blows.
      if (drop > 3) for (let i = 1, k = Math.round(w * 1.1); i < k; i++) { const [x, y, z] = at(i / k, 0.24); s.tube([[x, y, z - 0.02], [x, y - 0.02, z + 0.05], [x + 0.03, y - 0.34, z + 0.06]], 0.018, ROPE, { seg: 4 }); }
    }
  }
  if (!emblem) return;
  // Printed on both sides.
  const r = Math.min(w, drop) * (pirate ? 0.31 : 0.3);
  if (type === 'sloop' || type === 'brig') return;
  for (const k of [1, -1]) {
    const on = (x: number, y: number, out: number): V3 => at(0.5 + (k * x) / (w * 0.98), 0.47 - y / drop, k * out * (s.fine ? 1 : 3.5));
    s.of(TILE.canvas, () => { if (pirate) skull(s, r, on); else if (type === 'galleon') bubble(s, r, on, look.stripe, C.cream); });
  }
}

/** The sails between the first mast and the bowsprit, where a ship has one. The origin is at their top. */
export function jib(s: Shipwright, type: ShipType) {
  const h = HULLS[type], look = LOOKS[type], m = h.masts[0], L = h.length, end = L / 2, nose = railAt(h, end);
  const tip: V3 = [0, nose + 0.42 + L * 0.062 - m.h * 0.83, end + L * 0.14 - m.z], tack: V3 = [0, nose + 1.1 - m.h * 0.83, end * 0.6 - m.z];
  const at = (u: number, v: number, out = 0): V3 => {
    // u from the front edge to the back one, v from the top down.
    const belly = Math.sin(u * Math.PI) * Math.sin(Math.min(1, v * 0.95) * Math.PI) * L * 0.045;
    return [belly + out, (tip[1] + (tack[1] - tip[1]) * u) * v + Math.sin(u * Math.PI) * v * v * 0.35, (tip[2] + (tack[2] - tip[2]) * u) * v + 0.15];
  };
  s.of(TILE.canvas, () => {
    const bands = type === 'sloop' || type === 'brig' ? [0.01, 0.36, 0.58, 0.8, 1] : [0.01, 0.3, 0.55, 0.78, 1];
    for (let i = 0; i < 4; i++) s.cloth(8, 5, (u, v) => at(u, bands[i] + (bands[i + 1] - bands[i]) * v), (type === 'sloop' || type === 'brig') && i % 2 ? mix(look.sail, look.stripe, 0.75) : darker(look.sail, (i % 2) * 0.03));
  });
  if (s.mid) for (const f of [(t: number) => at(0, t), (t: number) => at(1, t), (t: number) => at(t, 1)]) s.tube(Array.from({ length: 11 }, (_, i) => f(i / 10)), 0.035, ROPE, { seg: 5 });
}
/** Where the top of the jib is, above the foot of the first mast. */
export const jibAt = (type: ShipType) => ({ y: HULLS[type].masts[0].h * 0.83, z: HULLS[type].masts[0].z });

/** A sail rolled up on its yard, with ropes round it. */
export function furled(s: Shipwright, type: ShipType, { w }: Yard) {
  const n = 13, at = (t: number): V3 => [(t - 0.5) * w * 0.92, -0.17 + Math.sin(t * Math.PI * 6) * 0.03, 0.03], thick = (t: number) => 0.11 + 0.12 * Math.sin(t * Math.PI) ** 0.6 + 0.018 * Math.cos(t * Math.PI * 12);
  s.of(TILE.canvas, () => s.tube(Array.from({ length: n }, (_, i) => at(i / (n - 1))), Array.from({ length: n }, (_, i) => thick(i / (n - 1))), LOOKS[type].sail, { seg: 9, smooth: 26 }));
  if (s.fine) for (let i = 1; i < 6; i++) { const [x, y, z] = at(i / 6), r = thick(i / 6) + 0.035; s.tube(Array.from({ length: 9 }, (_, q) => [x, y + 0.03 + Math.sin((q / 9) * Math.PI * 2) * r, z + Math.cos((q / 9) * Math.PI * 2) * r] as const), 0.026, ROPE, { closed: true, seg: 5 }); }
}

/** Where a point of a picture lands: x and y on it, and how far it stands out. */
type On = (x: number, y: number, out: number) => V3;
/** Round shapes and outlines that lie on whatever `on` says, as if they were printed there. */
function disc(s: Shipwright, on: On, [x, y]: readonly [number, number], [rx, ry]: readonly [number, number], out: number, c: Paint, pow = 1) {
  const middle = on(x, y, out), back = on(x, y, out - 30);
  s.cloth(20, 4, (u, v) => { const a = u * Math.PI * 2, q = (t: number) => Math.sign(t) * Math.abs(t) ** pow; return v === 0 ? middle : on(x + q(Math.cos(a)) * rx * v, y + q(Math.sin(a)) * ry * v, out); }, c, { centre: back, closed: true });
}
/** A stripe from one place to another. */
function bar(s: Shipwright, on: On, [x0, y0]: readonly [number, number], [x1, y1]: readonly [number, number], wide: number, out: number, c: Paint) {
  const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * wide, ny = ((x1 - x0) / l) * wide;
  s.cloth(8, 1, (u, v) => on(x0 + (x1 - x0) * u + nx * (v - 0.5), y0 + (y1 - y0) * u + ny * (v - 0.5), out), c, { centre: on((x0 + x1) / 2, (y0 + y1) / 2, out - 30) });
}

/** Someone who used to talk a lot. */
function skull(s: Shipwright, r: number, on: On) {
  const bone = 0xf0e8d2, dark = 0x1d1b22;
  for (const k of [1, -1]) {
    bar(s, on, [-k * r * 1.25, -r * 1.05], [k * r * 1.25, r * 0.35], r * 0.24, 0.02 + (k > 0 ? 0.008 : 0), bone);
    for (const e of [1, -1]) for (const q of [1, -1]) disc(s, on, [e * k * r * (1.27 + q * 0.06), e * r * 0.7 - r * 0.35 - q * r * 0.12 * k * e * k], [r * 0.17, r * 0.17], 0.024, bone);
  }
  disc(s, on, [0, r * 0.18], [r * 0.82, r * 0.72], 0.036, bone);
  disc(s, on, [0, -r * 0.55], [r * 0.47, r * 0.32], 0.04, bone, 0.6);
  for (const k of [1, -1]) disc(s, on, [k * r * 0.32, r * 0.08 + (k > 0 ? r * 0.03 : 0)], [r * (k > 0 ? 0.27 : 0.21), r * 0.25], 0.05, dark);
  disc(s, on, [0, -r * 0.24], [r * 0.08, r * 0.12], 0.05, dark);
  // One tooth is missing.
  for (const k of [-1, 0, 1]) bar(s, on, [k * r * 0.24, -r * 0.5], [k * r * 0.24, -r * 0.84], r * (k === 1 ? 0.17 : 0.05), 0.052, dark);
}

/** The town's speech bubble. */
function bubble(s: Shipwright, r: number, on: On, c: Paint, dots: Paint) {
  disc(s, on, [0, r * 0.1], [r * 1.12, r * 0.82], 0.024, c, 0.75);
  s.cloth(1, 4, (u, v) => on(-r * 0.75 + u * r * 0.7 * (1 - v) + v * -r * 0.12, -r * 0.5 - v * r * 0.75, 0.026), c, { centre: on(0, -r, -30) });
  for (const x of [-0.5, 0, 0.5]) disc(s, on, [x * r, r * 0.1], [r * 0.15, r * 0.15], 0.04, dots);
}

/** What the crest at the stern shows. */
function badge(s: Shipwright, type: ShipType, r: number) {
  const on: On = (x, y, out) => [x, y, out];
  if (isPirate(type)) skull(s, r * 0.85, on);
  else if (type === 'galleon') bubble(s, r * 0.85, on, C.gold, LOOKS[type].stripe);
  else { disc(s, on, [0, 0], [r, r], 0.02, C.cream); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI / 2; bar(s, on, [0, 0], [Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85], r * 0.36, 0.03 + i * 0.002, C.gold); } }
}

const ROPE = 0x8a744f;

function barrel(s: Shipwright, x: number, y: number, z: number, k: number) {
  s.of(TILE.wood, () => s.lathe(x, y, z, [[0.25 * k, 0], [0.33 * k, 0.22 * k], [0.36 * k, 0.45 * k], [0.33 * k, 0.68 * k], [0.25 * k, 0.9 * k], [0.21 * k, 0.9 * k], [0.21 * k, 0.86 * k], [0, 0.86 * k]], C.wood, { seg: 14 }));
  for (const [h, r] of [[0.12, 0.3], [0.3, 0.35], [0.58, 0.35], [0.76, 0.3]]) s.lathe(x, y + h * k, z, [[r * k, -0.03], [(r + 0.022) * k, 0], [r * k, 0.05]], metal(0x4a4f57, 0.35), { seg: 14 });
}

/** A rope, laid away tidily. */
function coil(s: Shipwright, x: number, y: number, z: number, r: number) {
  const rounds = s.fine ? 3 : 2;
  for (let i = 0; i < rounds; i++) s.tube(Array.from({ length: 12 }, (_, q) => [x + Math.cos((q / 12) * Math.PI * 2) * (r - (i % 2) * 0.03), y + 0.06 + i * 0.1, z + Math.sin((q / 12) * Math.PI * 2) * (r - (i % 2) * 0.03)] as const), 0.062, ROPE, { closed: true, seg: 6 });
  if (s.fine) s.tube([[x + r, y + 0.3, z], [x + r * 0.6, y + 0.36, z + r * 0.8], [x - r * 0.2, y + 0.34, z + r * 1.1], [x - r * 0.4, y + 0.06, z + r * 1.6]], 0.05, ROPE, { seg: 6, smooth: 9 });
}

/** An anchor that hangs at the bow, on the left. Use it with `both`. */
function anchor(s: Shipwright, h: Hull, end: number) {
  const z = end * 0.68, y = railAt(h, z) - h.rail * 1.05, k = 0.55 + h.beam * 0.075, iron = metal(0x3b4048, 0.3), x = Math.max(widthAt(h, z, y), widthAt(h, z, y - 1.2 * k)) + 0.16;
  const turn = Math.atan2(widthAt(h, z - 1, y) - widthAt(h, z + 1, y), 2);
  s.at(x, y, z, () => {
    s.tube([[0, 0.1, 0], [0, -1.25 * k, 0]], 0.065 * k, iron, { seg: 7 });
    s.of(TILE.wood, () => s.box(0, -0.18 * k, 0, 0.16 * k, 0.16 * k, 1.05 * k, C.woodDark, { centre: true, bevel: 0.04 }));
    s.tube([[0, -0.95 * k, -0.58 * k], [0, -1.2 * k, -0.36 * k], [0, -1.32 * k, 0], [0, -1.2 * k, 0.36 * k], [0, -0.95 * k, 0.58 * k]], [0.045 * k, 0.07 * k, 0.095 * k, 0.07 * k, 0.045 * k], iron, { seg: 7, smooth: 12 });
    if (s.mid) {
      for (const q of [1, -1]) s.at(0, -0.95 * k, q * 0.56 * k, () => s.box(0, 0, 0, 0.2 * k, 0.24 * k, 0.05 * k, iron, { centre: true, bevel: 0.02 }), { rx: q * 0.7 });
      s.tube(Array.from({ length: 9 }, (_, i) => [Math.cos((i / 9) * Math.PI * 2) * 0.12 * k, 0.2 * k + Math.sin((i / 9) * Math.PI * 2) * 0.12 * k, 0] as const), 0.03 * k, iron, { closed: true, seg: 5 });
      s.tube([[0, 0.3 * k, 0], [-0.05, h.rail * 0.9, 0.05], [-0.4, h.rail * 1.15, 0.1]], 0.045, ROPE, { seg: 6, smooth: 6 });
    }
  }, { ry: turn });
}

/** Whoever leads the way: a gull for the brig, a golden fish for the galleon, and what is left of one for the pirates. */
function figurehead(s: Shipwright, type: ShipType, y: number, end: number) {
  const gold = metal(C.gold, 0.55);
  s.at(0, y - 0.55, end * 1.07, () => {
    if (type === 'galleon') {
      // Its tail curls up against the stem.
      s.tube([[0, -1.35, -0.75], [0, -1.05, -0.2], [0, -0.5, 0.25], [0, 0.1, 0.55]], [0.1, 0.24, 0.4, 0.42], gold, { seg: 14, smooth: 12 });
      s.ball(0, 0.32, 0.85, [0.4, 0.4, 0.5], gold, { seg: 16 });
      s.both(() => {
        s.ball(0.3, 0.52, 1.02, 0.17, C.white, { seg: 12 }); s.ball(0.37, 0.53, 1.14, 0.085, C.ink, { seg: 9 });
        s.at(0.36, -0.1, 0.4, () => { for (let i = 0; i < 4; i++) s.ball(0, -0.12 * i, -0.22 - i * 0.05, [0.04, 0.1, 0.34 - i * 0.04], gold, { seg: 9 }); }, { ry: -0.5, rx: 0.3 });
        s.at(0.05, -1.4, -0.85, () => s.ball(0.22, 0, 0, [0.32, 0.07, 0.2], gold, { seg: 10 }), { ry: 0.5, rz: 0.3 });
      });
      s.tube([[-0.2, 0.2, 1.24], [0, 0.32, 1.36], [0.2, 0.2, 1.24]], 0.07, gold, { seg: 8, smooth: 8 });
      if (s.mid) for (let i = 0; i < 5; i++) s.at(0, 0.66 - i * 0.2, 0.62 - i * 0.2, () => s.ball(0, 0.12, 0, [0.045, 0.24 - i * 0.025, 0.12], gold, { seg: 8 }), { rx: -0.7 - i * 0.12 });
      return;
    }
    if (isPirate(type)) {
      // Bones, all the way down.
      const bone = 0xe9e0cc;
      s.tube([[0, -1.35, -0.7], [0, -0.9, -0.1], [0, -0.3, 0.35], [0, 0.2, 0.6]], [0.05, 0.08, 0.1, 0.1], bone, { seg: 8, smooth: 10 });
      s.ball(0, 0.36, 0.82, [0.32, 0.36, 0.48], bone, { seg: 14 });
      s.both(() => {
        s.ball(0.24, 0.46, 1.0, [0.12, 0.15, 0.13], 0x1d1b22, { seg: 10 });
        for (let i = 0; i < (s.mid ? 5 : 3); i++) { const t = i / 5; s.tube([[0.02, 0.02 - t * 1.05, 0.5 - t * 0.85], [0.3 - t * 0.12, -0.05 - t * 1.05, 0.62 - t * 0.85], [0.36 - t * 0.16, -0.32 - t * 0.95, 0.66 - t * 0.85]], [0.045, 0.045, 0.02], bone, { seg: 6, smooth: 6 }); }
        s.at(0, -1.4, -0.78, () => s.ball(0.24, 0, 0, [0.3, 0.035, 0.12], bone, { seg: 8 }), { ry: 0.5, rz: 0.3 });
      });
      if (s.fine) for (let i = -2; i <= 2; i++) s.at(i * 0.09, 0.16, 1.18 - Math.abs(i) * 0.05, () => s.cyl(0, -0.1, 0, 0.012, 0.045, 0.14, C.white, { seg: 5 }));
      return;
    }
    // A gull that leans into the wind.
    s.ball(0, -0.25, 0.1, [0.36, 0.7, 0.42], C.white, { seg: 15 });
    s.ball(0, 0.5, 0.42, [0.32, 0.32, 0.36], C.white, { seg: 14 });
    s.at(0, 0.44, 0.74, () => { s.ball(0, 0, 0.1, [0.1, 0.09, 0.3], C.orange, { seg: 9 }); s.ball(0, -0.05, 0.36, [0.06, 0.09, 0.07], C.orange, { seg: 7 }); });
    s.both(() => {
      s.ball(0.2, 0.6, 0.62, 0.115, C.white, { seg: 10 }); s.ball(0.24, 0.6, 0.71, 0.06, C.ink, { seg: 8 });
      s.at(0.3, 0.0, -0.05, () => { for (let i = 0; i < 4; i++) s.ball(0, -0.1 - i * 0.16, -0.22 - i * 0.16, [0.06, 0.16, 0.36 - i * 0.03], i > 2 ? 0x5b6470 : lighter(0x9aa7b6, 0.1), { seg: 9 }); }, { ry: -0.35, rx: -0.25 });
    });
  }, { rx: -0.2, s: 0.72 + end * 0.012 });
}
