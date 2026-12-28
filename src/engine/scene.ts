import type { AnimalClip, AnimalKind, Clip, Vec3 } from '../shared';
import type { Person, TownStatus } from './feed';
import type { Season, Weather } from './sim/climate';
import type { Moment } from './sim/sim';
import type { TreePlan } from './sim/woodland';

/** The weather as it is shown: calmer than the town's own while a battle is on. All numbers run from 0 to 1. */
export interface Climate extends Weather {
  season: Season;
  /** 0 to 4. Whole numbers are the first morning of spring, summer, fall and winter. */
  year: number;
  /** Snow lying on the ground. `snow` is how hard it falls. */
  snowCover: number;
  /** Wet ground. It outlasts the rain by a few minutes. */
  wetness: number;
  /** Game times of the lightning since the last frame. */
  lightning: readonly number[];
}

/** Everything there is to hear, as the main camera sees it. Made once a frame, for src/audio. */
export interface Scene {
  /** Game time in seconds. */
  time: number;
  /** 0 by day, 1 at night. */
  night: number;
  climate: Climate;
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
  animals: readonly { kind: AnimalKind; clip: AnimalClip; x: number; y: number; z: number }[];
  /** Everything that can be cut down. `status.felled` says which of them are falling or gone. */
  trees: readonly TreePlan[];
  /** Fireworks launched since the last frame. */
  rockets: readonly Rocket[];
  /** Everything with an engine, and how fast it goes in metres per second. */
  vehicles: readonly { kind: 'bus' | 'car'; x: number; z: number; speed: number }[];
}

export interface Rocket extends Vec3 { /** Game times that it goes up and bursts. */ at: number; burstsAt: number }
