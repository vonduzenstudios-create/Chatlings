import type { Placement } from '../../shared';
import { between, type Rng } from '../sim/rng';
import type { Shore } from '../sim/shores';
import type { Blocker } from '../sim/world';
import { cupReach } from './bouts';
import { royaleApart, ROYALE_FIELD, royaleField, royaleHeart, royaleLanding, royaleWeapons, ROYALE_GROUNDS, ROYALE_WILD } from './royale/grounds';
import { AT_THE_WALL, ISLAND, type Bulk, type Obstacle } from './island';
import { type Circle, type Pace } from './storm';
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
  /** Where it isn't round: how far the water's edge is at an angle, and at most. */
  readonly shore?: Pick<Shore, 'at' | 'most'>;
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
  /** Is there nothing within this many metres, not even a bush, that a camera near the ground could end up in? */
  bare(at: Spot, room: number): boolean;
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
  /** Null where there is none. Then people run back to the middle to find each other, and blows get harder when it takes long. */
  storm: Pace | null;
  /** Seconds that going up and coming down last, where that differs from ARENA_TIMING. */
  takes?: { lift: number; drop: number };
  /** A cup of duels, see bouts.ts. Then where people land follows from who meets whom. */
  duels?: boolean;
  /** How hard every blow is with this many people left, where that differs. Twice as hard is the same as half the health. */
  harm?: (left: number) => number;
  /** Seconds at the start in which nearly everybody runs for a weapon, however far away it is. */
  dash(field: Circle): number;
  crossing?: Crossing;
  /** Where somebody comes down. Left out, anywhere within `landsWithin`. */
  landing?(random: Rng, field: Circle): Spot;
  /** How far from each other they come down, as long as there is room. Left out, a few metres. */
  apart?(field: Circle, entered: number): number;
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

/** Armouries all along the wall, with their backs to it, however many people there are. */
function allRound(ground: Grounds, random: Rng, field: Circle, entered: number): Lying[] {
  const out: Lying[] = [], stands = Math.min(100, Math.max(32, Math.ceil(entered * 0.2))), from = random() * 7;
  for (let k = 0; k < stands; k++) {
    const a = from + (k / stands) * Math.PI * 2;
    // Past whatever stands in the way.
    for (const back of [0, 2, 4, 6]) {
      const x = field.x + Math.sin(a) * (field.r - back), z = field.z + Math.cos(a) * (field.r - back);
      if (!ground.isClear(x, z, 2.4)) continue;
      out.push({ kind: 'armoury', x, z, yaw: a + Math.PI });
      break;
    }
  }
  return out;
}

/** On Last Laugh Island people have this share of the health they have elsewhere, so that a fight is over soon after two of them have met. */
const HARDY = 0.6;

export const VENUES = {
  /** Battle royale on an island of its own, with a mountain, valleys and seven landscapes. */
  royale: {
    grounds: ROYALE_GROUNDS, wild: ROYALE_WILD, rule: 'Last one standing wins', field: royaleField, landsWithin: (field) => field.r, landing: royaleLanding, apart: royaleApart, weapons: royaleWeapons,
    storm: { shrink: 0.52, shrinkLarge: 0.4, fastest: 2.1, fastestLarge: 3, waits: [3, 5, 5, 5, 5], heart: royaleHeart, ring: { r: 12, stands: 45 }, hurts: [2, 1], begins: ROYALE_FIELD },
    crossing: { arrives: 4, seconds: 11, height: 96, falls: 8, glides: 130 }, takes: { lift: 17, drop: 17 }, dash: () => 0,
    harm: () => 1 / HARDY,
  },
  /** A circle of dirt. Everybody comes down in the middle with nothing in their hands, the weapons are along the wall, and then they come back to fight. */
  colosseum: {
    grounds: ISLAND,
    rule: 'Weapons all round the outside',
    field: () => ({ x: ISLAND.x, z: ISLAND.z, r: AT_THE_WALL }),
    landsWithin: (field, entered) => Math.min(field.r * 0.5, 9 + Math.sqrt(entered) * 1.1),
    weapons: (...all) => allRound(ISLAND, ...all),
    storm: null,
    dash: () => 26,
  },
  /** One against one with bare hands, all duels of a round at once. */
  duels: {
    grounds: ISLAND,
    rule: 'One against one. Winners go on',
    field: (_random, entered) => ({ x: ISLAND.x, z: ISLAND.z, r: Math.max(20, cupReach(Math.ceil(entered / 2)) + 4) }),
    landsWithin: (field) => field.r,
    weapons: () => [],
    storm: null,
    dash: () => 0,
    duels: true,
    // Short work in the crowded rounds, and a fight worth watching at the end.
    harm: (left) => (left > 8 ? 2.8 : left > 2 ? 2 : 1.6),
  },
} satisfies Record<string, Venue>;

export type VenueId = keyof typeof VENUES;
export const venueOf = (id: VenueId): Venue => VENUES[id];

/** Every piece of land that battles are fought on, once. */
export const GROUNDS: readonly Grounds[] = [...new Set<Grounds>(Object.values(VENUES).map((v) => v.grounds))];
/** The one at this place, with so many metres of sea around it, or null. */
export function groundsAt(x: number, z: number, around = 48): Grounds | null {
  for (const g of GROUNDS) {
    const dx = x - g.x, dz = z - g.z, most = (g.shore?.most ?? g.r) + around;
    if (Math.abs(dx) < most && Math.hypot(dx, dz) < (g.shore?.at(Math.atan2(dx, dz)) ?? g.r) + around) return g;
  }
  return null;
}
