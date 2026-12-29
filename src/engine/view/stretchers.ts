import type { Field, PlaceOptions } from '../../shared';
import type { Person } from '../feed';
import { CANVAS, HOLD, LIFT, type StretcherStatus } from '../heal/clinic';

/** Draws the stretchers of the medics: wherever two of them hold one, and beside them when it stands on the ground. */
export class Stretchers {
  private shown = new Map<number, { handle: number; y: number }>();
  private last = 0;

  constructor(private field: Field) {}

  update(time: number, stretchers: readonly StretcherStatus[], people: readonly Person[]) {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    for (const [id, { handle }] of this.shown) if (!stretchers.some((s) => s.id === id)) {
      this.field.remove(handle);
      this.shown.delete(id);
    }
    for (const s of stretchers) {
      const at = placeOf(s, time, people);
      if (!at) continue;
      const shown = this.shown.get(s.id);
      if (!shown) this.shown.set(s.id, { handle: this.field.add('stretcher', at), y: at.y });
      else {
        // They put it down, rather than let go of it.
        shown.y = Math.max(at.y, shown.y - dt * DOWN);
        this.field.move(shown.handle, { ...at, y: shown.y });
      }
    }
  }
}

/** Metres per second. */
const DOWN = 1.6;
/** How far up it goes from the ground to their hands. */
const RISE = CANVAS.high - CANVAS.low;

function placeOf({ ids, at, liftsAt }: StretcherStatus, time: number, people: readonly Person[]): PlaceOptions | null {
  if (at) {
    const u = liftsAt === null ? 0 : Math.min(1, Math.max(0, (time - liftsAt) / LIFT));
    return { ...at, y: at.y + RISE * u * u * (3 - 2 * u) };
  }
  const [a, b] = ids.map((id) => people[id]);
  if (!a || !b) return null;
  const dx = a.x - b.x, dz = a.z - b.z, long = Math.hypot(dx, dz) || 1;
  // Uphill and up a step it slants a little. What matters is that it ends in the hands of both.
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + RISE, z: (a.z + b.z) / 2, yaw: Math.atan2(dx, dz), scale: Math.min(1.08, Math.max(0.95, long / HOLD)) };
}
