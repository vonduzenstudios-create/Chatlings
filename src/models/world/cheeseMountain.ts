import { BOWL, SPANS, STAND_BAY, TIER, TRAP } from '../../engine/sim/cheeseHill';
import { C, darker, Glow, lighter, lit, metal, primary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V2, type V3 } from '../kit/sculpt';
import { ASIDE, MAST } from '../../engine/lift/line';
import { hanger, machine, mastHead } from './crown';

/** Cheese Mountain: a castle stacked from wheels and wedges, arches of cheese, the bowl at the finish and its giant mousetrap. */

const TAU = Math.PI * 2;
const WAX = 0xd9403a, PASTE = 0xf6cf5b, HOLE = 0xc98f2c, ROCK = 0xf0c66c, CHEDDAR = 0xf0a63c, BRIE = 0xf6eed8, MOULD = 0x6f93a8, GOUDA = 0xf2c14b;
const pane = lit(0x6b4a1c, Glow.window);
const lampPaint = lit(0xffd36b);

interface Kind { rind: number; paste: number; spots: number; flecks?: boolean }
const EDAM: Kind = { rind: WAX, paste: PASTE, spots: darker(WAX, 0.25) }, YELLOW: Kind = { rind: GOUDA, paste: PASTE, spots: HOLE }, WHITE: Kind = { rind: BRIE, paste: 0xf8e2a0, spots: 0xe2cf9c };
const BLUE: Kind = { rind: 0xe9e4d2, paste: 0xeee6cc, spots: MOULD, flecks: true }, ORANGE: Kind = { rind: CHEDDAR, paste: CHEDDAR, spots: 0xc9791f };

/** One wheel of a tower, `r` wide and `h` high, with holes round it. */
function wheel(s: Sculpt, y: number, r: number, h: number, kind: Kind, o: { holes?: number; turn?: number } = {}) {
  const lip = Math.min(0.55, h * 0.16), { holes = 9, turn = 0 } = o;
  s.lathe(0, y, 0, [[0, 0], [r - lip, 0], [r - lip * 0.3, lip * 0.3], [r, lip], [r * 1.012, h / 2], [r, h - lip], [r - lip * 0.3, h - lip * 0.3], [r - lip, h], [0, h]], kind.rind, { seg: 30, smooth: true, shade: [0.84, 1.05] });
  if (!s.mid) return;
  for (let i = 0; i < holes; i++) {
    const a = turn + (i / holes) * TAU + Math.sin(i * 5.1) * 0.2, q = r * (0.055 + ((i * 7) % 5) * 0.022), up = h * (0.24 + ((i * 3 + 1) % 4) * 0.17);
    s.at(Math.sin(a) * r, y + up, Math.cos(a) * r, () => {
      if (kind.flecks) s.ball(0, 0, 0, [q * 1.6, q * 0.5, 0.09], kind.spots, { seg: 9 });
      else s.ball(0, 0, 0, [q, q, 0.09], kind.spots, { seg: 12 });
      if (s.fine && !kind.flecks) s.ball(q * 0.12, -q * 0.16, 0.035, [q * 0.76, q * 0.7, 0.08], lighter(kind.spots, 0.14), { seg: 10 });
    }, { ry: a });
  }
}

/** A round window, like a hole with a light on behind it. */
function porthole(s: Sculpt, a: number, y: number, at: number, r: number) {
  s.at(Math.sin(a) * at, y, Math.cos(a) * at, () => {
    s.at(0, 0, 0, () => s.lathe(0, 0, 0, [[r, -0.1], [r * 1.34, -0.1], [r * 1.34, 0.18], [r * 1.05, 0.24], [r, 0.18]], C.woodDark, { seg: 18 }), { rx: Math.PI / 2 });
    s.ball(0, 0, 0.02, [r * 1.05, r * 1.05, 0.12], pane, { seg: 14 });
    if (s.fine) { s.box(0, 0, 0.12, 0.1, r * 2, 0.08, C.woodDark, { centre: true }); s.box(0, 0, 0.12, r * 2, 0.1, 0.08, C.woodDark, { centre: true }); }
  }, { ry: a });
}

/** A pointed roof of wedges side by side, as if they came out of a round box. */
function wedgeRoof(s: Sculpt, y: number, r: number, h: number, colors: readonly number[], n = 10) {
  s.lathe(0, y - 0.35, 0, [[0, 0], [r * 1.02, 0], [r * 1.06, 0.18], [r * 1.02, 0.42], [0, 0.42]], WAX, { seg: 30 });
  for (let i = 0; i < n; i++) s.lathe(0, y, 0, [[r, 0], [r * 1.02, 0.35], [r * 0.6, h * 0.42], [r * 0.24, h * 0.76], [0.02, h]], colors[i % colors.length], { from: (i / n) * TAU, arc: TAU / n, seg: s.fine ? 4 : 8, shade: [0.92, 1.06] });
  if (s.mid) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU, k = 0.16 + ((i * 3) % 4) * 0.09, at = r * (1 - k * 0.96), q = r * 0.07 * (1 + (i % 3) * 0.4);
    s.at(Math.sin(a) * at, y + h * k, Math.cos(a) * at, () => s.ball(0, 0, 0, [q, q, 0.07], darker(colors[i % colors.length], 0.2), { seg: 9 }), { ry: a, rx: -Math.atan2(r, h) });
  }
}

