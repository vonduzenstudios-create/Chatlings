import { makeRng } from '../../sim/rng';

/**
 * The Gorgon's Kitchen: a round stadium whose floor is a labyrinth of cooking surfaces. Five rings of counters stand round a
 * stage, with ways through them that never line up, except for the aisle that comes in from the south. Everything about it
 * can be worked out by whoever needs it: the rules, the town plan, the cameras and the pictures. No three.js in here.
 *
 * Angles start in the south and go round by the east, so x is the sine and z the cosine.
 */

export const KITCHEN = {
  name: 'The Gorgon\u2019s Kitchen', x: -434, z: -26,
  /** The stage in the middle, and how high it is. */
  stage: 5.6, high: 0.9,
  /** Where the serving counters of the teams stand, round the stage. */
  pass: 8.7,
  /** The wall round the floor. Behind it is the walk for whoever is out, up to `walk`, which lies `up` higher. Then come the stands. */
  wall: 36, walk: 42, up: 1.2, rim: 54,
  /** Half the width of the way in, in the south. */
  gate: 3.4,
};
const TAU = Math.PI * 2;

/** The middle of each ring of counters, and of the lanes between them. Lane 0 goes round the serving counters, and lane 5 along the wall. */
export const RINGS = [13, 17.6, 22.2, 26.8, 31.4] as const;
export const LANES = [10.9, 15.3, 19.9, 24.5, 29.1, 33.7] as const;
/** The size of everything that people cook at, and of the shelves across a lane. */
export const UNIT = { w: 2.2, d: 1.1, low: 0.82, tall: 2.6 }, SHELF = { w: 3.3, d: 0.9 };
/** From the middle of a counter to somebody at work there. */
const STANDS = UNIT.d / 2 + 0.3;

/** What people do there: get something, chop it, or cook it. */
export type Job = 'fetch' | 'chop' | 'cook';
export const UNITS = {
  gk_stove: { job: 'cook', tall: false }, gk_grill: { job: 'cook', tall: false }, gk_fryer: { job: 'cook', tall: false },
  gk_board: { job: 'chop', tall: false }, gk_sink: { job: 'chop', tall: false }, gk_bakery: { job: 'chop', tall: false },
  gk_crates: { job: 'fetch', tall: false }, gk_fridge: { job: 'fetch', tall: true }, gk_ovens: { job: 'cook', tall: true },
} as const satisfies Record<string, { job: Job; tall: boolean }>;
export type UnitKind = keyof typeof UNITS;

export interface Point { x: number; z: number }
export const polar = (r: number, a: number): Point => ({ x: KITCHEN.x + Math.sin(a) * r, z: KITCHEN.z + Math.cos(a) * r });
export const outOf = (p: Point) => Math.hypot(p.x - KITCHEN.x, p.z - KITCHEN.z);
export const angleOf = (p: Point) => Math.atan2(p.x - KITCHEN.x, p.z - KITCHEN.z);
/** From -PI to PI. */
export const wrap = (a: number) => a - TAU * Math.round(a / TAU);

export interface Unit { kind: UnitKind; ring: number; a: number; x: number; z: number; tall: boolean }
/** A way through a ring. */
export interface Gap { ring: number; a: number }
/** Shelves right across a lane. Nobody gets past them, or sees over them. */
export interface Shelf { lane: number; a: number }

/** Two units wide. How many go through each ring: the first always in the south. */
const WAYS = [5, 5, 6, 6, 7];

