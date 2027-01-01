import type { GameBoard } from '../../../shared';
import type { Pose } from '../../feed';
import { isRemote, type Character } from '../../sim/character';
import { AISLE, CROW_FIELD, GIANT, INSIDE, middleOfBay, onField, POST } from '../../sim/crowField';
import { groundHeight } from '../../sim/land';
import { between, pickWeighted } from '../../sim/rng';
import { knack } from '../../sim/skills';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { RETRACT, SEES, STRETCH, turnAt, type Look, type StatuesFacts, type Turn, type Visit } from './gaze';

/**
 * Statues. A giant scarecrow stands at the far end of a field with its back to everybody, and they creep up on it.
 * When its head creaks round they freeze in whatever position they are in. Whoever moves is sent flying: the first time
 * back to the start, the second time over the hedge, and nobody survives that. The first to touch it wins. No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** The scarecrow shows once what it does before anybody sets off. Seconds from the start of the game. */
const SHOWS = { turns: 4.7, sees: 5.9, turnsBack: 7.7, away: 8.5, begins: 9.2 };
/** Seconds from the first step until somebody should be close to the scarecrow, however many play. */
const lasts = (players: number) => 74 + 8 * Math.log10(players);
/** Nobody dares to go closer than this many metres until the last dash, which starts from there. */
const DARES = 10;
/** So many looks with somebody within `NEAR` metres of it, and then everybody runs for it. */
const LAST_LOOKS: [number, number] = [2, 3], NEAR = 15;
/** Whoever is within this many metres of the front takes part in the dash. The others hurry after them. */
const DASHES = 13;
/** Metres per second in the dash, and the chance to trip in it, for the leader and for everybody else. */
const SPRINT: [number, number] = [2.5, 3.2], TRIPS = { leader: 0.4, others: 0.2 };
/** Metres per second of creeping, before the pace that the game needs is worked in. */
const CREEP: [number, number] = [1, 2.5];
/** How much faster somebody goes who is the whole field behind. */
const CATCH_UP = 0.5;
/** Seconds that it has its back turned. */
const AWAY: [number, number] = [3.4, 6.2];
/** The share of all people that each kind of look catches. */
const CATCHES: Record<Look, number> = { plain: 0.15, slow: 0.13, feint: 0, double: 0.21, crow: 0.12, close: 0.1 };
/** How much likelier the leader is to be caught than somebody at the start. It sees best what is right in front of it. */
const LEADS_COSTS = 0.7;
/** What skills are worth at 1000, see `knack`: so much less likely to be caught, and so much faster. Luck helps a little not to be caught. */
const SPARED = 0.9, FASTER = 0.25, LUCK = 0.07;
/** People who wobble and get away with it, for each one who doesn't. */
const NEAR_MISSES = 0.8;
/** Times that somebody can be caught before they are out. */
const LIVES = 2;
/** The most people that one of them takes down in a row. */
const ROW = 14;

// --- How long things take ---------------------------------------------------

const JUMPS = 0.65, LIES = 1.2, GETS_UP = 2.4, SNEEZES_AT = 1, SNEEZE = 1.6;
/** Seconds that a crow is in the air on its way to somebody, and back. */
export const CROW_FLIES = 1.4;

/** The winner gets lifted onto the scarecrow's arm: seconds after the win, how long it takes, and where that is, between two crows. */
const LIFTS = { after: 2.3, takes: 1.5, high: 1.6 }, ARM = { x: POST.x - 3.35 * GIANT, y: 8.02 * GIANT, z: POST.z + 0.1 };

type Mode = 'wait' | 'creep' | 'still' | 'sway' | 'topple' | 'sneeze' | 'caught' | 'fly' | 'land' | 'down' | 'rise' | 'out' | 'won' | 'lift';
/** What the lot decides for somebody in this look. `sway` is a wobble that ends well. */
type Fate = 'late' | 'topple' | 'sneeze' | 'row' | 'sway' | 'trip';
type How = 'moved' | 'toppled' | 'sneezed' | 'was knocked over';

interface Creeper {
  p: Player;
  c: Character;
  s: number; u: number;
  /** Metres to the right that they started from, and keep to. */
  lane: number;
  mode: Mode;
  since: number; until: number;
  /** Metres per second in this turn, and how that looks. */
  v: number;
  style: Pose;
  /** Game times that they set off and stop. */
  goes: number; stops: number;
  /** 0 to 1. Bold people are fast and stop late. */
  bold: number;
  /** 0 to 1: how much skill takes off their chance to be caught. */
  knack: number; lucky: number;
  fate: { what: Fate; at: number } | null;
  /** Which way they fall over. */
  side: 1 | -1;
  strikes: number;
  outAt: number;
  flight: { x0: number; z0: number; x1: number; z1: number; y1: number; high: number } | null;
}

