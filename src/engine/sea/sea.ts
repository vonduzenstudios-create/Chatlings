import { aPack, MAX_SKILL, PRIORITY, type GameEvent, type Item, type MaterialId, type Skill, type Vec3 } from '../../shared';
import { HULLS, type ShipType } from '../../models/ships/hulls';
import type { Character } from '../sim/character';
import type { Packs } from '../sim/packs';
import { between, type Rng } from '../sim/rng';
import { type Attitude, BERTHS, berthAt, courseOf, FARHAVEN, FARHAVEN_NAME, farHeight, fromWorld, laneOf, type Leg, mirrored, onShip, OVERSEAS, type Port, QUAY, SEA_LEVEL } from './charts';
import { Expeditions, type ExploreStatus, MOST_EXPLORERS, type Look, type SavedMap } from '../explore/expedition';
import { drift, type Fight, type FightStatus, pirateAttitude } from './fight';
import { KrakenFight } from './kraken';
import { PirateFight } from './pirates';
import type { Sailor, Ship, Task } from './sailor';
import { attitudeOf, change, deckWay, gangway, hatchOf, order, postsOf, type ShipStatus, SINKS_IN, SPEEDS, travel } from './ships';
import { Yard, type SavedYard, type YardStatus } from './yard';

/**
 * Everything that happens on the water. People sign on in the harbour, and whoever goes together is a crew: they sail to Farhaven,
 * sell their packs there and come home. On the way out pirates or a sea beast may turn up, and then the crew fights as one party.
 * Explorers leave from the same harbour, on the same ships, for lands that nobody has seen yet: see explore/expedition.ts.
 */

/** Seconds that a ship waits for more people, at least and at most. */
const CALLS: [number, number] = [26, 100];
/** Residents help out until a crew is about this large: for players, and when they go by themselves. */
const FEWEST = 8, AMONG_THEMSELVES = 5;
/** The same for explorers, who never go without a player. */
const EXPLORERS = 6;
/** How likely trouble is on the way out, and how far along it waits, in metres. */
const TROUBLE = 0.75, TROUBLE_AT: [number, number] = [135, 190];
/** How much of it a captain with 1000 in Sailing steers clear of. */
const STEERS_CLEAR = 0.6;
/** A beast only comes for a ship that is worth it. */
const BEAST = 0.45;
/** Paid to everybody aboard for the voyage, and on top of that for a fight won. A pack also sells for more after one. */
const WAGES = 25, DANGER_MONEY = 30, AFTER_FIGHT = 1.4;
/** Experience for a voyage, and for a fight won. Ten is a minute of ordinary work. */
const VOYAGE_XP = 25, FIGHT_XP = 40;
/** How far from the middle of a harbour ships wait until it is clear, and how far out they are when the next may go. */
const HOLD = 157, CLEAR = 92;
const JETTY_Y = QUAY.y;
/** Metres per second on foot. */
const WALK = 2.5;
/** Seconds between one and the next over the gangplank, when there is no hurry, and the longest that everybody together may take. */
const NEXT = 0.45, ALL = 32;
/** Nobody is waited for longer than this. */
const PATIENCE = 75;
const SWIMS = 8, LIES = 4, GETS_UP = 2.6;
const MARKET = { x: FARHAVEN.x - 8.5, z: FARHAVEN.z + 37.1 };

/** What the sea needs from the town. */
export interface SeaTown {
  readonly time: number;
  random: Rng;
  readonly characters: Character[];
  readonly packs: Packs;
  /** How many people are up and about, more or less. */
  readonly awake: number;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  earn(c: Character, xp: number): void;
  spend(c: Character, id: MaterialId, n: number): boolean;
  find(c: Character, item: Item, where: string): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, extra?: { group?: string; plural?: string }): void;
  /** A line on the ticker that is about a ship, or about pirates. */
  announce(name: string, text: string, priority: number): void;
  note(c: Character, text: string): void;
  moment(m: { score: number; subjects: number[]; caption: string; place: string; title?: { text: string; note: string } } & ({ kind: 'ship'; ship: { id: number; what: Scene } } | { kind: 'explore'; look: Look })): void;
  /** Breaks off whatever somebody is caught up in and gives their spot to the next. */
  freeUp(c: Character): void;
  put(c: Character, x: number, y: number, z: number, heading: number): void;
  resume(c: Character): void;
  /** Sends a resident with nothing better to do to the harbour. */
  volunteer(near: number, activity: 'sail' | 'explore'): boolean;
  /** Two people like each other a little more. */
  befriend(a: Character, b: Character): void;
}

/** What there is to see of a ship when the cameras are called to it. */
export type Scene = 'horizon' | 'land-ho' | 'overboard' | 'launch' | 'departure' | 'trouble' | 'arrival' | 'won' | 'robbed' | 'sunk';

export interface VesselStatus extends ShipStatus { stage: Ship['stage']; crew: number; captain: string | null }
export interface SeaStatus {
  ships: VesselStatus[];
  yard: YardStatus;
  fight: FightStatus | null;
  explore: ExploreStatus;
}

/** What is kept of the fleet while the town is off. Ships at sea are back in the harbour when it opens again. */
export interface SavedFleet { ships: { name: string; type: ShipType }[]; yard: SavedYard; /** What explorers have found. */ map?: SavedMap }

const OLD_TUB = 'The Old Tub';

