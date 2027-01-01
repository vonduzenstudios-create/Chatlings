import type { PlaceId } from '../../shared';
import type { RideId } from '../fair/rides';
import { type Ground } from '../brawl/ground';
import { fromLine } from './curve';
import { between, pick, type Rng } from './rng';
import { CLINICS, nearestClinic } from '../heal/clinics';
import { shoreAt } from './coast';
import { groundHeight } from './land';
import { onQuay } from './plots';
import { FOUNTAIN, PIER, PLATFORM, sandHeight, type Spot, type World } from './world';

/** Who stands where. Every place has its best spots, and spare room around them for when those are full. */

/** How close together people stand when a place is full. */
const ELBOWS = 0.66;
/** The furthest from the water's edge anybody wades: up to the waist. */
const DEEPEST = 5.3;
/** Distance between two anglers in a row. */
const GAP = 1.33;
/** Room to leave round those who sleep by the campfire. */
const BED = 1.6;
/** Room to leave on either side of a path. */
const WALKWAY = 1.4;
/** In the square, how far from the places to stand there is spare room, so that the large open parts of it stay open. */
const NEARBY = 3.4;
/** New arrivals choose between this many of the best free spots. */
const CHOICE = 14;

export type Place = PlaceId | 'camp' | 'kitchen tables' | 'forge counter' | `${RideId} line`;

/** The spots of one place, best first, and how many people have claimed each. */
class Claims {
  private count: Uint16Array;
  private index = new Map<Spot, number>();
  /** Nothing before this one is free, so a full place costs nothing to ask. */
  private from = 0;
  /** Everybody who has a spot here. */
  total = 0;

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
    this.total += by;
    if (!this.count[i]) this.from = Math.min(this.from, i);
  }
}

export class Standing {
  private places: Record<Place, Claims>;
  /** Spots kept apart from the others at the same place: the campfire's from the ones for fishing, the tables' from the stoves'. */
  private apart = new Map<Spot, Place>();

  constructor(world: World, ground: Ground) {
    const spare = spareRoom(world, ground);
    const all = Object.entries(world.spots).map(([place, spots]) => [place, new Claims([...spots, ...(spare[place as PlaceId] ?? [])])]);
    this.places = { ...Object.fromEntries(all), camp: new Claims(world.camp) } as Record<Place, Claims>;
    for (const s of world.camp) this.apart.set(s, 'camp');
    for (const [list, spots] of Object.entries(world.extra)) {
      this.places[list as Place] = new Claims([...spots, ...(spare[list as Place] ?? [])]);
      for (const s of this.places[list as Place].spots) this.apart.set(s, list as Place);
    }
  }

  /** How many have claimed a spot. */
  on(s: Spot) { return this.claimsOf(s).on(s); }
  claim(s: Spot) { this.claimsOf(s).change(s, 1); }
  release(s: Spot) { this.claimsOf(s).change(s, -1); }
  private claimsOf(s: Spot) { return this.places[this.apart.get(s) ?? s.place]; }

  /** The best free spots of a place. */
  free(place: Place, most: number) { return this.places[place].free(most); }

  /** The end of the line for a ride, counting those on their way to it, and how many are in it. */
  endOf(ride: RideId): { spot: Spot; waiting: number } {
    const { spots, total } = this.places[`${ride} line`];
    return { spot: spots[Math.min(total, spots.length - 1)], waiting: total };
  }

  /** How many have claimed a spot at a place, or are on their way there. */
  total(place: Place) { return this.places[place].total; }

  /** Is any of these spots at a place free? */
  hasRoom(place: Place, wanted: (s: Spot) => boolean) { return this.free(place, Infinity).some(wanted); }

  /** One of the best free spots of a place among some of them. When those are all taken, the least crowded of a few, and never one of the others, which may be far away. */
  findWhere(place: Place, wanted: (s: Spot) => boolean, r: Rng): Spot {
    const free = this.free(place, Infinity).filter(wanted);
    if (free.length) return pick(r, free.slice(0, CHOICE));
    const some = this.places[place].spots.filter(wanted);
    return [pick(r, some), pick(r, some), pick(r, some)].reduce((a, b) => (this.on(a) <= this.on(b) ? a : b));
  }

  /** A spot in the first of these places that has one free. When all are full, the least crowded of a few. */
  find(places: Place[], r: Rng, choice = CHOICE): Spot {
    for (const p of places) {
      const free = this.free(p, choice);
      if (free.length) return pick(r, free);
    }
    // The pier has no room to squeeze in.
    const roomy = places.filter((p) => p !== 'pier');
    const any = () => {
      const all = roomy.map((p) => this.places[p].spots);
      let i = Math.floor(r() * all.reduce((n, s) => n + s.length, 0));
      for (const s of all) { if (i < s.length) return s[i]; i -= s.length; }
      return all[0][0];
    };
    return [any(), any(), any()].reduce((a, b) => (this.on(a) <= this.on(b) ? a : b));
  }
}

