import type { Clip, Vec3 } from '../shared';
import type { Person, TownStatus } from './feed';
import type { Moment } from './sim/sim';

/** Everything there is to hear, as the main camera sees it. Made once a frame, for src/audio. */
export interface Scene {
  /** Game time in seconds. */
  time: number;
  /** 0 by day, 1 at night. */
  night: number;
  /** Where the main camera is, and which way is right in its picture. */
  eye: Vec3;
  right: { x: number; z: number };
  shot: { number: number; kind: string; subjects: readonly number[] };
  people: readonly Person[];
  status: TownStatus;
  /** What happened since the last frame. */
  moments: readonly Moment[];
  /** What someone's body is doing, and how many seconds into it they are. Null if they aren't drawn. */
  clipOf(id: number): { clip: Clip; time: number } | null;
  /** Fireworks launched since the last frame. */
  rockets: readonly Rocket[];
  /** Everything with an engine, and how fast it goes in metres per second. */
  vehicles: readonly { kind: 'bus' | 'car'; x: number; z: number; speed: number }[];
}

export interface Rocket extends Vec3 { /** Game times that it goes up and bursts. */ at: number; burstsAt: number }
