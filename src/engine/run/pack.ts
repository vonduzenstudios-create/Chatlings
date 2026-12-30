import type { Pose } from '../feed';
import type { Character } from '../sim/character';
import { between, type Rng } from '../sim/rng';
import { trainNear } from '../sim/transit';
import { ahead, halfAt, HURDLES, LAP, onTrack, RAILWAY } from './track';

/**
 * People running round the track together, in training or in the town race: how they get past each other, over the hurdles,
 * and over whoever didn't. They stop for the train, so nobody can ever be on the rails when it comes.
 */

const GRAVITY = 13;
/** Metres per second upwards, over a hurdle and over somebody on the ground. */
const LEAP = 4.9, HOP = 4.4;
/** They take off this many seconds before a hurdle. */
const TAKE_OFF = 0.36;
/** How much room there is between two runners side by side, and in a row. */
const ABREAST = 0.75, BEHIND = 0.95;
/** Seconds on the ground, and the time it takes to get up again. */
const TUMBLES = [0.8, 1.3] as const, LIES = [0.2, 0.9] as const, RISES = 2.2;
/** How likely somebody running into a fall is to go down as well, and how many one fall can take along. */
const TAKE_DOWN = 0.4, TAKES = 2;
/** The most that Toughness does, at 1000: this much sooner on their feet again. */
const TOUGH = 0.12;
/** Where people stop for a train, in metres before the rails are too close. */
const STOP = 0.5;
/** Metres from the middle of a road for buses to where runners are out of their way. */
const BUS_ROOM = 2.4;

export type RunTask = 'run' | 'tumble' | 'lie' | 'rise'
  /** Moved by somebody else: not running yet, or any more. */
  | 'off';

/** One runner. Whoever makes them decides how fast they would like to go. */
export interface Body {
  c: Character;
  /** Metres from the start line, which go on counting lap after lap, and metres to the right of the middle. */
  s: number; u: number;
  /** Metres per second along the track and to the right. */
  v: number; w: number;
  /** Above the ground, and how fast that changes. */
  air: number; rise: number;
  task: RunTask;
  until: number;
  /** The speed they are after. */
  goal: number;
  /** The chance to trip at a hurdle. */
  trips: number;
  /** Going to land in this hurdle, at this many metres. */
  clips: number;
  tough: number;
  /** Where they like to run, to the right of the middle. */
  lane: number;
  /** Shifts their good and bad spells. */
  beat: number;
  /** Waiting for the train. */
  held: boolean;
  /** How many they may still take down in this fall. */
  takes: number;
  falls: number;
}

export function newBody(c: Character, s: number, u: number, toughness: number, random: Rng): Body {
  return { c, s, u, v: 0, w: 0, air: 0, rise: 0, task: 'off', until: 0, goal: 0, trips: 0, clips: 0, tough: toughness / 1000, lane: between(random, -1.5, 1.5), beat: random() * 100, held: false, takes: 0, falls: 0 };
}

const inLap = (s: number) => ((s % LAP) + LAP) % LAP;
const cellOf = (s: number, u: number) => Math.floor(inLap(s)) * 16 + Math.floor(u) + 8;
const CELLS = Math.floor(LAP) + 1;

/** The part of the railway that somebody here is on, with some metres before and after it. */
const nearRails = (s: number, before: number, after: number) => RAILWAY.find((r) => ahead(r.from - before, s) < r.to - r.from + before + after);

export class Pack<B extends Body> {
  private cells = new Map<number, B[]>();
  /** Places to stop at now, where the rails or a road for buses cross: from how far round, and may somebody quick still go? */
  private shut: { from: number; quick: boolean }[] = [];

  constructor(private host: { readonly time: number; random: Rng; /** Where buses cross the track now, or within some seconds. */ busesCross?(seconds: number): number[] }, private fell: (b: B, by: B | null) => void) {}

  /** Moves everybody on who is running or on the ground. */
  step(bodies: readonly B[], dt: number) {
    const { time } = this.host;
    this.shut = RAILWAY.filter(({ rail }) => trainNear(rail, 5, time, 6)).map(({ from, rail }) => ({ from, quick: trainNear(rail, 5, time, 3) }));
    const soon = this.host.busesCross?.(5) ?? [], now = soon.length ? this.host.busesCross!(2.5) : [];
    for (const at of soon) this.shut.push({ from: at - BUS_ROOM, quick: now.includes(at) });
    this.cells.clear();
    for (const b of bodies) {
      if (b.task === 'off') continue;
      const key = cellOf(b.s, b.u), cell = this.cells.get(key);
      if (cell) cell.push(b);
      else this.cells.set(key, [b]);
    }
    for (const b of bodies) if (b.task !== 'off') this.move(b, dt);
  }

