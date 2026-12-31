import { MODELS, type ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import { bridgeAt } from '../../bridges/plan';
import { roadAt, ROADSIDE } from '../countryRoads';
import { RIDE } from '../../games/triathlon/course';
import { BULL_LANE } from '../../games/bulls/herd';
import { underLift } from '../../lift/line';
import { trackAt, VERGE } from '../../run/track';
import { GLADE, type Glade } from '../../wilds/land';
import { sheet } from '../atlas';
import { cheesiness, hillAt } from '../cheeseHill';
import { offCoast, OUTLINE, sandAt } from '../coast';
import { KEEPS, openAt } from '../country';
import { crownAt } from '../crown';
import { fromLine } from '../curve';
import { groundHeight, noise } from '../land';
import { woodsAt } from '../landscapes';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { makeRng, pick } from '../rng';

/** What grows round the town and round the places that people go to, and along the shores. Nothing else depends on it. The woods of the open country are only in the picture: see view/plants.ts. */

const HIGHEST = 44, RED = sheet('canyon');
/** How often it looks for a place, for every square metre round a place. */
const TRIES = 0.005;
/** Where the country begins, this much of a place's own land has run out. */
const COUNTRY = 0.35;

export function buildCoastline({ placements, tracks, glades }: { placements: Placement[]; glades: readonly Glade[]; tracks: readonly { points: readonly { x: number; z: number }[]; width: number }[] }) {
  const r = makeRng(83), taken = new Map<number, { x: number; z: number; room: number }[]>();
  const key = (x: number, z: number) => Math.floor(x / 12) * 10_000 + Math.floor(z / 12);
  const steep = (x: number, z: number) => Math.hypot(groundHeight(x + 1.5, z) - groundHeight(x - 1.5, z), groundHeight(x, z + 1.5) - groundHeight(x, z - 1.5)) / 3;
  const keep = (x: number, z: number, room: number) => { const k = key(x, z), list = taken.get(k); if (list) list.push({ x, z, room }); else taken.set(k, [{ x, z, room }]); };
  for (const p of placements) keep(p.x, p.z, Math.max(MODELS[p.model as ModelId].w, 1) * p.scale * 0.6);
  // Every piece of every path, by the square of 40 metres in which it ends.
  type Point = { x: number; z: number };
  const ways = new Map<number, { a: Point; b: Point; half: number }[]>(), square = (x: number, z: number) => Math.floor(x / 40) * 10_000 + Math.floor(z / 40);
  for (const { points, width } of tracks) points.slice(1).forEach((b, i) => { const k = square(b.x, b.z), piece = { a: points[i], b, half: width / 2 }; if (ways.has(k)) ways.get(k)!.push(piece); else ways.set(k, [piece]); });
  const isFree = (x: number, z: number, room: number) => {
    // Trees keep further away from places, where they would stand in front of the cameras.
    if (onPlot(x, z, room > 1.2 ? 14 : 7) || BULL_LANE.nearest(x, z, 12 + room) || bridgeAt(x, z, 4 + room) || roadAt(x, z, ROADSIDE + 3 + room) || RIDE.nearest(x, z, 3 + room) || RAIL.nearest(x, z, 5 + room) || trackAt(x, z, VERGE + 2 + room) || crownAt(x, z) || cheesiness(x, z) > 0) return false;
    if (room > 1.2 && underLift(x, z, room, groundHeight(x, z))) return false;
    if (glades.some((g) => Math.hypot(g.x - x, g.z - z) < GLADE.edge * g.size + 1 + room)) return false;
    const hill = hillAt(x, z);
    if (hill && hill.d < 34) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (taken.get(key(x + i * 12, z + j * 12))?.some((t) => Math.hypot(t.x - x, t.z - z) < t.room + room)) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (ways.get(square(x + i * 40, z + j * 40))?.some(({ a, b, half }) => Math.abs(b.x - x) + Math.abs(b.z - z) < 40 && fromLine({ x, z }, a, b) < half + 1.5 + room)) return false;
    return true;
  };
  const put = (model: ModelId, x: number, z: number, room: number, scale: number, sunk = 0.05) => {
    // No palms in the river, where it runs out over a beach.
    if (!isFree(x, z, room) || (model === 'tree_palm' && groundHeight(x, z) < -0.3)) return;
    keep(x, z, room);
    placements.push({ model, x, y: groundHeight(x, z) + 0.05 - sunk, z, yaw: r() * Math.PI * 2, scale, seed: Math.floor(r() * 1e6) });
  };

  for (const [mx, mz, inner, fade] of KEEPS) for (let i = 0, reach = inner + fade * 0.45, tries = Math.round(4 * reach * reach * TRIES); i < tries; i++) {
    const x = mx + (r() * 2 - 1) * reach, z = mz + (r() * 2 - 1) * reach, luck = r();
    // Where two places meet, each looks after its own side.
    if (openAt(x, z) >= COUNTRY || KEEPS.some(([ox, oz, or]) => Math.hypot(ox - x, oz - z) - or < Math.hypot(mx - x, mz - z) - inner)) continue;
    const off = offCoast(x, z);
    // The town and the forest have gardens and trees of their own.
    if (off > -5 || (x > -150 && x < 120 && z > -165 && z < 60)) continue;
    // Woods in some places and meadows in others, most of all on the arm in the north, thinner where the wind blows from the sea.
    const wood = woodsAt(x, z), open = Math.min(1, (-off - 5) / 26);
    if (luck > (wood > (x < RED.x(-606) && z < RED.z(-480) ? -0.45 : 0.05) ? 0.75 * (0.35 + 0.65 * open) : 0.07)) continue;
    const y = groundHeight(x, z);
    if (y > HIGHEST || y < 0.4 || steep(x, z) > 0.62) continue;
    const what = r();
    // Red land round So Long Canyon, where little grows. Its table lands have plants of their own.
    if (x < RED.x(-606) && z > RED.z(-462) + 14 * noise(x * 3, z * 3)) {
      if (what < 0.5) put(pick(r, ['cactus', 'cactus', 'bush', 'red_rock', 'grass_tuft', 'tree_dead'] as const), x, z, 1.2, 0.7 + r() * 0.8);
      continue;
    }
    if (what < 0.7) { const scale = (0.85 + r() * 0.85) * (0.7 + 0.3 * open); put(r() < (y > 14 ? 0.85 : 0.5) ? 'tree_pine' : 'tree_oak', x, z, 1.5 * scale, scale, 0.15); }
    else put(pick(r, ['bush', 'bush', 'rock', 'grass_tuft', 'flowers', 'stump'] as const), x, z, 0.8, 0.8 + r() * 0.8);
  }
  // Boulders and palms on the sand of the coves, and boulders at the foot of the cliffs.
  for (let i = 0; i < OUTLINE.length; i++) {
    const [ox, oz] = OUTLINE[i], a = OUTLINE[(i + 1) % OUTLINE.length], l = Math.hypot(a[0] - ox, a[1] - oz) || 1;
    // The outline runs with the land on its left.
    const at = (inland: number): [number, number] => [ox + ((a[1] - oz) / l) * inland, oz - ((a[0] - ox) / l) * inland];
    const sand = sandAt(ox, oz), luck = r();
    // Nothing in the way on the town's own beach, nor where something stands in the water.
    if (oz > 40 && ox > -140 && ox < 270) continue;
    if (sand > 0.8 && luck < 0.14) put('tree_palm', ...at(8 + r() * 4), 1.4, 0.9 + r() * 0.35);
    else if (sand > 0.6 && luck < 0.3) put('rock', ...at(3 + r() * 6), 0.8, 0.6 + r() * 1.3, 0.2);
    else if (sand < 0.3 && luck < 0.2) put('rock', ...at(-3 - r() * 4), 1, 1.6 + r() * 2.6, -1.2);
  }
}
