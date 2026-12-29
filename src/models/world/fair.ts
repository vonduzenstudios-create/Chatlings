import { COASTER_AT, MARKS, trackAt, TRACK_LENGTH, type Frame } from '../../engine/fair/coaster';
import { CAROUSEL, DECK, inFrame, WHEEL } from '../../engine/fair/rides';
import { C, darker, Glow, lighter, lit, metal, primary, secondary, type Paint } from '../kit/paint';
import { Motion, type Sculpt, type V3 } from '../kit/sculpt';
import { boards } from './harbour';

/** Whirligig Pier: the boardwalk, the Sea Serpent, the Ferris wheel, the carousel, and what is sold around them. */

/** The serpent's own colours. */
const SCALES = 0x1f9e8f, BELLY = 0xf5e3a6, FIN = 0xff7a59, RAILS = 0xf7f4ea, SPINE = 0xe2563f, POSTS = 0xf2ead8;
const BULBS = [0xffd98c, 0xff8f7a, 0x7fe3d4, 0xffd98c, 0xf6a5d0];
const bulb = (s: Sculpt, x: number, y: number, z: number, i: number, r = 0.09, always = false) => s.ball(x, y, z, r, lit(BULBS[i % BULBS.length], always ? Glow.always : Glow.lamp), { seg: 6 });

/** A row of bulbs along a line. From afar there are fewer, and they are bigger. */
function bulbs(s: Sculpt, a: V3, b: V3, n: number, r = 0.08) {
  const some = s.fine ? n : s.mid ? Math.ceil(n / 2) : Math.ceil(n / 4), big = r * Math.sqrt(n / some);
  for (let i = 0; i <= some; i++) { const t = i / some; bulb(s, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, i, big); }
}

// --- Letters ----------------------------------------------------------------

/** Letters of neon tube, on a grid 2 wide and 4 high. */
const LETTERS: Record<string, [number, number][][]> = {
  A: [[[0, 0], [1, 4], [2, 0]], [[0.45, 1.4], [1.55, 1.4]]],
  B: [[[0, 0], [0, 4], [1.5, 4], [2, 3.5], [2, 2.6], [1.5, 2.1], [0, 2.1]], [[1.5, 2.1], [2, 1.6], [2, 0.5], [1.5, 0], [0, 0]]],
  D: [[[0, 0], [0, 4], [1.2, 4], [2, 3.1], [2, 0.9], [1.2, 0], [0, 0]]],
  E: [[[2, 4], [0, 4], [0, 0], [2, 0]], [[0, 2.1], [1.6, 2.1]]],
  G: [[[2, 3.3], [1.5, 4], [0.5, 4], [0, 3.3], [0, 0.7], [0.5, 0], [1.5, 0], [2, 0.7], [2, 1.9], [1.1, 1.9]]],
  H: [[[0, 0], [0, 4]], [[2, 0], [2, 4]], [[0, 2], [2, 2]]],
  I: [[[1, 0], [1, 4]]],
  L: [[[0, 4], [0, 0], [2, 0]]],
  N: [[[0, 0], [0, 4]], [[0, 4], [2, 0]], [[2, 0], [2, 4]]],
  M: [[[0, 0], [0, 4], [1, 1.6], [2, 4], [2, 0]]],
  O: [[[0.5, 0], [0, 0.7], [0, 3.3], [0.5, 4], [1.5, 4], [2, 3.3], [2, 0.7], [1.5, 0], [0.5, 0]]],
  P: [[[0, 0], [0, 4], [1.5, 4], [2, 3.5], [2, 2.5], [1.5, 2], [0, 2]]],
  R: [[[0, 0], [0, 4], [1.5, 4], [2, 3.5], [2, 2.6], [1.5, 2.1], [0, 2.1]], [[1, 2.1], [2, 0]]],
  S: [[[2, 3.4], [1.5, 4], [0.5, 4], [0, 3.4], [0, 2.6], [0.5, 2.1], [1.5, 1.9], [2, 1.4], [2, 0.6], [1.5, 0], [0.5, 0], [0, 0.6]]],
  T: [[[0, 4], [2, 4]], [[1, 4], [1, 0]]],
  U: [[[0, 4], [0, 0.7], [0.5, 0], [1.5, 0], [2, 0.7], [2, 4]]],
  W: [[[0, 4], [0.5, 0], [1, 2.6], [1.5, 0], [2, 4]]],
};
/** Words that shine day and night, read from +z. `h` is how tall they are, and `rise` lifts the middle of the word. */
export function neon(s: Sculpt, text: string, x: number, y: number, z: number, h: number, paint: (i: number) => Paint, rise = 0) {
  const u = h / 4, step = u * 2.9, wide = step * text.length - u * 0.9;
  [...text].forEach((ch, i) => {
    const left = x - wide / 2 + i * step, up = rise * Math.cos(((left + u - x) / wide) * Math.PI);
    for (const stroke of LETTERS[ch] ?? []) s.tube(stroke.map(([a, b]) => [left + a * u, y + up + b * u, z] as const), u * 0.27, paint(i), { seg: 6 });
  });
}

// --- The boardwalk ----------------------------------------------------------

