import { BAY, DEEP_END } from '../../models/catalogue';
import { WALK } from '../../models/world/paintWorks';
import { seatsAt } from '../arena/colosseum';
import { ISLAND } from '../arena/island';
import { ringSeats } from '../games/bulls/ring';
import { rowsOf, TIERS } from '../games/chairs/venue';
import { cheeseStands } from '../games/cheese/stands';
import { KITCHEN, LOW, POT, SLICE } from '../games/cookoff/kitchen';
import { ducklings, seatsIn, SIDES, STANDS as BLOCKS } from '../games/gauntlet/fortress';
import { PARK, TEAMS } from '../games/paintball/field';
import { STAND } from '../games/triathlon/course';
import { inWorld } from '../games/gauntlet/course';
import { stadiumSeats } from '../run/stadium';
import { POOL } from '../skate/pool';
import type { Character } from './character';
import { isAway, isTester } from './character';
import { pewSeats } from './crowField';
import { CROWN, ROWS, STANDS as TERRACES } from './crown';
import type { EventDef, OpenEvent } from './events';
import { isOpen, STRETCHES } from './places/splatter';
import { makeRng } from './rng';
import { arcSeats, rowSeats, type Seat } from './seats';

/**
 * Who sits in the stands of an event: players who have a character but have said nothing in chat for a while. Nobody in them
 * is made up. Seats are few, so when there are more of those players than seats, lots are drawn for each event, and when there
 * are fewer, the rest stays empty. To the town they are still asleep at home. No three.js in here.
 */

/** Seats at one event, over all of its stands. */
export const SEATS = 100;
/** Seconds that they stay after the end, while the cameras are still there. */
const LINGERS = 20;
/** Metres between neighbours. */
const ELBOWS = 1.05;
/** So many sit together before the next stand gets any. */
const TOGETHER = 8;

export type Hall = 'colosseum' | 'stadium' | 'whalebay' | 'bullring' | 'gramophone' | 'crown' | 'paintworks' | 'cheese' | 'kitchen' | 'deepend' | 'cathedral' | 'fortress';

/** Someone's seat, and in which stand of which building it is. */
export interface Stall extends Seat { hall: Hall; stand: number }

/** Every place to sit, by stand. The stand that the cameras see most comes first. */
const HALLS: Record<Hall, () => Seat[][]> = {
  colosseum: () => seatsAt(ISLAND.x, ISLAND.z),
  stadium: () => { const { west, lower } = stadiumSeats(); return [west, lower]; },
  whalebay: () => [rowSeats({ x: STAND.x, z: STAND.z, yaw: -Math.PI / 2, wide: STAND.wide - 0.6, y: STAND.y, rows: STAND.rows, rise: STAND.rise, deep: STAND.deep })],
  bullring: ringSeats,
  // Players who are out sit in all the rows in front of the last one.
  gramophone: () => [rowsOf(TIERS.rows - 1, TIERS.rows)],
  crown: () => TERRACES.map(({ from, to }) => arcSeats({ x: CROWN.x, z: CROWN.z, r: ROWS.r + 0.45, y: CROWN.y + ROWS.y, rows: ROWS.rows, rise: ROWS.rise, deep: ROWS.deep, from, to, apart: 0.8 })),
  // On the walkway round the field, a stretch of it for each team.
  paintworks: () => TEAMS.map((_, team) => {
    const each = STRETCHES / TEAMS.length, step = (Math.PI * 2) / STRETCHES;
    return Array.from({ length: each }, (_, i) => team * each + i).filter((i) => !isOpen((i + 0.5) * step))
      .flatMap((i) => arcSeats({ x: PARK.x, z: PARK.z, r: WALK.out - WALK.first, y: WALK.y + 0.12, rows: WALK.rows, rise: WALK.rise, deep: WALK.deep, from: i * step, to: (i + 1) * step }));
  }),
  cheese: () => cheeseStands().map((s) => s.seats),
  // From the way in round to the other side of it.
  kitchen: () => {
    const from = (LOW + 0.5) * SLICE + 0.03, long = (Math.PI * 2 - from * 2) / 4;
    return [0, 1, 2, 3].map((i) => arcSeats({ x: KITCHEN.x, z: KITCHEN.z, ...POT.stands, r: POT.stands.r + 0.55, from: from + long * i, to: from + long * (i + 1), apart: 0.82 }));
  },
  deepend: () => {
    const { stands, pieces } = DEEP_END, arc = (Math.PI * 2) / BAY.count, a = pieces.indexOf('stand'), b = pieces.lastIndexOf('stand');
    return [[a, a + 2], [a + 3, a + 4], [a + 5, a + 6], [b - 2, b]].map(([from, to]) => arcSeats({ x: POOL.x, z: POOL.z, ...stands, r: stands.r + 0.62, from: (from - 0.47) * arc, to: (to + 0.47) * arc, apart: 0.8 }));
  },
  cathedral: () => [pewSeats(-1), pewSeats(1)],
  // The last ones sit in the pedal boats.
  fortress: () => SIDES.map((side) => [...BLOCKS.filter((b) => b.side === side).flatMap(seatsIn), ...ducklings().filter((d) => (d.x - inWorld(0, 0).x) * side > 0)]),
};

