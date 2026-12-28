import { ITEMS, PRIORITY, type GameEvent, type Item, type ItemId, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import type { OpenEvent } from '../sim/events';
import { article, rollGrade, rollLoot } from '../sim/loot';
import { between, type Rng } from '../sim/rng';
import type { Moment } from '../sim/sim';
import { winChance } from '../sim/skills';
import { GRASS_RADIUS, ISLAND, ISLAND_NAME, ISLAND_PLAN, islandHeight, type Obstacle } from './island';
import { circleAt, nextStorm, stormHurts, type Storm } from './storm';
import { powerOf, stock, type SupplyKind } from './weapons';

/**
 * The arena: beams lift everyone who entered out of the town, drop them on an island scattered with
 * weapons, and the last one standing wins. Nobody steers a fighter. Their skills tilt the odds, their
 * temperament picks their tactics, and losing costs nothing: everyone is beamed back to what they were doing.
 */

export type ArenaPhase = 'closed' | 'entries' | 'lift-off' | 'drop' | 'fight' | 'won';
/** Seconds that each fixed part lasts. The fight lasts until one is left. */
export const ARENA_TIMING = { lift: 9, drop: 7, won: 11 };
/** Residents make up the numbers when few people enter. */
const FEWEST = 16;

type Stage = 'rising' | 'dropping' | 'fighting' | 'down' | 'leaving' | 'returning';
type Mode = 'roam' | 'arm' | 'hunt' | 'hide' | 'flee';
export type FighterPose = 'float' | 'stand' | 'walk' | 'run' | 'guard' | 'swing' | 'punch' | 'kick' | 'hit' | 'down' | 'hide' | 'cheer';

/** Someone who is away in the arena. While this exists it owns where they are; their life in town waits for them. */
export interface Fighter {
  c: Character;
  stage: Stage;
  /** When this stage began, and how long after the others this one starts. */
  since: number;
  delay: number;
  visible: boolean;
  pose: FighterPose;
  /** Metres per second right now. */
  speed: number;
  health: number;
  weapon: ItemId | null;
  /** A good day or a bad one. Bold people hit a little harder, which makes up for the trouble they run into. */
  form: number;
  /** Likely to hide until the crowd thins out. */
  shy: boolean;
  /** Runs at people from further away. */
  sight: number;
  mode: Mode;
  goal: { x: number; z: number };
  supply: Supply | null;
  foe: Fighter | null;
  attackers: number;
  thinkAt: number;
  /** Can't do anything else until then: mid-swing, or reeling from a blow. */
  busyUntil: number;
  strikeAt: number;
  /** When the swing under way connects, or 0. */
  landsAt: number;
  hitBy: Fighter | null;
  hitAt: number;
  knockouts: number;
  armed: boolean;
  cell: number;
  /** Which way they faced in the town. */
  faced: number;
}

export interface Supply { id: number; kind: SupplyKind; x: number; z: number; yaw: number; /** Crates come down on a parachute until then. */ landsAt: number; weapons: ItemId[] }

/** Something in the battle worth filming, best first. */
export interface Spot { kind: 'duel' | 'hide' | 'arm' | 'flee' | 'hunt'; subjects: number[]; score: number; caption: string }

/** What the battle needs from the town. */
export interface Host {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  /** Break off a chat or a scuffle. */
  endSocial(c: Character): void;
  /** Put someone back where they belong in the town. */
  settle(c: Character): void;
  announce(event: string, text: string, kind?: GameEvent['kind']): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string, extra?: { group?: string; plural?: string }): void;
  moment(m: Moment): void;
  reward(c: Character, item: Item): void;
}

export interface Knockout { name: string; player: boolean; by: string | null; at: number }

const REACH = 1.45;
const HEALTH = 100;
/** Health won back by knocking someone out. */
const BREATHER = 25;
const RISE_WAIT = 0.9;
const RISE_LIMIT = 62;
const FALL_FROM = 48;
const FALL_TAKES = 3.4;
const DOWN_FOR = 2.6;
const LEAVE_TAKES = 2;
const RETURN_FROM = 24;
const RETURN_TAKES = 2.4;
const SPOTS_EVERY = 0.5;
export const CRATE_FALLS_FOR = 8;
/** Swing lengths, and when in the swing the blow lands. They match the clips in src/models/people/clips.ts. */
const BLOWS = { swing: { takes: 1.15, lands: 0.62 }, punch: { takes: 1.5, lands: 0.69 }, kick: { takes: 1.4, lands: 0.65 } } as const;