/** A flag with a wedge of cheese on it, at the top of something. */
function flag(s: Sculpt, y: number, size: number, cloth: number) {
  s.cyl(0, y - 0.4, 0, 0.07 * size, 0.05 * size, 2.7 * size, C.woodDark, { seg: 6 });
  s.ball(0, y + 2.35 * size, 0, 0.16 * size, metal(C.gold), { seg: 8 });
  const at = y + 1.15 * size;
  s.moving(Motion.flag, [0, at + 0.5 * size, 0], () => {
    s.cloth(6, 2, (u, v) => [u * 2.1 * size, at + (1 - v) * 1.1 * size * (1 - u * 0.25) + u * 0.12, 0], cloth);
    if (s.mid) for (const k of [1, -1]) s.at(0.85 * size, at + 0.62 * size, k * 0.03, () => s.slab(0, 0, 0, [[-0.4 * size, -0.2 * size], [0.36 * size, -0.2 * size], [0.36 * size, 0.24 * size]], 0.02, PASTE, { bevel: 0 }));
  });
}

/** Battlements on a round tower. */
function crown(s: Sculpt, y: number, r: number, n: number, paint: Paint) {
  s.lathe(0, y, 0, [[0, 0], [r * 1.08, 0], [r * 1.12, 0.25], [r * 1.12, 0.75], [r * 1.02, 0.75], [r * 1.0, 0.5], [0, 0.5]], paint, { seg: 26 });
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; s.at(Math.sin(a) * r * 1.07, y + 0.7, Math.cos(a) * r * 1.07, () => s.box(0, 0, 0, (r * 6.7) / n / 1.9, 0.95, 0.5, paint, { bevel: 0.1 }), { ry: a }); }
}

/** A long red cloth with a wheel on it, hanging down in front. */
function drape(s: Sculpt, y: number, z: number, w: number, h: number) {
  s.box(0, y, z, w + 0.5, 0.22, 0.3, C.woodDark);
  s.at(0, 0, 0, () => {
    s.cloth(3, 6, (u, v) => [(u - 0.5) * w, y - v * h * (1 - Math.abs(u - 0.5) * 0.24 * v), z + 0.05 + Math.sin(v * 5) * 0.06], WAX);
    s.at(0, y - h * 0.4, z + 0.2, () => { s.ball(0, 0, 0, [w * 0.33, w * 0.33, 0.05], PASTE, { seg: 16 }); s.slab(0, 0, 0.05, [[0, 0], [w * 0.36, w * 0.12], [w * 0.36, -w * 0.12]], 0.04, WAX, { bevel: 0 }); });
  });
}

/** The keep, 50 m tall: the wheels of a giant's cellar, one on top of the other. */
export function cheeseKeep(s: Sculpt) {
  const kinds = [EDAM, YELLOW, WHITE, ORANGE, EDAM, BLUE, YELLOW, WHITE];
  let y = 0;
  kinds.forEach((kind, i) => {
    const r = 9.4 - i * 0.52, h = 5.3 - i * 0.18;
    s.at(Math.sin(i * 2.1) * 0.22, 0, Math.cos(i * 1.7) * 0.22, () => {
      wheel(s, y, r, h, kind, { holes: 12, turn: i });
      if (i > 0) for (let k = 0; k < (i % 2 ? 6 : 5); k++) porthole(s, (k / (i % 2 ? 6 : 5)) * TAU + (i % 2 ? 0 : 0.6), y + h * 0.52, r * 1.01, 0.72 + (i % 3) * 0.12);
    });
    y += h;
  });
  // The great door, and a cloth over it.
  s.at(0, 0, 9.2, () => {
    const arch = (r: number, h: number): V2[] => [[-r, 0], [r, 0], ...Array.from({ length: 9 }, (_, i): V2 => [Math.cos((i / 8) * Math.PI) * r, h + Math.sin((i / 8) * Math.PI) * r])];
    s.slab(0, 0, 0, arch(2.2, 2.6), 1.1, C.cream, { bevel: 0.12 });
    s.slab(0, 0, 0.35, arch(1.7, 2.5), 0.7, C.woodDark, { bevel: 0.06 });
    if (s.mid) for (const x of [-1.1, -0.4, 0.4, 1.1]) s.box(x, 0.1, 0.72, 0.08, 3.4, 0.06, C.ink);
  });
  drape(s, 18.6, 9.1, 3.4, 8.6);
  // A gallery, small towers that hang on its sides, and the roof.
  crown(s, y, 6.1, 14, CHEDDAR);
  for (const [a, up, r] of [[0.8, 25, 2.1], [-0.9, 21, 1.9], [2.6, 23, 2], [-2.5, 27, 1.8]] as const) s.at(Math.sin(a) * 7.6, up, Math.cos(a) * 7.6, () => {
    s.lathe(0, -3.4, 0, [[0, 0], [r * 0.3, 0.4], [r, 3.4]], CHEDDAR, { seg: 16 });
    wheel(s, 0, r, 2.6, WHITE, { holes: 4 });
    wheel(s, 2.6, r * 0.96, 2.4, YELLOW, { holes: 5 });
    porthole(s, a, 3.9, r * 0.98, 0.5);
    wedgeRoof(s, 5.1, r * 1.25, 4.4, [WAX, 0xe8685a], 8);
    flag(s, 9.4, 0.7, PASTE);
  });
  s.at(0, y + 0.5, 0, () => { wheel(s, 0, 4.9, 3.6, EDAM, { holes: 0 }); for (let k = 0; k < 8; k++) porthole(s, (k / 8) * TAU, 1.8, 4.95, 0.75); });
  wedgeRoof(s, y + 4.3, 6.2, 9.4, [PASTE, 0xf9dd86], 12);
  flag(s, y + 13.5, 1.9, WAX);
  s.grounded(3, 0.8);
}

