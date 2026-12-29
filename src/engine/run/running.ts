import { MAX_SKILL, PRIORITY, type GameEvent, type Item, type Skill } from '../../shared';
import type { Pose } from '../feed';
import type { Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { between, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { newBody, Pack, place, poseOf, type Body } from './pack';
import { ahead, HALF, LAP, onTrack, RAILWAY } from './track';

/**
 * Training on the running track. People warm up by the start, run a lap or two round the town, and walk it off again.
 * Every lap is timed, so there is always somebody's own best time to beat, and the town's record.
 * While the town race is on, the track belongs to the race: whoever is out there steps onto the grass and cheers.
 */

/** Metres per second of a beginner, and how much faster a master is. The first levels help most, so that practice shows. */
const PACE = 3.4, MASTERY = 2.2;
/** How different two people of the same level are. */
const VARIES = 0.05;
/** The chance to trip at a hurdle, for a beginner and for a master. */
const TRIPS = [0.085, 0.015] as const;
/** Seconds by the start between two outings. The first one comes sooner. */
const RESTS = [9, 20] as const, WARMS_UP = [2, 7] as const;
/** From this level on, some go for two laps at once. */
const TWO_LAPS_AT = 60;
const STROLL = 1.7;
/** What a lap is worth. A master runs more of them in the same time. */
const COINS = [9, 15] as const, LOOT = 0.2;
/** Where people step onto the grass when the track is wanted, to the right of the middle, and a little apart from each other. */
const ASIDE = [HALF + 0.9, HALF + 1.8] as const;
/** Only somebody who beats their best by this many seconds hears about it. */
const NEWS = 0.5;

/** The speed that somebody trains at, in metres per second. */
export const paceOf = (level: number) => PACE + MASTERY * Math.sqrt(level / MAX_SKILL);
/** How much faster than others somebody gets about town: up to six tenths. */
export const strideOf = (level: number) => 1 + 0.6 * Math.sqrt(level / MAX_SKILL);
export const tripsOf = (level: number) => TRIPS[0] + (TRIPS[1] - TRIPS[0]) * Math.sqrt(level / MAX_SKILL);

/** Someone training at the track. While this exists it moves them. */
export interface Runner extends Body {
  /** By the start, on the way to the line, running, on the grass while others race, or walking it off. */
  stage: 'rest' | 'out' | 'laps' | 'aside' | 'back';
  home: { x: number; y: number; z: number; heading: number };
  pose: Pose;
  /** Metres per second right now. */
  speed: number;
  /** When they set off again. */
  readyAt: number;
  /** Where this outing ends, how many laps of it are done, and when they crossed the line for the one they are on. */
  goesTo: number;
  laps: number;
  lapAt: number;
  /** Has fallen since then. */
  fellInLap: number;
}

/** What the track needs from the town. */
export interface Host {
  readonly time: number;
  random: Rng;
  readonly characters: readonly Character[];
  skill(c: Character, s: Skill): number;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  moment(who: Character, caption: string, score: number, title?: { text: string; note: string }): void;
  find(c: Character, item: Item): void;
  /** Where buses cross the track now, or within some seconds: metres from the start line. */
  busesCross?(seconds: number): number[];
}

export class RunningTrack {
  /** The town race has it. Whoever trains here makes room. */
  closed = false;
  private people: Runner[] = [];
  private pack: Pack<Runner>;

  constructor(private host: Host) {
    this.pack = new Pack(host, (r) => {
      const { c } = r;
      r.fellInLap++;
      if (c.userId) host.moment(c, `${c.name} did not quite clear that hurdle`, 40);
    });
  }

  // --- Coming and going ---------------------------------------------------

  /** Someone has arrived at their place by the start. */
  join(c: Character, home: Runner['home']) {
    const { host } = this;
    c.run = {
      ...newBody(c, 0, 0, host.skill(c, 'Toughness'), host.random),
      stage: 'rest', home, pose: 'stand', speed: 0, readyAt: host.time + between(host.random, ...WARMS_UP), goesTo: 0, laps: 0, lapAt: 0, fellInLap: 0,
    };
    this.people.push(c.run);
  }

  /** Someone has other plans. They go on from wherever they are. */
  leave(c: Character) {
    const r = c.run!;
    c.run = null;
    this.people = this.people.filter((o) => o !== r);
    if (r.stage === 'laps' || r.stage === 'aside') c.baseY = c.y = 0;
  }

  /** Out on the track, so nothing small should take them away from it. */
  isBusy(c: Character) { return !!c.run && c.run.stage !== 'rest'; }

  /** The fastest lap so far, in seconds, or null before anybody has run one. */
  get record(): number | null {
    let best = Infinity;
    for (const { bestLap } of this.host.characters) if (bestLap > 0 && bestLap < best) best = bestLap;
    return best < Infinity ? best : null;
  }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    if (!this.people.length) return;
    this.pack.step(this.people, dt);
    for (const r of this.people) if (isHere(r)) this.live(r, dt);
  }

  private live(r: Runner, dt: number) {
    const { time, random } = this.host, { c } = r;
    switch (r.stage) {
      case 'rest':
        r.speed = 0;
        r.pose = 'stand';
        c.heading = turnTo(c.heading, r.home.heading, dt * 4);
        // Somebody with a find to show off, or on their way to bed, had better do that first.
        if (time < r.readyAt || this.closed || c.finds.length || c.asleep) return;
        r.stage = 'out';
        r.s = -2 - random() * 3;
        r.u = r.lane;
        return;
      case 'out': {
        if (!this.walk(r, onTrack(r.s, r.u), 0, dt)) return;
        const level = this.host.skill(c, 'Running');
        r.stage = 'laps';
        r.task = 'run';
        r.v = 1;
        r.goal = paceOf(level) * (1 + VARIES * Math.sin(r.beat));
        r.trips = tripsOf(level);
        r.goesTo = LAP * (level >= TWO_LAPS_AT && random() < 0.35 ? 2 : 1);
        r.laps = r.lapAt = r.fellInLap = 0;
        return;
      }
      case 'laps': return this.lap(r);
      case 'aside': return this.stepAside(r, dt);
      case 'back':
        if (!this.walk(r, r.home, r.home.y, dt)) return;
        r.stage = 'rest';
        r.readyAt = time + between(random, ...RESTS);
    }
  }

  private lap(r: Runner) {
    const { time } = this.host;
    place(r);
    keepBase(r.c, 0);
    r.speed = r.v;
    r.pose = poseOf(r);
    if (!r.lapAt && r.s >= 0) r.lapAt = time;
    if (r.s >= (r.laps + 1) * LAP) this.timed(r);
    if (r.s >= r.goesTo && r.task === 'run' && r.air === 0) {
      r.task = 'off';
      r.stage = 'back';
      return;
    }
    // Not in the way of a train, nor in the middle of a fall.
    if (this.closed && r.task === 'run' && r.air === 0 && !RAILWAY.some((x) => ahead(x.from - 3, r.s) < x.to - x.from + 6)) {
      r.task = 'off';
      r.stage = 'aside';
    }
  }

  /** Over the line. */
  private timed(r: Runner) {
    const { host } = this, { c } = r, { random, time } = host;
    const seconds = time - r.lapAt, before = c.bestLap, record = this.record;
    r.lapAt = time;
    r.laps++;
    c.coins += Math.round(between(random, ...COINS));
    const clean = r.fellInLap === 0;
    r.fellInLap = 0;
    if (!before || seconds < before) c.bestLap = seconds;
    if (random() < LOOT) host.find(c, rollLoot(random));
    if (record !== null && seconds < record) {
      host.emit(PRIORITY.big, 'run', [c], `ran the fastest lap round the town so far, in ${clock(seconds)}`);
      host.moment(c, `${c.name} ran the fastest lap round the town so far`, 72, { text: 'Track record!', note: `${c.name} went round the town in ${clock(seconds)}` });
    } else if (c.userId && !before) host.emit(PRIORITY.progress, 'run', [c], `ran a first lap round the town in ${clock(seconds)}`);
    else if (c.userId && seconds < before - NEWS) host.emit(PRIORITY.progress, 'run', [c], `beat their own best lap with ${clock(seconds)}`);
    else if (c.userId && random() < 0.25) host.emit(PRIORITY.progress, 'run', [c], `ran a lap round the town in ${clock(seconds)}${clean ? '' : ', falls included'}`);
  }

  private stepAside(r: Runner, dt: number) {
    const { time } = this.host;
    if (!this.closed) {
      r.stage = 'laps';
      r.task = 'run';
      return;
    }
    const goal = ASIDE[0] + (ASIDE[1] - ASIDE[0]) * ((r.beat * 7) % 1), left = goal - r.u;
    r.v = Math.max(0, r.v - 3 * dt);
    r.u += Math.min(left, STROLL * dt);
    r.s += r.v * dt;
    r.w = left > 0.05 ? STROLL : 0;
    place(r);
    keepBase(r.c, 0);
    r.speed = Math.hypot(r.v, r.w);
    // Facing the race.
    if (r.speed < 0.3) r.c.heading = turnTo(r.c.heading, onTrack(r.s, 0).heading + Math.PI / 2, 1);
    r.pose = r.speed > 0.3 ? 'walk' : Math.sin(time * 0.8 + r.beat) > 0.1 ? 'cheer' : 'stand';
  }

  /** Walks straight to a place. True once they are there. */
  private walk(r: Runner, to: { x: number; z: number }, y: number, dt: number): boolean {
    const { c } = r, dx = to.x - c.x, dz = to.z - c.z, d = Math.hypot(dx, dz), go = Math.min(d, STROLL * dt);
    r.speed = STROLL;
    r.pose = 'walk';
    if (d > 0.01) {
      c.heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 7);
      c.x += (dx / d) * go;
      c.z += (dz / d) * go;
      c.y += (y - c.y) * (go / d);
    }
    keepBase(c, c.y);
    return d - go < 0.05;
  }

  // --- Words --------------------------------------------------------------

  /** Reads after "Rook is". */
  describe(r: Runner): string {
    switch (r.stage) {
      case 'rest': return 'catching their breath by the running track';
      case 'out': return 'lining up for a lap round the town';
      case 'back': return 'walking it off after a lap round the town';
      case 'aside': return 'cheering on the town race';
      default: break;
    }
    if (r.held) return 'waiting for the train to pass';
    if (r.task === 'tumble' || r.task === 'lie') return 'flat on their face on the running track';
    if (r.task === 'rise') return 'getting back up on the running track';
    return 'running a lap round the town';
  }
}

/** Whether nothing else has their attention: a chat, a fight, or a find to show off. */
const isHere = ({ c }: Runner) => !c.social && !c.brawl && !c.care && !c.arena && !c.game && !c.show;

function keepBase(c: Character, y: number) {
  [c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [c.x, y, c.z, 0, 0];
}

/** "2:07" */
export const clock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