const built = (() => {
  const r = makeRng(77), units: Unit[] = [], gaps: Gap[] = [], shelves: Shelf[] = [], slots: (Unit | null)[][] = [];
  RINGS.forEach((radius, ring) => {
    const n = Math.floor((TAU * radius) / (UNIT.w + 0.06)), row: (Unit | null)[] = Array(n).fill(null), open = new Set<number>();
    for (let g = 0; g < WAYS[ring]; g++) {
      // Between two units, so that the first lies exactly in the south.
      const at = Math.round((g / WAYS[ring]) * n + (g ? (r() - 0.5) * n * 0.09 : 0));
      gaps.push({ ring, a: wrap((at / n) * TAU) });
      open.add(at % n).add((at + n - 1) % n);
    }
    // The same few things over and over, in the order that a cook needs them.
    const order: UnitKind[] = ['gk_crates', 'gk_board', 'gk_stove', 'gk_sink', 'gk_grill', 'gk_fridge', 'gk_board', 'gk_stove', 'gk_bakery', 'gk_ovens', 'gk_crates', 'gk_sink', 'gk_fryer', 'gk_board'];
    let k = Math.floor(r() * order.length);
    for (let i = 0; i < n; i++) {
      if (open.has(i)) continue;
      let kind = order[k++ % order.length];
      // The first ring stays low, so that everybody sees the stage.
      if (!ring && UNITS[kind].tall) kind = 'gk_crates';
      const a = wrap(((i + 0.5) / n) * TAU);
      units.push((row[i] = { kind, ring, a, ...polar(radius, a), tall: UNITS[kind].tall }));
    }
    slots.push(row);
  });
  // Shelves stand where no way through a ring opens, and on both sides of them there is still one before the next.
  for (let lane = 1; lane < LANES.length; lane++) {
    const near = gaps.filter((g) => g.ring === lane - 1 || g.ring === lane).map((g) => g.a), taken: number[] = [];
    for (let tries = 0; tries < 400 && taken.length < 2; tries++) {
      const a = wrap(r() * TAU), room = (b: number, m: number) => Math.abs(wrap(a - b)) * LANES[lane] > m;
      if (near.every((g) => room(g, 4)) && taken.every((b) => Math.abs(wrap(a - b)) > 2.2)) taken.push(a);
    }
    for (const a of taken) shelves.push({ lane, a });
  }
  return { units, gaps, shelves, slots };
})();
export const { units: COUNTERS, gaps: GAPS, shelves: SHELVES } = built;

const unitAt = (ring: number, a: number) => { const row = built.slots[ring], n = row.length; return row[Math.floor((((a / TAU) % 1) + 1) % 1 * n) % n]; };

// --- Places to cook -----------------------------------------------------------

/** A place at a counter. `side` is -1 towards the stage and 1 away from it. */
export interface Spot { n: number; unit: Unit; side: -1 | 1; lane: number; a: number; x: number; z: number; heading: number; job: Job }
/** All of them, those near the stage first. */
export const SPOTS: readonly Spot[] = COUNTERS.flatMap((unit) => ([-1, 1] as const).flatMap((side) => [-1, 1].map((k): Spot => {
  const r = RINGS[unit.ring] + side * STANDS, a = unit.a + (k * 0.52) / RINGS[unit.ring];
  return { n: 0, unit, side, lane: unit.ring + (side > 0 ? 1 : 0), a, ...polar(r, a), heading: side > 0 ? a + Math.PI : a, job: UNITS[unit.kind].job };
}))).map((s, n) => ({ ...s, n }));
/** The same place on the other side of the counter. */
export const across = (s: Spot) => polar(RINGS[s.unit.ring] - s.side * STANDS, s.a);

/** So many rings are in use, so that few people don't get lost in a large kitchen. */
export const ringsFor = (players: number) => (players <= 24 ? 2 : players <= 70 ? 3 : players <= 190 ? 4 : 5);

// --- The teams ----------------------------------------------------------------

/** The direction of a team's serving counter. They stand round the stage, and leave the north to the lid that opens there. */
export const passAngle = (team: number, teams: number) => (teams === 1 ? 0.55 : (((team + 0.5) / teams) * 300 - 150) * (Math.PI / 180));
/** Half of how far round the stage a serving counter reaches. */
export const PASS = { half: 0.29, d: 1 };
/** The way off the stage for the chef, between two serving counters. */
export const chefDoor = (teams: number) => (teams === 5 ? Math.PI / 6 : teams === 3 ? 0.87 : teams === 1 ? 0 : 0);

/** Everybody rides out through one of the two dishwashers, in the east and in the west. */
export const DOORS = [Math.PI / 2, -Math.PI / 2] as const;

// --- Finding the way ----------------------------------------------------------

/** Which lane somebody is in. */
export const laneOf = (r: number) => { let lane = 0; while (lane < RINGS.length && r > RINGS[lane]) lane++; return lane; };

/** How far round it is from one direction to another in a lane, the shorter way that no shelves are in. Null if there is none. */
function turn(lane: number, from: number, to: number): number | null {
  const short = wrap(to - from), clear = (by: number) => !SHELVES.some((s) => {
    if (s.lane !== lane) return false;
    const d = by > 0 ? (((s.a - from) % TAU) + TAU) % TAU : -((((from - s.a) % TAU) + TAU) % TAU);
    return Math.abs(d) < Math.abs(by);
  });
  if (clear(short)) return short;
  const long = short - Math.sign(short || 1) * TAU;
  return clear(long) ? long : null;
}