/** A tower of the castle. Four of them, all different. */
export function cheeseTower(s: Sculpt, variant: number) {
  const plans: { kinds: Kind[]; r: number; h: number; roof: readonly number[]; cap: number }[] = [
    { kinds: [ORANGE, YELLOW, EDAM, YELLOW, WHITE], r: 4.1, h: 4, roof: [WAX, 0xe8685a], cap: 7.4 },
    { kinds: [EDAM, WHITE, YELLOW, ORANGE, YELLOW, EDAM], r: 3.7, h: 4.2, roof: [PASTE, 0xf9dd86], cap: 7.8 },
    { kinds: [YELLOW, BLUE, WHITE, ORANGE], r: 4.4, h: 3.9, roof: [MOULD, 0x86aabd], cap: 6.6 },
    { kinds: [WHITE, YELLOW, YELLOW, EDAM, BLUE, YELLOW, WHITE], r: 3.5, h: 4.1, roof: [WAX, PASTE], cap: 8.4 },
  ];
  const { kinds, r, h, roof, cap } = plans[variant % 4];
  let y = -6;
  // It goes down into the rock, for where the ground falls away.
  s.cyl(0, y, 0, r * 1.12, r * 1.06, 6.4, ROCK, { seg: 22 });
  y = 0.2;
  kinds.forEach((kind, i) => {
    const wide = r * (1 - i * 0.022);
    s.at(Math.sin(i * 2.4 + variant) * 0.14, 0, Math.cos(i * 1.9) * 0.14, () => {
      wheel(s, y, wide, h, kind, { holes: 7, turn: i * 1.3 + variant });
      if (i) for (let k = 0; k < 4; k++) porthole(s, (k / 4) * TAU + i * 0.8, y + h * 0.54, wide * 1.01, 0.58);
    });
    y += h;
  });
  crown(s, y, r * 0.98, 10, CHEDDAR);
  s.cyl(0, y + 0.4, 0, r * 0.72, r * 0.72, 2.2, BRIE, { seg: 18 });
  for (let k = 0; k < 6; k++) porthole(s, (k / 6) * TAU, y + 1.6, r * 0.73, 0.42);
  wedgeRoof(s, y + 2.7, r * 1.05, cap, roof, 10);
  flag(s, y + 2.7 + cap - 0.1, 1.1, variant % 2 ? WAX : PASTE);
}

/** Eight metres of castle wall along x, cut from cheddar. Its walk is 7 m up. */
export function cheeseWall(s: Sculpt) {
  s.box(0, -4, 0, 8.1, 4.3, 3, ROCK, { bevel: 0.05 });
  s.box(0, 0, 0, 8.1, 7, 2.6, CHEDDAR, { bevel: 0.08, shade: [0.84, 1.02] });
  for (const k of [-1, 1]) {
    s.box(0, 0.5, k * 1.32, 8.1, 0.6, 0.2, WAX, { bevel: 0.05 });
    s.box(0, 6.5, k * 1.4, 8.1, 0.55, 0.5, GOUDA, { bevel: 0.08 });
    for (let i = 0; i < 4; i++) s.box(-3 + i * 2, 7, k * 1.4, 1.15, 1.15, 0.48, GOUDA, { bevel: 0.1 });
    if (s.mid) for (const [x, y, r] of [[-2.7, 4.6, 0.62], [-0.6, 2.7, 0.9], [1.7, 4.9, 0.5], [2.9, 2.4, 0.7], [-3.3, 2, 0.38], [0.8, 5.4, 0.3]]) s.ball(x * k, y, k * 1.3, [r, r, 0.08], 0xc9791f, { seg: 12 });
  }
}

