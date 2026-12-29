import { HALL, LABEL, LIP, LYING, needleAt, PLAYING, RECORD } from './venue';

/**
 * The floor for musical chairs, and how chairs and people are laid out on it. It is the label in the middle of the record on the
 * Grand Gramophone (venue.ts). As a game begins, the record goes up with everybody on it, and in a large crowd the label spreads out over it.
 * All of it follows from two numbers, so that the rules, the cameras and the view work it out for themselves.
 */

/** The middle of the floor, and the height that the game is played at. */
export const STAGE = { x: HALL.x, y: PLAYING, z: HALL.z };

/** How high the floor is, some seconds into a part of the game. */
export function deckAt(part: string, age: number): number {
  const t = part === 'rise' ? Math.min(1, Math.max(0, (age - TIMES.lifts) / TIMES.lifting)) : part ? 1 : 0;
  return LYING + (STAGE.y - LYING) * t * t * (3 - 2 * t);
}

/** Radius of the label in a round that needs this much room, and what it lies on further out. */
export const labelFor = (radius: number) => Math.max(LABEL, radius);
/** How far below the label's floor people stand who are this far from the middle: on the record, or on the case round it. */
export const below = (r: number, label: number) => (r < label ? 0 : r < RECORD ? LIP : LYING - 6);

/** How far from the middle the needle is in this round. It starts at the edge and gets nearer to the label every time, as on any record. */
export function needleOn(facts: ChairsFacts, entered: number): number {
  const rounds = Math.max(1, chairsFor(entered).length - 1), inner = labelFor(facts.radius[1]) + 2.6, edge = RECORD - 1.6;
  return Math.min(RECORD - 1, Math.max(inner, edge + (inner - edge) * ((Math.max(1, facts.round) - 1) / rounds)));
}
/** Where that is, in the world. */
export function needle(facts: ChairsFacts, entered: number) {
  const { x, z } = needleAt(needleOn(facts, entered));
  return { x: STAGE.x + x, y: STAGE.y, z: STAGE.z + z };
}

export interface Seat {
  /** Measured from the middle of the stage. */
  x: number; z: number;
  /** Which ring it is in, from the inside, and its angle: 0 is south, and it faces outwards. */
  ring: number;
  angle: number;
}

/** A line of people going round, one behind the other. */
export interface File { r: number; people: number; /** The ring of chairs just inside it. */ ring: number }

export interface Layout {
  seats: Seat[];
  /** Distance of each ring of chairs from the middle, and how many are in it. */
  rings: { r: number; seats: number }[];
  files: File[];
  /** Radius of the stage. */
  radius: number;
}

/** Metres from one ring to the next: a chair and two files of people. */
const PITCH = 2.4;
const FIRST = 2;
/** Room for each chair, in a few of them and in a crowd. */
const ROOMY = 1.02, TIGHT = 0.86;
/** One ring is enough for this many chairs. */
const ONE_RING = 14;
const TURN = Math.PI * 2;
/** Metres from one person to the next in a file. */
const STEP = 0.72;

const cache = new Map<string, Layout>();

export function layoutOf(chairs: number, people: number): Layout {
  const key = `${chairs}|${people}`;
  let made = cache.get(key);
  if (!made) {
    if (cache.size > 60) cache.clear();
    cache.set(key, (made = layOut(chairs, people)));
  }
  return made;
}