const CELL = 4;
const SIDE = Math.ceil((ISLAND.r * 2.2) / CELL);
const cellOf = (x: number, z: number) => {
  const i = Math.min(SIDE - 1, Math.max(0, Math.floor((x - ISLAND.x) / CELL + SIDE / 2)));
  const j = Math.min(SIDE - 1, Math.max(0, Math.floor((z - ISLAND.z) / CELL + SIDE / 2)));
  return j * SIDE + i;
};
/** Which obstacles someone in each cell could bump into. */
const NEARBY: Obstacle[][] = Array.from({ length: SIDE * SIDE }, () => []);
for (const o of ISLAND_PLAN.obstacles) {
  const cells = new Set<number>();
  for (let dx = -1; dx <= 1; dx += 0.5) for (let dz = -1; dz <= 1; dz += 0.5) cells.add(cellOf(o.x + dx * (o.r + 1), o.z + dz * (o.r + 1)));
  for (const c of cells) NEARBY[c].push(o);
}

const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

export class Arena {
  phase: ArenaPhase = 'closed';
  /** When this phase began. */
  phaseAt = 0;
  entered = 0;
  left = 0;
  storm: Storm | null = null;
  supplies: Supply[] = [];
  /** Latest first. */
  knockouts: Knockout[] = [];
  winner: string | null = null;
  /** The latest to enter, newest first. */
  entrants: { id: number; at: number }[] = [];
  spots: Spot[] = [];
  /** Whoever the opening follows from the street to the island. */
  star: number | null = null;
  /** Everyone still in the battle. */
  private fighting: Fighter[] = [];
  /** Everyone who is not in the town right now, winners and losers included. */
  private away: Fighter[] = [];
  private open: OpenEvent | null = null;
  /** Players who typed !arena while it was closed. They enter as soon as it opens. */
  private early = new Set<number>();
  private volunteers: { id: number; at: number }[] = [];
  private cells: Fighter[][] = Array.from({ length: SIDE * SIDE }, () => []);
  private round = 0;
  private spotsAt = 0;
  private nextSupply = 0;

  constructor(private host: Host) {}

  // --- Entering -----------------------------------------------------------

  /** A player asks to fight. Too early or too late counts for the next battle. */
  enter(c: Character) {
    if (this.phase === 'entries') this.join(c);
    else this.early.add(c.id);
  }

  private join(c: Character) {
    const { joined } = this.open!;
    if (joined.has(c.id)) return;
    joined.add(c.id);
    this.entrants.unshift({ id: c.id, at: this.host.time });
    this.entrants.length = Math.min(this.entrants.length, 6);
  }

  openEntries(event: OpenEvent) {
    const { host } = this;
    this.open = event;
    this.setPhase('entries');
    this.entrants = [];
    this.knockouts = [];
    this.winner = null;
    this.spots = [];
    const seconds = event.start - host.time;
    this.volunteers = host.characters
      .filter((c) => !c.userId && host.random() < 0.4 + c.temperament.bold / 300)
      .map((c) => ({ id: c.id, at: host.time + between(host.random, 0.04, 0.95) * seconds }))
      .sort((a, b) => a.at - b.at);
    for (const id of this.early) if (!host.characters[id].asleep) this.join(host.characters[id]);
    this.early.clear();
  }

  /** Entries close and the beams come down. False when there is nobody to fight. */
  liftOff(): boolean {
    const { host } = this;
    const { joined } = this.open!;
    const spare = host.characters.filter((c) => !c.userId && !joined.has(c.id));
    while (joined.size < FEWEST && spare.length) this.join(spare.splice(Math.floor(host.random() * spare.length), 1)[0]);
    this.volunteers = [];
    if (joined.size < 2) {
      this.setPhase('closed');
      return false;
    }
    const chosen = [...joined].map((id) => host.characters[id]);
    this.star = this.pickStar(chosen).id;
    this.away.push(...(this.fighting = chosen.map((c) => this.call(c))));
    this.entered = this.left = chosen.length;
    this.setPhase('lift-off');
    return true;
  }

