import type { ModelId } from '../../../models/catalogue';
import { rng } from '../../../models/kit/rng';
import { COVERS, FORTS, isFree, PARK, TEAMS } from '../../games/paintball/field';
import { CROW_FIELD } from '../crowField';
import { groundHeight } from '../land';
import type { BuildPlace } from './kit';

/**
 * The Paint Works: a ruined paint factory in a ring round the paintball field. A wall with a walkway on it for spectators goes
 * all the way round, with the gate in the south. In the north the giant tin has emptied itself over the roof, between the
 * saw-tooth halls and five chimneys. What people hide behind is in games/paintball/field.ts.
 */

/** The wall is made of this many pieces. The gate and the paint falls each take the place of four. */
export const STRETCHES = 50;
export const GAP = (4 / STRETCHES) * Math.PI;
/** Is this direction, 0 in the south, where the gate is, or where the paint comes down? */
export const isOpen = (angle: number) => Math.min(Math.abs(angle % Math.PI), Math.PI - Math.abs(angle % Math.PI)) < GAP;

/** One for each team, in the order of TEAMS, as metres from the middle of the field. */
export const CHIMNEYS: readonly { x: number; z: number }[] = [{ x: -62, z: -82 }, { x: -35, z: -101 }, { x: 25, z: -114 }, { x: 45, z: -99 }, { x: 62, z: -80 }];
/** The hall with the giant tin on it. */
export const TIN = { x: 0, z: -88 };

/** A seed that gives a model this shape, out of so many, and the colour of this team. */
export function dyed(team: number, shape = 0, shapes = 1): number {
  for (let seed = 1; ; seed++) {
    const r = rng(seed);
    if (Math.floor(r() * shapes) !== shape) continue;
    r();
    if (Math.floor(r() * TEAMS.length) === team) return seed;
  }
}

export const buildPaintWorks: BuildPlace = (b, _plot, gate) => {
  const { r } = b, at = (angle: number, out: number) => ({ x: PARK.x + Math.sin(angle) * out, z: PARK.z + Math.cos(angle) * out });
  for (const c of COVERS) if (c.model) b.put(c.model as ModelId, c.x, c.z, { yaw: c.yaw });
  for (const f of FORTS) b.put('fort', f.x, f.z, { yaw: f.yaw });
  // Paint that never came off, most of it below the falls.
  for (let i = 0; i < 300; i++) {
    const near = i % 5 === 0, { x, z } = near ? { x: PARK.x + (r() - 0.5) * 34, z: PARK.z - 58 + r() ** 2 * 24 } : at(r() * 6.3, 4 + Math.sqrt(r()) * (PARK.r - 3));
    if (Math.hypot(x - PARK.x, z - PARK.z) < PARK.r + 3 && isFree(x, z, 0.5)) b.put('paint_splat', x, z, { yaw: r() * 6, scale: near ? 1.2 + r() * 2.6 : 0.6 + r() * 1.3, y: 0.004 + (i % 7) * 0.001 });
  }

  // The wall and its walkway, with a net where the paint comes down.
  for (let i = 0; i < STRETCHES; i++) {
    const a = ((i + 0.5) / STRETCHES) * Math.PI * 2;
    if (isOpen(a)) continue;
    const p = at(a, 66);
    b.put('works_walk', p.x, p.z, { yaw: a + Math.PI, seed: dyed(Math.floor((a / (Math.PI * 2)) * TEAMS.length), [0, 1, 2, 1, 3][i % 5], 4) });
  }
  for (let i = 0; i < 8; i++) { const a = Math.PI + ((i - 3.5) / 8) * GAP * 2, p = at(a, PARK.fence + 0.3); b.put('splat_net', p.x, p.z, { yaw: a }); }
  b.put('works_gate', PARK.x, PARK.z + 62.5);

  // The factory. Everything is as far away from the field as keeps it clear of the walkway.
  const taken: { x: number; z: number; room: number }[] = [];
  const stand = (model: ModelId, x: number, z: number, yaw: number, room: number, seed?: number) => {
    b.put(model, PARK.x + x, PARK.z + z, { yaw, ...(seed === undefined ? {} : { seed }) });
    taken.push({ x: PARK.x + x, z: PARK.z + z, room });
  };
  /** By its direction from the north, clockwise, and facing the field. */
  const round = (model: ModelId, degrees: number, out: number, room: number, seed?: number) => { const a = Math.PI - (degrees / 180) * Math.PI; stand(model, Math.sin(a) * out, Math.cos(a) * out, a + Math.PI, room, seed); };
  stand('works_tin', TIN.x, TIN.z, 0, 24);
  const shapes = [0, 1, 2].map((shape) => { for (let seed = 1; ; seed++) if (Math.floor(rng(seed)() * 3) === shape) return seed; });
  for (const [degrees, shape] of [[-43, 2], [-24.5, 0], [24.5, 1], [43, 0]]) round('works_hall', degrees, 80, 15, shapes[shape]);
  CHIMNEYS.forEach(({ x, z }, team) => stand('works_chimney', x, z, 0, 6, dyed(team)));
  round('works_lid', -68, 73.6, 9);
  round('works_brush', 60, 71.6, 8);
  for (const [degrees, out, team] of [[-56.5, 73, 4], [-66, 78, 0], [-71, 77.6, 2], [-81, 71.6, 1], [-85, 71.6, 3], [-100, 71.6, 0], [-116, 72.4, 2], [-120, 72.4, 4], [54.4, 73, 2], [61, 77.6, 4], [115, 72.4, 0], [119, 72.4, 3]]) round('works_tank', degrees, out, 3, dyed(team, 0, 2));
  stand('works_tower', 56, 53, 0.3, 8);
  stand('works_tins', -56, 53, 0.55, 9);
  for (const k of [-1, 1]) {
    b.put('street_lamp', PARK.x + k * 18.4, 7, { yaw: 0 });
    b.put('barrel', PARK.x + k * 6.6, 7.2);
    b.put('crate', PARK.x + k * 7.8, 7.4, { yaw: k * 0.3 });
  }

  // Through the gate, and up to the big paint can.
  const inside = b.node(PARK.x, PARK.z + PARK.fence - 5), middle = b.node(PARK.x, PARK.z + 3.2);
  b.link(gate, inside);
  b.link(inside, middle);
  b.spot({ x: PARK.x, z: PARK.z + 3.2, node: middle, heading: Math.PI });

  // Woods on the slopes all round, and weeds in the yard.
  for (let i = 0; i < 620; i++) {
    const a = r() * Math.PI * 2, out = PARK.fence + 10 + r() ** 1.2 * 78, p = at(a, out), tree = i % 3 > 0, room = tree ? 3 : 0.5;
    // Not on the road, nor where the bus turns, nor on Crow Field and the way round it, nor in the sea of hills beyond the edge of the ground.
    if (p.z > 0 || p.x < -376 || p.x > CROW_FIELD.x - CROW_FIELD.half - CROW_FIELD.beside - 2 || taken.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < t.room + room)) continue;
    if (tree) b.put(r() < 0.72 ? 'tree_pine' : 'tree_oak', p.x, p.z, { y: groundHeight(p.x, p.z) - 0.05, yaw: r() * 6.3, scale: 0.9 + r() * 0.9 });
    else if (out < 110) b.put((['bush', 'grass_tuft', 'rock', 'barrel'] as const)[Math.floor(r() * 4)], p.x, p.z, { y: groundHeight(p.x, p.z) - 0.02, yaw: r() * 6.3, scale: 0.8 + r() * 0.7 });
  }
};
