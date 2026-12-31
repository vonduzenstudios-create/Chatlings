import type { Clip } from '../../shared';
import type { Hall, Stall } from '../sim/stands';

/**
 * What the people in the stands of the event venues do: they sit and look, and jump up when something happens. Who they are and
 * where they sit is up to sim/stands.ts, and `Stage` draws them like everybody else. The view of each event says how exciting it is.
 */

/** Metres that they sit behind the place where they stand up, on the edge of the next row, and how high a seat is for the clip. */
const BACK = 0.5, SEAT = 0.45;
/** Seconds for getting up or sitting down, and how long they keep to one way of cheering. */
const GETS_UP = 0.35, KEEPS = 3.2;
const JOY: readonly Clip[] = ['cheer', 'cheer', 'egg-on', 'cheer', 'wave'];

interface Mood { now: number; wanted: number; still: boolean }
interface Watcher { joy: boolean; up: number }

/** Where somebody in the stands is just now, and what they are doing. */
export interface Watching { x: number; y: number; z: number; yaw: number; clip: Clip; still: boolean }

export class Audience {
  private moods = new Map<string, Mood>();
  private watchers = new Map<number, Watcher>();
  private dt = 0;

  private moodOf(hall: Hall, stand?: number): Mood {
    const key = stand === undefined ? hall : `${hall} ${stand}`;
    let m = this.moods.get(key);
    if (!m) this.moods.set(key, (m = { now: 0, wanted: 0, still: false }));
    return m;
  }

  /** How excited they are: 0 sits and looks, 1 goes wild. It gets there within a second or so. For all of a building, or for one of its stands. */
  cheer(hall: Hall, mood: number, stand?: number) { this.moodOf(hall, stand).wanted = Math.min(1, Math.max(0, mood)); }

  /** Stops them dead in the middle of whatever they are doing, for as long as this is true. */
  freeze(hall: Hall, still: boolean) { this.moodOf(hall).still = still; }

  update(dt: number) {
    this.dt = dt;
    // Quick to jump up, slow to settle.
    for (const m of this.moods.values()) if (!m.still) m.now += (m.wanted - m.now) * (1 - Math.exp(-dt / (m.wanted > m.now ? 0.35 : 1.6)));
  }

  /** Once a frame for everybody in a stand. */
  watch(id: number, { hall, stand, x, y, z, yaw, step }: Stall, time: number): Watching {
    const mood = this.moods.get(`${hall} ${stand}`) ?? this.moodOf(hall), { still } = this.moodOf(hall);
    let w = this.watchers.get(id);
    if (!w) this.watchers.set(id, (w = { joy: false, up: 0 }));
    if (!still) {
      // Some are hard to please.
      w.joy = mood.now * 1.12 - 0.06 > 0.06 + own(id) * 0.88 - (w.joy ? 0.08 : 0);
      w.up = Math.min(1, Math.max(0, w.up + ((w.joy ? this.dt : -this.dt) / GETS_UP)));
    }
    const clip = w.joy ? JOY[(Math.floor(time / KEEPS + own(id)) * 7 + id) % JOY.length] : step ? 'sit' : 'idle';
    const down = step ? 1 - w.up : 0;
    return { x: x - Math.sin(yaw) * BACK * down, y: y + ((step ?? 0) - SEAT) * down, z: z - Math.cos(yaw) * BACK * down, yaw, clip, still };
  }

  leave(id: number) { this.watchers.delete(id); }
}

/** A number of their own from 0 to 1. */
const own = (id: number) => (id * 0.61803) % 1;
