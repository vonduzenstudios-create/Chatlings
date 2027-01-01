import { fistsOf, greetingOf, guardOf, hurtBy, type Move, MOVES, nextMove, saveOf, SAVE_TAKES, SEES_IT, stubborn, weightOf } from '../fight/moves';
import { MAX_SKILL, MEDALS, MOST_NAMES, PRIORITY, type ChartName, type GameEvent, type ItemId, type Skill, type Vec3 } from '../../shared';
import { isRemote, livesOut, type Character } from '../sim/character';
import { EVENT_TIMING, EVENTS, type ArenaEvent, type OpenEvent } from '../sim/events';
import { FADE } from '../heal/fallen';
import { ordinal } from '../sim/prizes';
import { between, type Rng } from '../sim/rng';
import { callBack } from '../taming/summons';
import type { Moment } from '../sim/sim';
import { signed, type Arm } from '../sim/smithing';
import { winChance } from '../sim/skills';
import { turnTo } from '../sim/turn';
import { AT_REST, airshipAt, COMES, JUMP, MOORED, onRope, OVER_SQUARE, overField, crossingOf, type Berth, type Leg } from './airship';
import { AT_HAND, gap, HEALTH, inTown, opening, type Fighter, type Stage, type Supply } from './fighter';
import { describeFighter, findSpots, greeting, type Spot } from './report';
import { circleAt, firstStorm, isRing, nextStorm, reachesAt, stormHurts, type Circle, type Storm } from './storm';
import { Bouts } from './bouts';
import { clearing, groundsAt, venueOf, type Venue, type Wild } from './venues';
import { floors, FISTS, powerOf, RANGED, ROCK, SHOTS, stock, THROWN, TREASURES, treasureOf, type Aim, type SupplyKind } from './weapons';

/**
 * The arena: whoever enters goes to the town square, where an airship pulls everybody up. It carries them to an island
 * scattered with weapons, they jump, and the last one standing wins. Nobody steers a fighter. Their skills tilt the odds,
 * their temperament picks their tactics. Whoever is beaten comes apart into little lights and is back at the clinic when the
 * battle is over, which costs them nothing.
 */

export type ArenaPhase = 'closed' | 'entries' | 'lift-off' | 'drop' | 'fight' | 'won';
/** Seconds that each fixed part lasts. The fight lasts until one is left. */
export const ARENA_TIMING = { lift: 12, drop: 13, won: 11 };
/** The airship leaves this long after the first ropes go up, and is over the island this long after the drop begins. Then people jump. */
export const SHIP = { leaves: 8.8, arrives: 5.4 };
const JUMPS = { first: 5, spread: 2.9 };
/** Residents make up the numbers when few people enter. */
const FEWEST = 16;

/** What the battle needs from the town. */
export interface Host {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  /** Break off a chat, a row or a street fight. */
  freeUp(c: Character): void;
  /** Places round the monument, for as many people as there are. */
  meet(i: number): Vec3 & { node: number; heading: number };
  /** Metres along the streets. */
  wayTo(c: Character, node: number): number;
  send(c: Character, node: number, way: Vec3[], hurry: number): void;
  /** Moves someone on along their way. True once they are there. */
  stride(c: Character, dt: number): boolean;
  /** Their own life goes on from where they are. */
  resume(c: Character): void;
  /** Put someone back where they belong in the town. */
  settle(c: Character): void;
  /** The battle is over, and these people were beaten in it, the best first. They come back at the clinic. */
  revive(dead: Character[]): void;
  /** Takes somebody home who was on Last Laugh Island before the battle there. False if they were somewhere else. */
  offIsland(c: Character): boolean;
  announce(event: string, text: string, kind?: GameEvent['kind']): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, extra?: { group?: string; plural?: string }): void;
  moment(m: Moment): void;
  /** Pays someone what their place is worth. Returns what they got: "a silver medal and 126 coins". */
  award(c: Character, place: number, entered: number, event: string): string;
  /** A smith's weapon in place of an ordinary one, if there is one that is just as good. */
  arm(like: ItemId): Arm;
  /** Somebody won with this in their hands. */
  wonWith(c: Character, arm: Arm, event: string): void;
}

export interface Knockout { name: string; player: boolean; by: string | null; at: number }

/** How much the fighting skills weigh: 0 is not at all. Both are small on purpose, see the test about strong fighters. */
const EDGE = 0.05;
/** Toughness that would halve every blow. The most anyone can have is 1000. */
const TOUGH = 20000;
const REACH = 1.45;
/** Health won back by knocking someone out, and for every second in a hiding place. */
const BREATHER = 25;
const REST = 3;
/** How well people get by hiding. */
const RESTED = 62;
/** How fast people walk to the square, as a multiple of their usual speed, and how many seconds before the start they want to be there. */
const HASTE = 1.7, EARLY = 5;
const RISE_WAIT = 0.9;
/** Metres per second that a rope goes up at. */
const HOIST = 9;
/** Balloons are out of sight at this height. */
const RISE_LIMIT = 62;
const FALL_TAKES = 4.8;
/** People jump out within this many metres of the middle of the airship. Where the field is larger than that, they glide this far at most. */
const HATCH = 12, GLIDES = 48;
const LEAVE_TAKES = 3;
const RETURN_FROM = 30;
const RETURN_TAKES = 5;
const SPOTS_EVERY = 0.5;
/** Whoever feels at least this strong, about one in five, starts with their fists while everybody else runs for a weapon. */
const BRAZEN = 1.2;
export const CRATE_FALLS_FOR = 8;
/** Crates are solid, this far from the middle. None come down where the next circle is smaller than this: that is for fighting. */
const CRATE_WIDE = 0.75, CRATE_ROOM = 13;
/** Metres per second for your life, and once you are out of breath. Everyone else runs at about 3.5. */
const SPRINT = 4.7;
const WINDED = 2.8;
/** Everybody races for the first weapon. */
const RUSH = 5.6;
/** In the wild: from this many on, people get a feeling for where others are. */
const FAINT = 60;
/** Without a storm: when this many are left, they go for each other from wherever they are. */
const FEW = 6;
/** Without a storm: after this many seconds every blow gets harder, twice as hard after as many again, so that no fight goes on for ever. */
const LONG = 80;
/** In the wild: while the storm is at least this many metres behind them, people on their way in stop for a fight. */
const AHEAD = 10;
/** In the wild: how much people on the lookout for others prefer places nearer to the next circle. */
const INWARD = 0.5;
/** In the wild: once the storm stands this close, in metres from its middle, nobody waits for it to move them on. */
const GATHER = 70;
/** The storm hurts the last ones, this many, but doesn't finish them off. */
const SPARED = 5;
/** In the last ring of the storm every blow gets harder, twice as hard after this many seconds, so that it is decided by a fight. */
const DECIDES = 25;
/** The most that Running does, at 1000: this much faster while fleeing, and while after somebody who flees. */
const FLEET = 0.08;
/** The swing of a weapon: how long it takes, and when it lands. It matches the clip in src/models/people/clips.ts. */
export const SWING = { takes: 1.15, lands: 0.62 } as const;
/** The pause after a blow, on average, and how long an ordinary blow takes with it, with bare hands and with a weapon. */
const PAUSE = 0.4, BEAT = { fists: 1.865, swing: SWING.takes + PAUSE };
/** How often somebody with a weapon does what their own style is good at instead. */
const OWN_WAY = 0.25;
/** Knocked off your feet: how long you lie there, and how long it takes to get up. */
const LIE = 1.2, GET_UP = 2.4;
const ROLL = 0.8;

/** Where somebody stands to take something. An armoury is wide, so people spread out along the front of it. */
function inFrontOf({ kind, x, z, yaw }: Supply, id: number) {
  if (kind !== 'armoury') return { x, z };
  const along = ((id % 5) - 2) * 0.85;
  return { x: x + Math.sin(yaw) * 1.9 + Math.cos(yaw) * along, z: z + Math.cos(yaw) * 1.9 - Math.sin(yaw) * along };
}

interface Flight { by: Fighter; to: Fighter; aim: Aim; lands: number; hit: boolean; x: number; z: number }

export class Arena {
  phase: ArenaPhase = 'closed';
  /** When this phase began. */
  phaseAt = 0;
  entered = 0;
  left = 0;
  /** The last few who are standing, once there are only that many. */
  get last(): ChartName[] { return this.entered > this.left && this.left <= MOST_NAMES ? this.fighting.map(({ c }) => ({ name: c.name, player: c.userId !== null })) : []; }
  storm: Storm | null = null;
  /** When it last came to a stop, so in the end when it reached its last ring. */
  private ringAt = 0;
  supplies: Supply[] = [];
  /** Those among them that came by parachute. They stay where they are when they are empty. */
  private crates: Supply[] = [];
  /** Latest first. */
  knockouts: Knockout[] = [];
  winner: string | null = null;
  /** The latest to enter, newest first. */
  entrants: { id: number; at: number }[] = [];
  spots: Spot[] = [];
  /** Whoever the opening follows from the street to the island. */
  star: number | null = null;
  /** Where the airship is on its way to, or has been since its last trip. */
  ship: Leg = AT_REST;
  private shipCalled = false;
  /** When it sets off over the field, if it doesn't just hang there. */
  private crossesAt = Infinity;
  /** Where the star comes down. */
  mark: { x: number; z: number } | null = null;
  /** Everyone still in the battle. */
  private fighting: Fighter[] = [];
  /** Everyone who is not in the town right now, winners and losers included. */
  private away: Fighter[] = [];
  /** Those who are out of it, in that order. */
  private beaten: Fighter[] = [];
  private open: OpenEvent | null = null;
  /** Still taking late entries, though the first are on their way up. */
  private forgiving = false;
  /** Players who typed the command of a battle while it was closed. They enter as soon as it opens. */
  private early = new Map<string, Set<number>>();
  private volunteers: { id: number; at: number }[] = [];
  /** It has to be over soon: see `cutShort`. */
  private hurried = false;
  /** The part of the arena's floor that they fight on. The next battle gets another one. */
  field: Circle = { x: 0, z: 0, r: 40 };
  private cells: Fighter[][] = [];
  /** Where somebody stands. Most of an island is empty, so only these are cleared again. */
  private busy: number[] = [];
  /** Everything in the air. */
  private flights: Flight[] = [];
  private round = 0;
  private spotsAt = 0;
  /** In a cup of duels: who meets whom. */
  private bouts: Bouts | null = null;
  get cup() { return this.phase === 'fight' ? this.bouts?.cup ?? null : null; }
  private dashFor = 0;
  private nextSupply = 0;
  /** When the last of them has jumped. */
  private outAt = 0;