interface Hop { far: number; via: number }
/** From each way through a ring to each other one: how far it is, and the first one to pass. */
const TABLE: Hop[][] = (() => {
  const n = GAPS.length, far = GAPS.map((_, i) => GAPS.map((__, j): Hop => ({ far: i === j ? 0 : Infinity, via: j })));
  GAPS.forEach((g, i) => GAPS.forEach((h, j) => {
    if (i === j) return;
    for (const lane of [g.ring, g.ring + 1]) if (lane === h.ring || lane === h.ring + 1) {
      const by = turn(lane, g.a, h.a), d = by === null ? Infinity : Math.abs(by) * LANES[lane] + (h.ring === g.ring ? 0 : 0) + 4.6;
      if (d < far[i][j].far) far[i][j] = { far: d, via: j };
    }
  }));
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const d = far[i][k].far + far[k][j].far;
    if (d < far[i][j].far - 1e-9) far[i][j] = { far: d, via: far[i][k].via };
  }
  return far;
})();

const beside = LANES.map((_, lane) => GAPS.map((g, i) => ({ g, i })).filter(({ g }) => g.ring === lane || g.ring === lane - 1));

/**
 * The way from one place on the floor to another: points to walk past, the last one being `to`. `aside` is how far from the
 * middle of each lane to keep, so that not everybody treads in the same line.
 */
export function route(from: Point, to: Point, aside = 0): Point[] {
  const l0 = laneOf(outOf(from)), l1 = laneOf(outOf(to)), a0 = angleOf(from), a1 = angleOf(to);
  let best = Infinity, first = -1, last = -1;
  const straight = l0 === l1 ? turn(l0, a0, a1) : null;
  if (straight !== null) best = Math.abs(straight) * LANES[l0];
  if (best > 9) for (const { g, i } of beside[l0]) {
    const by = turn(l0, a0, g.a);
    if (by === null) continue;
    for (const { g: h, i: j } of beside[l1]) {
      const end = turn(l1, h.a, a1);
      if (end === null) continue;
      const d = Math.abs(by) * LANES[l0] + TABLE[i][j].far + Math.abs(end) * LANES[l1] + 2;
      if (d < best) [best, first, last] = [d, i, j];
    }
  }
  const way: Point[] = [];
  let a = a0, lane = l0;
  /** Along the lane, in steps short enough to stay in it. */
  const along = (goal: number) => {
    const by = turn(lane, a, goal) ?? 0, r = LANES[lane] + aside, n = Math.ceil((Math.abs(by) * r) / 3);
    for (let k = 1; k <= n; k++) way.push(polar(r, a + (by * k) / n));
    a = goal;
  };
  if (first >= 0) {
    // Never quite in the middle of the way through, either.
    const pass = (i: number, inward: boolean) => {
      const g = GAPS[i], at = g.a + (aside * 0.8) / RINGS[g.ring];
      along(at);
      lane = inward ? g.ring : g.ring + 1;
      way.push(polar(LANES[lane] + aside, at));
    };
    const list = [first];
    while (list.at(-1) !== last) list.push(TABLE[list.at(-1)!][last].via);
    list.forEach((i, k) => {
      const g = GAPS[i], next = k + 1 < list.length ? GAPS[list[k + 1]] : null;
      // On which side of the ring it goes on: the lane that the next way through is in too.
      let goal = l1;
      if (next) goal = next.ring === g.ring ? 0 : next.ring > g.ring ? g.ring + 1 : g.ring;
      if (next && next.ring === g.ring) {
        // Two ways through the same ring: by the lane that is open between them.
        const other = lane === g.ring ? g.ring + 1 : g.ring;
        const [t0, t1] = [turn(lane, g.a, next.a), turn(other, g.a, next.a)];
        goal = t1 === null || (t0 !== null && Math.abs(t0) * LANES[lane] <= Math.abs(t1) * LANES[other]) ? lane : other;
      }
      if (goal === lane) return along(g.a);
      pass(i, goal < lane);
    });
  }
  if (Math.abs(wrap(a1 - a)) * LANES[lane] > 1) along(a1);
  // The lane's middle, right in front of the goal, is a detour if the goal is close.
  if (way.length > 1 || straight !== null) way.pop();
  way.push({ x: to.x, z: to.z });
  return way;
}
export const lengthOf = (from: Point, way: readonly Point[]) => way.reduce(({ sum, p }, q) => ({ sum: sum + Math.hypot(q.x - p.x, q.z - p.z), p: q }), { sum: 0, p: from }).sum;

// --- What stands in the way of a look -------------------------------------------

/**
 * Does the chef see somebody from here? Tall things are always in the way. The low counters only hide who ducks right behind
 * them, and the serving counters and the stage hide nobody.
 */
