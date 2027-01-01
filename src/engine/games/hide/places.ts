import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Placement, Vec3 } from '../../../shared';
import { onRoad, type Ground, type Point } from '../../brawl/ground';
import { makeRng } from '../../sim/rng';
import { inSquare, RAIL_Z, SHORE_Z, type World } from '../../sim/world';

/** Where in town people can hide. Worked out from whatever stands there, so the town can change without this file knowing. */

/** `inside` is in a bush, `behind` crouches out of sight, `box` sits under a cardboard box, `statue` just holds still and hopes. */
export type Cover = 'inside' | 'behind' | 'box' | 'statue';

export interface HidingPlace {
  id: number;
  x: number; y: number; z: number;
  heading: number;
  cover: Cover;
  sits: boolean;
  /** Reads on from "hiding" or "found them": "in a bush". */
  where: string;
  /** Where people leave the path, and the nodes at both ends of that path. */
  gate: Vec3;
  ends: [number, number];
  /** The last free ground in front of it, in a straight line from the gate. Whoever comes looking stands here. */
  from: Vec3;
  /** Chance that somebody who takes a proper look here misses whoever is in it. */
  cunning: number;
}

const BEHIND: Partial<Record<ModelId, string>> = {
  crate: 'behind a crate', barrel: 'behind a barrel', hay: 'behind a hay bale', log_pile: 'behind a pile of logs', planter: 'behind a planter',
  market_stall: 'behind a market stall', tree_oak: 'behind a tree', tree_pine: 'behind a tree', tree_street: 'behind a tree', tree_palm: 'behind a palm tree',
  handcart: 'behind a handcart', bench: 'behind a bench', news_board: 'behind the news board', rowboat: 'behind a rowing boat', bus_stop: 'behind the bus stop',
  rock: 'behind a rock', boulder: 'behind a boulder', street_lamp: 'behind a street lamp', banner: 'behind a banner', parasol_table: 'behind a café table',
  tavern: 'behind the tavern', bank: 'behind the bank', town_hall: 'behind the town hall', dojo: 'behind the dojo',
  house_1: 'behind a house', house_2: 'behind a house', house_3: 'behind a house', house_4: 'behind a house', house_5: 'behind a house', house_6: 'behind a house',
  townhouse_1: 'behind a house', townhouse_2: 'behind a house', townhouse_3: 'behind a house',
  guild_house_1: 'behind a guild house', guild_house_2: 'behind a guild house', guild_house_3: 'behind a guild house', side_fountain: 'behind a fountain',
  arcade_bay: 'behind the arcades', arcade_gate: 'in the gate of the arcades', arcade_tower: 'behind a tower',
  statue_column: 'behind a column', candelabra: 'behind a lamp', square_lights: 'behind a mast',
  tyre_stack: 'behind a stack of tyres', wrecked_car: 'behind a wrecked car', grandstand: 'behind the stand', cook_pot: 'behind a cook pot', forge: 'behind the forge', forge_post: 'behind an anvil',
};
/** Too thin to hide anybody, which doesn't stop them. */
const THIN = new Set<string>(['street_lamp', 'banner', 'bench', 'parasol_table', 'cook_pot', 'forge_post', 'candelabra', 'square_lights']);
const TRUNKS = new Set<string>(['tree_oak', 'tree_pine', 'tree_street', 'tree_palm', 'street_lamp', 'banner', 'candelabra', 'square_lights']);

/** The furthest a hiding place may be from a path. */
const REACH = 15;
/** Room to leave between two hiding places. */
const APART = 1.1;
/** Everything has to be in and around the town, where the hunters go. */
const inBounds = ({ x, z }: Point) => Math.abs(x) < 92 && z > -128 && z < SHORE_Z - 1 && Math.abs(z - RAIL_Z) > 4.5;