  constructor(private host: Host) {}

  /** The battle that is on, or that was the last one. */
  def: ArenaEvent = EVENTS.find((e): e is ArenaEvent => e.kind === 'arena')!;
  get venue(): Venue { return venueOf(this.def.venue); }
  private get ground() { return this.venue.grounds; }
  private get takes() { return this.venue.takes ?? ARENA_TIMING; }

  // --- Entering -----------------------------------------------------------

  /** A player asks to fight in the event with this id. Too early or too late counts for the next one. */
  enter(c: Character, id: string) {
    const now = this.open?.def.id === id;
    if (now && this.phase === 'entries') this.join(c);
    else if (now && this.forgiving) this.joinLate(c);
    else this.early.set(id, (this.early.get(id) ?? new Set()).add(c.id));
  }

  private join(c: Character) {
    const { joined } = this.open!;
    if (joined.has(c.id)) return;
    joined.add(c.id);
    this.entrants.unshift({ id: c.id, at: this.host.time });
    this.entrants.length = Math.min(this.entrants.length, 6);
    if (this.phase === 'entries') this.summon(c, joined.size - 1);
  }

  /** Off to the square. Whoever can't be there in time carries on until the start, and then goes up from where they are. */
  private summon(c: Character, i: number) {
    const { host } = this;
    if (c.arena || c.game || c.voyage || isRemote(c) || (c.ride && c.ride.phase !== 'wait')) return;
    const place = host.meet(i);
    if (host.wayTo(c, place.node) / (c.walkSpeed * HASTE) > this.open!.start - host.time - EARLY) return;
    const f = this.call(c);
    f.stage = 'coming';
    f.walked = true;
    f.faced = place.heading;
    this.away.push(f);
    host.send(c, place.node, [place], HASTE);
  }

  /** The airship sets off, now or a little later. */
  private fly(to: Berth, seconds: number, wait = 0, more: Pick<Leg, 'begins' | 'ends' | 'level'> = {}) {
    const at = this.host.time + wait;
    this.ship = { from: airshipAt(this.ship, at), to, at, until: at + seconds, ...more };
  }

  /** Straight up, behind the others. */
  private joinLate(c: Character) {
    if (this.open!.joined.has(c.id)) return;
    this.join(c);
    const f = this.call(c);
    f.delay = 0;
    this.away.push(f);
    this.fighting.push(f);
    this.entered = this.left = this.fighting.length;
  }

  openEntries(event: OpenEvent) {
    const { host } = this;
    this.open = event;
    this.def = event.def as ArenaEvent;
    this.cells = Array.from({ length: this.ground.side ** 2 }, () => []);
    this.busy = [];
    this.setPhase('entries');
    this.entrants = [];
    this.knockouts = [];
    this.winner = null;
    this.spots = [];
    this.shipCalled = this.hurried = false;
    const seconds = event.start - host.time;
    this.volunteers = host.characters
      .filter((c) => !c.userId && !livesOut(c) && host.random() < 0.4 + c.temperament.bold / 300)
      .map((c) => ({ id: c.id, at: host.time + between(host.random, 0.04, 0.95) * seconds }))
      .sort((a, b) => a.at - b.at);
    for (const id of this.early.get(event.def.id) ?? []) if (!host.characters[id].asleep) this.join(host.characters[id]);
    this.early.delete(event.def.id);
  }

  /** The countdown is over and the ropes go up. False when there is nobody to fight. */
  liftOff(): boolean {
    const { host } = this;
    const { joined } = this.open!;
    const spare = host.characters.filter((c) => !c.userId && !livesOut(c) && !joined.has(c.id));
    while (joined.size < FEWEST && spare.length) this.join(spare.splice(Math.floor(host.random() * spare.length), 1)[0]);
    this.volunteers = [];
    if (joined.size < 2) {
      this.callOff();
      return false;
    }
    const chosen = [...joined].map((id) => host.characters[id]);
    this.star = this.pickStar(chosen).id;
    this.fighting = chosen.map((c) => (c.arena && inTown(c.arena) ? this.board(c.arena) : this.call(c)));
    this.away = [...new Set([...this.away, ...this.fighting])];
    this.entered = this.left = chosen.length;
    this.setPhase('lift-off');
    this.forgiving = true;
    return true;
  }

  private callOff() {
    for (const f of this.away) if (inTown(f)) this.release(f);
    this.away = this.away.filter((f) => f.c.arena);
    this.volunteers = [];
    this.fly(MOORED, 40);
    this.setPhase('closed');
  }

  /** For the admin page: ends the battle. Once it is under way there has to be a winner, so everybody drops out at once, the worst hurt first. */
  cutShort() {
    if (this.phase === 'entries') this.callOff();
    else this.hurried = true;
  }

  /** From here on nobody gets in, so there is a part of the island that fits. */
  private closeEntries() {
    const { host, entered } = this;
    this.forgiving = false;
    this.field = this.venue.field(host.random, entered);
    const gone = host.time - this.phaseAt;
    const { crossing } = this.venue, there = this.takes.lift + (crossing?.arrives ?? SHIP.arrives);
    if (crossing) {
      // It doesn't slow down for them.
      const { from, speed } = crossingOf(this.field, crossing);
      this.fly(from, there - SHIP.leaves, SHIP.leaves - gone, { ends: speed });
    } else this.fly(overField(this.field, this.ground), there - SHIP.leaves, SHIP.leaves - gone);
    host.announce(this.def.name, `has closed its entries. ${entered.toLocaleString('en')} are going up`, 'event-start');
  }

  /** Someone out in the open, and a player if there is one. */
  private pickStar(chosen: Character[]): Character {
    const { random } = this.host;
    const worth = (c: Character) => (c.userId ? 4 : 0) + (c.arena?.stage === 'waiting' ? 8 : 0) + (c.inside ? 0 : 6) + (c.moving ? 0 : 1) + random();
    return chosen.map((c) => ({ c, worth: worth(c) })).reduce((a, b) => (b.worth > a.worth ? b : a)).c;
  }

  private call(c: Character): Fighter {
    const { random, time } = this.host;
    this.host.freeUp(c);
    // Mobs are not allowed in the arena, so one that is out goes back into its orb.
    callBack(c, time);
    const { bold, patient } = c.temperament;
    // Whoever is better at sneaking than at fighting is a little likelier to hide.
    const sneaky = Math.min(20, Math.max(0, this.host.skill(c, 'Stealth') - this.host.skill(c, 'Self-defense')) / 25);
    c.moving = false;
    return (c.arena = {
      c, stage: 'rising', since: time, delay: c.id === this.star ? 0.2 : random() * 2.4, visible: true, pose: 'balloon', speed: 0,
      from: { x: c.x, y: c.y, z: c.z }, to: { x: c.x, z: c.z }, walked: false,
      health: HEALTH, weapon: null, maker: null, form: between(random, 0.8, 1.25) * (1 + bold / 1000), shy: patient - bold * 0.7 + sneaky + between(random, -45, 45) > 10, sight: 8.5 + bold / 25,
      nerve: random() < 0.78 - bold / 260 ? between(random, 22, 46) : 0,
      mode: 'roam', goal: { x: c.x, z: c.z }, supply: null, foe: null, attackers: 0,
      thinkAt: 0, busyUntil: 0, strikeAt: 0, fists: fistsOf(c), move: null, part: 0, startedAt: 0, hits: null, landsAt: 0, leavesAt: 0, aim: null, shot: null, clear: false,
      hitBy: null, hitAt: -99, answered: -99, windedAt: 0, restedAt: 0, leash: 0, chaseUntil: 0, bored: null, boredUntil: 0,
      surpriseUntil: 0, triedAt: 0, triedX: 0, triedZ: 0, aside: 0, upAt: 0, slideX: 0, slideZ: 0, slideUntil: 0, lurked: 0, raced: 0, knockouts: 0, armed: false, cell: 0, faced: c.heading,
    });
  }

  /** From the square onto a rope. */
  private board(f: Fighter): Fighter {
    const { c } = f, { random, time } = this.host;
    c.moving = false;
    return Object.assign(f, { stage: 'rising', since: time, delay: c.id === this.star ? 0.2 : random() * 2.4, speed: 0, pose: 'stand', from: { x: c.x, y: c.y, z: c.z } });
  }

  /** Back to their own life. */
  private release(f: Fighter) {
    const { c } = f;
    c.arena = null;
    this.host.settle(c);
    if (this.host.offIsland(c)) return;
    if (f.walked) this.host.resume(c);
    else c.heading = f.faced;
  }