export class Sea {
  readonly ships: Ship[] = [];
  readonly yard: Yard;
  readonly expeditions: Expeditions;
  fight: Fight | null = null;
  /** For trying things out: what every ship meets on its way from now on, instead of leaving it to luck. */
  expects: 'pirates' | 'kraken' | 'nothing' | null = null;
  private nextId = 1;
  /** Which ship is on the move in each harbour. */
  private locks: Record<Port, number | null> = { home: null, far: null };
  private looksAt = 0;
  private learnsAt = 0;
  private attitudes = new Map<number, Attitude>();
  /** Swimmers and people on the beach, whose ship is gone. */
  private adrift: Sailor[] = [];

  constructor(private town: SeaTown) {
    this.yard = new Yard(town);
    this.expeditions = new Expeditions({
      town,
      go: (ship, leg, cruise = SPEEDS.sail) => this.go(ship, leg, cruise),
      setStage: (ship, stage) => this.setStage(ship, stage),
      walk: (s, speed, dt) => this.walk(s, speed, dt),
      takePost: (s) => this.takePost(s),
      attitude: (ship) => this.attitude(ship),
      bringHome: (ship) => this.cross(ship, 'homeward'),
    });
    this.add(OLD_TUB, 'tub', 0);
    this.add('The Salty Biscuit', 'sloop', 1);
    this.yard.begin(this.ships.map((s) => s.type), 0);
  }

  private add(name: string, type: ShipType, berth: number, leg: Leg = 'sail-home'): Ship {
    const motion = order(leg, type, berth, this.town.time, SPEEDS.sail);
    if (leg === 'sail-home') motion.s = motion.to;
    const ship: Ship = { id: this.nextId++, name, type, motion, sunkAt: null, stage: 'moored', since: this.town.time, crew: [], captain: null, trouble: null, fought: false, retires: false, explores: false };
    this.ships.push(ship);
    return ship;
  }

  attitude(ship: Ship): Attitude { return this.attitudes.get(ship.id) ?? attitudeOf(ship, this.town.time); }

  /** Where the pirates' ship is, while there is one. */
  pirateAttitude(): Attitude | null {
    const f = this.fight, p = f?.status().pirates;
    return f && p ? pirateAttitude(p, f.ship.type, attitudeOf({ ...f.ship, sunkAt: null }, this.town.time, true), this.town.time) : null;
  }

  // --- Time ----------------------------------------------------------------

  step(dt: number) {
    const { time } = this.town;
    this.attitudes.clear();
    for (const ship of this.ships) if (ship.crew.length || ship === this.fight?.ship) this.attitudes.set(ship.id, attitudeOf(ship, time));
    if (time >= this.looksAt) {
      this.looksAt = time + 0.5;
      this.harbour();
      this.launch();
    }
    const learns = time >= this.learnsAt;
    if (learns) this.learnsAt = time + 2;
    for (const ship of [...this.ships]) {
      this.sail(ship, dt);
      if (learns) for (const { c } of ship.crew) this.town.gain(c, ship.explores ? 'Exploring' : 'Sailing', 2 / 60);
    }
    if (this.fight) this.battle(dt);
    for (const ship of this.ships) for (const s of ship.crew) {
      if (this.fight?.ship !== ship || !this.fight.has(s)) this.live(s, dt);
      this.settle(s);
    }
    for (const s of this.adrift) {
      this.float(s, dt);
      this.settle(s);
    }
    this.adrift = this.adrift.filter((s) => s.c.voyage === s);
  }

  /** Where they are in the world, from where they are on their ship. */
  private settle(s: Sailor) {
    const { c } = s;
    if (c.voyage !== s) return;
    if (!s.aboard) [c.x, c.y, c.z, c.heading] = [s.x, s.y, s.z, s.yaw];
    else {
      const a = this.attitude(s.ship), p = onShip(a, s);
      [c.x, c.y, c.z, c.heading] = [p.x, p.y, p.z, s.yaw + a.yaw];
    }
  }

  private setStage(ship: Ship, stage: Ship['stage']) {
    ship.stage = stage;
    ship.since = this.town.time;
  }

  // --- The harbour ---------------------------------------------------------

  /** Everyone who stands in the harbour and wants to go. */
  private waiting(activity: 'sail' | 'explore'): Character[] {
    return this.town.characters.filter((c) => c.activity === activity && c.phase === 'doing' && c.spot?.place === 'harbour' && !c.voyage && !c.arena && !c.game && !c.brawl && !c.show && !c.asleep && !c.social);
  }

  private harbour() {
    this.muster('sail');
    if (!this.expeditions.isOut) this.muster('explore');
  }

