import type { PlaceId } from '../../shared';
import { fromLine, type Ground } from '../brawl/ground';
import { between, pick, type Rng } from './rng';
import { FOUNTAIN, PIER, PLATFORM, sandHeight, SHORE_Z, type Spot, type World } from './world';

/** Who stands where. Every place has its best spots, and spare room around them for when those are full. */

/** How close together people stand when a place is full. */
const ELBOWS = 0.66;
/** Room to leave round those who sleep by the campfire. */
const BED = 1.6;
/** Room to leave on either side of a path. */
const WALKWAY = 1.4;
/** New arrivals choose between this many of the best free spots. */
const CHOICE = 14;
/** Beside the pier there is water from here on. */
const ON_WATER = 55.5;
/** Up to their waist, and no further. */
const WADE_TO = SHORE_Z + 5.5;
/** Nobody wades closer to the middle of the pier than this. */
const BY_PIER = PIER.halfWidth + 0.9;

type Place = PlaceId | 'camp';

/** The spots of one place, best first, and how many people have claimed each. */
class Claims {
  private count: Uint16Array;
  private index = new Map<Spot, number>();
  /** Nothing before this one is free, so a full place costs nothing to ask. */
  private from = 0;

  constructor(readonly spots: Spot[]) {
    this.count = new Uint16Array(spots.length);
    spots.forEach((s, i) => this.index.set(s, i));
  }

  free(most: number): Spot[] {
    const { spots, count } = this;
    while (this.from < spots.length && count[this.from]) this.from++;
    const out: Spot[] = [];
    for (let i = this.from; i < spots.length && out.length < most; i++) if (!count[i]) out.push(spots[i]);
    return out;
  }

  on(s: Spot) { return this.count[this.index.get(s)!]; }

  change(s: Spot, by: 1 | -1) {
    const i = this.index.get(s)!;
    this.count[i] += by;
    if (!this.count[i]) this.from = Math.min(this.from, i);
  }
}

export class Standing {
  private places: Record<Place, Claims>;
  /** The campfire is on the beach, but its spots are kept apart from the ones for fishing. */
  private byFire: Set<Spot>;

  constructor(world: World, ground: Ground) {
    const spare = spareRoom(world, ground);
    const all = Object.entries(world.spots).map(([place, spots]) => [place, new Claims([...spots, ...(spare[place as PlaceId] ?? [])])]);
    this.places = { ...Object.fromEntries(all), camp: new Claims(world.camp) } as Record<Place, Claims>;
    this.byFire = new Set(world.camp);
  }

  /** How many have claimed a spot. */
  on(s: Spot) { return this.claimsOf(s).on(s); }
  claim(s: Spot) { this.claimsOf(s).change(s, 1); }
  release(s: Spot) { this.claimsOf(s).change(s, -1); }
  private claimsOf(s: Spot) { return this.places[this.byFire.has(s) ? 'camp' : s.place]; }

  /** The best free spots of a place. */
  free(place: Place, most: number) { return this.places[place].free(most); }

  /** A spot in the first of these places that has one free. When all are full, the least crowded of a few. */
  find(places: PlaceId[], r: Rng): Spot {
    for (const p of places) {
      const free = this.free(p, CHOICE);
      if (free.length) return pick(r, free);
    }
    const any = () => {
      const all = places.map((p) => this.places[p].spots);
      let i = Math.floor(r() * all.reduce((n, s) => n + s.length, 0));
      for (const s of all) { if (i < s.length) return s[i]; i -= s.length; }
      return all[0][0];
    };
    return [any(), any(), any()].reduce((a, b) => (this.on(a) <= this.on(b) ? a : b));
  }
}

/** Where to stand around a spot that is already taken: whichever of a few tries leaves the most room. */
export function squeezeIn(s: Spot, others: number, ground: Ground, roomAt: (x: number, z: number, enough: number) => number, r: Rng): { x: number; y: number; z: number } {
  const reach = 0.7 * Math.sqrt(others + 1);
  // Those who fish may only go where their float still lands in the water: further in, or along the edge of the pier.
  const wades = s.place === 'beach' && s.z > SHORE_Z, onPier = s.place === 'pier';
  let best = { x: s.x, y: s.y, z: s.z }, room = 0;
  for (let k = 0; k < 6; k++) {
    const x = s.x + (onPier ? 0 : between(r, -reach, reach));
    const z = wades ? Math.min(WADE_TO, s.z + r() * reach) : onPier ? Math.max(ON_WATER, s.z + between(r, -1, 1)) : s.z + between(r, -reach, reach) * 0.7;
    const y = wades ? sandHeight(z) : ground.at(x, z);
    if (y === null || (!wades && Math.abs(y - s.y) > 0.3) || (wades && Math.abs(x - PIER.x) < BY_PIER)) continue;
    const here = roomAt(x, z, room);
    if (here > room) [best, room] = [{ x, y: wades ? y : s.y, z }, here];
  }
  return best;
}