/** The front of the castle: 27 m free between two gatehouses, where a whole crowd comes running out. It faces +z. */
export function cheeseGate(s: Sculpt) {
  const X = 17.6;
  s.both((side) => s.at(X, 0, 0, () => {
    s.cyl(0, -9, 0, 4.4, 4.1, 9.4, ROCK, { seg: 22 });
    let y = 0.2;
    [EDAM, YELLOW, WHITE, ORANGE, YELLOW].forEach((kind, i) => {
      wheel(s, y, 3.75 - i * 0.08, 4, kind, { holes: 7, turn: i * 1.7 });
      if (i) for (const a of [0, 1.2, -1.2, Math.PI]) porthole(s, a + (i % 2) * 0.3, y + 2.1, 3.78 - i * 0.08, 0.6);
      y += 4;
    });
    crown(s, y, 3.6, 10, CHEDDAR);
    s.cyl(0, y + 0.4, 0, 2.6, 2.6, 2, BRIE, { seg: 18 });
    for (let k = 0; k < 6; k++) porthole(s, (k / 6) * TAU, y + 1.5, 2.62, 0.42);
    wedgeRoof(s, y + 2.5, 3.9, 8.2, [WAX, 0xe8685a], 10);
    flag(s, y + 10.5, 1.2, PASTE);
    s.at(0, 0, 0, () => drape(s, 15.4, 3.9, 2.4, 7), { ry: side * -0.1 });
  }));
  // A slab of cheese lies across, hollowed out underneath.
  const under = (x: number) => 8.6 + 3.6 * Math.sqrt(Math.max(0, 1 - (x / 15.2) ** 2));
  const curve = Array.from({ length: 17 }, (_, i): V2 => { const x = -14.6 + (i / 16) * 29.2; return [x, under(x)]; });
  s.slab(0, 0, 0, [...curve, [14.6, 16], [-14.6, 16]], 4.2, GOUDA, { bevel: 0.16 });
  for (const k of [-1, 1]) {
    s.box(0, 15.7, k * 2.1, 29.2, 0.6, 0.6, WAX, { bevel: 0.1 });
    for (let i = 0; i < 13; i++) s.box(-13.2 + i * 2.2, 16.2, k * 2.1, 1.25, 1.2, 0.5, CHEDDAR, { bevel: 0.1 });
    if (s.mid) for (const [x, y, r] of [[-11.6, 12.2, 0.9], [-9, 14, 0.6], [-6.9, 12.9, 0.45], [5.6, 14.3, 0.5], [7.6, 13.1, 0.8], [10.4, 12.4, 0.6], [12.6, 13.9, 0.75], [-12.8, 14.6, 0.4]]) s.ball(x, y, k * 2.12, [r, r, 0.09], HOLE, { seg: 12 });
  }
  // Teeth along its lower edge, like a portcullis that is up.
  for (let i = 0; i < 17; i++) { const x = -12.8 + i * 1.6, y = under(x); s.at(x, y, 0, () => s.lathe(0, -1.5, 0, [[0.02, 0], [0.24, 0.5], [0.24, 1.8]], C.wood, { seg: 6 })); }
  // The mouse whose castle this is.
  for (const k of [0, Math.PI]) s.at(0, 0, 0, () => s.at(0, 15.4, 2.3, () => mouseHead(s, 2.5, true)), { ry: k });
}

/** A mouse from the front: a head of radius `r`, with a crown if it is the one in charge. */
function mouseHead(s: Sculpt, r: number, king = false) {
  const FUR = 0x9d9dab, INNER = 0xeaa9a6;
  s.ball(0, 0, 0, [r, r * 0.92, r * 0.8], FUR, { seg: 20 });
  s.ball(0, -r * 0.3, r * 0.62, [r * 0.56, r * 0.44, r * 0.6], 0xc9c8d0, { seg: 16 });
  s.ball(0, -r * 0.08, r * 1.2, r * 0.17, INNER, { seg: 10 });
  s.both(() => {
    s.at(r * 0.86, r * 0.86, -r * 0.1, () => { s.ball(0, 0, 0, [r * 0.62, r * 0.62, r * 0.16], FUR, { seg: 16 }); s.ball(0, -r * 0.02, r * 0.09, [r * 0.45, r * 0.45, r * 0.12], INNER, { seg: 14 }); });
    s.ball(r * 0.4, r * 0.2, r * 0.7, [r * 0.16, r * 0.22, r * 0.12], C.ink, { seg: 12 });
    s.ball(r * 0.36, r * 0.29, r * 0.81, r * 0.055, C.white, { seg: 7 });
    if (s.mid) for (const k of [-1, 0, 1]) s.tube([[r * 0.4, -r * 0.26 + k * r * 0.05, r * 1.0], [r * 1.25, -r * 0.2 + k * r * 0.24, r * 0.95]], r * 0.016, C.ink, { seg: 4 });
  });
  s.box(0, -r * 0.78, r * 0.98, r * 0.3, r * 0.26, r * 0.08, C.white, { bevel: r * 0.03 });
  if (!king) return;
  s.at(0, r * 0.82, 0, () => {
    s.lathe(0, 0, 0, [[r * 0.5, 0], [r * 0.56, 0], [r * 0.6, r * 0.34], [r * 0.54, r * 0.34]], metal(C.gold), { seg: 20 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; s.at(Math.sin(a) * r * 0.57, r * 0.3, Math.cos(a) * r * 0.57, () => { s.cyl(0, 0, 0, r * 0.15, 0.02, r * 0.42, metal(C.gold), { seg: 6 }); s.ball(0, r * 0.44, 0, r * 0.07, WAX, { seg: 7 }); }); }
  }, { rx: -0.08 });
}

/** A mouse as large as a house that looks out of its hole in the cliff, with both paws on the edge. It faces +z. */
export function cheeseMouse(s: Sculpt) {
  s.ball(0, 3.4, -0.9, [4.7, 4.5, 1.6], HOLE, { seg: 26 });
  s.ball(0, 3.3, -0.35, [4.1, 3.9, 1.5], 0x6e4a18, { seg: 24 });
  s.at(0, 3.1, 1.2, () => mouseHead(s, 2.2), { rz: 0.12 });
  s.both(() => s.at(2.35, 0.35, 1.9, () => { s.ball(0, 0, 0, [0.7, 0.42, 0.8], 0xc9c8d0, { seg: 12 }); for (const k of [-1, 0, 1]) s.ball(k * 0.4, -0.18, 0.62, [0.2, 0.2, 0.34], 0xeaa9a6, { seg: 8 }); }));
}

/** An arch of cheese that the wind has left standing over the run, along x, with grass and a rail on top. Its legs go deep down, for steep ground. */
export function cheeseSpan(s: Sculpt) {
  const { half, high } = SPANS[0], deep = 11, D = 5.4;
  const inner = Array.from({ length: 21 }, (_, i): V2 => { const a = Math.PI * (i / 20), c = Math.cos(a), t = Math.sin(a); return [half * Math.sign(c) * Math.abs(c) ** 0.72, high * t ** 0.8]; });
  const outer = Array.from({ length: 21 }, (_, i): V2 => { const a = Math.PI * (1 - i / 20), c = Math.cos(a), t = Math.sin(a), lump = 1 + 0.018 * Math.sin(i * 2.3); return [(half + 5.2) * Math.sign(c) * Math.abs(c) ** 0.62 * lump, (high + 3.5) * t ** 0.62]; });
  s.slab(0, 0, 0, [[half - 0.2, -deep], ...inner, [-half + 0.2, -deep], [-half - 4.6, -deep], ...outer, [half + 4.6, -deep]], D, ROCK, { bevel: 0.7, shade: [0.86, 1.04] });
  if (s.mid) for (const k of [-1, 1]) for (const [x, y, r] of [[-18.4, 4, 1.4], [-18.6, 8.6, 0.8], [-16.9, 12.3, 1.1], [-12.6, 14.9, 0.8], [-7.7, 16.6, 0.7], [-2.5, 16.7, 0.95], [3, 16.8, 0.6], [8.3, 16.4, 0.9], [13.4, 14.6, 0.7], [17.2, 11.4, 1.3], [18.6, 6.6, 0.9], [18.3, 1.8, 1.5], [-18.5, 0, 0.8], [-18.3, -4, 1.2], [18.4, -3.6, 0.9]]) {
    s.ball(x * k, y, (k * D) / 2, [r, r, 0.12], darker(HOLE, 0.12), { seg: 14 });
    if (s.fine) s.ball(x * k + r * 0.1, y - r * 0.18, k * (D / 2 + 0.05), [r * 0.76, r * 0.68, 0.11], HOLE, { seg: 12 });
  }
  // Turf on top, hanging over the edges.
  s.slab(0, 0, 0, [[-16.6, 14.9], [-10.4, 18], [-4, 18.5], [4, 18.5], [10.4, 18], [16.6, 14.9], [16.3, 16], [10.6, 18.9], [4, 19.3], [-4, 19.3], [-10.6, 18.9], [-16.3, 16]], D + 0.5, 0x7fbf55, { bevel: 0.24 });
  if (s.mid) for (let i = 0; i < 16; i++) for (const k of [-1, 1]) { const x = -13 + i * 1.75, top = 19.2 - Math.max(0, Math.abs(x) - 4) ** 1.6 * 0.055; s.blob(x + k * 0.4, top - 0.55, k * (D / 2 + 0.05), [0.8, 0.7 + ((i * 3) % 4) * 0.16, 0.3], i % 3 ? 0x6fae4a : 0x8fce62, { seed: i, detail: 1 }); }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 9; i++) s.box(-8 + i * 2, 18.9, k * 2.5, 0.16, 1.4, 0.16, C.woodDark);
    s.box(0, 20, k * 2.5, 16.4, 0.14, 0.12, C.wood);
  }
}