export function sees(from: Point, to: Point, ducked: boolean): boolean {
  const dx = to.x - from.x, dz = to.z - from.z, far = Math.hypot(dx, dz) || 1e-6;
  const px = from.x - KITCHEN.x, pz = from.z - KITCHEN.z, b = (px * dx + pz * dz) / far, r2 = px * px + pz * pz;
  for (let ring = 0; ring < RINGS.length; ring++) {
    const under = b * b - r2 + RINGS[ring] ** 2;
    if (under <= 0) continue;
    for (const s of [-b - Math.sqrt(under), -b + Math.sqrt(under)]) {
      if (s < 0.3 || s > far) continue;
      const u = unitAt(ring, Math.atan2(px + (dx / far) * s, pz + (dz / far) * s));
      if (u && (u.tall ? far - s > 0.3 : ducked && far - s < 1.9)) return false;
    }
  }
  for (const { lane, a } of SHELVES) {
    // The shelves are a line from ring to ring.
    const sin = Math.sin(a), cos = Math.cos(a), across0 = px * cos - pz * sin, across1 = (px + dx) * cos - (pz + dz) * sin;
    if (Math.sign(across0) === Math.sign(across1)) continue;
    const k = across0 / (across0 - across1), out = (px + dx * k) * sin + (pz + dz * k) * cos;
    if (Math.abs(out - LANES[lane]) < SHELF.w / 2 && k < 0.98) return false;
  }
  return true;
}

// --- Outside the wall -----------------------------------------------------------

/** Places on the walk above the wall, for the i-th to come out of a dishwasher. Those closest to it first. */
export const WALK: readonly (readonly { x: number; y: number; z: number; a: number }[])[] = DOORS.map((door) => {
  const out: { x: number; y: number; z: number; a: number; d: number }[] = [];
  for (let row = 0; row < 5; row++) {
    const r = KITCHEN.wall + 1.1 + row * 0.95, n = Math.floor((TAU * r) / 0.92);
    for (let i = 0; i < n; i++) {
      const a = wrap(((i + (row % 2) / 2) / n) * TAU);
      // Not in the way in, nor where the dishwashers and the lid's machinery stand.
      if (Math.abs(a) * r < 9 || Math.sin(a) * Math.sin(door) < 0.02 || DOORS.some((d) => Math.abs(wrap(a - d)) * r < 4.2)) continue;
      out.push({ ...polar(r, a), y: KITCHEN.up, a, d: Math.abs(wrap(a - door)) * r + row * 5 });
    }
  }
  return out.sort((a, b) => a.d - b.d).map(({ x, y, z, a }) => ({ x, y, z, a }));
});

/** Just inside the way in, and in front of it. */
export const INSIDE = polar(LANES[5], 0), GATE = { x: KITCHEN.x, z: KITCHEN.z + 47 };
/** What people run past between the gate and a place in the stadium. */
export function wayFromGate(x: number, z: number): { x: number; z: number; y?: number }[] {
  const to = { x, z }, r = outOf(to);
  if (r < KITCHEN.wall) return [INSIDE, ...(r < KITCHEN.pass ? route(INSIDE, polar(LANES[0], angleOf(to))) : route(INSIDE, to).slice(0, -1))];
  // Up the steps beside the way in, and along the walk.
  const a = angleOf(to), side = Math.sign(a) || 1, from = 8 / KITCHEN.walk, back = KITCHEN.walk - 0.7;
  const way: { x: number; z: number; y?: number }[] = [{ x: KITCHEN.x + side * 2.4, z: KITCHEN.z + back }, { ...polar(back, side * from), y: KITCHEN.up }];
  for (let b = from + 0.12; b < Math.abs(a); b += 0.12) way.push({ ...polar(back, side * b), y: KITCHEN.up });
  return way;
}

const near = new Map<number, Spot[]>();
const cell = (v: number) => Math.floor(v / 4);
for (const s of SPOTS) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
  const key = (cell(s.x) + i) * 1000 + cell(s.z) + j;
  near.set(key, [...(near.get(key) ?? []), s]);
}
/** Places to cook within about four metres. */
export const spotsBy = (p: Point): readonly Spot[] => near.get(cell(p.x) * 1000 + cell(p.z)) ?? [];

// --- The stadium round it ---------------------------------------------------------

/** The whole stadium is a giant copper pot on a giant ring of gas. It is made of so many slices, and number 0 is the way in. */
export const POT = { slices: 40, rim: 14.5, stands: { r: 43.8, y: 2.7, rows: 9, rise: 0.92, deep: 1.05 } };
export const SLICE = TAU / POT.slices;
/** Slices without a stand on either side of the way in, where the pot is cut low. */
export const LOW = 4;
