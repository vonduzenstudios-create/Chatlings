import { ITEMS, type ItemId } from '../../../shared';
import type { Aim } from '../../arena/weapons';
import { RANGED, ROCK } from '../../arena/weapons';
import { between, pick, type Rng } from '../../sim/rng';
import type { Player } from '../game';
import { LIMBS } from './moves';

/** What somebody who defends the town is up to. Being thrown about takes up a good part of it. */
export type Task =
  /** On the beach, before it comes for them. */
  | 'watch'
  /** On their way to where they fight, or there and waiting for a good moment. */
  | 'ready'
  /** In for a blow, and back out again. */
  | 'dash' | 'strike' | 'shoot'
  /** Throwing an orb, with a mob in it. */
  | 'summon'
  /** Through the air, flat on the ground, and up again. */
  | 'fly' | 'lie' | 'rise'
  /** Knocked back a step, or blown away by a roar. */
  | 'stumble' | 'blown'
  /** A medic on the way to somebody who is out cold, and beside them. */
  | 'seek' | 'tend'
  /** Up onto its back, and there. */
  | 'leap' | 'ride'
  /** Out from under it, and then the party. */
  | 'clear' | 'party';

/** Where somebody fights: round one of its limbs, or some way off with something to throw. */
export type Post =
  | { near: true; limb: number; angle: number; out: number }
  | { near: false; /** From straight ahead of the beast, in radians. */ angle: number; out: number };

export interface Flight { from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; at: number; takes: number; height: number; spin: number }

export interface Defender {
  p: Player;
  task: Task;
  since: number;
  /** When they can do something else. */
  until: number;
  post: Post;
  /** What they shoot or throw, if they keep their distance. */
  aim: Aim | null;
  /** Everybody runs at their own speed. */
  legs: number;
  damage: number;
  /** Their mob has had its turn, or they have none. */
  charged: boolean;
  /** When the blow or the shot under way does its harm, or 0. */
  landsAt: number;
  /** When a shot leaves the hand, or 0. */
  leavesAt: number;
  flight: Flight | null;
  /** The furthest they have been thrown, in metres, and how often. */
  furthest: number;
  thrown: number;
  /** One of those who get the others back on their feet. */
  medic: boolean;
  /** Whom they are looking after, and how many they have got back into the fight. */
  patient: Defender | null;
  revived: number;
  /** Won't be up for a while, unless a medic comes. */
  cold: boolean;
  /** Their place on its back. */
  seat: number;
  /** Metres per second they are being blown away at, and which way. */
  push: { x: number; z: number };
}

/** Everything that can be held, the everyday things far more often than the treasures. */
const ARMS = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].slot === 'held' && ITEMS[id].grade !== 'Legendary');
const CLOSE = ARMS.filter((id) => !RANGED[id]), FAR = ARMS.filter((id) => RANGED[id]);

/** People bring their own weapon, or else whatever was lying around. The rest throw rocks. */
export function armFor(r: Rng, own: ItemId | null, far: boolean): { held: ItemId | null | undefined; aim: Aim | null } {
  if (own && (far ? RANGED[own] : !RANGED[own])) return { held: undefined, aim: far ? RANGED[own]! : null };
  if (!far) return { held: pick(r, CLOSE), aim: null };
  if (r() < 0.45) return { held: null, aim: ROCK };
  const held = r() < 0.75 ? 'bow' : pick(r, FAR);
  return { held, aim: RANGED[held]! };
}

/** So many people fit round each of its fists and feet. */
const ROUND_A_LIMB = 30;
export const NEAR_MOST = LIMBS.length * ROUND_A_LIMB;

/** A place round a limb. The first ones stand closest. */
export function nearPost(r: Rng, i: number): Post {
  const k = Math.floor(i / LIMBS.length) % ROUND_A_LIMB;
  return { near: true, limb: i % LIMBS.length, angle: k * 2.4 + between(r, -0.3, 0.3), out: 2.7 + 0.62 * Math.sqrt(k + 1) + between(r, 0, 0.4) };
}

/** A place in the half circle in front of it and beside it, further out the more of them there are. */
export function farPost(r: Rng, i: number, of: number): Post {
  const widest = Math.sqrt(13 ** 2 + of * 0.62);
  const out = Math.sqrt(13 ** 2 + ((i + r()) / Math.max(1, of)) * (Math.max(16, widest) ** 2 - 13 ** 2));
  return { near: false, angle: between(r, -2.1, 2.1), out };
}
