import { onRoad, type Ground } from '../brawl/ground';
import { isGone, type Character } from './character';
import { offCoast } from './coast';
import { bridgeAt } from '../bridges/plan';
import { PIER, RAIL_Z, SHORE_Z } from './world';

/**
 * Keeps people from walking through each other. Everyone sticks to the route they are on and only ever steps to
 * the left or right of it, or slows down, so nobody can get lost or stuck, however full the town is.
 *
 * The cost stays in proportion to the number of people: a walker looks ahead five times a second, only at who is
 * within a few steps, and at no more than a handful of them.
 */

/** Seconds between two looks. */
const LOOK_EVERY = 0.2;
/** Looks a second for the whole town together. With more people out walking than this allows, each of them looks less often. */
const MOST_LOOKS = 8000;
/** Seconds ahead that people look. */
const AHEAD = 1.7;
/** Two people closer than this, middle to middle, are touching. */
const TOUCHING = 0.5;
/** The room people try to leave. */
const CLEAR = 0.66;
/** The furthest anybody steps aside. */
const ASIDE = 1.5;
/** Nobody changes course for less than this: brushing past, or somebody still far away. */
const SLIGHT = 0.8;
/** The most people one walker takes into account, out of the first 60 they see. */
const MOST = 8;
/** Nobody dawdles on the railway. */
const TRACK = 3;
/** How far back from it a queue may reach, also round a corner. */
const QUEUE = 20;

/** The railway runs straight from west to east for this many metres either way from the square. */
const IN_TOWN = 84;

const CELL = 2;
/** The grid is laid out again and again over the whole world, 256 metres each time. People that far apart are never close, and there are too few of them to matter. */
const SIDE = 128;

const cell = (v: number) => Math.floor(v / CELL);
const keyOf = (i: number, j: number) => (j & (SIDE - 1)) * SIDE + (i & (SIDE - 1));

const isAsleep = (c: Character) => c.abed && c.phase === 'doing';
const isKnockedOut = (c: Character) => (c.brawl !== null && (c.brawl.task === 'out' || c.brawl.task === 'getting-up')) || c.care?.part === 'patient';

/** How far someone still has to walk to the railway, or infinity if that is not where they are going next. */
function wayToTrack({ route, baseX, baseZ }: Character): number {
  if (Math.abs(baseZ - RAIL_Z) > QUEUE || Math.abs(baseX) > IN_TOWN) return Infinity;
  let x = baseX, z = baseZ, far = 0;
  for (const p of route) {
    if ((z - RAIL_Z) * (p.z - RAIL_Z) < 0) return far + Math.abs(z - RAIL_Z);
    far += Math.hypot(p.x - x, p.z - z);
    if (far > QUEUE) break;
    ({ x, z } = p);
  }
  return Infinity;
}

export class Crowd {
  /** The first person in each cell, and the next one after each person. -1 is nobody. */
  private first = new Int32Array(SIDE * SIDE);
  private next = new Int32Array(1024);
  private sortedAt = -Infinity;
  private lookEvery = LOOK_EVERY;
  /** Who is in the way of the person now looking: how far to the side they will be, and how much they matter. */
  private side = new Float64Array(MOST);
  private weight = new Float64Array(MOST);

  constructor(private characters: readonly Character[], private ground: Ground) {
    this.first.fill(-1);
  }

