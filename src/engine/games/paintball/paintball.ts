import type { GameBoard } from '../../../shared';
import type { Pose } from '../../feed';
import type { Character } from '../../sim/character';
import { between } from '../../sim/rng';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Player } from '../game';
import { baseOf, blocksNear, COVERS, fieldFor, inTheWay, isFree, PARK, TALL, TEAMS, teamsFor, waitingAt, wayFromGate, type Block, type Cover } from './field';

/**
 * Paintball at the Paint Works. If everybody can be shared out evenly over five teams there are five, or else four, three or two.
 * The teams start in a circle round the field, everybody dashes from cover to cover, and one hit puts you out.
 * The last team with somebody left wins. No three.js in here.
 */

// --- Numbers to play with ---------------------------------------------------

/** Seconds that people gather in the middle, at least and at most. Latecomers get in during the first five. */
const GATHER = 5.4, GATHER_MOST = 13;
/** Seconds between one team getting its colour and the next, and the time to look at the last of them. */
const COLOURS = 0.55, COLOURS_REST = 1.6;
/** Seconds to run to the bases, at most, and the countdown once people are there. */
const SPREAD_MOST = 15;
export const READY = 3.4;
/** Seconds of fighting until there would be a single person left. There is a winner before that. */
const lasts = (players: number) => 78 + 24 * Math.log10(players);
/** How the numbers go down: slowly at first, and then quicker. */
const FALLS = 1.8;
/** Metres per second. */
const DASH: [number, number] = [4, 4.7], OFF_FIELD = 2.3;
/** Metres that a paintball reaches with any hope of hitting something, and how fast it goes. */
const RANGE = 30, FAST = 34;
/** How much likelier than usual a shot can be to hit, and the most that skills do to that, at 1000. */
const SURE = 0.8, TILT = 0.1;
/** Smaller teams shoot a little better, by this power of how much smaller they are. */
const UNDERDOG = 0.35;

type Task = 'gather' | 'spread' | 'base' | 'run' | 'duck' | 'aim' | 'hit' | 'leave' | 'out';

interface Fighter {
  p: Player;
  c: Character;
  /** Index into TEAMS, or -1 before the teams are drawn. */
  team: number;
  alive: boolean;
  x: number; z: number;
  vx: number; vz: number;
  task: Task;
  until: number;
  goal: { x: number; z: number };
  /** Where they step out to when they shoot. */
  peek: { x: number; z: number };
  /** The number of their cover, or -1, and which part of it they are behind. */
  cover: number;
  block: Block | null;
  foe: Fighter | null;
  /** How often they will shoot before they duck, and duck before they move. */
  shots: number; ducks: number;
  splats: number;
  firedAt: number;
  outAt: number;
  by: Fighter | null;
  pace: number;
  /** The way they go round things: 1 or -1. */
  side: number;
  stuck: number;
  aim: number; sly: number;
}

interface Ball { from: Fighter; at: Fighter; lands: number }
interface Splat { who: Fighter; by: Fighter; at: number }
interface Team { players: Fighter[]; left: number; outAt: number | null; splats: number }

/** What the cameras, the view and the sound get. */
export interface PaintballFacts {
  /** How far from the middle they play. */
  r: number;
  /** For each team, how many are left. Empty until they are drawn. */
  teams: number[];
  /** Whose shirts have their colour by now. */
  coloured: number;
  /** Game time that the fight begins, once it is known. */
  goAt: number | null;
  /** The latest hits, newest first. */
  splats: { id: number; by: number; at: number }[];
  winner: number | null;
}

export const PAINTBALL: GameRules = {
  id: 'paintball', fewest: 20, home: 'beam',
  meet(i, host) {
    const { x, z } = waitingAt(i);
    return { x, y: 0, z, node: host.world.spots.splatter[0].node, heading: Math.atan2(PARK.x - x, PARK.z - z) };
  },
  bus: 'splatter',
  way: wayFromGate,
  start: (host, players) => new Paintball(host, players),
};