const COUNT = new Intl.NumberFormat('en');
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Skills run to 1,000, but even a great one only helps a little. */
const { length: LENGTH, half: HALF } = CROW_FIELD;
/** Close enough to touch the post. */
const TOUCH = LENGTH - 1.9;

export class Statues implements Game {
  /** `rise` is the opening, `creep` its back, `look` from the first twitch of its head until it has turned away again. */
  part: 'rise' | 'creep' | 'look' | 'dash' = 'rise';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly all: Creeper[] = [];
  private readonly beganAt: number;
  private agenda: { at: number; run: () => void }[] = [];
  private turns: Turn[] = [];
  private look: Look | null = null;
  /** Looks that are still to come. */
  private bag: Look[] = [];
  private count = 0;
  private stopsAt: number | null = null;
  private crow: Visit | null = null;
  private close: Visit | null = null;
  private star: StatuesFacts['star'] = null;
  private caught: { r: Creeper; at: number; how: How }[] = [];
  /** People who went down one after another. */
  private row: { at: number; who: Creeper[] } | null = null;
  private lastLooks = 0;
  private readonly wants: number;
  private winner: Creeper | null = null;
  private wonAt: number | null = null;
  private moving = false;
  private looksAt = 0;

  constructor(private host: GameHost, players: Player[]) {
    const { time, random } = host;
    this.beganAt = this.partAt = time;
    this.wants = Math.round(between(random, LAST_LOOKS[0] - 0.5, LAST_LOOKS[1] + 0.49));
    for (const p of players) this.add(p);
    this.turns = [[time, 0], [time + SHOWS.turns, 0], [time + SHOWS.sees, 1], [time + SHOWS.turnsBack, 1], [time + SHOWS.away, 0]];
    this.stopsAt = time + SHOWS.turns;
    this.on(this.stopsAt, () => this.halt(time + SHOWS.sees));
    this.on(time + SHOWS.begins, () => this.creep());
  }

  /** Everybody who can still win. */
  private get playing() { return this.all.filter((r) => r.outAt === Infinity); }
  get left() { let n = 0; for (const r of this.all) if (r.outAt === Infinity) n++; return n; }

  add(p: Player) {
    const { host } = this, { random } = host;
    const { x, z } = p.meet, u = x - CROW_FIELD.x;
    p.held = null;
    p.place = CROW_FIELD.name;
    p.inTown = false;
    p.doing = 'waiting for the scarecrow to look the other way';
    this.all.push({
      p, c: p.c, s: CROW_FIELD.z - z, u, lane: u, mode: 'wait', since: host.time, until: 0, v: 0, style: 'sneak', goes: Infinity, stops: Infinity,
      bold: random(), knack: knack(host, p.c, 'statues'), lucky: host.skill(p.c, 'Luck') / 1000, fate: null, side: random() < 0.5 ? 1 : -1, strikes: 0, outAt: Infinity, flight: null,
    });
  }

  // --- What the scarecrow does ----------------------------------------------

  private on(at: number, run: () => void) {
    this.agenda.push({ at, run });
    this.agenda.sort((a, b) => a.at - b.at);
  }

  private get lead() { return this.playing.reduce((far, r) => (r.mode === 'fly' || r.mode === 'land' ? far : Math.max(far, r.s)), -CROW_FIELD.back); }

  /** Its back is turned. Everything until it turns away again is planned here, so that the page can draw it smoothly. */
  private creep() {
    const { host, playing } = this, { time, random } = host, { lead } = this;
    const age = time - this.beganAt - SHOWS.begins, planned = lasts(this.all.length);
    const late = age > planned * 1.5;
    this.setPart('creep');
    this.star = null;
    if (playing.length === 1 || (lead > LENGTH - (late ? 2 : 1) * NEAR && (late || this.lastLooks >= this.wants))) return this.dash();
    const look = this.nextLook(lead);
    const away = Math.min(between(random, ...AWAY), look === 'feint' ? 4.4 : 99) + (late ? 3 : 0);
    // Everybody goes as fast as it takes for the front to be where it should be by then.
    const due = Math.min(LENGTH - DARES, 2 + (LENGTH - DARES - 2) * ((age + away) / planned));
    const pace = clamp((due - lead) / ((away - 0.6) * 2.1), 0.5, 1.75);
    this.setOff(pace);
    const at = time + away;
    this.stopsAt = at;
    const free = this.plan(look, at);
    this.look = look;
    this.count++;
    this.on(at, () => { this.setPart('look'); if (this.lead > LENGTH - NEAR) this.lastLooks++; });
    this.on(free, () => this.creep());
  }

