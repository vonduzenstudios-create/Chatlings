import { sheet } from '../../sim/atlas';
import { makeRng } from '../../sim/rng';

/**
 * The Paint Works: a round paintball field in the yard of a ruined paint factory, in the hills past Saltmere. What stands
 * on the field is always the same, so the rules, the town plan, the cameras and the pictures can all work it out for
 * themselves. The factory round it is in sim/places/splatter.ts. No three.js in here.
 */

const ON = sheet('paintworks');

export const PARK = {
  name: 'The Paint Works', x: ON.x(-300), z: ON.z(-60),
  /** As far out as anybody can play, and where the wall below the walkways stands. */
  r: 56, fence: 62,
  /** Half the width of the gate, in the south. */
  gap: 5,
};

/** The colours of the teams. With fewer than five teams, the first ones play. */
export const TEAMS = [
  { name: 'Red', color: '#e5383b' }, { name: 'Blue', color: '#2f7ff0' }, { name: 'Yellow', color: '#ffc914' }, { name: 'Purple', color: '#9a4be0' }, { name: 'Green', color: '#22b573' },
] as const;

/** Part of something to hide behind: a round piece of it, in the world. */
export interface Block { x: number; z: number; r: number; h: number; cover: number }
export interface Cover { /** Null for part of a fort, which is a single model. */ model: string | null; x: number; z: number; yaw: number; blocks: Block[] }

/** What can stand there: the round pieces that it is made of, as x, z, radius and height. */
const KINDS = {
  paint_can: [[0, 0, 1.75, 4.6]],
  splat_bus: [[0, -2.6, 1.3, 2.9], [0, -0.9, 1.3, 2.9], [0, 0.9, 1.3, 2.9], [0, 2.6, 1.3, 2.9]],
  paint_silo: [[0, 0, 1.35, 6.5]],
  paint_vat: [[0, 0, 1.5, 2.5]],
  forklift: [[0, -0.75, 0.75, 2.2], [0, 0.35, 0.75, 2.2]],
  big_pipe: [[-2.2, 0, 1, 2.1], [-1.1, 0, 1, 2.1], [0, 0, 1, 2.1], [1.1, 0, 1, 2.1], [2.2, 0, 1, 2.1]],
  brick_corner: [[-1.6, 0, 0.48, 2.7], [-0.8, 0, 0.48, 2.3], [0, 0, 0.48, 1.35], [0.8, 0, 0.48, 1.25], [1.6, 0, 0.48, 1.2]],
  drum_stack: [[0, 0, 0.78, 1.9]],
  tin_pile: [[-0.55, 0, 0.6, 1.3], [0.55, 0, 0.6, 1.3]],
  conveyor: [[-2, 0, 0.55, 1.15], [-1, 0, 0.55, 1.15], [0, 0, 0.55, 1.15], [1, 0, 0.55, 1.15], [2, 0, 0.55, 1.15]],
  tyre_stack: [[0, 0, 0.5, 1.2]],
} satisfies Record<string, [x: number, z: number, r: number, h: number][]>;
type Kind = keyof typeof KINDS;

/** The radius and height of something that is a single round piece. */
export const roundOf = (model: string): { r: number; h: number } | null => {
  const parts: readonly number[][] | undefined = (KINDS as Record<string, number[][]>)[model];
  return parts?.length === 1 ? { r: parts[0][2], h: parts[0][3] } : null;
};

/** Nobody sees over anything higher than this. People crouch behind the rest, and shoot over the top of it. */
export const TALL = 1.6;

const cover = (model: Kind | null, parts: readonly (readonly [number, number, number, number])[], x: number, z: number, yaw: number, n: number): Cover => {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return { model, x, z, yaw, blocks: parts.map(([px, pz, r, h]) => ({ x: x + px * cos + pz * sin, z: z - px * sin + pz * cos, r, h, cover: n })) };
};

// --- The forts ---------------------------------------------------------------

/** How far out people play, for more and more of them. Just inside each of these stands a ring of forts. */
const FIELDS = [22, 31, 42, PARK.r];
/** How far inside the edge of the field a base is. */
const INSET = 3;