/** 42 x 30 m of boards, half a metre above the water line. Two of them make the pier. */
export function pierDeck(s: Sculpt) {
  const w = (DECK.x1 - DECK.x0) / 2, d = DECK.z1 - DECK.z0, top = DECK.y;
  boards(s, w, d, top);
  for (const z of [-14.8, -9, -3, 3, 9, 14.8]) s.box(0, top - 0.44, z, w, 0.3, 0.3, C.woodDark, { bevel: 0.04 });
  for (let x = -w / 2 + 1.5; x < w / 2; x += 6.5) for (const z of [-3, 3, 9, 14.7]) s.cyl(x, -4.5, z, 0.24, 0.2, 4.5 + top - 0.3, C.woodDark, { seg: 8, shade: [0.5, 1.05] });
}

/** The way in: two striped towers and a sign, with a ramp up from the land behind it, at -z. */
export function parkGate(s: Sculpt) {
  // Boards from the path up to the deck.
  s.at(0, -0.42, -1.75, () => boards(s, 6.4, 3.5, 0.07), { rx: -0.21 });
  for (const k of [-1, 1]) s.at(k * 4.1, 0, 0, () => {
    s.box(0, -0.6, 0, 1.7, 1.5, 1.7, C.stoneLight, { bevel: 0.08 });
    // Striped like a stick of rock.
    for (let i = 0; i < 6; i++) s.cyl(0, 0.9 + i * 0.72, 0, 0.66, 0.66, 0.72, i % 2 ? C.white : [C.coral, C.teal][(k + 1) / 2], { seg: 16, bevel: 0.015 });
    s.cyl(0, 5.2, 0, 0.9, 0.9, 0.24, C.gold, { seg: 16 });
    s.lathe(0, 5.44, 0, [[0.72, 0], [0.98, 0.42], [0.9, 0.9], [0.42, 1.42], [0.12, 1.8], [0, 1.95]], k < 0 ? C.teal : C.coral, { seg: 16, smooth: true });
    s.ball(0, 7.45, 0, 0.17, lit(C.gold, Glow.lamp), { seg: 10 });
    s.moving(Motion.flag, [0, 8.7, 0], () => s.slab(0, 8.35, 0, [[0, 0.35], [0, -0.35], [1.1, 0]], 0.03, C.yellow, { bevel: 0.005 }));
    s.cyl(0, 7.5, 0, 0.035, 0.03, 1.3, C.white, { seg: 5 });
    if (s.mid) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; bulb(s, Math.sin(a) * 0.92, 5.32, Math.cos(a) * 0.92, i, 0.075); }
  });
  // The board between them, higher in the middle.
  const low = (x: number) => 4.05 + 0.75 * Math.cos((x / 3.6) * (Math.PI / 2)), high = (x: number) => 5.5 + 0.95 * Math.cos((x / 3.6) * (Math.PI / 2));
  const xs = Array.from({ length: 13 }, (_, i) => -3.6 + i * 0.6);
  s.slab(0, 0, 0, [...xs.map((x) => [x, low(x)] as const), ...[...xs].reverse().map((x) => [x, high(x)] as const)], 0.3, C.navy, { bevel: 0.04 });
  for (const edge of [low, high]) {
    s.tube(xs.map((x) => [x, edge(x), 0] as const), 0.13, C.gold, { seg: 7 });
    const n = s.fine ? 24 : 12;
    if (s.mid) for (let i = 0; i <= n; i++) { const x = -3.5 + (i / n) * 7; for (const z of [-0.2, 0.2]) bulb(s, x, edge(x), z, i, 0.06); }
  }
  const word = (i: number) => lit([0xffe08a, 0xff9a80, 0x86eadb][i % 3], Glow.always);
  neon(s, 'WHIRLIGIG', 0, 4.42, 0.2, 0.85, word, 0.72);
  s.at(0, 0, 0, () => neon(s, 'WHIRLIGIG', 0, 4.42, 0.2, 0.85, word, 0.72), { ry: Math.PI });
}

// --- The Sea Serpent --------------------------------------------------------

/** Everything about the track is measured from here. */
const near = ({ x, y, z }: { x: number; y: number; z: number }): V3 => [x - COASTER_AT.x, y, z - COASTER_AT.z];
const GAUGE = 0.5, DEEP = 4.5;

interface Post { from: V3; to: V3; /** How thick it is at the top and at the bottom. */ r: number; foot: number }
/** Whether the train would hit somebody's elbow on something here, as it goes by. */
const inTheWay = (x: number, y: number, z: number, line: Frame[]) => line.some(({ at, ahead: f, up: u }) => {
  const d = [x + COASTER_AT.x - at.x, y - at.y, z + COASTER_AT.z - at.z], along = d[0] * f.x + d[1] * f.y + d[2] * f.z, up = d[0] * u.x + d[1] * u.y + d[2] * u.z;
  return Math.abs(along) < 0.6 && up > -0.45 && up < 2.3 && d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - along ** 2 - up ** 2 < 1.45 ** 2;
});