  /** Someone out in the open, and a player if there is one. */
  private pickStar(chosen: Character[]): Character {
    const { random } = this.host;
    const worth = (c: Character) => (c.userId ? 4 : 0) + (c.inside ? 0 : 6) + (c.moving ? 0 : 1) + random();
    return chosen.map((c) => ({ c, worth: worth(c) })).reduce((a, b) => (b.worth > a.worth ? b : a)).c;
  }

  private call(c: Character): Fighter {
    const { random, time } = this.host;
    if (c.social) this.host.endSocial(c);
    const { bold, patient } = c.temperament;
    c.moving = false;
    return (c.arena = {
      c, stage: 'rising', since: time, delay: c.id === this.star ? 0.2 : random() * 2.4, visible: true, pose: 'float', speed: 0,
      health: HEALTH, weapon: null, form: between(random, 0.8, 1.25) * (1 + bold / 700), shy: patient - bold * 0.7 + between(random, -45, 45) > 32, sight: 8.5 + bold / 25,
      mode: 'roam', goal: { x: ISLAND.x, z: ISLAND.z }, supply: null, foe: null, attackers: 0,
      thinkAt: 0, busyUntil: 0, strikeAt: 0, landsAt: 0, hitBy: null, hitAt: -99, knockouts: 0, armed: false, cell: 0, faced: c.heading,
    });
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
    if (this.phase === 'lift-off' && lasted(ARENA_TIMING.lift)) this.drop();
    if (this.phase === 'drop' && lasted(ARENA_TIMING.drop)) this.begin();
    // Leftover weapons are cleared away before the cameras close in on the winner.
    if (this.phase === 'won' && this.supplies.length && lasted(1.3)) this.supplies = [];
    if (this.phase === 'won' && lasted(ARENA_TIMING.won)) {
      this.setPhase('closed');
      for (const f of this.fighting) this.enterStage(f, 'leaving');
      this.fighting = [];
      this.storm = null;
      this.star = null;
      over = true;
    }
    if (this.phase === 'fight') {
      this.weather(time);
      this.sortIntoCells();
    }
    for (const f of this.away) this.live(f, time, dt);
    if (this.away.some((f) => !f.c.arena)) this.away = this.away.filter((f) => f.c.arena);
    if (this.phase === 'fight' && time >= this.spotsAt) {
      this.spotsAt = time + SPOTS_EVERY;
      this.findSpots();
    }
    return over;
  }

  private enterStage(f: Fighter, stage: Stage) {
    f.stage = stage;
    f.since = this.host.time;
    f.speed = 0;
    f.delay = 0;
    f.pose = stage === 'down' ? 'down' : stage === 'fighting' ? 'stand' : 'float';
    if (stage !== 'fighting' && f.foe) this.forget(f);
  }

  private live(f: Fighter, time: number, dt: number) {
    const { c } = f;
    const age = time - f.since;
    switch (f.stage) {
      case 'rising': {
        const t = Math.max(0, age - f.delay - RISE_WAIT);
        c.y = c.baseY + 1.2 * t * t;
        f.pose = age > f.delay ? 'float' : 'stand';
        f.visible = c.y - c.baseY < RISE_LIMIT;
        break;
      }
      case 'dropping': {
        const u = Math.min(1, (age - f.delay) / FALL_TAKES);
        f.visible = u > 0;
        c.y = islandHeight(c.x, c.z) + FALL_FROM * (1 - Math.max(0, u)) ** 1.6;
        f.pose = u < 1 ? 'float' : 'stand';
        break;
      }
      case 'fighting':
        if (this.phase === 'fight') this.fight(f, time, dt);
        else f.pose = this.phase === 'won' ? 'cheer' : f.pose;
        break;
      case 'down':
        if (age > DOWN_FOR) this.enterStage(f, 'leaving');
        break;
      case 'leaving':
        c.y = islandHeight(c.x, c.z) + 9 * Math.max(0, age - 0.4) ** 2;
        if (age <= LEAVE_TAKES) break;
        this.enterStage(f, 'returning');
        this.host.settle(c);
        break;
      case 'returning': {
        const u = Math.min(1, age / RETURN_TAKES);
        f.visible = !c.inside;
        this.host.settle(c);
        c.y = c.baseY + RETURN_FROM * (1 - u) ** 1.7;
        if (u < 1 && f.visible) break;
        c.arena = null;
        c.heading = f.faced;
        this.host.settle(c);
      }
    }
  }