export function findPlaces(world: World, ground: Ground): HidingPlace[] {
  const r = makeRng(5);
  const out: HidingPlace[] = [];
  const cells = new Map<string, HidingPlace[]>();
  const cell = (x: number, z: number) => `${Math.floor(x / 4)}:${Math.floor(z / 4)}`;
  const isCrowded = (x: number, z: number) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => cells.get(cell(x + i * 4, z + j * 4))?.some((p) => Math.hypot(p.x - x, p.z - z) < APART)));
  const paths = world.nodes.flatMap((a) => a.links.filter((l) => l.to > a.id).map((l) => [a, world.nodes[l.to]] as const)).filter((ends) => ends.every((n) => Math.abs(n.y) < 0.6 && inBounds(n)));

  /** Where to leave the path for a point, if there is a straight way. */
  const gateTo = (to: Point): Pick<HidingPlace, 'gate' | 'ends'> | null => {
    const near = paths.map(([a, b]) => {
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((to.x - a.x) * dx + (to.z - a.z) * dz) / (dx * dx + dz * dz)));
      return { gate: { x: a.x + dx * t, y: a.y + (b.y - a.y) * t, z: a.z + dz * t }, ends: [a.id, b.id] as [number, number] };
    }).map((g) => ({ ...g, d: Math.hypot(g.gate.x - to.x, g.gate.z - to.z) })).filter((g) => g.d < REACH).sort((a, b) => a.d - b.d);
    const best = near.slice(0, 5).find((g) => ground.clear(g.gate, to));
    return best ? { gate: best.gate, ends: best.ends } : null;
  };
  const add = (cover: Cover, where: string, at: Point, from: Point, heading: number, cunning: number, seat?: number) => {
    const y = ground.at(from.x, from.z);
    if (y === null || !inBounds(at) || onRoad(at.x, at.z) || isCrowded(at.x, at.z)) return;
    const way = gateTo(from);
    if (!way) return;
    const p = { id: out.length, x: at.x, y: seat ?? y, z: at.z, sits: seat !== undefined, heading, cover, where, cunning, ...way, from: { x: from.x, y, z: from.z } };
    out.push(p);
    const key = cell(at.x, at.z);
    cells.set(key, [...(cells.get(key) ?? []), p]);
  };

  for (const p of world.placements) {
    if (!inBounds(p)) continue;
    if (p.model === 'bush') {
      // They step in from whichever side is open.
      const side = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (i * Math.PI) / 4).map((a) => ({ a, x: p.x + Math.sin(a) * 1.45, z: p.z + Math.cos(a) * 1.45 })).find((s) => ground.at(s.x, s.z) !== null && gateTo(s));
      if (side) add('inside', 'in a bush', p, side, side.a, 0.35);
    } else if (p.model === 'training_dummy') add('statue', 'among the training dummies', { x: p.x + 1.45, z: p.z }, { x: p.x + 1.45, z: p.z }, p.yaw, 0.3);
    else if (BEHIND[p.model as ModelId]) hideBehind(p);
  }

  /** On whichever sides leave room, the one away from the nearest street first. */
  function hideBehind(p: Placement) {
    const { w, d } = MODELS[p.model as ModelId], thin = TRUNKS.has(p.model);
    const reach = (a: number) => {
      if (thin) return 0.75;
      const along = Math.abs(Math.sin(a - p.yaw)), across = Math.abs(Math.cos(a - p.yaw));
      return Math.min((w * p.scale) / 2 / (along || 1e-6), (d * p.scale) / 2 / (across || 1e-6)) + 0.5;
    };
    const big = w > 4.5, sides = Array.from({ length: big ? 12 : 8 }, (_, i) => (i / (big ? 12 : 8)) * Math.PI * 2);
    const street = nearestPoint(p);
    const away = Math.atan2(p.x - street.x, p.z - street.z);
    const best = sides.map((a) => ({ a, key: -Math.cos(a - away) + r() * 0.2 })).sort((a, b) => a.key - b.key).slice(0, big ? 5 : 2);
    for (const { a } of best) {
      const out = (far: number) => ({ x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far });
      const at = out(reach(a)), from = [0.3, 0.6, 0.9, 1.2].map((more) => out(reach(a) + more)).find((q) => ground.at(q.x, q.z) !== null);
      if (!from) continue;
      // They peep round it, towards whatever hides them.
      add('behind', BEHIND[p.model as ModelId]!, at, from, a + Math.PI, THIN.has(p.model) ? 0.05 : big ? 0.3 : 0.2);
    }
  }
  function nearestPoint(to: Point): Point {
    let best: Point = to, least = Infinity;
    for (const [a, b] of paths) {
      const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((to.x - a.x) * dx + (to.z - a.z) * dz) / (dx * dx + dz * dz)));
      const g = { x: a.x + dx * t, z: a.z + dz * t }, d = Math.hypot(g.x - to.x, g.z - to.z);
      if (d < least) [best, least] = [g, d];
    }
    return best;
  }

  // Sitting on a bench as if nothing were going on.
  for (const s of Object.values(world.spots).flat()) {
    if (!s.sit) continue;
    const from = { x: s.x + Math.sin(s.heading) * 1.1, z: s.z + Math.cos(s.heading) * 1.1 };
    add('statue', 'on a bench, acting normal', s, from, s.heading, 0.35, s.y);
  }

  // Cardboard boxes go anywhere, so they come last and fill the gaps.
  for (let i = 0; i < 9000; i++) {
    const [a, b] = paths[Math.floor(r() * paths.length)], t = r(), side = (r() < 0.5 ? -1 : 1) * (a.road && b.road ? 3 + r() * 6 : 1.6 + r() * 6);
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const at = { x: a.x + (b.x - a.x) * t - ((b.z - a.z) / d) * side, z: a.z + (b.z - a.z) * t + ((b.x - a.x) / d) * side };
    if (inSquare(at.x, at.z) && r() < 0.6) continue;
    add('box', 'under a cardboard box', at, at, r() * Math.PI * 2, 0.4);
  }
  return out;
}