  private nextLook(lead: number): Look {
    const { random } = this.host;
    // The first one is what everybody expects. Up close it wants to know exactly.
    if (!this.count) return 'plain';
    if (lead > LENGTH - NEAR - 4 && !this.close) return 'close';
    if (!this.bag.length) {
      const kinds: Look[] = ['crow', 'feint', 'double', 'slow', 'plain', 'plain'];
      this.bag = kinds.map((k) => ({ k, key: random() })).sort((a, b) => a.key - b.key).map(({ k }) => k);
    }
    return this.bag.pop()!;
  }

  /** Lays down every turn of its head for this look, from `at` on. Gives back when people can go again. */
  private plan(look: Look, at: number): number {
    const { random } = this.host;
    const turn = (when: number, how: number) => { this.turns.push([when, how]); return when; };
    /** Looks from `sees` until `until`, and turns away. */
    const stare = (sees: number, seconds: number, kind = look) => {
      this.on(sees, () => this.see(kind, sees + seconds));
      turn(sees, 1);
      turn(sees + seconds, 1);
      return sees + seconds;
    };
    turn(at, 0);
    let end: number;
    if (look === 'feint') {
      this.on(at, () => this.halt(at + 0.7));
      turn(at + 0.45, 0.4);
      turn(at + 1.3, 0.4);
      this.on(at + 0.75, () => this.see('feint', at + 1.9));
      end = turn(at + 1.9, 0);
      this.turns = this.turns.slice(-14);
      return end + 0.15;
    }
    const takes = look === 'slow' ? 2.3 : look === 'plain' ? between(random, 0.75, 1.15) : 0.95;
    this.on(at, () => this.halt(at + takes));
    end = stare(at + takes, look === 'crow' ? 6.6 : look === 'close' ? 7 : look === 'double' ? 1.7 : between(random, 3.7, 4.8));
    if (look === 'double') {
      // It turns away, people breathe out, and there it is again.
      turn(end + 0.6, 0.3);
      this.on(end + 0.5, () => this.setOff(0.8));
      const again = turn(end + 0.6 + between(random, 0.8, 1.3), 0.3);
      this.on(again, () => this.halt(again + 0.3));
      end = stare(again + 0.3, between(random, 3, 3.8), 'plain');
    }
    turn(end + 0.85, 0);
    this.turns = this.turns.slice(-14);
    return end + 0.6;
  }

  /** Everybody within reach runs for it, while it slowly turns round. */
  private dash() {
    const { host } = this, { time, random } = host, { lead } = this;
    this.setPart('dash');
    this.stopsAt = null;
    this.moving = true;
    let soonest = Infinity;
    const order = this.playing.sort((a, b) => b.s - a.s);
    for (const r of order) {
      const racing = r.s > lead - DASHES;
      r.v = between(random, ...SPRINT) * (1 + FASTER * r.knack) * (racing ? 1 + 0.018 * (lead - r.s) : 1);
      r.style = 'run';
      r.goes = time + between(random, 0.1, 0.7);
      r.stops = Infinity;
      const far = (TOUCH - r.s) / r.v;
      // A trip costs a few seconds. That is about what the leader is ahead by.
      const trips = racing && order.length > 1 && random() < (r === order[0] ? TRIPS.leader : TRIPS.others) * (1 - SPARED * r.knack);
      r.fate = trips ? { what: 'trip', at: r.goes + far * between(random, 0.25, 0.8) } : null;
      if (racing && (r.mode === 'still' || r.mode === 'wait')) soonest = Math.min(soonest, r.goes - time + far + (trips ? LIES + GETS_UP * 0.75 : 0));
    }
    if (soonest === Infinity) soonest = 6;
    const seconds = Math.max(2, Math.min(3.4, soonest - 0.6));
    this.turns.push([time + soonest - seconds, 0], [time + soonest + 0.25, 1]);
  }

  // --- What that means for everybody ----------------------------------------

  private setOff(pace: number) {
    const { time, random } = this.host, { lead } = this;
    this.moving = true;
    for (const r of this.playing) {
      r.fate = null;
      this.sendOff(r, pace, lead, time + between(random, 0.1, 1) * (1.15 - 0.5 * r.bold));
      // The timid ones stop before anything has happened.
      if (random() < 0.3 * (1 - r.bold)) r.stops = r.goes + between(random, 1.2, 3);
    }
  }

  private sendOff(r: Creeper, pace: number, lead: number, goes: number) {
    const { random } = this.host;
    r.goes = goes;
    r.stops = Infinity;
    r.v = clamp((between(random, ...CREEP) + 0.35 * r.bold) * (1 + FASTER * r.knack) * pace * (1 + (CATCH_UP * Math.max(0, lead - r.s)) / LENGTH), 0.6, 4.2);
    r.style = r.v > 2.5 ? 'run' : r.v < 1.1 ? 'sneak' : pickWeighted(random, [['sneak', r.v < 1.9 ? 4 : 1.5], ['walk', 1.5], ['strut', 2]] as const);
  }