  private *near(b: B) {
    const s = Math.floor(inLap(b.s)), u = Math.floor(b.u) + 8;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.cells.get(((s + i + CELLS) % CELLS) * 16 + u + j) ?? []) if (o !== b) yield o;
  }

  private move(b: B, dt: number) {
    const { time, random } = this.host;
    if (b.air > 0 || b.rise > 0) {
      b.rise -= GRAVITY * dt;
      b.air = Math.max(0, b.air + b.rise * dt);
      if (b.air === 0) b.rise = 0;
    }
    switch (b.task) {
      case 'run': return this.run(b, dt);
      case 'tumble':
        b.v = Math.max(0.6, b.v - 2.6 * dt);
        this.go(b, dt);
        this.takeDown(b);
        if (time < b.until || b.air > 0) return;
        b.v = b.w = 0;
        b.task = 'lie';
        b.until = time + between(random, ...LIES) * (1 - TOUGH * b.tough);
        return;
      case 'lie':
        if (time < b.until) return;
        b.task = 'rise';
        b.until = time + RISES * (1 - TOUGH * b.tough);
        return;
      case 'rise':
        if (time < b.until) return;
        b.task = 'run';
        b.v = 1.2;
    }
  }

  private run(b: B, dt: number) {
    const { time, random } = this.host;
    const spell = 1 + 0.07 * Math.sin(time * 0.45 + b.beat) + 0.03 * Math.sin(time * 1.6 + b.beat * 3);
    let goal = b.goal * spell;
    // Nobody dawdles on the rails, whoever is in front of them.
    const crossing = !!nearRails(inLap(b.s), 0, 0.5);
    // Everybody has a lane that they like, and nobody runs into others on purpose.
    let push = (b.lane - b.u) * 0.5;
    for (const o of this.near(b)) {
      const ds = ahead(b.s, o.s), before = ds < LAP / 2 ? ds : ds - LAP, du = o.u - b.u, beside = Math.abs(du);
      if (beside > ABREAST || before < -0.9 || before > 1.6) continue;
      const down = o.task === 'lie' || o.task === 'rise';
      if (down && before > 0.2 && beside < 0.5 && b.air === 0) {
        b.rise = HOP;
        b.air = 0.01;
      }
      push -= Math.sign(du || b.beat - o.beat) * (ABREAST - beside) * 3.4;
      if (!down && !crossing && before > 0 && before < BEHIND && beside < 0.45) goal = Math.min(goal, Math.max(o.held ? 0 : 0.8, o.v - (BEHIND - before)));
    }
    b.held = this.mustWait(b);
    if (b.held) goal = 0;
    b.v += (goal - b.v) * Math.min(1, dt * (goal < b.v ? 5 : 1.7));
    if (b.v < 0.05 && goal === 0) b.v = 0;
    b.w += (Math.max(-2, Math.min(2, push)) * Math.min(1, 0.25 + b.v / 3) - b.w) * Math.min(1, dt * 5);
    const was = b.s;
    this.go(b, dt);
    if (b.clips && b.s >= b.clips) {
      b.clips = 0;
      return this.fall(b, null);
    }
    const off = b.v * TAKE_OFF;
    for (const h of HURDLES) {
      const d = ahead(was + off, h);
      if (d > Math.max(0.01, b.s - was) || b.v < 0.5) continue;
      b.rise = LEAP;
      b.air = Math.max(b.air, 0.01);
      if (random() < b.trips) b.clips = was + off + d;
    }
  }

  private go(b: B, dt: number) {
    let to = b.s + b.v * dt;
    // Whatever they are doing, nobody gets in front of a train or a bus.
    for (const r of this.shut) {
      const left = ahead(inLap(b.s), r.from - 0.2);
      if (left < 3 && to - b.s > left && (r.quick || b.v < 4)) {
        to = b.s + left;
        b.v = 0;
      }
    }
    b.s = to;
    const edge = halfAt(b.s) - 0.35;
    b.u = Math.max(-edge, Math.min(edge, b.u + b.w * dt));
  }

  /** Stop at the rails when a train is there, or would be before they are across. The same goes for buses. */
  private mustWait(b: B): boolean {
    return this.shut.some((r) => {
      const left = ahead(b.s, r.from - STOP);
      return left < STOP + b.v * 0.45 && (r.quick || b.v < 4);
    });
  }

  fall(b: B, by: B | null) {
    // On the rails everybody minds their step.
    if (nearRails(inLap(b.s), 5, 1)) return;
    const { time, random } = this.host;
    b.task = 'tumble';
    b.until = time + between(random, ...TUMBLES);
    b.v = Math.max(b.v, 2.4);
    b.w = between(random, -0.8, 0.8);
    b.takes = by ? Math.max(0, by.takes - 1) : TAKES;
    b.falls++;
    this.fell(b, by);
  }

  /** Whoever goes head over heels may take others along. */
  private takeDown(b: B) {
    if (b.takes <= 0) return;
    for (const o of this.near(b)) {
      const ds = ahead(b.s, o.s), before = ds < LAP / 2 ? ds : ds - LAP;
      if (o.task !== 'run' || o.air > 0.5 || Math.abs(before) > 0.8 || Math.abs(o.u - b.u) > 0.6) continue;
      b.takes--;
      if (this.host.random() < TAKE_DOWN) this.fall(o, b);
      else if (o.air === 0) { o.rise = HOP; o.air = 0.01; }
      return;
    }
  }
}

/** Puts somebody where they are on the track, facing the way they go. */
export function place(b: Body) {
  const { c } = b, { x, z, heading } = onTrack(b.s, b.u);
  c.x = x;
  c.y = b.air;
  c.z = z;
  if (b.task !== 'lie' && b.task !== 'rise') c.heading = heading - Math.atan2(b.w, Math.max(b.v, 1.2));
}

/** Faster than this, people run. */
const RUNS = 2.6;
export function poseOf(b: Body): Pose {
  switch (b.task) {
    case 'tumble': return 'tumble';
    case 'lie': return 'out-cold';
    case 'rise': return 'get-up';
    default: return b.v > RUNS ? 'run' : b.v > 0.3 ? 'walk' : 'stand';
  }
}
