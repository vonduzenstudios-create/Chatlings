import { halfAt, HULLS } from '../../models/ships/hulls';
import { between, pick } from '../sim/rng';
import { type ArmStatus, armTip, RISING, TAKES } from './arms';
import { callBack } from '../taming/summons';
import { Fight, type FightHost, type FightStatus, type Hand, type News, type Stranger } from './fight';
import type { Ship } from './sailor';

/** The kraken: its arms come up on both sides, and unless the crew beats all of them back in time, it takes the ship down. */

/** Harm that the crew can do in a second for each of them on deck, and how many seconds of it the arms can take. */
const HARM = 9.5, LASTS = 38;
/** The part of that which is there whoever is aboard, so that a large crew has it easier. */
const ANYWAY = 5;
/** Seconds that the ship holds out against all of the arms. */
const HOLDS = 64;
const SLAMS: [number, number] = [20, 38];
/** Seconds between two things that an arm does, how long it lies on deck, and how long it plays with somebody. */
const RESTS: [number, number] = [3.5, 8], LIES = 1.5, SHAKES = 2.2;
/** Out of an arm and into the water, and back to the ship. */
const FALLS = 1.1, SWIMS = 4.2, CLIMBS = 0.9;

interface Arm extends ArmStatus { left: number; most: number; next: number; caught: Hand | null; hitAt: number }
/** Somebody an arm has got hold of. */
interface Flight { h: Hand; arm: Arm; part: 'caught' | 'falling' | 'swimming' | 'climbing'; since: number; from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number } }

export class KrakenFight extends Fight {
  readonly kind = 'kraken';
  readonly news: News;
  readonly strangers: Stranger[] = [];
  readonly sinks = true;
  protected readonly hoard = 'on one of the arms of the kraken';
  protected readonly fighting = 'fighting the kraken';
  private arms: Arm[] = [];
  private hull = 1;
  /** The side the head comes up on. */
  private side: 1 | -1;
  private flights: Flight[] = [];