/** What holds the track up: posts to the bottom of the sea wherever a train leaves room for them, and a frame for the loop. */
export function supports(): Post[] {
  const line = Array.from({ length: Math.round(TRACK_LENGTH) }, (_, i) => trackAt(i, 0.4)), out: Post[] = [];
  const add = (from: V3, to: V3, r: number, foot = r): boolean => {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    for (let k = 0; k < far; k += 0.4) { const t = k / far; if (inTheWay(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t, line)) return false; }
    out.push({ from, to, r, foot });
    return true;
  };
  let last = -9;
  line.forEach((f, at) => {
    if (at - last < 6.4 || f.up.y < 0.55) return;
    const [x, y, z] = near(inFrame(f, 0, -0.6, 0)), r = 0.17 + Math.max(0, y) * 0.006;
    if (!add([x, -DEEP, z], [x, y, z], r, r * 1.15)) return;
    last = at;
    // The tall ones stand on three legs.
    if (y > 9) for (const [dx, dz] of [[0, -2.6], [2.2, 1.6]]) add([x + dx, -DEEP, z + dz], [x, y * 0.72, z], r * 0.75);
  });
  // The loop hangs from a frame that stands well clear of it on both sides.
  const [lx, ly, lz] = near(inFrame(trackAt(MARKS.loop, 0.4), 0, -0.62, 0));
  out.push({ from: [lx, ly + 0.15, lz - 2], to: [lx, ly + 0.15, lz + 2], r: 0.26, foot: 0.26 });
  for (const k of [-1, 1]) {
    const wide = [4.5, 5.5, 6.5, 7.5, 8.5].find((w) => add([lx, -DEEP, lz + k * w], [lx, ly + 0.15, lz + k * 2], 0.28)) ?? 0, half = lz + k * (2 + (wide - 2) * 0.45);
    if (wide) for (const x of [-5, 5]) add([lx + x, -DEEP, lz + k * wide], [lx, ly + 0.15 - (ly + 0.15 + DEEP) * 0.45, half], 0.18);
  }
  return out;
}

export function coasterTrack(s: Sculpt) {
  const step = s.fine ? 0.6 : s.mid ? 1.2 : 2, n = Math.round(TRACK_LENGTH / step);
  const frames = Array.from({ length: n }, (_, i) => trackAt((i * TRACK_LENGTH) / n, 0.4));
  const on = (f: Frame, x: number, y: number) => near(inFrame(f, x, y, 0));
  for (const x of [-GAUGE, GAUGE]) s.tube(frames.map((f) => on(f, x, -0.08)), 0.08, metal(RAILS, 0.35), { seg: 6, closed: true });
  s.tube(frames.map((f) => on(f, 0, -0.58)), 0.2, SPINE, { seg: 8, closed: true });
  // Ties hold the rails to the spine.
  if (s.mid) for (let i = 0; i < n; i += 2) for (const x of [-GAUGE, GAUGE]) s.tube([on(frames[i], x, -0.1), on(frames[i], 0, -0.58)], 0.045, SPINE, { seg: 4, caps: 'none' });
  // The chain up the first hill, and a walkway beside it for whoever has to go and look at the chain.
  const climb = Array.from({ length: Math.round((MARKS.crest - 14) / 1.2) }, (_, i) => trackAt(14 + i * 1.2, 0.4));
  s.tube(climb.map((f) => on(f, 0, -0.22)), 0.07, C.ink, { seg: 4 });
  if (s.mid) {
    for (const f of climb.slice(2, -4)) s.tube([on(f, -0.95, -0.35), on(f, -1.6, -0.35)], 0.13, C.woodDark, { seg: 4, flat: 0.4 });
    s.tube(climb.slice(2, -4).map((f) => on(f, -1.62, 0.62)), 0.035, C.white, { seg: 4 });
    for (let i = 2; i < climb.length - 4; i += 3) s.tube([on(climb[i], -1.62, -0.35), on(climb[i], -1.62, 0.62)], 0.03, C.white, { seg: 4 });
  }
  for (const { from, to, r, foot } of supports()) {
    if (from[0] === to[0] && from[2] === to[2]) s.cyl(from[0], from[1], from[2], foot, r, to[1] - from[1], POSTS, { seg: 9, shade: [0.72, 1.03] });
    else s.tube([from, to], [foot, r], POSTS, { seg: 7 });
    if (s.mid && foot !== r && to[1] > 3) s.cyl(to[0], to[1] - 0.5, to[2], r, r * 1.7, 0.45, SPINE, { seg: 9 });
  }
  const [lx, ly, lz] = on(trackAt(MARKS.loop, 0.4), 0, -0.62);
  s.ball(lx, ly + 0.55, lz, 0.5, C.gold, { seg: 12 });
  // Lights all the way round.
  for (let at = 0, i = 0; at < TRACK_LENGTH; at += s.fine ? 1.5 : s.mid ? 3 : 5, i++) {
    const f = trackAt(at, 0.4);
    for (const x of [-0.72, 0.72]) { const p = on(f, x, -0.32); bulb(s, p[0], p[1], p[2], i, s.fine ? 0.085 : s.mid ? 0.12 : 0.18); }
  }
  // On top of the first hill, a flag to say so.
  const c = trackAt(MARKS.crest, 0.4), [cx, cy, cz] = on(c, 1.6, 0);
  s.cyl(cx, cy - 1, cz, 0.07, 0.05, 4.2, C.white, { seg: 6 });
  s.tube([[cx, cy - 0.9, cz], on(c, 0, -0.6)], 0.09, POSTS, { seg: 5 });
  s.moving(Motion.flag, [cx, cy + 3, cz], () => s.slab(cx, cy + 2.6, cz, [[0, 0.5], [0, -0.5], [2.1, 0]], 0.04, FIN, { bevel: 0.01 }));
}

