import type { GameBoard } from '../../../shared';
import { PLACE_NAMES } from '../../../shared/layout';
import type { Pose } from '../../feed';
import { newBody, Pack, place, poseOf, type Body } from '../../run/pack';
import { ahead, halfAt, HOME_STRAIGHT, HURDLES, LAP, onTrack } from '../../run/track';
import { ordinal } from '../../sim/prizes';
import { between } from '../../sim/rng';
import { turnTo } from '../../sim/turn';
import { lineFor, type Bike, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import {
  APRON, BENDS, bendAt, beside, BIKE_GATE, COAST, DECK, deckAt, FETCH_LONG, FROM, JOINS, KICKER, LINK, rackAt, RAMP, RIDE, rideEdges, rideHeight, SWIM, swimHalf, SWIMS_AT, TAIL, TAIL_AT, tailAt, TRACK, type TriathlonFacts,
} from './course';
import { flow, type Mover } from './flow';

/**
 * The triathlon. Everybody dives off the deck at Whale Bay, swims round the giant whale and past its tail, runs up the ramp to
 * find their own bike among all the others, rides all the way back to town, flies over a jump underneath a giant penny-farthing,
 * leaves the bike on the heap, and runs round the town into the stadium. The run is the same as in the town race: see run/pack.ts.
 * No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds from the start of the game until they dive. The last three are counted down. */
export const GO = 11;
/** Metres per second, before anything else: in the water, on foot between the water and the road, on the bike and on the track. */
const SWIMS: [number, number] = [2.4, 2.75], FOOT: [number, number] = [4, 4.6], RIDES: [number, number] = [9.6, 10.8], RUNS: [number, number] = [5, 5.35];
/** How much faster the boldest set out than they finish, and the other way round for the most careful. */
const NERVE = 0.05;
/** Good and bad spells of a quarter of a minute or so. */
const SPELL = 0.06;
/** How much faster somebody gets who is this many seconds behind the third. */
const CATCH_UP = 0.18, BEHIND = 12;
/** And how much slower who is this many seconds ahead of the third. Nobody is there to give them shelter from the wind, or to chase. */
const ALONE = 0.1, AHEAD = 7;
/** Close behind another bike there is less wind. */
const DRAFT = 1.05;
/** The chance that somebody can't find their bike at once, and the seconds that it takes, for everybody and for those. */
const LOST = 0.16, FINDS: [number, number] = [0.9, 2], SEARCHES: [number, number] = [2.4, 4.6];
/** The chance to land badly after the jump, to have the chain come off on the way, and to get a stitch on the run. */
const LANDS_BADLY = 0.17, CHAIN = 0.1, STITCH = 0.12;
/** The chance that somebody who comes upon a fallen bike goes down as well, and how many one fall may take along. */
const PILE = 0.32, TAKES = 3;
/** Whoever is last falls this much less often than whoever leads. */
const SPARED = 0.6;
/** The chance to trip at a hurdle. Legs are heavy after a bike ride. */
const TRIPS = 0.14, HEAVY = 80;
const SPRINT: [number, number] = [0.02, 0.16];
/** The most that skills do, at 1000: Running makes people this much faster on foot, Toughness in the water and on the bike, and Luck saves this share of the falls. */
const TILT = 0.006, LUCK = 0.1;
/** The result stands once three are home, or this many seconds after the first. */
const MEDALS = 6;
const GRAVITY = 11;
/** Metres between two people in the row at the edge, and from row to row. */
const ABREAST = 0.76, ROW = 0.72, IN_ROW = Math.floor((APRON.half * 2) / ABREAST);

type Stage =
  /** On the deck, before the start and on the way to the edge. */
  | 'ready' | 'dash' | 'dive'
  | 'swim' | 'thrown'
  /** From the water to their bike, looking for it, and out to the road with it. */
  | 'climb' | 'find' | 'push'
  | 'ride' | 'skid' | 'lie' | 'rise' | 'mend'
  /** Off the bike, and on the way to the track. */
  | 'off' | 'track';

export interface Triathlete extends Body {
  p: Player;
  stage: Stage;
  since: number;
  swims: number; foot: number; rides: number; runs: number;
  /** From -1, who saves it all for later, to 1, who doesn't think of later. */
  nerve: number;
  sprint: number;
  skilled: number; lucky: number;
  startsAt: number;
  rack: number;
  /** The way to the bike or out of the deck, and how much of it is done, from 0 to 1 for both together. */
  way: { x: number; z: number }[];
  done: number;
  lost: boolean;
  /** Where on the ride the chain comes off, and where on the track a stitch gets them. */
  chainAt: number;
  stitchAt: number; stitchUntil: number;
  bends: number;
  /** Rides no-handed through the air. */
  shows: boolean;
  /** Metres from the start, over the whole course. */
  far: number;
  rank: number;
  was: number;
  place: number | null;
  slot: { s: number; u: number } | null;
}

interface Mishap { r: Triathlete; at: number; kind: 'tail' | 'bend' | 'pile' | 'jump' | 'hurdle' | 'chain' | 'lost'; by: Triathlete | null }

export const TRIATHLON: GameRules = {
  id: 'triathlon', fewest: 14, bus: 'whalebay', endsInTown: true,
  meet(i, host): Meeting {
    const { x, z } = gridAt(i);
    return { x, y: DECK.y, z, node: host.nodeBy(APRON.x, DECK.z0 + 14), heading: 0 };
  },
  // Out of the water by beam. Everybody else is somewhere on or near the paths.
  home: ({ c }) => (c.z > DECK.z1 - 0.5 && c.x > DECK.x0 - 20 && c.x < DECK.x1 + 34 ? 'beam' : 'walk'),
  start: (host, players) => new Triathlon(host, players),
};

/** Shoulder to shoulder along the edge of the deck, from the middle outwards. The first to enter are in front. */
function gridAt(i: number) {
  const row = Math.floor(i / IN_ROW), k = i % IN_ROW;
  return { x: APRON.x + Math.ceil(k / 2) * (k % 2 ? 1 : -1) * ABREAST + (row % 2 ? 0.3 : 0), z: APRON.z - row * ROW };
}

export class Triathlon implements Game {
  part = 'line-up';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly racers: Triathlete[] = [];
  /** How often somebody else took the lead, and how often what happened. */
  leadChanges = 0;
  readonly mishaps: Record<string, number> = {};
  private goAt: number;
  private pack: Pack<Triathlete>;
  private order: Triathlete[] = [];
  private home: Triathlete[] = [];
  private standing = [0, 0];
  private latest: Mishap[] = [];
  private wonAt: number | null = null;
  private heap = 0;
  private blows: number;
  private blow: TriathlonFacts['blow'] = null;
  private nextLook = 0;
  private nextRemember = 0;
  /** Stretches of the road with bikes on them, for people who want to cross it. */
  private busy = new Set<number>();

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    this.goAt = host.time + GO;
    this.blows = tailAt(host.time).blow;
    this.pack = new Pack(host, (r, by) => this.mishap(r, 'hurdle', by));
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random, time } = this.host, { c } = p, i = this.racers.length, { x, z } = gridAt(i);
    const skill = (name: 'Running' | 'Luck' | 'Toughness') => this.host.skill(c, name);
    p.place = PLACE_NAMES.whalebay;
    p.held = null;
    p.doing = 'on the deck, ready to dive';
    p.bike = { rack: i, how: 'rack', at: time };
    const r: Triathlete = {
      // To the right of somebody who looks out to sea is the west.
      ...newBody(c, z - DECK.z1, APRON.x - x, skill('Toughness') / 2, random),
      p, stage: 'ready', since: time, swims: between(random, ...SWIMS), foot: between(random, ...FOOT), rides: between(random, ...RIDES), runs: between(random, ...RUNS),
      nerve: Math.max(-1, Math.min(1, (c.temperament.bold - c.temperament.patient) / 150 + between(random, -0.4, 0.4))), sprint: between(random, ...SPRINT),
      skilled: skill('Running') / 1000, lucky: skill('Luck') / 1000,
      startsAt: this.goAt + random() * 0.45 + Math.floor(i / IN_ROW) * 0.16, rack: i, way: [], done: 0, lost: random() < LOST,
      chainAt: random() < CHAIN ? between(random, 0.15, 0.8) * RIDE.length : Infinity,
      stitchAt: random() < STITCH ? between(random, JOINS + 40, LAP - 70) : Infinity, stitchUntil: 0,
      bends: 0, shows: c.temperament.bold > 55 && random() < 0.7, far: z - DECK.z1, rank: i, was: i, place: null, slot: null,
    };
    r.lane = between(random, -3.4, 3.4);
    this.racers.push(r);
    this.order.push(r);
  }

  get left() { return this.racers.length - this.home.length; }

  /** The home straight, as in the town race. */
  get climax(): Climax | null {
    if (this.part !== 'race' || this.result) return null;
    const [a, ...rest] = this.order.filter((r) => r.place === null), toGo = FROM.finish - (a?.far ?? 0), close = a ? [a, ...rest.slice(0, 3).filter((r) => a.far - r.far < 12)] : [];
    if (this.wonAt !== null) return { ids: [this.home[0], ...close].map((r) => r.c.id), within: 0 };
    return toGo < HOME_STRAIGHT ? { ids: close.map((r) => r.c.id), within: toGo / 5 } : null;
  }

  /** People in town let the bikes go by. */
  blocks(from: { x: number; z: number }, to: { x: number; z: number }) {
    if (!this.busy.size) return false;
    const on = RIDE.nearest(to.x, to.z, 3.4) ?? RIDE.nearest((from.x + to.x) / 2, (from.z + to.z) / 2, 3.4);
    // Whoever stands on the road already had better go on.
    if (!on || RIDE.nearest(from.x, from.z, 2.6)) return false;
    const at = Math.floor(on.s / 6);
    return this.busy.has(at) || this.busy.has(at - 1) || this.busy.has(at - 2);
  }

  // --- The race -----------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    if (this.part === 'line-up' && time >= this.goAt - 3.6) this.go('ready');
    else if (this.part === 'ready' && time >= this.goAt) this.go('away');
    else if (this.part === 'away' && time >= this.goAt + 5) this.go('race');
    this.sortOut();
    const third = this.order[Math.min(this.order.length - 1, 2)], playing = this.racers.filter((r) => r.p.task === 'playing');
    for (const r of playing) this.steer(r, third, dt);
    this.swimOn(playing.filter((r) => r.stage === 'swim'), dt);
    this.rideOn(playing, dt);
    this.pack.step(this.racers, dt);
    // Several can cross the line in the same step. Then the one who is furthest past it was first.
    const over = playing.filter((r) => r.place === null && r.stage === 'track' && r.s >= LAP).sort((a, b) => b.s - a.s);
    for (const r of over) this.arrive(r);
    for (const r of playing) r.far = this.farOf(r);
    if (over.length) this.sortOut();
    for (const r of playing) this.show(r);
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
    if (!this.result && this.wonAt !== null && (this.home.length >= Math.min(3, this.racers.length) || time > this.wonAt + MEDALS)) this.finish();
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  private turn(r: Triathlete, stage: Stage) {
    r.stage = stage;
    r.since = this.host.time;
  }

  private bike(r: Triathlete, how: Bike['how'], heap?: number) { r.p.bike = { rack: r.rack, how, at: this.host.time, heap }; }

  /** Metres from the start, whichever part of the course they are on. */
  private farOf(r: Triathlete): number {
    switch (r.stage) {
      case 'ready': case 'dash': case 'dive': case 'swim': case 'thrown': return Math.min(FROM.fetch, r.s);
      case 'climb': case 'find': case 'push': return FROM.fetch + r.done * FETCH_LONG;
      case 'off': return FROM.link + r.s;
      case 'track': return FROM.track + r.s - JOINS;
      default: return FROM.ride + r.s;
    }
  }

  private sortOut() {
    const first = this.order[0];
    this.order.sort((a, b) => (a.place ?? 1e6) - (b.place ?? 1e6) || b.far - a.far);
    this.order.forEach((r, i) => { r.rank = i; });
    if (this.order[0] !== first && !this.home.length && this.order[0].far > 20) this.leadChanges++;
    if (this.host.time < this.nextRemember) return;
    this.nextRemember = this.host.time + 12;
    for (const r of this.racers) r.was = r.rank;
  }

  /** What they would like to do, and everything that they do by themselves. */
  private steer(r: Triathlete, third: Triathlete, dt: number) {
    const { time, random } = this.host, on = time - r.since;
    // Everybody is slower in the water than on a bike, so being behind is measured in seconds.
    const usual = r.stage === 'swim' ? 2.6 : r.stage === 'ride' ? 9.6 : 5, late = (third.far - r.far) / usual;
    const spell = 1 + SPELL * Math.sin(time * 0.31 + r.beat * 2), nerve = 1 + NERVE * r.nerve * (1 - (2 * Math.max(0, r.far)) / FROM.finish);
    const mood = nerve * spell * (late > 0 ? 1 + CATCH_UP * Math.min(1, late / BEHIND) : 1 - ALONE * Math.min(1, -late / AHEAD));
    switch (r.stage) {
      case 'ready':
        if (time >= r.startsAt) this.turn(r, 'dash');
        return;
      case 'dash':
        r.v = Math.min(4.2, r.v + 9 * dt);
        r.s += r.v * dt;
        if (r.s < -0.25) return;
        this.turn(r, 'dive');
        r.air = DECK.y;
        r.rise = between(random, 2.4, 3.8);
        r.v = between(random, 3, 4.2);
        r.shows = r.shows && random() < 0.8;
        return;
      case 'dive': case 'thrown':
        // `air` is the height of their feet, from the edge of the deck or out of the sea down to where they swim.
        r.rise -= GRAVITY * dt;
        r.air += r.rise * dt;
        r.s = Math.max(1, r.s + r.v * dt);
        r.u += r.w * dt;
        if (r.air > SWIMS_AT) return;
        r.air = SWIMS_AT;
        r.rise = 0;
        r.v = Math.max(0.8, Math.min(r.v, 1.6));
        r.w = 0;
        return this.turn(r, 'swim');
      case 'swim':
        r.goal = r.swims * mood * (1 + (TILT * r.tough) / 2);
        if (r.s >= SWIM.length - 0.3) this.ashore(r);
        return;
      case 'climb': case 'push': {
        const out = r.stage === 'push', v = r.foot * mood * (out ? 0.94 : r.done < 0.2 ? 0.62 : 1) * (1 + TILT * r.skilled);
        if (this.walkOn(r, v, dt)) return;
        if (out) return this.mount(r);
        this.turn(r, 'find');
        r.until = time + between(random, ...FINDS) * (1 - 0.15 * r.lucky) + (r.lost ? between(random, ...SEARCHES) : 0);
        if (r.lost) this.mishap(r, 'lost', null);
        return;
      }
      case 'find':
        r.v = 0;
        if (time < r.until) return;
        this.bike(r, 'push');
        this.turn(r, 'push');
        r.way = this.wayOut(r);
        return;
      case 'ride': return this.pedal(r, mood);
      case 'skid':
        r.v = Math.max(0, r.v - 7.5 * dt);
        r.s += r.v * dt;
        this.fallOn(r, dt);
        if (r.v > 0.6 || r.air > 0) return;
        r.v = r.w = 0;
        r.until = time + between(random, 0.25, 1) * (1 - 0.12 * r.tough);
        return this.turn(r, 'lie');
      case 'lie':
        if (time < r.until) return;
        r.until = time + 2.1 * (1 - 0.12 * r.tough);
        return this.turn(r, 'rise');
      case 'rise': case 'mend':
        if (time < r.until) return;
        this.bike(r, 'ride');
        this.turn(r, 'ride');
        r.v = 2;
        return;
      case 'off': {
        const hop = Math.max(0, 1 - on / 0.7);
        r.v += (r.foot * 1.05 * mood + hop * 3 - r.v) * Math.min(1, dt * 4);
        r.s += r.v * dt;
        this.fallOn(r, dt);
        r.u += (Math.max(-0.7, Math.min(0.7, r.lane)) - r.u) * Math.min(1, dt);
        if (r.s < LINK.length) return;
        this.turn(r, 'track');
        r.p.place = TRACK;
        r.s = JOINS + r.s - LINK.length;
        r.lane = Math.max(-1.6, Math.min(1.6, r.lane));
        r.task = 'run';
        r.air = r.rise = 0;
        return;
      }
      case 'track': return this.run(r, mood, dt);
    }
  }

  private fallOn(r: Triathlete, dt: number) {
    if (r.air <= 0 && r.rise <= 0) return;
    r.rise -= GRAVITY * dt;
    r.air = Math.max(0, r.air + r.rise * dt);
    if (r.air === 0) r.rise = 0;
  }

  // --- In the water ---------------------------------------------------------

  private swimOn(swimmers: Triathlete[], dt: number) {
    const { time, random } = this.host, { blow } = tailAt(time);
    flow(swimmers, [], dt, { abreast: 0.95, behind: 1.7, hurry: 1.6, brake: 3, dodge: 1.3, edges: (s) => { const half = swimHalf(s); return { left: half, right: half }; } });
    if (blow === this.blows) return;
    this.blows = blow;
    const hit: Triathlete[] = [];
    for (const r of swimmers) {
      const { x, z } = beside(SWIM, r.s, r.u);
      if (Math.abs(r.s - TAIL_AT) > 14 || Math.hypot(x - TAIL.x, z - TAIL.z) > TAIL.r) continue;
      this.turn(r, 'thrown');
      r.rise = between(random, 7, 10.5);
      r.air = SWIMS_AT + 0.4;
      // Some fly on towards the ramp, and some back where they came from.
      r.v = random() < 0.68 ? between(random, 1, 6.5) : -between(random, 1, 4.5);
      r.w = between(random, -1.2, 1.2);
      hit.push(r);
      this.mishap(r, 'tail', null);
    }
    if (hit.length) this.blow = { at: time, ids: hit.sort((a, b) => a.rank - b.rank).slice(0, 6).map((r) => r.c.id) };
  }

  /** Up the ramp to where the bike stands. */
  private ashore(r: Triathlete) {
    const rack = rackAt(r.rack), x = RAMP.x - r.u;
    r.way = [{ x, z: RAMP.z }, { x: x + (rack.aisle - x) * 0.25, z: DECK.z1 - 0.8 }, { x: rack.aisle, z: DECK.z1 - 2 }, { x: rack.aisle, z: rack.z }];
    r.done = 0;
    this.turn(r, 'climb');
  }

  private wayOut(r: Triathlete) {
    const rack = rackAt(r.rack), gate = BIKE_GATE.x + Math.max(-1, Math.min(1, r.lane / 3.4)) * (BIKE_GATE.half - 0.8), start = beside(RIDE, 0, r.u = Math.max(-1.2, Math.min(1, r.lane / 3)));
    return [{ x: rack.aisle, z: rack.z }, { x: rack.aisle, z: DECK.z0 + 2 }, { x: gate, z: DECK.z0 + 0.4 }, { x: start.x, z: start.z }];
  }

  /** On along their way. False at the end of it. */
  private walkOn(r: Triathlete, v: number, dt: number): boolean {
    const { c, way } = r, half = r.stage === 'push' ? 0.5 : 0, long = way.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - way[i - 1].x, p.z - way[i - 1].z) : 0), 0);
    r.v += (v - r.v) * Math.min(1, dt * 3);
    let on = (r.done - half) * 2 * long + r.v * dt;
    if (on >= long) {
      r.done = half + 0.5;
      const end = way[way.length - 1];
      this.stand(r, end.x, end.z, c.heading);
      return false;
    }
    r.done = half + on / long / 2;
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i], d = Math.hypot(b.x - a.x, b.z - a.z);
      if (on > d) { on -= d; continue; }
      this.stand(r, a.x + ((b.x - a.x) * on) / d, a.z + ((b.z - a.z) * on) / d, turnTo(c.heading, Math.atan2(b.x - a.x, b.z - a.z), dt * 9));
      break;
    }
    return true;
  }

  private stand({ c }: Triathlete, x: number, z: number, heading: number) {
    c.x = x;
    c.z = z;
    c.y = deckAt(x, z) ?? -0.25;
    c.heading = heading;
  }

  // --- On the bike ----------------------------------------------------------

  private mount(r: Triathlete) {
    this.turn(r, 'ride');
    this.bike(r, 'ride');
    r.s = 0;
    r.v = 3;
    r.w = r.air = r.rise = 0;
    r.lane = Math.max(-1.3, Math.min(1, r.lane / 2.6));
    r.p.place = COAST;
  }

  private pedal(r: Triathlete, mood: number) {
    const slow = 1 - 0.3 * Math.min(1, bendAt(r.s) / 0.6);
    r.goal = r.rides * mood * slow * (1 + (TILT * r.tough) / 2);
    // Straight at the jump.
    if (r.s > KICKER.from - 30 && r.s < KICKER.to) r.goal = Math.max(r.goal, 9.3);
    if (r.s > KICKER.from - 20) r.p.place = PLACE_NAMES.bikeyard;
  }

  private fallsAt(r: Triathlete, chance: number) {
    const back = this.order.length > 1 ? r.rank / (this.order.length - 1) : 0;
    return this.host.random() < chance * (1 - SPARED * Math.min(1, back * 1.5)) * (1 - LUCK * r.lucky);
  }

  private rideOn(racers: Triathlete[], dt: number) {
    const { time, random } = this.host, riding = racers.filter((r) => r.stage === 'ride'), down = racers.filter((r) => r.stage === 'skid' || r.stage === 'lie' || r.stage === 'rise');
    const were = riding.map((r) => r.s), flying = riding.filter((r) => r.air > 0 || r.rise > 0), rolling = riding.filter((r) => !flying.includes(r));
    flow(rolling, down, dt, {
      abreast: 0.8, behind: 2, hurry: 0.9, brake: 2.6, dodge: 2.2, edges: rideEdges,
      meets: (a: Mover, b: Mover, before, across) => {
        const r = a as Triathlete, o = b as Triathlete;
        if (o.stage === 'ride') return before > 1.4 && before < 6 && across < 0.8 ? DRAFT : undefined;
        if (before < 1 && across < 0.55 && o.takes > 0 && r.stage === 'ride') {
          o.takes--;
          if (random() < PILE) this.crash(r, 'pile', o);
        }
      },
    });
    for (const r of flying) {
      r.s += r.v * dt;
      this.fallOn(r, dt);
      if (r.air === 0 && this.fallsAt(r, LANDS_BADLY)) this.crash(r, 'jump', null);
    }
    this.busy.clear();
    riding.forEach((r, i) => {
      this.busy.add(Math.floor(r.s / 6));
      if (r.stage !== 'ride') return;
      const passed = (s: number) => were[i] < s && r.s >= s;
      for (const b of BENDS) if (passed(b.s) && this.fallsAt(r, b.chance)) return this.crash(r, 'bend', null);
      if (passed(r.chainAt)) {
        r.v = 0;
        r.until = time + between(random, 2.2, 3.6);
        this.bike(r, 'mend');
        this.turn(r, 'mend');
        return this.mishap(r, 'chain', null);
      }
      if (passed(KICKER.to)) {
        r.air = KICKER.h;
        r.rise = 1.4 + r.v * 0.33;
      }
      if (r.s >= RIDE.length) {
        // Off the bike while it is still rolling. It finds its way onto the heap.
        this.bike(r, 'heap', this.heap++);
        this.turn(r, 'off');
        r.s = 0;
        r.air = 0.5;
        r.rise = between(random, 2.6, 3.8);
        r.lane = between(random, -0.8, 0.8);
        r.w = 0;
      }
    });
  }

  private crash(r: Triathlete, kind: Mishap['kind'], by: Triathlete | null) {
    const { random } = this.host;
    this.turn(r, 'skid');
    this.bike(r, 'down');
    r.v = Math.max(5, r.v * 0.9);
    r.w = 0;
    r.air = Math.max(r.air, 0.4);
    r.rise = between(random, 2.6, 4.6);
    r.takes = by ? Math.max(0, by.takes - 1) : TAKES;
    r.falls++;
    this.mishap(r, kind, by);
  }

  // --- On the track ---------------------------------------------------------

  private run(r: Triathlete, mood: number, dt: number) {
    const { time } = this.host;
    if (r.place !== null) return this.celebrate(r, dt);
    if (r.s >= r.stitchAt) {
      r.stitchAt = Infinity;
      r.stitchUntil = time + 5;
    }
    const toGo = LAP - r.s, heavy = Math.min(1, (r.s - JOINS) / HEAVY);
    if (toGo < HOME_STRAIGHT) r.p.place = PLACE_NAMES.track;
    const sprint = toGo < HOME_STRAIGHT - 4 ? 1 + r.sprint * (1 - 0.5 * r.nerve) : 1;
    r.goal = r.runs * mood * sprint * (0.86 + 0.14 * heavy) * (1 + TILT * r.skilled) * (time < r.stitchUntil ? 0.62 : 1);
    const back = this.order.length > 1 ? r.rank / (this.order.length - 1) : 0, last = r.rank < 4 && toGo < HOME_STRAIGHT + 12 ? 1.6 : 1;
    r.trips = TRIPS * (1.5 - 0.5 * heavy) * (1 - SPARED * Math.min(1, back * 1.6)) * (1 - LUCK * r.lucky) * last;
  }

  private arrive(r: Triathlete) {
    const { time } = this.host;
    r.place = this.home.push(r);
    if (r.task === 'run') r.task = 'off';
    r.until = Math.max(r.until, time);
    this.wonAt ??= time;
    if (r.place === 1) { r.slot = { s: LAP + 15, u: 0 }; return; }
    // Along both edges, so that the winner has the middle and nobody stands in anybody's way.
    const right = r.u > 0 ? 1 : 0, k = this.standing[right]++, along = 24, row = Math.floor(k / along);
    const s = LAP + 5 + ((along - 1 - (k % along)) * 0.95 + (row % 2) * 0.5);
    r.slot = { s, u: (right ? 1 : -1) * (halfAt(s) - 0.4 + (row % 3) * 0.75) };
  }

  /** Runs on past the line, and turns round to cheer the others home. */
  private celebrate(r: Triathlete, dt: number) {
    if (r.task !== 'off') {
      if (r.task === 'run') r.task = 'off';
      return;
    }
    const ds = r.slot!.s - r.s, du = r.slot!.u - r.u, far = Math.hypot(ds, du), v = Math.min(far / Math.max(dt, 0.01), Math.max(1.4, Math.min(4.6, far * 0.8)));
    r.air = r.rise = 0;
    if (far > 0.05) {
      r.s += (ds / far) * v * dt;
      r.u += (du / far) * v * dt;
    }
    r.v = far > 0.2 ? (ds / far) * v : 0;
    r.w = far > 0.2 ? (du / far) * v : 0;
  }

  // --- What it looks like -----------------------------------------------------

  /** Puts somebody where they are, in the right pose. */
  private show(r: Triathlete) {
    const { p, c } = r, { time } = this.host, set = (pose: Pose, doing: string, speed = r.v) => {
      p.pose = pose;
      p.doing = doing;
      p.speed = Math.max(0, speed);
    };
    switch (r.stage) {
      case 'ready': return set(time > this.goAt - 3.6 ? 'guard' : Math.sin(time * 0.9 + r.beat) > 0.75 ? 'cheer' : 'stand', 'on the deck, ready to dive', 0);
      case 'dash': case 'dive': case 'swim': case 'thrown': {
        const at = beside(SWIM, Math.max(0, r.s), r.u);
        c.x = at.x;
        c.z = at.z + Math.min(0, r.s);
        c.y = r.stage === 'dash' ? DECK.y : r.stage === 'swim' ? SWIMS_AT : r.air;
        if (r.stage !== 'thrown') c.heading = at.heading - Math.atan2(r.w, Math.max(r.v, 1.2));
        if (r.stage === 'dash') return set('run', 'off the deck in the triathlon');
        // Some dive, and some just jump.
        if (r.stage === 'dive') return set(r.shows || r.beat % 3 < 1.6 ? 'dive' : 'tumble', 'in the air above Whale Bay');
        if (r.stage === 'thrown') return set('tumble', 'in the air above a giant whale');
        return set(time - r.since < 0.7 ? 'swim' : 'crawl', 'swimming in the triathlon');
      }
      case 'climb': return set('run', 'running to a bike in the triathlon');
      case 'find':
        // Whoever has lost it looks this way and that.
        c.heading = turnTo(c.heading, rackAt(r.rack).yaw + (r.lost && r.until - time > 0.9 ? Math.sin(time * 2.2 + r.beat) * 2.2 : 0), 0.25);
        return set(r.lost && r.until - time > 0.9 ? 'count' : 'stand', r.lost ? 'looking for a bike in the triathlon' : 'getting on a bike in the triathlon', 0);
      case 'push': return set('push-bike', 'pushing a bike in the triathlon');
      case 'off': case 'ride': case 'skid': case 'lie': case 'rise': case 'mend': {
        const off = r.stage === 'off', at = beside(off ? LINK : RIDE, r.s, r.u);
        c.x = at.x;
        c.z = at.z;
        c.y = off ? r.air : rideHeight(r.s) + r.air;
        if (r.stage === 'ride' && r.air > 0) c.y = r.air;
        if (r.stage === 'ride' || off) c.heading = at.heading - Math.atan2(r.w, Math.max(r.v, 1.2));
        if (off) return set(r.air > 0.05 ? 'leap' : 'run', 'running in the triathlon');
        if (r.stage === 'ride') return set(r.air > 0.3 && r.shows ? 'no-hands' : 'pedal', 'riding in the triathlon');
        if (r.stage === 'mend') return set('hammer', 'putting a chain back on in the triathlon', 0);
        return set(r.stage === 'skid' ? 'tumble' : r.stage === 'lie' ? 'out-cold' : 'get-up', 'off the bike in the triathlon', 0);
      }
      case 'track': {
        const { heading } = c;
        place(r);
        set(poseOf(r), r.held ? 'waiting for the train in the triathlon' : r.task === 'run' ? 'running in the triathlon' : 'face down in the triathlon', r.task === 'run' || r.task === 'off' ? Math.hypot(r.v, r.w) : 0);
        if (r.place === null || r.task !== 'off') return;
        if (p.speed < 0.4) {
          // Back towards the line, except for the winner, who looks into the camera.
          c.heading = r.place === 1 ? onTrack(r.s, 0).heading : turnTo(heading, onTrack(r.s, 0).heading + Math.PI, 0.25);
          p.pose = 'cheer';
        }
        p.doing = r.place === 1 ? 'the winner of the triathlon' : 'cheering at the finish of the triathlon';
      }
    }
  }

  // --- What there is to see -----------------------------------------------

  private mishap(r: Triathlete, kind: Mishap['kind'], by: Triathlete | null) {
    this.mishaps[kind] = (this.mishaps[kind] ?? 0) + 1;
    this.latest.unshift({ r, at: this.host.time, kind, by });
    this.latest.length = Math.min(this.latest.length, 32);
    const news = {
      tail: ['was thrown into the air by a giant whale', 'were thrown into the air by a giant whale'], bend: ['fell off a bike in the triathlon', 'fell off their bikes in the triathlon'], pile: ['rode into a pile of bikes', 'rode into a pile of bikes'],
      jump: ['landed next to the bike instead of on it', 'landed next to their bikes instead of on them'], hurdle: ['did not quite clear a hurdle in the triathlon', 'did not quite clear a hurdle in the triathlon'],
    }[kind as string];
    if (news && (kind === 'tail' || r.falls <= 1)) this.host.tell(lineFor(r.c), [r.c], news[0], { group: `triathlon-${kind}`, plural: news[1] });
  }

  private look() {
    const { time } = this.host, { order, home } = this, spots: GameSpot[] = [];
    const racing = order.filter((r) => r.place === null && r.p.task === 'playing');
    const [a, b] = racing, n = this.racers.length;
    const add = (kind: string, subjects: Triathlete[], score: number, caption: string, title?: GameSpot['title'], seconds?: number) => spots.push({ kind, subjects: subjects.map((r) => r.c.id), score, caption, title, seconds });
    if (this.part === 'race' && a) {
      const toGo = FROM.finish - a.far, gap = b ? a.far - b.far : 0, close = b && gap < (a.stage === 'ride' ? 7 : 3);
      const two = close ? [a, b] : [a], versus = close ? `${a.c.name} and ${b.c.name} are neck and neck` : `${a.c.name} leads`;
      if (home.length) add('line', [home[0]], 96, `${home[0].c.name} is first over the line`);
      else if (a.stage === 'swim') {
        add('swim', two, a.s > TAIL_AT - 24 && a.s < TAIL_AT - 6 ? 50 : 46, a.s > TAIL_AT - 24 && a.s < TAIL_AT + 3 ? `${a.c.name} has to get past the tail` : `${versus} in the water`);
      } else if (a.stage === 'climb') add('racks', [a], 86, `${a.c.name} is first out of the water`, { text: 'Now for the bikes', note: `${a.c.name} is first out of the water` }, 4);
      else if (a.stage === 'find' || a.stage === 'push') add('racks', [a], 60, a.stage === 'push' ? `${a.c.name} is first on the way out` : `${a.c.name} is looking for the right bike`);
      else if (a.stage === 'off') add('heap', [a], 88, `${a.c.name} is the first to start running`, { text: 'On to the run', note: 'Nobody needs the bikes any more' }, 4);
      else if (a.stage === 'track' && toGo < 46) add('sprint', two, 92, close ? `${a.c.name} or ${b.c.name}?` : `${a.c.name} is nearly there`, { text: 'The home straight', note: b && gap < 12 ? 'Anybody can still win this' : `${a.c.name} is ${Math.round(gap)} metres ahead` });
      else if (a.held) add('train', b?.held ? [a, b] : [a], 84, `${a.c.name} has to wait for the train`, { text: 'Mind the train!', note: 'And the others are catching up' });
      else if (a.stage === 'track') {
        const next = Math.min(...HURDLES.map((h) => ahead(a.s, h)));
        add('run', two, close ? 54 : 46, close ? `${versus}` : b ? `${a.c.name} leads by ${Math.round(gap)} metres` : `${a.c.name} leads`);
        if (next > 5 && next < 15) add('hurdle', [a], 60, `${a.c.name} is the first to the next hurdle`);
      } else add('ride', two, close ? 54 : 46, close ? `${versus}` : b ? `${a.c.name} leads by ${Math.round(gap)} metres` : `${a.c.name} leads`);
      // Whoever comes to the jump, the first of them with a title.
      const flier = racing.find((r) => r.stage === 'ride' && r.s > KICKER.from - 24 && r.s < KICKER.from - 6);
      if (flier && !home.length) add('jump', [flier], flier.rank === 0 ? 90 : flier.rank < 6 ? 70 : 42, `${flier.c.name} goes for the jump`, flier.rank === 0 ? { text: 'The big jump', note: 'Underneath the giant penny-farthing' } : undefined, 4);
      const late = racing.find((r) => r.stage === 'find' && r.lost && r.until - time > 1.5);
      if (late) add('lost', [late], 48 + (late.rank < 6 ? 14 : 0) + (late.c.userId ? 6 : 0), `${late.c.name} can't find the right bike`, undefined, 5);
      const oily = racing.find((r) => r.stage === 'mend' && r.until - time > 1.2);
      if (oily) add('mend', [oily], 40 + (oily.rank < 6 ? 14 : 0) + (oily.c.userId ? 6 : 0), `The chain has come off ${oily.c.name}'s bike`, undefined, 5);
      const climber = racing.filter((r) => (r.stage === 'swim' || r.stage === 'ride' || (r.stage === 'track' && r.task === 'run')) && r.was - r.rank > Math.max(3, n * 0.12) && r.rank < n * 0.4).sort((x, y) => y.was - y.rank - (x.was - x.rank))[0];
      if (climber) add('climb', [climber], 57, `${climber.c.name} was ${ordinal(climber.was + 1)}, and is ${ordinal(climber.rank + 1)} now`);
      const sore = racing.find((r) => time < r.stitchUntil && r.rank < 8);
      if (sore) add('stitch', [sore], 50, `${sore.c.name} has a stitch`);
      const last = racing[racing.length - 1];
      if (racing.length > 4 && last !== a) add('last', [last], 18, `${last.c.name} is last, but still going`);
    }
    for (const { r, at, by, kind } of this.latest.slice(0, 14)) {
      if (time - at > 2.4 || r.place !== null || spots.length > 9 || kind === 'chain' || kind === 'lost') continue;
      const pile = this.latest.filter((m) => time - m.at < 2.4 && m.kind !== 'lost' && m.kind !== 'chain' && Math.abs(m.r.far - r.far) < 12).length;
      const score = 46 + Math.min(4, pile) * 6 + (r.rank < 5 ? 16 : 0) + (r.c.userId ? 6 : 0);
      if (kind === 'tail') add('tail', [r], score + 8, pile > 2 ? `The whale has thrown ${pile} people into the air` : `The whale has thrown ${r.c.name} into the air`, { text: 'Mind the tail!', note: 'The whale wants its bay back' }, 4);
      else add(kind === 'hurdle' ? 'tumble' : 'crash', [r], score, pile > 2 ? `${pile} people went down together` : by ? `${r.c.name} rode into ${by.c.name}` : kind === 'jump' ? `${r.c.name} landed badly` : kind === 'hurdle' ? `${r.c.name} didn't quite clear that hurdle` : `${r.c.name} took that bend too fast`);
    }
    this.spots = spots.sort((x, y) => y.score - x.score);
  }

  private finish() {
    this.result = { places: this.order.map((r) => [r.c]), won: 'won the triathlon', note: 'First through the water, on the road and on foot' };
    for (const r of this.racers) {
      const share = Math.min(1, Math.max(0, r.far) / FROM.finish);
      this.host.gain(r.c, 'Running', 1 + 1.5 * share);
      this.host.gain(r.c, 'Toughness', 0.5 + share + Math.min(3, r.falls) * 0.4);
    }
  }

  board(): GameBoard {
    const { order, home, racers, host: { time } } = this, first = order[0], racing = time > this.goAt + 1, lead = Math.max(first.far, 0);
    const row = (r: Triathlete) => ({ name: r.c.name, player: r.c.userId !== null });
    const leg = lead < FROM.fetch ? 'The swim' : lead < FROM.ride ? 'To the bikes' : lead < FROM.link ? 'The bike ride' : 'The run';
    const state = (r: Triathlete, i: number) => {
      if (r.place !== null) return 'home';
      if (r.held) return 'the train!';
      if (r.stage === 'thrown') return 'thrown!';
      if (r.stage === 'find' && r.lost) return 'where is it?';
      if (r.stage === 'mend') return 'the chain!';
      if (['skid', 'lie', 'rise'].includes(r.stage) || (r.stage === 'track' && r.task !== 'run' && r.task !== 'off')) return 'down!';
      return i === 0 ? 'leads' : `${Math.max(1, Math.round(lead - r.far))} m behind`;
    };
    const fell = this.latest.filter((m) => time - m.at < 6 && m.kind !== 'lost').sort((a, b) => (b.r.c.userId ? 4 : 0) + b.at - (a.r.c.userId ? 4 : 0) - a.at).slice(0, 4);
    const how: Record<Mishap['kind'], string> = { tail: 'hit by the tail', bend: 'off the bike', pile: 'into the pile', jump: 'landed badly', hurdle: 'over a hurdle', chain: 'chain came off', lost: '' };
    return {
      name: 'Triathlon',
      value: home.length ? (this.result ? 'Over' : 'Finish!') : racing ? `${Math.max(1, Math.round(FROM.finish - lead))} m` : racers.length.toLocaleString('en'),
      note: home.length ? `${home[0].c.name} won` : racing ? leg : 'Swim, bike and run',
      until: home.length ? '' : racing ? 'to go' : 'athletes',
      blocks: [
        { heading: home.length ? 'At the finish' : 'In front', rows: !racing ? [] : order.slice(0, 5).map((r, i) => ({ rank: `${i + 1}`, ...row(r), text: state(r, i) })) },
        { heading: 'Latest mishaps', rows: home.length ? [] : fell.map(({ r, kind }) => ({ ...row(r), text: how[kind] })) },
      ],
    };
  }

  facts(): TriathlonFacts {
    return { goAt: this.goAt, front: this.order.slice(0, 3).map((r) => r.c.id), lead: Math.round(this.order[0].far * 10) / 10, wonAt: this.wonAt, heap: this.heap, blow: this.blow };
  }
}