/** Where to stand around a spot that is already taken: whichever of a few tries leaves the most room. */
export function squeezeIn(s: Spot, others: number, fishing: boolean, ground: Ground, roomAt: (x: number, z: number, enough: number) => number, r: Rng): { x: number; y: number; z: number } {
  // The map of what is in the way only covers the town. Out of it, level ground will do, but not in front of them, where the rock is.
  const outOfTown = !onQuay(s.x, s.z) && (s.z < -114 || Math.abs(s.x) > 84), reach = (outOfTown ? 1.3 : 0.7) * Math.sqrt(others + 1);
  let best = { x: s.x, y: s.y, z: s.z }, room = 0;
  for (let k = 0; k < 6; k++) {
    const x = s.x + between(r, -reach, reach);
    // Anglers squeeze in further out, so that they still fish in the water.
    const z = fishing ? s.z + r() * Math.min(reach, shoreAt(s.x) + DEEPEST - s.z) : s.z + between(r, -reach, reach) * 0.7;
    const y = fishing ? sandHeight(x, z) : outOfTown ? groundHeight(x, z) : ground.at(x, z);
    if (y === null || (!fishing && Math.abs(y - s.y) > 0.3)) continue;
    if (outOfTown && (x - s.x) * Math.sin(s.heading) + (z - s.z) * Math.cos(s.heading) > 0.2) continue;
    const here = roomAt(x, z, room);
    if (here > room) [best, room] = [{ x, y: fishing ? y : s.y, z }, here];
  }
  return best;
}

