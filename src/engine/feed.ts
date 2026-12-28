import type { Appearance, Gear, StreamState, TickerLine } from '../shared';
import type { Character } from './sim/character';
import { Schedule } from './sim/events';
import type { Moment, Sim } from './sim/sim';

/** What a body is doing, for whoever draws it. */
export type Pose =
  | 'stand' | 'walk' | 'fish' | 'train' | 'sell' | 'carry' | 'chat' | 'argue' | 'scuffle' | 'cheer' | 'sit';

/** One person as the cameras and the renderer see them. */
export interface Person {
  id: number;
  name: string;
  player: boolean;
  color: string | null;
  x: number; y: number; z: number;
  yaw: number;
  /** Metres per second right now. */
  speed: number;
  pose: Pose;
  /** False while indoors. */
  visible: boolean;
  appearance: Appearance;
  gear: Gear;
  place: string;
  /** Reads on from their name: "is fishing off the pier". */
  doing: string;
  /** Goes up whenever anything but the position changes. */
  rev: number;
}

export type TownStatus = Pick<StreamState, 'upcoming' | 'live' | 'population'> & {
  /** Where the live event is held, so the cameras can visit it. */
  livePlace: string | null;
  /** Best first. */
  liveLeaders: number[];
};

/**
 * Everything the stream page needs from a running town.
 * The town may live in this page (LocalFeed) or in its own program (RemoteFeed).
 */
export interface TownFeed {
  readonly time: number;
  /** Indexed by id. */
  readonly people: readonly Person[];
  status(): TownStatus;
  takeMoments(): Moment[];
  nextTickerLine(): TickerLine | null;
}

const EVENT_PLACES = { fish: 'The pier', train: 'The dojo', work: 'The market', home: null, hangout: null } as const;

export class LocalFeed implements TownFeed {
  readonly people: Person[] = [];
  private keys: string[] = [];

  constructor(private sim: Sim) { this.sync(); }

  get time() { return this.sim.time; }

  /** Copy the simulation's latest state. Call after every tick. */
  sync() {
    const { characters } = this.sim;
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i];
      const p = (this.people[i] ??= newPerson(c));
      p.x = c.x; p.y = c.y; p.z = c.z; p.yaw = c.heading;
      p.speed = c.moving ? c.walkSpeed : 0;
      // Putting words together is slow for a crowd, so only do it when something has changed.
      const g = c.gear;
      const pose = poseOf(c, this.sim.time);
      const key = `${c.name}|${c.color}|${pose}|${c.inside}|${c.asleep}|${c.activity}|${c.phase}|${c.social?.other}|${c.spot?.place}|${c.spot?.sit}|${c.z > 43}|${g.hat}|${g.top}|${g.legs}|${g.feet}|${g.back}|${g.held}`;
      if (key === this.keys[i]) continue;
      this.keys[i] = key;
      p.name = c.name; p.color = c.color; p.pose = pose; p.visible = !c.inside;
      p.gear = { ...g };
      p.place = this.sim.placeOf(c);
      p.doing = `is ${this.sim.describe(c)}`;
      p.rev++;
    }
  }

  status(): TownStatus {
    const { time, schedule, characters } = this.sim;
    const { live } = schedule;
    let players = 0, asleep = 0;
    for (const c of characters) if (c.userId) { players++; if (c.asleep) asleep++; }
    const ranking = live ? Schedule.ranking(live) : [];
    return {
      upcoming: schedule.upcoming.map((e) => ({ name: e.def.name, command: e.def.command, startsIn: Math.max(0, e.start - time) })),
      live: live && {
        name: live.def.name, command: live.def.command, endsIn: Math.max(0, live.end - time),
        scores: ranking.slice(0, 10).map(([id, n]) => ({ name: characters[id].name, player: characters[id].userId !== null, score: live.def.score(n) })),
      },
      livePlace: live && EVENT_PLACES[live.def.activity],
      liveLeaders: ranking.slice(0, 5).map(([id]) => id),
      population: { residents: characters.length - players, players, asleep },
    };
  }

  takeMoments() { return this.sim.takeMoments(); }
  nextTickerLine() { return this.sim.ticker.next(this.sim.time); }
}

function newPerson(c: Character): Person {
  return {
    id: c.id, name: c.name, player: c.userId !== null, color: c.color, x: c.x, y: c.y, z: c.z, yaw: c.heading, speed: 0,
    pose: 'stand', visible: false, appearance: { ...c.appearance }, gear: { ...c.gear }, place: '', doing: '', rev: 0,
  };
}

function poseOf(c: Character, time: number): Pose {
  if (c.social) return c.social.kind;
  if (c.moving) return 'walk';
  if (time < c.cheerUntil) return 'cheer';
  if (c.phase === 'going') return 'stand';
  switch (c.activity) {
    case 'fish': return 'fish';
    case 'train': return 'train';
    case 'work': return c.spot?.place === 'station' ? 'carry' : 'sell';
    default: return c.spot?.sit ? 'sit' : 'stand';
  }
}