export class Paintball implements Game {
  part = 'land';
  partAt: number;
  result: GameResult | null = null;
  spots: GameSpot[] = [];
  readonly fighters: Fighter[] = [];
  teams: Team[] = [];
  /** How far from the middle they play. */
  r = 0;
  private began: number;
  private goAt: number | null = null;
  private coloured = 0;
  private asked = false;
  private alive: Fighter[] = [];
  private balls: Ball[] = [];
  private splats: Splat[] = [];
  /** Shots per second that could have hit somebody, over the last few seconds. */
  private chances = 0;
  /** How likely an ordinary shot is to hit right now. */
  private deadly = 0;
  private cells = new Map<number, Fighter[]>();
  /** How many people are behind each cover. */
  private crowded = new Map<number, number>();
  private places = new Set<number>();
  private nextLook = 0;
  private winner: number | null = null;
  private titles: { text: string; note: string; who: Fighter; at: number }[] = [];

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = this.began = host.time;
    players.forEach((p) => this.add(p));
  }

  add(p: Player) {
    const { random } = this.host, { x, z } = p.meet;
    p.place = PARK.name;
    p.held = null;
    p.inTown = false;
    p.doing = 'waiting for the teams to be drawn';
    const f: Fighter = {
      p, c: p.c, team: -1, alive: true, x, z, vx: 0, vz: 0, task: 'gather', until: 0, goal: { x, z }, peek: { x, z }, cover: -1, block: null, foe: null, shots: 0, ducks: 0,
      splats: 0, firedAt: -Infinity, outAt: Infinity, by: null, pace: between(random, ...DASH), side: random() < 0.5 ? 1 : -1, stuck: 0,
      aim: this.host.skill(p.c, 'Weapons') / 1000, sly: this.host.skill(p.c, 'Stealth') / 1000,
    };
    this.fighters.push(f);
    this.alive.push(f);
    // Somebody who comes in after the draw makes up for it on the smallest team.
    if (this.teams.length) this.assign(f, this.teams.reduce((a, b, i) => (b.players.length < this.teams[a].players.length ? i : a), 0));
  }

  get left() { return this.alive.length; }

  // --- Teams --------------------------------------------------------------

  /** Five teams, or else four, three or two, whichever is the first that everybody can be shared out evenly over. */
  private draw() {
    const { fighters, host: { random } } = this, n = fighters.length;
    // Not even with a resident to make up the numbers. Then some teams have one more.
    const count = teamsFor(n) ?? (n >= 15 ? 5 : n >= 6 ? 3 : 2);
    this.r = fieldFor(n);
    this.teams = Array.from({ length: count }, () => ({ players: [], left: 0, outAt: null, splats: 0 }));
    // Players first and then residents, so that every team has its share of both.
    const luck = new Map(fighters.map((f) => [f, random() + (f.c.userId ? 0 : 1)]));
    [...fighters].sort((a, b) => luck.get(a)! - luck.get(b)!).forEach((f, i) => this.assign(f, i % count));
  }

  private assign(f: Fighter, team: number) {
    f.team = team;
    const mates = this.teams[team], i = mates.players.push(f) - 1;
    mates.left++;
    const { x, z, angle } = baseOf(team, this.teams.length, this.r);
    // Side by side behind the base, in an arc that leaves room for the neighbours, in as many rows as it takes.
    const wide = Math.max(3, Math.min(22, Math.floor((((Math.PI * 2) / this.teams.length) * this.r * 0.62) / 1.05)));
    // The first row is behind the fort, and any others in front of it.
    const row = Math.floor(i / wide), place = i % wide, along = Math.ceil(place / 2) * (place % 2 ? 1 : -1) * 1.05;
    const turn = angle + along / this.r, out = Math.hypot(x - PARK.x, z - PARK.z) + 1.5 - row * 1.1;
    f.goal = settle(PARK.x + Math.sin(turn) * out, PARK.z + Math.cos(turn) * out);
  }

  /** How they are called: "the Red team". */
  private name(team: number) { return `the ${TEAMS[team].name} team`; }

  // --- From one part to the next ------------------------------------------

  step(dt: number) {
    const { time } = this.host, age = time - this.partAt;
    switch (this.part) {
      case 'land': {
        const here = this.fighters.filter((f) => f.p.task === 'playing').length;
        if (time - this.began < GATHER || (here < this.fighters.length * 0.9 && age < GATHER_MOST)) break;
        // One resident too many or too few can decide between five teams and none at all.
        if (!this.asked && teamsFor(this.fighters.length) === null) {
          this.asked = true;
          if (this.host.recruit?.()) break;
        }
        this.draw();
        this.go('teams');
        break;
      }
      case 'teams':
        this.coloured = Math.min(this.teams.length, 1 + Math.floor(age / COLOURS));
        if (age > this.teams.length * COLOURS + COLOURS_REST) {
          this.go('spread');
          for (const f of this.fighters) if (f.task === 'gather') f.task = 'spread';
        }
        break;
      case 'spread':
        if (age > SPREAD_MOST || this.fighters.filter((f) => f.task === 'base').length > this.fighters.length * 0.95) {
          this.go('ready');
          this.goAt = time + READY;
        }
        break;
      case 'ready':
        if (time >= this.goAt!) this.start();
        break;
    }
    if (this.part === 'fight') this.pace(dt);
    this.sortOut();
    for (const f of this.fighters) if (f.p.task === 'playing') this.move(f, dt);
    this.land();
    for (const f of this.fighters) this.show(f);
    if (time >= this.nextLook) {
      this.nextLook = time + 0.4;
      this.look();
    }
  }

  private go(part: string) {
    this.part = part;
    this.partAt = this.host.time;
  }

  private start() {
    this.go('fight');
    for (const f of this.alive) {
      f.task = 'duck';
      // Not everybody at once.
      f.until = this.host.time + this.host.random() * 0.7;
      f.ducks = 0;
    }
  }

  /** Decides how likely shots are to hit, so that a round takes about as long with twenty people as with a thousand. */
  private pace(dt: number) {
    const n = this.fighters.length, u = (t: number) => n ** (1 - Math.min(1, Math.max(0, t / lasts(n))) ** FALLS);
    const t = this.host.time - this.partAt, wanted = u(t), perSecond = Math.max(u(t) - u(t + 1), t > lasts(n) * 0.9 ? 0.35 : 0);
    const behind = Math.min(3, Math.max(0.3, (this.alive.length / wanted) ** 1.5));
    this.chances *= Math.exp(-dt / 4);
    this.deadly = Math.min(SURE, Math.max(0.02, (perSecond * behind) / Math.max(0.3, this.chances / 4)));
  }

  // --- Moving about -------------------------------------------------------

  private sortOut() {
    this.cells.clear();
    this.crowded.clear();
    for (const f of this.fighters) {
      if (f.p.task !== 'playing') continue;
      const key = cellOf(f.x, f.z), cell = this.cells.get(key);
      if (cell) cell.push(f);
      else this.cells.set(key, [f]);
      if (f.alive && f.cover >= 0) this.crowded.set(f.cover, (this.crowded.get(f.cover) ?? 0) + 1);
    }
  }

  private *near(x: number, z: number, reach: number) {
    const x0 = Math.floor((x - reach) / NEAR), x1 = Math.floor((x + reach) / NEAR), z0 = Math.floor((z - reach) / NEAR), z1 = Math.floor((z + reach) / NEAR);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) yield* this.cells.get(i * 4096 + j) ?? [];
  }

  private move(f: Fighter, dt: number) {
    const { time, random } = this.host;
    switch (f.task) {
      case 'gather': return this.stop(f);
      case 'spread':
        // Once they have a shirt. Whoever was late to arrive has to hurry.
        if (this.walk(f, f.goal, f.pace * 1.18, dt)) f.task = 'base';
        return;
      case 'base':
        this.stop(f);
        return this.turn(f, PARK.x, PARK.z, dt);
      case 'run':
        if (!this.walk(f, f.goal, f.pace, dt) && f.stuck < 1.2 && time < f.until) return;
        f.task = 'duck';
        f.until = time + between(random, 0.35, 1.3);
        f.ducks = 1 + Math.floor(random() * 3);
        return;
      case 'duck': {
        const back = f.cover < 0 || this.walk(f, f.goal, 3, dt);
        if (back) this.stop(f);
        if (f.foe?.alive) this.turn(f, f.foe.x, f.foe.z, dt);
        if (this.winner !== null || this.part !== 'fight' || time < f.until) return;
        if (f.ducks-- > 0 && this.pickFoe(f)) {
          f.task = 'aim';
          f.until = time + between(random, 0.55, 1.15);
          f.shots = 1 + Math.floor(random() * 3);
        } else this.advance(f);
        return;
      }
      case 'aim': {
        if (!f.foe?.alive || this.winner !== null) return this.duck(f);
        const out = this.walk(f, f.peek, 2.6, dt);
        // Something is in between, and they can also sway in front of it without ever counting as stuck.
        if (!out && (f.stuck > 1.2 || time > f.until + 2)) return this.advance(f);
        if (out) this.stop(f);
        this.turn(f, f.foe.x, f.foe.z, dt * 2);
        if (!out || time < f.until) return;
        // Somebody behind something high can't be shot at, and nor can anybody who has run out of reach.
        if (!this.sees(f, f.foe)) return this.duck(f);
        this.shoot(f, f.foe);
        if (--f.shots <= 0) this.duck(f);
        else f.until = time + between(random, 0.4, 0.75);
        return;
      }
      case 'hit':
        this.stop(f);
        if (time < f.until) return;
        f.task = 'leave';
        f.goal = this.placeAtTheEdge(f);
        return;
      case 'leave':
        if (this.walk(f, f.goal, OFF_FIELD, dt) || f.stuck > 8) f.task = 'out';
        return;
      case 'out':
        this.stop(f);
        return this.turn(f, PARK.x, PARK.z, dt);
    }
  }

  private stop(f: Fighter) { f.vx = f.vz = 0; }

  private turn(f: Fighter, x: number, z: number, dt: number) {
    const to = Math.atan2(x - f.x, z - f.z), by = Math.atan2(Math.sin(to - f.c.heading), Math.cos(to - f.c.heading));
    f.c.heading += by * Math.min(1, dt * 7);
  }

  /** Runs towards a point, round whatever stands in between. True once they are there. */
  private walk(f: Fighter, to: { x: number; z: number }, speed: number, dt: number): boolean {
    const dx = to.x - f.x, dz = to.z - f.z, far = Math.hypot(dx, dz);
    if (far < 0.12) return true;
    let wx = dx / far, wz = dz / far;
    // Things ahead push sideways, always to the same side, so that nobody dithers in front of a wall.
    for (const b of blocksNear(f.x + wx * 0.9, f.z + wz * 0.9)) {
      const bx = b.x - f.x, bz = b.z - f.z, d = Math.hypot(bx, bz), ahead = bx * wx + bz * wz;
      if (ahead <= 0 || d > b.r + 1.5 || far < d - b.r) continue;
      const off = wx * bz - wz * bx;
      if (Math.abs(off) > b.r + 0.4) continue;
      const push = 1.5 * (1 - Math.max(0, d - b.r - 0.35) / 1.2);
      wx += (-bz / d) * f.side * push;
      wz += (bx / d) * f.side * push;
    }
    for (const o of this.near(f.x, f.z, 0.7)) {
      if (o === f) continue;
      const ox = f.x - o.x, oz = f.z - o.z, d = Math.hypot(ox, oz);
      if (d > 0.7 || d < 0.001) continue;
      wx += (ox / d) * (0.7 - d) * 1.5;
      wz += (oz / d) * (0.7 - d) * 1.5;
    }
    const long = Math.hypot(wx, wz) || 1, v = Math.min(speed, far / dt), k = Math.min(1, dt * 7);
    f.vx += ((wx / long) * v - f.vx) * k;
    f.vz += ((wz / long) * v - f.vz) * k;
    let x = f.x + f.vx * dt, z = f.z + f.vz * dt;
    for (const b of blocksNear(x, z)) {
      const bx = x - b.x, bz = z - b.z, d = Math.hypot(bx, bz) || 0.01, room = b.r + 0.3;
      if (d < room) [x, z] = [b.x + (bx / d) * room, b.z + (bz / d) * room];
    }
    const came = far - Math.hypot(to.x - x, to.z - z);
    f.stuck = came < speed * dt * 0.25 ? f.stuck + dt : Math.max(0, f.stuck - dt);
    // The other way round, then.
    if (f.stuck > 0.9 && f.stuck - dt <= 0.9) f.side = -f.side;
    [f.vx, f.vz] = [(x - f.x) / dt, (z - f.z) / dt];
    [f.x, f.z] = [x, z];
    if (Math.hypot(f.vx, f.vz) > 0.5) this.turn(f, x + f.vx, z + f.vz, dt * 1.6);
    return far < 0.35;
  }

  private duck(f: Fighter) {
    f.task = 'duck';
    f.until = this.host.time + between(this.host.random, 0.7, 2);
  }

  /** On to the next cover, closer to somebody from another team. */
  private advance(f: Fighter) {
    const { random, time } = this.host;
    const foe = this.closest(f);
    if (!foe) return this.duck(f);
    // As it goes on, everybody ends up nearer to the middle.
    const roam = this.r * Math.max(0.42, 1 - 0.6 * ((time - this.partAt) / lasts(this.fighters.length)));
    const gap = Math.hypot(foe.x - f.x, foe.z - f.z);
    let best: Cover | null = null, score = -Infinity, at = f.goal;
    for (let i = 0; i < COVERS.length; i++) {
      const c = COVERS[i], away = Math.hypot(c.x - f.x, c.z - f.z);
      if (i === f.cover || away > 17 || away < 2) continue;
      const out = Math.hypot(c.x - PARK.x, c.z - PARK.z), close = Math.hypot(c.x - foe.x, c.z - foe.z);
      if (out > this.r) continue;
      const taken = this.crowded.get(i) ?? 0;
      if (taken > c.blocks.length) continue;
      const s = -Math.abs(close - 12) * 0.5 - Math.max(0, out - roam) * 0.7 - away * 0.12 - taken * 1.4 + (gap > 20 ? (gap - close) * 0.5 : 0) + random() * 5;
      if (s > score) [best, score] = [c, s];
    }
    f.cover = best ? COVERS.indexOf(best) : -1;
    if (best) this.behind(f, best, foe);
    else {
      // Nothing to hide behind over there. Straight at them, then.
      const k = Math.min(6, Math.max(0, gap - 9)) / (gap || 1);
      at = settle(f.x + (foe.x - f.x) * k, f.z + (foe.z - f.z) * k);
      f.goal = f.peek = at;
    }
    f.foe = foe;
    f.task = 'run';
    // Nowhere is further away than this.
    f.until = time + 9;
    f.stuck = 0;
  }

  /** Finds a place on the far side of a cover from somebody, and where to step out from there to shoot at them. */
  private behind(f: Fighter, c: Cover, foe: Fighter) {
    const { random } = this.host, block = (f.block = c.blocks[Math.floor(random() * c.blocks.length)]);
    const dx = block.x - foe.x, dz = block.z - foe.z, d = Math.hypot(dx, dz) || 1, room = block.r + 0.42;
    const aside = (random() - 0.5) * 0.9;
    const x = block.x + (dx / d) * room - (dz / d) * aside, z = block.z + (dz / d) * room + (dx / d) * aside;
    f.goal = settle(x, z);
    f.peek = f.goal;
    if (block.h < TALL) return;
    // Round the side of it, whichever is free.
    for (const k of random() < 0.5 ? [1, -1] : [-1, 1]) for (const out of [0.45, 1.6, 2.9]) {
      const px = block.x + (dx / d) * 0.35 - (dz / d) * k * (block.r + out), pz = block.z + (dz / d) * 0.35 + (dx / d) * k * (block.r + out);
      if (!isFree(px, pz, 0.32) || inTheWay(px, pz, foe.x, foe.z, TALL)) continue;
      f.peek = { x: px, z: pz };
      return;
    }
  }

  private closest(f: Fighter): Fighter | null {
    for (const reach of [14, 28]) {
      let best: Fighter | null = null, far = reach;
      for (const o of this.near(f.x, f.z, reach)) {
        if (!o.alive || o.team === f.team) continue;
        const d = Math.hypot(o.x - f.x, o.z - f.z);
        if (d < far) [best, far] = [o, d];
      }
      if (best) return best;
    }
    let best: Fighter | null = null, far = Infinity;
    for (const o of this.alive) {
      if (o.team === f.team) continue;
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d < far) [best, far] = [o, d];
    }
    return best;
  }

  // --- Shooting -----------------------------------------------------------

  private sees(f: Fighter, o: Fighter) {
    return Math.hypot(o.x - f.x, o.z - f.z) < RANGE && !inTheWay(f.peek.x, f.peek.z, o.x, o.z, TALL);
  }

  /** Somebody to shoot at: near, in sight, and better out in the open than behind something. */
  private pickFoe(f: Fighter): boolean {
    const { random } = this.host;
    const some: { o: Fighter; s: number }[] = [];
    for (const o of this.near(f.x, f.z, RANGE)) {
      if (!o.alive || o.team === f.team) continue;
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d < RANGE) some.push({ o, s: d * (o.task === 'duck' ? 1.5 : 1) * (0.7 + random() * 0.6) });
    }
    some.sort((a, b) => a.s - b.s);
    const { peek } = f;
    for (const { o } of some.slice(0, 6)) {
      // Step out as far as it takes to get a clear shot at this one.
      if (inTheWay(f.peek.x, f.peek.z, o.x, o.z, TALL)) {
        const own = COVERS[f.cover];
        if (!own || f.block!.h < TALL) continue;
        this.behind(f, own, o);
        if (inTheWay(f.peek.x, f.peek.z, o.x, o.z, TALL)) { f.peek = peek; continue; }
      }
      f.foe = o;
      return true;
    }
    return false;
  }

  private shoot(f: Fighter, o: Fighter) {
    const { time, random } = this.host, d = Math.hypot(o.x - f.x, o.z - f.z), takes = Math.max(0.12, d / FAST);
    f.firedAt = time;
    const lead = { x: o.x + o.vx * takes, z: o.z + o.vz * takes };
    // Crouching behind something only helps against people on the other side of it.
    const safe = o.task === 'duck' ? inTheWay(f.x, f.z, o.x, o.z, 0.9) : null;
    let hit = false;
    if (!safe) {
      this.chances++;
      const sizes = this.teams.filter((t) => t.left), usual = this.alive.length / sizes.length;
      const help = Math.min(1.5, Math.max(0.7, (usual / this.teams[f.team].left) ** UNDERDOG));
      hit = random() < this.deadly * help * (1.25 - (0.5 * d) / RANGE) * (1 + TILT * f.aim) * (1 - TILT * o.sly);
    }
    if (hit) {
      this.balls.push({ from: f, at: o, lands: time + takes });
      f.p.shot = { missile: 'paint', at: time, lands: time + takes, x: lead.x, y: 0.95, z: lead.z, hits: o.c.id };
      return;
    }
    // Past them on one side or the other, into the ground or whatever is there.
    const wide = safe ? between(random, -0.2, 0.2) : (random() < 0.5 ? 1 : -1) * between(random, 0.55, 1.5), far = d + between(random, 1.5, 7);
    const ex = f.x + ((lead.x - f.x) / d) * far - ((lead.z - f.z) / d) * wide, ez = f.z + ((lead.z - f.z) / d) * far + ((lead.x - f.x) / d) * wide;
    const own = f.cover >= 0 && f.block!.h < TALL ? 1.4 : 0;
    // Over their own cover, but not over the one that the other hides behind.
    const sx = f.x + ((ex - f.x) / far) * own, sz = f.z + ((ez - f.z) / far) * own, wall = inTheWay(sx, sz, ex, ez, 0.9);
    const x = wall ? sx + (ex - sx) * wall.at : ex, z = wall ? sz + (ez - sz) * wall.at : ez;
    f.p.shot = { missile: 'paint', at: time, lands: time + Math.max(0.1, Math.hypot(x - f.x, z - f.z) / FAST), x, y: wall ? between(random, 0.35, wall.block.h - 0.12) : 0, z, hits: null };
  }

  /** Every ball that comes down now. */
  private land() {
    const { time } = this.host;
    if (!this.balls.length) return;
    const now = this.balls.filter((b) => b.lands <= time);
    if (!now.length) return;
    this.balls = this.balls.filter((b) => b.lands > time);
    for (const { from, at } of now) {
      // Two people can hit each other. But once there is a winner, nobody else goes out.
      if (at.alive && this.winner === null) this.splat(at, from);
    }
  }

  private splat(f: Fighter, by: Fighter) {
    const { time } = this.host, team = this.teams[f.team];
    f.alive = false;
    f.outAt = time;
    f.by = by;
    f.task = 'hit';
    f.until = time + 1.3;
    f.cover = -1;
    by.splats++;
    this.teams[by.team].splats++;
    team.left--;
    this.alive = this.alive.filter((o) => o !== f);
    this.splats.unshift({ who: f, by, at: time });
    this.splats.length = Math.min(this.splats.length, 30);
    this.host.tell(lineFor(by.c.userId ? by.c : f.c), [by.c, f.c], 'met on the paintball field, and only one of them is still clean', { group: 'paintball' });
    if (team.left > 0) return;
    team.outAt = time;
    const still = this.teams.flatMap((t, i) => (t.left ? [i] : []));
    if (still.length === 1) return this.finish(still[0]);
    this.titles.push({ who: f, at: time, text: `${TEAMS[f.team].name} is out`, note: still.length === 2 ? `${TEAMS[still[0]].name} against ${TEAMS[still[1]].name}` : `${still.length} teams left` });
  }

  /** A place in the line round the field, close to where they are. */
  private placeAtTheEdge(f: Fighter) {
    const angle = Math.atan2(f.x - PARK.x, f.z - PARK.z), first = this.r + 1.6;
    for (let row = 0; ; row++) {
      const out = first + row * 1.05, many = Math.floor((Math.PI * 2 * out) / 1.15), from = Math.round((angle / (Math.PI * 2)) * many);
      for (let i = 0; i < many / 5; i++) {
        const n = ((from + Math.ceil(i / 2) * (i % 2 ? 1 : -1)) % many + many) % many, a = ((n + (row % 2) * 0.5) / many) * Math.PI * 2, key = row * 4096 + n;
        const x = PARK.x + Math.sin(a) * out, z = PARK.z + Math.cos(a) * out;
        if (this.places.has(key) || !isFree(x, z, 0.3)) continue;
        this.places.add(key);
        return { x, z };
      }
    }
  }

  // --- What there is to see -----------------------------------------------

  /** Puts somebody where they are, in the right pose. */
  private show(f: Fighter) {
    const { p, c } = f;
    if (p.paint?.by !== (f.by?.team ?? null) || !p.paint) {
      if (f.team >= 0 && (this.part !== 'teams' || f.team < this.coloured)) p.paint = { team: f.team, by: f.by?.team ?? null };
    }
    if (p.task !== 'playing') return;
    c.x = f.x;
    c.y = 0;
    c.z = f.z;
    const speed = Math.hypot(f.vx, f.vz);
    p.speed = speed > 0.3 ? speed : 0;
    [p.pose, p.doing] = this.poseOf(f);
  }

  private poseOf(f: Fighter): [Pose, string] {
    const { time } = this.host, runs = f.p.speed > 0, team = f.team < 0 ? '' : `for ${this.name(f.team)}`;
    if (this.winner !== null && f.alive && f.team === this.winner) return [runs ? 'run' : 'cheer', `celebrating ${team}`];
    switch (f.task) {
      case 'gather': return [Math.sin(time * 0.8 + f.c.id * 2.1) > 0.7 ? 'cheer' : 'stand', f.team < 0 ? 'waiting for the teams to be drawn' : `playing ${team}`];
      case 'spread': return ['run', `running to the base of ${this.name(f.team)}`];
      case 'base': return ['aim', `ready to go ${team}`];
      case 'run': return ['run', `dashing to the next cover ${team}`];
      case 'duck': return [f.cover >= 0 || this.part !== 'fight' ? 'hide' : 'aim', `keeping their head down ${team}`];
      case 'aim': return [time - f.firedAt < 0.34 ? 'fire' : 'aim', f.foe ? `taking aim at ${f.foe.c.name}` : `taking aim ${team}`];
      case 'hit': return ['found', `hit by ${f.by!.c.name}`];
      case 'leave': return [runs ? 'hands-up' : 'stand', `out, thanks to ${f.by!.c.name}`];
      case 'out': return [Math.sin(time * 0.5 + f.c.id * 1.7) > (this.winner === null ? 0.55 : -0.2) ? 'cheer' : 'stand', 'watching the rest of the paintball'];
    }
  }

  private look() {
    const { time } = this.host, { alive } = this, spots: GameSpot[] = [];
    const add = (kind: string, subjects: Fighter[], score: number, caption: string, title?: GameSpot['title']) => spots.push({ kind, subjects: subjects.map((f) => f.c.id), score, caption, title });
    if (this.part === 'fight' && this.winner === null) {
      for (const t of this.titles) if (time - t.at < 6) add('splat', [t.who], 95, `${t.who.c.name} was the last one of ${this.name(t.who.team)}`, { text: t.text, note: t.note });
      const teams = this.teams.filter((t) => t.left > 0), few = alive.length <= Math.max(6, teams.length * 2);
      if (alive.length === 2) add('showdown', alive, 97, `${alive[0].c.name} against ${alive[1].c.name}`, { text: 'One against one', note: `${TEAMS[alive[0].team].name} against ${TEAMS[alive[1].team].name}` });
      for (const t of teams) {
        if (t.left > 1 || alive.length === 2) continue;
        const f = t.players.find((o) => o.alive)!;
        add('last', [f], 80, `${f.c.name} is all that is left of ${this.name(f.team)}`);
      }
      const star = alive.reduce((a, b) => (b.splats > a.splats ? b : a));
      if (star.splats > 1) add('star', [star], 48 + Math.min(12, star.splats * 2), `${star.c.name} has splatted ${star.splats} already`);
      let duels = 0, runs = 0;
      for (const f of shuffledFrom(alive, Math.floor(time * 7))) {
        if (f.p.task !== 'playing') continue;
        const more = (few ? 25 : 0) + (f.c.userId ? 6 : 0);
        if (f.task === 'aim' && f.foe?.alive && duels++ < 5) add('duel', f.foe.p.task === 'playing' ? [f, f.foe] : [f], 44 + more + f.splats * 2, `${f.c.name} has ${f.foe.c.name} in their sights`);
        else if (f.task === 'run' && f.p.speed > 2 && runs++ < 3) add('dash', [f], 38 + more, `${f.c.name} makes a dash for it`);
        if (duels > 4 && runs > 2) break;
      }
    }
    for (const { who, by, at } of this.splats.slice(0, 8)) if (time - at < 2.2 && spots.length < 14 && this.winner === null) add('splat', [who], 52 + (who.c.userId ? 8 : 0) + who.splats * 3, `${by.c.name} got ${who.c.name}`);
    this.spots = spots.sort((a, b) => b.score - a.score);
  }

  private finish(team: number) {
    const { host } = this;
    this.winner = team;
    const best = (a: Fighter, b: Fighter) => Number(b.team === team) - Number(a.team === team) || Number(b.alive) - Number(a.alive) || b.splats - a.splats || (a.outAt === b.outAt ? 0 : b.outAt - a.outAt);
    const order = [...this.fighters].sort(best), [star] = order, { left } = this.teams[team];
    this.result = {
      places: [order.filter((f) => f.team === team), ...order.filter((f) => f.team !== team).map((f) => [f])].map((fs) => fs.map((f) => f.c)),
      team: `The ${TEAMS[team].name} team`, won: `won the paintball with ${this.name(team)}`,
      note: `${left} still clean${star.splats ? `. ${star.c.name} got ${star.splats} of the others` : ''}`,
    };
    this.celebrate(star);
    for (const f of this.fighters) {
      host.gain(f.c, 'Weapons', 1 + f.splats * 0.4);
      host.gain(f.c, 'Stealth', f.alive ? 1.5 : 0.75);
    }
  }

  /** The best shot steps out into the open, where everybody can see them, and the rest of the team that is near comes too. */
  private celebrate(star: Fighter) {
    let spot = { x: star.x, z: star.z }, best = -Infinity;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.399963, d = 1.1 * Math.sqrt(i), x = star.x + Math.sin(a) * d, z = star.z + Math.cos(a) * d;
      // Five metres on all sides is plenty.
      const room = Math.min(5, ...COVERS.flatMap((c) => c.blocks.map((b) => Math.hypot(b.x - x, b.z - z) - b.r)));
      if (room - d * 0.5 > best && Math.hypot(x - PARK.x, z - PARK.z) < this.r && !inTheWay(star.x, star.z, x, z, 0)) [spot, best] = [{ x, z }, room - d * 0.5];
    }
    // The others stay behind them, out of the way of the camera.
    const steps = Math.hypot(spot.x - star.x, spot.z - star.z), back = (steps > 0.5 ? Math.atan2(spot.x - star.x, spot.z - star.z) : star.c.heading) + Math.PI;
    let n = 0;
    for (const f of this.alive) {
      if (f !== star && Math.hypot(f.x - spot.x, f.z - spot.z) > 25) continue;
      const a = back + (((n * 0.618034 + 0.5) % 1) - 0.5) * 2.7, d = f === star ? 0 : 1.7 + 0.95 * Math.sqrt(n);
      if (f !== star) n++;
      f.goal = settle(spot.x + Math.sin(a) * d, spot.z + Math.cos(a) * d);
      f.cover = -1;
      f.task = 'run';
      f.until = this.host.time + 15;
    }
  }

  board(): GameBoard {
    const { teams, alive, host: { time } } = this, fighting = this.part === 'fight';
    const row = (f: Fighter) => ({ name: f.c.name, player: f.c.userId !== null });
    const n = this.fighters.length, still = teams.filter((t) => t.left > 0).length;
    const best = [...this.fighters].filter((f) => f.splats > 0).sort((a, b) => b.splats - a.splats || Number(b.alive) - Number(a.alive) || Number(!!b.c.userId) - Number(!!a.c.userId)).slice(0, 4);
    return {
      name: 'Paintball',
      value: fighting ? `${alive.length.toLocaleString('en')} left` : teams.length ? `${teams.length} teams` : n.toLocaleString('en'),
      note: fighting ? (still === 1 ? 'Over' : `${still} teams still in it`) : 'One hit and you are out',
      until: fighting ? '' : teams.length ? `of ${Math.ceil(n / teams.length).toLocaleString('en')}` : 'players',
      blocks: [
        { heading: 'Teams', rows: teams.map((t, i) => ({ i, t })).sort((a, b) => b.t.left - a.t.left || (b.t.outAt ?? 0) - (a.t.outAt ?? 0)).map(({ i, t }) => ({ name: TEAMS[i].name, player: false, text: t.left ? `${t.left.toLocaleString('en')} left` : 'out' })) },
        { heading: 'Best shots', rows: best.map((f) => ({ ...row(f), text: `${f.splats} ${f.splats === 1 ? 'splat' : 'splats'}${f.alive ? '' : ', out'}` })) },
      ].filter((b) => time >= this.began && b.rows.length > 0),
    };
  }

  facts(): PaintballFacts {
    return { r: this.r || fieldFor(this.fighters.length), teams: this.teams.map((t) => t.left), coloured: this.part === 'teams' ? this.coloured : this.teams.length, goAt: this.goAt, splats: this.splats.slice(0, 12).map(({ who, by, at }) => ({ id: who.c.id, by: by.c.id, at })), winner: this.winner };
  }
}

/** Metres to a side of the squares in which people look for each other. */
const NEAR = 6;
const cellOf = (x: number, z: number) => Math.floor(x / NEAR) * 4096 + Math.floor(z / NEAR);

/** The nearest point to this one that nothing stands on. */
function settle(x: number, z: number) {
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, d = i * 0.09, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    if (isFree(px, pz, 0.33)) return { x: px, z: pz };
  }
  return { x, z };
}

/** The same people, beginning somewhere else each time. */
function* shuffledFrom<T>(xs: readonly T[], from: number) { for (let i = 0; i < xs.length; i++) yield xs[(from + i) % xs.length]; }
