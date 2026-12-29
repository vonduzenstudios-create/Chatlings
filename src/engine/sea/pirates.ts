import { noGear, type ItemId } from '../../shared';
import { gunsOf, halfAt, HULLS, type ShipType } from '../../models/ships/hulls';
import { HAIR_COLORS, HAIR_STYLES, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS, withFeatures } from '../../models/people/looks';
import { HEALTH } from '../arena/fighter';
import { powerOf } from '../arena/weapons';
import { between, pick, type Rng } from '../sim/rng';
import { APPROACH, BALL_FLIES, Fight, type FightHost, type FightStatus, type Hand, type News, PIRATE_SHIP, type PirateShip, sideBySide, type Stranger, STRANGERS, type Volley } from './fight';
import type { Ship } from './sailor';
import { postsOf } from './ships';

/** Pirates come alongside, jump over in waves, and are after the packs. */

/** How many there are for every one of the crew, for every pack, and at the very least. */
const PER_HEAD = 1, PER_PACK = 0.3, FEWEST = 2;
/** The most of them on the crew's deck at a time, and to be seen on their own. */
const ABROAD = 26, WAITING = 16;
/** Seconds from the first wave to the last, and between two of a wave. */
const WAVES = 32, APART = 0.35;
const LEAPS = 0.95;
const TOUGH: [number, number] = [0.6, 1];
const CAPTAIN = { health: 2.4, power: 1.7 };
/** After this long, whoever has more people standing has won. */
const MOST = 100;
/** Knocked-out pirates lie there for a moment, and then go overboard. */
const LIES = 1.8, FLIES = 1;

interface Pirate extends Hand {
  p: Stranger;
  part: 'waiting' | 'leaping' | 'fighting' | 'lying' | 'thrown' | 'gone' | 'going';
  since: number;
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
}

export class PirateFight extends Fight {
  readonly kind = 'pirates';
  readonly news: News;
  readonly strangers: Stranger[] = [];
  readonly foes: number;
  protected readonly hoard = "in the pirates' treasure chest";
  protected readonly fighting = 'fighting off pirates';
  readonly sinks = false;
  private pirates: Pirate[] = [];
  private pirateShip: PirateShip;
  /** Those who are still below deck on their own ship. */
  private below: number;
  private beaten = 0;
  private volleys: Volley[] = [];
  private nextLeap = 0;
  private spare: number[] = [];

  constructor(host: FightHost, ship: Ship) {
    super(host, ship);
    const { r } = this, packs = ship.crew.filter((s) => s.c.pack).length;
    this.foes = Math.max(FEWEST, Math.round((1 + this.total * PER_HEAD * (1 + 0.2 * Math.min(1, this.total / 16)) + packs * PER_PACK) * between(r, 0.85, 1.15)));
    const type: ShipType = this.foes > 24 ? 'pirate-galleon' : 'pirate';
    this.pirateShip = { type, side: r() < 0.5 ? 1 : -1, at: this.time, leaves: null, sunkAt: null };
    const captain = `${pick(r, ['Mad', 'Black', 'Soggy', 'Red', 'One-Eyed', 'Salty', 'Grim', 'Barnacle', 'Rotten', 'Tiny'])} ${pick(r, ['Meg', 'Bart', 'Jack', 'Morgan', 'Nan', 'Pete', 'Bess', 'Rufus', 'Polly', 'Finn'])}`;
    this.news = {
      name: `Captain ${captain}`, text: `and ${this.foes - 1} ${this.foes === 2 ? 'pirate' : 'pirates'} are after ${ship.name}`,
      end: { won: `sent Captain ${captain} and the pirates packing`, title: 'Pirates beaten!', over: 'overpowered', took: 'made off with', lost: `to Captain ${captain}` },
    };
    this.below = this.foes;
    for (let i = 0; i < Math.min(this.foes, WAITING); i++) this.muster(i === 0);
    // A few shots across the deck before they come aboard.
    const theirs = gunsOf(type), ours = gunsOf(ship.type), hull = HULLS[ship.type], { side } = this.pirateShip;
    for (let i = 0; i < 6; i++) {
      const z = pick(r, theirs), short = r() < 0.5;
      this.volleys.push({ at: this.time + APPROACH - 6.5 + i * 0.8 + r() * 0.4, pirates: true, z, to: short ? { x: side * (hull.beam / 2 + between(r, 2, 6)), y: 0, z: z + between(r, -4, 4) } : { x: between(r, -1, 1) * hull.half, y: hull.deck, z: Math.max(hull.aft, Math.min(hull.fore, z + between(r, -4, 4))) } });
      if (ours.length) this.volleys.push({ at: this.time + APPROACH - 6 + i * 0.8 + r() * 0.4, pirates: false, z: pick(r, ours), to: { x: side * (sideBySide(ship.type, type) + between(r, -3, 6)), y: r() < 0.5 ? 0.2 : 2.5, z: between(r, -8, 8) } });
    }
    this.volleys.sort((a, b) => a.at - b.at);
  }