  // --- The island ---------------------------------------------------------

  private drop() {
    const { random, time } = this.host;
    this.setPhase('drop');
    const n = this.fighting.length;
    // A small battle uses only the middle of the island, so that people meet.
    const radius = Math.min(GRASS_RADIUS - 3, 20 + 2.4 * Math.sqrt(n));
    const roomy = Math.min(4, radius / Math.sqrt(n));
    this.round = 0;
    this.storm = nextStorm(random, { x: ISLAND.x, z: ISLAND.z, r: radius + 5 }, time + ARENA_TIMING.drop, 0);
    this.layOutSupplies(radius, n);
    for (const list of this.cells) list.length = 0;
    for (const f of this.fighting) {
      const { c } = f;
      this.enterStage(f, 'dropping');
      f.visible = false;
      f.delay = c.id === this.star ? 2.4 : random() * 3.2;
      for (let tries = 0; tries < 12; tries++) {
        const a = random() * Math.PI * 2, d = Math.sqrt(between(random, 0.04, 1)) * radius;
        c.x = ISLAND.x + Math.sin(a) * d;
        c.z = ISLAND.z + Math.cos(a) * d;
        f.cell = cellOf(c.x, c.z);
        if (!NEARBY[f.cell].some((o) => gap(o, c) < o.r + 0.7) && !this.near(c, roomy)) break;
      }
      this.cells[f.cell].push(f);
      c.heading = Math.atan2(ISLAND.x - c.x, ISLAND.z - c.z);
    }
  }

  private near(at: { x: number; z: number }, room: number): boolean {
    let found = false;
    this.around(at, room, () => { found = true; });
    return found;
  }

