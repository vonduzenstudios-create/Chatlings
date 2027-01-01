import { PRIORITY, type GameBoard, type Vec3 } from '../../../shared';
import type { Character } from '../../sim/character';
import { between, pick, shuffled } from '../../sim/rng';
import { knack } from '../../sim/skills';
import { bySize, SIZES } from '../../sim/sizes';
import { IN_FRONT, roundTheMonument } from '../../sim/monument';
import { FOUNTAIN, SQUARE } from '../../sim/world';
import { lineFor, type Exit, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Player } from '../game';
import { onRoad } from '../../brawl/ground';
import { findPlaces, type HidingPlace } from './places';

/**
 * Hide and seek. One person counts at the monument while everybody else runs off to hide. Whoever gets found takes a
 * net and joins the hunt, until a single person is still hidden. That one wins.
 *
 * A hunt with twice the hunters goes twice as fast, so left to itself it would drag on with ten people and be over in
 * a blink with a thousand. That is why hunters have hunches: when the hunt falls behind, more of them happen to look
 * where somebody is, and when it gets ahead they look in empty bushes. See `wanted`.
 */

/** Seconds of counting, and of the last two holding out at the very least. */
export const COUNT = 24;
const LAST_TWO = 14;
/** Seconds of seeking that it is meant to take with 16 people, and for every time that there are ten times more. */
const LASTS = 135, LASTS_MORE = 28;
/** With a large crowd one seeker for so many people, and how many at most. A single one would take minutes before the hunt gets going. */
const SEEKER_FOR = 50, MOST_SEEKERS = 16;
/** After this many seconds more than that, nobody gets away any more. */
const PATIENCE = 45;
/** Metres per second. */
const SCATTER = 4, STROLL = 2.3, HURRY = 3.5, BOLT = 4.3, CHASE = 4.9;
/** With over a hundred hunters about, only those who are this near go for somebody, rather than one from the other end of the town. */
const NEARBY = 22;
/** Seconds that a hunter pokes about in one place, and that somebody who was found needs to get over it. */
const LOOKS = [1.3, 2.4] as const, OUTED = 2.4;
/** How often somebody who is about to be found makes a run for it, and how often that works. */
const BOLTS = 0.32, SLIPS_AWAY = 0.4;
/** What Stealth is worth at 1000, see `knack`: so much less likely to be noticed. */
const UNSEEN = 0.92;
/** Practising in earnest teaches more than practising at the scrapyard. */
const LESSON = 3;
/** A hunter closer than this makes a box hold still. */
const WARY = 9;
/** Seconds between two looks at who is near whom. */
const LOOK_ROUND = 0.4;
const MOST_SPOTS = 8, MOST_MARKS = 10;

type Task =
  /** Before they are found. */
  | 'scattering' | 'hidden' | 'bolting'
  /** The one who seeks first. */
  | 'counting'
  /** After they are found. */
  | 'turning' | 'gloating' | 'outed' | 'searching' | 'looking' | 'chasing' | 'tripped';

/** Someone who plays. */
interface Role {
  p: Player;
  task: Task;
  since: number;
  until: number;
  /** Where they are hidden or where they look, and where they are on their way to. */
  at: HidingPlace | null;
  to: HidingPlace | null;
  /** Whom they are after, and who is after them. */
  quarry: Role | null;
  hunter: Role | null;
  /** Decided when a chase begins, so that the legs can act it out. */
  slips: boolean;
  /** Under a box: whether it is on the move, and how far it has strayed. */
  creeps: Vec3 | null;
  finds: number;
  /** When they were found. */
  found: number;
  sneezed: number;
  /** How near the nearest hunter is. */
  danger: number;
}

/** What the cameras and the view need on top of the spots. */
export interface HideFacts {
  /** Those who count. More than one in a large crowd. */
  seekers: number[];
  hunters: number;
  /** What just happened to whom, for the marks over their heads. */
  marks: { id: number; kind: 'found' | 'sneeze' | 'close'; at: number }[];
}

let known: { world: GameHost['world']; places: HidingPlace[] } | null = null;
function townOf(host: GameHost) {
  if (known?.world !== host.world) known = { world: host.world, places: findPlaces(host.world, host.ground) };
  return known;
}