/** One car: a tub with two rows of two seats, scales along its sides and a fin on the back. The rails are at height 0. */
function tub(s: Sculpt, front: boolean) {
  const paint = SCALES;
  s.box(0, 0.12, 0, 1.6, 0.16, 2.3, darker(paint, 0.35), { bevel: 0.04 });
  for (const k of [-1, 1]) {
    s.box(k * 0.79, 0.2, -0.04, 0.12, 0.44, 2.3, paint, { bevel: 0.05 });
    s.box(k * 0.8, 0.16, -0.04, 0.15, 0.14, 2.34, BELLY, { bevel: 0.03 });
    // Scales.
    if (s.fine) for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) s.ball(k * 0.85, 0.38 + j * 0.15, -0.95 + i * 0.31 + j * 0.15, [0.03, 0.09, 0.13], lighter(paint, 0.12 + 0.12 * ((i + j) % 2)), { seg: 7 });
    if (s.mid) for (const z of [-0.8, 0.8]) { s.box(k * 0.55, -0.1, z, 0.2, 0.26, 0.4, C.steelDark, { bevel: 0.03 }); s.at(k * 0.52, 0.02, z, () => s.cyl(0, -0.06, 0, 0.14, 0.14, 0.12, C.ink, { seg: 10 }), { rz: Math.PI / 2 }); }
  }
  s.box(0, 0.2, -1.13, 1.6, 0.58, 0.12, paint, { bevel: 0.05 });
  if (!front) s.box(0, 0.2, 1.08, 1.6, 0.42, 0.12, paint, { bevel: 0.05 });
  for (const z of [0.5, -0.67]) {
    s.box(0, 0.28, z, 1.44, 0.34, 0.46, C.navy, { bevel: 0.06 });
    s.box(0, 0.5, z - 0.3, 1.44, 0.6, 0.13, C.navy, { bevel: 0.05, lean: [0, -0.06] });
    // The bar that holds everybody in, at the height of their hands.
    s.tube([[-0.68, 0.5, z + 0.52], [-0.68, 1, z + 0.4], [0.68, 1, z + 0.4], [0.68, 0.5, z + 0.52]], 0.04, metal(C.gold, 0.7), { seg: 6 });
  }
  if (s.mid && !front) s.slab(0, 0.76, -1.16, [[-0.3, 0], [0.3, 0], [0, 0.42]], 0.08, FIN, { bevel: 0.02 });
  s.box(0, 0.02, -1.35, 0.14, 0.12, 0.5, C.steelDark);
  if (s.mid) for (const k of [-1, 1]) for (const z of [-0.95, 0, 0.95]) bulb(s, k * 0.88, 0.22, z, z > 0 ? 1 : 2, 0.05);
}
export const coasterCar = (s: Sculpt) => tub(s, false);

/** The first car, with the serpent's head on it. It looks pleased with itself. */
export function coasterFront(s: Sculpt) {
  tub(s, true);
  s.ball(0, 0.46, 1.42, [0.72, 0.46, 0.66], SCALES, { seg: 18, pow: 2.5 });
  s.ball(0, 0.4, 1.95, [0.52, 0.32, 0.5], SCALES, { seg: 16, pow: 2.4 });
  s.ball(0, 0.22, 1.86, [0.5, 0.2, 0.52], BELLY, { seg: 14, pow: 2.4 });
  // A wide grin with a few teeth.
  if (s.mid) for (const k of [-1, 1]) {
    s.tube([[0, 0.27, 2.44], [k * 0.3, 0.29, 2.32], [k * 0.5, 0.38, 2]], 0.022, C.ink, { seg: 5 });
    s.cyl(k * 0.16, 0.16, 2.4, 0.005, 0.045, 0.12, C.white, { seg: 5 });
    s.ball(k * 0.14, 0.56, 2.38, 0.04, C.ink, { seg: 6 });
  }
  for (const k of [-1, 1]) {
    s.ball(k * 0.34, 0.86, 1.62, 0.2, C.white, { seg: 12 });
    s.ball(k * 0.36, 0.88, 1.75, 0.105, C.ink, { seg: 10 });
    if (s.mid) s.ball(k * 0.32, 0.93, 1.84, 0.03, lit(0xffffff, Glow.always), { seg: 5 });
    s.tube([[k * 0.5, 0.86, 1.34], [k * 0.72, 1.02, 1.22], [k * 0.8, 1.2, 1.1]], [0.07, 0.05, 0.015], C.gold, { seg: 7 });
    // Fins where ears would be.
    s.at(k * 0.72, 0.5, 1.2, () => s.slab(0, 0, 0, [[0, -0.16], [0, 0.22], [k * 0.42, 0.34], [k * 0.3, 0.06], [k * 0.42, -0.12]], 0.05, FIN, { bevel: 0.01 }), { ry: k * 0.5 });
  }
  if (s.mid) for (let i = 0; i < 3; i++) s.at(0, 0.84 - i * 0.02, 1.62 - i * 0.24, () => s.slab(0, 0, 0, [[-0.13, 0], [0.13, 0], [-0.1, 0.24 - i * 0.03]], 0.06, FIN, { bevel: 0.01 }), { ry: Math.PI / 2 });
}

