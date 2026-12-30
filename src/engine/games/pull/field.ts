import { PLACE_NAMES } from '../../../shared';
import { groundHeight } from '../../sim/land';
import { CHASM, PIT, PIT_TURN, pitToWorld, worldToPit } from '../../sim/titansPit';

/**
 * Where the tug of war is held, and how everybody lines up for it. The simulation, the cameras and the drawing all work
 * it out from the number of people, so nothing of it has to be sent. No three.js in here.
 *
 * Places are given as in sim/titansPit.ts: `along`, metres to the south of the middle of the chasm, and `across`, metres to
 * the west of it. Side 0 stands in the north and pulls that way, side 1 in the south, each with its own titan behind it.
 */

export type SideId = 0 | 1;
export const SIDES = [
  { name: 'Orange', color: '#ff7a1a', dark: '#c4500a' },
  { name: 'Blue', color: '#1f6bff', dark: '#123f9e' },
] as const;
/** -1 for the side in the north, 1 for the one in the south. */
export const out = (side: SideId) => (side ? 1 : -1);

export const FIELD = { x: PIT.x, z: PIT.z, name: PLACE_NAMES.pit };
export const inWorld = pitToWorld, onField = worldToPit;
/** The way that a side looks, which is at the other one. */
export const facing = (side: SideId) => -out(side) * (Math.PI / 2) + PIT_TURN;
export const standsAt = (x: number, z: number) => groundHeight(x, z) + 0.05;

/** Seconds from one heave to the next. The animations keep the same time, and the two sides take turns. */
export const BEAT = 1.6;
/** Seconds that both sides stand with the rope tight, before anybody pulls. */
export const READY = 3.6;
/** The height that the rope is held at. */
export const ROPE_Y = 0.92;
/** How far from a strand people stand, on either side of it. */
export const BESIDE = 0.34;
/** Between two strands. */
const LANE = 2.1;
const MOST_LANES = 15;
/** Between one person and the next along a strand. They stand on it left and right by turns. */
const STEP = 0.47;
/** People never stand farther back than this from the first of them. Beyond a thousand people they get closer together instead. */
const DEEPEST = 14.5;
/** From the edge of the chasm to the first of them. */
const CLEAR = 2.6;
/** The share of a side's rows that goes over the edge with a lost round. With the last round it is everybody. */
const COSTS = 0.35;

export interface Lineup {
  lanes: number;
  /** Metres to either side that all the strands together take up. */
  wide: number;
  /** From the middle to the first person of each side, and from there to the last. */
  front: number;
  deep: number;
  /** How far the flag has to come for a side to win: the others have their toes over the edge then. */
  need: number;
  /** Where the one big rope has frayed, and where its strands begin to run straight. */
  frays: number;
  /** The middle of a strand. */
  across(lane: number): number;
  /** Everybody's place, by their number in the side. */
  slot(i: number): { lane: number; k: number; along: number; across: number };
}

/** `most` is the number of people in the larger side. */
export function lineup(most: number): Lineup {
  const lanes = Math.min(MOST_LANES, Math.max(1, Math.round(Math.sqrt(most / 2) - 1)));
  const rows = Math.ceil(most / lanes), step = Math.min(STEP, DEEPEST / rows), deep = (rows - 1) * step;
  const front = CHASM.half + CLEAR, need = CLEAR - 0.1;
  const across = (lane: number) => (lane - (lanes - 1) / 2) * LANE;
  // From the middle outwards, so that a last row that isn't full looks as if it was meant that way.
  const order = Array.from({ length: lanes }, (_, i) => i).sort((a, b) => Math.abs(across(a)) - Math.abs(across(b)) || a - b);
  return {
    lanes, wide: ((lanes - 1) / 2) * LANE + 2.6, front, deep, need, frays: lanes === 1 ? front : CHASM.half * 0.3, across,
    slot(i) {
      const lane = order[i % lanes], k = Math.floor(i / lanes);
      return { lane, k, along: front + k * step, across: across(lane) + (k % 2 ? 1 : -1) * BESIDE };
    },
  };
}

/** How far the winners run off with the rope, when the other side has this many people left. After the last round only its last row is still standing, right at the edge. */
export function haulOf({ lanes, front, need, slot }: Lineup, people: number, last: boolean): number {
  const rows = Math.ceil(people / lanes), over = Math.max(1, Math.round(rows * COSTS)) - 1;
  const row = (k: number) => slot(k * lanes).along - need - CHASM.half;
  return Math.max(front - need - CHASM.half + 0.5, last ? row(rows - 1) - 0.3 : row(over) + 0.2);
}

/** On top of where the rope is, it goes to and fro with every heave. `since` is when the round began. */
export const sway = (time: number, since: number) => 0.13 * Math.min(1, (time - since) / 2) * Math.cos(((time - 0.1) / BEAT) * Math.PI * 2);

/** What the cameras, the drawing and the sound need to know. */
export interface PullFacts {
  /** How many people were in the larger side at the start, for `lineup`, and how many are left in each of them. */
  most: number;
  sides: [number, number];
  /** 1, 2 or 3. */
  round: number;
  wins: [number, number];
  /** Where the flag was at a time, in metres to the south, and how fast it moved. `sway` is not in it. */
  rope: { along: number; speed: number; at: number };
  /** While a side is being dragged to the edge and over it, and afterwards. `haul` is how far the winners run. */
  drag: { loser: SideId; at: number; takes: number; from: number; haul: number } | null;
  /** The strongest of each side so far. */
  best: [number, number];
}

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Where the flag is while the winners run off with the rope. */
export const hauled = (drag: NonNullable<PullFacts['drag']>, time: number) => drag.from - out(drag.loser) * drag.haul * smooth((time - drag.at) / drag.takes);
