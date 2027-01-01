import type { GameBoard } from '../../../shared';
import { newBody, Pack, place, poseOf, type Body } from '../../run/pack';
import { ahead, halfAt, HOME_STRAIGHT, HURDLES, LAP, onTrack } from '../../run/track';
import { PLACE_NAMES } from '../../../shared/layout';
import { ordinal } from '../../sim/prizes';
import { between } from '../../sim/rng';
import { turnTo } from '../../sim/turn';
import { lineFor, type Climax, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';

/**
 * The town race: one lap of the running track, past every side of the town, over the hurdles and over whoever didn't clear them.
 * Bold people go out too fast and pay for it, patient ones keep something for the end, and whoever has fallen behind gets a little help.
 * Now and then a train comes through, and everybody who isn't across yet has to wait for it together.
 * How people run, fall and get past each other is the same as in training: see run/pack.ts. No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds from the start of the game until people run. Before that they are still landing. The last three are counted down. */
export const GO = 9;
/** Metres per second, before anything else. */
const PACE: [number, number] = [5.12, 5.38];
/** How much faster the boldest set out than they finish, and the other way round for the most careful. */
const NERVE = 0.07;
/** Good and bad spells of a quarter of a minute or so. */
const SPELL = 0.06;
/** How much faster somebody runs who is this many metres behind the third. */
const CATCH_UP = 0.17, BEHIND = 60;
/** The chance to trip at a hurdle, for whoever leads and for whoever is last. */
const TRIPS_FIRST = 0.13, TRIPS_LAST = 0.05;
/** The chance of a stitch in every lap, what it does to their speed, and for how many seconds. */
const STITCH = 0.12, STITCHED = 0.62, STITCH_LASTS = 5;
/** How much anybody can still find for the sprint home. */
const SPRINT: [number, number] = [0.02, 0.16];
/** The most that skills do, at 1000: Running makes people this much faster, and Luck saves this share of the trips. */
const TILT = 0.005, LUCK = 0.1;
/** The result stands once three are home, or this many seconds after the first. */
const MEDALS = 6;
/** How many stand next to each other at the start, and how many rows there are before a huge field gets another layer. */
const ABREAST = 11, ROWS = 48;

interface Racer extends Body {
  p: Player;
  pace: number;
  /** From -1, who saves it all for later, to 1, who doesn't think of later. */
  nerve: number;
  sprint: number;
  skilled: number; lucky: number;
  /** Where on the lap a stitch gets them, or infinity, and until when they have it. */
  stitchAt: number;
  stitchUntil: number;
  startsAt: number;
  /** Place in the race right now, from 0, and what it was some seconds ago. */
  rank: number;
  was: number;
  /** Once over the line. */
  place: number | null;
  slot: { s: number; u: number } | null;
}

interface Wipeout { r: Racer; at: number; by: Racer | null }

/** What the cameras and the sound get. */
export interface RaceFacts {
  /** Game time that the race starts. */
  goAt: number;
  /** The three in front, best first. */
  front: number[];
  /** Metres that the first has run. */
  lead: number;
  /** Game time that the first crossed the line. */
  wonAt: number | null;
}

export const RACE: GameRules = {
  id: 'race', fewest: 14, home: 'walk',
  meet(i, host): Meeting {
    // Shoulder to shoulder behind the line, the first to enter in front.
    const { s, u } = gridAt(i), { x, z, heading } = onTrack(s, u);
    return { x, y: 0, z, node: host.nodeBy(x, z), heading };
  },
  start: (host, players) => new Race(host, players),
};

/** The place on the starting grid. Nobody knows yet how many will come. */
function gridAt(i: number) {
  const row = Math.floor(i / ABREAST), column = i % ABREAST, layer = Math.floor(row / ROWS);
  // From the middle outwards.
  const u = Math.ceil(column / 2) * (column % 2 ? 1 : -1) * 0.76;
  return { s: -1.2 - (row % ROWS) - (layer % 2) * 0.5, u: u + (row % 2 ? 0.2 : -0.2) };
}

export class Race implements Game {
  part = 'line-up';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly runners: Racer[] = [];
  /** How often somebody else took the lead. */
  leadChanges = 0;
  private goAt: number;
  private pack: Pack<Racer>;
  private order: Racer[] = [];
  private home: Racer[] = [];
  /** How many have gone to stand on the left and on the right beyond the line. */
  private standing = [0, 0];
  private wipeouts: Wipeout[] = [];
  private wonAt: number | null = null;
  private nextLook = 0;
  private nextRemember = 0;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    this.goAt = host.time + GO;
    this.pack = new Pack(host, (r, by) => this.fell(r, by));
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random } = this.host, { c } = p, i = this.runners.length, { s, u } = gridAt(i);
    const skill = (name: 'Running' | 'Luck' | 'Toughness') => this.host.skill(c, name);
    p.place = PLACE_NAMES.track;
    p.held = null;
    p.doing = 'at the start of the town race';
    const r: Racer = {
      ...newBody(c, s, u, skill('Toughness') / 2, random),
      p, pace: between(random, ...PACE), nerve: Math.max(-1, Math.min(1, (c.temperament.bold - c.temperament.patient) / 150 + between(random, -0.4, 0.4))), sprint: between(random, ...SPRINT),
      skilled: skill('Running') / 1000, lucky: skill('Luck') / 1000,
      stitchAt: random() < STITCH ? between(random, 0.2, 0.85) * LAP : Infinity, stitchUntil: 0,
      startsAt: this.goAt + random() * 0.35 + Math.min(4, Math.floor(i / ABREAST) * 0.06), rank: i, was: i, place: null, slot: null,
    };
    this.runners.push(r);
    this.order.push(r);
  }

  get left() { return this.runners.length - this.home.length; }

  /** The home straight, from when whoever leads comes onto it until the medals are decided. */
  get climax(): Climax | null {
    if (this.part !== 'race' || this.result) return null;
    const [a, ...rest] = this.order.filter((r) => r.place === null), toGo = LAP - (a?.s ?? 0), close = a ? [a, ...rest.slice(0, 3).filter((r) => a.s - r.s < 12)] : [];
    if (this.wonAt !== null) return { ids: [this.home[0], ...close].map((r) => r.c.id), within: 0 };
    return toGo < HOME_STRAIGHT ? { ids: close.map((r) => r.c.id), within: toGo / PACE[1] } : null;
  }

  // --- The race -----------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    if (this.part === 'line-up' && time >= this.goAt - 3.6) this.go('ready');
    else if (this.part === 'ready' && time >= this.goAt) this.go('away');
    else if (this.part === 'away' && time >= this.goAt + 4.5) this.go('race');
    this.sortOut();
    const third = this.order[Math.min(this.order.length - 1, 2)].s;
    for (const r of this.runners) if (r.p.task === 'playing') this.steer(r, third, dt);
    this.pack.step(this.runners, dt);
    // Several can cross the line in the same step. Then the one who is furthest past it was first.
    const over = this.runners.filter((r) => r.p.task === 'playing' && r.place === null && r.s >= LAP).sort((a, b) => b.s - a.s);
    for (const r of over) this.arrive(r);
    if (over.length) this.sortOut();
    for (const r of this.runners) if (r.p.task === 'playing') this.show(r);
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
    if (!this.result && this.wonAt !== null && (this.home.length >= Math.min(3, this.runners.length) || time > this.wonAt + MEDALS)) this.finish();
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  /** Who is where in the race. */
  private sortOut() {
    const first = this.order[0];
    // Nearly in order already, which makes this quick.
    this.order.sort((a, b) => (a.place ?? 1e6) - (b.place ?? 1e6) || b.s - a.s);
    this.order.forEach((r, i) => { r.rank = i; });
    if (this.order[0] !== first && !this.home.length && this.order[0].s > 20) this.leadChanges++;
    if (this.host.time < this.nextRemember) return;
    this.nextRemember = this.host.time + 12;
    for (const r of this.runners) r.was = r.rank;
  }

  /** What they would like to do. Whether they can is up to the pack. */
  private steer(r: Racer, third: number, dt: number) {
    const { time } = this.host;
    if (r.place !== null) return this.celebrate(r, dt);
    if (r.task === 'off') {
      if (time < r.startsAt) return;
      r.task = 'run';
      r.v = 1.4;
    }
    if (r.s >= r.stitchAt) {
      r.stitchAt = Infinity;
      r.stitchUntil = time + STITCH_LASTS;
    }
    const done = Math.max(0, r.s) / LAP, toGo = LAP - r.s;
    const nerve = 1 + NERVE * r.nerve * (1 - 2 * done);
    const spell = 1 + SPELL * Math.sin(time * 0.31 + r.beat * 2);
    const help = 1 + CATCH_UP * Math.min(1, Math.max(0, third - r.s) / BEHIND);
    const sprint = toGo < HOME_STRAIGHT - 4 ? 1 + r.sprint * (1 - 0.5 * r.nerve) : 1;
    r.goal = r.pace * (1 + TILT * r.skilled) * nerve * spell * help * sprint * (time < r.stitchUntil ? STITCHED : 1);
    const back = this.order.length > 1 ? r.rank / (this.order.length - 1) : 0;
    // The first hurdle comes while they are all still in a heap, which does enough by itself. The last one comes with the line in sight.
    const last = r.rank < 4 && toGo < HOME_STRAIGHT + 12 ? 1.7 : 1;
    r.trips = (TRIPS_FIRST + (TRIPS_LAST - TRIPS_FIRST) * Math.min(1, back * 1.6)) * (1 - LUCK * r.lucky) * last;
  }

  private fell(r: Racer, by: Racer | null) {
    this.wipeouts.unshift({ r, at: this.host.time, by });
    this.wipeouts.length = Math.min(this.wipeouts.length, 24);
    if (r.falls === 1) this.host.tell(lineFor(r.c), [r.c], by ? `fell over ${by.c.name} in the town race` : 'did not quite clear a hurdle in the town race', { group: 'race-fall', plural: 'fell in the town race' });
  }

  private arrive(r: Racer) {
    const { time } = this.host;
    r.place = this.home.push(r);
    // Over the line on their belly counts too.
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
  private celebrate(r: Racer, dt: number) {
    if (r.task !== 'off') {
      // Still on the ground: first get up.
      if (r.task === 'run') r.task = 'off';
      return;
    }
    const ds = r.slot!.s - r.s, du = r.slot!.u - r.u, far = Math.hypot(ds, du);
    // They slow down over the last few metres.
    const v = Math.min(far / Math.max(dt, 0.01), Math.max(1.4, Math.min(4.6, far * 0.8)));
    r.air = r.rise = 0;
    if (far > 0.05) {
      r.s += (ds / far) * v * dt;
      r.u += (du / far) * v * dt;
    }
    r.v = far > 0.2 ? (ds / far) * v : 0;
    r.w = far > 0.2 ? (du / far) * v : 0;
  }

  /** Puts somebody where they are on the track, in the right pose. */
  private show(r: Racer) {
    const { p, c } = r, { time } = this.host;
    if (r.task === 'off' && r.place === null) {
      p.speed = 0;
      p.pose = time > this.goAt - 3.6 ? 'guard' : Math.sin(time * 0.9 + r.beat) > 0.75 ? 'cheer' : 'stand';
      p.doing = 'at the start of the town race';
      return;
    }
    const { heading } = c;
    place(r);
    const speed = p.speed = r.task === 'run' || r.task === 'off' ? Math.hypot(r.v, r.w) : 0;
    p.pose = poseOf(r);
    if (r.place !== null && r.task === 'off') {
      if (speed < 0.4) {
        // Back towards the line, except for the winner, who looks into the camera.
        c.heading = r.place === 1 ? onTrack(r.s, 0).heading : turnTo(heading, onTrack(r.s, 0).heading + Math.PI, 0.25);
        p.pose = 'cheer';
      }
      p.doing = r.place === 1 ? 'the winner of the town race' : 'cheering at the finish of the town race';
    } else p.doing = r.held ? 'waiting for the train in the town race' : r.task === 'run' ? 'running the town race' : 'face down in the town race';
  }

  // --- What there is to see -----------------------------------------------

  private look() {
    const { time } = this.host, { order, home } = this;
    const spots: GameSpot[] = [];
    const racing = order.filter((r) => r.place === null && r.p.task === 'playing' && r.task !== 'off');
    const [a, b] = racing;
    const add = (kind: string, subjects: Racer[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: subjects.map((r) => r.c.id), score, caption, title });
    if (this.part === 'race' && a) {
      const toGo = LAP - a.s, gap = b ? a.s - b.s : 0;
      if (home.length) add('line', [home[0]], 96, `${home[0].c.name} is first over the line`);
      else if (toGo < 46) add('sprint', b && gap < 7 ? [a, b] : [a], 92, b && gap < 7 ? `${a.c.name} or ${b.c.name}?` : `${a.c.name} is nearly there`, { text: 'The home straight', note: b && gap < 12 ? 'Anybody can still win this' : `${a.c.name} is ${Math.round(gap)} metres ahead` });
      else if (a.held) add('train', b?.held ? [a, b] : [a], 84, `${a.c.name} has to wait for the train`, { text: 'Mind the train!', note: 'And the others are catching up' });
      else if (b && gap < 2.5) add('lead', [a, b], 54, `${a.c.name} and ${b.c.name} are neck and neck`);
      else add('lead', [a], 46, b ? `${a.c.name} leads by ${Math.round(gap)} metres` : `${a.c.name} leads`);
      if (!home.length && !a.held) {
        const next = Math.min(...HURDLES.map((h) => ahead(a.s, h)));
        if (next > 5 && next < 15) add('hurdle', [a], 60, `${a.c.name} is the first to the next hurdle`);
        const stuck = racing.find((r) => r.held);
        if (stuck) add('train', [stuck], 62, `${stuck.c.name} has to wait for the train`);
      }
      const n = this.runners.length;
      const climber = racing.filter((r) => r.task === 'run' && r.was - r.rank > Math.max(3, n * 0.12) && r.rank < n * 0.4).sort((x, y) => y.was - y.rank - (x.was - x.rank))[0];
      if (climber) add('climb', [climber], 57, `${climber.c.name} was ${ordinal(climber.was + 1)}, and is ${ordinal(climber.rank + 1)} now`);
      const sore = racing.find((r) => time < r.stitchUntil && r.rank < 8);
      if (sore) add('stitch', [sore], 50, `${sore.c.name} has a stitch`);
      const last = racing[racing.length - 1];
      if (racing.length > 4) add('last', [last], 18, `${last.c.name} is last, but still going`);
    }
    for (const { r, at, by } of this.wipeouts.slice(0, 12)) {
      if (time - at > 2.2 || r.place !== null || spots.length > 9) continue;
      const pile = this.wipeouts.filter((w) => time - w.at < 2.2 && Math.abs(w.r.s - r.s) < 6).length;
      // Nobody should miss the first one over the line for it.
      if (a && LAP - a.s < 24) continue;
      add('tumble', [r], 44 + Math.min(4, pile) * 6 + (r.rank < 5 ? 16 : 0) + (r.c.userId ? 6 : 0), pile > 2 ? `${pile} people went down together` : by ? `${r.c.name} fell over ${by.c.name}` : `${r.c.name} didn't quite clear that hurdle`);
    }
    this.spots = spots.sort((x, y) => y.score - x.score);
  }

  private finish() {
    // Whoever is still on the way is ranked by how far round they are.
    this.result = { places: this.order.map((r) => [r.c]), won: 'won the town race', note: 'First all the way round the town' };
    for (const r of this.runners) {
      this.host.gain(r.c, 'Running', 1.5 + 2 * Math.min(1, Math.max(0, r.s) / LAP));
      if (r.falls) this.host.gain(r.c, 'Toughness', Math.min(3, r.falls) * 0.5);
    }
  }

  board(): GameBoard {
    const { order, home, runners, host: { time } } = this, first = order[0], running = time > this.goAt + 1;
    const row = (r: Racer) => ({ name: r.c.name, player: r.c.userId !== null });
    const down = (r: Racer) => r.task === 'tumble' || r.task === 'lie' || r.task === 'rise';
    const lead = Math.max(first.s, 0);
    return {
      name: 'Town race',
      value: home.length ? (this.result ? 'Over' : 'Finish!') : running ? `${Math.max(1, Math.round(LAP - lead))} m` : runners.length.toLocaleString('en'),
      note: home.length ? `${home[0].c.name} won` : running ? `${first.c.name} leads` : 'One lap round the town',
      until: home.length ? '' : running ? 'to go' : 'runners',
      blocks: [
        {
          heading: home.length ? 'At the finish' : 'In front',
          rows: !running ? [] : order.slice(0, 5).map((r, i) => ({
            rank: `${i + 1}`, ...row(r),
            text: r.place !== null ? 'home' : down(r) ? 'down!' : r.held ? 'the train!' : i === 0 ? 'leads' : `${Math.max(1, Math.round(lead - r.s))} m behind`,
          })),
        },
        { heading: 'Latest falls', rows: home.length ? [] : this.latestFalls().map(({ r }) => ({ ...row(r), text: `fall ${r.falls}` })) },
      ],
    };
  }

  /** Players first, because it's their names that people look for. */
  private latestFalls() {
    const { time } = this.host;
    const worth = (w: Wipeout) => (w.r.c.userId ? 4 : 0) + w.at - time;
    return this.wipeouts.filter((w) => time - w.at < 6).sort((a, b) => worth(b) - worth(a)).slice(0, 4);
  }

  facts(): RaceFacts {
    return { goAt: this.goAt, front: this.order.slice(0, 3).map((r) => r.c.id), lead: this.order[0].s, wonAt: this.wonAt };
  }
}