  /** Gets a ship ready for those who want to sail to Farhaven, or for those who want to go further than that. */
  private muster(activity: 'sail' | 'explore') {
    const { town } = this, { time } = town, explores = activity === 'explore';
    const all = this.waiting(activity), waiting = explores && !all.some((c) => c.userId) ? [] : all;
    const calling = this.ships.find((s) => s.stage === 'calling' && s.explores === explores);
    // Residents go along, but never by themselves. Explorers go out one ship at a time, from when they climb aboard.
    if (explores && this.ships.some((s) => s.explores && s.crew.length)) return;
    if (!calling) {
      if (!waiting.length) return;
      const fewest = explores ? EXPLORERS : waiting.some((c) => c.userId) ? FEWEST : AMONG_THEMSELVES;
      // Residents don't all go to sea at once, or the town would be empty.
      if (!explores && fewest < FEWEST && this.ships.some((s) => s.crew.length)) return;
      // The smallest ship that they all fit on, or else the largest one there.
      const free = this.ships.filter((s) => s.stage === 'moored' && !s.retires).sort((a, b) => room(a) - room(b));
      const coming = waiting.length + this.onTheWay(activity), ship = free.find((s) => room(s) >= Math.max(coming, fewest) + 2) ?? free.at(-1);
      if (!ship) return;
      ship.explores = explores;
      this.setStage(ship, 'calling');
      for (let n = coming; n < Math.min(fewest, room(ship)) && town.volunteer(CALLS[1] - 3, activity); n++);
      return;
    }
    const age = time - calling.since;
    if (!waiting.length) return void (age > CALLS[1] && this.setStage(calling, 'moored'));
    const full = waiting.length >= (explores ? MOST_EXPLORERS : room(calling));
    if (!full && (age < CALLS[0] || (this.onTheWay(activity) > 0 && age < CALLS[1]))) return;
    // Players first, then whoever has something to sell.
    waiting.sort((a, b) => Number(!!b.userId) - Number(!!a.userId) || Number(!!b.pack) - Number(!!a.pack) || a.id - b.id);
    // A crowd that no fleet could carry still gets to go: they sit closer together below.
    const most = explores ? MOST_EXPLORERS : Math.max(room(calling), calling.type === 'galleon' ? Math.ceil(waiting.length / 3) : 0);
    this.board(calling, waiting.slice(0, most));
  }

  private onTheWay(activity: 'sail' | 'explore') { return this.town.characters.reduce((n, c) => n + Number(c.activity === activity && !c.voyage && (c.phase === 'going' ? c.spot?.place === 'harbour' && !c.asleep && !c.game && !c.arena : c.spot?.place === 'depot')), 0); }

  /** The crew comes aboard: the best sailor takes the wheel, and those there is no room for on deck go below. */
  private board(ship: Ship, crew: Character[]) {
    const { town } = this, hull = HULLS[ship.type];
    const captain = crew.reduce((a, b) => (town.skill(b, 'Sailing') + (b.userId ? 5 : 0) > town.skill(a, 'Sailing') + (a.userId ? 5 : 0) ? b : a));
    const inOrder = [captain, ...crew.filter((c) => c !== captain)];
    const { jetty, side } = berthAt('home', ship.motion.berth, ship.type), still = attitudeOf(ship, town.time, true), posts = postsOf(ship.type);
    const plank = gangway(hull, -side, JETTY_Y), foot = onShip(still, plank[0]);
    const next = Math.min(NEXT, ALL / crew.length);
    ship.captain = captain;
    ship.crew = inOrder.map((c, i) => {
      town.freeUp(c);
      const post = i < posts.length ? i : -1, lane = jetty + ((i % 3) - 1) * 0.55;
      const s: Sailor = {
        c, ship, task: 'boarding', since: town.time + i * next, aboard: false, x: c.x, y: c.y, z: c.z, yaw: c.heading, speed: 0, post, pose: 'stand', visible: true, health: null, shot: null, heldBy: null,
        way: [
          ...[{ x: lane, y: JETTY_Y, z: QUAY.z1 - 1.6 }, { x: lane, y: JETTY_Y, z: foot.z - 1.2 }].map((p) => ({ p, aboard: false })),
          ...[...plank, ...deckWay(hull, plank[2], posts[post] ?? hatchOf(hull))].map((p) => ({ p, aboard: true })),
        ],
      };
      return (c.voyage = s);
    });
    this.setStage(ship, 'boarding');
  }

  // --- Sailing -------------------------------------------------------------

  private go(ship: Ship, leg: Leg, cruise: number) {
    ship.motion = order(leg, ship.type, ship.motion.berth, this.town.time, cruise);
  }

  /** Whether a ship may move about in a harbour now. The harbour is its own from then on. */
  private clear(port: Port, ship: Ship): boolean {
    if (this.locks[port] !== null && this.locks[port] !== ship.id) return false;
    this.locks[port] = ship.id;
    return true;
  }

  private free(port: Port, ship: Ship) { if (this.locks[port] === ship.id) this.locks[port] = null; }

  /** Out to sea. It stops short of the other harbour until that one is clear. */
  private cross(ship: Ship, leg: 'sail-out' | 'sail-home' | 'homeward') {
    this.go(ship, leg, SPEEDS.sail);
    ship.motion.to = holdAt(leg, ship);
    this.setStage(ship, leg === 'sail-out' ? 'crossing' : 'returning');
  }