/** One bay of the stands round the bowl, like a slice of a giant wheel. The middle of the bowl is `BOWL.inner` metres in front of it. */
export function cheeseStand(s: Sculpt) {
  const { inner, outer, rows } = BOWL, { deep, rise, first } = TIER, from = Math.PI - STAND_BAY / 2;
  const top = first + rise * (rows - 1);
  const arc = (profile: V2[], paint: Paint, o: { smooth?: boolean; shade?: V2 } = {}) => s.lathe(0, 0, inner, profile, paint, { from, arc: STAND_BAY, seg: 8, ...o });
  // The front, of red wax with a cream stripe, and then the steps.
  arc([[inner + 0.3, first], [inner + 0.24, first + 0.12], [inner, first], [inner, -1.5]], WAX);
  arc([[inner - 0.03, first - 0.2], [inner - 0.05, first - 0.25], [inner - 0.05, first - 0.5], [inner - 0.03, first - 0.55]], C.cream);
  for (let i = 0; i < rows; i++) {
    const r = inner + 0.3 + i * deep, y = first + i * rise;
    arc([[r + deep, y], [r, y], [r, y - (i ? rise : 0.1)]], i % 2 ? PASTE : 0xf3c64e);
  }
  // Behind the last row the rind goes up and over, and bulges out like that of any good wheel.
  const back = inner + 0.3 + rows * deep;
  arc([[outer + 0.2, -1.5], [outer + 0.55, 0.3], [outer + 0.9, top * 0.55], [outer + 0.55, top + 1.1], [outer, top + 1.8], [back + 0.25, top + 1.85], [back, top + 1.5], [back, top]], WAX, { smooth: true, shade: [0.8, 1.05] });
  // The two cut sides, which only show at the ends of the stands.
  const cut: V2[] = [[inner + 0.05, -1.5], [inner + 0.05, first]];
  for (let i = 0; i < rows; i++) { const r = inner + 0.3 + i * deep, y = first + i * rise; cut.push([r, y], [r + deep, y]); }
  cut.push([back + 0.3, top + 1.7], [outer + 0.1, top + 1.6], [outer + 0.45, 0.4], [outer + 0.1, -1.5]);
  for (const k of [-1, 1]) s.at(0, 0, inner, () => {
    s.slab(0, 0, 0, cut, 0.05, PASTE, { bevel: 0 });
    if (s.mid) for (const [x, y, r] of [[20.4, 1.2, 0.5], [23.4, 2.6, 0.8], [26.2, 1.4, 0.6], [27.9, 4.8, 0.9], [25.4, 4.4, 0.4], [29.2, 2.2, 0.5], [29.3, 7.3, 0.6]]) s.ball(x, y, k * 0.03, [r, r, 0.06], HOLE, { seg: 12 });
  }, { ry: Math.PI + k * (STAND_BAY / 2 - 0.0012) - Math.PI / 2 });
  // A label on the rind, and a lamp on top.
  s.at(0, 0, inner, () => {
    s.at(0, top * 0.5 + 0.3, -(outer + 0.86), () => { s.ball(0, 0, 0, [2, 2, 0.16], C.cream, { seg: 22 }); s.ball(0, 0, -0.08, [1.65, 1.65, 0.16], GOUDA, { seg: 20 }); s.at(0, 0, -0.26, () => s.slab(0, 0, 0, [[-0.9, -0.5], [0.8, -0.5], [0.8, 0.6]], 0.06, WAX, { bevel: 0.02 })); });
    s.at(0, top + 1.8, -(outer - 0.2), () => lantern(s, 2.6));
  });
}