  /** Notes down who is where. Cheap enough to do it from scratch every time. */
  sort(time: number) {
    if (time < this.sortedAt + LOOK_EVERY && time >= this.sortedAt) return;
    this.sortedAt = time;
    const { characters, first } = this;
    if (this.next.length < characters.length) this.next = new Int32Array(characters.length * 2);
    first.fill(-1);
    let walkers = 0;
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i];
      if (isGone(c)) continue;
      if (c.phase === 'going') walkers++;
      const k = keyOf(cell(c.x), cell(c.z));
      this.next[i] = first[k];
      first[k] = i;
    }
    this.lookEvery = Math.max(LOOK_EVERY, walkers / MOST_LOOKS);
  }

  /** Distance from a point to the nearest person, up to 2 metres. Stops looking once it is no more than `enough`, and in a throng after a handful of people. */
  roomAt(x: number, z: number, enough = 0): number {
    let room = 2, left = 40;
    for (let j = cell(z - CELL); j <= cell(z + CELL); j++) for (let i = cell(x - CELL); i <= cell(x + CELL); i++)
      for (let k = this.first[keyOf(i, j)]; k >= 0 && room > enough && left > 0; k = this.next[k]) {
        const o = this.characters[k];
        left--;
        if (!isGone(o)) room = Math.min(room, Math.hypot(o.x - x, o.z - z));
      }
    return room;
  }

  /** Lets a walker look where they are going, and decide how far aside to step and how fast to go. */
  look(c: Character, time: number) {
    if (time < c.looksAt) return;
    // Spread over time, so that a whole crowd never looks in the same instant.
    c.looksAt = time + this.lookEvery * (0.85 + (c.id % 7) * 0.05);
    c.pace = 1;
    c.queues = false;
    const to = c.route[0];
    if (!to) return;
    const dx = to.x - c.baseX, dz = to.z - c.baseZ, d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const ux = dx / d, uz = dz / d;
    const { characters, next, first, side, weight } = this;
    /** How far to the right of the route they are now. */
    const now = c.offZ * ux - c.offX * uz;
    const onTrack = Math.abs(c.baseZ - RAIL_Z) < TRACK;
    const last = c.route.length === 1;
    c.toTrack = wayToTrack(c);

    let n = 0, left = 60;
    const eyeX = c.x + ux * 1.3, eyeZ = c.z + uz * 1.3;
    for (let j = cell(eyeZ - CELL); j <= cell(eyeZ + CELL); j++) for (let i = cell(eyeX - CELL); i <= cell(eyeX + CELL); i++) {
      for (let k = first[keyOf(i, j)]; k >= 0 && n < MOST && left > 0; k = next[k]) {
        left--;
        if (k === c.id) continue;
        const o = characters[k];
        if (isGone(o)) continue;
        let rx = o.x - c.x, rz = o.z - c.z, size = CLEAR;
        if (isAsleep(o)) size = 1.15;
        else if (isKnockedOut(o)) {
          // Their feet are where they stood, and the rest of them is behind that.
          rx -= Math.sin(o.heading) * 0.75;
          rz -= Math.cos(o.heading) * 0.75;
          size = 1.15;
        }
        const along = rx * ux + rz * uz;
        if (along < -0.35 || along > 4.5 || (last && along > d + 0.3)) continue;
        const speed = o.brawl ? o.brawl.speed : o.care ? o.care.speed : o.game ? o.game.speed : o.run ? o.run.speed : o.moving ? o.walkSpeed * o.pace * o.hurry : 0;
        const hx = Math.sin(o.heading) * speed, hz = Math.cos(o.heading) * speed;
        const theirs = hx * ux + hz * uz, closing = c.walkSpeed * c.hurry - theirs;
        let until = 0;
        if (along > size) {
          if (closing < 0.05) {
                        continue;
          }
          until = (along - size) / closing;
          if (until > AHEAD) continue;
        }
        const across = rz * ux - rx * uz;
        let then = across + (hz * ux - hx * uz) * until;
        if (Math.abs(then) > ASIDE + size) continue;
        // Right on top of each other: one goes left and the other goes right.
        if (Math.abs(across) < 0.08 && Math.abs(along) < 0.3) then = o.id < c.id ? -0.1 : 0.1;
        // Walking the same way. When there is no getting past, stay behind.
        const touching = Math.abs(across) < TOUCHING;
        if (touching && along > 0 && along < 1.15 && !onTrack) {
          // They only ever wait for someone nearer to the railway than themselves, so nobody can end up waiting for each other.
          // Nor for someone who was in the queue until a fight broke out, and may lie there for minutes.
          if (o.queues && !o.brawl && o.toTrack < c.toTrack) c.queues = true;
          else if (theirs > 0.3) c.pace = Math.min(c.pace, Math.max(0.5, (theirs / (c.walkSpeed * c.hurry)) * (along < 0.7 ? 0.8 : 1)));
        }
        // Someone lying down takes up more room than someone standing.
        side[n] = now + then + (size - CLEAR) * Math.sign(-then);
        weight[n++] = 1 - (0.8 * until) / AHEAD;
      }
    }

    const most = last ? Math.min(ASIDE, Math.max(0, d - 0.4) * 0.7) : ASIDE;
    // Nobody in the way here: carry on, and drift back to their own lane without any hurry.
    if (Math.abs(c.aside) <= most && this.overlap(c.aside, n) < SLIGHT) { c.aside *= 0.94; return; }
    let best = 0, least = this.trouble(0, n, now);
    if (least > 0.02) {
      const hereX = c.baseX + ux * 0.9, hereZ = c.baseZ + uz * 0.9;
      const inRoad = onRoad(hereX, hereZ);
      const level = this.ground.at(hereX, hereZ);
      for (let k = -1; k < n * 2; k++) {
        const s = k < 0 ? now : side[k >> 1] + (k & 1 ? CLEAR : -CLEAR) * 1.02;
        if (Math.abs(s) > most) continue;
        let cost = this.trouble(s, n, now);
        if (cost >= least) continue;
        const x = hereX - uz * s, z = hereZ + ux * s;
        // Stepping off the pavement for a moment is a last resort.
        if (!inRoad && onRoad(x, z)) cost += 1.2;
        if (cost >= least || !this.canStand(x, z, level)) continue;
        [best, least] = [s, cost];
      }
    }
    c.aside = best;
  }

  /** How bad it is to walk this far to the right of the route. */
  private trouble(s: number, n: number, now: number): number {
    // Everybody would rather pass on the right, which settles who goes where when two people meet head-on.
    return this.overlap(s, n) + Math.abs(s) * 0.25 + Math.abs(s - now) * 0.15 + (s < 0 ? 0.04 : 0);
  }

  /** How much they would get in other people's way there. */
  private overlap(s: number, n: number): number {
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const gap = Math.abs(s - this.side[i]);
      if (gap < CLEAR) sum += (this.weight[i] * 4 * (CLEAR - gap)) / CLEAR;
    }
    return sum;
  }

  private canStand(x: number, z: number, level: number | null): boolean {
    // The boards over the railway. The people who work out where fights fit don't count that as ground.
    if (Math.abs(z - RAIL_Z) < 2.7 && Math.abs(x) < IN_TOWN) return Math.abs(x) < 4 || Math.abs(x - 24) < 4;
    // Between the railings of a bridge, also far from the town.
    const over = bridgeAt(x, z, 1);
    if (over) return Math.abs(over.side) < over.bridge.half - 0.35;
    // Nor do they count the shallows, where the anglers wade.
    if (z > SHORE_Z + 1.5 && offCoast(x, z) > 1.5 && Math.abs(x - PIER.x) > PIER.halfWidth + 0.5) return offCoast(x, z) < 6;
    const y = this.ground.at(x, z);
    return y !== null && (level === null || Math.abs(y - level) < 0.3);
  }
}
