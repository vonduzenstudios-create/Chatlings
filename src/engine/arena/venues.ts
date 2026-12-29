import type { Placement } from '../../shared';
import { between, type Rng } from '../sim/rng';
import type { Blocker } from '../sim/world';
import { openness, royaleField, royaleLanding, royaleWeapons, ROYALE_GROUNDS, ROYALE_WILD } from './royale/grounds';
import { battleRadius, fieldFor, ISLAND, LARGEST, type Bulk, type Obstacle } from './island';
import { PACE, type Circle, type Pace } from './storm';
import type { SupplyKind } from './weapons';

/**
 * Where battles are fought. A `Grounds` is a piece of land with everything on it. A `Venue` says how a battle goes there:
 * which part of the land it takes, where people come down, where the weapons lie and what the storm does. The battle, the
 * cameras and the pictures ask the venue, so a new battle needs no more than an entry in VENUES and an event that names it.
 */

interface Spot { x: number; z: number }

export interface Grounds {
  /** What the screen calls it. */
  readonly name: string;
  readonly x: number; readonly z: number;
  /** How far it reaches. */
  readonly r: number;
  readonly placements: readonly Placement[];
  /** Things that a camera can't look through, and things that it must not end up in. */
  readonly blockers: readonly Blocker[];
  readonly bulky: readonly Bulk[];
  /** Height of the ground, or -Infinity away from it. */
  heightAt(x: number, z: number): number;
  /** Squares of ground of `cell` metres are numbered row by row, `side` to a row. */
  readonly cell: number;
  readonly side: number;
  cellOf(x: number, z: number): number;
  /** What someone standing here could bump into. */
  near(x: number, z: number): readonly Obstacle[];
  isClear(x: number, z: number, room: number): boolean;
  /** Could something fly straight from one place to another? */
  clearLine(a: Spot, b: Spot): boolean;
  hidesNear(at: Spot, reach: number): readonly Spot[];
  /** Moves somebody back who has left the part that people may fight on. */
  keepIn(at: Spot): void;
  /** Its cliffs are high enough to get in the way of a camera. */
  readonly cliffs?: boolean;
}

/** Country where people can't go straight everywhere and don't see everything around them, so they have to look for each other. */
export interface Wild {
  /** Places worth a look, for people with nobody to fight, and those among them that have good weapons. */
  readonly haunts: readonly Spot[];
  readonly camps: readonly Spot[];
  /** Could one of them notice the other, and get there? Whoever shoots from afar only has to see. */
  sees(a: Spot, b: Spot, afar: boolean): boolean;
  /** Is it no long way round from one to the other? */
  reaches(a: Spot, b: Spot): boolean;
  /** The next point on the way somewhere. */
  next(from: Spot, to: Spot): Spot;
  /** How far it is on foot. Only for the middle of a storm, because each place takes a few milliseconds the first time. */
  metres(from: Spot, to: Spot): number;
  /** Reads after "in" or "searching". */
  nameOf(at: Spot): string;
}

/** How people come down from an airship that flies on over the field while they jump. All in seconds and metres. */
export interface Crossing {
  /** From the start of the drop until it is over the edge of the field, and from there to the other side. */
  arrives: number; seconds: number;
  /** Height above the sea. */
  height: number;
  /** How long they are in the air, and how far they glide at most. */
  falls: number; glides: number;
}

export interface Lying { kind: SupplyKind; x: number; z: number; yaw: number }

export interface Venue {
  grounds: Grounds;
  /** The large title while everybody is on the way there. */
  rule: string;
  /** The part of it that a battle starts on. */
  field(random: Rng, entered: number): Circle;
  /** How far from the middle of the field people come down, at most. */
  landsWithin(field: Circle, entered: number): number;
  /** The weapons that lie there when they land. */
  weapons(random: Rng, field: Circle, entered: number): Lying[];
  storm: Pace;
  /** Seconds that going up and coming down last, where that differs from ARENA_TIMING. */
  takes?: { lift: number; drop: number };
  /** Seconds at the start in which nearly everybody runs for a weapon, however far away it is. */
  dash(field: Circle): number;
  crossing?: Crossing;
  /** Where somebody comes down. Left out, anywhere within `landsWithin`. */
  landing?(random: Rng, field: Circle): Spot;
  /** Left out where only distance counts. */
  wild?: Wild;
}