/** Where each event has its stands. The others have none: hide and seek, for one, is played all over town. */
const AT: Partial<Record<string, readonly Hall[]>> = {
  melee: ['colosseum'], duels: ['colosseum'], race: ['stadium'], triathlon: ['stadium', 'whalebay'], bulls: ['bullring'], chairs: ['gramophone'], ice: ['crown'],
  paintball: ['paintworks'], cheese: ['cheese'], cookoff: ['kitchen'], skate: ['deepend'], statues: ['cathedral'], gauntlet: ['fortress'],
};

/** The best seats of a stand, the very best first: together in the middle of the front, downstairs, with room for everybody's elbows. */
function bestOf(seats: readonly Seat[], enough: number): Seat[] {
  const front = seats.filter((s) => !s.row && Math.abs(s.y - seats[0].y) < 1), middle = front[Math.floor(front.length / 2)], from = (s: Seat) => Math.hypot(s.x - middle.x, (s.y - middle.y) * 2, s.z - middle.z);
  const out: Seat[] = [];
  for (const s of [...seats].sort((a, b) => from(a) - from(b))) {
    if (out.length === enough) break;
    if (out.every((o) => Math.abs(o.y - s.y) > 0.2 || Math.hypot(o.x - s.x, o.z - s.z) >= ELBOWS)) out.push(s);
  }
  return out;
}

const plans = new Map<string, Stall[]>();
/** The seats at an event, in the order that they are taken. */
export function stallsAt(event: string): readonly Stall[] {
  let plan = plans.get(event);
  if (plan) return plan;
  plan = [];
  const stands = (AT[event] ?? []).flatMap((hall) => HALLS[hall]().map((seats, stand) => bestOf(seats, SEATS).map((s): Stall => ({ ...s, hall, stand }))));
  for (let i = 0; plan.length < SEATS && stands.some((s) => s.length > i); i += TOGETHER) for (const s of stands) plan.push(...s.slice(i, i + TOGETHER));
  plan.length = Math.min(plan.length, SEATS);
  plans.set(event, plan);
  return plan;
}

/** Has a character, but nobody at the keyboard, and is home by now. Test players don't come. */
const isIdle = (c: Character) => c.userId !== null && c.asleep && c.activity === 'home' && c.phase === 'doing' && !isTester(c);

export class Stands {
  private event: OpenEvent | null = null;
  private seats = new Map<number, Stall>();
  private emptyAt = 0;

  constructor(private characters: readonly Character[]) {}

  /** They come as soon as people can enter. */
  step(open: OpenEvent | null, time: number) {
    if (open) {
      if (open !== this.event) this.seat((this.event = open));
      this.emptyAt = time + LINGERS;
    } else if (this.event && time > this.emptyAt) {
      this.event = null;
      this.seats.clear();
    }
  }

  private seat({ def, start }: OpenEvent) {
    this.seats.clear();
    const stalls = stallsAt(def.id);
    if (!stalls.length) return;
    // Not the town's own dice, so that nothing else in it depends on who sleeps.
    const r = makeRng(Math.round(start * 10) + 1);
    this.characters.filter(isIdle).map((c) => ({ c, lot: r() })).sort((a, b) => a.lot - b.lot).slice(0, stalls.length).forEach(({ c }, i) => this.seats.set(c.id, stalls[i]));
  }

  /** Their seat, if they are in the stands. */
  of(c: Character): Stall | null { return this.seats.size && c.asleep && !isAway(c) ? this.seats.get(c.id) ?? null : null; }

  /** Back in town as soon as their player says something. */
  leave(c: Character) { this.seats.delete(c.id); }

  /** Reads on from "is". */
  describe() { return `watching the ${this.event ? nameOf(this.event.def) : 'event'} from the stands`; }
}

const nameOf = (def: EventDef) => (def.kind !== 'contest' && def.prize) || def.name.replace(/^The /, '').toLowerCase();