/** Where the counting is done: right in front of the monument, on the side of the sea. */
export const COUNTS_AT = IN_FRONT;
/** Side by side, from the middle outwards. */
const countsAt = (i: number): Vec3 => ({ ...COUNTS_AT, x: COUNTS_AT.x + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 1.15 });
/** "Ada", or "Ada and 4 others". */
export const andOthers = (name: string, all: number) => (all > 2 ? `${name} and ${all - 1} others` : all > 1 ? `${name} and another` : name);

export const HIDE: GameRules = { id: 'hide', fewest: 16, meet: roundTheMonument, home: 'walk', start: (host, players) => new Hide(host, players) };

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

class Hide implements Game {
  part = 'count';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  private roles: Role[] = [];
  /** Everybody who has not been found yet, and those who are on the hunt. */
  private hiding: Role[] = [];
  private hunters: Role[] = [];
  /** Everyone found so far, the first one first. */
  private outed: Role[] = [];
  private seekers: Role[] = [];
  private places: HidingPlace[];
  /** Who hides in a place, by its number, and when somebody last looked there. */
  private taken = new Map<number, Role>();
  private searched = new Map<number, number>();
  private marks: HideFacts['marks'] = [];
  /** Players who only just missed somebody, or were only just missed. */
  private close: { hunter: Role; hidden: Role; at: number }[] = [];
  private looksRoundAt = 0;
  private sneezeAt = 0;
  private lastTwoAt = Infinity;
  /** The winner is on the way out of their hiding place, since this moment. */
  private outAt = Infinity;
  /** Hunters who are on their way to somebody. */
  private onto = 0;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    // With few people everybody stays close by, so that there is something to see.
    const reach = 32 + 2 * Math.sqrt(players.length);
    this.places = townOf(host).places.filter((p) => far(p, FOUNTAIN) < reach);
    const n = players.length, many = bySize(n, { small: 1, medium: 1, large: Math.min(MOST_SEEKERS, Math.max(2, Math.round(n / SEEKER_FOR))) });
    const seek = new Set(shuffled(players, host.random).slice(0, many));
    for (const p of seek) {
      const r = this.role(p);
      r.task = 'counting';
      this.seekers.push(r);
      this.hunters.push(r);
    }
    for (const p of players) if (!seek.has(p)) this.add(p);
    host.tell(PRIORITY.event, [this.seekers[0].p.c], `${this.others} to count while everybody hides`);
  }

  /** Reads on from the name of the first who counts. */
  private get others() { const n = this.seekers.length - 1; return n > 1 ? `and ${n} others have` : n ? 'and another have' : 'has'; }

  private role(p: Player): Role {
    const r: Role = { p, task: 'scattering', since: this.host.time, until: 0, at: null, to: null, quarry: null, hunter: null, slips: false, creeps: null, finds: 0, found: 0, sneezed: -99, danger: 99 };
    this.roles.push(r);
    return r;
  }

  add(p: Player) {
    const r = this.role(p);
    this.hiding.push(r);
    // They stand still for a moment, and then everybody runs at once, though not quite.
    r.until = this.host.time + between(this.host.random, 0.4, 2.6);
  }

  get left() { return this.hiding.length; }

  // --- Where to go --------------------------------------------------------

  private pace(r: Role, speed: number) { return speed / r.p.c.walkSpeed; }

  /** How somebody gets back to the streets from where they are now. */
  private exit(r: Role): Exit | undefined {
    const place = this.offStreet(r);
    if (!place) return undefined;
    return { way: far(r.p.c, place.from) > 0.3 && far(r.p.c, place.gate) > far(place.from, place.gate) ? [place.from, place.gate] : [place.gate], ends: place.ends };
  }

  private offStreet(r: Role): HidingPlace | null {
    if (!r.to) return r.at;
    const { route } = r.p.c;
    if (route.every((n) => n.node < 0)) return r.to;
    // Still on the way out of the last place?
    return r.at && far(r.p.c, r.at) < far(r.at, r.at.gate) - 0.2 ? r.at : null;
  }

  /** Sends somebody to a place: into it to hide, or up to it to have a look. */
  private go(r: Role, place: HidingPlace, speed: number, into: boolean) {
    const { host } = this, exit = this.exit(r), from = this.offStreet(r);
    const [a, b] = place.ends, { nodes } = host.world;
    const by = (n: number) => host.wayTo(r.p.c, n) + far(nodes[n], place.gate);
    const same = from !== null && from.ends[0] === a && from.ends[1] === b;
    host.send(r.p, same ? null : by(a) <= by(b) ? a : b, into ? [place.gate, place.from, place] : [place.gate, place.from], this.pace(r, speed), exit);
    r.to = place;
  }

  /** A free place to hide. Good ones go first, but nobody gets to pick from all of them. */
  private freePlace(r: Role, seconds: number, speed: number, awayFrom?: Role): HidingPlace {
    const { random: rng } = this.host;
    const { c } = r.p;
    let best: HidingPlace | null = null, most = -Infinity;
    for (let k = 0; k < 14; k++) {
      const p = pick(rng, this.places);
      const way = this.host.wayTo(c, p.ends[0]) + 6;
      const score = (p.cover === 'box' ? 0 : p.cover === 'behind' ? 1.1 : 1.6) + rng() * 1.6
        - (this.taken.has(p.id) ? 6 : 0) - (way > seconds * speed ? 2 + way / speed / 20 : 0) - (way < 12 ? 1.2 : 0)
        - (awayFrom ? Math.max(0, 25 - far(p, awayFrom.p.c)) * 0.15 : 0);
      if (score > most) [best, most] = [p, score];
    }
    if (!this.taken.has(best!.id)) this.taken.set(best!.id, r);
    return best!;
  }

  private leavePlace(r: Role) {
    for (const p of [r.at, r.to]) if (p && this.taken.get(p.id) === r) this.taken.delete(p.id);
  }

  /** How many should be hunting by now, for the hunt to end when it should. It grows like a rumour: slowly, then fast, then slowly. */
  private wanted(t: number) {
    const n = this.roles.length;
    const lasts = LASTS + LASTS_MORE * Math.log10(n / 16);
    // It begins at two, so that the first one is found early on.
    const spread = Math.max(1.5, n / 2 - 1);
    return n / (1 + spread * Math.exp((-Math.log(spread * (n - 1)) * t) / Math.max(60, lasts)));
  }

  private get overdue() {
    return this.part === 'seek' && this.host.time - this.partAt > LASTS + LASTS_MORE * Math.log10(this.roles.length / 16) + PATIENCE;
  }

  /** May somebody be found right now? The last two are left alone for a while, so that everyone sees who they are. */
  private get mayFind() { return this.hiding.length > 2 || this.host.time > this.lastTwoAt + LAST_TWO; }

  private notices(r: Role) { return 1 - UNSEEN * knack(this.host, r.p.c, 'hide'); }

  /** Sends a hunter to the next place, with somebody in it or not. */
  private hunt(r: Role) {
    const { host } = this, { random: rng } = host, seeking = host.time - this.partAt;
    this.drop(r);
    const have = this.hunters.length + this.onto * 0.7;
    const wants = this.mayFind && (this.hiding.length <= 2 || have < this.wanted(seeking + 9));
    if (wants) {
      let best: Role | null = null, least = Infinity;
      const all = this.hiding.length <= 250, tries = all ? this.hiding.length : 250;
      for (let k = 0; k < tries; k++) {
        const h = all ? this.hiding[k] : pick(rng, this.hiding);
        if (h.task !== 'hidden' || h.hunter) continue;
        if (this.hunters.length > SIZES.medium && far(h.p.c, r.p.c) > NEARBY) continue;
        const d = (far(h.p.c, r.p.c) + 8 + rng() * 14) / this.notices(h) ** 2;
        if (d < least) [best, least] = [h, d];
      }
      if (best) return this.after(r, best);
    }
    // Towards the end they gather round the last ones without knowing how close they are.
    const near = this.hiding.length <= 3 && rng() < 0.3 ? pick(rng, this.hiding).p.c : r.p.c;
    let place = pick(rng, this.places), least = Infinity;
    for (let k = 0; k < 18; k++) {
      const p = pick(rng, this.places);
      const d = far(p, near) + (far(p, r.p.c) < 3 ? 40 : 0) + (this.taken.has(p.id) ? 60 : 0) + (host.time - (this.searched.get(p.id) ?? -99) < 25 ? 30 : 0) + rng() * 10 - (p.cover === 'box' ? 0 : 6);
      if (d < least) [place, least] = [p, d];
    }
    this.searched.set(place.id, host.time);
    this.set(r, 'searching');
    this.go(r, place, far(place, r.p.c) > 18 || rng() < 0.4 ? HURRY : STROLL, false);
  }

  private after(r: Role, hidden: Role, speed = HURRY) {
    r.quarry = hidden;
    hidden.hunter = r;
    this.onto++;
    this.set(r, 'searching');
    this.go(r, hidden.at!, speed, false);
  }

  /** Forgets about whoever this hunter was after. */
  private drop(r: Role) {
    if (!r.quarry) return;
    r.quarry.hunter = null;
    r.quarry = null;
    this.onto--;
  }

  private set(r: Role, task: Task, lasts = 0) {
    r.task = task;
    r.since = this.host.time;
    r.until = r.since + lasts;
  }

  private face(r: Role, to: { x: number; z: number }) { r.p.c.heading = Math.atan2(to.x - r.p.c.x, to.z - r.p.c.z); }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    const { host } = this, { time } = host;
    if (this.part === 'count' && time - this.partAt >= COUNT) {
      this.part = 'seek';
      this.partAt = time;
      for (const r of this.seekers) {
        this.set(r, 'turning', 4);
        r.p.held = 'butterfly-net';
      }
      host.tell(PRIORITY.event, [this.seekers[0].p.c], `${this.others} stopped counting. ${this.hiding.length.toLocaleString('en')} people are hidden`);
    }
    for (const r of this.roles) if (r.p.task === 'playing') this.move(r, dt);
    if (this.part === 'seek' && this.hiding.length > 1) this.sneeze();
    if (this.hiding.length <= 2 && this.lastTwoAt === Infinity && this.part === 'seek') this.lastTwoAt = time;
    if (this.hiding.length <= 1 && !this.result) this.comeOut(dt);
    if (time >= this.looksRoundAt) {
      this.looksRoundAt = time + LOOK_ROUND;
      this.lookRound();
      this.spots = this.findSpots();
    }
  }

  private move(r: Role, dt: number) {
    const { host } = this, { p } = r, { c } = p, { time, random: rng } = host;
    if (this.result) return this.cheer(r);
    if (this.outAt < Infinity && r === this.hiding[0]) return;
    // Everybody else stands and stares.
    if (this.outAt < Infinity && r.task !== 'gloating' && r.task !== 'outed' && r.task !== 'tripped') { p.speed = 0; p.pose = 'stand'; if (r.task === 'searching' || r.task === 'chasing') p.doing = 'looking round for the last one'; return; }
    switch (r.task) {
      case 'counting': {
        const stand = countsAt(this.seekers.indexOf(r));
        if (!r.to && far(c, stand) > 0.1 && !c.route.length) host.send(p, null, [...round(c), stand], this.pace(r, 2.6));
        p.doing = 'counting at the monument with both eyes shut';
        if (c.route.length && !host.stride(p, dt)) { p.pose = 'walk'; break; }
        p.speed = 0;
        p.pose = 'count';
        c.heading = Math.PI;
        break;
      }
      case 'scattering':
        p.doing = 'looking for a place to hide';
        if (time < r.until) { p.pose = 'stand'; p.speed = 0; this.face(r, this.seekers[0].p.c); break; }
        if (!r.to) this.go(r, this.freePlace(r, COUNT - (time - this.partAt), SCATTER), between(rng, 0.88, 1.1) * SCATTER, true);
        p.pose = 'run';
        if (host.stride(p, dt)) this.hide(r);
        break;
      case 'bolting':
        p.doing = 'running for it';
        p.pose = 'panic';
        if (!host.stride(p, dt)) break;
        if (r.hunter && !r.slips && far(c, r.hunter.p.c) < 8) this.find(r.hunter, r);
        else this.hide(r);
        break;
      case 'hidden': this.lieLow(r, dt); break;
      case 'outed':
        p.speed = 0;
        p.pose = time - r.since < 1.3 ? 'found' : 'stand';
        if (time < r.until) break;
        p.held = 'butterfly-net';
        this.hunt(r);
        break;
      case 'searching': {
        p.doing = 'looking for whoever is still hidden';
        const { quarry } = r;
        // Someone else was faster, or they have moved on.
        if (quarry && quarry.task !== 'hidden') return this.hunt(r);
        if (quarry && far(c, quarry.p.c) < 4.5 && this.mayFind && !this.overdue && this.hiding.length > 1 && quarry.until < time) {
          // One chance to run each time that somebody comes for them.
          quarry.until = Infinity;
          if (rng() < BOLTS) return this.bolt(r, quarry);
        }
        if (host.stride(p, dt)) {
          r.at = r.to;
          r.to = null;
          this.face(r, r.at!);
          this.set(r, 'looking', between(rng, ...LOOKS));
          p.speed = 0;
        }
        p.pose = p.speed > 2.8 ? 'run' : p.speed ? 'walk' : 'stand';
        break;
      }
      case 'looking':
        p.doing = `looking ${r.at!.sits ? 'at the benches' : r.at!.where}`;
        p.pose = r.at!.cover === 'statue' ? 'stand' : 'rummage';
        if (time >= r.until) this.look(r);
        break;
      case 'chasing': {
        const q = r.quarry;
        p.doing = q ? `chasing ${q.p.c.name}` : 'out of breath';
        p.pose = 'run';
        if (!q || q.task !== 'bolting') { this.hunt(r); break; }
        const there = host.stride(p, dt);
        if (q.slips) {
          if (time < r.until && !there) break;
          this.drop(r);
          this.set(r, 'tripped', 2.6);
        } else if (far(c, q.p.c) < 1.1 || there) this.find(r, q);
        break;
      }
      // Ready or not.
      case 'turning':
        p.speed = 0;
        p.doing = 'getting ready to seek';
        p.pose = time - r.since < 1.5 ? 'stand' : 'cheer';
        c.heading = Math.sin((time - r.since) * 1.6) * 0.8;
        if (time >= r.until) this.hunt(r);
        break;
      case 'gloating':
        p.speed = 0;
        p.pose = time - r.since < 1 ? 'net' : 'cheer';
        if (time >= r.until) this.hunt(r);
        break;
      case 'tripped':
        p.speed = 0;
        p.doing = 'flat on the ground';
        p.pose = time - r.since < 1.5 ? 'floored' : 'get-up';
        if (time >= r.until) this.hunt(r);
    }
  }

  private hide(r: Role) {
    const place = r.to!, { c } = r.p;
    r.at = place;
    r.to = null;
    r.creeps = null;
    if (r.hunter) this.drop(r.hunter);
    // Whoever shares a place squeezes in beside the first one.
    if (this.taken.get(place.id) !== r) {
      const a = this.host.random() * 6.3;
      this.host.put(r.p, place.x + Math.sin(a) * 0.45, place.y, place.z + Math.cos(a) * 0.45);
    } else if (place.sits) this.host.put(r.p, place.x, place.y, place.z);
    c.heading = place.heading;
    r.p.speed = 0;
    r.p.doing = place.sits ? `sitting ${place.where}` : `hiding ${place.where}`;
    this.set(r, 'hidden');
  }

  private lieLow(r: Role, dt: number) {
    const { p } = r, { c } = p, { host } = this, { cover, sits } = r.at!;
    p.pose = cover === 'box' ? 'box' : sits ? 'sit' : cover === 'statue' ? 'train' : 'hide';
    // Among the training dummies it takes nerve to hold still.
    if (cover === 'statue' && !sits) p.pose = r.danger < WARY ? 'guard' : 'freeze';
    p.speed = 0;
    if (host.time - r.sneezed < 1.6 && !sits && cover !== 'statue') { p.pose = cover === 'box' ? 'box-sneeze' : 'sneeze'; return; }
    if (cover !== 'box') return;
    // A box that creeps along when nobody is looking.
    if (r.danger < WARY) return;
    if (!r.creeps) {
      if (host.random() > dt / 9) return;
      const a = host.random() * 6.3, to = { x: r.at!.x + Math.sin(a) * 1.4, y: r.at!.y, z: r.at!.z + Math.cos(a) * 1.4 };
      if (onRoad(to.x, to.z) || !host.ground.clear(c, to)) return;
      r.creeps = to;
    }
    const d = far(c, r.creeps), by = Math.min(d, 0.55 * dt);
    if (d < 0.05) { r.creeps = null; return; }
    this.face(r, r.creeps);
    c.x += ((r.creeps.x - c.x) / d) * by;
    c.z += ((r.creeps.z - c.z) / d) * by;
    p.speed = 0.55;
  }

  /** What comes of looking somewhere. */
  private look(r: Role) {
    const { random: rng } = this.host;
    const hidden = r.quarry?.task === 'hidden' ? r.quarry : this.taken.get(r.at!.id);
    if (!hidden || hidden.task !== 'hidden' || far(hidden.p.c, r.p.c) > 5) return this.hunt(r);
    const sees = this.overdue || (this.hiding.length <= 2 && this.mayFind) || rng() < (1 - r.at!.cunning) * this.notices(hidden);
    if (this.mayFind && sees) return this.find(r, hidden);
    // Looked right at them, and went on.
    this.close.push({ hunter: r, hidden, at: this.host.time });
    this.mark(hidden, 'close');
    this.hunt(r);
  }

  private find(hunter: Role, r: Role) {
    const { host } = this, { time } = host, where = r.task === 'bolting' ? 'after a chase' : r.at!.sits ? 'on a bench' : r.at!.where;
    this.leavePlace(r);
    // Out on the street somewhere, the next way begins from where they are.
    if (r.task === 'hidden') this.host.put(r.p, r.p.c.x, r.at!.from.y, r.p.c.z);
    this.hiding.splice(this.hiding.indexOf(r), 1);
    this.outed.push(r);
    this.hunters.push(r);
    r.found = time;
    hunter.finds++;
    this.drop(hunter);
    if (r.hunter) this.drop(r.hunter);
    this.set(r, 'outed', OUTED);
    r.p.doing = 'getting over being found';
    this.face(r, hunter.p.c);
    this.face(hunter, r.p.c);
    this.mark(r, 'found');
    host.tell(lineFor(r.p.c), [r.p.c], `was found ${where} by ${hunter.p.c.name}`, { group: 'hide-found', plural: 'were found and joined the hunt' });
    // The hunter enjoys it for a moment.
    hunter.at ??= r.at ?? r.to;
    if (hunter.to) { hunter.at = this.offStreet(hunter); hunter.to = null; }
    if (r.to) { r.at = this.offStreet(r); r.to = null; }
    this.set(hunter, 'gloating', 2);
    hunter.p.doing = `showing off about finding ${r.p.c.name}`;
  }

  /** Out of the bushes and away. */
  private bolt(hunter: Role, r: Role) {
    const { host } = this, { random: rng } = host;
    r.slips = rng() < SLIPS_AWAY + (1 - this.notices(r)) * 0.4;
    if (r.at && this.taken.get(r.at.id) === r) this.taken.delete(r.at.id);
    const to = this.freePlace(r, 30, BOLT, hunter);
    this.set(r, 'bolting');
    this.go(r, to, BOLT, true);
    this.set(hunter, 'chasing', between(rng, 3.5, 6.5));
    // Straight after them, along the same way.
    this.go(hunter, to, r.slips ? BOLT : CHASE, false);
    this.mark(r, 'close');
  }

  /** Dust, pollen, nerves. The longer it takes, the more often somebody gives themselves away. */
  private sneeze() {
    const { host } = this, { time, random: rng } = host;
    if (time < this.sneezeAt || time - this.partAt < 25 || !this.mayFind) return;
    const last = this.hiding.length <= 2;
    this.sneezeAt = time + (last || this.overdue ? 4 : between(rng, 9, 17));
    const hidden = this.hiding.filter((r) => r.task === 'hidden' && time - r.since > 8 && time - r.sneezed > 12);
    if (!hidden.length || (!last && this.hunters.length + this.onto > this.wanted(time - this.partAt + 12))) return;
    const r = pick(rng, hidden);
    if (!last && rng() > this.notices(r)) return;
    r.sneezed = time;
    this.mark(r, 'sneeze');
    host.tell(lineFor(r.p.c), [r.p.c], r.at!.sits ? 'sneezed on a bench' : `sneezed ${r.at!.where}`);
    if (r.hunter) return;
    let best: Role | null = null, least = 40;
    for (const h of this.hunters) {
      const d = far(h.p.c, r.p.c);
      if (h.task === 'searching' && !h.quarry && d < least) [best, least] = [h, d];
    }
    if (best) this.after(best, r, HURRY + 0.4);
  }

  private mark(r: Role, kind: HideFacts['marks'][number]['kind']) {
    this.marks.unshift({ id: r.p.c.id, kind, at: this.host.time });
    this.marks.length = Math.min(this.marks.length, MOST_MARKS);
  }

  /** How close the nearest hunter is to everybody who is hidden, and practice for their patience. */
  private lookRound() {
    const cells = new Map<number, Role[]>(), key = (x: number, z: number) => Math.floor(x / WARY) * 1000 + Math.floor(z / WARY);
    if (this.part === 'seek') for (const h of this.hunters) {
      const k = key(h.p.c.x, h.p.c.z), there = cells.get(k);
      if (there) there.push(h);
      else cells.set(k, [h]);
    }
    for (const r of this.hiding) {
      if (r.task !== 'hidden') continue;
      this.host.gain(r.p.c, 'Stealth', (LOOK_ROUND / 60) * LESSON);
      const { x, z } = r.p.c;
      r.danger = 99;
      for (const i of [-WARY, 0, WARY]) for (const j of [-WARY, 0, WARY]) for (const h of cells.get(key(x + i, z + j)) ?? []) r.danger = Math.min(r.danger, far(h.p.c, r.p.c));
    }
  }

  // --- The end ------------------------------------------------------------

  /** The last one steps out into the open, where everybody can see them, and only then has won. */
  private comeOut(dt: number) {
    const { host } = this, [r] = this.hiding;
    if (r && this.outAt === Infinity) {
      this.outAt = host.time;
      this.drop(r.hunter ?? r);
      const place = r.at;
      if (r.task === 'hidden' && place) {
        // As far as the path, but not into the road.
        const { from, gate } = place, d = far(from, gate) || 1, point = (m: number) => ({ x: from.x + ((gate.x - from.x) / d) * m, y: from.y, z: from.z + ((gate.z - from.z) / d) * m });
        let out = 0;
        while (out + 0.5 < Math.min(d, 7) && !onRoad(point(out + 0.5).x, point(out + 0.5).z)) out += 0.5;
        host.send(r.p, null, [from, point(out)], this.pace(r, 2.4));
        r.p.doing = 'coming out as the last one hidden';
      }
    }
    const there = !r || !r.p.c.route.length || host.stride(r.p, dt) || host.time - this.outAt > 5;
    if (r) r.p.pose = r.p.speed ? 'walk' : 'stand';
    if (there) this.finish();
  }

  private finish() {
    const best = [...this.hiding, ...[...this.outed].reverse()].map((r) => [r.p.c]);
    // Whoever had to seek first never had the chance to hide, so they come right after the medals.
    best.splice(3, 0, this.seekers.map((r) => r.p.c));
    this.result = { places: best, won: 'won hide and seek', note: 'The last one hidden' };
    for (const r of this.roles) {
      // From here everybody finds their own way home, starting from wherever they are.
      const { x, y, z } = r.p.c;
      this.host.put(r.p, x, r.task === 'hidden' && r.at?.sits && far(r.p.c, r.at) < 0.5 ? r.at.from.y : y, z);
      r.p.speed = 0;
      this.set(r, r.task);
    }
  }

  private cheer(r: Role) {
    const { p } = r, age = this.host.time - r.since, won = this.result!.places[0][0] === p.c;
    p.doing = won ? 'the last one hidden' : 'cheering for the winner';
    // First they come out.
    p.pose = won && age < 1 ? 'hide' : age > 1 + (p.c.id % 5) * 0.2 ? 'cheer' : 'stand';
  }

  // --- Telling the cameras and the screen ---------------------------------

  private findSpots(): GameSpot[] {
    const { time } = this.host, out: GameSpot[] = [];
    const add = (kind: string, score: number, who: Role[], caption: string, title?: GameSpot['title']) =>
      out.push({ kind, score: score + (who.some((r) => r.p.c.userId) ? 7 : 0), subjects: who.map((r) => r.p.c.id), caption, title });
    const name = (r: Role) => r.p.c.name;
    if (this.result) return [];
    if (this.part === 'count') {
      add('count', 40, [this.seekers[0]], `${andOthers(name(this.seekers[0]), this.seekers.length)} ${this.seekers.length > 1 ? 'count' : 'counts'} while everybody hides`);
      for (const r of this.hiding) {
        if (r.task === 'hidden' && time - r.since < 4) add('settle', 50 + (r.at!.cover === 'box' ? 0 : 8), [r], `${name(r)} is ${r.p.doing}`);
        else if (r.task === 'scattering' && r.to && out.length < 60) add('scatter', 34, [r], `${name(r)} looks for a place to hide`);
      }
      return top(out);
    }
    if (this.hiding.length === 2) {
      const [a, b] = this.hiding;
      const title = { text: 'The last two', note: `${name(a)} and ${name(b)}` };
      for (const [r, other] of [[a, b], [b, a]]) add('last', 80 + (r.danger < WARY ? 10 - r.danger : 0), [r], `Only ${name(r)} and ${name(other)} are still hidden`, r === a ? title : undefined);
    }
    for (const r of this.outed.slice(-12)) if (time - r.found < 3.5) add('found', 68 - (time - r.found) * 3, [r], `${name(r)} has been found and joins the hunt`);
    for (const h of this.hunters) {
      if (h.task === 'chasing' && h.quarry) add('chase', 74, [h.quarry, h], `${name(h)} is after ${name(h.quarry)}`);
      else if (h.task === 'tripped' && time - h.since < 1.5) add('trip', 58, [h], `${name(h)} trips and loses them`);
      else if (h.quarry && far(h.p.c, h.quarry.p.c) < 9) add('close', 64 - far(h.p.c, h.quarry.p.c), [h.quarry, h], `${name(h)} is getting close to ${name(h.quarry)}`);
      else if (h.task === 'searching' && out.length < 60) add('search', this.seekers.includes(h) ? 34 : 26, [h], `${name(h)} is on the hunt`);
    }
    for (const r of this.hiding) {
      if (time - r.sneezed < 4) add('sneeze', 70, [r], `${name(r)} sneezed ${r.at?.where ?? ''}`.trim());
      else if (r.task === 'hidden' && r.danger < 5) add('near', 52 - r.danger * 2, [r], `A hunter walks right past ${name(r)}`);
      else if (r.p.pose === 'box' && r.p.speed) add('box', 44, [r], `${name(r)} is on the move under a cardboard box`);
      else if (r.task === 'hidden' && r.at!.cover !== 'box' && out.length < 60) add('hidden', r.at!.cover === 'statue' ? 38 : 32, [r], `${name(r)} is ${r.p.doing}`);
    }
    this.close = this.close.filter((k) => time - k.at < 4 && k.hidden.task === 'hidden');
    for (const { hunter, hidden } of this.close) add('missed', 66, [hidden, hunter], `${name(hunter)} looked right at ${name(hidden)} and saw nothing`);
    return top(out);
  }

  board(): GameBoard {
    const { time } = this.host;
    const row = (r: Role, text: string) => ({ name: r.p.c.name, player: r.p.c.userId !== null, text });
    const counting = this.part === 'count';
    const blocks: GameBoard['blocks'] = [];
    if (counting) blocks.push({ heading: 'Counting', rows: [row(this.seekers[0], `${Math.max(1, Math.ceil(COUNT - (time - this.partAt)))}`)] });
    else {
      if (this.hiding.length <= 4) blocks.push({ heading: 'Still hidden', rows: this.hiding.map((r) => row(r, '')) });
      blocks.push({ heading: 'Just found', rows: this.outed.slice(-3).reverse().map((r) => row(r, ago(time - r.found))) });
      // There is no room for all three lists.
      const best = this.hiding.length <= 4 ? [] : this.hunters.filter((r) => r.finds).sort((a, b) => b.finds - a.finds).slice(0, 3);
      blocks.push({ heading: 'Best hunters', rows: best.map((r, i) => ({ rank: `${i + 1}`, ...row(r, `${r.finds} found`) })) });
    }
    return {
      name: 'Hide and seek', value: `${this.hiding.length.toLocaleString('en')} left`,
      note: counting ? 'Everybody hides' : `${this.hunters.length.toLocaleString('en')} hunting`, until: 'Last one wins',
      blocks: blocks.filter((b) => b.rows.length),
    };
  }

  facts(): HideFacts { return { seekers: this.seekers.map((r) => r.p.c.id), hunters: this.hunters.length, marks: this.marks.filter((m) => this.host.time - m.at < 6) }; }
}

const top = (spots: GameSpot[]) => spots.sort((a, b) => b.score - a.score).slice(0, MOST_SPOTS);
const ago = (s: number) => `${Math.floor(s)} s ago`;

/** From a ring round the monument to where the counting is done, without wading through the fountain. */
function round({ x, z }: Character): Vec3[] {
  const from = Math.atan2(x - FOUNTAIN.x, z - FOUNTAIN.z), out: Vec3[] = [], r = FOUNTAIN.r + 1.1;
  const steps = Math.floor(Math.abs(from) / 0.4);
  for (let k = steps; k > 0; k--) out.push({ x: FOUNTAIN.x + Math.sin((from * k) / (steps + 1)) * r, y: SQUARE.y, z: FOUNTAIN.z + Math.cos((from * k) / (steps + 1)) * r });
  return out;
}