  private sail(ship: Ship, dt: number) {
    const { town } = this, { time } = town, { motion } = ship;
    const age = time - ship.since, there = travel(motion, time), arrived = there.s >= motion.to - 0.02;
    const all = (task: Task[]) => ship.crew.every((s) => task.includes(s.task));
    switch (ship.stage) {
      case 'moored':
        if (ship.retires && this.clear('home', ship)) {
          this.go(ship, 'leave-home', SPEEDS.back);
          this.setStage(ship, 'leaving');
        }
        break;
      case 'boarding':
        if (!ship.crew.length) return this.setStage(ship, 'moored');
        if (age > PATIENCE) this.hurryUp(ship);
        if (all(['aboard', 'below'])) this.setStage(ship, 'ready');
        break;
      case 'ready':
        if (!ship.crew.length) return this.setStage(ship, 'moored');
        if (age < 1.5 || !this.clear('home', ship)) break;
        this.go(ship, 'leave-home', SPEEDS.back);
        this.setStage(ship, 'leaving');
        this.depart(ship);
        break;
      case 'leaving':
        if (!arrived) break;
        if (ship.explores) { ship.fought = false; this.expeditions.leave(ship); break; }
        this.cross(ship, 'sail-out');
        ship.fought = false;
        ship.trouble = ship.crew.length && (this.expects ? this.expects !== 'nothing' : town.random() < TROUBLE * (1 - (STEERS_CLEAR * town.skill(ship.captain ?? ship.crew[0].c, 'Sailing')) / MAX_SKILL)) ? between(town.random, ...TROUBLE_AT) : null;
        break;
      case 'venturing':
        if (there.s > CLEAR) this.free('home', ship);
        this.expeditions.sail(ship, arrived, dt);
        break;
      case 'open-sea': case 'nearing': case 'anchored': case 'departing':
        this.expeditions.sail(ship, arrived, dt);
        break;
      case 'crossing': case 'returning': {
        const out = ship.stage === 'crossing', from = out ? 'home' : 'far', to = out ? 'far' : 'home';
        if (there.s > CLEAR) this.free(from, ship);
        if (ship.trouble !== null && there.s >= ship.trouble) {
          ship.trouble = null;
          if (!this.fight && ship.crew.length) this.meet(ship);
        }
        const { length } = courseOf(motion.leg, ship.type, motion.berth);
        if (motion.to < length) {
          // Told in time, it never has to slow down.
          if (this.fight?.ship !== ship && motion.to - there.s < there.v ** 2 / (2 * motion.a) + 6 && this.clear(to, ship)) ship.motion = change(motion, time, { to: length });
          break;
        }
        if (!arrived) break;
        this.free(to, ship);
        if (out && ship.retires) { this.ships.splice(this.ships.indexOf(ship), 1); break; }
        if (out) this.land(ship);
        else this.unload(ship);
        break;
      }
      case 'trading':
        if (age > PATIENCE + ALL) this.hurryUp(ship);
        if (all(['aboard', 'below'])) this.setStage(ship, 'ready-home');
        break;
      case 'ready-home':
        if (age < 1.5 || !this.clear('far', ship)) break;
        this.go(ship, 'leave-far', SPEEDS.back);
        this.setStage(ship, 'leaving-far');
        break;
      case 'leaving-far':
        if (arrived) this.cross(ship, 'sail-home');
        break;
      case 'unloading':
        if (age > PATIENCE) for (const s of [...ship.crew]) this.ashore(s);
        if (!ship.crew.length) this.setStage(ship, 'moored');
        break;
      case 'launching':
        if (!arrived || age < 11) break;
        this.go(ship, 'maiden', SPEEDS.slip);
        this.setStage(ship, 'maiden');
        break;
      case 'maiden':
        if (!arrived) break;
        this.free('home', ship);
        this.setStage(ship, 'moored');
        break;
      case 'sinking':
        if (age > SINKS_IN) this.ships.splice(this.ships.indexOf(ship), 1);
    }
  }

  private depart(ship: Ship) {
    const { town } = this, n = ship.crew.length, packs = ship.crew.filter((s) => s.c.pack).length;
    const cargo = packs ? ` and ${packs} ${packs === 1 ? 'pack' : 'packs'}` : '';
    const goal = ship.explores ? 'the edge of the map' : FARHAVEN_NAME;
    town.announce(ship.name, `sets sail for ${goal} with ${n} aboard${ship.explores ? '' : cargo}`, PRIORITY.milestone);
    const players = ship.crew.filter((s) => s.c.userId).length;
    town.moment({
      kind: 'ship', score: 46 + Math.min(20, players * 5) + Math.min(8, n / 4), subjects: ship.crew.slice(0, 5).map((s) => s.c.id), place: 'The harbour',
      caption: `${ship.name} sets sail for ${goal} with ${ship.captain!.name} at the wheel`, ship: { id: ship.id, what: 'departure' },
    });
  }

  /** Whoever is late is where they should be. */
  private hurryUp(ship: Ship) {
    const posts = postsOf(ship.type);
    for (const s of ship.crew) if (s.task !== 'aboard' && s.task !== 'below') this.takePost(s, posts);
  }

  private takePost(s: Sailor, posts = postsOf(s.ship.type)) {
    const post = posts[s.post];
    Object.assign(s, post ? { ...post, task: 'aboard', visible: true } : { ...hatchOf(HULLS[s.ship.type]), task: 'below', visible: false });
    Object.assign(s, { aboard: true, way: [], speed: 0, pose: 'stand', since: this.town.time });
  }

  // --- Overseas and back ---------------------------------------------------

