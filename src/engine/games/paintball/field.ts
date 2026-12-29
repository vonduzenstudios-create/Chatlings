import { makeRng } from '../../sim/rng';

/**
 * Splatter Park: a round paintball field in the hills past Saltmere. What stands on it is always the same, so the rules,
 * the town plan, the cameras and the pictures can all work it out for themselves. No three.js in here.
 */

export const PARK = {
  name: 'Splatter Park', x: -300, z: -60,
  /** As far out as anybody can play, and where the fence stands. */
  r: 56, fence: 62,
  /** Half the width of the gap in the fence, in the south. */
  gap: 5,
};

/** The colours of the teams. With fewer than five teams, the first ones play. */
export const TEAMS = [
  { name: 'Red', color: '#e5383b' }, { name: 'Blue', color: '#2f7ff0' }, { name: 'Yellow', color: '#ffc914' }, { name: 'Purple', color: '#9a4be0' }, { name: 'Green', color: '#22b573' },
] as const;

/** Part of something to hide behind: a round piece of it, in the world. */
export interface Block { x: number; z: number; r: number; h: number; cover: number }
export interface Cover { model: string; x: number; z: number; yaw: number; h: number; blocks: Block[] }

/** What can stand there: its height, and the round pieces that it is made of, as x, z and radius. */
const KINDS = {
  paint_can: { h: 4.6, parts: [[0, 0, 1.75]] },
  splat_bus: { h: 2.9, parts: [[0, -2.6, 1.3], [0, -0.9, 1.3], [0, 0.9, 1.3], [0, 2.6, 1.3]] },
  wrecked_car: { h: 1.35, parts: [[0, -1, 0.85], [0, 0, 0.85], [0, 1, 0.85]] },
  bunker_can: { h: 1.9, parts: [[0, 0, 0.7]] },
  bunker_wedge: { h: 1.9, parts: [[0, 0, 0.85]] },
  bunker_brick: { h: 1.3, parts: [[-0.6, 0, 0.5], [0, 0, 0.5], [0.6, 0, 0.5]] },
  bunker_snake: { h: 1.05, parts: [[-1.8, 0, 0.5], [-0.9, 0, 0.5], [0, 0, 0.5], [0.9, 0, 0.5], [1.8, 0, 0.5]] },
  tyre_stack: { h: 1.2, parts: [[0, 0, 0.5]] },
  hay: { h: 1.2, parts: [[0, 0, 0.62]] },
} satisfies Record<string, { h: number; parts: [number, number, number][] }>;
type Kind = keyof typeof KINDS;

/** Nobody sees over anything higher than this. People crouch behind the rest, and shoot over the top of it. */
export const TALL = 1.6;

const cover = (model: Kind, x: number, z: number, yaw: number, n: number): Cover => {
  const { h, parts } = KINDS[model], sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { model, x, z, yaw, h, blocks: parts.map(([px, pz, r]) => ({ x: x + px * cos + pz * sin, z: z - px * sin + pz * cos, r, h, cover: n })) };
};