  /** Its head begins to turn, and by `sees` nobody should move any more. Its eyes are on them a little before that. */
  private halt(sees: number) {
    const { time, random } = this.host;
    this.moving = false;
    for (const r of this.all) {
      r.goes = Infinity;
      r.stops = Math.min(r.stops, time + (sees - time) * clamp(between(random, 0.12, 0.65) + 0.25 * r.bold, 0, 0.76));
    }
    if (this.part === 'rise') for (const r of this.all) if (r.mode === 'wait' && r.p.task === 'playing') this.on(r.stops, () => { if (r.mode === 'wait') this.freeze(r); });
  }

  /** It sees them now, until `until`. The lot decides who can't hold still, and when that shows. */
  private see(look: Look, until: number) {
    const { host } = this, { time, random } = host;
    const still = this.playing.filter((r) => r.mode === 'still' || r.mode === 'creep');
    if (look === 'feint') {
      // Some people fall over all by themselves.
      for (const r of still) if (random() < 0.035) this.fall(r);
      return;
    }
    const lead = Math.max(1, this.lead);
    const lots = still.map((r) => ({ r, key: random() ** (1 / ((1 + LEADS_COSTS * clamp(r.s / lead, 0, 1)) * (0.85 + 0.3 * r.bold) * (1 - SPARED * r.knack) * (1 - LUCK * r.lucky))) })).sort((a, b) => b.key - a.key).map(({ r }) => r);
    // Once it has gone on for long enough, the scarecrow gets tired too.
    const tired = clamp(2.2 - (time - this.beganAt) / lasts(this.all.length), 0.35, 1);
    const most = Math.max(0, still.length - 1), exact = still.length * CATCHES[look] * tired;
    const n = Math.min(most, Math.floor(exact) + (random() < exact % 1 ? 1 : 0));
    const [from, to] = [time + 0.7, until - 1.1];
    const doomed = lots.slice(0, n), lucky = lots.slice(n, n + Math.ceil(n * NEAR_MISSES) + 1);
    for (const r of doomed) {
      const what = pickWeighted<Fate>(random, [['late', look === 'double' ? 6 : 3], ['topple', 4], ['sneeze', 1.6], ['row', 1.4]]);
      r.fate = { what, at: what === 'late' ? time + between(random, 0.12, 0.6) : between(random, from, to - 0.8) };
      // Too fast to stop in time. Whoever stood still already can't resist scratching their nose.
      if (what === 'late' && r.mode === 'creep') r.stops = Infinity;
    }
    for (const r of lucky) r.fate = { what: 'sway', at: between(random, from, to - 0.5) };
    for (const r of still) if (r.mode === 'creep' && r.fate?.what !== 'late') this.freeze(r);
    this.visit(look, still, until);
    this.pickStar(look, still, until);
  }

  /** A crow or the scarecrow itself pays somebody a visit. Crows like a head that is where a head should be, so whoever froze in the middle of a step. */
  private visit(look: Look, still: Creeper[], until: number) {
    const { time, random } = this.host;
    if (look !== 'crow' && look !== 'close') return;
    const lead = this.lead, worth = (r: Creeper) => (r.c.userId ? 30 : 0) + random() * 25 + (look === 'close' ? r.s * 4 : (r.s > lead * 0.3 ? 12 : 0) + (r.p.pose === 'statue' ? 0 : 40));
    const r = [...still].sort((a, b) => worth(b) - worth(a))[0];
    if (!r) return;
    if (look === 'crow') this.crow = { id: r.c.id, from: time + 0.5 + CROW_FLIES, until: until - 0.7 };
    else this.close = { id: r.c.id, from: time + 0.4, until: until - RETRACT };
    const at = look === 'crow' ? this.crow!.from + between(random, 1.6, 2.2) : time + 0.4 + STRETCH + between(random, 1.6, 2.3);
    r.fate = random() < 0.55 && this.left > 2 ? { what: random() < 0.75 ? 'sneeze' : 'topple', at } : { what: 'sway', at };
    this.star = { id: r.c.id, at };
  }