  get gone() { return this.phase === 'over' && this.age > (this.pirateShip.sunkAt === null ? 34 : 17); }

  /** One more of them on the deck of their own ship. Whoever has gone overboard makes room for the next. */
  private muster(captain = false) {
    const { r } = this, hull = HULLS[this.pirateShip.type], slot = this.spare.pop() ?? this.strangers.length;
    this.below--;
    const post = postsOf(this.pirateShip.type)[1 + (slot % (hull.onDeck - 1))], held = captain ? 'tide-hook' : pick(r, ARMS);
    const p: Stranger = {
      id: STRANGERS + slot, name: captain ? this.news.name : 'Pirate', aboard: PIRATE_SHIP, appearance: face(r), gear: dress(r, held, captain),
      x: post.x, y: post.y, z: post.z, yaw: (-this.pirateShip.side * Math.PI) / 2, speed: 0, pose: 'stand', visible: true, health: null, shot: null,
    };
    this.strangers[slot] = p;
    const most = HEALTH * (captain ? CAPTAIN.health : between(r, ...TOUGH));
    this.pirates.push({
      p, body: p, s: null, health: most, most, power: captain ? CAPTAIN.power : powerOf(held) * 1.02, until: 0, lands: 0, target: null, looks: 0, down: false, deeds: 0, pace: between(r, 0.9, 1.1), charged: false,
      part: 'waiting', since: this.time, from: p, to: p,
    });
  }

  private get left() { return this.foes - this.beaten; }

  protected act(dt: number) {
    const { time, age } = this;
    if (this.phase === 'sighted') {
      for (const v of this.volleys) if (v.pirates && v.at + BALL_FLIES <= time && v.at + BALL_FLIES > time - dt && v.to.y > 0) for (const h of this.crew) if (Math.hypot(h.body.x - v.to.x, h.body.z - v.to.z) < 1.4) { h.body.pose = 'dodge'; h.until = time + 0.8; }
      if (age >= APPROACH) this.turn('fight');
    }
    if (this.phase === 'fight') {
      const fighting = this.pirates.filter((q) => q.part === 'leaping' || q.part === 'fighting').length;
      const waiting = this.pirates.filter((q) => q.part === 'waiting');
      if (waiting.length && time >= this.nextLeap && fighting < Math.min(ABROAD, Math.max(3, this.standing * 1.5))) {
        // The captain is the last to come over, or nearly.
        const next = waiting.find((q) => q.p.name === 'Pirate') ?? waiting[0];
        this.leap(next);
        this.nextLeap = time + Math.max(APART, WAVES / this.foes) * between(this.r, 0.5, 1.5);
        if (this.below > 0) this.muster();
      }
      if (!this.crew.length && !this.reserves.length) this.finish('lost');
      else if (this.left <= 0) this.beat();
      else if (!this.standing && !this.reserves.length) this.rob();
      else if (age > MOST) this.standing / this.total >= this.left / this.foes ? this.beat() : this.rob();
    }
    for (const q of this.pirates) this.move(q, dt);
    this.pirates = this.pirates.filter((q) => q.part !== 'gone');
  }

