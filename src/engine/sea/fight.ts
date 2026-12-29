import { MAX_SKILL, type Appearance, type Gear, type Vec3 } from '../../shared';
import { HULLS, type ShipType } from '../../models/ships/hulls';
import { HEALTH, type Shot } from '../arena/fighter';
import { powerOf } from '../arena/weapons';
import type { Pose } from '../feed';
import { type Fists, fistsOf, MOVES, nextMove } from '../fight/moves';
import type { Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { between, type Rng } from '../sim/rng';
import { callBack, landsCharge, summonToCharge, THROW_TAKES } from '../taming/summons';
import type { ArmStatus } from './arms';
import { type Attitude, onShip } from './charts';
import type { Sailor, Ship } from './sailor';
import type { SeaTown } from './sea';
import { attitudeOf, change, hatchOf, keepOnDeck, type Motion, postsOf, rock, type ShipStatus, SINKS_IN, SPEEDS } from './ships';

/** What a fight against pirates and one against a sea beast have in common: the crew, who falls and who comes up to help, and how it ends. */

/** What the sea tells a fight about. */
export interface FightHost { town: SeaTown; attitude(): Attitude }

/** The words for it. All of them read on from a name. */
export interface News {
  /** The other side: "Captain Mad Meg", "The kraken". */
  name: string;
  text: string;
  end: { won: string; title: string; /** "swallowed" some ship "and took" its packs. */ over: string; took: string; /** Reads on from "lost a timber pack". */ lost: string };
}

/** Somebody who doesn't live here: a pirate. Drawn like everybody else. */
export interface Stranger {
  id: number;
  name: string;
  appearance: Appearance;
  gear: Gear;
  /** The ship they stand on, by id. PIRATE_SHIP is their own. */
  aboard: number;
  x: number; y: number; z: number; yaw: number;
  speed: number;
  pose: Pose;
  visible: boolean;
  health: number | null;
  shot: Shot | null;
}
/** Strangers have ids from here on, so that they never get mixed up with the people of the town. */
export const STRANGERS = 1_000_000;
export const PIRATE_SHIP = 0;

export interface PirateShip {
  type: ShipType;
  /** Which side of the ship it comes alongside, in the ship's own terms. */
  side: 1 | -1;
  /** Game times that it came in sight, made off, and began to sink. */
  at: number;
  leaves: number | null;
  sunkAt: number | null;
}

export type Phase = 'sighted' | 'fight' | 'over';

/** What the cameras, the picture, the sound and the screen need to know. Plain JSON. */
export interface FightStatus {
  /** Different for every fight. */
  id: number;
  kind: 'pirates' | 'kraken';
  ship: number;
  name: string;
  phase: Phase;
  phaseAt: number;
  result: 'won' | 'lost' | null;
  crew: { left: number; total: number };
  foes: { left: number; total: number };
  /** 0 to 1: how much there is left in the other side, and in the ship itself. Pirates want it in one piece. */
  strength: number;
  hull: number | null;
  packs: number;
  /** Whoever has done the most so far, by id. */
  star: number | null;
  pirates: PirateShip | null;
  /** The side that the kraken's head is on. */
  side: 1 | -1;
  arms: ArmStatus[];
  /** Cannon shots: when, from which ship, from where along it, and where they come down in the terms of the ship under attack. */
  volleys: Volley[];
}

export interface Volley { at: number; pirates: boolean; z: number; to: { x: number; y: number; z: number } }
/** Seconds that a cannonball is in the air. */
export const BALL_FLIES = 1.1;

/** Seconds from the first sight of them until they are alongside. */
export const APPROACH = 13;
const GAP = 1.1;
export const sideBySide = (a: ShipType, b: ShipType) => (HULLS[a].beam + HULLS[b].beam) / 2 + GAP;

/** Where the pirate ship is, as seen from the ship under attack: past it, or alongside. */
function pirateCourse({ type, side, at, leaves }: PirateShip, victim: ShipType, time: number): { x: number; z: number; yaw: number } {
  const u = Math.max(0, 1 - (time - at) / APPROACH), d = sideBySide(type, victim), t = leaves === null ? 0 : Math.max(0, time - leaves);
  const off = t < 16 ? 0.33 * t * t : 0.33 * 256 + 10.6 * (t - 16);
  return { x: side * (d + 62 * u ** 1.7 + 0.35 * off), z: -92 * u ** 1.35 + off, yaw: -side * 0.75 * u ** 0.8 + side * 0.34 * Math.min(1, t / 5) };
}

/** `still` is the ship under attack as it would lie on a flat sea. */
export function pirateAttitude(p: PirateShip, victim: ShipType, still: Attitude, time: number): Attitude {
  const { x, z, yaw } = pirateCourse(p, victim, time), at = onShip(still, { x, y: 0, z }), { heave, pitch, roll } = rock(PIRATE_SHIP, p.type, time);
  const out = { x: at.x, y: at.y + heave, z: at.z, yaw: still.yaw + yaw, pitch, roll };
  if (p.sunkAt === null || time < p.sunkAt) return out;
  const t = Math.min(1, (time - p.sunkAt) / SINKS_IN);
  out.pitch += 0.45 * t ** 1.5;
  out.roll += p.side * 0.35 * t ** 1.3;
  out.y -= (HULLS[p.type].length * 0.3 + HULLS[p.type].masts[0].h + 6) * t ** 2.2;
  return out;
}

/** Where any ship is, by its id, for whoever only has the status. Null when there is no such ship. */
export function attitudeById(id: number, { ships, fight }: { ships: readonly Pick<ShipStatus, 'id' | 'type' | 'motion' | 'sunkAt'>[]; fight: Pick<FightStatus, 'ship' | 'pirates'> | null }, time: number): Attitude | null {
  if (id !== PIRATE_SHIP) {
    const ship = ships.find((s) => s.id === id);
    return ship ? attitudeOf(ship, time) : null;
  }
  const victim = fight?.pirates && ships.find((s) => s.id === fight.ship);
  return victim ? pirateAttitude(fight!.pirates!, victim.type, attitudeOf({ ...victim, sunkAt: null }, time, true), time) : null;
}

/** Both ships drift while the fighting lasts. */
export const drift = (m: Motion, time: number) => change(m, time, { cruise: SPEEDS.drift });

/** The part of a sailor or a stranger that a fight moves. */
type Body = Pick<Sailor, 'x' | 'y' | 'z' | 'yaw' | 'speed' | 'pose' | 'visible' | 'health'>;

/** Somebody in the fight. */
export interface Hand {
  body: Body;
  /** One of the crew, or null for a pirate. */
  s: Sailor | null;
  health: number;
  most: number;
  power: number;
  /** Nothing else until then. */
  until: number;
  /** When the blow under way lands, or 0. */
  lands: number;
  target: Hand | null;
  /** When they look for somebody else. */
  looks: number;
  down: boolean;
  /** What they do when they don't swing their weapon. */
  fists?: Fists;
  /** Harm done. */
  deeds: number;
  /** Everybody is a little different. */
  pace: number;
  /** Whether they have let a mob out of its orb already. Once in a fight is enough. */
  charged: boolean;
}

const RUN = 3.1;
const PIRATES_WAY = (): Fists => ({ style: 'sly', moves: ['headbutt', 'toe-stomp', 'kick'], last: null });
/** Metres that a blow reaches, and how long it takes: until it lands, and in all. */
const REACH = 1.15, LANDS = 0.42, BLOW: [number, number] = [0.95, 1.5];
const HURTS: [number, number] = [11, 21];
const MISSES = 0.2;
const RISES = 1.1;
/** How likely somebody with a mob is to let it out, every second that there is room for it, and how far off its target may be, in metres. */
const LETS_OUT = 0.5, CHARGES: [number, number] = [1.5, 8];
/** After it is over: until the crew gets up, and until everybody goes back to their places. */
const UP_AFTER = 3.5;
export const OVER = 9;

let fights = 0;

export abstract class Fight {
  readonly id = ++fights;
  abstract readonly kind: FightStatus['kind'];
  abstract readonly news: News;
  phase: Phase = 'sighted';
  phaseAt: number;
  result: 'won' | 'lost' | null = null;
  /** Whether everybody knows about the result, and whether the crew is back at its posts. */
  told = false;
  released = false;
  readonly crew: Hand[];
  /** Everybody who has not been up on deck yet. */
  protected reserves: Sailor[];
  private nextUp = 0;
  protected readonly r: Rng;
  readonly total: number;

  constructor(protected host: FightHost, readonly ship: Ship) {
    const { town } = host;
    this.phaseAt = town.time;
    this.r = town.random;
    this.total = ship.crew.length;
    this.crew = ship.crew.filter((s) => s.post >= 0).map((s) => this.enlist(s));
    this.reserves = ship.crew.filter((s) => s.post < 0);
  }

  get time() { return this.host.town.time; }
  get age() { return this.time - this.phaseAt; }
  /** The crew may go back to its posts. */
  get done() { return this.phase === 'over' && this.age >= OVER; }
  /** Nothing of it is left to be seen. */
  abstract get gone(): boolean;
  /** Whether losing costs them the ship. */
  abstract get sinks(): boolean;
  abstract readonly strangers: Stranger[];
  abstract status(): FightStatus;
  /** What the other side does. */
  protected abstract act(dt: number): void;
  /** Where one of the crew should be and what they hit, if they have nothing better to do. */
  protected abstract aim(h: Hand, dt: number): void;

  protected skill(c: Character, s: 'Weapons' | 'Self-defense' | 'Toughness') { return this.host.town.skill(c, s) / MAX_SKILL; }

  private enlist(s: Sailor): Hand {
    const { c } = s, most = HEALTH * (1 + 0.5 * this.skill(c, 'Toughness'));
    // Skill helps, but nobody is useless.
    return { body: s, s, health: most, most, power: powerOf(c.gear.held ?? null) * (1 + 0.35 * this.skill(c, 'Weapons') + 0.35 * this.skill(c, 'Self-defense')), until: 0, lands: 0, target: null, looks: 0, down: false, deeds: 0, pace: between(this.r, 0.9, 1.12), charged: false };
  }

  has(s: Sailor) { return !this.released && !this.done && this.crew.some((h) => h.s === s); }
  deeds(s: Sailor) { return this.crew.find((h) => h.s === s)?.deeds ?? 0; }
  protected get standing() { return this.crew.reduce((n, h) => n + Number(!h.down), 0); }
  protected get star(): number | null {
    let best: Hand | null = null;
    for (const h of this.crew) if (h.deeds > (best?.deeds ?? 0)) best = h;
    return best?.s?.c.id ?? null;
  }

  drop(s: Sailor) {
    const i = this.crew.findIndex((h) => h.s === s);
    if (i >= 0) this.crew.splice(i, 1);
    this.reserves = this.reserves.filter((o) => o !== s);
  }

  protected turn(phase: Phase) {
    this.phase = phase;
    this.phaseAt = this.time;
  }

  protected finish(result: 'won' | 'lost') {
    this.result = result;
    this.turn('over');
    for (const h of this.crew) h.lands = 0;
  }

  step(dt: number) {
    const { time } = this;
    if (this.phase === 'fight') this.sendUp();
    this.act(dt);
    if (this.done) return;
    for (const h of this.crew) {
      const { body } = h;
      if (this.phase === 'over') { this.windDown(h, dt); continue; }
      if (h.lands && time >= h.lands) this.land(h);
      const charge = h.s && landsCharge(h.s.c, time);
      if (charge && this.phase === 'fight') this.pounce(h, h.s!.c.summon!.charge!, charge.harm * between(this.r, 0.7, 1.3));
      if (time < h.until || h.down) continue;
      body.speed = 0;
      this.aim(h, dt);
    }
    if (this.phase === 'fight') this.practise(dt);
    for (const h of this.crew) h.body.health = this.phase === 'fight' && h.body.visible ? Math.ceil((Math.max(0, h.health) / h.most) * 25) / 25 : null;
  }

  private practise(dt: number) {
    const { town } = this.host;
    for (const { s, down } of this.crew) if (s && !down) {
      town.gain(s.c, 'Self-defense', (dt / 60) * 1.5);
      town.gain(s.c, 'Weapons', (dt / 60) * 1.5);
      town.gain(s.c, 'Toughness', dt / 60);
    }
  }

  /** As soon as somebody on deck is out cold, the next one comes up through the hatch. */
  private sendUp() {
    const { onDeck } = HULLS[this.ship.type];
    if (!this.reserves.length || this.standing >= onDeck * 0.9) return;
    // One at a time.
    if (this.time < this.nextUp) return;
    this.nextUp = this.time + RISES;
    const s = this.reserves.shift()!, h = this.enlist(s), hatch = hatchOf(HULLS[this.ship.type]);
    Object.assign(s, hatch, { visible: true, pose: 'leap', yaw: between(this.r, -3, 3) });
    h.until = this.time + RISES * 0.7;
    this.crew.push(h);
  }

  /** Throws an orb at somewhere on deck, if there is a mob in it. */
  protected letOut(h: Hand, to: Vec3, dt: number): boolean {
    const { body, s } = h, dx = to.x - body.x, dz = to.z - body.z, d = Math.hypot(dx, dz);
    if (!s?.c.mobs.length || h.charged || d < CHARGES[0] || d > CHARGES[1] || this.r() > dt * LETS_OUT) return false;
    h.charged = true;
    summonToCharge(s.c, this.time, to);
    Object.assign(body, { yaw: Math.atan2(dx, dz), speed: 0, pose: 'throw' });
    h.until = this.time + THROW_TAKES;
    return true;
  }

  /** A mob gets to where it was sent. Only in a fight with a beast: mobs don't fight people, and pirates are people. */
  protected pounce(_h: Hand, _at: Vec3, _harm: number) {}

  /** Hits with whatever they hold. */
  protected strike(h: Hand, yaw: number) {
    const { time, r } = this;
    h.body.yaw = yaw;
    h.body.speed = 0;
    h.lands = time + LANDS;
    h.until = time + between(r, ...BLOW);
    h.body.pose = 'swing';
    if (r() < 0.72) return;
    // Without a weapon everybody has their own way. Pirates have learned from pirates.
    h.fists ??= h.s ? fistsOf(h.s.c) : PIRATES_WAY();
    const id = nextMove(h.fists, r, true), move = MOVES[id];
    h.body.pose = id;
    h.lands = time + move.lands[0];
    h.until = Math.max(h.until, time + move.takes);
  }

  /** The blow lands. By default on whoever they went for. */
  protected land(h: Hand) {
    const { target } = h;
    h.lands = 0;
    if (!target || target.down || Math.hypot(target.body.x - h.body.x, target.body.z - h.body.z) > REACH + 0.7) return;
    if (this.r() < MISSES) return;
    this.hurt(target, this.harm(h), h);
  }

  protected harm(h: Hand) { return between(this.r, ...HURTS) * h.power; }

  protected hurt(h: Hand, harm: number, by: Hand | null) {
    if (h.down || this.phase !== 'fight') return;
    if (by) by.deeds += Math.min(harm, h.health);
    h.health -= harm;
    if (h.health <= 0) return this.knockOut(h);
    // A heavy blow puts them off their own.
    if (harm > 15 || this.r() < 0.35) {
      h.body.pose = 'hit';
      h.body.speed = 0;
      h.lands = 0;
      h.until = this.time + 0.45;
    }
  }

  protected knockOut(h: Hand) {
    h.down = true;
    h.lands = 0;
    h.body.pose = 'floored';
    h.body.speed = 0;
    if (h.s) callBack(h.s.c, this.time);
  }

  /** Somebody's nearest standing foe. They stick with the one they have for a while. */
  protected choose(h: Hand, foes: readonly Hand[]): Hand | null {
    if (h.target && !h.target.down && h.target.body.visible && this.time < h.looks) return h.target;
    h.looks = this.time + between(this.r, 0.8, 1.6);
    let best: Hand | null = null, near = Infinity;
    for (const f of foes) {
      if (f.down || !f.body.visible || f.until === Infinity) continue;
      const d = Math.hypot(f.body.x - h.body.x, f.body.z - h.body.z) + (f.target === h ? -0.6 : 0);
      if (d < near) [best, near] = [f, d];
    }
    return (h.target = best);
  }

  /** Goes for somebody, and hits them once they are near enough. */
  protected engage(h: Hand, foe: Hand, dt: number, others: readonly Hand[]) {
    const { body } = h, dx = foe.body.x - body.x, dz = foe.body.z - body.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    if (d <= REACH) return this.strike(h, yaw);
    this.go(h, body.x + dx * (1 - REACH * 0.8 / d), body.z + dz * (1 - REACH * 0.8 / d), dt, others);
  }

  /** Runs somewhere on deck, round everybody else. True once they are there. */
  protected go(h: Hand, x: number, z: number, dt: number, others: readonly Hand[]): boolean {
    const { body } = h, dx = x - body.x, dz = z - body.z, d = Math.hypot(dx, dz);
    if (d < 0.12) { body.speed = 0; return true; }
    const speed = Math.min(RUN * h.pace, d / dt);
    let vx = (dx / d) * speed, vz = (dz / d) * speed;
    for (const o of others) {
      if (o === h || o.down || !o.body.visible) continue;
      const ox = body.x - o.body.x, oz = body.z - o.body.z, od = Math.hypot(ox, oz);
      if (od > 0.75 || od < 1e-3) continue;
      const push = (0.75 - od) * 5;
      vx += (ox / od) * push;
      vz += (oz / od) * push;
    }
    body.x += vx * dt;
    body.z += vz * dt;
    keepOnDeck(HULLS[this.ship.type], body as Vec3);
    const yaw = Math.atan2(dx, dz);
    body.yaw += Math.atan2(Math.sin(yaw - body.yaw), Math.cos(yaw - body.yaw)) * Math.min(1, dt * 10);
    body.speed = speed;
    body.pose = 'run';
    return false;
  }

  /** Cheers, or sore heads. Whoever is down gets up again. */
  private windDown(h: Hand, _dt: number) {
    const { body } = h, { age } = this;
    body.speed = 0;
    if (h.down) {
      const at = UP_AFTER + h.pace;
      if (age > at) body.pose = age < at + 1.6 ? 'get-up' : this.result === 'won' ? 'cheer' : 'sob';
    } else body.pose = this.result === 'won' ? 'cheer' : age % 3 < 1.5 ? 'panic' : 'sob';
  }

  /** What they get out of it, apart from their pay: now and then something worth showing off. */
  treasure(crew: Character[]) {
    const { town } = this.host;
    for (const [i, c] of crew.entries()) if (this.r() < (i ? 0.08 : 0.4)) town.find(c, rollLoot(this.r, 12), this.hoard);
  }
  protected abstract readonly hoard: string;

  describe(s: Sailor): string {
    if (s.post < 0 && !s.visible) return `waiting below deck on ${this.ship.name}`;
    const h = this.crew.find((o) => o.s === s);
    if (this.phase === 'sighted') return `getting ready to fight on ${this.ship.name}`;
    if (this.result) return this.result === 'won' ? `celebrating on ${this.ship.name}` : `nursing a sore head on ${this.ship.name}`;
    return h?.down ? `out cold on the deck of ${this.ship.name}` : `${this.fighting} on ${this.ship.name}`;
  }
  /** "fighting off pirates" */
  protected abstract readonly fighting: string;

  urgentKey(): string {
    const { phase, crew, foes, strength, pirates, arms, volleys, hull } = this.status();
    return `${this.id}${phase}${crew.left}/${foes.left}/${Math.round(strength * 40)}/${hull === null ? '' : Math.round(hull * 40)}/${pirates?.leaves}/${pirates?.sunkAt}/${volleys.length}/${arms.map((a) => `${a.act}${a.at}`).join()}`;
  }

  /** Everybody to the rail on this side, with their weapons out. */
  protected toRail(h: Hand, side: number, dt: number) {
    const hull = HULLS[this.ship.type], post = postsOf(this.ship.type)[Math.max(0, h.s!.post)];
    if (h.s!.post === 0) return void (h.body.pose = 'stand');
    const x = side * (hull.half * 0.35 + (h.pace - 0.9) * 2.2);
    if (this.age > 2 + h.pace * 2 && !this.go(h, x, post.z, dt, this.crew)) return;
    h.body.yaw = Math.abs(h.body.x - post.x) < 0.01 ? h.body.yaw : (side * Math.PI) / 2;
    h.body.pose = this.age > 4 ? 'guard' : 'stand';
  }
}