/** Where trains wait: a platform beside the deck, and a striped roof over both. The deck is at height 0, and the rails at z 2.5. */
export function coasterStation(s: Sculpt) {
  const w = 26;
  s.at(0, 0, 1.02, () => boards(s, 29, 1.05, 0));
  s.box(0, -0.06, 1.5, 29, 0.08, 0.12, C.yellow, { bevel: 0.02 });
  s.box(0, -0.42, 1, 29, 0.24, 0.3, C.woodDark);
  // Seaward side.
  s.at(0, 0, 4.4, () => boards(s, 27, 1.7, 0));
  for (let i = 0; i < 5; i++) {
    const x = -w / 2 + (i * w) / 4;
    s.cyl(x, -5, 4.7, 0.2, 0.18, 5, C.woodDark, { seg: 8, shade: [0.5, 1] });
    for (const z of [-2.3, 4.7]) {
      s.cyl(x, 0, z, 0.13, 0.11, 3.7, C.white, { seg: 10 });
      s.cyl(x, 0, z, 0.2, 0.17, 0.5, C.teal, { seg: 10 });
    }
    s.tube([[x, 3.7, -2.4], [x, 4.75, 1.2], [x, 3.7, 4.8]], 0.09, C.white, { seg: 6, smooth: 8 });
  }
  for (const z of [-2.3, 4.7]) s.box(0, 3.6, z, w + 0.6, 0.2, 0.2, C.gold, { bevel: 0.04 });
  // The roof, in stripes.
  const n = s.fine ? 26 : 13, each = (w + 1.4) / n;
  for (let i = 0; i < n; i++) {
    const x = -(w + 1.4) / 2 + each * (i + 0.5), paint = s.lod === 2 ? C.coral : i % 2 ? C.cream : C.coral;
    for (const [z0, y0, z1, y1] of [[-2.95, 3.72, -0.6, 4.55], [-0.6, 4.55, 1.2, 4.82], [1.2, 4.82, 3, 4.55], [3, 4.55, 5.35, 3.72]] as const) {
      const long = Math.hypot(z1 - z0, y1 - y0);
      s.at(x, (y0 + y1) / 2, (z0 + z1) / 2, () => s.box(0, 0, 0, each, 0.1, long + 0.05, paint, { bevel: 0.01 }), { rx: -Math.atan2(y1 - y0, z1 - z0) });
    }
    if (s.mid) for (const z of [-2.98, 5.38]) s.slab(x, 3.72, z, [[-each / 2, 0], [each / 2, 0], [each / 2, -0.2], [0, -0.38], [-each / 2, -0.2]], 0.05, i % 2 ? C.cream : C.coral, { bevel: 0.005 });
  }
  bulbs(s, [-w / 2, 3.55, -2.5], [w / 2, 3.55, -2.5], 40, 0.07);
  // Its name, over the side where people wait.
  s.box(0, 4.35, -1.75, 11.4, 1.5, 0.16, C.navy, { bevel: 0.05 });
  s.at(0, 0, 0, () => neon(s, 'SEA SERPENT', 0, 4.67, 1.88, 0.86, (i) => lit(i < 3 ? 0x86eadb : 0xffa58c, Glow.always)), { ry: Math.PI });
  // The one who presses the button stands in here.
  s.at(-11.4, 0, 4.45, () => {
    s.box(0, 0, 0, 1.6, 1, 1.1, C.teal, { bevel: 0.05 });
    s.box(0, 1, 0, 1.5, 1.05, 1, { c: 0x9fd0e0, glow: Glow.window }, { bevel: 0.03 });
    s.box(0, 2.05, 0, 1.9, 0.14, 1.4, C.gold, { bevel: 0.04 });
  });
}

// --- The Ferris wheel -------------------------------------------------------

/** Turns round its middle, along z. Cabins hang between its two rims. */
export function ferrisWheel(s: Sculpt) {
  const { r, cabins } = WHEEL, SIDE = 1.12, round = (far: number, a: number, z: number): V3 => [Math.sin(a) * far, -Math.cos(a) * far, z];
  const ring = (far: number, z: number, thick: number, paint: Paint) => s.tube(Array.from({ length: s.fine ? 96 : s.mid ? 48 : 32 }, (_, i, { length } = { length: s.fine ? 96 : s.mid ? 48 : 32 }) => round(far, (i / length) * Math.PI * 2, z)), thick, paint, { seg: 6, closed: true });
  for (const z of [-SIDE, SIDE]) {
    ring(r, z, 0.13, C.white);
    ring(r - 1.5, z, 0.09, C.coral);
    ring(r * 0.42, z, 0.08, C.coral);
    for (let i = 0; i < cabins; i++) {
      const a = (i / cabins) * Math.PI * 2, b = ((i + 0.5) / cabins) * Math.PI * 2, c = ((i + 1) / cabins) * Math.PI * 2;
      s.tube([round(0.6, a, z * 0.75), round(r, a, z)], 0.07, C.white, { seg: 5 });
      if (s.mid) { s.tube([round(r, a, z), round(r - 1.5, b, z)], 0.05, C.white, { seg: 4 }); s.tube([round(r - 1.5, b, z), round(r, c, z)], 0.05, C.white, { seg: 4 }); }
      bulbs(s, round(1.4, a, z * 1.08), round(r - 1.6, a, z * 1.08), 14, 0.075);
      for (let k = 0; k < (s.fine ? 4 : 2); k++) { const p = round(r, a + (k / (s.fine ? 4 : 2)) * (c - a), z * 1.14); bulb(s, p[0], p[1], p[2], i + k, s.fine ? 0.1 : 0.15); }
    }
    s.at(0, 0, z * 0.9, () => s.cyl(0, -0.15, 0, 1.05, 1.05, 0.3, C.gold, { seg: 20 }), { rx: Math.PI / 2 });
    // A star in the middle.
    s.at(0, 0, z * 1.1, () => s.slab(0, 0, 0, Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2, far = i % 2 ? 0.36 : 0.84; return [Math.sin(a) * far, Math.cos(a) * far] as const; }), 0.18, lit(0xffe08a, Glow.lamp), { bevel: 0.03 }));
  }
  for (let i = 0; i < cabins; i++) { const a = (i / cabins) * Math.PI * 2; s.tube([round(r, a, -SIDE), round(r, a, SIDE)], 0.07, C.steel, { seg: 6 }); }
}