  /** The one that the camera waits for. */
  private pickStar(look: Look, still: Creeper[], until: number) {
    const { time, random } = this.host;
    if (look === 'crow' || look === 'close') return;
    const [soon, late] = [time + 1.7, Math.min(time + 2.9, until - 1.2)];
    const falls = (r: Creeper) => r.fate && r.fate.what !== 'late';
    const worth = (r: Creeper) => (r.c.userId ? 14 : 0) + (r.fate!.what === 'sway' ? 0 : r.fate!.what === 'row' ? 18 : 11) + 8 * clamp(r.s / LENGTH, 0, 1) + random() * 9;
    const r = still.filter(falls).sort((a, b) => worth(b) - worth(a))[0];
    if (!r) return void (this.star = null);
    r.fate!.at = clamp(r.fate!.at, soon, Math.max(soon, late));
    this.star = { id: r.c.id, at: r.fate!.at };
  }

  // --- What happens to each of them -------------------------------------------

  private set(r: Creeper, mode: Mode, pose: Pose, doing: string, seconds = Infinity) {
    const { time } = this.host;
    r.mode = mode;
    r.since = time;
    r.until = time + seconds;
    r.p.pose = pose;
    r.p.doing = doing;
    r.p.speed = 0;
  }

  /** Stopped in the middle of a step, or in some position that nobody would choose. */
  private freeze(r: Creeper) {
    const held = r.mode === 'creep' && this.host.random() < 0.4;
    this.set(r, 'still', held ? r.style : 'statue', 'keeping perfectly still');
  }

  /** Flat on the ground for no reason. It isn't looking, so they just get up again. */
  private fall(r: Creeper) {
    this.set(r, 'down', 'floored', 'flat on their back for no reason', LIES);
  }

  private catch(r: Creeper, how: How) {
    const { host } = this, { time, random } = host;
    if (this.result || r.outAt < Infinity) return;
    // The last one can't lose any more.
    const out = r.strikes + 1 >= LIVES && this.left > 2;
    r.fate = null;
    // A crow doesn't come along.
    if (this.crow?.id === r.c.id) this.crow.until = Math.min(this.crow.until, time + JUMPS);
    r.strikes++;
    this.caught.push({ r, at: time, how });
    if (this.caught.length > 60) this.caught.splice(0, 30);
    if (out) r.outAt = time;
    this.set(r, 'caught', how === 'moved' || how === 'sneezed' ? 'found' : 'floored', 'in a lot of trouble with a scarecrow', how === 'moved' || how === 'sneezed' ? JUMPS + random() * 0.4 : 0.75 + random() * 0.5);
    const text = out ? `${how}, and flew over the hedge` : `${how}, and flew back to the start`;
    host.tell(lineFor(r.c), [r.c], text, { group: out ? 'statue-out' : 'statue-back', plural: out ? 'moved, and flew over the hedge' : 'moved, and flew back to the start' });
  }

  private takeOff(r: Creeper) {
    const { random } = this.host, { x: x0, z: z0 } = r.c;
    let to: { x: number; z: number };
    if (r.outAt < Infinity) {
      const side = Math.abs(r.u) < 5 ? r.side : Math.sign(r.u);
      const u1 = HALF + between(random, 3, 5.2), into = between(random, -2.2, 2.2);
      // Out into the aisle, through the middle of an arch.
      const crosses = clamp((AISLE.pillars - side * r.u) / (u1 - side * r.u), 0.3, 1);
      to = onField(clamp(r.s + (middleOfBay(r.s) + into - r.s) / crosses, -9, LENGTH + 5), side * u1);
    } else {
      r.lane = clamp(r.lane + between(random, -4, 4), 1 - HALF, HALF - 1);
      to = onField(-between(random, 1, 9), r.lane);
    }
    const far = Math.hypot(to.x - x0, to.z - z0), y1 = r.outAt < Infinity ? groundHeight(to.x, to.z) + 0.05 : 0;
    r.flight = { x0, z0, x1: to.x, z1: to.z, y1, high: 5 + far * 0.13 + random() * 3 };
    this.set(r, 'fly', 'tumble', r.outAt < Infinity ? 'flying over the hedge' : 'flying back to the start', 1.5 + far / 42);
    // As fast as heads go over heels.
    r.p.speed = 5.5;
    r.c.heading = Math.atan2(to.x - x0, to.z - z0);
  }

  /** One goes, and takes the next one along, and the next. */
  private domino(first: Creeper) {
    const { host } = this, { time, random } = host;
    const still = this.playing.filter((r) => r !== first && r.mode === 'still' && Math.abs(r.s - first.s) < 2.6);
    const nextTo = (r: Creeper, side: number) => still.filter((o) => !who.includes(o) && (o.u - r.u) * side > 0.1).map((o) => ({ o, d: Math.hypot(o.u - r.u, (o.s - r.s) * 1.3) })).sort((a, b) => a.d - b.d)[0];
    const who = [first], right = nextTo(first, 1)?.d ?? 99, wrong = nextTo(first, -1)?.d ?? 99;
    first.side = right < wrong ? 1 : -1;
    // Never so many that the round falls apart.
    const most = Math.min(ROW, 1 + Math.floor(still.length / 3));
    let last = first, at = time;
    while (who.length < most) {
      const next = nextTo(last, first.side);
      if (!next || next.d > 2.1 || random() < 0.06) break;
      last = next.o;
      who.push(last);
      at += 0.1 + next.d * 0.09;
      const r = last;
      this.on(at, () => { if (r.mode === 'still' || r.mode === 'sway') { r.c.heading = Math.PI + first.side * 0.9; this.catch(r, 'was knocked over'); } });
    }
    if (who.length > 2) {
      this.row = { at: time, who };
      const { c } = first;
      host.tell(lineFor(c), [c], `fell over and took ${who.length - 1} others with them`);
    }
  }

