import type { TickerLine } from '../shared';
import type { Person, TownStatus } from './feed';
import type { Moment } from './sim/sim';

/** What the town program and the stream page say to each other over a WebSocket. */

/** From the town, as JSON. Positions travel separately, as compact binary. */
export type TownMessage =
  /** First thing sent. `run` differs every time the town program starts. `rate` is game seconds per real second. */
  | { type: 'hello'; run: string; rate: number; time: number }
  /** The town goes faster or slower from now on. */
  | { type: 'rate'; rate: number }
  /** Somebody wants the stream page to load again. */
  | { type: 'reload' }
  /** Everyone who is new or has changed in some way other than moving. */
  | { type: 'people'; people: Person[] }
  | { type: 'status'; status: TownStatus }
  | { type: 'moments'; moments: Moment[] }
  | { type: 'line'; line: TickerLine };

export type PageMessage =
  | { type: 'want-line' }
  | { type: 'on-screen'; main: number[]; alt: number[] };

export interface Place { id: number; x: number; y: number; z: number; yaw: number; speed: number }

const FIELDS = 6;

export function packPlaces(time: number, places: Place[]): ArrayBuffer {
  const out = new ArrayBuffer(8 + places.length * FIELDS * 4);
  new DataView(out).setFloat64(0, time, true);
  const f = new Float32Array(out, 8);
  places.forEach((p, i) => f.set([p.id, p.x, p.y, p.z, p.yaw, p.speed], i * FIELDS));
  return out;
}

/** When it was in the town, in its own seconds. */
export const timeOfPlaces = (data: ArrayBuffer) => new DataView(data).getFloat64(0, true);

export function unpackPlaces(data: ArrayBuffer): { time: number; places: Place[] } {
  const f = new Float32Array(data, 8);
  const places: Place[] = [];
  for (let i = 0; i < f.length; i += FIELDS) places.push({ id: f[i], x: f[i + 1], y: f[i + 2], z: f[i + 3], yaw: f[i + 4], speed: f[i + 5] });
  return { time: timeOfPlaces(data), places };
}
