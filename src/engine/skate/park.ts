import { PRIORITY, type GameEvent, type Item, type Vec3 } from '../../shared';
import type { Pose } from '../feed';
import type { Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { between, pick, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import { FOAM, LANDS, LIP, PIPES, POOL, round, SPAT } from './pool';
import { newSkater, outOfThePipe, poseFor, roll, skate, slideDown, spread, whereIs, type Pack, type Skater } from './skater';

/**
 * The Deep End on an ordinary day. People wait on the rim until there is room, drop in, and skate until they fall or have had
 * enough. There is only one way out: down the plughole.
 */

/** The most in the pool at a time. The others wait their turn on the rim. */
const MOST = 60;
/** Seconds that somebody skates, and between two people dropping in. */
const SKATES: [number, number] = [38, 75], BETWEEN = 0.7;
/** What it is worth in minutes of work. */
const WORTH = 4;
const PRIZE = 0.1;
/** Metres per second out of the foam. */
const STROLL = 2.2;
/** How often somebody's visit is news, and seconds between two moments for the cameras that no player is in. */
const TALKS = 0.4, RESIDENTS_REST = 200;

/** Someone who has come to skate. While this exists it moves them, except while they wait. */
export interface Visitor {
  c: Character; s: Skater;
  stage: 'wait' | 'drop' | 'skate' | 'fall' | 'pipe' | 'spat' | 'foam' | 'leaving';
  at: number; until: number;
  from: { a: number; r: number };
  speed: number;
  best: string;
}

/** What the park needs from the town. */
export interface Host {
  readonly time: number;
  random: Rng;
  /** Nothing else has their attention. */
  isFree(c: Character): boolean;
  /** An event is about to need the pool, or has it. */
  readonly closed: boolean;
  earn(c: Character, minutes: number): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  moment(who: Character[], caption: string, score: number): void;
  find(c: Character, item: Item): void;
  /** They no longer need their place on the rim. */
  gone(c: Character): void;
  /** They are out of the foam and dry enough to go on. */
  done(c: Character): void;
}

export class Skatepark {
  private visitors: Visitor[] = [];
  private pack: Pack = { a: 2.4, half: 1.6, water: null, bold: 0.6 };
  private nextAt = 0;
  private filmedAt = -RESIDENTS_REST;

  constructor(private host: Host) {}

  join(c: Character) {
    const a = Math.atan2(c.x - POOL.x, c.z - POOL.z);
    c.skating = { c, s: newSkater(this.host.random, a), stage: 'wait', at: this.host.time, until: Infinity, from: { a, r: Math.hypot(c.x - POOL.x, c.z - POOL.z) }, speed: 0, best: '' };
    this.visitors.push(c.skating);
  }

  /** Someone has other plans, or an event has come for them. Whoever is in the pool is set down where they would have come out. */
  leave(c: Character) {
    if (c.skating!.stage !== 'wait') place(c, LANDS);
    this.forget(c.skating!);
  }

  private forget(v: Visitor) {
    v.c.skating = null;
    this.visitors.splice(this.visitors.indexOf(v), 1);
  }

  isBusy(c: Character) { return !!c.skating && c.skating.stage !== 'wait'; }

  step(dt: number) {
    if (!this.visitors.length) return;
    const { host } = this, { time } = host, inside = this.visitors.filter((v) => v.stage === 'skate');
    roll(this.pack, dt);
    this.pack.half = Math.min(Math.PI, 1.2 + inside.length * 0.05);
    spread(inside.map((v) => v.s));
    let room = MOST - this.visitors.filter((v) => v.stage !== 'wait').length;
    for (const v of [...this.visitors]) {
      if (v.stage !== 'wait') this.live(v, dt);
      // Nobody waits for an event to be over that they aren't in.
      else if (host.closed) { if (host.isFree(v.c)) { this.forget(v); host.gone(v.c); host.done(v.c); } }
      else if (room > 0 && time >= this.nextAt && time > v.at + 1.2 && host.isFree(v.c)) {
        room--;
        this.nextAt = time + BETWEEN;
        const { x, z } = v.c, a = Math.atan2(x - POOL.x, z - POOL.z);
        this.go(v, 'drop', 0.4);
        v.from = { a, r: Math.hypot(x - POOL.x, z - POOL.z) };
        host.gone(v.c);
      }
    }
  }

  private go(v: Visitor, stage: Visitor['stage'], seconds: number) { Object.assign(v, { stage, at: this.host.time, until: this.host.time + seconds }); }

  private live(v: Visitor, dt: number) {
    const { host } = this, { time, random } = host, { c, s } = v, age = time - v.at, over = time >= v.until;
    v.speed = 0;
    switch (v.stage) {
      case 'drop': {
        const { a, r } = v.from;
        place(c, round(a, r + (POOL.r - 0.12 - r) * Math.min(1, age / 0.4)));
        c.heading = a + Math.PI;
        if (!over) return;
        Object.assign(s, { a, q: LIP - 0.2, vq: -1.5, va: 3, heading: c.heading });
        this.go(v, 'skate', between(random, ...SKATES));
        return;
      }
      case 'skate': {
        const { trick } = s;
        skate(s, this.pack, random, dt);
        if (s.trick && s.trick !== trick) {
          if (s.flies > 1.1) v.best = s.trick.name;
          this.film(v);
        }
        place(c, whereIs(s));
        c.heading = s.heading;
        // Before an event everybody has to get out, one after another.
        if (host.closed) v.until = Math.min(v.until, time + between(random, 1, 14));
        if (over && s.trick === null) this.go(v, 'fall', Infinity);
        return;
      }
      case 'fall':
        place(c, slideDown(s, age, dt));
        c.heading = s.heading;
        if (s.q < POOL.hole + 0.2) this.go(v, 'pipe', PIPES + between(random, 0, 0.8));
        return;
      case 'pipe':
        c.y = c.baseY -= 9 * dt * Number(age < 0.25);
        if (over) this.go(v, 'spat', SPAT);
        return;
      case 'spat':
        place(c, outOfThePipe(c.id, ((c.id * 0.71) % 1) * 2 - 1, Math.min(1, age / SPAT)));
        c.heading = Math.atan2(FOAM.x - POOL.x, FOAM.z - POOL.z);
        if (over) this.go(v, 'foam', between(random, 0.8, 2));
        return;
      case 'foam': if (over) this.go(v, 'leaving', Infinity); return;
      case 'leaving': {
        const dx = LANDS.x - c.x, dz = LANDS.z - c.z, d = Math.hypot(dx, dz), k = Math.min(1, (STROLL * dt) / (d || 1));
        v.speed = STROLL;
        c.heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 8);
        place(c, { x: c.x + dx * k, y: c.y + (LANDS.y - c.y) * k, z: c.z + dz * k });
        if (d > 0.1) return;
        this.forget(v);
        host.earn(c, WORTH);
        if (random() < PRIZE) host.find(c, rollLoot(random));
        if (c.userId && random() < TALKS) host.emit(PRIORITY.progress, 'skate', [c], v.best ? `landed ${v.best} at the Deep End` : pick(random, TALES));
        host.done(c);
      }
    }
  }

  /** The cameras like people best while they are up in the air. */
  private film({ c, s }: Visitor) {
    const { host } = this, { time } = host;
    if (s.flies < 1.3 || time - this.filmedAt < (c.userId ? 40 : RESIDENTS_REST)) return;
    this.filmedAt = time;
    host.moment([c], `${c.name} tries ${s.trick!.name} at the Deep End`, c.userId ? 52 : 36);
  }

  // --- For whoever shows it ------------------------------------------------

  keyOf(v: Visitor) { return `${v.stage}${v.speed > 0}`; }
  isVisible(v: Visitor) { return v.stage !== 'pipe' || this.host.time - v.at < 0.25; }

  poseOf(v: Visitor): Pose {
    const age = this.host.time - v.at;
    switch (v.stage) {
      case 'wait': return 'stand';
      case 'drop': return 'skate-low';
      case 'skate': return this.host.time > v.until - 0.8 && !v.s.trick ? 'skate-wobble' : poseFor(v.s);
      case 'fall': return age < 0.75 ? 'tumble' : 'slide';
      case 'pipe': case 'spat': return 'tumble';
      case 'foam': return age < 0.5 ? 'hide' : 'cheer';
      case 'leaving': return 'walk';
    }
  }

  /** Reads after "Rook is". */
  describe(v: Visitor): string {
    switch (v.stage) {
      case 'wait': return 'waiting for a turn at the Deep End';
      case 'drop': return 'dropping into the Deep End';
      case 'skate': return v.s.trick ? `trying ${v.s.trick.name} at the Deep End` : 'skating in the Deep End';
      case 'fall': return 'on the way down the plughole';
      case 'pipe': return 'somewhere in the pipes';
      case 'spat': return 'flying out of the overflow';
      case 'foam': return 'up to the neck in foam';
      case 'leaving': return 'on the way out of the foam';
    }
  }
}

const TALES = ['skated a few rounds at the Deep End', 'went down the plughole at the Deep End and came out smiling', 'wore out a set of wheels at the Deep End'];

function place(c: Character, { x, y, z }: Vec3) {
  [c.x, c.y, c.z, c.baseX, c.baseY, c.baseZ, c.offX, c.offZ] = [x, y, z, x, y, z, 0, 0];
}