/** Everything to hide behind, from the middle outwards: a landmark in the centre, and rings that get more and more places round it. */
export const COVERS: readonly Cover[] = (() => {
  const r = makeRng(55), out: Cover[] = [];
  const add = (model: Kind, x: number, z: number, yaw: number) => {
    const c = cover(model, x, z, yaw, out.length);
    // The way in from the gate stays open.
    if (z > PARK.z && c.blocks.some((b) => Math.abs(b.x - PARK.x) < b.r + 1.8)) return;
    if (c.blocks.some((b) => out.some((o) => o.blocks.some((k) => Math.hypot(k.x - b.x, k.z - b.z) < k.r + b.r + 1.9)))) return;
    out.push(c);
  };
  add('paint_can', PARK.x, PARK.z, 0.5);
  add('splat_bus', PARK.x - 15, PARK.z - 9, 0.55);
  add('splat_bus', PARK.x + 27, PARK.z + 19, -0.9);
  add('splat_bus', PARK.x + 8, PARK.z - 37, 1.35);
  add('splat_bus', PARK.x - 34, PARK.z + 23, 2.2);
  const often: [Kind, number][] = [['bunker_can', 0.2], ['bunker_wedge', 0.2], ['bunker_brick', 0.19], ['bunker_snake', 0.1], ['tyre_stack', 0.12], ['hay', 0.11], ['wrecked_car', 0.08]];
  for (let ring = 10; ring < PARK.r - 1; ring += 6.4) {
    const many = Math.round((Math.PI * 2 * ring) / 7), from = r() * 6;
    for (let i = 0; i < many; i++) {
      const a = from + (i / many) * Math.PI * 2 + (r() - 0.5) * (2 / ring), d = ring + (r() - 0.5) * 2.6;
      let luck = r();
      const model = (often.find(([, share]) => (luck -= share) < 0) ?? often[0])[0];
      // Broad ones lie across the way to the centre, more or less.
      add(model, PARK.x + Math.sin(a) * d, PARK.z + Math.cos(a) * d, a + (r() - 0.5) * 1.1);
    }
  }
  return out;
})();

const CELL = 4;
const cellOf = (x: number, z: number) => Math.floor((x - PARK.x) / CELL) * 256 + Math.floor((z - PARK.z) / CELL);
/** What is near each cell of the field, so that nobody has to look through all of it. */
const cells = new Map<number, Block[]>();
for (const { blocks } of COVERS) for (const b of blocks) {
  const reach = b.r + 1.4;
  const x0 = Math.floor((b.x - reach - PARK.x) / CELL), x1 = Math.floor((b.x + reach - PARK.x) / CELL), z0 = Math.floor((b.z - reach - PARK.z) / CELL), z1 = Math.floor((b.z + reach - PARK.z) / CELL);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
    const key = i * 256 + j;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(b);
  }
}
const NOTHING: Block[] = [];
/** Everything that stands within 1.4 m of here, and some more. */
export const blocksNear = (x: number, z: number): readonly Block[] => cells.get(cellOf(x, z)) ?? NOTHING;

/** The first thing at least `h` high that a straight line runs into, and how far along it that is, from 0 to 1. */
export function inTheWay(ax: number, az: number, bx: number, bz: number, h: number): { block: Block; at: number } | null {
  const dx = bx - ax, dz = bz - az, far = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(far / 1.3));
  let best: { block: Block; at: number } | null = null;
  for (let i = 0; i <= steps; i++) {
    for (const block of blocksNear(ax + (dx * i) / steps, az + (dz * i) / steps)) {
      if (block.h < h) continue;
      const along = ((block.x - ax) * dx + (block.z - az) * dz) / (far * far || 1);
      const off = Math.hypot(ax + dx * along - block.x, az + dz * along - block.z);
      if (off >= block.r) continue;
      const at = along - Math.sqrt(block.r * block.r - off * off) / (far || 1);
      if (at > 0 && at < 1 && (!best || at < best.at)) best = { block, at };
    }
    if (best) return best;
  }
  return null;
}

/** Is there room to stand here? */
export const isFree = (x: number, z: number, room = 0.4) => !blocksNear(x, z).some((b) => Math.hypot(b.x - x, b.z - z) < b.r + room);

/** Where the i-th person waits before the start: round the giant paint can in the middle, closest first. */
export const waitingAt = (() => {
  const spots: { x: number; z: number }[] = [];
  let next = 0;
  return (i: number) => {
    while (spots.length <= i) {
      const a = next * 2.399963, d = 3.4 + 0.6 * Math.sqrt(next);
      next++;
      const x = PARK.x + Math.sin(a) * d, z = PARK.z + Math.cos(a) * d;
      if (d > PARK.r || isFree(x, z)) spots.push({ x, z });
    }
    return spots[i];
  };
})();