  private layOutSupplies(radius: number, n: number) {
    const { random } = this.host;
    this.supplies = [];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      this.supply('rack', ISLAND.x + Math.sin(a) * 4, ISLAND.z + Math.cos(a) * 4, a, 0);
    }
    const piles = Math.min(160, Math.max(8, Math.ceil(n * 0.35)));
    for (let k = 0; k < piles; k++) this.supply('pile', ...this.clearing(ISLAND, 8, radius), random() * 7, 0);
  }

  private supply(kind: SupplyKind, x: number, z: number, yaw: number, landsAt: number) {
    this.supplies.push({ id: this.nextSupply++, kind, x, z, yaw, landsAt, weapons: stock(this.host.random, kind) });
  }

  /** A random open point around somewhere. */
  private clearing(at: { x: number; z: number }, from: number, to: number): [number, number] {
    const { random } = this.host;
    let x = at.x, z = at.z;
    for (let tries = 0; tries < 12; tries++) {
      const a = random() * Math.PI * 2, d = Math.sqrt(between(random, (from / to) ** 2, 1)) * to;
      x = at.x + Math.sin(a) * d;
      z = at.z + Math.cos(a) * d;
      if (!NEARBY[cellOf(x, z)].some((o) => gap(o, { x, z }) < o.r + 1)) break;
    }
    return [x, z];
  }

  private begin() {
    this.setPhase('fight');
    this.spotsAt = 0;
    for (const f of this.fighting) {
      this.enterStage(f, 'fighting');
      f.thinkAt = this.host.time + this.host.random() * 0.8;
    }
  }

  private weather(time: number) {
    const s = this.storm!;
    if (time < s.closedAt) return;
    this.round++;
    this.storm = nextStorm(this.host.random, s.to, time, this.round);
    // While it waits, a crate comes down inside the next circle for everyone to fight over.
    if (this.storm.to.r > 4) this.supply('crate', ...this.clearing(this.storm.to, 0, this.storm.to.r * 0.7), 0, time + CRATE_FALLS_FOR);
  }

  // --- Seeing each other --------------------------------------------------

  private sortIntoCells() {
    for (const list of this.cells) list.length = 0;
    for (const f of this.fighting) this.cells[(f.cell = cellOf(f.c.x, f.c.z))].push(f);
  }

  /** Everyone still fighting within some metres. */
  private around(at: { x: number; z: number }, reach: number, visit: (f: Fighter, distance: number) => void) {
    const span = Math.ceil(reach / CELL), home = cellOf(at.x, at.z);
    const i0 = home % SIDE, j0 = Math.floor(home / SIDE);
    for (let j = Math.max(0, j0 - span); j <= Math.min(SIDE - 1, j0 + span); j++)
      for (let i = Math.max(0, i0 - span); i <= Math.min(SIDE - 1, i0 + span); i++)
        for (const f of this.cells[j * SIDE + i]) {
          const d = gap(f.c, at);
          if (d <= reach) visit(f, d);
        }
  }

  /** The nearest person to go for. Hidden people are hard to spot, and nobody piles on to a fight that has enough in it. */
  private nearestFoe(f: Fighter, sight: number): Fighter | null {
    let best: Fighter | null = null, bestScore = Infinity;
    const consider = (o: Fighter, d: number) => {
      if (o === f || o.stage !== 'fighting' || (o.pose === 'hide' && d > 4 && this.left > 6)) return;
      if (o.attackers >= 2 && o.foe !== f && this.left > 4) return;
      const score = d + o.attackers * 3;
      if (score < bestScore) { best = o; bestScore = score; }
    };
    if (this.left <= 12) for (const o of this.fighting) consider(o, gap(o.c, f.c));
    else this.around(f.c, sight, consider);
    return best;
  }

  // --- Deciding -----------------------------------------------------------

  private forget(f: Fighter) {
    if (f.foe) f.foe.attackers--;
    f.foe = null;
  }
  private target(f: Fighter, foe: Fighter) {
    if (f.foe === foe) return;
    this.forget(f);
    f.foe = foe;
    foe.attackers++;
  }

  private think(f: Fighter, time: number) {
    const { random } = this.host;
    const { c } = f;
    f.thinkAt = time + between(random, 0.35, 0.7);
    const s = this.storm!;
    // Careful people leave for the next circle early, bold ones at the last moment.
    const safe = time > s.closesAt - (f.shy ? 9 : 4) ? s.to : s.from;
    const outside = gap(safe, c) > Math.max(0.5, safe.r - 1);
    if (outside && safe.r > 1) {
      if (f.mode !== 'flee') {
        const a = random() * Math.PI * 2, d = random() * safe.r * 0.6;
        f.goal = { x: safe.x + Math.sin(a) * d, z: safe.z + Math.cos(a) * d };
      }
      f.mode = 'flee';
      // Still hit back at someone in the way.
      if (f.foe && gap(f.foe.c, c) > 3) this.forget(f);
      return;
    }
    const attacked = time - f.hitAt < 2.5 && f.hitBy?.stage === 'fighting' ? f.hitBy : null;
    if (attacked && (!f.foe || gap(f.foe.c, c) > 3)) this.target(f, attacked);
    if (f.foe && gap(f.foe.c, c) < f.sight + 4) { f.mode = 'hunt'; return; }
    this.forget(f);

    const wanted = this.bestSupply(f, safe, time);
    const foe = this.nearestFoe(f, f.sight);
    if (wanted && !(foe && gap(foe.c, c) < 3.5 && random() < 0.5 + c.temperament.bold / 250)) {
      f.mode = 'arm';
      f.supply = wanted;
      f.goal = wanted;
      return;
    }
    const crowded = this.left > Math.max(5, this.entered * 0.4);
    if (f.shy && crowded) {
      // Jump out at someone who comes too close.
      if (foe && gap(foe.c, c) < 2.6) { this.target(f, foe); f.mode = 'hunt'; return; }
      if (f.mode === 'hide' && gap(f.goal, safe) < safe.r - 1) return;
      const bush = this.hidingPlace(c, safe);
      if (bush) { f.mode = 'hide'; f.goal = bush; return; }
    }
    if (foe) { this.target(f, foe); f.mode = 'hunt'; return; }
    if (f.mode !== 'roam' || gap(f.goal, c) < 1.5 || gap(f.goal, safe) > safe.r) {
      f.mode = 'roam';
      const [x, z] = this.clearing(safe, 0, Math.max(1, safe.r * 0.8));
      f.goal = { x, z };
    }
  }

  private bestSupply(f: Fighter, safe: { x: number; z: number; r: number }, time: number): Supply | null {
    const have = powerOf(f.weapon);
    if (have >= powerOf('trident')) return null;
    let best: Supply | null = null, bestWorth = 0;
    for (const s of this.supplies) {
      if (!s.weapons.length || (f.weapon && s.kind !== 'crate') || s.landsAt > time + 5) continue;
      const d = gap(s, f.c);
      if (d > (s.kind === 'crate' ? 40 : 28) || gap(s, safe) > safe.r) continue;
      const worth = (s.kind === 'crate' ? 1.6 : s.kind === 'rack' ? 1.2 : 1) / (d + 4);
      if (worth > bestWorth) { best = s; bestWorth = worth; }
    }
    return best;
  }

  private hidingPlace(c: Character, safe: { x: number; z: number; r: number }) {
    let best: { x: number; z: number } | null = null, bestD = 24;
    for (const h of ISLAND_PLAN.hides) {
      const d = gap(h, c);
      if (d < bestD && gap(h, safe) < safe.r - 2 && !this.cells[cellOf(h.x, h.z)].some((o) => o.c !== c && gap(o.c, h) < 1)) { best = h; bestD = d; }
    }
    return best;
  }

  // --- Fighting -----------------------------------------------------------

  private fight(f: Fighter, time: number, dt: number) {
    const { c } = f;
    if (gap(circleAt(this.storm!, time), c) > circleAt(this.storm!, time).r) {
      f.health -= stormHurts(this.round) * dt;
      if (f.health <= 0) { this.knockOut(f, null); return; }
    }
    if (f.landsAt && time >= f.landsAt) this.connect(f, time);
    if (this.phase !== 'fight') return;
    if (f.foe && f.foe.stage !== 'fighting') {
      this.forget(f);
      f.thinkAt = time;
    }
    this.keepApart(f);
    if (time < f.busyUntil) { f.speed = 0; return; }
    if (time >= f.thinkAt) this.think(f, time);

    const { foe } = f;
    if (foe && f.mode !== 'arm') {
      const d = gap(foe.c, c);
      if (d < REACH) {
        c.heading = turn(c.heading, Math.atan2(foe.c.x - c.x, foe.c.z - c.z), dt * 12);
        f.speed = 0;
        f.pose = 'guard';
        if (time >= f.strikeAt) this.strike(f, time);
        return;
      }
      if (f.mode === 'hunt') f.goal = foe.c;
    }
    const left = gap(f.goal, c);
    if (f.mode === 'arm' && left < 1.5) {
      f.speed = 0;
      f.pose = 'guard';
      if (f.supply!.landsAt <= time) this.pickUp(f, time);
      return;
    }
    if (left < 0.5) {
      f.speed = 0;
      f.pose = f.mode === 'hide' ? 'hide' : 'stand';
      if (f.mode !== 'hide') f.thinkAt = Math.min(f.thinkAt, time + 0.2);
      return;
    }
    const hurry = f.mode !== 'roam';
    f.speed = hurry ? 3.1 + f.form * 0.4 : 1.7;
    f.pose = hurry ? 'run' : 'walk';
    c.heading = turn(c.heading, Math.atan2(f.goal.x - c.x, f.goal.z - c.z), dt * 9);
    // Turning on the spot looks better than running sideways.
    const go = Math.min(left, f.speed * dt);
    c.x += Math.sin(c.heading) * go;
    c.z += Math.cos(c.heading) * go;
    c.y = islandHeight(c.x, c.z);
  }

  /** People and boulders are solid. */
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
    for (const o of NEARBY[cellOf(c.x, c.z)]) {
      const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), room = o.r + 0.35;
      if (d >= room) continue;
      // Out of it, and a little to one side, so that nobody gets stuck running straight at a tree.
      const a = Math.atan2(dx, dz) + 0.12;
      c.x = o.x + Math.sin(a) * room;
      c.z = o.z + Math.cos(a) * room;
    }
  }

  private pickUp(f: Fighter, time: number) {
    const s = f.supply!;
    f.supply = null;
    f.mode = 'roam';
    f.thinkAt = time + 0.5;
    const best = s.weapons.reduce<ItemId | null>((a, b) => (powerOf(b) > powerOf(a) ? b : a), null);
    if (!best || powerOf(best) <= powerOf(f.weapon)) return;
    s.weapons.splice(s.weapons.indexOf(best), 1);
    f.weapon = best;
    f.armed = true;
    f.pose = 'hide';
    f.busyUntil = time + 0.45;
    if (!s.weapons.length) this.supplies = this.supplies.filter((x) => x !== s);
  }

  private might(f: Fighter) {
    const { host } = this;
    return host.skill(f.c, 'Self-defense') + (f.weapon ? host.skill(f.c, 'Weapons') : 0);
  }

  private strike(f: Fighter, time: number) {
    const { random } = this.host;
    const kind = f.weapon ? 'swing' : random() < 0.65 ? 'punch' : 'kick';
    f.pose = kind;
    f.landsAt = time + BLOWS[kind].lands;
    f.busyUntil = time + BLOWS[kind].takes;
    f.strikeAt = f.busyUntil + between(random, 0.1, 0.7);
  }

  private connect(f: Fighter, time: number) {
    f.landsAt = 0;
    const { random } = this.host;
    const o = f.foe;
    if (!o || o.stage !== 'fighting' || gap(o.c, f.c) > REACH + 0.7) return;
    // Skill tilts the odds but never decides them.
    if (random() > 0.38 + 0.34 * winChance(this.might(f), this.might(o))) return;
    const tough = this.host.skill(o.c, 'Toughness');
    o.health -= (between(random, 9, 23) * powerOf(f.weapon) * f.form) / (o.form * (1 + tough / 2500));
    o.hitBy = f;
    o.hitAt = time;
    if (o.mode === 'hide') o.thinkAt = time;
    if (o.health <= 0) { this.knockOut(o, f); return; }
    // Knocked off balance, unless their own blow is already on its way.
    if (o.landsAt && random() < 0.5) return;
    o.landsAt = 0;
    o.pose = 'hit';
    o.busyUntil = time + 0.5;
  }

  private knockOut(f: Fighter, by: Fighter | null) {
    const { host, entered } = this;
    const { c } = f;
    const place = this.left--;
    this.fighting = this.fighting.filter((x) => x !== f);
    this.enterStage(f, 'down');
    if (by) c.heading = Math.atan2(by.c.x - c.x, by.c.z - c.z);
    this.knockouts.unshift({ name: c.name, player: c.userId !== null, by: by?.c.name ?? null, at: host.time });
    this.knockouts.length = Math.min(this.knockouts.length, 8);
    this.practice(f);
    const best = c.bestArenaFinish;
    c.bestArenaFinish = Math.min(best ?? Infinity, place);
    if (c.userId || place <= 10)
      host.emit(c.userId ? PRIORITY.milestone : PRIORITY.progress, 'knockout', [c], `finished ${ordinal(place)} of ${entered} in the arena${best && place < best ? ', a personal best' : ''}`, { group: 'arena-out', plural: 'were knocked out of the arena' });
    // The last few standing take something home.
    if (place <= Math.max(3, Math.ceil(entered * 0.05))) host.reward(c, rollLoot(host.random, 15));
    if (by) {
      by.knockouts++;
      // A moment to breathe before the next one.
      by.health = Math.min(HEALTH, by.health + BREATHER);
      by.busyUntil = Math.max(by.busyUntil, host.time + 1.6);
      by.thinkAt = by.busyUntil;
      this.open!.scores.set(by.c.id, by.knockouts);
      if (by.knockouts % 5 === 0 || (by.knockouts === 3 && by.c.userId)) host.emit(PRIORITY.milestone, 'knockout', [by.c], `has ${by.knockouts} knockouts in the arena`);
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
  }

  private win(f: Fighter) {
    const { host, entered } = this;
    const { c } = f;
    this.forget(f);
    f.landsAt = f.speed = 0;
    this.practice(f);
    c.bestArenaFinish = 1;
    this.winner = c.name;
    this.spots = [];
    this.setPhase('won');
    const others = entered - 1;
    host.emit(PRIORITY.event, 'event-end', [c], `won the arena, the last of ${entered}`);
    const { name } = c;
    host.moment({
      kind: 'winner', score: 95, subjects: [c.id], place: ISLAND_NAME, caption: `${name} is the last one standing`,
      title: { text: name, note: others === 1 ? 'Won the arena' : `Won the arena against ${others.toLocaleString('en')} others` },
    });
    host.reward(c, rollGrade(host.random, host.random() < 0.3 ? 'Legendary' : 'Epic'));
  }

  // --- Telling the cameras ------------------------------------------------

  private findSpots() {
    const spots: Spot[] = [];
    const bonus = (f: Fighter) => (f.c.userId ? 14 : 0) + Math.min(12, f.knockouts * 2);
    for (const f of this.fighting) {
      const { foe } = f;
      const { name } = f.c;
      if (foe && gap(foe.c, f.c) < 2.2) {
        // Each fight once, told from the side of whoever is on the attack.
        if (foe.foe === f && f.c.id > foe.c.id) continue;
        const drama = (2 * HEALTH - f.health - foe.health) / 7;
        spots.push({ kind: 'duel', subjects: [f.c.id, foe.c.id], score: 46 + drama + bonus(f) + bonus(foe), caption: this.duelCaption(f, foe) });
      } else if (f.mode === 'hide') spots.push({ kind: 'hide', subjects: [f.c.id], score: 26 + bonus(f), caption: `${name} is hiding` });
      else if (f.mode === 'arm' && f.supply?.kind === 'crate') spots.push({ kind: 'arm', subjects: [f.c.id], score: 40 + bonus(f), caption: `${name} is running for the crate` });
      else if (f.mode === 'arm') spots.push({ kind: 'arm', subjects: [f.c.id], score: 22 + bonus(f), caption: `${name} is looking for a weapon` });
      else if (f.mode === 'flee') spots.push({ kind: 'flee', subjects: [f.c.id], score: 32 + bonus(f), caption: `${name} is running from the storm` });
      else if (foe) spots.push({ kind: 'hunt', subjects: [f.c.id], score: 30 + bonus(f), caption: `${name} is going after ${foe.c.name}` });
    }
    this.spots = spots.sort((a, b) => b.score - a.score).slice(0, 24);
  }

  private duelCaption(f: Fighter, foe: Fighter): string {
    const [a, b] = powerOf(f.weapon) >= powerOf(foe.weapon) ? [f, foe] : [foe, f];
    if (!a.weapon) return `${a.c.name} and ${b.c.name} are in a fist fight`;
    const what = (id: ItemId) => `${article(ITEMS[id].name)} ${ITEMS[id].name}`;
    return b.weapon ? `${a.c.name} and ${b.c.name}: ${ITEMS[a.weapon].name} against ${ITEMS[b.weapon].name}` : `${a.c.name} has ${what(a.weapon)}. ${b.c.name} has nothing`;
  }

  /** Reads on from "Rook is…". */
  describe(f: Fighter): string {
    switch (f.stage) {
      case 'rising': return 'on the way up to the arena';
      case 'dropping': return 'falling towards the island';
      case 'down': return 'out of the arena';
      case 'leaving': case 'returning': return 'on the way home from the arena';
      case 'fighting': break;
    }
    if (this.phase === 'won') return 'the last one standing';
    if (f.foe && gap(f.foe.c, f.c) < 2.5) return `fighting ${f.foe.c.name}`;
    switch (f.mode) {
      case 'arm': return f.supply?.kind === 'crate' ? 'running for the crate' : 'looking for a weapon';
      case 'hide': return 'hiding';
      case 'flee': return 'running from the storm';
      case 'hunt': return f.foe ? `going after ${f.foe.c.name}` : 'looking for a fight';
      case 'roam': return f.weapon ? `on the prowl with ${article(ITEMS[f.weapon].name)} ${ITEMS[f.weapon].name}` : 'looking for a fight';
    }
  }

  /** In the battle, or cheering at the end of it. */
  inBattle(c: Character): boolean {
    const stage = c.arena?.stage;
    return stage !== undefined && stage !== 'leaving' && stage !== 'returning';
  }
}

function turn(from: number, to: number, max: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-max, Math.min(max, d));
}