  // --- Moving everybody -------------------------------------------------------

  private place(r: Creeper, heading?: number) {
    const { x, z } = onField(r.s, r.u);
    this.host.put(r.p, x, 0, z, heading);
  }

  private walk(r: Creeper, dt: number) {
    const v = Math.min(r.v, r.v * ((this.host.time - r.since) * 3 + 0.3));
    // Towards the scarecrow they all come together.
    const k = clamp(r.s / LENGTH, 0, 1), dash = this.part === 'dash' ? clamp((r.s - LENGTH + 14) / 11, 0, 1) : 0;
    const goal = r.lane * (1 - 0.66 * k ** 1.6) * (1 - 0.82 * dash), aside = clamp(goal - r.u, -0.6 * v, 0.6 * v) * Math.min(1, dt * 2.5) * (dash ? 2 : 1);
    r.s += v * dt;
    r.u += aside;
    r.p.speed = v;
    this.place(r, Math.PI - Math.atan2(aside / dt, v));
  }

  private move(r: Creeper, dt: number) {
    const { time } = this.host, { p, c } = r;
    if (p.task !== 'playing') return;
    const { fate } = r;
    switch (r.mode) {
      case 'wait': case 'still':
        if (this.result) return this.rejoice(r);
        if (time >= r.goes) {
          this.set(r, 'creep', r.style, this.part === 'dash' ? 'running for the scarecrow' : r.style === 'run' ? 'running while it looks away' : 'creeping up on the scarecrow');
          return;
        }
        if (r.mode === 'wait') p.pose = Math.sin(time * 1.1 + c.id * 2.4) > 0.8 ? 'cheer' : 'stand';
        if (!fate || time < fate.at || r.mode === 'wait') return;
        r.fate = null;
        if (fate.what === 'late') this.catch(r, 'moved');
        else if (fate.what === 'sneeze') this.set(r, 'sneeze', 'sneeze', 'about to sneeze', SNEEZE);
        else this.set(r, fate.what === 'sway' ? 'sway' : 'topple', 'wobble', 'wobbling', fate.what === 'row' ? 1.1 : between(this.host.random, 1, 1.7)), (r.fate = fate.what === 'row' ? fate : null);
        return;
      case 'creep': {
        if (this.result) return this.rejoice(r);
        if (fate?.what === 'trip' && time >= fate.at) {
          r.fate = null;
          return this.set(r, 'land', 'floored', 'flat on their face', LIES);
        }
        if (fate?.what === 'late' && time >= fate.at) return this.catch(r, 'moved');
        if (time >= r.stops || (this.part !== 'dash' && r.s > LENGTH - DARES - (c.id % 7) * 0.45)) return this.freeze(r);
        this.walk(r, dt);
        if (this.part === 'dash' && r.s >= TOUCH) this.win(r);
        return;
      }
      case 'sway':
        if (time >= r.until) this.freeze(r);
        return;
      case 'topple':
        if (time < r.until) return;
        if (fate?.what === 'row') this.domino(r);
        c.heading = Math.PI + r.side * 0.9;
        return this.catch(r, 'toppled');
      case 'sneeze':
        if (time - r.since >= SNEEZES_AT + 0.15) this.catch(r, 'sneezed');
        return;
      case 'caught':
        if (time >= r.until) this.takeOff(r);
        return;
      case 'fly': case 'lift': {
        const f = r.flight!, k = Math.min(1, (time - r.since) / (r.until - r.since));
        this.host.put(p, f.x0 + (f.x1 - f.x0) * k, f.y1 * k + f.high * 4 * k * (1 - k), f.z0 + (f.z1 - f.z0) * k, c.heading);
        if (k < 1) return;
        r.flight = null;
        if (r.mode === 'lift') return this.set(r, 'won', 'cheer', 'standing on the arm of the scarecrow');
        [r.s, r.u] = [CROW_FIELD.z - f.z1, f.x1 - CROW_FIELD.x];
        if (r.outAt === Infinity) return this.set(r, 'land', 'floored', 'back at the start', LIES);
        // Nobody survives that.
        this.set(r, 'out', 'floored', 'on the wrong side of the hedge');
        return this.host.die(p);
      }
      case 'land': case 'down':
        if (time >= r.until) this.set(r, 'rise', 'get-up', 'getting back up', GETS_UP);
        return;
      case 'rise':
        if (time < r.until) return;
        this.set(r, 'still', 'stand', 'getting ready to try again');
        c.heading = Math.PI;
        // Straight on, if it still isn't looking.
        if (this.moving) {
          if (this.part === 'dash') [r.goes, r.v, r.style] = [time, SPRINT[1], 'run'];
          else this.sendOff(r, 1.2, this.lead, time + 0.2);
        }
        return;
      case 'out': case 'won': return;
    }
  }

