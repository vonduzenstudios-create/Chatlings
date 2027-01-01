import type { GameBoard } from '../../../shared';
import type { Pose } from '../../feed';
import type { Character } from '../../sim/character';
import { between } from '../../sim/rng';
import { turnTo } from '../../sim/turn';
import { lineFor, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { ALLEY, BULL, bullAt, BULLS, comeToRest, FENCE, HALF, herdAt, herdOf, LOOP, onRoute, PEN, planRun, RING_GATE, routeAt, when, type Charge, type Leg } from './herd';

/**
 * The bull run: a herd is let loose at the station and runs all the way round town to the Bullring, with everybody in front of it.
 * People dive into doorways, climb lamp posts, trip over each other and fly through the air. Whoever trips
 * or is tossed doesn't survive it; the others look on. The last few burst into a full ring
 * and run round and round in it. Whoever is the last one still running wins.
 * Who goes next is drawn by lot, at a pace that leaves a handful for the ring, however many there are. No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds from the start of the game until the gate opens. People are still landing before that. */
export const OPENS = 9.5;
/** Metres per second of somebody who runs for their life. */
const FASTEST = 7.6;
/** How far in front of the horns the boldest run, and how much of the street each person needs. */
const NEAREST = 3.2, ROOM = 0.15;
/** How many are left when the herd comes to the ring, and how early most of the others go: 1 is evenly spread. */
const LAST = 3, EARLY = 1.5;
/** Seconds that a bull needs to get to whom it is after. */
const CHARGE: [number, number] = [1.7, 2.3];
/** Seconds between two charges in the ring. */
const IN_THE_RING: [number, number] = [3.4, 4.6];
/** Somebody with all of Running and Luck wins about this many times as often as somebody with none of either, in a crowd of any size. */
const SKILLED = 1.5;
const GRAVITY = 13;
/** Seconds that somebody who is out stays to look on, before they go back to their own life. */
const LOOKS_ON = 9;
/** Rows of the start, and people in each. */
const ABREAST = 7, FIRST_ROW = PEN.gate + 5, ROWS = 170;

type Task = 'wait' | 'run' | 'tumble' | 'fly' | 'dive' | 'reach' | 'cling' | 'lie' | 'look' | 'won';
/** How somebody went out. */
type Way = 'tossed' | 'fell' | 'dived' | 'climbed' | 'fence';

export interface Runner {
  p: Player; c: Character;
  s: number; u: number; v: number; w: number;
  air: number; rise: number;
  task: Task;
  until: number;
  /** 0 is right in front of the horns, 1 at the head of the crowd, and where they mean to be soon. */
  nerve: number; next: number; thinksAt: number;
  beat: number;
  /** Half their Running and half their Luck, from 0 to 1. */
  skilled: number;
  /** A bull has them in its sights, and gets there at this time. */
  doom: { at: number; bull: number } | null;
  /** Out since when, and how. */
  out: { at: number; how: Way; by: number | null } | null;
  lamp: Lamp | null;
  bumpedAt: number;
  /** Went back to their own life. */
  gone: boolean;
}

interface Lamp { s: number; u: number; x: number; z: number; free: boolean }

/** What the cameras, the view and the sound get. */
export interface BullFacts {
  opens: number;
  legs: Leg[];
  bulls: number;
  charges: Charge[];
  /** Metres along the way of whoever is in front, and of the one nearest to the horns. */
  front: number; back: number;
  /** The latest to be tossed. */
  tossed: { id: number; at: number }[];
  /** Who won, as soon as nobody else is left. */
  winner: number | null;
}

/** The start: along the street in front of the gate, the first to enter nearest to it. */
function gridAt(i: number) {
  const row = Math.floor(i / ABREAST), column = i % ABREAST;
  return { s: FIRST_ROW + (row % ROWS) * 0.95 + (column % 2) * 0.3, u: (column - (ABREAST - 1) / 2) * 0.9 + (row % 2 ? 0.2 : -0.2) };
}

export const BULL_RUN: GameRules = {
  id: 'bulls', fewest: 14,
  home: 'walk',
  meet(i, host): Meeting {
    const { s, u } = gridAt(i), { x, y, z, heading } = onRoute(s, u);
    // Looking back at the gate.
    return { x, y, z, node: host.nodeBy(x, z), heading: heading + Math.PI };
  },
  start: (host, players) => new BullRun(host, players),
};

/** Seconds that each kind of story is worth. There is always another one round the corner. */
const LOOK: Record<string, number> = { charge: 4.6, toss: 3.4, ring: 5, fall: 3, dive: 3, fence: 4, lamp: 4.2, daring: 5.5, front: 4 };

/** Nobody stays behind in the gate of the ring, where the whole herd has to get through. */
const isBad = (s: number) => s > RING_GATE - 6 && s < LOOP - 4;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class BullRun implements Game {
  part = 'land';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly runners: Runner[] = [];
  readonly legs: Leg[];
  readonly opens: number;
  charges: Charge[] = [];
  bulls: number;
  private alive: Runner[] = [];
  /** Everybody who is out, the latest last. */
  private out: Runner[] = [];
  private winner: Runner | null = null;
  /** Which way the winner looks once they have come to a stop: towards the camera, which found its place while they were still running round the ring. */
  private faces = 0;
  private lamps: Lamp[];
  private tossed: { id: number; at: number }[] = [];
  private cells = new Map<number, Runner[]>();
  private nextLook = 0;
  private nextCharge = 0;
  /** Three moments of the herd: at the flowers, away from them, and in the ring. */
  private stops: number;
  private goesOn: number;
  private inside: number;
  private wokenUp = false;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    this.opens = host.time + OPENS;
    this.legs = planRun(this.opens);
    this.stops = this.legs[3].at;
    this.goesOn = this.legs[4].at;
    this.inside = when(this.legs, LOOP - 4);
    this.bulls = herdOf(players.length);
    this.lamps = host.world.placements.filter((p) => p.model === 'street_lamp').flatMap(({ x, z }) => {
      const at = routeAt(x, z, 4.8);
      return at && at.d > 2.4 && at.s > PEN.gate + 4 ? [{ s: at.s, u: at.u, x, z, free: true }] : [];
    });
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random } = this.host, at = routeAt(p.meet.x, p.meet.z)!;
    const skill = (name: 'Running' | 'Luck') => this.host.skill(p.c, name) / 1000;
    p.held = null;
    p.inTown = false;
    p.doing = 'waiting for the bulls';
    const r: Runner = {
      p, c: p.c, s: at.s, u: at.u, v: 0, w: 0, air: 0, rise: 0, task: 'wait', until: 0, nerve: 0.5, next: random(), thinksAt: 0, beat: random() * 100,
      skilled: (skill('Running') + skill('Luck')) / 2, doom: null, out: null, lamp: null, bumpedAt: -Infinity, gone: false,
    };
    // They start where they stand.
    r.nerve = clamp((r.s - PEN.gate - NEAREST) / this.crowd(Math.max(14, this.runners.length)), 0, 1);
    this.runners.push(r);
    this.alive.push(r);
    this.bulls = Math.max(this.bulls, herdOf(this.runners.length));
  }

  get left() { return this.alive.length; }

  /** The last three, all in one picture, because the bulls can get the next two within a second of each other. */
  get climax(): Climax | null {
    if (this.part !== 'ring' || this.result || this.alive.length > 3 || !this.alive.length) return null;
    return { ids: this.alive.map((r) => r.c.id), within: this.alive.length === 2 ? 1 : 2 };
  }

  /** How long a crowd gets, in metres. */
  private crowd(people: number) { return 7 + people * ROOM; }

  /** Whether somebody who wants to cross the street here should wait until the bulls have gone by. */
  blocks(from: { x: number; z: number }, to: { x: number; z: number }): boolean {
    const { time } = this.host;
    if (time < this.opens || time > this.inside + 4) return false;
    const next = routeAt(to.x, to.z, 2.6), herd = herdAt(this.legs, time).s;
    if (!next || next.s < herd - 14 || next.s > herd + 26) return false;
    return !routeAt(from.x, from.z, 2.6);
  }

  // --- The run --------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host, herd = herdAt(this.legs, time);
    if (this.part === 'land' && time >= this.opens - 3.6) this.go('ready');
    else if (this.part === 'ready' && time >= this.opens) this.go('away');
    else if (this.part === 'away' && time >= this.opens + 4.5) this.go('run');
    else if (this.part === 'run' && time >= this.inside) this.go('ring');
    this.sortOut();
    this.charges = this.charges.filter((c) => c.stays || time < c.at + c.takes + 3.4);
    if (!this.winner) this.thinOut(herd.s);
    for (const r of this.runners) if (!r.gone && r.p.task === 'playing') this.move(r, herd, dt);
    if (time > this.opens) this.trample();
    for (const r of this.runners) if (!r.gone && r.p.task === 'playing') {
      this.show(r, herd.s);
      // Whoever was tossed or trampled doesn't get up any more.
      if (r.task === 'lie') this.host.die(r.p);
    }
    this.sendOff(herd.s);
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look(herd);
    }
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  /** Who is near whom. */
  private sortOut() {
    this.cells.clear();
    for (const r of this.alive) {
      const key = cellOf(r.s, r.u), cell = this.cells.get(key);
      if (cell) cell.push(r);
      else this.cells.set(key, [r]);
    }
  }

  private *near(r: Runner) {
    const s = Math.floor(r.s), u = Math.floor(r.u);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.cells.get((s + i) * 64 + u + j + 32) ?? []) if (o !== r) yield o;
  }

  // --- Who goes next ----------------------------------------------------------

  /** Draws lots whenever there are more people left than there should be by now. */
  private thinOut(herd: number) {
    const { host: { time, random }, alive, runners } = this;
    if (time < this.opens + 3 || alive.length < 2) return;
    const free = alive.filter((r) => r.task === 'run' && !r.doom);
    if (time > this.inside) {
      // The last few, one at a time, once everybody has had a look at them.
      if (time < this.inside + 2.5) return;
      if (time < this.nextCharge || free.length < 2) return;
      const many = Math.max(1, Math.floor((free.length - 1) / 4));
      for (let k = 0; k < many; k++) {
        const r = this.draw(free, () => 1);
        free.splice(free.indexOf(r), 1);
        if (random() < 0.3 && r.s > LOOP) this.leave(r, 'fence', null);
        else this.charge(r, herd);
      }
      this.nextCharge = time + between(random, ...IN_THE_RING) * (free.length > 8 ? 0.6 : 1);
      return;
    }
    // After the flowers, the first charge comes as soon as they have had enough.
    if (!this.wokenUp && time > this.goesOn - 0.6) {
      this.wokenUp = true;
      const nearest = free.reduce((a, b) => (b.s < a.s ? b : a), free[0]);
      if (nearest && free.length > 2) this.charge(nearest, herd);
      return;
    }
    const n = runners.length, last = Math.min(LAST, n - 1), done = clamp((herd + 6) / (LOOP - 12), 0, 1);
    const goal = last + Math.floor((n - last) * (1 - done) ** EARLY);
    let spare = free.length - goal;
    // With a big crowd people go in handfuls. The more of them there are, the more hands there are to do it.
    for (let tries = 0; spare > 0 && tries < 12; tries++) {
      // At first anybody can go, or those at the back of a long crowd would never have a chance.
      const start = time < this.opens + 28;
      const r = this.draw(free, (o) => (isBad(o.s) ? 0 : start || o.s - herd < 20 ? 1 : 0.3));
      const gap = r.s - herd, lamp = this.lamps.find((l) => l.free && l.s > r.s + 1 && l.s < r.s + 9 && Math.abs(l.u - r.u) < 6);
      const dice = random();
      const busy = this.charges.filter((c) => time < c.at + c.takes + 1).length;
      if (gap < 15 && gap > 1 && busy < Math.max(1, this.bulls / 3) && dice < 0.55) this.charge(r, herd);
      else if (lamp && dice > 0.35 && dice < 0.75) { r.lamp = lamp; lamp.free = false; this.leave(r, 'climbed', null); }
      else if (gap < 20 && (dice < 0.35 || dice > 0.88)) this.leave(r, 'fell', null);
      else this.leave(r, 'dived', null);
      free.splice(free.indexOf(r), 1);
      spare--;
      // Fear is catching.
      if (r.task !== 'dive' && r.task !== 'tumble') continue;
      for (const o of this.near(r)) if (spare > 0 && n > 60 && random() < 0.5 && o.task === 'run' && !o.doom && free.includes(o)) {
        this.leave(o, r.task === 'dive' ? 'dived' : 'fell', null);
        free.splice(free.indexOf(o), 1);
        spare--;
      }
    }
  }

  private draw(from: Runner[], more: (r: Runner) => number): Runner {
    // A small edge at every draw adds up, and a big crowd has more draws.
    const edge = Math.log(SKILLED) / Math.log(Math.max(6, this.runners.length));
    const weights = from.map((r) => (1 - edge * r.skilled) * more(r) + 1e-9);
    let left = this.host.random() * weights.reduce((a, b) => a + b, 0);
    return from[weights.findIndex((w) => (left -= w) <= 0)] ?? from[from.length - 1];
  }

  /** A bull that has nothing to do goes after somebody. */
  private charge(r: Runner, herd: number, stays = false) {
    const { time, random } = this.host, takes = between(random, ...CHARGE);
    const idle = Array.from({ length: this.bulls }, (_, i) => i).filter((i) => !this.charges.some((c) => c.bull === i));
    // The winner waits until one of them is free.
    if (!idle.length) return stays ? undefined : this.leave(r, 'dived', null);
    // Mostly from the front rows.
    const bull = idle[Math.floor(random() * Math.min(idle.length, 4))];
    const u = clamp(r.u, -HALF + 0.4, HALF - 0.4);
    // They keep their distance from the herd until it gets there, so that it's known now where that will be.
    this.charges.push({ bull, at: time, takes, reach: r.s - herd - (stays ? 0.5 : 0.7), u: stays ? u + (r.u > 0 ? -1.75 : 1.75) : u, id: r.c.id, stays });
    if (!stays) r.doom = { at: time + takes, bull };
  }

  /** Somebody is out. What they do next depends on how. */
  private leave(r: Runner, how: Way, by: number | null) {
    const { time, random } = this.host;
    r.doom = null;
    r.out = { at: time, how, by };
    this.alive.splice(this.alive.indexOf(r), 1);
    this.out.push(r);
    const name = by === null ? '' : BULLS[by];
    const ring = r.s > LOOP - 6;
    switch (how) {
      case 'tossed': {
        const takes = between(random, 1.35, 1.7), far = between(random, 4, 7);
        r.task = 'fly';
        r.rise = (GRAVITY * takes) / 2;
        r.air = 0.01;
        r.v = far / takes;
        // Off the street, so that nobody comes down in front of the others, or over the fence and into the arms of the front row.
        r.w = ((ring ? ALLEY : (r.u || random() - 0.5) > 0 ? HALF + 0.3 : -HALF - 0.3) - r.u) / takes;
        this.tossed.unshift({ id: r.c.id, at: time });
        this.tossed.length = Math.min(this.tossed.length, 8);
        this.host.tell(lineFor(r.c), [r.c], `was tossed ${ring ? 'over the fence' : 'in the air'} by ${name} in the bull run`, { group: 'bull-toss', plural: 'were tossed in the air in the bull run' });
        break;
      }
      case 'fell':
        r.task = 'tumble';
        r.until = time + between(random, 0.9, 1.4);
        r.w = between(random, -0.8, 0.8);
        this.host.tell(lineFor(r.c), [r.c], 'tripped in front of the bulls', { group: 'bull-fall', plural: 'tripped in front of the bulls' });
        break;
      case 'climbed':
        r.task = 'reach';
        this.host.tell(lineFor(r.c), [r.c], 'went up a lamp post to get away from the bulls', { group: 'bull-lamp', plural: 'went up lamp posts to get away from the bulls' });
        break;
      case 'fence':
        r.task = 'dive';
        this.host.tell(lineFor(r.c), [r.c], 'jumped over the fence of the Bullring to get away from the bulls', { group: 'bull-fence', plural: 'jumped over the fence of the Bullring' });
        break;
      default:
        r.task = 'dive';
        this.host.tell(lineFor(r.c), [r.c], 'dived into a doorway in the bull run', { group: 'bull-dive', plural: 'dived into doorways in the bull run' });
    }
    if (this.alive.length === 1) this.win(this.alive[0]);
  }

  private win(r: Runner) {
    this.winner = r;
    r.task = 'won';
    r.doom = null;
    this.charges = this.charges.filter((c) => c.id !== r.c.id);
    comeToRest(this.legs, this.host.time);
    this.result = { places: [r, ...this.out.slice().reverse()].map((o) => [o.c]), won: 'won the bull run', note: 'The last one running' };
    for (const o of this.runners) this.host.gain(o.c, 'Running', 1 + 2 * clamp(o.s / LOOP, 0, 1));
  }

  // --- How they move ----------------------------------------------------------

  private move(r: Runner, herd: { s: number; v: number }, dt: number) {
    const { time } = this.host;
    if (r.task !== 'cling' && r.task !== 'reach' && (r.air > 0 || r.rise > 0)) {
      r.rise -= GRAVITY * dt;
      r.air = Math.max(0, r.air + r.rise * dt);
      if (r.air === 0) r.rise = 0;
    }
    switch (r.task) {
      case 'wait':
        if (time > this.opens + 0.3 + (r.beat % 0.6)) r.task = 'run';
        return;
      case 'run': return this.run(r, herd, dt);
      case 'won': return this.stand(r, herd, dt);
      case 'fly':
        r.s += r.v * dt;
        r.u += r.w * dt;
        if (r.air > 0) return;
        r.v = r.w = 0;
        this.land(r);
        r.task = 'lie';
        return;
      case 'tumble':
        r.v = Math.max(0.6, r.v - 3 * dt);
        r.s += r.v * dt;
        r.u = clamp(r.u + r.w * dt, -HALF, HALF);
        if (time < r.until) return;
        r.v = r.w = 0;
        r.task = 'lie';
        return;
      case 'dive': return this.dive(r, dt);
      case 'reach': case 'cling': return this.climb(r, herd.s, dt);
    }
  }

  private run(r: Runner, herd: { s: number; v: number }, dt: number) {
    const { time, random } = this.host;
    if (time > r.thinksAt) {
      r.thinksAt = time + between(random, 5, 11);
      // Bold people want to feel the breath on their necks.
      r.next = clamp(random() * 1.1 - r.c.temperament.bold / 700, 0, 1);
    }
    r.nerve += (r.next - r.nerve) * Math.min(1, dt / 3.5);
    // At the flowers the boldest go and have a look.
    const calm = herd.v < 1.5 && time > this.stops - 1 && time < this.goesOn - 0.4;
    const wish = NEAREST + (calm ? 0.8 : 0) + r.nerve * this.crowd(this.alive.length) * (calm ? 0.8 : 1);
    const goal = herd.s + wish - r.s;
    let v = r.doom ? herd.v + 0.1 * goal : clamp(herd.v * (goal > -14 ? 1 : 0) + goal * 0.55, calm ? -1.4 : 0, FASTEST);
    // Somebody right in front of them is in the way, unless the horns are nearer.
    let push = 0;
    for (const o of this.near(r)) {
      const ds = o.s - r.s, du = o.u - r.u;
      if (Math.abs(du) > 0.8 || Math.abs(ds) > 1) continue;
      push -= Math.sign(du || r.beat - o.beat) * (0.8 - Math.abs(du)) * 2.2;
      if (ds > 0.15 && Math.abs(du) < 0.4) v = Math.min(v, Math.max(o.v * 0.97, herd.s > r.s - 5 ? 3 : 0));
    }
    // Out of the way of whichever bull comes up behind.
    if (!r.doom && r.s - herd.s < 16) for (const b of this.herd) {
      const ds = r.s - b.s, du = r.u - b.u;
      if (ds < -1.5 || ds > (b.rage ? 7 : 2.8) || Math.abs(du) > 1.35) continue;
      const side = r.u > HALF - 0.7 ? -1 : r.u < -HALF + 0.7 ? 1 : Math.sign(du || r.beat % 2 - 1);
      push += side * 3.4;
      if (ds < 2.4) v = Math.max(v, Math.min(FASTEST, herd.v + 1.6));
    }
    if (r.doom) push += -r.u * 0.2;
    else push += (Math.sin(time * 0.35 + r.beat) * (HALF - 0.6) - r.u) * 0.14;
    r.v += (v - r.v) * Math.min(1, dt * (r.doom ? 5 : 2.8));
    r.w += (clamp(push, -3, 3) - r.w) * Math.min(1, dt * 5);
    r.s += r.v * dt;
    r.u = clamp(r.u + r.w * dt, -HALF, HALF);
  }

  /** Into the nearest doorway, or over the fence of the ring. */
  private dive(r: Runner, dt: number) {
    const { time } = this.host, ring = r.s > LOOP - 6;
    const side = r.u >= 0 ? 1 : -1, goal = ring ? ALLEY : side * (HALF + 0.35);
    r.v = Math.max(0, r.v - (ring ? 2.5 : 4.5) * dt);
    r.w = clamp((goal - r.u) * 5, -4, 4);
    const was = r.u;
    r.s += r.v * dt;
    r.u += r.w * dt;
    const jump = FENCE - 1.5;
    if (ring && was < jump && r.u >= jump) { r.rise = 5.4; r.air = 0.01; }
    if (r.air > 0) return;
    if (Math.abs(goal - r.u) > 0.15 && time < r.out!.at + 3) return;
    this.land(r);
    r.v = r.w = 0;
    r.task = 'look';
  }

  private climb(r: Runner, herd: number, dt: number) {
    const { time } = this.host, lamp = r.lamp!, side = Math.sign(lamp.u);
    if (r.task === 'reach') {
      const ds = lamp.s - r.s, du = lamp.u - side * 0.36 - r.u, far = Math.hypot(ds, du), v = Math.min(6.4, far / Math.max(dt, 0.01));
      r.v = far > 0.05 ? (ds / far) * v : 0;
      r.w = far > 0.05 ? (du / far) * v : 0;
      r.s += r.v * dt;
      r.u += r.w * dt;
      if (far > 0.25) return;
      r.v = r.w = 0;
      r.task = 'cling';
      r.until = Infinity;
      return;
    }
    // Up, and down again once the last bull has gone by.
    if (r.until === Infinity && herd > r.s + 26) r.until = time;
    const goal = r.until === Infinity ? 1.55 : 0;
    r.air += clamp(goal - r.air, -1.6 * dt, 2.2 * dt);
    if (goal || r.air > 0) return;
    r.lamp!.free = true;
    r.task = 'look';
  }

  /** The winner comes to a stop in front of the herd. */
  private stand(r: Runner, herd: { s: number; v: number }, dt: number) {
    const { time } = this.host, goal = Math.max(r.s, herd.s + 5 + herd.v * 1.4);
    const s = clamp((goal - r.s) * 1.5, 0, 5), u = clamp(-r.u * 1.2, -1.5, 1.5);
    r.v = s; r.w = u;
    r.s += s * dt;
    r.u += u * dt;
    if (r.until === 0) r.until = time + 1.4;
    if (time < r.until) this.faces = onRoute(r.s, r.u).heading;
    // One of them comes and stands beside them. It was never about the horns.
    if (time > r.until && !this.charges.some((c) => c.stays) && herd.v < 0.2) this.charge(r, herd.s, true);
  }

  /** Off anything that stands beside the street. */
  private land(r: Runner) {
    if (r.s > LOOP - 6) return;
    const { ground } = this.host;
    for (let k = 0; k < 8; k++) {
      const { x, z } = onRoute(r.s, r.u);
      if (ground.at(x, z) !== null) return;
      r.u *= 0.93;
    }
  }

  /** The bulls, as they are now. */
  private herd: { s: number; u: number; rage: number }[] = [];

  /** Horns meet people. */
  private trample() {
    const { time } = this.host;
    this.herd = Array.from({ length: this.bulls }, (_, i) => bullAt(this.legs, this.charges, i, time));
    for (const r of this.alive.slice()) {
      if (this.winner) return;
      if (r.doom) {
        if (time >= r.doom.at) this.leave(r, 'tossed', r.doom.bull);
        continue;
      }
      if (r.task !== 'run' || time - r.bumpedAt < 1.5) continue;
      const b = this.herd.find((o) => Math.abs(r.s - o.s) < BULL.long && Math.abs(r.u - o.u) < BULL.wide + 0.2);
      if (!b) continue;
      // Shouldered aside, which only looks dangerous.
      r.bumpedAt = time;
      r.w = (r.u > b.u ? 1 : -1) * 3.4;
      r.v = Math.max(r.v, 6.4);
    }
  }

  /** Whoever has been out for a while goes back to their own life, unless the end is near. */
  private sendOff(herd: number) {
    const { time } = this.host;
    if (this.winner) return;
    for (const r of this.out) {
      // From the ring they don't want to miss the end.
      if (r.gone || r.s > RING_GATE - 4 || r.task !== 'look' || time < r.out!.at + LOOKS_ON || herd < r.s + 22) continue;
      r.gone = true;
      r.p.held = undefined;
      r.p.inTown = true;
      this.host.letGo(r.p);
    }
  }

  /** Puts somebody where they are on the way, in the right pose. */
  private show(r: Runner, herd: number) {
    const { p, c } = r, { time } = this.host, { x, y, z, heading } = onRoute(r.s, r.u);
    if (r.task === 'wait') {
      p.speed = 0;
      p.pose = time > this.opens - 0.2 ? 'panic' : Math.sin(time * 0.9 + r.beat) > 0.75 ? 'cheer' : 'stand';
      return;
    }
    c.x = x;
    c.z = z;
    c.y = y + r.air;
    const speed = Math.hypot(r.v, r.w), gap = r.s - herd;
    p.speed = r.task === 'fly' || r.task === 'cling' ? 0 : speed;
    const back = heading + Math.PI, way = heading - Math.atan2(r.w, Math.abs(r.v) < 0.8 ? 0.8 : r.v);
    const [pose, doing, face] = this.poseOf(r, gap, speed, back, way);
    p.pose = pose;
    p.doing = doing;
    if (face !== null) c.heading = turnTo(c.heading, face, 0.28);
  }

  private poseOf(r: Runner, gap: number, speed: number, back: number, way: number): [Pose, string, number | null] {
    const { time } = this.host, passing = gap < 16 && gap > -22, mood = r.beat % 4;
    switch (r.task) {
      case 'run':
        if (speed < 0.9) return [gap > 26 ? (Math.sin(time + r.beat) > 0.4 ? 'cheer' : 'stand') : gap < 7 ? 'guard' : mood < 1.4 ? 'egg-on' : 'stand', 'waiting for the bulls to come', back];
        if (time - r.bumpedAt < 0.7) return ['wobble', 'running from the bulls', way];
        return [gap < 9 || mood < 1 ? 'panic' : 'run', r.doom ? `running from ${BULLS[r.doom.bull]}` : 'running from the bulls', way];
      case 'fly': return ['tumble', 'flying through the air', way];
      case 'tumble': return ['tumble', 'tripping in front of the bulls', way];
      case 'lie': return ['out-cold', 'out of the bull run', null];
      case 'dive': return [r.out!.how === 'fence' ? 'panic' : 'run', r.out!.how === 'fence' ? 'jumping over the fence' : 'diving into a doorway', way];
      case 'reach': return ['panic', 'looking for a lamp post', way];
      case 'cling': return ['cling', 'up a lamp post', Math.atan2(r.lamp!.x - r.c.x, r.lamp!.z - r.c.z)];
      case 'won': return speed > 0.7 ? ['run', 'the last one running', way] : ['cheer', 'side by side with a bull', this.faces];
      default: {
        // Against the wall, looking at whatever goes by.
        const across = back + (r.u > 0 ? -1 : 1) * (Math.PI / 2);
        if (r.s > LOOP - 6) return [mood < 1 ? 'film' : 'cheer', 'behind the fence of the Bullring', across];
        if (passing) return [mood < 1.5 ? 'panic' : 'hide', 'keeping very still in a doorway', across];
        return [mood < 2.4 ? 'film' : 'cheer', 'watching the bulls go by', across];
      }
    }
  }

  // --- What there is to see -----------------------------------------------

  private look(herd: { s: number; v: number }) {
    const { host: { time }, alive } = this;
    const spots: GameSpot[] = [];
    const add = (kind: string, subjects: Runner[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: subjects.map((r) => r.c.id), score, caption, title, seconds: LOOK[kind] });
    const n = alive.length, known = (r: Runner) => (r.c.userId ? 6 : 0);
    if (time > this.opens + 3) {
      const first = this.charges.find((c) => !c.stays);
      for (const c of this.charges) {
        const r = alive.find((o) => o.c.id === c.id);
        if (!r || c.stays || time > c.at + c.takes) continue;
        const title = this.part === 'ring' && n <= 3 ? { text: 'Round and round', note: 'The last one still running wins' }
          : c === first && time > this.goesOn - 1 && time < this.goesOn + 3 ? { text: 'They are not happy', note: 'Run!' } : undefined;
        // What the bulls do next matters to everybody, so this title may follow the one about the flowers.
        add('charge', [r], title ? 92 : 84 + known(r) / 2 + (n < 6 ? 8 : 0), `${BULLS[c.bull]} is after ${r.c.name}`, title);
      }
      const byGap = alive.filter((r) => r.task === 'run' && r.s > herd.s).sort((a, b) => a.s - b.s);
      const [near] = byGap;
      if (herd.v < 0.5 && time > this.stops && time < this.goesOn) add('flowers', near ? [near] : [], 86, near ? `${near.c.name} goes to have a look` : 'The bulls have found the flowers', { text: 'The bulls have stopped', note: 'There are flowers by the town hall' });
      else if (near) add('daring', [near], 48 + known(near), `${near.c.name} is ${Math.max(1, Math.round(near.s - herd.s))} metres in front of the horns`);
      if (this.part === 'ring' && n > 1) add('ring', byGap.slice(0, 2), 80, `${n} are left, and there is no way out`);
      const head = byGap[byGap.length - 1];
      if (head && n > 5) add('front', [head], 26, `${head.c.name} isn't waiting for anybody`);
    }
    for (const r of this.out.slice(-24).reverse()) {
      const { at, how, by } = r.out!, age = time - at;
      if (spots.length > 10 || r.gone) continue;
      if (how === 'tossed' && age < 2.6) add('toss', [r], 88 + known(r) / 2, `${BULLS[by!]} got ${r.c.name}`);
      else if (how === 'climbed' && r.task === 'cling' && r.until === Infinity && r.s > herd.s - 16 && r.s < herd.s + 16) add('lamp', [r], 60 + known(r), `${r.c.name} prefers to watch from up here`);
      else if (how === 'fell' && age < 2.2) add('fall', [r], 50 + known(r), `${r.c.name} went down in front of the bulls`);
      else if (how === 'dived' && age < 1.8) add('dive', [r], 42 + known(r), `${r.c.name} has seen enough`);
      else if (how === 'fence' && age < 3.5) add('fence', [r], 82, `${r.c.name} would rather sit with the audience`);
    }
    this.spots = spots.sort((x, y) => y.score - x.score);
  }

  board(): GameBoard {
    const { alive, out, host: { time } } = this, running = time > this.opens;
    const row = (r: Runner) => ({ name: r.c.name, player: r.c.userId !== null });
    const herd = herdAt(this.legs, time);
    const near = alive.slice().sort((a, b) => a.s - b.s).slice(0, 5);
    const TOLD: Record<Way, string> = { tossed: 'tossed', fell: 'tripped', dived: 'in a doorway', climbed: 'up a lamp', fence: 'over the fence' };
    // Players first, because it's their names that people look for.
    const worth = (r: Runner) => (r.c.userId ? 5 : 0) + r.out!.at - time;
    return {
      name: 'Bull run', value: alive.length.toLocaleString('en'),
      note: this.winner ? `${this.winner.c.name} won` : !running ? 'The last one running wins' : herd.v < 0.5 && this.part === 'run' ? 'The bulls have stopped' : herd.s < RING_GATE ? `${Math.round(RING_GATE - herd.s)} m to the Bullring` : 'Round and round the ring',
      until: running ? 'still running' : 'runners',
      blocks: [
        { heading: 'Nearest to the horns', rows: running ? near.map((r) => ({ ...row(r), text: r.doom ? 'watch out!' : `${Math.max(1, Math.round(r.s - herd.s))} m` })) : [] },
        { heading: 'Latest out', rows: out.slice(-40).filter((r) => time - r.out!.at < 8).sort((a, b) => worth(b) - worth(a)).slice(0, 4).map((r) => ({ ...row(r), text: TOLD[r.out!.how] })) },
      ],
    };
  }

  facts(): BullFacts {
    const { opens, legs, bulls, charges, alive, tossed, winner } = this;
    let front = 0, back = Infinity;
    for (const { s } of alive) { front = Math.max(front, s); back = Math.min(back, s); }
    return { opens, legs, bulls, charges, front, back: Math.min(back, front), tossed, winner: winner?.c.id ?? null };
  }
}

const cellOf = (s: number, u: number) => Math.floor(s) * 64 + Math.floor(u) + 32;