  // --- Time ---------------------------------------------------------------

  private setPhase(phase: ArenaPhase) {
    this.phase = phase;
    this.phaseAt = this.host.time;
  }

  /** Moves the battle on. True once, when the event is over. */
  step(dt: number): boolean {
    const { time } = this.host;
    const lasted = (seconds: number) => time - this.phaseAt >= seconds;
    let over = false;
    if (this.phase === 'entries') while (this.volunteers.length && this.volunteers[0].at <= time) this.join(this.host.characters[this.volunteers.shift()!.id]);
    if (this.phase === 'entries' && !this.shipCalled && time >= this.open!.start - COMES.before) {
      this.shipCalled = true;
      this.fly(OVER_SQUARE, COMES.takes);
    }
    if (this.forgiving && lasted(Math.min(EVENT_TIMING.forgives, this.takes.lift))) this.closeEntries();
    if (this.phase === 'lift-off' && lasted(this.takes.lift)) this.drop();
    if (time >= this.crossesAt) {
      const crossing = this.venue.crossing!, { to, speed } = crossingOf(this.field, crossing);
      this.crossesAt = Infinity;
      this.fly(to, crossing.seconds, 0, { begins: speed, ends: speed, level: true });
    }
    // Everybody is out, and it would only be in the way.
    if ((this.phase === 'drop' || this.phase === 'fight') && this.ship.to !== MOORED && this.crossesAt === Infinity && time >= this.outAt) this.fly(MOORED, 28, 0, { begins: this.ship.ends });
    if (this.phase === 'drop' && lasted(this.takes.drop)) this.begin();
    // Leftover weapons are cleared away before the cameras close in on the winner.
    if (this.phase === 'won' && this.supplies.length && lasted(1.3)) this.supplies = [];
    if (this.phase === 'won' && lasted(ARENA_TIMING.won)) {
      this.setPhase('closed');
      for (const f of this.fighting) this.enterStage(f, 'leaving');
      this.bringBack();
      this.fighting = [];
      this.storm = null;
      this.star = this.mark = null;
      over = true;
    }
    if (this.phase === 'fight') {
      if (this.bouts) this.referee(this.bouts, time);
      else this.weather(time);
      this.sortIntoCells();
      this.land(time);
      if (this.left === 2) this.makeRoom(time);
      if (this.hurried) for (const f of [...this.fighting].sort((a, b) => a.health - b.health).slice(0, Math.min(this.left - 1, Math.ceil(this.left / 25)))) this.knockOut(f, null);
    }
    for (const f of this.away) this.live(f, time, dt);
    if (this.away.some((f) => !f.c.arena)) this.away = this.away.filter((f) => f.c.arena);
    if (this.phase === 'fight' && time >= this.spotsAt) {
      this.spotsAt = time + SPOTS_EVERY;
      this.spots = this.bouts?.part === 'call' ? this.bouts.ready().map(([a, b]) => greeting(a, b)) : findSpots(this.fighting, (f, reach, visit) => this.around(f.c, reach, visit), this.venue.wild);
    }
    return over;
  }

  /** Everybody who was beaten, the last of them first. */
  private bringBack() {
    const dead = this.beaten.reverse().filter((f) => f.c.arena === f).map((f) => f.c);
    for (const c of dead) c.arena = null;
    this.beaten = [];
    this.host.revive(dead);
  }

  private enterStage(f: Fighter, stage: Stage) {
    f.stage = stage;
    f.since = this.host.time;
    f.speed = 0;
    f.delay = 0;
    f.pose = stage === 'down' ? 'down' : stage === 'fighting' ? 'stand' : stage === 'leaving' ? 'balloon' : 'glide';
    if (stage !== 'fighting' && f.foe) this.forget(f);
  }

  private live(f: Fighter, time: number, dt: number) {
    const { c } = f;
    const age = time - f.since;
    switch (f.stage) {
      case 'coming':
        if (this.host.stride(c, dt)) {
          f.stage = 'waiting';
          c.heading = f.faced;
          c.moving = false;
        }
        f.speed = c.moving ? c.walkSpeed * c.pace * c.hurry : 0;
        f.pose = f.speed > 2.8 ? 'run' : f.speed > 0 ? 'walk' : 'stand';
        break;
      case 'waiting': f.pose = 'stand'; break;
      case 'rising': {
        const t = Math.max(0, age - f.delay - RISE_WAIT);
        if (!f.walked) {
          c.y = f.from.y + 1.2 * t * t;
          f.pose = age > f.delay ? 'balloon' : 'stand';
          f.visible = c.y - f.from.y < RISE_LIMIT;
          break;
        }
        const up = t < 1 ? (HOIST / 2) * t * t : HOIST * (t - 0.5), share = up / (OVER_SQUARE.y - f.from.y);
        f.pose = age > f.delay + RISE_WAIT * 0.6 ? 'hoist' : 'stand';
        f.visible = share < 0.97;
        if (!f.visible) break;
        Object.assign(c, onRope(OVER_SQUARE, f.from, share));
        break;
      }
      case 'dropping': {
        const u = Math.min(1, (age - f.delay) / (this.venue.crossing?.falls ?? FALL_TAKES)), k = Math.max(0, u);
        f.visible = u > 0;
        c.x = f.from.x + (f.to.x - f.from.x) * k;
        c.z = f.from.z + (f.to.z - f.from.z) * k;
        const land = this.ground.heightAt(f.to.x, f.to.z);
        const path = land + (f.from.y - land) * (1 - k) ** 1.25;
        // Whoever came down on a cliff glides off it again, rather than dropping down its face.
        c.y = Math.max(this.ground.heightAt(c.x, c.z), path, u < 1 && c.y <= f.from.y ? c.y - 45 * dt : path);
        f.pose = u < 1 ? 'glide' : 'stand';
        // Where they come down one by one, the last are still in the air when the first already fight.
        if (u >= 1 && this.phase === 'fight') this.enterStage(f, 'fighting');
        break;
      }
      case 'fighting':
        if (this.phase === 'fight') this.fight(f, time, dt);
        else f.pose = this.phase === 'won' ? 'cheer' : f.pose;
        break;
      case 'down':
        if (age < FADE.falls + FADE.takes) break;
        f.stage = 'gone';
        f.visible = false;
        break;
      case 'gone': break;
      case 'leaving':
        // The next battle may have opened by now, and somewhere else.
        c.y = (groundsAt(c.x, c.z) ?? this.ground).heightAt(c.x, c.z) + 9 * Math.max(0, age - 0.4) ** 2;
        if (age <= LEAVE_TAKES) break;
        this.enterStage(f, 'returning');
        this.host.settle(c);
        this.host.offIsland(c);
        c.y = c.baseY + RETURN_FROM;
        break;
      case 'returning': {
        const u = Math.min(1, age / RETURN_TAKES);
        f.visible = !c.inside;
        this.host.settle(c);
        c.y = c.baseY + RETURN_FROM * (1 - u) ** 1.25;
        if (u < 1 && f.visible) break;
        this.release(f);
      }
    }
  }

  // --- The island ---------------------------------------------------------

  private clearCells() { for (const cell of this.busy) this.cells[cell].length = 0; this.busy.length = 0; }
  private stands(f: Fighter) {
    f.cell = this.ground.cellOf(f.c.x, f.c.z);
    if (this.cells[f.cell].push(f) === 1) this.busy.push(f.cell);
  }