  private rejoice(r: Creeper) {
    // The scarecrow doesn't mind any more.
    if (r.mode === 'creep' || this.host.time - this.wonAt! > 0.3 + (r.c.id % 10) * 0.12) this.set(r, 'won', 'cheer', 'cheering for the winner');
  }

  private win(r: Creeper) {
    const { host } = this;
    this.winner = r;
    this.wonAt = host.time;
    this.star = null;
    // It keeps looking down at whoever that is.
    const turn = turnAt(this.turns, host.time);
    this.turns = [...this.turns.filter(([at]) => at <= host.time), [host.time, turn], [host.time + 0.6, 1]];
    this.agenda = [];
    this.on(host.time + LIFTS.after, () => {
      r.flight = { x0: r.c.x, z0: r.c.z, x1: ARM.x, z1: ARM.z, y1: ARM.y, high: LIFTS.high };
      this.set(r, 'lift', 'float', 'on the way up', LIFTS.takes);
    });
    const places = this.ranking();
    this.result = { places: places.map((o) => [o.c]), won: 'won the game of statues', note: 'The first to touch the scarecrow' };
    for (const o of this.all) host.gain(o.c, 'Stealth', 1.5 + Math.max(0, 2 - o.strikes) * 0.5);
    r.s = LENGTH - 2.1;
    this.place(r, 0);
    this.set(r, 'won', 'cheer', 'standing at the feet of the scarecrow');
  }

  /** Whoever is still in it by how close they are, and then the others, the last one out first. */
  private ranking(): Creeper[] {
    return [...this.all].sort((a, b) => Number(b === this.winner) - Number(a === this.winner) || (a.outAt === b.outAt ? b.s - a.s : b.outAt - a.outAt));
  }

  // --- One step ---------------------------------------------------------------

  private setPart(part: Statues['part']) {
    this.part = part;
    this.partAt = this.host.time;
  }

  step(dt: number) {
    const { time } = this.host;
    while (this.agenda.length && this.agenda[0].at <= time) this.agenda.shift()!.run();
    for (const r of this.all) this.move(r, dt);
    if (time < this.looksAt) return;
    this.looksAt = time + 0.25;
    this.report();
  }

  // --- For the cameras and the screen -----------------------------------------

  private report() {
    const { time } = this.host;
    const spots: GameSpot[] = [];
    const add = (kind: string, who: Creeper[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: who.map((r) => r.c.id), score: score + (who[0].c.userId ? 8 : 0), caption, title });
    this.spots = spots;
    if (this.result || this.part === 'rise') return;
    const front = this.playing.filter((r) => r.mode !== 'fly' && r.mode !== 'land' && r.mode !== 'rise').sort((a, b) => b.s - a.s);
    const [a, b] = front;
    if (this.row && time - this.row.at < 3.5) add('row', this.row.who.slice(0, 1), 84, `${this.row.who[0].c.name} took ${this.row.who.length - 1} others down`);
    for (const r of front) {
      if (spots.length > 9) break;
      const name = r.c.name;
      if (r.mode === 'topple' || r.mode === 'sway') add('wobble', [r], 66, `${name} is wobbling`);
      else if (r.mode === 'sneeze') add('wobble', [r], 74, `${name} has to sneeze`);
      else if (r.mode === 'down') add('down', [r], 58, `${name} fell over for no reason`);
    }
    for (const { r, at, how } of this.caught.slice(-8)) if (time - at < 2.6 && (r.mode === 'caught' || r.mode === 'fly')) add('flung', [r], 54, `${r.c.name} ${how}`);
    if (a) {
      const togo = Math.max(1, Math.round(TOUCH - a.s));
      if (this.part === 'dash') add('dash', b ? [a, b] : [a], 93, b ? `${a.c.name} or ${b.c.name}?` : `Nobody can stop ${a.c.name} now`);
      else if (this.part === 'creep') {
        add('lead', [a], 50, `${a.c.name} is closest, with ${togo} metres to go`);
        const back = front.slice(1, 6).find((r) => r.strikes);
        if (back) add('back', [back], 47, `${back.c.name} is back from the start`);
      } else add('lead', [a], 40, `${a.c.name} is ${togo} metres away, and must not move`);
      const player = front.find((r) => r.c.userId && r !== a);
      if (player) add('one', [player], 26, `${player.c.name} is ${player.p.doing}`);
    }
    spots.sort((x, y) => y.score - x.score);
  }