/** How far out this many people play. They need room to run, but should also find each other. */
export const fieldFor = (players: number) => Math.min(PARK.r, Math.max(22, 3.7 * Math.sqrt(players)));

/** The direction from the centre to a team's base, 0 in the south. They are spread evenly, with the gate between two of them. */
export const baseAngle = (team: number, teams: number) => ((team + 0.5) / teams) * Math.PI * 2;
export const baseOf = (team: number, teams: number, r: number) => {
  const angle = baseAngle(team, teams);
  return { x: PARK.x + Math.sin(angle) * (r - 3), z: PARK.z + Math.cos(angle) * (r - 3), angle };
};

/** Five teams if everybody can be shared out evenly, or else four, three or two. Null when it doesn't come out even with any of them. */
export const teamsFor = (players: number): number | null => [5, 4, 3, 2].find((n) => players % n === 0 && players >= n * 2) ?? null;

type Point = { x: number; z: number };
const isClear = (a: Point, b: Point) => {
  const dx = b.x - a.x, dz = b.z - a.z, far = Math.hypot(dx, dz) || 1, steps = Math.ceil(far / 1.3);
  for (let i = 0; i <= steps; i++) for (const o of blocksNear(a.x + (dx * i) / steps, a.z + (dz * i) / steps)) {
    const k = Math.min(1, Math.max(0, ((o.x - a.x) * dx + (o.z - a.z) * dz) / (far * far)));
    if (Math.hypot(a.x + dx * k - o.x, a.z + dz * k - o.z) < o.r + 0.3) return false;
  }
  return true;
};

/** Just inside the gate. */
const INSIDE: Point = { x: PARK.x, z: PARK.z + PARK.r + 1 };
/** Points all over the park, each with the one to go to next on the shortest way to the gate. Worked out once, when somebody first needs it. */
let trail: { at: Point; next: number; far: number }[] | null = null;
function makeTrail() {
  const step = 4, points: Point[] = [INSIDE];
  for (let x = -PARK.r; x <= PARK.r; x += step) for (let z = -PARK.r; z <= PARK.r; z += step) {
    const at = { x: PARK.x + x, z: PARK.z + z };
    if (Math.hypot(x, z) <= PARK.r + 2 && isFree(at.x, at.z)) points.push(at);
  }
  const made = points.map((at, i) => ({ at, next: 0, far: i ? Infinity : 0 })), open = new Set(made);
  while (open.size) {
    let a = made[0], least = Infinity;
    for (const p of open) if (p.far < least) [a, least] = [p, p.far];
    if (least === Infinity) break;
    open.delete(a);
    for (const b of open) {
      const d = Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);
      if (d < step * 1.6 && a.far + d < b.far && isClear(a.at, b.at)) [b.far, b.next] = [a.far + d, made.indexOf(a)];
    }
  }
  return made;
}

/** What to run past on the way from the gate to a spot in the park, so that nobody runs through anything. */
export function wayFromGate(x: number, z: number): Point[] {
  const to = { x, z };
  if (isClear(to, INSIDE)) return [INSIDE];
  trail ??= makeTrail();
  let from = -1, least = Infinity;
  trail.forEach(({ at, far }, i) => {
    const d = far + Math.hypot(at.x - x, at.z - z) * 1.2;
    if (d < least && Math.hypot(at.x - x, at.z - z) < 9 && isClear(at, to)) [from, least] = [i, d];
  });
  if (from < 0) return [INSIDE];
  const all = [to];
  for (let i = from; ; i = trail[i].next) {
    all.push(trail[i].at);
    if (!i) break;
  }
  // Straight on, past every point that doesn't have to be there.
  const way: Point[] = [];
  for (let i = 0; i < all.length - 1; ) {
    let k = all.length - 1;
    while (k > i + 1 && !isClear(all[i], all[k])) k--;
    way.push(all[(i = k)]);
  }
  return way.reverse();
}