/** The direction from the centre to a team's base, 0 in the south. They are spread evenly, and turned so that nobody's is in the way of the gate. */
export const baseAngle = (team: number, teams: number) => (200 / 180 + (team / teams) * 2) * Math.PI;
export const baseOf = (team: number, teams: number, r: number) => {
  const angle = baseAngle(team, teams);
  return { x: PARK.x + Math.sin(angle) * (r - INSET), z: PARK.z + Math.cos(angle) * (r - INSET), angle };
};

/** Two stacked tins with a wall between them, in the fort's own metres: +z looks at the middle of the field. */
export const FORT = { tin: { x: 1.6, r: 0.72, h: 3.1 }, wall: { z: 0.35, h: 1.25 } };
export interface Fort { x: number; z: number; yaw: number }
/** They stand all year, wherever two, three, four or five teams can have a base. */
export const FORTS: readonly Fort[] = (() => {
  const out: Fort[] = [];
  for (const r of FIELDS) for (const teams of [5, 4, 3, 2]) for (let i = 0; i < teams; i++) {
    const { x, z, angle } = baseOf(i, teams, r);
    if (!out.some((f) => Math.hypot(f.x - x, f.z - z) < 0.1)) out.push({ x, z, yaw: angle + Math.PI });
  }
  return out;
})();

/** Everything to hide behind: a landmark in the centre, the forts, and rings that get more and more places round it. */
export const COVERS: readonly Cover[] = (() => {
  const r = makeRng(55), out: Cover[] = [];
  const place = (model: Kind | null, parts: readonly (readonly [number, number, number, number])[], x: number, z: number, yaw: number) => out.push(cover(model, parts, x, z, yaw, out.length));
  const add = (model: Kind, x: number, z: number, yaw: number) => {
    const c = cover(model, KINDS[model], x, z, yaw, out.length);
    // The way in from the gate stays open.
    if (z > PARK.z && c.blocks.some((b) => Math.abs(b.x - PARK.x) < b.r + 1.8)) return;
    if (c.blocks.some((b) => out.some((o) => o.blocks.some((k) => Math.hypot(k.x - b.x, k.z - b.z) < k.r + b.r + 1.9)))) return;
    out.push(c);
  };
  add('paint_can', PARK.x, PARK.z, 0.5);
  const { tin, wall } = FORT;
  for (const f of FORTS) {
    for (const side of [-1, 1]) place(null, [[side * tin.x, 0, tin.r, tin.h]], f.x, f.z, f.yaw);
    place(null, [-0.6, 0, 0.6].map((x) => [x, wall.z, 0.42, wall.h] as const), f.x, f.z, f.yaw);
  }
  add('splat_bus', PARK.x - 12, PARK.z - 6.5, 0.55);
  add('splat_bus', PARK.x + 35, PARK.z + 6, -0.9);
  add('splat_bus', PARK.x - 21, PARK.z + 41, 2.2);
  // One tall one in each quarter.
  for (let i = 0; i < 4; i++) { const a = 0.7 + (i * Math.PI) / 2, d = 23.5 + (i % 2) * 11; add('paint_silo', PARK.x + Math.sin(a) * d, PARK.z + Math.cos(a) * d, a); }
  const often: [Kind, number][] = [['brick_corner', 0.2], ['big_pipe', 0.12], ['paint_vat', 0.1], ['drum_stack', 0.17], ['tin_pile', 0.17], ['conveyor', 0.1], ['forklift', 0.05], ['tyre_stack', 0.09]];
  for (let ring = 7; ring < PARK.r - 1; ring += 4.3) {
    const many = Math.round((Math.PI * 2 * ring) / 6), from = r() * 6;
    for (let i = 0; i < many; i++) {
      const a = from + (i / many) * Math.PI * 2 + (r() - 0.5) * (2 / ring), d = ring + (r() - 0.5) * 2.6;
      let luck = r();
      const model = (often.find(([, share]) => (luck -= share) < 0) ?? often[0])[0];
      // Broad ones lie across the way to the centre, more or less.
      add(model, PARK.x + Math.sin(a) * d, PARK.z + Math.cos(a) * d, a + (r() - 0.5) * 1.1 + (r() < 0.5 ? Math.PI : 0));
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

/** How far out this many people play. They need room to run, but should also find each other. It is always a field with a ring of forts at its edge. */
export const fieldFor = (players: number) => {
  const wanted = 3.7 * Math.sqrt(players);
  return FIELDS.find((r, i) => i === FIELDS.length - 1 || wanted < Math.sqrt(r * FIELDS[i + 1]))!;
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