  /** Everybody with something to sell goes ashore. The others mind the ship. */
  private land(ship: Ship) {
    const { town } = this;
    this.setStage(ship, 'trading');
    const sellers = ship.crew.filter((s) => s.c.pack);
    const next = Math.min(NEXT, ALL / (sellers.length || 1));
    sellers.forEach((s, i) => {
      s.task = 'landing';
      s.since = town.time + 1 + i * next;
      // Shoulder to shoulder in front of the stalls, and on the quay behind them when it is busy.
      const x = MARKET.x + (i % 10) * 1.3 + (Math.floor(i / 10) % 2) * 0.6, z = MARKET.z + Math.floor(i / 10) * 1.15;
      s.way = this.offShip(ship, s, 'far', i, [{ x, y: z > QUAY.z0 + OVERSEAS ? JETTY_Y : farHeight(x, z), z }]);
    });
    if (!ship.crew.length) return;
    town.moment({
      kind: 'ship', score: 38 + Math.min(16, sellers.filter((s) => s.c.userId).length * 5), subjects: ship.crew.slice(0, 5).map((s) => s.c.id), place: FARHAVEN_NAME,
      caption: `${ship.name} has reached ${FARHAVEN_NAME}`, ship: { id: ship.id, what: 'arrival' },
    });
  }

  /** From where somebody stands on deck, over the gangplank and the jetty, to somewhere on land. */
  private offShip(ship: Ship, from: Vec3, port: Port, i: number, to: Vec3[]): Sailor['way'] {
    const hull = HULLS[ship.type], { jetty, side } = berthAt(port, ship.motion.berth, ship.type);
    // Overseas they lie with the bow to the shore as well.
    const plank = gangway(hull, -side, JETTY_Y).reverse(), foot = onShip(attitudeOf(ship, this.town.time, true), plank[2]), lane = jetty + ((i % 3) - 1) * 0.55;
    return [
      ...[...deckWay(hull, from, plank[0]), ...plank.slice(1)].map((p) => ({ p, aboard: true })),
      ...[{ x: lane, y: JETTY_Y, z: foot.z - 1.2 }, { x: lane, y: JETTY_Y, z: QUAY.z1 - 1 + (port === 'far' ? OVERSEAS : 0) }, ...to].map((p) => ({ p, aboard: false })),
    ];
  }

  private unload(ship: Ship) {
    this.setStage(ship, 'unloading');
    const next = Math.min(NEXT, ALL / (ship.crew.length || 1));
    ship.crew.forEach((s, i) => {
      s.task = 'leaving';
      s.since = this.town.time + 0.5 + i * next;
      s.way = this.offShip(ship, s, 'home', i, [{ x: berthAt('home', ship.motion.berth, ship.type).jetty + between(this.town.random, -7, 7), y: JETTY_Y, z: QUAY.z0 + between(this.town.random, 3.5, 9.5) }]);
    });
  }

  /** Home again: they are paid, and the town has them back. */
  private ashore(s: Sailor) {
    const { town } = this, { c, ship } = s;
    if (s.aboard) Object.assign(s, { aboard: false, x: berthAt('home', ship.motion.berth, ship.type).jetty, y: JETTY_Y, z: QUAY.z1 - 2 });
    const pay = WAGES + (ship.fought ? DANGER_MONEY : 0), from = ship.explores ? 'beyond the map' : FARHAVEN_NAME;
    c.coins += pay;
    town.earn(c, VOYAGE_XP);
    if (c.userId) town.emit(PRIORITY.progress, 'sail', [c], `came home from ${from} on ${ship.name}${ship.explores ? '' : ` with ${pay} coins for the voyage`}`, { group: `voyage ${from}`, plural: `came home from ${from}` });
    this.leave(s);
    town.resume(c);
  }

  /** Lets go of somebody, wherever they are. */
  private leave(s: Sailor) {
    const { c, ship } = s;
    c.voyage = null;
    ship.crew = ship.crew.filter((o) => o !== s);
    if (ship.captain === c) ship.captain = ship.crew[0]?.c ?? null;
    this.fight?.drop(s);
    this.town.put(c, s.x, s.y, s.z, s.yaw);
  }

  /** Something else needs them, such as the arena. They are fetched off their ship, and will be back in the harbour after it. */
  drop(c: Character) {
    const s = c.voyage;
    if (!s) return;
    Object.assign(s, { aboard: false, x: QUAY.x0 + between(this.town.random, 14, 32), y: JETTY_Y, z: QUAY.z0 + between(this.town.random, 3.5, 8.5), yaw: 0 });
    this.leave(s);
  }

  /** Whoever isn't in a fight: walking somewhere, selling, or standing at their post. */
  private live(s: Sailor, dt: number) {
    const { town } = this, { time } = town, { c, ship } = s;
    s.speed = 0;
    if (s.task === 'aboard') {
      const at = postsOf(ship.type)[s.post];
      s.yaw += Math.atan2(Math.sin(at.yaw - s.yaw), Math.cos(at.yaw - s.yaw)) * Math.min(1, dt * 3);
      // They wave as they leave, and when they see land.
      const waves = (ship.stage === 'leaving' || ship.stage === 'leaving-far') && time - ship.since < 9 && s.post > 0;
      s.pose = time < c.cheerUntil || (waves && Math.sin(time * 1.3 + c.id * 2.7) > 0.2) ? 'cheer' : 'stand';
      return;
    }
    if (s.task === 'below' || s.task === 'exploring' || time < s.since) return;
    if (s.task === 'selling') {
      s.pose = c.pack ? 'sell' : 'cheer';
      if (time < c.doingUntil) return;
      if (c.pack) {
        town.packs.deliver(c, ship.fought ? AFTER_FIGHT : 1);
        c.doingUntil = time + 3;
        return;
      }
      s.task = 'returning';
      const back = this.offShip(ship, postsOf(ship.type)[s.post] ?? hatchOf(HULLS[ship.type]), 'far', c.id, []).reverse();
      // The other way round, and to their own post at the end of it.
      s.way = [...back, { p: postsOf(ship.type)[s.post] ?? hatchOf(HULLS[ship.type]), aboard: true }];
      return;
    }
    if (ship.stage === 'anchored') {
      if (this.expeditions.wade(s, dt)) return;
      if (s.task !== 'landing') return this.takePost(s);
      Object.assign(s, { task: 'exploring', since: time });
      return;
    }
    s.visible = true;
    if (this.walk(s, WALK * (0.92 + c.habit * 0.2), dt)) return;
    switch (s.task) {
      case 'boarding': case 'returning': return this.takePost(s);
      case 'landing':
        s.task = 'selling';
        s.yaw = Math.PI;
        c.doingUntil = time + town.packs.takes(true);
        return;
      case 'leaving': return this.ashore(s);
    }
  }