  private leap(q: Pirate) {
    const { side, type } = this.pirateShip, theirs = HULLS[type], ours = HULLS[this.ship.type], { r } = this;
    const z = Math.max(ours.aft + 0.8, Math.min(ours.fore - 1.5, between(r, -0.8, 0.8) * Math.min(ours.fore, theirs.fore)));
    q.part = 'leaping';
    q.since = this.time;
    q.from = { x: side * (sideBySide(type, this.ship.type) - theirs.half), y: theirs.deck + theirs.rail, z };
    q.to = { x: side * (halfAt(ours, z) - 0.8), y: ours.deck, z: z + between(r, -0.5, 0.5) };
    Object.assign(q.p, q.from, { aboard: this.ship.id, yaw: (-side * Math.PI) / 2, pose: 'leap', visible: true });
  }

  private move(q: Pirate, dt: number) {
    const { time } = this, { p } = q, age = time - q.since, { side } = this.pirateShip;
    p.health = q.part === 'fighting' && this.phase === 'fight' ? Math.ceil((Math.max(0, q.health) / q.most) * 25) / 25 : null;
    switch (q.part) {
      case 'waiting':
        p.pose = this.result === 'lost' || Math.sin(time * 1.1 + p.id * 2.4) > 0.3 ? 'cheer' : 'guard';
        return;
      case 'leaping': case 'going': case 'thrown': {
        const u = Math.min(1, age / (q.part === 'thrown' ? FLIES : LEAPS)), high = q.part === 'thrown' ? 1.6 : 1.3;
        p.x = q.from.x + (q.to.x - q.from.x) * u;
        p.y = q.from.y + (q.to.y - q.from.y) * u + 4 * high * u * (1 - u);
        p.z = q.from.z + (q.to.z - q.from.z) * u;
        if (u < 1) return;
        if (q.part === 'leaping') {
          q.part = 'fighting';
          p.pose = 'guard';
          return;
        }
        if (q.part === 'going') {
          // Back on their own ship, where they are to be seen as it leaves.
          const { side: s, type } = this.pirateShip;
          Object.assign(p, { aboard: PIRATE_SHIP, x: -s * (HULLS[type].half - 0.7), y: HULLS[type].deck, yaw: (-s * Math.PI) / 2 });
          q.part = 'waiting';
          return;
        }
        this.leave(q);
        return;
      }
      case 'fighting':
        if (this.result === 'won') return;
        if (this.result === 'lost') {
          p.pose = 'cheer';
          p.speed = 0;
          if (age > 0 && this.age > 2.5 + q.pace * 2) this.goHome(q);
          return;
        }
        if (q.lands && time >= q.lands) this.land(q);
        if (time < q.until) return;
        {
          p.speed = 0;
          const foe = this.choose(q, this.crew);
          if (foe) this.engage(q, foe, dt, this.pirates);
          else p.pose = 'guard';
        }
        return;
      case 'lying':
        if (age < LIES) return;
        q.part = 'thrown';
        q.since = time;
        q.from = { x: p.x, y: p.y, z: p.z };
        q.to = { x: (Math.sign(p.x) || -side) * (HULLS[this.ship.type].beam / 2 + 2.2), y: -1.6, z: p.z + between(this.r, -1, 1) };
        // Never into the gap between the ships, where nobody would see it.
        if (Math.sign(q.to.x) === side && this.pirateShip.leaves === null) q.to.x = -q.to.x;
        p.pose = 'tumble';
    }
  }

  private goHome(q: Pirate) {
    const { side, type } = this.pirateShip;
    q.part = 'going';
    q.since = this.time;
    q.from = { x: q.p.x, y: q.p.y, z: q.p.z };
    q.to = { x: side * (sideBySide(type, this.ship.type) - HULLS[type].half + 0.6), y: HULLS[type].deck, z: q.p.z };
    Object.assign(q.p, { pose: 'leap', yaw: (side * Math.PI) / 2, speed: 0 });
  }