  constructor(host: FightHost, ship: Ship) {
    super(host, ship);
    const { r } = this, hull = HULLS[ship.type], n = Math.max(3, Math.min(8, Math.round(2 + this.total / 4), Math.floor((hull.fore - hull.aft) / 2.6) * 2));
    this.side = r() < 0.5 ? 1 : -1;
    this.news = {
      name: 'A kraken', text: `has ${ship.name} in its arms`,
      end: { won: 'beat back the kraken', title: 'The kraken is beaten!', over: 'dragged down', took: 'swallowed', lost: 'to a kraken' },
    };
    const most = (HARM * LASTS * (ANYWAY + 0.75 * this.total ** 1.03)) / n;
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 2), rows = Math.ceil(n / 2), z = hull.aft + 1.4 + ((row + 0.5) / rows) * (hull.fore - hull.aft - 2.6);
      const side = (i % 2 ? -this.side : this.side) as 1 | -1;
      this.arms.push({ id: i, side, z: z + (i % 2 ? 0.5 : -0.5), health: 1, act: 'rise', was: 'rise', at: this.time + 3 + i * 0.7 + r() * 0.5, to: { x: 0, z }, left: most, most, next: this.time + RISING + between(r, 1, 6), caught: null, hitAt: 0 });
    }
  }

  get gone() { return this.phase === 'over' && this.age > 14; }

  private do(arm: Arm, act: Arm['act']) {
    arm.was = arm.act === 'rise' ? 'sway' : arm.act;
    arm.act = act;
    arm.at = this.time;
  }

  private get alive() { return this.arms.filter((a) => a.act !== 'sink'); }

  protected act(dt: number) {
    const { time, r } = this;
    if (this.phase === 'sighted' && this.age >= RISING) this.turn('fight');
    if (this.phase === 'fight') {
      const alive = this.alive;
      for (const arm of alive) this.play(arm);
      this.hull -= (dt / HOLDS) * (alive.length ? 0.35 + (0.65 * alive.length) / this.arms.length : 0);
      if (!alive.length) this.beaten();
      else if (this.hull <= 0 || (!this.standing && !this.reserves.length)) {
        this.hull = 0;
        for (const { h } of this.flights) { h.until = time; h.s!.heldBy = null; }
        this.flights = [];
        for (const arm of alive) { arm.caught = null; arm.to = { x: 0, z: arm.z }; this.do(arm, 'slam'); }
        this.finish('lost');
      }
    }
    if (this.phase === 'over' && this.result === 'lost') for (const arm of this.alive) if (this.age > 5 + arm.id * 0.4) this.do(arm, 'sink');
    for (const f of this.flights) this.carry(f);
    this.flights = this.flights.filter((f) => this.crew.includes(f.h) && f.since !== Infinity);
    void r;
  }

  private beaten() {
    for (const f of this.flights) if (f.part === 'caught') this.toss(f);
    this.finish('won');
  }

  /** One thing after another. */
  private play(arm: Arm) {
    const { time, r } = this, age = time - arm.at, hull = HULLS[this.ship.type];
    switch (arm.act) {
      case 'rise': if (age > TAKES.rise) this.do(arm, 'sway'); return;
      case 'sway': {
        if (time < arm.next) return;
        const near = this.crew.filter((h) => !h.down && h.until < Infinity && h.s?.post !== 0 && Math.abs(h.body.z - arm.z) < 3.5);
        // Not everybody is worth the trouble, but it likes to play with its food.
        if (near.length && r() < 0.34 && !this.flights.some((f) => f.part === 'caught')) {
          const h = pick(r, near);
          arm.caught = h;
          arm.to = { x: h.body.x, z: h.body.z };
          this.do(arm, 'reach');
          return;
        }
        const at = near.length ? pick(r, near).body.z : arm.z;
        arm.to = { x: 0, z: Math.max(hull.aft + 0.6, Math.min(hull.fore - 0.6, at)) };
        this.do(arm, 'raise');
        return;
      }
      case 'raise': if (age > TAKES.raise + 0.25) this.do(arm, 'slam'); return;
      case 'slam':
        if (arm.hitAt !== arm.at && age >= TAKES.slam) {
          arm.hitAt = arm.at;
          for (const h of this.crew) {
            if (h.down || h.until === Infinity) continue;
            // Along the line it comes down on.
            const u = Math.max(0, Math.min(1, (halfAt(hull, arm.z) - arm.side * h.body.x) / (1.6 * hull.half)));
            if (Math.abs(h.body.z - (arm.z + (arm.to.z - arm.z) * (0.4 + 0.6 * u))) > 0.95) continue;
            if (r() < 0.45) { h.body.pose = 'dodge'; h.lands = 0; h.until = time + 0.8; }
            else this.hurt(h, between(r, ...SLAMS), null);
          }
        }
        if (age > TAKES.slam + LIES) this.rest(arm);
        return;
      case 'reach': {
        const h = arm.caught;
        if (!h || h.down || !this.crew.includes(h)) { arm.caught = null; return this.rest(arm); }
        if (age < TAKES.reach) return;
        if (Math.hypot(h.body.x - arm.to.x, h.body.z - arm.to.z) > 1.6) { arm.caught = null; return this.rest(arm); }
        h.until = Infinity;
        h.lands = 0;
        if (h.s) callBack(h.s.c, time);
        this.flights.push({ h, arm, part: 'caught', since: time, from: { ...h.body }, to: { ...h.body } });
        this.do(arm, 'lift');
        return;
      }
      case 'lift': {
        if (age < TAKES.lift + SHAKES) return;
        this.do(arm, 'toss');
        const f = this.flights.find((o) => o.arm === arm && o.part === 'caught');
        if (f) this.toss(f);
        return;
      }
      case 'toss': if (age > TAKES.toss + 0.5) this.rest(arm);
    }
  }

  private rest(arm: Arm) {
    this.do(arm, 'sway');
    arm.next = this.time + between(this.r, ...RESTS);
  }

  private toss(f: Flight) {
    const { x, y, z } = f.h.body;
    f.arm.caught = null;
    Object.assign(f, { part: 'falling', since: this.time, from: { x, y, z }, to: { x: f.arm.side * (HULLS[this.ship.type].beam / 2 + between(this.r, 5, 8)), y: 0, z: z + between(this.r, -4, 4) } });
  }

  /** Whoever was grabbed: up in the air, into the water, and back on board, wet and angry. */
  private carry(f: Flight) {
    const { h, arm } = f, { body } = h, age = this.time - f.since, hull = HULLS[this.ship.type];
    body.visible = true;
    h.s!.heldBy = f.part === 'caught' ? arm.id : null;
    const go = (u: number, high = 0) => {
      body.x = f.from.x + (f.to.x - f.from.x) * u;
      body.y = f.from.y + (f.to.y - f.from.y) * u + 4 * high * u * (1 - u);
      body.z = f.from.z + (f.to.z - f.from.z) * u;
    };
    const next = (part: Flight['part'], to: Flight['to']) => Object.assign(f, { part, since: this.time, from: { x: body.x, y: body.y, z: body.z }, to });
    switch (f.part) {
      case 'caught': {
        const tip = armTip(arm, this.ship.type, this.time);
        Object.assign(body, { x: tip.x, y: tip.y - 1, z: tip.z, pose: 'panic', speed: 0, yaw: Math.sin(this.time * 3) });
        return;
      }
      case 'falling':
        body.pose = 'tumble';
        go(Math.min(1, age / FALLS), 1.5);
        if (age < FALLS) return;
        next('swimming', { x: arm.side * (hull.beam / 2 + 0.6), y: 0, z: Math.max(hull.aft, Math.min(hull.fore * 0.7, body.z)) });
        return;
      case 'swimming':
        body.pose = 'swim';
        body.speed = 1.6;
        body.yaw = Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z);
        go(Math.min(1, age / SWIMS));
        if (age < SWIMS) return;
        next('climbing', { x: arm.side * (hull.half - 0.8), y: hull.deck, z: body.z });
        return;
      case 'climbing':
        body.pose = 'leap';
        body.speed = 0;
        go(Math.min(1, age / CLIMBS), 1.4);
        if (age < CLIMBS) return;
        f.since = Infinity;
        h.until = this.time;
        h.health = Math.max(12, h.health - between(this.r, 10, 25));
        body.pose = 'guard';
    }
  }

  protected aim(h: Hand, dt: number) {
    if (this.phase === 'sighted') return this.toRail(h, this.side, dt);
    const alive = this.alive;
    if (!alive.length) return;
    // To the nearest arm, or where there are the fewest of them.
    if (this.time >= h.looks || !alive.some((a) => a.id === this.choice.get(h))) {
      const busy = (a: Arm) => this.crew.reduce((n, o) => n + Number(o !== h && !o.down && this.choice.get(o) === a.id), 0);
      const most = Math.ceil(this.standing / alive.length) + 1;
      const best = alive.map((a) => ({ a, d: Math.abs(a.z - h.body.z) + Math.abs(a.side * 2 - h.body.x) * 0.5 + (busy(a) >= most ? 12 : 0) })).reduce((p, q) => (q.d < p.d ? q : p)).a;
      this.choice.set(h, best.id);
      h.looks = this.time + between(this.r, 2, 4);
    }
    const arm = alive.find((a) => a.id === this.choice.get(h))!, hull = HULLS[this.ship.type];
    if (arm.act === 'rise') return void (h.body.pose = 'guard');
    const x = arm.side * (halfAt(hull, arm.z) - 0.55), dx = x - h.body.x, dz = arm.z - h.body.z;
    if (this.letOut(h, { x, y: hull.deck, z: arm.z }, dt)) return;
    // Several of them have room round each.
    if (Math.abs(dx) < 1.5 && Math.abs(dz) < 1.6) return this.strike(h, Math.atan2(arm.side * (hull.beam / 2 + 1) - h.body.x, dz));
    this.go(h, x, arm.z, dt, this.crew);
  }
  private choice = new Map<Hand, number>();

  protected land(h: Hand) {
    h.lands = 0;
    const arm = this.arms[this.choice.get(h) ?? -1];
    if (arm) this.wound(arm, this.harm(h) * (arm.act === 'slam' ? 1.5 : 1), h);
  }

  /** A mob bites the arm that is nearest. */
  protected pounce(h: Hand, at: { z: number; x: number }, harm: number) {
    const near = this.alive.filter((a) => a.side * at.x > 0).sort((a, b) => Math.abs(a.z - at.z) - Math.abs(b.z - at.z))[0];
    if (near) this.wound(near, harm, h);
  }

  private wound(arm: Arm, harm: number, h: Hand) {
    if (arm.act === 'sink' || this.phase !== 'fight') return;
    h.deeds += Math.min(harm, arm.left);
    arm.left -= harm;
    arm.health = Math.max(0, arm.left / arm.most);
    if (arm.left > 0) return;
    const f = this.flights.find((o) => o.arm === arm && o.part === 'caught');
    if (f) this.toss(f);
    this.do(arm, 'sink');
  }

  status(): FightStatus {
    const alive = this.alive;
    return {
      id: this.id, kind: this.kind, ship: this.ship.id, name: 'The kraken', phase: this.phase, phaseAt: this.phaseAt, result: this.result,
      crew: { left: this.standing + this.reserves.length, total: this.total }, foes: { left: alive.length, total: this.arms.length },
      strength: this.arms.reduce((n, a) => n + Math.max(0, a.left), 0) / this.arms.reduce((n, a) => n + a.most, 0), hull: Math.max(0, this.hull),
      packs: this.ship.crew.filter((s) => s.c.pack).length, star: this.star, pirates: null, volleys: [], side: this.side,
      arms: this.arms.map(({ id, side, z, health, act, was, at, to }) => ({ id, side, z, health: Math.round(health * 100) / 100, act, was, at, to })),
    };
  }
}