/** What holds the wheel up. It stands on the deck, with the axle at the height of the wheel's middle. */
export function ferrisStand(s: Sculpt) {
  const h = WHEEL.y - DECK.y;
  for (const z of [-1, 1]) {
    for (const x of [-1, 1]) {
      s.tube([[x * 6.2, 0, z * 2.3], [0, h, z * 1.75]], [0.32, 0.22], C.teal, { seg: 9 });
      s.box(x * 6.2, 0, z * 2.3, 1.1, 0.35, 1.1, C.stoneLight, { bevel: 0.05 });
    }
    s.tube([[-3.6, h * 0.42, z * 2.07], [3.6, h * 0.42, z * 2.07]], 0.14, C.teal, { seg: 7 });
  }
  s.at(0, h, 0, () => s.cyl(0, -2, 0, 0.3, 0.3, 4, C.steelDark, { seg: 12 }), { rx: Math.PI / 2 });
  // A step to get in from.
  s.box(0, 0, -1.25, 4.6, 0.12, 0.8, C.yellow, { bevel: 0.03 });
  // The ticket booth.
  s.at(5.1, 0, -3.4, () => {
    s.box(0, 0, 0, 1.3, 1.05, 1.1, C.coral, { bevel: 0.05 });
    for (const x of [-0.6, 0.6]) for (const k of [-0.5, 0.5]) s.box(x, 1.05, k, 0.09, 1.1, 0.09, C.white);
    s.lathe(0, 2.1, 0, [[1.05, 0], [0.75, 0.25], [0.2, 0.85], [0, 1]], C.teal, { seg: 10 });
    s.ball(0, 3.15, 0, 0.11, lit(C.gold), { seg: 8 });
  });
}

/** Hangs from its top. Two people look at the town, back to back with two who look at the sea. */
export function ferrisCabin(s: Sculpt) {
  const low = -WHEEL.hangs;
  s.cyl(0, -0.12, 0, 0.14, 0.14, 0.24, C.gold, { seg: 8 });
  for (const x of [-0.82, 0.82]) for (const z of [-0.68, 0.68]) s.tube([[x, low + 0.7, z], [x * 0.95, -0.38, z * 0.95]], 0.04, C.white, { seg: 5 });
  s.lathe(0, -0.42, 0, [[1.16, 0], [1.1, 0.1], [0.55, 0.32], [0.1, 0.42], [0, 0.42]], primary(), { seg: 12 });
  s.box(0, low, 0, 1.76, 0.12, 1.5, C.woodLight, { bevel: 0.03 });
  for (const z of [-0.74, 0.74]) s.box(0, low + 0.06, z, 1.8, 0.62, 0.09, primary(), { bevel: 0.03 });
  for (const x of [-0.87, 0.87]) s.box(x, low + 0.06, 0, 0.09, 0.62, 1.5, primary(0.9), { bevel: 0.03 });
  for (const z of [-0.76, 0.76]) s.box(0, low + 0.64, z, 1.86, 0.08, 0.14, C.white, { bevel: 0.02 });
  s.box(0, low + 0.12, 0, 1.6, 0.42, 0.66, C.woodDark, { bevel: 0.03 });
  s.box(0, low + 0.5, 0, 1.6, 0.5, 0.1, C.woodDark, { bevel: 0.03 });
  bulb(s, 0, -0.56, 0, 0, 0.1);
}

// --- The carousel -----------------------------------------------------------

/** The step round it, which stays where it is. */
export function carouselBase(s: Sculpt) {
  const { r } = CAROUSEL;
  s.cyl(0, 0, 0, r + 0.45, r + 0.4, 0.12, C.stoneLight, { seg: 36 });
  s.cyl(0, 0.1, 0, r * 0.5, r * 0.5, 0.1, C.stoneDark, { seg: 20 });
}