/** Free ground around the spots of a place, as more places to stand. Worked out once, when the town opens. */
function spareRoom({ spots, camp, nodes, placements }: World, ground: Ground): Partial<Record<PlaceId, Spot[]>> {
  const taken = Object.values(spots).flat();
  const paths = nodes.flatMap((a) => (a.road ? [] : a.links.map((l) => [a, nodes[l.to]] as const)));
  /** People walk from the way in towards the middle of the square, so that stays open too. */
  const spokes = [...new Set(spots.square.map((s) => s.node))].map((n) => [nodes[n], FOUNTAIN] as const);
  const inTheWay = (p: { x: number; z: number }) => paths.some(([a, b]) => fromLine(p, a, b) < WALKWAY) || spokes.some(([a, b]) => fromLine(p, a, b) < WALKWAY);

  /** Adds a spot, unless it is too close to another one. */
  const add = (list: Spot[], like: Spot, x: number, z: number, heading: number, node = like.node) => {
    const y = ground.at(x, z);
    if (y === null || Math.abs(y - like.y) > 0.2 || camp.some((s) => Math.hypot(s.x - x, s.z - z) < BED) || [...taken, ...list].some((s) => Math.hypot(s.x - x, s.z - z) < ELBOWS)) return;
    list.push({ x, y: like.y, z, node, heading, place: like.place });
  };
  /** Fills the ground around some spots: first with room to spare, then in the gaps between. */
  const fill = (around: Spot[], each: (x: number, z: number, nearest: Spot) => void) => {
    const xs = around.map((s) => s.x), zs = around.map((s) => s.z);
    const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
    const level = ground.at(around.find((s) => ground.at(s.x, s.z) !== null)!.x, around.find((s) => ground.at(s.x, s.z) !== null)!.z)!;
    for (const round of [0, 1, 2]) for (let j = 0; z0 + j * 0.62 <= z1; j++) for (let i = 0; x0 + i * 0.68 <= x1; i++) {
      if ((i % 2 ? 2 : j % 2) !== round) continue;
      const x = x0 + (i + (j % 2) / 2) * 0.68, z = z0 + j * 0.62, y = ground.at(x, z);
      if (y === null || Math.abs(y - level) > 0.02 || inTheWay({ x, z })) continue;
      each(x, z, around.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b)));
    }
  };

  // The pier: between the regulars, and along the far end.
  const pier: Spot[] = [], end = spots.pier[spots.pier.length - 1];
  for (const s of spots.pier) for (const dz of [-0.665, 0.665]) if (s.z + dz > ON_WATER && s.z + dz < PIER.z1 - 0.5) add(pier, s, s.x, s.z + dz, s.heading);
  for (const x of [-0.5, 0.5]) add(pier, end, PIER.x + x, PIER.z1 - 0.8, 0);

  // The beach: between the regulars, and then in rows that wade a little further in. Behind them the float would land on the sand.
  const beach: Spot[] = [];
  for (const ahead of [0, 0.95, 3.3]) for (const s of spots.beach) {
    const x = s.x + (ahead ? 0.33 : 0.665), z = s.z + ahead;
    if (z < WADE_TO && Math.abs(x - PIER.x) > BY_PIER && ![...spots.beach, ...beach].some((o) => Math.hypot(o.x - x, o.z - z) < ELBOWS)) beach.push({ ...s, x, y: sandHeight(z), z });
  }

  const dojo: Spot[] = [];
  fill(spots.dojo, (x, z, near) => add(dojo, near, x, z, Math.PI));

  // The square: next to a stall people help out there, and everywhere else they hang around.
  const square: Spot[] = [], market: Spot[] = [], stalls = placements.filter((p) => p.model === 'market_stall');
  fill([...spots.square, ...spots.market], (x, z) => {
    const nearest = (list: Spot[]) => list.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
    const stall = stalls.find((s) => Math.hypot(s.x - x, s.z - z) < 3.2);
    if (stall) add(market, nearest(spots.market), x, z, Math.atan2(stall.x - x, stall.z - z));
    else add(square, nearest(spots.square.filter((s) => !s.sit)), x, z, Math.atan2(FOUNTAIN.x - x, FOUNTAIN.z - z));
  });

  // The platform: between the others.
  const station: Spot[] = [];
  for (const s of spots.station) if (s.x + 1.65 < PLATFORM.x1 - 0.5) add(station, s, s.x + 0.825, s.z, 0);
  return { pier, beach, dojo, square, market, station };
}