/** A lamp like a small cheese, on a post of height `h`. */
function lantern(s: Sculpt, h: number) {
  s.cyl(0, 0, 0, 0.12, 0.08, h, C.woodDark, { seg: 7 });
  s.box(0, h - 0.16, 0, 0.7, 0.1, 0.7, C.woodDark);
  s.lathe(0, h - 0.06, 0, [[0, 0], [0.42, 0.02], [0.52, 0.2], [0.52, 0.46], [0.42, 0.64], [0, 0.66]], lampPaint, { seg: 16, smooth: true });
  s.lathe(0, h + 0.56, 0, [[0, 0], [0.5, 0], [0.4, 0.14], [0.05, 0.3]], WAX, { seg: 16 });
}

/** A lamp beside the run, with a pennant. */
export function cheeseLamp(s: Sculpt) {
  s.cyl(0, -1, 0, 0.3, 0.26, 1.4, ROCK, { seg: 9 });
  lantern(s, 3.3);
  s.moving(Motion.flag, [0, 2.7, 0], () => s.sheet([0.08, 3, 0], [1.25, 2.62, 0], [1.2, 2.5, 0], [0.08, 2.2, 0], WAX));
}

/** Eight metres of benches in five rows, on the ledge beside the run. They look towards +z. */
export function cheeseBenches(s: Sculpt) {
  for (let i = 0; i < 5; i++) {
    s.box(0, -1, -i * 1.05, 8, 1.35 + i * 0.6, 1.05, i % 2 ? PASTE : 0xf3c64e, { bevel: 0.04 });
  }
  s.box(0, -1, -5, 8, 5.2, 0.5, WAX, { bevel: 0.12 });
  s.box(0, -1, 0.56, 8, 1.5, 0.14, WAX, { bevel: 0.05 });
  for (const x of [-4, 4]) for (const [z, y] of [[-1.4, 0.2], [-2.8, 0.7], [-3.9, 1.6], [-3.4, 0.1]]) s.ball(x, y, z, [0.05, 0.34, 0.34], HOLE, { seg: 10 });
}

/** A mousetrap 27 m tall, for a mouse that nobody would like to meet. It leans back, facing +z, on its own two legs. */
export function cheeseTrap(s: Sculpt) {
  const W = 17, H = 27, { lean, hinge, thick } = TRAP;
  s.at(0, 0, 0, () => {
    for (let i = 0; i < 5; i++) s.box((i - 2) * (W / 5), -1.2, -thick / 2, W / 5 - 0.06, H + 1.2 - Math.abs(i - 2) * 0.12, thick, [0xd9ac6c, 0xcf9f5e, 0xddb378, 0xd2a462, 0xd8aa69][i], { bevel: 0.14 });
    // Painted on the wood: a red border and, high up, the mouse it is meant for.
    for (const x of [-7.7, 7.7]) s.box(x, 0.6, 0.02, 0.34, H - 1.6, 0.06, WAX, { bevel: 0 });
    for (const y of [0.7, H - 1.1]) s.box(0, y, 0.02, 15.7, 0.34, 0.06, WAX, { bevel: 0 });
    s.at(0, 19.4, 0.03, () => {
      s.ball(0, 0, 0, [3, 2.8, 0.05], WAX, { seg: 26 });
      s.both(() => { s.ball(2.9, 2.7, 0, [1.8, 1.8, 0.05], WAX, { seg: 22 }); s.ball(1.05, 0.5, 0.03, [0.42, 0.56, 0.05], C.cream, { seg: 12 }); s.tube([[1.2, -1, 0.06], [3.9, -0.6, 0.06]], 0.07, C.cream, { seg: 4 }); s.tube([[1.2, -1.3, 0.06], [3.8, -1.6, 0.06]], 0.07, C.cream, { seg: 4 }); });
      s.ball(0, -0.85, 0.03, [0.5, 0.38, 0.06], C.cream, { seg: 12 });
    });
    // The axle, with a spring wound round it on either side.
    s.at(0, hinge, 0.9, () => {
      s.tube([[-8, 0, 0], [8, 0, 0]], 0.26, metal(C.steelDark), { seg: 9 });
      s.both(() => {
        const turns = s.fine ? 9 : 6, coil = Array.from({ length: turns * 10 + 1 }, (_, i): V3 => { const a = (i / 10) * TAU; return [2 + (i / (turns * 10)) * 4.2, Math.cos(a) * 1.15, Math.sin(a) * 1.15]; });
        s.tube(coil, 0.2, metal(C.steel), { seg: 6 });
        s.box(7.4, -0.6, -0.9, 0.9, 1.2, 1.3, metal(C.steelDark), { bevel: 0.1 });
        s.tube([[2, 1.15, 0], [1.6, -3.4, -0.7]], 0.18, metal(C.steel), { seg: 6 });
      });
    });
    // The plate with the bait on it.
    s.at(0, 5.2, 0.4, () => {
      s.box(0, -1.7, 0, 3.4, 3.4, 0.24, metal(C.brass), { bevel: 0.06 });
      s.at(0, 0, 0.5, () => {
        s.slab(0, 0, 0.35, [[-1.9, -1.1], [1.7, -1.1], [1.7, 1.2]], 1.2, PASTE, { bevel: 0.08 });
        s.slab(0, 0, 0.35, [[1.68, -1.14], [1.95, -1.1], [1.95, 1.36], [1.68, 1.24]], 1.26, WAX, { bevel: 0.05 });
        for (const [x, y, r] of [[-0.5, -0.7, 0.24], [0.5, -0.3, 0.36], [1.1, 0.4, 0.22], [1.1, -0.8, 0.18]]) s.ball(x, y, 0.95, [r, r, 0.06], HOLE, { seg: 10 });
      });
    });
  }, { rx: -lean });
  // Legs behind it.
  s.both(() => s.tube([[6.6, 19.5, -9.6], [7.4, -1.5, -17.5]], 0.55, C.woodDark, { seg: 8 }));
  s.tube([[-7, 9, -13.6], [7, 9, -13.6]], 0.4, C.woodDark, { seg: 7 });
}