/** Floor, middle and roof, which go round. Its floor is at height 0. */
export function carouselTop(s: Sculpt) {
  const { r } = CAROUSEL, TOP = 3.7;
  s.cyl(0, -0.17, 0, r, r, 0.17, C.woodLight, { seg: 36, bevel: 0.02 });
  s.lathe(0, -0.16, 0, [[r + 0.05, 0], [r + 0.05, 0.14]], C.coral, { seg: 36 });
  // Mirrors and gold round the middle.
  const n = 10;
  for (let i = 0; i < n; i++) s.at(0, 0, 0, () => {
    s.box(0, 0, 1.42, 0.86, TOP, 0.12, i % 2 ? C.coral : C.cream, { bevel: 0.03 });
    if (s.mid) { s.ball(0, 1.75, 1.49, [0.27, 0.62, 0.04], metal(0xbfe3ea, 0.9), { seg: 14 }); bulb(s, 0, 2.6, 1.52, i, 0.06); bulb(s, 0, 0.9, 1.52, i + 1, 0.06); }
  }, { ry: (i / n) * Math.PI * 2 });
  // The roof, in sixteen stripes.
  const stripes = 16, wide = (Math.PI * 2) / stripes;
  for (let i = 0; i < stripes; i++) {
    const paint = i % 2 ? C.cream : C.teal;
    s.lathe(0, TOP, 0, [[r + 0.45, 0.55], [r * 0.62, 1.25], [r * 0.24, 1.9], [0.32, 2.5]], paint, { seg: 6, arc: wide * 1.001, from: i * wide });
    s.lathe(0, TOP, 0, [[r + 0.45, -0.1], [r + 0.45, 0.56]], i % 2 ? C.coral : C.gold, { seg: 6, arc: wide * 1.001, from: i * wide });
    const a = (i + 0.5) * wide;
    if (s.mid) s.at(Math.sin(a) * (r + 0.47), TOP - 0.1, Math.cos(a) * (r + 0.47), () => s.ball(0, 0, 0, [0.72, 0.28, 0.05], i % 2 ? C.coral : C.gold, { seg: 10, from: 0.5 }), { ry: a });
    for (let k = 0; k < (s.fine ? 3 : 1); k++) { const b = (i + (k + 0.5) / (s.fine ? 3 : 1)) * wide; bulb(s, Math.sin(b) * (r + 0.52), TOP + 0.25, Math.cos(b) * (r + 0.52), i + k, s.fine ? 0.08 : 0.12); }
  }
  // Seen from below.
  s.lathe(0, TOP, 0, [[1.4, 0.62], [r + 0.42, 0.32]], darker(C.cream, 0.12), { seg: 32 });
  s.lathe(0, TOP, 0, [[r + 0.42, 0.3], [1.4, 0.6]], darker(C.cream, 0.12), { seg: 32 });
  s.lathe(0, TOP + 2.45, 0, [[0.34, 0], [0.42, 0.2], [0.2, 0.5], [0.05, 0.8], [0, 0.85]], C.gold, { seg: 12 });
  s.cyl(0, TOP + 3.2, 0, 0.04, 0.03, 1.1, C.white, { seg: 5 });
  s.moving(Motion.flag, [0, TOP + 4.1, 0], () => s.slab(0, TOP + 3.95, 0, [[0, 0.28], [0, -0.28], [0.95, 0]], 0.03, C.coral, { bevel: 0.005 }));
}

/** A wooden horse at full gallop, with its pole. The middle of its saddle is at height 0. */
export function carouselHorse(s: Sculpt) {
  const hoof = secondary(), coat = primary();
  s.cyl(0, -0.95, 0, 0.035, 0.035, 3.9, metal(C.gold, 0.75), { seg: 7 });
  s.ball(0, -0.27, 0, [0.22, 0.25, 0.55], coat, { seg: 16, pow: 2.3 });
  // Neck and head, held high.
  s.tube([[0, -0.18, 0.38], [0, 0.12, 0.62], [0, 0.4, 0.72]], [0.19, 0.145, 0.12], coat, { seg: 10 });
  s.tube([[0, 0.42, 0.7], [0, 0.34, 0.93], [0, 0.26, 1.06]], [0.125, 0.095, 0.075], coat, { seg: 9 });
  for (const k of [-1, 1]) {
    s.cyl(k * 0.065, 0.5, 0.68, 0.035, 0.008, 0.13, coat, { seg: 6 });
    if (s.mid) s.ball(k * 0.1, 0.42, 0.84, 0.025, C.ink, { seg: 6 });
    // All four feet off the ground.
    s.tube([[k * 0.13, -0.4, 0.36], [k * 0.14, -0.55, 0.68], [k * 0.14, -0.78, 0.6 + k * 0.08]], [0.085, 0.06, 0.05], coat, { seg: 7 });
    s.tube([[k * 0.13, -0.4, -0.38], [k * 0.14, -0.6, -0.6], [k * 0.14, -0.72, -0.86 + k * 0.06]], [0.1, 0.065, 0.05], coat, { seg: 7 });
    s.ball(k * 0.14, -0.81, 0.6 + k * 0.08, 0.062, hoof, { seg: 7 });
    s.ball(k * 0.14, -0.75, -0.9 + k * 0.06, 0.062, hoof, { seg: 7 });
  }
  // Mane and tail in the colour of the hooves.
  for (let i = 0; i < (s.fine ? 6 : 3); i++) { const t = i / (s.fine ? 5 : 2); s.ball(0, 0.5 - t * 0.52, 0.6 - t * 0.28, [0.05, 0.12, 0.12], hoof, { seg: 8 }); }
  s.tube([[0, -0.15, -0.5], [0, -0.12, -0.72], [0, -0.42, -0.86], [0, -0.62, -0.98]], [0.06, 0.09, 0.08, 0.02], hoof, { seg: 7 });
  // Saddle and bridle.
  s.ball(0, -0.06, -0.02, [0.235, 0.1, 0.27], C.coral, { seg: 12 });
  s.ball(0, -0.13, -0.02, [0.25, 0.14, 0.33], C.gold, { seg: 12 });
  if (s.mid) { s.at(0, 0.3, 0.98, () => s.lathe(0, 0, 0, [[0.095, -0.02], [0.095, 0.02]], C.coral, { seg: 8 }), { rx: 1.1 }); s.tube([[0, 0.3, 0.96], [0.12, 0.2, 0.7], [0, 0.16, 0.36]], 0.012, C.coral, { seg: 4 }); }
}