  /** On along their way. False once they are there. */
  private walk(s: Sailor, speed: number, dt: number): boolean {
    let left = speed * dt;
    while (left > 0 && s.way.length) {
      const [{ p, aboard }] = s.way;
      if (aboard !== s.aboard) {
        // Over the end of the gangplank.
        const a = attitudeOf(s.ship, this.town.time), at = aboard ? fromWorld(a, s) : onShip(a, s);
        Object.assign(s, at, { aboard, yaw: s.yaw + (aboard ? -a.yaw : a.yaw) });
      }
      const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.hypot(dx, dz);
      if (d <= left) {
        [s.x, s.y, s.z] = [p.x, p.y, p.z];
        left -= d;
        s.way.shift();
        continue;
      }
      const k = left / d, yaw = Math.atan2(dx, dz);
      s.x += dx * k;
      s.y += dy * k;
      s.z += dz * k;
      s.yaw += Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * Math.min(1, dt * 8);
      left = 0;
    }
    s.speed = s.way.length ? speed : 0;
    s.pose = !s.speed ? 'stand' : s.c.pack ? 'haul' : speed > 3 ? 'run' : 'walk';
    return s.way.length > 0;
  }

  // --- Trouble -------------------------------------------------------------

  private meet(ship: Ship) {
    const { town } = this, beast = this.expects ? this.expects === 'kraken' : ship.type !== 'tub' && ship.crew.length > 3 && town.random() < BEAST;
    const host = { town, attitude: () => this.attitude(ship) };
    this.fight = beast ? new KrakenFight(host, ship) : new PirateFight(host, ship);
    ship.motion = drift(ship.motion, town.time);
    const { name, text } = this.fight.news;
    town.announce(name, text, PRIORITY.big);
    const players = ship.crew.filter((s) => s.c.userId).length;
    town.moment({ kind: 'ship', score: 80 + Math.min(10, players * 2), subjects: ship.crew.slice(0, 5).map((s) => s.c.id), place: 'At sea', caption: `${name} ${text}`, ship: { id: ship.id, what: 'trouble' } });
  }

  private battle(dt: number) {
    const fight = this.fight!, { ship } = fight, { town } = this;
    fight.step(dt);
    if (fight.result && !fight.told) {
      fight.told = true;
      this.settleUp(fight);
    }
    if (fight.gone) this.fight = null;
    if (!fight.done || fight.released) return;
    fight.released = true;
    for (const s of ship.crew) {
      Object.assign(s, { health: null, shot: null, held: undefined, heldBy: null });
      if (ship.stage === 'sinking') continue;
      if (s.post < 0 && s.visible) Object.assign(s, { task: 'boarding', since: town.time, way: [{ p: hatchOf(HULLS[ship.type]), aboard: true }] });
      else if (s.post < 0) s.task = 'below';
      else Object.assign(s, { task: 'boarding', since: town.time, way: deckWay(HULLS[ship.type], s, postsOf(ship.type)[s.post]).map((p) => ({ p, aboard: true })) });
    }
    if (ship.stage !== 'sinking') ship.motion = change(ship.motion, town.time, { cruise: SPEEDS.sail });
  }