/** The bar that comes down. Its hinge is at the origin and it stands straight up from there. */
export function trapBar(s: Sculpt) {
  const X = 6.9, L = 11.4;
  s.tube([[-X, 0, 0], [-X, L - 1, 0], [-X + 0.35, L - 0.3, 0], [-X + 1, L, 0], [X - 1, L, 0], [X - 0.35, L - 0.3, 0], [X, L - 1, 0], [X, 0, 0]], 0.34, metal(0xc9d1d8), { seg: 9 });
}

// --- The cable car -------------------------------------------------------------

/** Holes over a flat side that looks along +z. */
const bitten = (s: Sculpt, z: number, holes: readonly (readonly [x: number, y: number, r: number])[], paint: number) => {
  if (s.mid) for (const [x, y, r] of holes) s.ball(x, y, z, [r, r, 0.09], paint, { seg: 12 });
};

/**
 * A station: half a wheel of cheese lies over the platform, on pillars of little cheeses. The cabins come in at the front, +z, and
 * people walk in and out at the back. It stands on posts that go down into the rock.
 */
export function cheeseStation(s: Sculpt) {
  const W = 7.6, back = -5.4, front = 9.2, mid = (front + back) / 2, long = front - back;
  s.box(0, -0.35, mid, W * 2, 0.6, long, ROCK, { bevel: 0.05 });
  if (s.mid) for (let i = 0; i < 14; i++) s.box(0, 0.24, back + ((i + 0.5) * long) / 14, W * 2 - 0.3, 0.05, long / 14 - 0.05, i % 2 ? GOUDA : PASTE, { bevel: 0.01 });
  for (const x of [-6.4, 6.4]) for (const z of [2, 8]) s.cyl(x, -16, z, 0.8, 0.6, 15.8, ROCK, { seg: 10 });
  // Red lines along both edges where the cabins pass.
  for (const k of [-1, 1]) s.box(k * (ASIDE + 1.5), 0.28, mid + 1, 0.16, 0.03, long - 3, WAX, { bevel: 0.005 });
  for (const x of [-7, 7]) for (const [i, z] of [back + 0.6, mid, front - 0.6].entries()) s.at(x, 0, z, () => {
    for (let k = 0; k < 6; k++) wheel(s, 0.25 + k * 1.03, 0.62 - (k % 2) * 0.05, 1.02, [EDAM, YELLOW, WHITE, ORANGE][(k + i) % 4], { holes: 0 });
  });
  for (const x of [-7.1, 7.1]) { s.box(x, 1.1, mid + 1.6, 0.16, 0.16, long - 3.4, C.wood, { bevel: 0.03 }); if (s.mid) for (let z = back + 3.6; z < front; z += 0.9) s.box(x, 0.25, z, 0.1, 0.9, 0.1, C.wood, { bevel: 0.02 }); }
  // The half wheel: red wax all round, and the cut sides are full of holes.
  const R = 8.7, high = 5.2, y0 = 6.3, N = s.fine ? 18 : 10;
  const rim = (r: number, lift: number): V2[] => Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * Math.PI; return [Math.cos(a) * r, y0 + Math.sin(a) * lift]; });
  s.slab(0, 0, mid, [...rim(R, high), [-R, y0 - 0.35], [R, y0 - 0.35]], long + 1.6, WAX, { bevel: 0.12 });
  for (const turn of [0, Math.PI]) s.at(0, 0, mid, () => {
    const z = long / 2 + 0.8;
    s.slab(0, 0, z, [...rim(R - 0.45, high - 0.45), [-R + 0.45, y0 - 0.1], [R - 0.45, y0 - 0.1]], 0.3, PASTE, { bevel: 0.05 });
    bitten(s, z + 0.16, [[-6.3, 7.4, 0.62], [-4.8, 9, 0.42], [-3.9, 7.2, 0.36], [6.1, 7.7, 0.5], [4.6, 7.1, 0.34], [4.7, 9.1, 0.66], [-2.9, 10.2, 0.5], [2.9, 10.3, 0.36], [7.3, 6.9, 0.28], [-7.4, 6.8, 0.26]], HOLE);
    // The king of the mountain looks out of the middle. Under him a row of lamps.
    s.at(0, 8.6, z + 0.1, () => mouseHead(s, 1.5, true));
    for (let i = 0; i < 9; i++) s.ball((i - 4) * 1.7, y0 - 0.5, z - 0.1, 0.16, lampPaint, { seg: 7 });
  }, { ry: turn });
  machine(s, CHEDDAR, WAX);
  for (const [x, z] of [[-5.6, back + 1.4], [5.6, back + 1.4], [-5.6, front - 1.8], [5.6, front - 1.8]]) { s.cyl(x, 5, z, 0.02, 0.02, 1.2, C.ink, { seg: 4 }); s.ball(x, 4.85, z, 0.26, lampPaint, { seg: 9 }); }
  // Benches along the sides.
  if (s.mid) for (const k of [-1, 1]) { s.box(k * 6.4, 0.62, 5, 0.6, 0.12, 3.2, BRIE, { bevel: 0.03 }); for (const z of [3.7, 6.3]) s.box(k * 6.4, 0.25, z, 0.5, 0.4, 0.14, CHEDDAR, { bevel: 0.02 }); }
}

