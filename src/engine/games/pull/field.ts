import { PLACE_NAMES } from '../../../shared';
import { CANYON, toField, toWorld } from '../../canyon/land';
import { groundHeight } from '../../sim/land';

/**
 * Where the tug of war is held, and how everybody lines up for it. The simulation, the cameras and the drawing all work
 * it out from the number of people, so nothing of it has to be sent. No three.js in here.
 *
 * Places are given as in canyon/land.ts: `along`, metres to the east of the middle of the canyon, and `across`, metres to
 * the south. Side 0 stands on the nose of rock in the west and pulls that way, side 1 on the one in the east.
 */

export type SideId = 0 | 1;
export const SIDES = [
  { name: 'Orange', color: '#ff7a1a', dark: '#c4500a' },
  { name: 'Blue', color: '#1f6bff', dark: '#123f9e' },
] as const;
/** -1 for the side in the west, 1 for the one in the east. */
export const out = (side: SideId) => (side ? 1 : -1);

/** `y` is the ground that both sides stand on, and `half` is from the middle of the canyon to the edge. */
export const FIELD = { x: CANYON.x, y: CANYON.top, z: CANYON.z, half: CANYON.half, name: PLACE_NAMES.canyon };
export const inWorld = toWorld, onField = toField;
/** The way that a side looks, which is at the other one. */
export const facing = (side: SideId) => -out(side) * (Math.PI / 2);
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
/** From the edge to the first of them. */
const CLEAR = 1.5;
/** A side has lost the round once this share of the rows it began with has gone over the edge. With the last round it is everybody. */
const COSTS = 0.3;

export interface Lineup {
  lanes: number;
  /** Metres to either side that all the strands together take up. */
  wide: number;
  /** From the middle to the first person of each side, and from there to the last. */
  front: number;
  deep: number;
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
  const front = FIELD.half + CLEAR;
  const across = (lane: number) => (lane - (lanes - 1) / 2) * LANE;
  // From the middle outwards, so that a last row that isn't full looks as if it was meant that way.
  const order = Array.from({ length: lanes }, (_, i) => i).sort((a, b) => Math.abs(across(a)) - Math.abs(across(b)) || a - b);
  return {
    lanes, wide: ((lanes - 1) / 2) * LANE + 2.6, front, deep, frays: lanes === 1 ? front : FIELD.half * 0.3, across,
    slot(i) {
      const lane = order[i % lanes], k = Math.floor(i / lanes);
      return { lane, k, along: front + k * step, across: across(lane) + (k % 2 ? 1 : -1) * BESIDE };
    },
  };
}

/** Where a strand is on its way from the big rope to the first of its people: how far across, so many metres from the flag. */
export function strandAt({ lanes, across, front, frays }: Lineup, lane: number, far: number): number {
  if (lanes === 1 || far >= front - 0.9) return across(lane);
  const parts = frays + (front - frays) * PARTS[0], k = (far - parts) / (front - 0.9 - parts);
  // The rope is a curve, so it bulges a little between the points that it goes through.
  return across(lane) * Math.max(0, k < 0 ? ((far - frays) / (parts - frays)) * PARTS[1] : PARTS[1] + k * (1 - PARTS[1]) + 0.032 * Math.sin(k * Math.PI));
}
/** A point that all the strands go through on that way: how much of it they have behind them, along and across. */
export const PARTS = [0.35, 0.42] as const;

/** How far the flag has to come for a side to win, with this many people on the larger one. The front rows of the others hang over the edge by then, or have gone. */
export function needOf({ lanes, slot }: Lineup, people: number): number {
  const rows = Math.max(1, Math.round(Math.ceil(people / lanes) * COSTS));
  return slot((rows - 1) * lanes).along - FIELD.half + 0.1;
}
/** How far the winners run off with the rope after that, when the other side began the round with this many people. After the last round only its last row is still standing, right at the edge. */
export function haulOf({ lanes, slot }: Lineup, people: number, need: number, last: boolean): number {
  return last ? Math.max(0.6, slot((Math.ceil(people / lanes) - 1) * lanes).along - need - FIELD.half - 0.3) : 0.9;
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
  /** How far the flag has to come this round. */
  need: number;
  /** Where the flag was at a time, in metres to the east, and how fast it moved. `sway` is not in it. */
  rope: { along: number; speed: number; at: number };
  /** While a side is being dragged to the edge and over it, and afterwards. `haul` is how far the winners run. */
  drag: { loser: SideId; at: number; takes: number; from: number; haul: number } | null;
  /** The strongest of each side so far. */
  best: [number, number];
}

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Where the flag is while the winners run off with the rope. */
export const hauled = (drag: NonNullable<PullFacts['drag']>, time: number) => drag.from - out(drag.loser) * drag.haul * smooth((time - drag.at) / drag.takes);