  private leave(q: Pirate) {
    q.p.visible = false;
    q.part = 'gone';
    this.spare.push(q.p.id - STRANGERS);
  }

  protected knockOut(h: Hand) {
    super.knockOut(h);
    if (h.s) return;
    const q = h as Pirate;
    q.part = 'lying';
    q.since = this.time;
    this.beaten++;
  }

  protected aim(h: Hand, dt: number) {
    if (this.phase === 'sighted') return this.toRail(h, this.pirateShip.side, dt);
    const foe = this.choose(h, this.pirates.filter((q) => q.part === 'fighting'));
    if (foe) return this.letOut(h, foe.body, dt) ? undefined : this.engage(h, foe, dt, this.crew);
    h.body.pose = 'guard';
    h.body.yaw = (this.pirateShip.side * Math.PI) / 2;
  }

  /** Whoever is nearest by then has a mob at their shins. */
  protected pounce(h: Hand, at: { x: number; z: number }, harm: number) {
    const far = (q: Pirate) => Math.hypot(q.body.x - at.x, q.body.z - at.z);
    const foe = this.pirates.filter((q) => q.part === 'fighting' && !q.down && far(q) < 2.2).sort((a, b) => far(a) - far(b))[0];
    if (foe) this.hurt(foe, harm, h);
  }

  /** The last of them is overboard, or they have had enough. */
  private beat() {
    for (const q of this.pirates) if (q.part === 'fighting' || q.part === 'leaping') { q.part = 'lying'; q.since = this.time - LIES; q.p.pose = 'panic'; }
    // With guns aboard, there may be a parting shot.
    if (gunsOf(this.ship.type).length && this.r() < 0.55) {
      this.pirateShip.sunkAt = this.time + 2.4;
      for (let i = 0; i < 4; i++) this.volleys.push({ at: this.time + 0.8 + i * 0.3, pirates: false, z: pick(this.r, gunsOf(this.ship.type)), to: { x: this.pirateShip.side * sideBySide(this.ship.type, this.pirateShip.type), y: 1.5, z: between(this.r, -7, 7) } });
      this.news.end.won = `sank the ship of ${this.news.name}`;
    } else this.pirateShip.leaves = this.time + 2;
    this.finish('won');
  }

  private rob() {
    this.pirateShip.leaves = this.time + 6.5;
    this.finish('lost');
  }

  status(): FightStatus {
    const health = this.pirates.reduce((n, q) => n + (q.down ? 0 : Math.max(0, q.health) / q.most), 0) + Math.max(0, this.below);
    return {
      id: this.id, kind: this.kind, ship: this.ship.id, name: this.news.name, phase: this.phase, phaseAt: this.phaseAt, result: this.result,
      crew: { left: this.standing + this.reserves.length, total: this.total }, foes: { left: Math.max(0, this.left), total: this.foes },
      strength: this.result === 'won' ? 0 : Math.min(1, health / this.foes), hull: null, packs: this.ship.crew.filter((s) => s.c.pack).length, star: this.star,
      pirates: this.pirateShip, side: this.pirateShip.side, arms: [], volleys: this.volleys.filter((v) => v.at > this.time - 3),
    };
  }
}

const ARMS: ItemId[] = ['iron-sword', 'iron-sword', 'iron-sword', 'wooden-sword', 'spear', 'katana', 'battle-axe', 'frying-pan'];

const face = (r: Rng) => withFeatures({ skin: pick(r, SKIN_COLORS), hair: pick(r, HAIR_STYLES), hairColor: pick(r, HAIR_COLORS), topColor: pick(r, SHIRT_COLORS), legsColor: pick(r, TROUSER_COLORS) });

const dress = (r: Rng, held: ItemId, captain: boolean) => ({
  ...noGear(), held, hat: captain || r() < 0.18 ? 'pirate-hat' as const : r() < 0.7 ? 'bandana' as const : null,
  top: captain || r() < 0.2 ? 'pirate-coat' as const : null, legs: captain || r() < 0.55 ? 'pirate-breeches' as const : null, feet: captain || r() < 0.5 ? 'pirate-boots' as const : null,
});
