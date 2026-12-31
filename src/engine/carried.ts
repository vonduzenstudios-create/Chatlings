import type { Vec3 } from '../shared';
import { seatedOnBus } from './coach/buses';
import type { Trip } from './coach/trips';
import type { Character } from './sim/character';
import { seatedOn, type LineId as RideLine } from './sim/riders';

/**
 * Who sits or stands in something that goes by the time alone: a train, a sky ray, a bus or a cable car. Everybody else glides from one
 * place that the town reports to the next, a moment late, which would shake passengers about in a seat that is always on time.
 * So every page works out from the seat where they are, as it does for the rides at Whirligig Pier.
 */
export type Carried =
  | { by: RideLine; train: number; seat: number }
  | { by: 'bus'; bus: number; seat: number };

/** Null for whoever walks, and for whoever is out of sight inside. */
export function carriedOf({ arena, game, ride }: Character): Carried | null {
  if (arena) return null;
  if (game) {
    const { bus } = game;
    if (bus?.phase === 'aboard' && bus.seat >= 0) return { by: 'bus', bus: bus.bus, seat: bus.seat };
    return null;
  }
  return ride?.phase === 'aboard' && ride.seat >= 0 ? { by: ride.line, train: ride.train, seat: ride.seat } : null;
}

export function carriedAt(c: Carried, time: number, trip: Trip | null): Vec3 & { yaw: number } {
  switch (c.by) {
    case 'bus': return seatedOnBus(trip, c.bus, c.seat, time);
    default: return seatedOn(c.by, c.train, c.seat, time);
  }
}