// --- What there is to buy ---------------------------------------------------

/** Rings on bottles, three for a coin. Nobody has ever won the bear. */
export function prizeStall(s: Sculpt) {
  const w = 3.2, d = 2;
  s.box(0, 0, -d / 2, w, 2.5, 0.12, C.navy, { bevel: 0.03 });
  for (const k of [-1, 1]) { s.box(k * (w / 2), 0, -0.35, 0.12, 2.5, 1.4, C.teal, { bevel: 0.03 }); s.box(k * (w / 2 - 0.05), 0, d / 2, 0.12, 2.55, 0.12, C.white, { bevel: 0.02 }); }
  s.box(0, 0, d / 2 - 0.15, w, 0.85, 0.35, C.coral, { bevel: 0.04 });
  s.box(0, 0.85, d / 2 - 0.12, w + 0.16, 0.08, 0.5, C.woodLight, { bevel: 0.02 });
  const n = s.mid ? 8 : 4;
  for (let i = 0; i < n; i++) s.at(-w / 2 - 0.2 + ((i + 0.5) * (w + 0.4)) / n, 2.62, 0.1, () => s.box(0, 0, 0, (w + 0.4) / n, 0.09, d + 0.7, i % 2 ? C.yellow : C.white, { bevel: 0.01 }), { rx: 0.16 });
  bulbs(s, [-w / 2, 2.45, d / 2 + 0.42], [w / 2, 2.45, d / 2 + 0.42], 10, 0.07);
  if (!s.mid) return;
  // Prizes on the wall: bears, balls and one fish.
  for (let i = 0; i < 9; i++) {
    const x = -1.2 + (i % 3) * 1.2 + (i > 5 ? 0.15 : 0), y = 1.05 + Math.floor(i / 3) * 0.52, c = [C.pink, C.yellow, C.teal, C.woodLight, C.purple, C.coral, C.blue, C.cream, C.green][i];
    s.ball(x, y, -0.78, 0.17, c, { seg: 10 });
    if (i % 4 === 3) { s.slab(x + 0.24, y, -0.78, [[0, 0], [0.16, 0.13], [0.16, -0.13]], 0.05, c); continue; }
    if (i % 2) continue;
    s.ball(x, y + 0.21, -0.75, 0.12, c, { seg: 9 });
    for (const k of [-1, 1]) { s.ball(x + k * 0.09, y + 0.31, -0.76, 0.045, c, { seg: 6 }); s.ball(x + k * 0.045, y + 0.23, -0.64, 0.016, C.ink, { seg: 5 }); }
  }
  for (let i = 0; i < 6; i++) { s.cyl(-0.9 + i * 0.36, 0.93, 0.7, 0.055, 0.03, 0.26, [C.green, C.blue, C.brass][i % 3], { seg: 7 }); if (s.fine && i % 2) s.at(-0.9 + i * 0.36, 1.05, 0.7, () => s.lathe(0, 0, 0, [[0.09, 0], [0.12, 0.02], [0.09, 0.04]], C.red, { seg: 12 })); }
}

/** A red cart full of popcorn. */
export function popcornCart(s: Sculpt) {
  s.box(0, 0.45, 0, 1.5, 0.75, 0.85, C.red, { bevel: 0.05 });
  s.box(0, 1.2, 0, 1.6, 0.08, 0.95, C.gold, { bevel: 0.02 });
  for (const x of [-0.7, 0.7]) for (const z of [-0.38, 0.38]) s.box(x, 1.28, z, 0.07, 0.85, 0.07, C.gold);
  s.box(0, 2.1, 0, 1.7, 0.1, 1.05, C.red, { bevel: 0.03 });
  s.box(0, 2.2, 0, 1.3, 0.22, 0.75, C.cream, { taper: 0.7, bevel: 0.03 });
  for (const x of [-0.5, 0.5]) for (const z of [-0.47, 0.47]) s.at(x, 0.32, z, () => { s.cyl(0, -0.04, 0, 0.32, 0.32, 0.08, C.gold, { seg: 14 }); s.cyl(0, -0.05, 0, 0.09, 0.09, 0.1, C.red, { seg: 8 }); }, { rx: Math.PI / 2 });
  const n = s.fine ? 46 : s.mid ? 14 : 5, big = s.fine ? 0.1 : s.mid ? 0.17 : 0.28;
  for (let i = 0; i < n; i++) { const x = ((i * 0.618) % 1) - 0.5, z = ((i * 0.381) % 1) - 0.5; s.ball(x * 1.2, 1.3 + 0.3 * (1 - 2 * Math.abs(x)) * ((i * 0.27) % 1), z * 0.6, big, i % 3 ? 0xfff3cf : 0xffe39a, { seg: 6 }); }
  s.ball(0, 1.98, 0, 0.09, lit(C.lampLight, Glow.always), { seg: 8 });
  if (s.mid) for (let i = 0; i < 4; i++) s.box(-0.56 + i * 0.375, 0.5, 0.435, 0.12, 0.62, 0.02, C.cream);
}