function layOut(chairs: number, people: number): Layout {
  const radii: number[] = [];
  if (chairs === 1) radii.push(0);
  else if (chairs <= ONE_RING) radii.push(Math.max(0.85, (chairs * ROOMY) / TURN));
  else for (let room = 0; room < chairs; room += Math.floor((radii.at(-1)! * TURN) / TIGHT)) radii.push(FIRST + PITCH * radii.length);
  const rings = share(chairs, radii).map((seats, i) => ({ r: radii[i], seats }));
  const seats = rings.flatMap(({ r, seats: n }, ring) => Array.from({ length: n }, (_, i): Seat => {
    // Every other ring is turned by half a chair, so that nobody looks at the back of a head.
    const angle = ((i + (ring % 2) / 2) / n) * TURN;
    return { x: Math.sin(angle) * r, z: Math.cos(angle) * r, ring, angle };
  }));
  // With few chairs people keep their distance, which leaves room for a proper dash.
  const few = radii.length === 1;
  const lanes = few ? [1.75, 2.35, 2.95] : [0.9, 1.5];
  const all = lanes.flatMap((away, i) => radii.map((r, ring) => ({ r: r + away, ring, order: i })));
  let used = few ? all.filter((f) => f.order === 0) : all;
  for (let order = 1; few && order < lanes.length && used.reduce((n, f) => n + (f.r * TURN) / STEP, 0) < people; order++) used = all.filter((f) => f.order <= order);
  const counts = share(people, used.map((f) => f.r));
  return { seats, rings, files: used.map(({ r, ring }, i) => ({ r, ring, people: counts[i] })), radius: Math.max(...used.map((f) => f.r)) + 1.15 };
}

/** Shares things out over circles, more to the longer ones. */
function share(count: number, radii: number[]): number[] {
  const whole = radii.reduce((a, r) => a + r, 0) || 1;
  let soFar = 0, given = 0;
  return radii.map((r, i) => {
    soFar += r;
    const upTo = i === radii.length - 1 ? count : Math.round((count * soFar) / whole);
    const n = upTo - given;
    given = upTo;
    return n;
  });
}

/** How big the stage is while people gather, before anybody knows how many chairs there will be. */
export const radiusFor = (people: number) => layoutOf(chairsFor(Math.max(12, people))[0], Math.max(12, people)).radius;

/**
 * How many chairs there are in each round. In a small game about a third have to go each time, in a big one half,
 * so that it never takes more than ten rounds. The last ones are always 3, 2 or 2, and 1.
 */
export function chairsFor(people: number): number[] {
  const ends = people <= 60 ? [3, 2, 1] : [2, 1];
  const chairs: number[] = [];
  if (people > 4) {
    const rounds = Math.min(8, Math.max(1, Math.round(Math.log(people / 4) / Math.log(ends.length === 3 ? 1.45 : 1.6))));
    for (let i = 1; i <= rounds; i++) {
      const n = Math.max(4, Math.round(people * (4 / people) ** (i / rounds)));
      if (n < (chairs.at(-1) ?? people)) chairs.push(n);
    }
  }
  chairs.push(...ends.filter((n) => n < people && n < (chairs.at(-1) ?? Infinity)));
  return chairs;
}

/** What the cameras, the view and the sound are told. Times are game times. */
export interface ChairsFacts {
  /** From 1. 0 is before the first. */
  round: number;
  chairs: number;
  people: number;
  /** The chairs of the round before, which sink into the floor. */
  before: { chairs: number; people: number } | null;
  /** The radius of the stage before this round, and in it. */
  radius: [number, number];
  /** When the music of this round began. */
  playsFrom: number | null;
  /** The very moment that the music stops. Known from the start of the "music" part. */
  stopsAt: number | null;
  /** The record sticks for a moment, and half of them fall for it. */
  hiccup: [number, number] | null;
  /** Two people and one chair. */
  final: boolean;
  /** Free chairs, while people scramble for them. */
  free: number;
  /** Where the most exciting thing is now, measured from the middle of the stage. */
  eyeOn: { x: number; z: number } | null;
}

/** Seconds. */
export const TIMES = {
  /** Finding a place, going up, and time for latecomers to follow under an umbrella. */
  rise: 13.4,
  unrolls: 1.5,
  spreads: 4,
  lifts: 4.4,
  lifting: 4.4,
  /** Old chairs sink, people take their places, new chairs pop up. */
  set: 3.4,
  sinks: 0.45,
  /** Seconds into `set` that people have reached their places, and that the last chair is up. */
  placed: 2.3,
  popped: 3.1,
  out: 3.3,
  /** Into `out`: the trapdoors open, and those above them notice. */
  opens: 1.15,
  hangs: 0.42,
  /** From when they begin to fall: out of sight inside the gramophone, out of the horn, umbrella, and in their seat. */
  gone: 0.62,
  blown: 1.25,
  opened: 2.45,
};
