import { PRIORITY, type GameEvent, type Item, type Vec3 } from '../../shared';
import type { Pose } from '../feed';
import { isAboard, type Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { pick, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { MARKS } from './coaster';
import { DECK, EXITS, platformOf, reaches, RIDE_IDS, RIDES, seatAt, serpentAt, unitOf, visitOf, type RideId, type Seat } from './rides';

/**
 * A visit to Whirligig Pier. People wait in line, are called forward when a seat comes free for them, have their ride,
 * and get off again with something to talk about. The rides never wait: they are worked out from the time alone.
 */

/** How fast people hurry to their seat, and stroll away from it. */
const HURRY = 2.7, STROLL = 1.8;
/** Seconds to step from the boards into a seat, or back. */
const STEP_TAKES: Record<RideId, number> = { coaster: 1, wheel: 0.9, carousel: 1.7 };
/** So many seconds before people may get on, the first in line are called forward. */
const CALLS: Record<RideId, number> = { coaster: 14, wheel: 9, carousel: 14 };
/** Not everybody moves at the same moment. */
const SPREAD: Record<RideId, number> = { coaster: 2.4, wheel: 0.5, carousel: 2.5 };
/** What a ride is worth in minutes of work. It should pay for the walk, not replace a job. */
const WORTH = 4;
/** The chance to win something at the prize stall on the way out. */
const PRIZE = 0.12;
/** Seconds between two moments for the cameras that no player is in. */
const RESIDENTS_REST = 240;
/** How often a ride is news. */
const TALKS = 0.4;

/** Someone at the park. While this exists it moves them, except in the line. */
export interface Guest {
  c: Character;
  ride: RideId;
  /** In line, called forward, beside their seat, stepping on, riding, stepping off, or walking away. */
  stage: 'line' | 'called' | 'ready' | 'on' | 'riding' | 'off' | 'leaving';
  seat: number;
  /** When the visit began in which they get on. */
  visit: number;
  /** When this stage began, and from where. */
  at: number;
  from: Vec3;
  /** Still to walk past on the way out. */
  way: Vec3[];
  speed: number;
}

/** Their seat, once they are in it. */
export const seatOf = ({ fun }: Character): Seat | null => (fun?.stage === 'riding' ? { ride: fun.ride, seat: fun.seat } : null);

/** What the park needs from the town. */
export interface Host {
  readonly time: number;
  random: Rng;
  /** Nothing else has their attention. */
  isFree(c: Character): boolean;
  earn(c: Character, minutes: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  moment(who: Character[], caption: string, score: number): void;
  find(c: Character, item: Item): void;
  /** Where people stand in line for a ride, the front first. */
  line(ride: RideId): (Vec3 & { heading: number })[];
  /** They have left the line for good. */
  seated(c: Character): void;
  /** They have had their ride and stand at the exit. */
  done(c: Character): void;
}

export class Fair {
  private guests: Guest[] = [];
  /** Who has each seat for the trip that is under way, and for the next one. */
  private taken = seats();
  private booked = seats();
  /** The last visit of each train whose riders had their moment. */
  private filmed: number[] = [];
  private residentsAt = -RESIDENTS_REST;
  private callsAt = 0;

  constructor(private host: Host) {}

  // --- Coming and going ---------------------------------------------------

  join(c: Character, ride: RideId) {
    c.fun = { c, ride, stage: 'line', seat: -1, visit: 0, at: this.host.time, from: { x: c.x, y: c.y, z: c.z }, way: [], speed: 0 };
    this.guests.push(c.fun);
  }

  /** Someone has other plans, or an event has come for them. Whoever is up in the air is set down at the exit. */
  leave(c: Character) {
    const g = c.fun!;
    if (isAboard(c)) {
      const at = EXITS[g.ride].at(-1)!;
      place(c, at);
    }
    this.forget(g);
  }

  private forget(g: Guest) {
    for (const list of [this.taken, this.booked]) if (list[g.ride][g.seat] === g) list[g.ride][g.seat] = null;
    g.c.fun = null;
    this.guests.splice(this.guests.indexOf(g), 1);
  }

  /** Too busy for a chat or for showing something off. */
  isBusy(c: Character) { return !!c.fun && c.fun.stage !== 'line'; }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    if (!this.guests.length) return;
    if (time >= this.callsAt) {
      this.callsAt = time + 0.5;
      for (const ride of RIDE_IDS) this.call(ride);
      this.lookOut();
    }
    this.shuffle(dt);
    for (const g of [...this.guests]) this.live(g, dt);
  }

  /** Everybody in line moves up when others have gone on board. */
  private shuffle(dt: number) {
    const place = { coaster: 0, wheel: 0, carousel: 0 };
    for (const g of this.guests) {
      if (g.stage !== 'line' || g.c.brawl || g.c.care) continue;
      const line = this.host.line(g.ride), to = line[place[g.ride]++];
      // Where the line has run out of room, they wait behind it until it gets shorter.
      g.speed = 0;
      if (!to || !this.host.isFree(g.c)) continue;
      if (this.walk(g, to, STROLL * 0.8, dt)) g.c.heading = turnTo(g.c.heading, to.heading, dt * 3);
    }
  }

  /** Fills the seats that are about to come round with whoever has waited longest. */
  private call(ride: RideId) {
    const { time } = this.host, { units, seats: each, every, stays, boards } = RIDES[ride], booked = this.booked[ride];
    const line = this.guests.filter((g) => g.ride === ride && g.stage === 'line' && this.host.isFree(g.c));
    for (let unit = 0; unit < units && line.length; unit++) {
      const { began, since } = visitOf(ride, unit, time);
      const visit = since < stays ? began : began + every, opens = visit + boards - time;
      if (opens > CALLS[ride]) continue;
      for (let k = 0; k < each && line.length; k++) {
        const seat = unit * each + k;
        // Not if whoever has just sat down in it is here for this trip too.
        if (booked[seat] || Math.abs((this.taken[ride][seat]?.visit ?? 0) - visit) < 1) continue;
        const { on } = platformOf({ ride, seat });
        // The first in line who can be there before it leaves.
        const i = line.findIndex(({ c }) => Math.hypot(c.x - on.x, c.z - on.z) / HURRY < visit + stays - time - STEP_TAKES[ride] - 1);
        if (i < 0) break;
        const [g] = line.splice(i, 1);
        booked[seat] = g;
        Object.assign(g, { seat, visit, stage: 'called', at: time });
      }
    }
  }

  private live(g: Guest, dt: number) {
    const { c, ride } = g, { time } = this.host, { every, stays, boards } = RIDES[ride], own = ((c.id * 0.618) % 1) * SPREAD[ride];
    const { stage } = g;
    if (stage === 'line') return;
    g.speed = 0;
    switch (stage) {
      case 'called': case 'ready': {
        const { on } = platformOf({ ride, seat: g.seat });
        // Too late after all: back into line, at the front of it.
        if (time > g.visit + stays - STEP_TAKES[ride] - 0.2) {
          this.booked[ride][g.seat] = null;
          g.stage = 'line';
          return;
        }
        if (stage === 'called' && this.walk(g, on, HURRY, dt)) g.stage = 'ready';
        if (g.stage !== 'ready') return;
        const at = seatAt({ ride, seat: g.seat }, time);
        c.heading = turnTo(c.heading, ride === 'coaster' ? 0 : Math.atan2(at.x - c.x, at.z - c.z), dt * 6);
        if (time < g.visit + boards + own) return;
        this.booked[ride][g.seat] = null;
        this.taken[ride][g.seat] = g;
        Object.assign(g, { stage: 'on', at: time, from: { x: c.x, y: c.y, z: c.z } });
        this.host.seated(c);
        return;
      }
      case 'on': {
        const k = Math.min(1, (time - g.at) / STEP_TAKES[ride]), to = seatAt({ ride, seat: g.seat }, time);
        hop(c, g.from, to, k);
        c.heading = turnTo(c.heading, to.yaw, dt * 7);
        if (k >= 1) g.stage = 'riding';
        return;
      }
      case 'riding': {
        const at = seatAt({ ride, seat: g.seat }, time);
        place(c, at);
        c.heading = at.yaw;
        if (time < g.visit + every + 0.1 + own * 0.5) return;
        Object.assign(g, { stage: 'off', at: time, from: { x: c.x, y: c.y, z: c.z } });
        this.taken[ride][g.seat] = null;
        return;
      }
      case 'off': {
        const k = Math.min(1, (time - g.at) / STEP_TAKES[ride]), { off } = platformOf({ ride, seat: g.seat });
        hop(c, g.from, off, k);
        c.heading = turnTo(c.heading, Math.atan2(off.x - g.from.x, off.z - g.from.z), dt * 7);
        if (k >= 1) Object.assign(g, { stage: 'leaving', way: [...EXITS[ride]] });
        return;
      }
      case 'leaving':
        if (this.walk(g, g.way[0], STROLL, dt)) g.way.shift();
        if (g.way.length) return;
        this.forget(g);
        this.after(c, ride);
        this.host.done(c);
    }
  }

  /** Straight over the boards. True once they are there. */
  private walk(g: Guest, to: Vec3, speed: number, dt: number): boolean {
    const { c } = g, dx = to.x - c.x, dz = to.z - c.z, d = Math.hypot(dx, dz), go = Math.min(d, speed * dt);
    if (d > 0.01) {
      c.heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 8);
      place(c, { x: c.x + (dx / d) * go, y: DECK.y, z: c.z + (dz / d) * go });
      g.speed = speed;
    }
    return d - go < 0.05;
  }

  // --- News ---------------------------------------------------------------

  private after(c: Character, ride: RideId) {
    const { host } = this;
    host.earn(c, WORTH);
    if (host.random() < PRIZE) host.find(c, rollLoot(host.random));
    if (c.userId && host.random() < TALKS) host.emit(PRIORITY.progress, 'ride', [c], pick(host.random, TALES[ride][isBrave(c) ? 'brave' : 'timid']));
  }

  /** Tells the cameras when a train is about to go over the top, a few seconds ahead so that they can be on board. */
  private lookOut() {
    const { host } = this, { time } = host;
    for (let train = 0; train < RIDES.coaster.units; train++) {
      const { began, since } = visitOf('coaster', train, time), over = reaches(began + RIDES.coaster.stays, 'crest') - time;
      if (since < RIDES.coaster.stays || this.filmed[train] === Math.round(began) || over > 7 || over < 2) continue;
      this.filmed[train] = Math.round(began);
      const riders = this.guests.filter((g) => g.ride === 'coaster' && g.stage === 'riding' && unitOf(g) === train).map((g) => g.c), players = riders.filter((c) => c.userId);
      if (!riders.length || (!players.length && time - this.residentsAt < RESIDENTS_REST)) continue;
      this.residentsAt = time;
      const star = pick(host.random, players.length ? players : riders), others = riders.length - 1;
      host.moment([star], others ? `${star.name} and ${others} more are about to go over the top of ${RIDES.coaster.name}` : `${star.name} is about to go over the top of ${RIDES.coaster.name}`, players.length ? 60 : 44);
    }
  }

  // --- For whoever shows it ------------------------------------------------

  /** Changes whenever anything about them does, apart from where they are. */
  keyOf(g: Guest) { return `${g.stage}${g.ride}${g.seat}${g.speed > 0}${g.stage === 'riding' && g.ride === 'coaster' ? serpentAt(this.host.time, unitOf(g)).part : ''}`; }

  poseOf(g: Guest): Pose {
    const { time } = this.host;
    switch (g.stage) {
      case 'line': case 'called': case 'leaving': return g.speed > 0 ? 'walk' : 'stand';
      case 'on': case 'off': return 'walk';
      case 'riding': break;
      default: return 'stand';
    }
    if (g.ride === 'wheel') return 'sit';
    if (g.ride === 'carousel') return 'astride';
    const { s, v } = serpentAt(time, unitOf(g));
    // The brave let go once it gets going. The others hold on for all they are worth.
    return s > MARKS.crest + 14 && v > 4 && isBrave(g.c) ? 'whee' : 'grip';
  }

  /** Reads after "Rook is". */
  describe(g: Guest): string {
    const { name } = RIDES[g.ride];
    switch (g.stage) {
      case 'line': return `waiting in line for ${name}`;
      case 'called': case 'ready': case 'on': return `getting on ${name}`;
      case 'off': case 'leaving': return `getting off ${name}`;
      case 'riding': break;
    }
    if (g.ride === 'wheel') return 'looking out from the Ferris wheel';
    if (g.ride === 'carousel') return 'riding a horse on the carousel';
    switch (serpentAt(this.host.time, unitOf(g)).part) {
      case 'station': return `strapped in on ${name}`;
      case 'climb': return `climbing the first hill of ${name}`;
      case 'top': return `about to go over the top of ${name}`;
      case 'loop': return `upside down on ${name}`;
      default: return `riding ${name}`;
    }
  }
}

/** Decides who puts their hands up. */
const isBrave = (c: Character) => c.temperament.bold + ((c.id * 37) % 60) - 30 > 0;

const TALES: Record<RideId, { brave: string[]; timid: string[] }> = {
  coaster: {
    brave: ['went round the Sea Serpent with both hands in the air', 'laughed all the way round the Sea Serpent', 'waved from the top of the Sea Serpent'],
    timid: ['held on tight all the way round the Sea Serpent', 'survived the Sea Serpent', 'screamed through the whole loop of the Sea Serpent'],
  },
  wheel: {
    brave: ['saw the whole town from the top of the Ferris wheel', 'watched the ships from the top of the Ferris wheel'],
    timid: ['did not look down once on the Ferris wheel', 'had a quiet turn on the Ferris wheel'],
  },
  carousel: {
    brave: ['rode six times round on the carousel', 'galloped round the carousel'],
    timid: ['picked the gentlest horse on the carousel', 'had a turn on the carousel'],
  },
};

function seats(): Record<RideId, (Guest | null)[]> {
  const empty = (ride: RideId) => Array.from({ length: RIDES[ride].units * RIDES[ride].seats }, () => null);
  return { coaster: empty('coaster'), wheel: empty('wheel'), carousel: empty('carousel') };
}

function place(c: Character, { x, y, z }: Vec3) {
  [c.x, c.y, c.z, c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [x, y, z, x, y, z, 0, 0];
}

/** From one place to another with a little jump. */
function hop(c: Character, a: Vec3, b: Vec3, k: number) {
  const on = k * k * (3 - 2 * k);
  place(c, { x: a.x + (b.x - a.x) * on, y: a.y + (b.y - a.y) * on + 0.28 * Math.sin(Math.PI * k), z: a.z + (b.z - a.z) * on });
}