/** A cabin: the lower half of a round cheese, hollowed out for people to stand in, with the rest of it as a roof. Its floor is at 0. */
export function cheeseCabin(s: Sculpt) {
  const r = 1.34, seg = s.fine ? 26 : 14;
  s.lathe(0, -0.3, 0, [[0, 0], [r - 0.3, 0], [r - 0.06, 0.12], [r, 0.34], [r, 1.0], [r - 0.05, 1.18], [r - 0.17, 1.18], [r - 0.17, 0.3], [0, 0.3]], primary(), { seg, shade: [0.86, 1.04] });
  s.lathe(0, 0.8, 0, [[r - 0.2, 0], [r + 0.03, 0], [r + 0.03, 0.1], [r - 0.2, 0.1]], PASTE, { seg });
  if (s.mid) for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3, q = 0.1 + (i % 3) * 0.05; s.at(Math.sin(a) * r, 0.2 + ((i * 5) % 4) * 0.13, Math.cos(a) * r, () => s.ball(0, 0, 0, [q, q, 0.04], primary(0.72), { seg: 9 }), { ry: a }); }
  for (let k = 0; k < 4; k++) { const a = ((k + 0.5) / 4) * TAU; s.cyl(Math.sin(a) * (r - 0.1), 0.85, Math.cos(a) * (r - 0.1), 0.06, 0.06, 1.35, C.wood, { seg: 6 }); }
  // The roof has a slice missing, and is yellow inside.
  const roof: V2[] = [[0, 0], [r + 0.1, 0], [r + 0.16, 0.14], [r + 0.1, 0.4], [r - 0.1, 0.52], [0, 0.58]], gap = 0.75;
  s.lathe(0, 2.16, 0, roof, primary(), { from: gap / 2, arc: TAU - gap, seg, shade: [0.9, 1.04] });
  for (const k of [-1, 1]) s.at(0, 2.16, 0, () => s.box(0, 0.01, (r + 0.06) / 2, 0.04, 0.5, r + 0.02, PASTE, { bevel: 0.01 }), { ry: (k * gap) / 2 });
  if (s.mid) { for (let i = 0; i < 6; i++) { const a = 0.9 + i * 0.86; s.ball(Math.sin(a) * r * 0.66, 2.72, Math.cos(a) * r * 0.66, [0.14 + (i % 2) * 0.07, 0.03, 0.14 + (i % 2) * 0.07], primary(0.72), { seg: 9 }); } s.ball(0, 2.08, 0, 0.15, lampPaint, { seg: 8 }); }
  hanger(s);
}

/** A mast like a stick of candy, but of wax and cheese. */
export function cheeseMast(s: Sculpt) {
  const at = (y: number) => 1.15 - (0.65 * y) / MAST, bands = 12;
  for (let i = 0; i < bands; i++) { const y = (i * (MAST - 0.6)) / bands, h = (MAST - 0.6) / bands; s.cyl(0, y, 0, at(y), at(y + h), h, i % 2 ? WAX : GOUDA, { seg: 12 }); }
  if (s.mid) for (let i = 1; i < bands; i += 2) for (let k = 0; k < 3; k++) { const y = (i - 0.5 + k * 0.05) * ((MAST - 0.6) / bands), a = i * 1.7 + k * 2.1, r = at(y); s.at(Math.sin(a) * r, y, Math.cos(a) * r, () => s.ball(0, 0, 0, [0.24, 0.28, 0.06], HOLE, { seg: 9 }), { ry: a }); }
  mastHead(s, WAX, PASTE);
}

export const CABIN_WAX = [WAX, GOUDA, CHEDDAR, BRIE, 0x9cc26a, 0x7d5a86];
