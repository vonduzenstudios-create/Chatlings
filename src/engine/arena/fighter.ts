import type { ItemId, Vec3 } from '../../shared';
import type { Fists, FistPose, Move } from '../fight/moves';
import type { Character } from '../sim/character';
import type { Arm } from '../sim/smithing';
import type { Aim, Missile, SupplyKind } from './weapons';

/**
 * `coming` and `waiting` are in the town square, before the airship is there. The rest is up in the air and on the island.
 * Whoever is `down` lies there and comes apart, and is then `gone` until the battle is over. The winner is the only one to go home by balloon.
 */
export type Stage = 'coming' | 'waiting' | 'rising' | 'dropping' | 'fighting' | 'down' | 'gone' | 'leaving' | 'returning';
/**
 * What a fighter is up to. `flee` is from the storm, `escape` from somebody.
 * Someone with a bow hunts from a distance, and someone in hiding may be getting their breath back.
 */
/** `called` is on the way to the next duel of a cup. */
export type Mode = 'called' | 'roam' | 'arm' | 'hunt' | 'hide' | 'flee' | 'escape';
export type FighterPose =
  /** On a rope of the airship, under a parachute, and under a bunch of balloons. */
  | 'hoist' | 'glide' | 'balloon'
  /** On a beam of light, as newborns and latecomers to games in town. */
  | 'float'
  | FistPose
  | 'stand' | 'walk' | 'run' | 'guard' | 'swing' | 'down' | 'hide' | 'cheer'
  | 'shoot' | 'cast' | 'throw' | 'dodge' | 'panic' | 'floored' | 'get-up'
  /** Bent over a crate, getting it open. */
  | 'unpack';

/** Something in the air, or that was a moment ago. */
export interface Shot {
  missile: Missile | 'paint';
  /** Game times that it leaves the hand and comes down. */
  at: number;
  lands: number;
  /** Where it comes down, and who it hits there, if anyone. */
  x: number; y: number; z: number;
  hits: number | null;
}

/** Someone who is away in the arena. While this exists it owns where they are; their life in town waits for them. */
export interface Fighter {
  c: Character;
  stage: Stage;
  /** When this stage began, and how long after the others this one starts. */
  since: number;
  delay: number;
  visible: boolean;
  pose: FighterPose;
  /** Metres per second right now. */
  speed: number;
  health: number;
  weapon: ItemId | null;
  /** The smith who made it, if it came from the forge. */
  maker: Arm['maker'];
  /** A good day or a bad one. Bold people hit a little harder, which makes up for the trouble they run into. */
  form: number;
  /** How good they are at this battle, from 0 to 1: see `knack` in sim/skills.ts. */
  knack: number;
  /** Likely to hide until the crowd thins out. */
  shy: boolean;
  /** Runs at people from further away. */
  sight: number;
  /** With less health than this they try to get away. 0 for those who never would. */
  nerve: number;
  mode: Mode;
  goal: { x: number; z: number };
  supply: Supply | null;
  foe: Fighter | null;
  attackers: number;
  thinkAt: number;
  /** Can't do anything else until then: mid-swing, or reeling from a blow. */
  busyUntil: number;
  strikeAt: number;
  /** How they fight with bare hands, and the blow under way. Null when it is a swing of their weapon. */
  fists: Fists;
  move: Move | null;
  /** Which part of the blow is next, when it began, and whether it gets through. Null until the other one sees it coming. */
  part: number;
  startedAt: number;
  hits: boolean | null;
  /** When the blow under way connects, or 0. */
  landsAt: number;
  /** When the arrow on the string leaves it, or 0. */
  leavesAt: number;
  aim: Aim | null;
  /** The last thing they shot or threw. */
  shot: Shot | null;
  /** Is there nothing between them and whoever they want to shoot? */
  clear: boolean;
  hitBy: Fighter | null;
  hitAt: number;
  /** Which hit from afar they have already made up their mind about. */
  answered: number;
  /** How long someone running for their life keeps up the sprint, and when they could do it again. */
  windedAt: number;
  restedAt: number;
  /** How far they go after this foe, and for how long. */
  leash: number;
  chaseUntil: number;
  /** Someone they have had enough of for now. */
  bored: Fighter | null;
  boredUntil: number;
  /** Jumped out of a hiding place: until then their next blow comes as a surprise. */
  surpriseUntil: number;
  /** Where they were a moment ago, and which way they turn aside because they are still there. */
  triedAt: number; triedX: number; triedZ: number; aside: number;
  /** Lying on the ground, where nobody hits them, until then. */
  upAt: number;
  /** Still rolling or being thrown: metres per second, until `slideUntil`. */
  slideX: number; slideZ: number;
  slideUntil: number;
  /** Seconds spent hidden with somebody close by. Good practice. */
  lurked: number;
  /** Seconds spent running away, or after somebody who does. Good practice as well. */
  raced: number;
  knockouts: number;
  armed: boolean;
  cell: number;
  /** Which way they faced in the town. */
  faced: number;
  /** Where they stood before they went up, or where they jumped out. */
  from: Vec3;
  /** Where they come down. */
  to: { x: number; z: number };
  /** They came to the square for this, and so that is where they get their life back. */
  walked: boolean;
}

export const inTown = (f: Fighter) => f.stage === 'coming' || f.stage === 'waiting';

export interface Supply { id: number; kind: SupplyKind; x: number; z: number; yaw: number; /** Crates come down on a parachute until then. */ landsAt: number; weapons: Arm[]; /** Who is getting a crate open, and how many seconds of that it has had. */ opener: Fighter | null; worked: number }

/** Near enough to a supply to take something from it. */
export const AT_HAND = 1.5;
/** The crate that somebody is getting open right now, if any. */
export const opening = (f: Fighter): Supply | null => (f.stage === 'fighting' && f.mode === 'arm' && f.supply?.opener === f && f.supply.weapons.length > 0 && gap(f.supply, f.c) < AT_HAND + 0.2 ? f.supply : null);

export const HEALTH = 100;
export const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