  /** Who won, what it cost and what it brought. */
  private settleUp(fight: Fight) {
    const { town } = this, { ship } = fight, won = fight.result === 'won', { name, end } = fight.news;
    const best = [...ship.crew].sort((a, b) => fight.deeds(b) - fight.deeds(a)), star = best[0]?.c;
    if (!star) return;
    const n = ship.crew.length;
    if (won) {
      ship.fought = true;
      town.announce(ship.name, end.won, PRIORITY.big);
      for (const [i, { c }] of best.entries()) {
        town.earn(c, FIGHT_XP);
        c.cheerUntil = town.time + 8;
        if (c.userId) town.note(c, `${end.won} with the crew of ${ship.name}`);
        if (i && i < 30) town.befriend(best[i - 1].c, c);
      }
      fight.treasure(best.map((s) => s.c));
      town.moment({
        kind: 'ship', score: 90, subjects: best.slice(0, 5).map((s) => s.c.id), place: 'At sea', caption: `${star.name} and the crew of ${ship.name} ${end.won}`,
        title: { text: end.title, note: n > 1 ? `${star.name} led the crew of ${ship.name}` : `${star.name} did it alone` }, ship: { id: ship.id, what: 'won' },
      });
      return;
    }
    const packs = ship.crew.filter((s) => s.c.pack);
    for (const { c } of packs) town.packs.lose(c, end.lost);
    for (const { c } of ship.crew) town.earn(c, FIGHT_XP / 4);
    town.announce(name, `${end.over} ${ship.name}${packs.length ? ` and ${end.took} ${packs.length === 1 ? 'a pack' : `${packs.length} packs`}` : ''}`, PRIORITY.big);
    if (!fight.sinks) {
      town.moment({
        kind: 'ship', score: 86, subjects: best.slice(0, 5).map((s) => s.c.id), place: 'At sea', caption: `${name} ${end.over} ${ship.name}`,
        title: { text: `${name} ${end.over} ${ship.name}`, note: packs.length ? `and ${end.took} ${packs.length === 1 ? 'a pack' : `${packs.length} packs`}` : 'and found nothing to take' }, ship: { id: ship.id, what: 'robbed' },
      });
      return;
    }
    ship.sunkAt = town.time;
    this.setStage(ship, 'sinking');
    town.moment({ kind: 'ship', score: 88, subjects: best.slice(0, 5).map((s) => s.c.id), place: 'At sea', caption: `${ship.name} is going down`, title: { text: `${ship.name} is lost`, note: 'Every hand for the shore' }, ship: { id: ship.id, what: 'sunk' } });
    for (const [i, s] of ship.crew.entries()) {
      Object.assign(s, { task: 'swimming', since: town.time + 1.5 + (i % 12) * 0.3, health: null, held: undefined });
      this.adrift.push(s);
    }
    ship.crew = [];
    fight.crew.length = 0;
  }

  /** Over the side, and home the hard way. */
  private float(s: Sailor, dt: number) {
    const { town } = this, { time } = town, age = time - s.since;
    s.speed = 0;
    switch (s.task) {
      case 'swimming': {
        if (age < 0) { s.pose = 'panic'; s.speed = 2; return; }
        if (s.aboard) {
          // Off the nearest side, and away from the ship.
          const a = attitudeOf(s.ship, time), side = Math.sign(s.x) || 1, p = onShip(a, { ...s, x: side * (HULLS[s.ship.type].beam / 2 + 1) });
          Object.assign(s, { aboard: false, x: p.x, y: SEA_LEVEL - 1.15, z: p.z, yaw: a.yaw + (side * Math.PI) / 2 + between(town.random, -0.6, 0.6), visible: true });
        }
        s.speed = 1.5;
        s.x += Math.sin(s.yaw) * s.speed * dt;
        s.z += Math.cos(s.yaw) * s.speed * dt;
        s.y = SEA_LEVEL - 1.15;
        s.pose = 'swim';
        if (age < SWIMS) return;
        Object.assign(s, { task: 'washed-up', since: time + between(town.random, 0, 6), x: between(town.random, 28, 62), z: between(town.random, 49.5, 51.5), yaw: between(town.random, 0, 6.28), visible: false });
        s.y = -0.35;
        return;
      }
      case 'washed-up':
        s.visible = age >= 0;
        s.pose = 'out-cold';
        if (age < LIES) return;
        s.task = 'getting-up';
        s.since = time;
        return;
      case 'getting-up':
        s.pose = 'get-up';
        if (age < GETS_UP) return;
        if (s.c.userId) town.emit(PRIORITY.progress, 'sail', [s.c], 'was washed up on the beach', { group: 'washed up', plural: 'were washed up on the beach' });
        this.leave(s);
        town.resume(s.c);
    }
  }

  // --- The shipyard --------------------------------------------------------

  /** Somebody lays their next log. */
  build(c: Character) {
    const name = this.yard.work(c);
    if (!name) return;
    this.town.announce(name, `is finished and waits at the shipyard for its launch`, PRIORITY.big);
  }

  /** A finished ship goes into the water as soon as there is a berth for it. */
  private launch() {
    const { town, yard } = this;
    if (!this.ships.some((s) => s.stage !== 'sinking') && !yard.ready) {
      const tub = this.add(OLD_TUB, 'tub', 0);
      town.announce(tub.name, 'has been pulled off the beach again, because there is no other ship left', PRIORITY.milestone);
    }
    if (!yard.ready) return;
    const berth = Array.from({ length: BERTHS }, (_, b) => b).find((b) => !this.ships.some((s) => s.motion.berth === b));
    if (berth === undefined) {
      // The tub makes way first, and then whichever ship has been here longest.
      if (this.ships.some((s) => s.retires)) return;
      const old = this.ships.filter((s) => s.stage === 'moored').sort((a, b) => Number(b.type === 'tub') - Number(a.type === 'tub') || a.id - b.id)[0];
      if (!old) return;
      old.retires = true;
      town.announce(old.name, `leaves for ${FARHAVEN_NAME} for good, to make room for ${yard.name}`, PRIORITY.milestone);
      return;
    }
    if (this.locks.home !== null) return;
    const { name, type } = yard, ship = this.add(name!, type, berth, 'slide');
    this.locks.home = ship.id;
    ship.motion.cruise = 9;
    // The hammering stops, everybody steps back, and then it goes.
    ship.motion.at = town.time + 5;
    this.setStage(ship, 'launching');
    const thanked = yard.thank(), there = thanked.filter((c) => c.activity === 'ship' && c.phase === 'doing');
    for (const c of there) c.cheerUntil = town.time + 16;
    town.announce(name!, `slides into the water, a brand-new ${HULLS[type].name}`, PRIORITY.big);
    const star = thanked[0];
    if (star) town.moment({
      kind: 'ship', score: 96, subjects: [...new Set([...there, star])].slice(0, 5).map((c) => c.id), place: 'The shipyard', caption: `${name} slides into the water`,
      title: { text: name!, note: `A brand-new ${HULLS[type].name}, built by ${star.name}${thanked.length > 1 ? ` and ${thanked.length - 1} ${thanked.length === 2 ? 'other' : 'others'}` : ''}` }, ship: { id: ship.id, what: 'launch' },
    });
    yard.begin(this.ships.map((s) => s.type));
  }

