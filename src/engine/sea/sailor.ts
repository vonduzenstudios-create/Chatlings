import type { ItemId, Vec3 } from '../../shared';
import type { Shot } from '../arena/fighter';
import type { Pose } from '../feed';
import type { Character } from '../sim/character';
import type { Motion, ShipStatus } from './ships';

/** What somebody on a voyage is up to. */
export type Task =
  /** Over the jetty and the gangplank to their place on deck, or down to the others below. */
  | 'boarding' | 'aboard' | 'below'
  /** Overseas: to the market with their pack, selling it there, and back to the ship. */
  | 'landing' | 'selling' | 'returning'
  /** On new land, with their group: explore/expedition.ts says where. */
  | 'exploring'
  /** Back home, off the ship. */
  | 'leaving'
  /** Their ship went down: in the water, and then on the beach at home. */
  | 'swimming' | 'washed-up' | 'getting-up';

/** Somebody on a voyage. While this exists it decides where they are; their life in town waits for them. */
export interface Sailor {
  c: Character;
  ship: Ship;
  task: Task;
  /** When they began this. It may still be to come, for whoever has to wait for their turn. */
  since: number;
  /** Whether `x`, `y` and `z` are measured from the ship, rather than in the world. */
  aboard: boolean;
  x: number; y: number; z: number; yaw: number;
  /** Metres per second right now. */
  speed: number;
  /** Where they still have to walk, first over land and then on deck, or the other way round. */
  way: { p: Vec3; aboard: boolean }[];
  /** Their place on deck, by number, or -1 for those below. */
  post: number;
  pose: Pose;
  visible: boolean;
  /** 0 to 1 in a fight, for the bar over their head. */
  health: number | null;
  held?: ItemId | null;
  shot: Shot | null;
  /** The arm of the kraken that has got hold of them. */
  heldBy: number | null;
}

export type Stage =
  /** In its berth at home, with nobody aboard, and then while people gather and climb aboard. */
  | 'moored' | 'calling' | 'boarding'
  /** Everybody is aboard, and it waits until the harbour is clear. */
  | 'ready' | 'leaving' | 'crossing' | 'trading' | 'ready-home' | 'leaving-far' | 'returning' | 'unloading'
  /** New from the yard. */
  | 'launching' | 'maiden'
  /** With explorers: past the edge of the map, far out, in sight of a new coast, at anchor there, and away again. */
  | 'venturing' | 'open-sea' | 'nearing' | 'anchored' | 'departing'
  | 'sinking';

export interface Ship extends ShipStatus {
  stage: Stage;
  since: number;
  crew: Sailor[];
  /** Out to find new land, rather than to sell something. */
  explores: boolean;
  captain: Character | null;
  /** How far along the way out trouble waits for it, or null on a quiet trip. */
  trouble: number | null;
  /** What came of it: the crew is paid better after a fight. */
  fought: boolean;
  /** Too old: it leaves for good on its next trip, with nobody aboard. */
  retires: boolean;
  /** What it was told last, so that pages hear of it at once. */
  motion: Motion;
}