/** Free ground around the spots of a place, as more places to stand. Worked out once, when the town opens. */
function spareRoom({ spots, camp, extra, nodes, placements }: World, ground: Ground): Partial<Record<Place, Spot[]>> {
  // Nothing is added round the glades out in the wild, and they have more places to stand than the whole town.
  const taken = Object.values(spots).flat().filter((s) => s.glade === undefined && s.village === undefined);
  const paths = nodes.flatMap((a) => (a.road ? [] : a.links.map((l) => [a, nodes[l.to]] as const)));
  /** People walk from the way in towards the middle of the square, so that stays open too. */
  const spokes = [...new Set(spots.square.map((s) => s.node))].map((n) => [nodes[n], FOUNTAIN] as const);
  const walked = [...paths, ...spokes];

  /** Adds a spot, unless it is too close to another one. */
  const add = (list: Spot[], like: Spot, x: number, z: number, heading: number, node = like.node) => {
    const y = ground.at(x, z);
    if (y === null || Math.abs(y - like.y) > 0.2 || camp.some((s) => Math.hypot(s.x - x, s.z - z) < BED) || [taken, list].some((all) => all.some((s) => Math.hypot(s.x - x, s.z - z) < ELBOWS))) return;
    list.push({ x, y: like.y, z, node, heading, place: like.place });
  };
  /** Fills the ground around some spots: first with room to spare, then in the gaps between. */
  const fill = (around: Spot[], each: (x: number, z: number, nearest: Spot) => void) => {
    const xs = around.map((s) => s.x), zs = around.map((s) => s.z);
    const x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1, z1 = Math.max(...zs) + 1;
    const here = walked.filter(([a, b]) => Math.max(a.x, b.x) > x0 - WALKWAY && Math.min(a.x, b.x) < x1 + WALKWAY && Math.max(a.z, b.z) > z0 - WALKWAY && Math.min(a.z, b.z) < z1 + WALKWAY);
    const open = around.find((s) => ground.at(s.x, s.z) !== null);
    const level = open ? ground.at(open.x, open.z)! : around[0].y;
    for (const round of [0, 1, 2]) for (let j = 0; z0 + j * 0.62 <= z1; j++) for (let i = 0; x0 + i * 0.68 <= x1; i++) {
      if ((i % 2 ? 2 : j % 2) !== round) continue;
      const x = x0 + (i + (j % 2) / 2) * 0.68, z = z0 + j * 0.62, y = ground.at(x, z);
      if (y === null || Math.abs(y - level) > 0.02 || here.some(([a, b]) => fromLine({ x, z }, a, b) < WALKWAY)) continue;
      each(x, z, around.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b)));
    }
  };

  // The pier has room for two more at the far end.
  const pier: Spot[] = [], end = spots.pier[spots.pier.length - 1];
  for (const x of [-0.5, 0.5]) add(pier, end, PIER.x + x, PIER.z1 - 0.8, 0);

  // Anglers only ever go further out, never back onto the sand: a third row in the water, and then the gaps in every row.
  const beach: Spot[] = [], out = (s: Spot) => Math.round((s.z - shoreAt(s.x)) * 100) / 100, lines = [...new Set(spots.beach.map(out))].sort((a, b) => a - b);
  const first = spots.beach.filter((s) => out(s) === lines[0]);
  const wade = (into: number, dx: number) => {
    for (const s of first) {
      const x = s.x + dx, z = shoreAt(x) + into;
      if (![...spots.beach, ...beach].some((o) => Math.hypot(o.x - x, o.z - z) < ELBOWS - 0.01)) beach.push({ ...s, x, y: sandHeight(x, z), z });
    }
  };
  wade(DEEPEST, 0);
  for (const into of [DEEPEST, ...lines]) for (const dx of [0, GAP / 2]) wade(into, dx);

  const dojo: Spot[] = [];
  fill(spots.dojo, (x, z, near) => add(dojo, near, x, z, Math.PI));

  // The square: next to a stall people help out there, and everywhere else they hang around.
  const square: Spot[] = [], market: Spot[] = [], stalls = placements.filter((p) => p.model === 'market_stall');
  const around = spots.square.filter((s) => !s.sit);
  fill([...spots.square, ...spots.market], (x, z) => {
    const nearest = (list: Spot[]) => list.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
    const stall = stalls.find((s) => Math.hypot(s.x - x, s.z - z) < 3.2);
    if (stall) add(market, nearest(spots.market), x, z, Math.atan2(stall.x - x, stall.z - z));
    else if (around.some((s) => Math.hypot(s.x - x, s.z - z) < NEARBY)) add(square, nearest(around), x, z, Math.atan2(FOUNTAIN.x - x, FOUNTAIN.z - z));
  });
  // The best places fill up first, a little further out with each round, so that people stand in groups and not in rows from one corner on.
  const order = new Map(around.map((s, i) => [s, i])), rank = new Map(square.map((p) => {
    const near = around.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
    return [p, Math.floor(Math.hypot(near.x - p.x, near.z - p.z) / 1.1) * 10_000 + order.get(near)!];
  }));
  square.sort((a, b) => rank.get(a)! - rank.get(b)!);

  // The platform: between the others.
  const station: Spot[] = [];
  for (const s of spots.station) if (s.x + 1.65 < PLATFORM.x1 - 0.5) add(station, s, s.x + 0.825, s.z, 0);

  // The kitchen: round the pots outside when the stoves are taken, and between the tables with a bowl in the hand.
  const kitchen: Spot[] = [], tables: Spot[] = [], pots = placements.filter((p) => p.model === 'cook_pot');
  const nearestPot = (x: number, z: number) => pots.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
  const outside = spots.kitchen.filter((s) => pots.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 1.2));
  if (outside.length) fill(outside, (x, z, near) => {
    const pot = nearestPot(x, z);
    if (Math.hypot(pot.x - x, pot.z - z) < 2.4) add(kitchen, near, x, z, Math.atan2(pot.x - x, pot.z - z));
  });
  // The trade post: elsewhere on the deck.
  const depot: Spot[] = [];
  fill(spots.depot, (x, z, near) => add(depot, near, x, z, Math.PI));

  const eaters = extra['kitchen tables'] ?? [], standing = eaters.filter((s) => !s.sit);
  if (standing.length) fill(eaters, (x, z) => {
    if (eaters.some((s) => Math.hypot(s.x - x, s.z - z) < ELBOWS) || kitchen.some((s) => Math.hypot(s.x - x, s.z - z) < ELBOWS)) return;
    const near = standing.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
    add(tables, near, x, z, (x * 7 + z * 3) % (Math.PI * 2));
  });

  // The clinic: closer together round the dummies, with the way for the stretchers left open.
  const clinic: Spot[] = [];
  CLINICS.forEach((_, i) => {
    const here = spots.clinic.filter((s) => !s.bench && nearestClinic(s) === i), mats = placements.filter((p) => p.model === 'practice_mat' && nearestClinic(p) === i);
    if (here.length && mats.length) fill(here, (x, z, near) => {
      const mat = mats.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
      if (Math.hypot(mat.x - x, mat.z - z) < 1.9) add(clinic, near, x, z, Math.atan2(mat.x - x, mat.z - z));
    });
  });
  // Where the town builds: anywhere around, facing the work.
  const site = (place: 'guesthouse' | 'library' | 'bridge') => {
    const out: Spot[] = [];
    fill(spots[place], (x, z, near) => add(out, near, x, z, near.heading));
    return out;
  };
  const [guesthouse, library, bridge] = [site('guesthouse'), site('library'), site('bridge')];
  return { guesthouse, library, bridge, pier, beach, dojo, square, market, station, kitchen, depot, 'kitchen tables': tables, clinic };
}