  // --- Reporting -----------------------------------------------------------

  status(): SeaStatus {
    return {
      ships: this.ships.map(({ id, name, type, motion, sunkAt, stage, crew, captain }) => ({ id, name, type, motion, sunkAt, stage, crew: crew.length, captain: captain?.name ?? null })),
      yard: this.yard.status, fight: this.fight?.status() ?? null, explore: this.expeditions.status(),
    };
  }

  /** Changes with whatever has to be on screen at once. */
  urgentKey(): string { return this.ships.map((s) => `${s.id}${s.stage}${s.motion.at}`).join() + (this.fight?.urgentKey() ?? '') + this.expeditions.status().regions; }

  placeOf({ task, ship, c, aboard }: Sailor): string {
    if (task === 'washed-up' || task === 'getting-up') return 'The beach';
    if (ship.stage === 'boarding' || ship.stage === 'ready' || ship.stage === 'unloading') return 'The harbour';
    if (ship.stage === 'anchored' && !aboard) return this.expeditions.regionAt(c.x, c.z) ?? 'In the mist';
    if (BEYOND.has(ship.stage)) return 'Beyond the map';
    return ship.stage === 'trading' || ship.stage === 'ready-home' ? FARHAVEN_NAME : 'At sea';
  }

  /** Reads on from their name and "is". */
  describe(s: Sailor): string {
    const { c, ship, task } = s, { name } = ship;
    if (task === 'swimming') return 'swimming for the shore';
    if (task === 'washed-up' || task === 'getting-up') return 'washed up on the beach';
    if (this.fight?.ship === ship && !this.fight.released) return this.fight.describe(s);
    if (ship.explores && BEYOND.has(ship.stage)) {
      const { goal } = this.expeditions, mark = this.expeditions.landmarkFor(s);
      if (task === 'landing') return `swimming ashore in ${goal}`;
      if (task === 'returning') return `on the way back to ${name}`;
      if (task === 'exploring') return mark ? `looking at ${mark.text}` : this.expeditions.isGoingBack(s) ? `heading back to ${name}` : `exploring ${goal}`;
      if (ship.stage === 'anchored') return `waiting for the others on ${name}`;
      return ship.stage === 'departing' ? `leaving ${goal} on ${name}` : `sailing to ${goal} on ${name}`;
    }
    switch (task) {
      case 'boarding': if (ship.stage === 'boarding') return `climbing aboard ${name}`; break;
      case 'landing': return `carrying ${c.pack ? aPack(c.pack.goods) : 'a pack'} ashore in ${FARHAVEN_NAME}`;
      case 'selling': return c.pack ? `selling ${aPack(c.pack.goods)} in ${FARHAVEN_NAME}` : `counting coins in ${FARHAVEN_NAME}`;
      case 'returning': return `going back aboard ${name}`;
      case 'leaving': return `coming home on ${name}`;
    }
    const home = ship.stage === 'ready-home' || ship.stage === 'leaving-far' || ship.stage === 'returning';
    return `${c === ship.captain ? `at the wheel of ${name}` : `sailing ${home ? 'home' : `to ${ship.explores ? 'the edge of the map' : FARHAVEN_NAME}`} on ${name}`}`;
  }

  save(): SavedFleet { return { ships: this.ships.filter((s) => s.stage !== 'sinking' && !s.retires).map(({ name, type }) => ({ name, type })), yard: this.yard.save(), map: this.expeditions.save() }; }

  restore({ ships, yard, map }: SavedFleet) {
    this.ships.length = 0;
    this.locks = { home: null, far: null };
    for (const [i, { name, type }] of ships.slice(0, BERTHS).entries()) if (HULLS[type]) this.add(name, type, i);
    this.yard.restore(yard);
    if (map) this.expeditions.restore(map);
  }
}

const BEYOND = new Set<Ship['stage']>(['open-sea', 'nearing', 'anchored', 'departing']);
const room = ({ type }: Pick<Ship, 'type'>) => HULLS[type].onDeck + HULLS[type].below;

const holds = new Map<string, number>();
/** How far along the way a ship waits for the harbour to clear. */
function holdAt(leg: 'sail-out' | 'sail-home' | 'homeward', { type, motion: { berth } }: Ship): number {
  const key = `${leg} ${type} ${berth}`, known = holds.get(key);
  if (known !== undefined) return known;
  const middle = leg !== 'sail-out' ? (QUAY.x0 + QUAY.x1) / 2 : mirrored((QUAY.x0 + QUAY.x1) / 2);
  const z = laneOf(berth) + (leg === 'sail-out' ? OVERSEAS : 0), s = courseOf(leg, type, berth).points.find((p) => Math.hypot(p.x - middle, p.z - z) < HOLD)!.s;
  holds.set(key, s);
  return s;
}