  private drop() {
    const { random, time } = this.host;
    this.setPhase('drop');
    const n = this.fighting.length;
    const { field, venue } = this, { crossing } = venue, line = crossing && crossingOf(field, crossing);
    this.crossesAt = crossing ? time + crossing.arrives : Infinity;
    this.outAt = time + (crossing ? crossing.arrives + crossing.seconds : JUMPS.first + JUMPS.spread + 0.6);
    const radius = venue.landsWithin(field, n);
    const roomy = venue.apart?.(field, n) ?? Math.min(4, radius / Math.sqrt(n));
    this.bouts = venue.duels ? new Bouts(random, field, n) : null;
    this.storm = null;
    this.round = 0;
    if (venue.storm) ({ storm: this.storm, round: this.round } = firstStorm(random, field, time + this.takes.drop, venue.storm));
    this.flights = [];
    this.supplies = [];
    this.crates = [];
    for (const { kind, x, z, yaw } of venue.weapons(random, field, n)) this.supply(kind, x, z, yaw, 0);
    this.clearCells();
    this.bouts?.draw(this.fighting);
    for (const f of this.fighting) {
      const { c } = f;
      this.enterStage(f, 'dropping');
      f.visible = false;
      f.delay = c.id === this.star ? JUMPS.first + 0.5 : JUMPS.first + random() * JUMPS.spread;
      // The one that the camera waits for lands where it can see them coming.
      const open = venue.wild && c.id === this.star, inTheOpen = (reach: number) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => this.ground.isClear(c.x + Math.sin(k * 0.785) * reach, c.z + Math.cos(k * 0.785) * reach, 0.6));
      if (this.bouts) Object.assign(c, this.bouts.cornerOf(f));
      else for (let tries = 0; tries < (open ? 600 : venue.wild ? 60 : 12); tries++) {
        const a = random() * Math.PI * 2, d = Math.sqrt(between(random, 0.04, 1)) * radius;
        const to = venue.landing?.(random, field) ?? { x: field.x + Math.sin(a) * d, z: field.z + Math.cos(a) * d };
        c.x = to.x;
        c.z = to.z;
        f.cell = this.ground.cellOf(c.x, c.z);
        if (this.ground.isClear(c.x, c.z, 0.7) && !this.near(c, venue.wild ? roomy * 0.95 ** tries : roomy) && (!open || (inTheOpen(7) && inTheOpen(14) && venue.wild!.bare(c, tries < 300 ? 9 : tries < 500 ? 7 : 4)))) break;
      }
      this.stands(f);
      // From the hatch, or as near to it as they can glide from.
      const out = gap(c, field), k = Math.min(1, Math.max(Math.min(0.3, HATCH / (out || 1)), 1 - GLIDES / (out || 1)));
      f.to = { x: c.x, z: c.z };
      if (c.id === this.star) this.mark = f.to;
      if (crossing && line) {
        // They jump where they are nearest to it. The one that the camera waits for lands as the battle begins.
        const last = this.takes.drop - crossing.falls, share = c.id === this.star ? (last - crossing.arrives) / crossing.seconds : line.share(c);
        f.delay = crossing.arrives + share * crossing.seconds;
        const ship = line.at(share), far = gap(ship, c), back = Math.min(1, crossing.glides / (far || 1));
        f.from = { x: c.x + (ship.x - c.x) * back, y: ship.y, z: c.z + (ship.z - c.z) * back };
        c.heading = Math.atan2(c.x - f.from.x, c.z - f.from.z);
        continue;
      }
      f.from = { x: field.x + (c.x - field.x) * k, y: this.ground.heightAt(field.x, field.z) + JUMP, z: field.z + (c.z - field.z) * k };
      c.heading = this.bouts?.facing(f) ?? Math.atan2(field.x - c.x, field.z - c.z);
    }
  }

  private near(at: { x: number; z: number }, room: number, but: Fighter | null = null): boolean {
    let found = false;
    this.around(at, room, (f) => { found ||= f !== but; });
    return found;
  }

  private supply(kind: SupplyKind, x: number, z: number, yaw: number, landsAt: number) {
    const s: Supply = { id: this.nextSupply++, kind, x, z, yaw, landsAt, weapons: stock(this.host.random, kind).map((id) => this.host.arm(id)), opener: null, worked: 0 };
    this.supplies.push(s);
    if (kind === 'crate') this.crates.push(s);
  }

  private clearing(at: { x: number; z: number }, from: number, to: number) { return clearing(this.ground, this.host.random, at, from, to); }

  private begin() {
    this.setPhase('fight');
    this.bouts?.begin('fight', this.host.time);
    this.dashFor = this.venue.dash(this.field);
    this.spotsAt = 0;
    for (const f of this.fighting) {
      if (f.pose === 'glide' || !f.visible) continue;
      this.enterStage(f, 'fighting');
      f.thinkAt = this.host.time + this.host.random() * 0.8;
    }
  }

  /** Moves a cup on, and sends home whoever is behind when the time is up. */
  private referee(bouts: Bouts, time: number) {
    const { round, part } = bouts;
    for (const [loser, winner] of bouts.step(time, this.fighting)) this.knockOut(loser, winner);
    if (bouts.round !== round || bouts.part !== part) for (const f of this.fighting) f.thinkAt = time;
    if (bouts.round !== round) this.field = this.venue.field(this.host.random, this.left);
  }

  /** In a cup there is one person to think of. */
  private duel(f: Fighter, bouts: Bouts, time: number) {
    const foe = bouts.foeOf(f);
    if (foe) { this.target(f, foe, 99); return; }
    this.forget(f);
    f.landsAt = f.leavesAt = 0;
    f.mode = 'called';
    // Whoever has won stays for the cheer.
    f.goal = bouts.part === 'call' ? bouts.cornerOf(f) : { x: f.c.x, z: f.c.z };
    if (bouts.part !== 'call') f.thinkAt = time + 0.5;
  }

  private weather(time: number) {
    const s = this.storm;
    if (!s || time < s.closedAt) return;
    this.round++;
    this.ringAt = time;
    this.storm = nextStorm(s.to, s.heart, time, this.round, this.venue.storm!);
    this.sendCrates(this.storm.to, time);
  }

  /** While the storm waits, care packages come down inside the next circle for everyone to fight over. */
  private sendCrates(into: Circle, time: number) {
    if (into.r < CRATE_ROOM || this.left <= 3) return;
    const { random } = this.host, { wild } = this.venue;
    const many = Math.min(9, Math.max(2, Math.round(Math.sqrt(this.left) / 4)));
    for (let k = 0; k < many; k++) {
      // Out in the open, where everybody can see it and whoever opens it, and not next to another one.
      const places = Array.from({ length: 10 }, () => {
        const [x, z] = this.clearing(into, 0, into.r * 0.7), y = this.ground.heightAt(x, z);
        const steep = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => Math.abs(this.ground.heightAt(x + a, z + b) - y)));
        const apart = Math.min(30, ...this.crates.map((s) => gap(s, { x, z })));
        return { x, z, worth: apart + (!wild || wild.bare({ x, z }, 5) ? 14 : 0) - steep * 40 };
      });
      const { x, z } = places.reduce((a, b) => (b.worth > a.worth ? b : a));
      this.supply('crate', x, z, random() * Math.PI * 2, time + CRATE_FALLS_FOR);
    }
  }

  /** The last two fight it out in the open: nothing left to fetch, and nothing in front of the cameras. */
  private makeRoom(time: number) {
    const last = this.knockouts[0];
    if (!last || time - last.at < 1.5 || !this.crates.some((s) => s.weapons.length)) return;
    // The empty ones may stay.
    this.crates = this.crates.filter((s) => !s.weapons.length);
    this.supplies = this.supplies.filter((s) => s.kind !== 'crate' || !s.weapons.length);
    for (const f of this.fighting) if (f.mode === 'arm') {
      f.mode = 'roam';
      f.supply = null;
      f.thinkAt = time;
    }
  }

  // --- Seeing each other --------------------------------------------------

  private sortIntoCells() {
    this.clearCells();
    for (const f of this.fighting) this.stands(f);
  }

  /** Everyone still fighting within some metres. */
  private around(at: { x: number; z: number }, reach: number, visit: (f: Fighter, distance: number) => void) {
    const { side, cell } = this.ground;
    const span = Math.ceil(reach / cell), home = this.ground.cellOf(at.x, at.z);
    const i0 = home % side, j0 = Math.floor(home / side);
    for (let j = Math.max(0, j0 - span); j <= Math.min(side - 1, j0 + span); j++)
      for (let i = Math.max(0, i0 - span); i <= Math.min(side - 1, i0 + span); i++)
        for (const f of this.cells[j * side + i]) {
          const d = gap(f.c, at);
          if (d <= reach) visit(f, d);
        }
  }

  /** The nearest person to go for. Hidden people are hard to spot, and nobody piles on to a fight that has enough in it. */
  private nearestFoe(f: Fighter, sight: number): Fighter | null {
    const { host: { time }, venue: { wild } } = this, afar = !!f.weapon && !!RANGED[f.weapon];
    // On a large island even the last few have to look for each other, until the storm has brought them together.
    const lost = wild && this.storm!.from.r > 34, { cornered } = this;
    let best: Fighter | null = null, bestScore = Infinity;
    const consider = (o: Fighter, d: number) => {
      if (o === f || o.stage !== 'fighting' || (o.pose === 'hide' && this.left > 6 && d > 4 * (1 - 0.25 * this.stealth(o)))) return;
      if (this.left > 2 && (o.upAt > time || (o === f.bored && time < f.boredUntil))) return;
      if (wild && !cornered && (lost || this.left > 4) && !wild.sees(f.c, o.c, afar)) return;
      if (o.attackers >= 2 && o.foe !== f && this.left > 4) return;
      const score = d + o.attackers * 5;
      if (score < bestScore) { best = o; bestScore = score; }
    };
    // Without a storm only the very last go for somebody out of sight. Anybody else would give up at once, and again and again, and stand there for ever.
    if (this.left <= (this.storm ? 12 : FEW) && !lost) for (const o of this.fighting) consider(o, gap(o.c, f.c));
    else this.around(f.c, sight, consider);
    return best;
  }

  /** 0 to 1. */
  private stealth(f: Fighter) { return this.host.skill(f.c, 'Stealth') / MAX_SKILL; }

  /** The nearest person who is after them. */
  private hunterOf(f: Fighter): Fighter | null {
    if (!f.attackers) return null;
    let best: Fighter | null = null, bestD = 17;
    this.around(f.c, bestD, (o, d) => { if (o.foe === f && d < bestD) { best = o; bestD = d; } });
    return best;
  }

  // --- Deciding -----------------------------------------------------------

  private forget(f: Fighter) {
    if (f.foe) f.foe.attackers--;
    f.foe = null;
    f.clear = false;
  }
  private target(f: Fighter, foe: Fighter, leash = f.sight + 4, patience = 99) {
    f.leash = leash;
    f.mode = 'hunt';
    if (f.foe === foe) return;
    this.forget(f);
    f.foe = foe;
    f.chaseUntil = this.host.time + patience;
    foe.attackers++;
  }
  private leaveAlone(f: Fighter, seconds: number) {
    f.bored = f.foe;
    f.boredUntil = this.host.time + seconds;
    this.forget(f);
  }

  /** Where they can be for now. */
  private safeFor(f: Fighter, time: number): Circle {
    const s = this.storm;
    if (!s) return this.field;
    // The first sweep is only for show. Nobody walks out to meet it.
    if (this.round < 0) return s.to;
    // Careful people leave for the next circle early, bold ones at the last moment.
    const { c } = f, { wild } = this.venue, crow = gap(s.to, c) - s.to.r;
    const way = wild && crow > 0 ? Math.max(crow, wild.metres(c, s.to) - s.to.r * 0.9) : crow;
    // On a large island they stay for as long as they can, or everybody would be on the road all the time.
    const leaves = wild ? reachesAt(s, c) - (f.shy ? 10 : 5) - Math.max(0, way - crow * 0.9) * 0.16 : s.closesAt - (f.shy ? 9 : 4) - way * 0.15;
    return way > 0 && time > leaves ? s.to : s.from;
  }

  /** The storm stands round its last ring. Nobody runs, hides or gives up on anybody in there. */
  private get cornered() { return this.storm !== null && isRing(this.storm.from, this.venue.storm!); }

  /** Is the edge of the storm right behind them, or past them already? */
  private chased(c: Character, time: number) { const now = circleAt(this.storm!, time); return now.r - gap(now, c) < 3; }

  /** On the way in: a fight with somebody close by, as long as the storm is far enough behind. */
  private meets(f: Fighter, safe: Circle, time: number): boolean {
    const now = circleAt(this.storm!, time), round = this.venue.wild!.metres(f.c, safe) - gap(safe, f.c);
    // Round the cliffs it is further than it looks, and the storm comes straight through them.
    if (now.r - gap(now, f.c) < AHEAD + round * 0.8) return false;
    const aim = f.weapon ? RANGED[f.weapon] : undefined;
    if (this.saveYourself(f, safe, time, aim) || this.keepAtIt(f, time, aim)) return true;
    const reach = this.notices(f, aim), foe = this.nearestFoe(f, reach);
    if (!foe) return false;
    this.target(f, foe, reach + 4);
    this.keepAtIt(f, time, aim);
    return true;
  }

  /** How far out people look for each other. Without a storm to drive them together they do it by themselves, closer the fewer there are. */
  private roams(safe: Circle) { return this.storm ? Math.max(1, safe.r * 0.8) : Math.min(safe.r * 0.6, 5 + 2.6 * Math.sqrt(this.left)); }

  /** From how far away they pick a foe. On an open floor the last few can't miss each other. */
  private notices(f: Fighter, aim: Aim | undefined) {
    if (!this.storm && this.left <= FEW) return this.field.r * 2;
    // Out by the wall they have only eyes for the way back, unless somebody is right in front of them.
    if (this.farOut(f)) return 3;
    return aim ? aim.range : f.sight;
  }
  private farOut(f: Fighter) { return !this.storm && gap(f.c, this.field) > this.roams(this.field) + 6; }

  private think(f: Fighter, time: number) {
    const { random } = this.host;
    const { c } = f;
    f.thinkAt = time + between(random, 0.35, 0.7);
    if (this.bouts) { this.duel(f, this.bouts, time); return; }
    if (f.pose === 'hide' && f.mode === 'hide' && this.near(c, 10, f)) f.lurked += 0.52;
    const { wild } = this.venue, safe = this.safeFor(f, time);
    const outside = this.storm !== null && gap(safe, c) > Math.max(0.5, safe.r - 1);
    if (outside && safe.r > 1) {
      if (wild && this.meets(f, safe, time)) return;
      // Through the valleys they all head for the middle, and stop as soon as they are safe.
      if (wild) { wild.metres(c, safe); f.goal = { x: safe.x, z: safe.z }; }
      else if (f.mode !== 'flee') {
        const a = random() * Math.PI * 2, d = random() * safe.r * 0.6;
        f.goal = { x: safe.x + Math.sin(a) * d, z: safe.z + Math.cos(a) * d };
      }
      f.mode = 'flee';
      // Still hit back at someone in the way.
      if (f.foe && gap(f.foe.c, c) > 3) this.forget(f);
      return;
    }
    const aim = f.weapon ? RANGED[f.weapon] : undefined;
    if (this.saveYourself(f, safe, time, aim)) return;
    if (this.answer(f, safe, time)) return;
    if (this.dashes(f, safe)) return;
    if (this.keepAtIt(f, time, aim)) return;
    this.forget(f);

    const wanted = this.bestSupply(f, safe, this.dashing ? 8 : undefined);
    const reach = this.notices(f, aim), foe = this.nearestFoe(f, reach);
    const thief = wanted?.opener;
    // Somebody else is at it already, and not looking.
    if (wanted && thief && thief !== f && opening(thief) === wanted && thief.attackers < 2 && gap(wanted, c) < 16) { this.target(f, thief, 20, 8); return; }
    if (wanted && !(foe && gap(foe.c, c) < 3.5 && random() < 0.5 + c.temperament.bold / 250)) {
      f.mode = 'arm';
      f.supply = wanted;
      f.goal = inFrontOf(wanted, c.id);
      return;
    }
    if (!this.cornered && (f.health < Math.min(RESTED, f.nerve + 25) || (f.shy && this.left > Math.max(5, this.entered * 0.3)))) {
      // Jump out at someone who comes too close.
      if (foe && gap(foe.c, c) < 3.4) {
        if (f.pose === 'hide') f.surpriseUntil = time + 2;
        this.target(f, foe);
        return;
      }
      // An archer in a bush is still an archer.
      if (foe && aim && this.sees(f, foe, aim)) { this.target(f, foe, aim.range); return; }
      if (this.hide(f, safe, 24)) return;
    }
    if (foe) { this.target(f, foe, Math.max(reach, aim ? aim.range : 0) + 4); this.keepAtIt(f, time, aim); return; }
    if (f.mode !== 'roam' || gap(f.goal, c) < (wild ? 4 : 1.5) || gap(f.goal, safe) > (this.storm ? safe.r : this.roams(safe) + 1)) {
      f.mode = 'roam';
      // Near the end they go on ahead to where the storm will stop, and meet there.
      if (wild) { f.goal = this.lookAround(f, this.storm!.from.r < GATHER ? this.storm!.to : safe, wild); return; }
      const [x, z] = this.clearing(safe, 0, this.roams(safe));
      f.goal = { x, z };
    }
  }

  /** Nobody in sight: off to where something might be going on. */
  private lookAround(f: Fighter, safe: Circle, wild: Wild): { x: number; z: number } {
    const { random } = this.host, { c } = f;
    // Noise from a fight nearby draws the curious.
    if (random() < 0.25 + c.temperament.bold / 180) {
      let noise: Fighter | null = null, nearest = 42;
      this.around(c, nearest, (o, d) => { if (o !== f && o.foe && d < nearest && gap(o.foe.c, o.c) < 5 && wild.reaches(c, o.c)) { noise = o; nearest = d; } });
      if (noise) return { x: (noise as Fighter).c.x, z: (noise as Fighter).c.z };
    }
    // Whoever has nothing in their hands looks for a camp first.
    const there = (list: readonly { x: number; z: number }[], reach: number) => list.filter((h) => { const d = gap(h, c); return d > 9 && d < reach && gap(h, safe) < safe.r - 3; });
    let list = !f.weapon && random() < 0.6 ? there(wild.camps, 110) : [];
    if (!list.length) list = there(wild.haunts, 85);
    if (!list.length) list = there(wild.haunts, Infinity);
    if (list.length && safe.r > 24) {
      // Mostly onwards, rather than back to where they have just been.
      // With only a few on a whole island they would never meet, so many of them have a feeling where the nearest one is.
      const scent = this.left <= FAINT && random() < 0.6 ? this.fighting.reduce<Fighter | null>((a, o) => (o !== f && (!a || gap(o.c, c) < gap(a.c, c)) ? o : a), null) : null;
      // And towards the next circle, so that fewer of them have to run when the storm comes.
      const next = this.storm!.to;
      const ahead = (h: { x: number; z: number }) => Math.cos(Math.atan2(h.x - c.x, h.z - c.z) - c.heading) * 22 - gap(h, c) * 0.4 + random() * 40 - (scent ? gap(h, scent.c) : 0) - Math.max(0, gap(h, next) - next.r) * INWARD;
      return list.map((h) => ({ h, worth: ahead(h) })).reduce((a, b) => (b.worth > a.worth ? b : a)).h;
    }
    for (let tries = 0; tries < 6; tries++) {
      const [x, z] = this.clearing(safe, 0, Math.max(1, safe.r * 0.8));
      if (gap(c, { x, z }) < 34 && wild.reaches(c, { x, z })) return { x, z };
    }
    return { x: safe.x, z: safe.z };
  }

  private get dashing() { return this.host.time < this.phaseAt + this.dashFor; }

  /** At the start of some battles nearly everybody runs for a weapon first. The strongest start with their fists. */
  private dashes(f: Fighter, safe: Circle): boolean {
    if (f.weapon || !this.dashing || f.form > BRAZEN) return false;
    const wanted = this.bestSupply(f, safe, Infinity);
    if (!wanted) return false;
    this.forget(f);
    f.mode = 'arm';
    f.supply = wanted;
    f.goal = inFrontOf(wanted, f.c.id);
    return true;
  }

  private sees(f: Fighter, foe: Fighter, aim: Aim) {
    return (f.clear = gap(f.c, foe.c) < aim.range && this.ground.clearLine(f.c, foe.c));
  }

  private hide(f: Fighter, safe: Circle, reach: number): boolean {
    if (f.mode === 'hide' && gap(f.goal, safe) < safe.r - 1) return true;
    const bush = this.hidingPlace(f.c, safe, reach);
    if (!bush) return false;
    f.mode = 'hide';
    f.goal = bush;
    return true;
  }

  /** The badly hurt run for it, and archers step back from someone who gets too close. */
  private saveYourself(f: Fighter, safe: Circle, time: number, aim: Aim | undefined): boolean {
    const { random } = this.host;
    const { c } = f;
    if (f.mode === 'escape' && !this.cornered) {
      const from = this.hunterOf(f);
      if (from && (time < f.windedAt || gap(from.c, c) > 2.6)) {
        f.goal = this.wayOut(f, from.c, safe);
        return true;
      }
      // Caught: from now on it takes more to scare them.
      if (from) { f.nerve *= 0.4; this.target(f, from); return true; }
      f.mode = 'roam';
      return f.health < RESTED && this.hide(f, safe, 24);
    }
    if (time < f.restedAt || this.left <= 2 || this.cornered) return false;
    const scared = f.health < f.nerve;
    if (!scared && !aim) return false;
    const from = this.hunterOf(f);
    if (!from) return false;
    const d = gap(from.c, c);
    if (scared ? d > 9 : d > 4.5 || random() < 0.45) return false;
    this.forget(f);
    f.mode = 'escape';
    f.windedAt = time + (scared ? between(random, 3, 5.5) : between(random, 1.3, 2.2));
    f.restedAt = f.windedAt + (scared ? 12 : 6);
    f.goal = this.wayOut(f, from.c, safe);
    return true;
  }

  /** Somewhere to run to, away from someone and still inside the circle. */
  private wayOut(f: Fighter, from: { x: number; z: number }, all: Circle) {
    const { c, goal } = f;
    // Without a storm they stay about where the others are, instead of running off to the wall.
    const near = this.roams(all) + 12, safe = this.storm || gap(c, all) > near ? all : { ...all, r: near };
    const away = Math.atan2(c.x - from.x, c.z - from.z);
    // Keep going the same way for as long as it makes sense.
    const now = Math.atan2(goal.x - c.x, goal.z - c.z);
    if (gap(goal, c) > 3 && gap(goal, safe) < safe.r - 1 && Math.cos(now - away) > 0.3) return goal;
    const side = this.host.random() < 0.5 ? 1 : -1;
    for (const reach of [13, 6]) for (const turn of [0.2, -0.4, 0.8, -0.9, 1.3, -1.4, 1.8, -1.9]) {
      const a = away + turn * side, x = c.x + Math.sin(a) * reach, z = c.z + Math.cos(a) * reach;
      if (gap(safe, { x, z }) < safe.r - 2 && this.ground.isClear(x, z, 0.6)) return { x, z };
    }
    return { x: safe.x, z: safe.z };
  }

  /** What to do about being hit. */
  private answer(f: Fighter, safe: Circle, time: number): boolean {
    const by = f.hitBy;
    if (!by || by.stage !== 'fighting' || time - f.hitAt > 2.5) return false;
    const { random } = this.host;
    const d = gap(by.c, f.c);
    if (d < 5) {
      if (!f.foe || gap(f.foe.c, f.c) > 3) this.target(f, by);
      return false;
    }
    if (f.answered === f.hitAt) return f.mode === 'hide';
    f.answered = f.hitAt;
    if (f.foe && gap(f.foe.c, f.c) < 3) return false;
    // Shot at: run at them, or run for cover.
    if (random() < 0.55 + f.c.temperament.bold / 250) { this.target(f, by, 34, between(random, 7, 12)); return false; }
    f.mode = 'roam';
    if (!this.hide(f, safe, 15)) return false;
    this.forget(f);
    return true;
  }

  /** Sticks with the foe they have, unless there is no point or something better comes by. */
  private keepAtIt(f: Fighter, time: number, aim: Aim | undefined): boolean {
    const { random } = this.host;
    const { foe, c } = f;
    if (!foe) return false;
    const d = gap(foe.c, c);
    const running = foe.mode === 'escape';
    if (running && f.chaseUntil > time + 12) {
      // Some go after them. Others find something better to do.
      if (this.left > 3 && random() > 0.66 + c.temperament.bold / 300) { this.leaveAlone(f, 9); return false; }
      f.chaseUntil = time + between(random, 5, 11);
      f.leash = 22;
    }
    if (d > f.leash || time > f.chaseUntil) { this.leaveAlone(f, 6); return false; }
    if (running && d > 4 && this.left > 3) {
      const other = this.nearestFoe(f, 4.5);
      if (other && other !== foe && random() < 0.5) { this.target(f, other); return true; }
    }
    f.mode = 'hunt';
    if (aim) this.sees(f, foe, aim);
    else if (d > 4 && time > f.strikeAt) {
      // A spear for whoever is worth it, and rocks for those who run away.
      const spear = f.weapon ? THROWN[f.weapon] : undefined;
      const throws = spear && d < spear.range && random() < 0.22 ? spear : d < ROCK.range && random() < (running ? 0.28 : 0.07) ? ROCK : null;
      if (throws && this.sees(f, foe, throws)) this.shoot(f, throws, time);
    }
    return true;
  }

  private bestSupply(f: Fighter, safe: { x: number; z: number; r: number }, reach = 28): Supply | null {
    const have = powerOf(f.weapon);
    if (have >= powerOf('sun-blade')) return null;
    const { wild } = this.venue;
    let best: Supply | null = null, bestWorth = 0;
    for (const s of this.supplies) {
      if (!s.weapons.length) continue;
      const prize = s.kind === 'crate' ? s.weapons[0].item : null, treasure = prize && TREASURES[treasureOf(prize)];
      if (prize ? powerOf(prize) <= have || this.left <= 2 : f.weapon) continue;
      const d = gap(s, f.c);
      // Everybody can see from far away what is in a crate. The bold come from further.
      if (d > (treasure ? Math.max(reach, treasure.draws * (0.6 + f.c.temperament.bold / 125)) : reach) || gap(s, safe) > safe.r) continue;
      const worth = (treasure ? treasure.worth : s.kind === 'rack' ? 1.2 : 1) / (d + 4);
      if (worth > bestWorth && (!wild || wild.reaches(f.c, s))) { best = s; bestWorth = worth; }
    }
    return best;
  }

  private hidingPlace(c: Character, safe: Circle, reach: number) {
    const { wild } = this.venue;
    let best: { x: number; z: number } | null = null, bestD = reach;
    for (const h of this.ground.hidesNear(c, reach)) {
      const d = gap(h, c);
      if (d < bestD && gap(h, safe) < safe.r - 2 && !this.cells[this.ground.cellOf(h.x, h.z)].some((o) => o.c !== c && gap(o.c, h) < 1) && (!wild || wild.reaches(c, h))) { best = h; bestD = d; }
    }
    return best;
  }

  // --- Fighting -----------------------------------------------------------

  private fight(f: Fighter, time: number, dt: number) {
    const { c } = f;
    const now = this.storm && circleAt(this.storm, time);
    if (now && gap(now, c) > now.r) {
      f.health -= stormHurts(this.round, this.venue.storm!) * dt;
      // It doesn't take the last few. Somebody has to beat them, unless it is closing for good.
      if (this.left <= SPARED && (this.storm!.to.r > 0 || time < this.storm!.closesAt)) f.health = Math.max(1, f.health);
      if (f.health <= 0) { this.knockOut(f, null); return; }
    }
    if (f.landsAt && f.hits === null && time >= f.landsAt - SEES_IT) this.foresee(f, time);
    if (f.landsAt && time >= f.landsAt) this.connect(f, time);
    if (f.leavesAt && time >= f.leavesAt) this.loose(f, time);
    if (this.phase !== 'fight') return;
    if (f.foe && f.foe.stage !== 'fighting') {
      this.forget(f);
      f.thinkAt = time;
    }
    if (time < f.slideUntil) {
      c.x += f.slideX * dt;
      c.z += f.slideZ * dt;
      c.y = this.ground.heightAt(c.x, c.z);
    }
    this.keepApart(f);
    if (f.pose === 'floored' && time > f.upAt - GET_UP) f.pose = 'get-up';
    if (time < f.busyUntil) { f.speed = 0; return; }
    if (time >= f.thinkAt) this.think(f, time);
    if (time < f.busyUntil) return;

    const { foe } = f;
    if (foe && f.mode !== 'arm' && f.mode !== 'escape') {
      const d = gap(foe.c, c);
      const aim = f.weapon ? RANGED[f.weapon] : undefined;
      const lying = foe.upAt > time;
      if (d < REACH || (lying && d < 2.4) || (aim && f.clear && f.mode === 'hunt')) {
        const to = Math.atan2(foe.c.x - c.x, foe.c.z - c.z);
        c.heading = turnTo(c.heading, to, dt * 12);
        f.speed = 0;
        f.pose = f.weapon ? 'guard' : guardOf(f.fists.style);
        if (time < f.strikeAt || lying) return;
        if (d < REACH) this.strike(f, time);
        else if (aim && Math.cos(c.heading - to) > 0.95) this.shoot(f, aim, time);
        return;
      }
      if (f.mode === 'hunt') f.goal = foe.c;
    }
    const left = gap(f.goal, c);
    if (f.mode === 'arm' && f.supply!.kind === 'crate' && left < AT_HAND) { this.unpack(f, f.supply!, time, dt); return; }
    if (f.mode === 'arm' && left < AT_HAND) {
      f.speed = 0;
      f.pose = 'guard';
      this.pickUp(f, time);
      return;
    }
    if (f.mode === 'called' && left < 0.5) {
      f.speed = 0;
      if (this.bouts!.part === 'call') {
        // A greeting, each in the way of their own style, and then into their stance.
        f.pose = time < this.bouts!.endsAt - 1.1 ? greetingOf(f.fists.style) : guardOf(f.fists.style);
        c.heading = turnTo(c.heading, this.bouts!.facing(f), dt * 9);
      }
      else f.pose = 'cheer';
      return;
    }
    if (left < 0.5) {
      f.speed = 0;
      f.pose = f.mode === 'hide' ? 'hide' : 'stand';
      if (f.mode !== 'hide') f.thinkAt = Math.min(f.thinkAt, time + 0.2);
      else if (f.health < RESTED) f.health = Math.min(RESTED, f.health + REST * dt);
      return;
    }
    const scared = f.mode === 'escape';
    // Out to the wall for a weapon, and back to where the others are.
    const dash = f.mode === 'arm' && this.dashing, back = f.mode === 'roam' && this.farOut(f);
    const { wild } = this.venue, strolls = f.mode === 'roam' && !back && (!wild || left < 26);
    f.speed = scared ? (time < f.windedAt ? SPRINT : WINDED) : dash ? RUSH + f.form * 0.4 : back ? SPRINT : strolls ? 1.7 : f.mode === 'roam' ? 3 : 3.1 + f.form * 0.4;
    // The storm has caught up with them.
    if (wild && f.mode === 'flee' && this.chased(c, this.host.time)) f.speed = SPRINT;
    // In time for the next duel, however far it is.
    if (f.mode === 'called') f.speed = Math.max(f.speed, left / Math.max(0.5, this.bouts!.endsAt - 0.8 - time));
    f.pose = scared ? 'panic' : strolls ? 'walk' : 'run';
    // Good runners get away a little easier, and are a little harder to get away from.
    if (scared || (f.mode === 'hunt' && foe?.mode === 'escape')) {
      f.speed *= 1 + FLEET * (this.host.skill(c, 'Running') / MAX_SKILL);
      f.raced += dt;
    }
    const to = wild?.next(c, f.goal) ?? f.goal;
    if (wild && time >= f.triedAt + 1) {
      // Not getting anywhere, for example along the wall of a house: some steps to one side.
      if (time < f.triedAt + 1.5 && Math.hypot(c.x - f.triedX, c.z - f.triedZ) < 0.6) f.aside = f.aside ? -f.aside : 1.5;
      else f.aside = 0;
      f.triedAt = time;
      f.triedX = c.x;
      f.triedZ = c.z;
    }
    c.heading = turnTo(c.heading, Math.atan2(to.x - c.x, to.z - c.z) + (wild ? f.aside : 0), dt * 9);
    const go = Math.min(left, f.speed * dt);
    c.x += Math.sin(c.heading) * go;
    c.z += Math.cos(c.heading) * go;
    // They turn in a curve, and that can take them into the wall.
    this.ground.keepIn(c);
    c.y = this.ground.heightAt(c.x, c.z);
  }

  /** People and boulders are solid, and so is the wall round the floor. */
  private keepApart(f: Fighter) {
    const { c } = f;
    for (const o of this.cells[f.cell]) {
      if (o === f) continue;
      const dx = c.x - o.c.x, dz = c.z - o.c.z, d = Math.hypot(dx, dz);
      if (d >= 0.95) continue;
      const push = (0.95 - d) * 0.25, a = d > 0.01 ? Math.atan2(dx, dz) : c.id;
      c.x += Math.sin(a) * push;
      c.z += Math.cos(a) * push;
    }
    const solid = (o: { x: number; z: number }, r: number) => {
      const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), room = r + 0.35;
      if (d >= room) return;
      // Out of it, and a little to one side, so that nobody gets stuck running straight at a tree.
      const a = Math.atan2(dx, dz) + 0.12;
      c.x = o.x + Math.sin(a) * room;
      c.z = o.z + Math.cos(a) * room;
    };
    for (const o of this.ground.near(c.x, c.z)) solid(o, o.r);
    for (const s of this.crates) if (s.landsAt <= this.host.time) solid(s, CRATE_WIDE);
    // Last, or a crowd could push somebody into the wall.
    this.ground.keepIn(c);
  }

  /** At a crate. Getting it open takes a while, and whoever is at it sees nobody coming. A half open one is that much less work for the next. */
  private unpack(f: Fighter, s: Supply, time: number, dt: number) {
    const { c } = f, [prize] = s.weapons;
    f.speed = 0;
    c.heading = turnTo(c.heading, Math.atan2(s.x - c.x, s.z - c.z), dt * 9);
    f.pose = 'guard';
    if (!prize) { f.mode = 'roam'; f.supply = null; f.thinkAt = time; return; }
    if (s.landsAt > time || (s.opener && s.opener !== f && opening(s.opener) === s)) return;
    s.opener = f;
    f.pose = 'unpack';
    s.worked += dt;
    if (s.worked < TREASURES[treasureOf(prize.item)].takes) return;
    s.opener = null;
    this.pickUp(f, time);
  }

  private pickUp(f: Fighter, time: number) {
    const s = f.supply!;
    f.supply = null;
    f.mode = 'roam';
    f.thinkAt = time + 0.5;
    const best = s.weapons.reduce<Arm | null>((a, b) => (powerOf(b.item) > powerOf(a?.item ?? null) ? b : a), null);
    if (!best || powerOf(best.item) <= powerOf(f.weapon)) return;
    s.weapons.splice(s.weapons.indexOf(best), 1);
    f.weapon = best.item;
    f.maker = best.maker;
    f.armed = true;
    f.pose = 'hide';
    f.busyUntil = time + 0.45;
    if (!s.weapons.length && s.kind !== 'crate') this.supplies = this.supplies.filter((x) => x !== s);
  }

  private might(f: Fighter) {
    const { host } = this;
    return host.skill(f.c, 'Self-defense') + (f.weapon ? host.skill(f.c, 'Weapons') : 0);
  }

  /** What skill adds to the chance of a hit. It tilts the odds but never decides them, and small steps add up over a whole battle. */
  private edge(f: Fighter, o: Fighter) { return EDGE * (winChance(this.might(f), this.might(o)) - 0.5); }

  private strike(f: Fighter, time: number) {
    const { random } = this.host;
    // A bow is no use up close, so its owner does without.
    const armed = f.weapon && !RANGED[f.weapon] && (f.fists.style === 'box' || random() > OWN_WAY);
    const id = armed ? null : nextMove(f.fists, random, f.weapon !== null), move = id && MOVES[id];
    f.pose = id ?? 'swing';
    f.move = move;
    f.part = 0;
    f.startedAt = time;
    f.hits = null;
    f.landsAt = time + (move ? move.lands[0] : SWING.lands);
    f.busyUntil = time + (move ?? SWING).takes;
    // Just near enough for it to touch.
    if (move) this.slide(f, f.c.heading, (gap(f.foe!.c, f.c) - move.near) / move.lands[0], move.lands[0], time);
    f.strikeAt = f.busyUntil + between(random, 0.1, 0.7);
  }

  /** A moment before a blow lands the other one sees it, and may roll away from it or keep it off. */
  private foresee(f: Fighter, time: number) {
    const { random } = this.host, o = f.foe;
    if (!o || o.stage !== 'fighting' || o.upAt > time) return;
    f.hits = time < f.surpriseUntil || random() <= 0.55 + this.edge(f, o);
    if (f.hits || gap(o.c, f.c) > REACH + 0.7) return;
    if (random() < 0.3) this.dodge(o, f.c, time);
    else if (time >= o.busyUntil && o.foe === f && o.speed === 0 && o.pose !== 'hide') {
      o.pose = saveOf(o.fists.style, random);
      o.busyUntil = time + SAVE_TAKES;
    }
  }

  private connect(f: Fighter, time: number) {
    const { random } = this.host;
    const { foe: o, move, hits } = f;
    f.part++;
    f.hits = null;
    f.landsAt = move && f.part < move.lands.length ? f.startedAt + move.lands[f.part] : 0;
    if (!o || o.stage !== 'fighting' || o.upAt > time || gap(o.c, f.c) > REACH + 0.7) return;
    const surprise = time < f.surpriseUntil;
    f.surpriseUntil = 0;
    if (!hits) return;
    const bow = f.weapon !== null && RANGED[f.weapon] !== undefined;
    const weight = move ? weightOf(move, f.fists, f.weapon && !bow ? BEAT.swing : BEAT.fists, PAUSE) : 1;
    this.hurt(o, f, between(random, 9, 23) * (bow ? FISTS : powerOf(f.weapon)) * weight * (surprise ? 1.6 * (1 + 0.15 * this.stealth(f)) : 1), surprise ? 0.6 : move ? move.floors : floors(f.weapon), time, move);
  }

  private hurt(o: Fighter, by: Fighter, harm: number, floored: number, time: number, move: Move | null = null) {
    const { random } = this.host;
    const hard = (this.venue.harm?.(this.left) ?? (this.storm ? 1 : Math.max(1, (time - this.phaseAt) / LONG))) * (this.cornered ? 1 + Math.max(0, time - this.ringAt) / DECIDES : 1);
    o.health -= (harm * hard * by.form) / (o.form * (1 + this.host.skill(o.c, 'Toughness') / TOUGH));
    o.hitBy = by;
    o.hitAt = time;
    if (o.mode === 'hide' || o.health < o.nerve) o.thinkAt = time;
    if (o.health <= 0) { this.knockOut(o, by); return; }
    if (random() < floored) { this.floor(o, by, time); return; }
    // Knocked off balance, unless their own blow is already on its way.
    if ((o.landsAt || o.leavesAt) && random() < stubborn(move)) return;
    o.landsAt = o.leavesAt = 0;
    o.pose = hurtBy(move?.at ?? 'head', o.pose);
    o.busyUntil = time + 0.5;
  }

  /** Sends someone flying. They get up again, but it takes a while, and not everyone waits for that. */
  private floor(o: Fighter, by: Fighter, time: number) {
    const { random } = this.host;
    const a = Math.atan2(o.c.x - by.c.x, o.c.z - by.c.z);
    o.c.heading = a + Math.PI;
    o.landsAt = o.leavesAt = 0;
    o.pose = 'floored';
    o.upAt = o.busyUntil = time + LIE + GET_UP;
    this.slide(o, a, between(random, 3, 5), 0.5, time);
    for (const f of this.fighting) {
      if (f.foe !== o || f.busyUntil > time + 1) continue;
      if (random() < 0.35 && this.left > 2) this.leaveAlone(f, 7);
      else if (f === by && random() < 0.5) {
        // Celebrates too soon.
        f.pose = 'cheer';
        f.busyUntil = time + 1.9;
      }
    }
  }

  private slide(f: Fighter, angle: number, speed: number, seconds: number, time: number) {
    f.slideX = Math.sin(angle) * speed;
    f.slideZ = Math.cos(angle) * speed;
    f.slideUntil = time + seconds;
  }

  /** Rolls out of the way, off to one side. */
  private dodge(f: Fighter, from: { x: number; z: number }, time: number) {
    if (time < f.busyUntil || f.pose === 'hide' || f.pose === 'unpack') return;
    const { random } = this.host;
    const a = Math.atan2(f.c.x - from.x, f.c.z - from.z) + (random() < 0.5 ? 1 : -1) * between(random, 0.7, 1.3);
    f.c.heading = a;
    f.pose = 'dodge';
    f.busyUntil = time + ROLL;
    this.slide(f, a, 3.4, ROLL * 0.85, time);
  }

  // --- From afar ----------------------------------------------------------

  private shoot(f: Fighter, aim: Aim, time: number) {
    const { takes, leaves } = SHOTS[aim.pose];
    f.speed = 0;
    f.aim = aim;
    f.pose = aim.pose;
    f.leavesAt = time + leaves;
    f.busyUntil = time + takes;
    f.strikeAt = f.busyUntil + between(this.host.random, 0.3, 1.2);
    f.c.heading = Math.atan2(f.foe!.c.x - f.c.x, f.foe!.c.z - f.c.z);
  }

  private loose(f: Fighter, time: number) {
    f.leavesAt = 0;
    const { random } = this.host;
    const { c, foe: o } = f;
    const aim = f.aim!;
    if (!o || o.stage !== 'fighting') return;
    const d = gap(o.c, c), lands = time + d / aim.speed;
    // Hard to hit from far away, on the run, or in a bush.
    const chance = 0.7 - 0.012 * d - (o.speed > 2 ? 0.14 : 0) - (o.pose === 'hide' ? 0.25 : 0) + this.edge(f, o);
    const hit = random() < chance && o.upAt < time;
    const lead = o.speed * (lands - time);
    let x = o.c.x + Math.sin(o.c.heading) * lead, z = o.c.z + Math.cos(o.c.heading) * lead;
    if (!hit) {
      // Past them, into the grass.
      const a = Math.atan2(x - c.x, z - c.z), wide = (random() < 0.5 ? -1 : 1) * between(random, 0.5, 1.6), far = between(random, 0.5, 4);
      x += Math.sin(a) * far + Math.cos(a) * wide;
      z += Math.cos(a) * far - Math.sin(a) * wide;
    }
    c.heading = Math.atan2(x - c.x, z - c.z);
    f.shot = { missile: aim.missile, at: time, lands, x, z, y: this.ground.heightAt(x, z), hits: hit ? o.c.id : null };
    this.flights.push({ by: f, to: o, aim, lands, hit, x, z });
    if (aim.missile === 'spear') f.weapon = f.maker = null;
  }

  /** Whatever comes down now either hurts someone or doesn't. */
  private land(time: number) {
    if (!this.flights.some((s) => s.lands <= time)) return;
    const landed = this.flights.filter((s) => s.lands <= time);
    this.flights = this.flights.filter((s) => s.lands > time);
    for (const { by, to, aim, hit, x, z } of landed) {
      if (this.phase !== 'fight') return;
      if (to.stage !== 'fighting' || to.upAt > time) continue;
      if (hit && gap(to.c, { x, z }) < 3) {
        const power = by.weapon && aim !== ROCK ? powerOf(by.weapon) / 1.35 : 1;
        this.hurt(to, by, between(this.host.random, ...aim.hurts) * power, aim.missile === 'spear' ? 0.35 : aim.missile === 'bolt' ? 0.12 : 0.03, time);
      } else if (this.host.random() < 0.3) this.dodge(to, by.c, time);
    }
  }

  private knockOut(f: Fighter, by: Fighter | null) {
    const { host, entered } = this;
    const { c } = f;
    const place = this.left--;
    this.fighting = this.fighting.filter((x) => x !== f);
    this.enterStage(f, 'down');
    this.beaten.push(f);
    if (by) c.heading = Math.atan2(by.c.x - c.x, by.c.z - c.z);
    this.knockouts.unshift({ name: c.name, player: c.userId !== null, by: by?.c.name ?? null, at: host.time });
    this.knockouts.length = Math.min(this.knockouts.length, 8);
    this.practice(f);
    // Finishes in the free-for-all are not compared with those in the big battle.
    const counts = this.def.id === 'arena', best = counts ? c.bestArenaFinish : null;
    if (counts) c.bestArenaFinish = Math.min(best ?? Infinity, place);
    const got = host.award(c, place, entered, this.def.prize);
    const finished = `finished ${ordinal(place)} of ${entered.toLocaleString('en')} in the ${this.def.prize}${best && place < best ? ', a personal best' : ''}, and got ${got}`;
    if (place <= MEDALS.length) host.emit(PRIORITY.big, 'medal', [c], finished);
    else if (c.userId || place <= 10) host.emit(c.userId ? PRIORITY.milestone : PRIORITY.progress, 'knockout', [c], finished, { group: 'arena-out', plural: `were knocked out of the ${this.def.prize}` });
    if (by) {
      by.knockouts++;
      // A moment to breathe before the next one.
      by.health = Math.min(HEALTH, by.health + BREATHER);
      by.busyUntil = Math.max(by.busyUntil, host.time + 1.6);
      by.thinkAt = by.busyUntil;
      this.open!.scores.set(by.c.id, by.knockouts);
      if (by.knockouts % 5 === 0 || (by.knockouts === 3 && by.c.userId)) host.emit(PRIORITY.milestone, 'knockout', [by.c], `has ${by.knockouts} knockouts in the ${this.def.prize}`);
    }
    if (this.left === 1) this.win(this.fighting[0]);
  }

  /** Everyone who takes part learns from it, the longer they last the more. */
  private practice(f: Fighter) {
    const { host } = this;
    const minutes = 1 + ((host.time - this.phaseAt) / 60) * 2 + f.knockouts * 0.5;
    host.gain(f.c, 'Self-defense', minutes);
    host.gain(f.c, 'Toughness', minutes);
    if (f.armed) host.gain(f.c, 'Weapons', minutes);
    if (f.raced > 0) host.gain(f.c, 'Running', (f.raced / 60) * 3);
    if (f.lurked > 0) host.gain(f.c, 'Stealth', (f.lurked / 60) * 3);
  }

  private win(f: Fighter) {
    const { host, entered } = this;
    const { c } = f;
    this.forget(f);
    f.landsAt = f.leavesAt = f.speed = 0;
    this.practice(f);
    if (this.def.id === 'arena') c.bestArenaFinish = 1;
    this.winner = c.name;
    this.spots = [];
    this.setPhase('won');
    const others = entered - 1;
    const arm = f.weapon && f.maker ? { item: f.weapon, maker: f.maker } : null;
    if (arm) host.wonWith(c, arm, this.def.prize);
    host.emit(PRIORITY.event, 'event-end', [c], `won the ${this.def.prize}${arm ? ` with ${signed(arm, c)}` : ''}, the last of ${entered.toLocaleString('en')}, and got ${host.award(c, 1, entered, this.def.prize)}`);
    const { name } = c;
    host.moment({
      kind: 'winner', score: 95, subjects: [c.id], place: this.ground.name, caption: `${name} is the last one standing`,
      title: { text: name, note: others === 1 ? `Won the ${this.def.prize}` : `Won the ${this.def.prize} against ${others.toLocaleString('en')} others` },
    });
  }

  // --- Telling the screen -------------------------------------------------

  /** Reads on from "Rook is…". */
  describe(f: Fighter): string {
    switch (f.stage) {
      case 'coming': return 'on the way to the airship';
      case 'waiting': return 'waiting for the airship';
      case 'rising': return f.walked ? 'on the way up to the airship' : 'catching up with the airship';
      case 'dropping': return `gliding down to ${this.ground.name.replace(/^The /, 'the ')}`;
      case 'down': case 'gone': return 'out, and back at the clinic when it is over';
      case 'leaving': case 'returning': return `on the way home from the ${this.def.prize}`;
      case 'fighting': break;
    }
    if (this.phase === 'won') return 'the last one standing';
    return describeFighter(f, this.venue.wild);
  }

  /** In the battle, or cheering at the end of it. */
  inBattle(c: Character): boolean {
    const stage = c.arena?.stage;
    return stage !== undefined && stage !== 'gone' && stage !== 'leaving' && stage !== 'returning';
  }
}