  board(): GameBoard {
    const { all, part, left } = this, { time } = this.host;
    const name = (r: Creeper) => ({ name: r.c.name, player: r.c.userId !== null });
    if (part === 'rise') return { name: 'Statues', value: COUNT.format(all.length), note: 'Don\'t move while it looks', until: 'players', blocks: [] };
    const order = this.ranking(), over = this.result !== null;
    const blocks: GameBoard['blocks'] = [{
      heading: over ? 'Best three' : 'Closest',
      rows: order.slice(0, over ? 3 : 5).filter((r) => r.outAt === Infinity).map((r, i) => ({ rank: `${i + 1}`, ...name(r), text: r === this.winner ? 'touched it' : r.mode === 'topple' || r.mode === 'sway' ? 'wobbling' : `${Math.max(1, Math.round(TOUCH - r.s))} m` })),
    }];
    const fresh = this.caught.filter((k) => time - k.at < 8).sort((x, y) => Number(!!y.r.c.userId) - Number(!!x.r.c.userId) || y.at - x.at).slice(0, 4);
    if (!over && fresh.length) blocks.push({ heading: 'Sent flying', rows: fresh.map(({ r, how }) => ({ ...name(r), text: r.outAt < Infinity ? 'out' : how === 'was knocked over' ? 'knocked over' : how })) });
    const looking = part === 'look' && turnAt(this.turns, time) > SEES;
    return { name: 'Statues', value: over ? 'Over' : `${COUNT.format(left)} left`, note: over ? '' : looking ? 'Don\'t move!' : part === 'dash' ? 'Run for it!' : 'First to touch it wins', until: over ? '' : `of ${COUNT.format(all.length)}`, blocks };
  }

  facts(): StatuesFacts {
    const last = this.caught[this.caught.length - 1];
    const front = this.ranking().slice(0, 3);
    const round = (v: number) => +v.toFixed(2);
    const visit = (v: Visit | null) => v && { id: v.id, from: round(v.from), until: round(v.until) };
    return {
      turns: this.turns.map(([at, turn]) => [round(at), round(turn)]), look: this.look, count: this.count, stopsAt: this.stopsAt, crow: visit(this.crow), close: visit(this.close),
      caught: last ? { id: last.r.c.id, at: round(last.at) } : null, star: this.star && { id: this.star.id, at: round(this.star.at) },
      front: front.map((r) => r.c.id), toGo: round(Math.max(0, TOUCH - front[0].s)), winner: this.winner?.c.id ?? null, wonAt: this.wonAt,
    };
  }
}

// --- Where people wait --------------------------------------------------------

const APART = { u: 0.9, s: 0.9 };
const WIDE = Math.floor((HALF * 2 - 2) / APART.u);
const ROWS = Math.floor((CROW_FIELD.back - 1.5) / APART.s);
/** The middle of the front rows first, so that a small group stands together. */
const PLACES = Array.from({ length: WIDE * ROWS }, (_, i) => {
  const row = Math.floor(i / WIDE), k = i % WIDE;
  return { s: -1.2 - row * APART.s, u: (k - (WIDE - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * APART.u };
}).sort((a, b) => Math.abs(a.u) * 0.42 - a.s * 1.1 - (Math.abs(b.u) * 0.42 - b.s * 1.1));

export const STATUES: GameRules = {
  id: 'statues',
  fewest: 14,
  /** Everybody comes in through the front. */
  meet(i, { random, nodeBy }): Meeting {
    const spot = PLACES[i % PLACES.length], squeeze = i < PLACES.length ? 0.16 : 0.42;
    const { x, z } = onField(spot.s + between(random, -squeeze, squeeze), spot.u + between(random, -squeeze, squeeze));
    return { x, y: 0, z, node: nodeBy(INSIDE.x, INSIDE.z), heading: Math.PI + between(random, -0.2, 0.2) };
  },
  bus: 'crowfield',
  /** In through the middle of the front. */
  way: () => [{ x: CROW_FIELD.x, z: CROW_FIELD.z + 28 }, INSIDE],
  /** The winner is still up there. */
  home: ({ c }) => (isRemote(c) ? 'beam' : 'walk'),
  start: (host, players) => new Statues(host, players),
};