/** A random open point around somewhere. */
export function clearing(ground: Grounds, random: Rng, at: Spot, from: number, to: number): [number, number] {
  let { x, z } = at;
  for (let tries = 0; tries < 12; tries++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(between(random, (from / to) ** 2, 1)) * to;
    x = at.x + Math.sin(a) * d;
    z = at.z + Math.cos(a) * d;
    if (ground.isClear(x, z, 1)) break;
  }
  return [x, z];
}

/** Heaps of weapons all over the field, and four good racks in the middle for whoever dares. */
function scattered(ground: Grounds, random: Rng, field: Circle, entered: number): Lying[] {
  const out: Lying[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    out.push({ kind: 'rack', x: field.x + Math.sin(a) * 4, z: field.z + Math.cos(a) * 4, yaw: a });
  }
  const piles = Math.min(320, Math.max(12, Math.ceil(entered * 0.42)));
  for (let k = 0; k < piles; k++) { const [x, z] = clearing(ground, random, field, 8, field.r); out.push({ kind: 'pile', x, z, yaw: random() * 7 }); }
  return out;
}

/** Racks in a ring round the outside, with their backs to the wall. There is a weapon for most people, but not for all. */
function allRound(ground: Grounds, random: Rng, field: Circle, entered: number): Lying[] {
  const out: Lying[] = [], racks = Math.min(180, Math.max(10, Math.ceil(entered * 0.22))), from = random() * 7;
  for (let k = 0; k < racks; k++) {
    const a = from + (k / racks) * Math.PI * 2;
    // Past whatever stands in the way.
    for (const back of [1, 3, 5, 7]) {
      const x = field.x + Math.sin(a) * (field.r - back), z = field.z + Math.cos(a) * (field.r - back);
      if (!ground.isClear(x, z, 1.1)) continue;
      out.push({ kind: 'rack', x, z, yaw: a + Math.PI });
      break;
    }
  }
  return out;
}

export const VENUES = {
  /** Battle royale on an island of its own, with a mountain, valleys and seven landscapes. */
  royale: {
    grounds: ROYALE_GROUNDS, wild: ROYALE_WILD, rule: 'Last one standing wins', field: royaleField, landsWithin: (field) => field.r, landing: royaleLanding, weapons: royaleWeapons,
    storm: { shrink: 0.6, shrinkLarge: 0.4, fastest: 3.3, waits: [36, 16, 12, 10, 9], suits: openness, hurts: [2, 3] },
    crossing: { arrives: 4, seconds: 11, height: 96, falls: 8, glides: 130 }, takes: { lift: 12, drop: 17 }, dash: () => 0,
  },
  /** Last one standing on a part of the colosseum's floor, dropped all over it. */
  colosseum: {
    grounds: ISLAND, rule: 'Last one standing wins', field: fieldFor, landsWithin: (field) => field.r, weapons: (...all) => scattered(ISLAND, ...all), storm: PACE, dash: () => 0,
  },
  /** Everybody comes down in the middle, with nothing in their hands. The weapons are all round the outside, and the storm drives them back. */
  melee: {
    grounds: ISLAND,
    rule: 'The weapons are along the walls',
    field: (_random, entered) => ({ x: ISLAND.x, z: ISLAND.z, r: Math.min(LARGEST, battleRadius(entered) * 0.95) }),
    landsWithin: (field, entered) => Math.min(field.r * 0.5, 9 + Math.sqrt(entered) * 1.1),
    weapons: (...all) => allRound(ISLAND, ...all),
    // Beside the statue, or it would stand in the way of the last two.
    storm: { ...PACE, waits: [24, 15, 13, 12, 11], ends: (random) => { const k = Math.floor(random() * 4) * (Math.PI / 2); return { x: ISLAND.x + Math.sin(k) * 8, z: ISLAND.z + Math.cos(k) * 8 }; } },
    dash: (field) => 4 + field.r / 3,
  },
} satisfies Record<string, Venue>;

export type VenueId = keyof typeof VENUES;
export const venueOf = (id: VenueId): Venue => VENUES[id];

/** Every piece of land that battles are fought on, once. */
export const GROUNDS: readonly Grounds[] = [...new Set<Grounds>(Object.values(VENUES).map((v) => v.grounds))];
/** The one at this place, with so many metres of sea around it, or null. */
export function groundsAt(x: number, z: number, around = 48): Grounds | null {
  for (const g of GROUNDS) if (Math.abs(x - g.x) < g.r + around && Math.hypot(x - g.x, z - g.z) < g.r + around) return g;
  return null;
}
