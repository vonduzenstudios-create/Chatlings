import type { GameBoard } from '../../../shared';
import type { Character } from '../../sim/character';
import { between } from '../../sim/rng';
import { inSquare, onStreet } from '../../sim/world';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { Scramble } from './scramble';
import { chairsFor, hornAt, layoutOf, radiusFor, STAGE, TIMES, type ChairsFacts, type Layout } from './stage';

/**
 * Musical chairs. Everybody floats up from the square to a round stage over the town, and circles rings of chairs
 * for as long as the gramophone plays. When it stops, they scramble (scramble.ts). Whoever has no chair drops
 * through a trapdoor and floats back into town under an umbrella, where they go on with their life.
 */

export type Part = 'rise' | 'set' | 'music' | 'scramble' | 'out';

/** Somebody who is still in, as the game thinks of them. */
export interface Dancer {
  p: Player;
  /** Their place in the circle: how far out, where at the start of the music, and the ring of chairs inside it. */
  r: number; a: number; ring: number;
  /** Where they came from, for walking or floating to where they should be, and when they set out. */
  from: { x: number; y: number; z: number; at: number } | null;
  /** They fell for the false stop, and hold still until then. */
  fooled: number | null;
  /** Got the last chair of this round. */
  lastSeat: boolean;
  /** How often that has happened. */
  closeCalls: number;
  /** What went wrong, or right: "tripped", "sat on Bea's lap". */
  story: string;
}

interface Faller { p: Player; opensAt: number; from: { x: number; z: number }; to: { x: number; z: number }; landing: number }

const PLACE = 'Over the town square';
const TURN = Math.PI * 2;
/** Metres per second round the chairs. In the final they creep. */
const STRUTS = 1.3, CREEPS = 0.95;
const LIFT_TAKES = 3.7;
/** All the music of a whole game, in seconds. With many rounds there is less for each. */
const MUSIC = 78;
const FALLS_AT = 15;
/** Letters that fit on one line of the board. */
const ROOM = 28;
/** They fall this far before the umbrella opens, and then sink this fast. */
const FREE_FALL = 7;
const SINKS = 3.6;
/** Share of people who fall for a false stop, and of those, who sit down. */
const FOOLED = 0.45, SITS_DOWN = 0.3;
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const ordinal = (n: number) => `${n.toLocaleString('en')}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

class MusicalChairs implements Game {
  part: Part = 'rise';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  private dancers: Dancer[] = [];
  private fallers: Faller[] = [];
  /** Everybody who is out, the latest first. */
  private out: { c: Character; story: string }[] = [];
  private plan: number[] = [];
  private round = 0;
  private entered = 0;
  private chairs = 0;
  /** How many people this round began with. */
  private people = 0;
  private layout: Layout;
  private before: ChairsFacts['before'] = null;
  private radius: [number, number];
  private playsFrom: number | null = null;
  private stopsAt: number | null = null;
  private hiccup: [number, number] | null = null;
  private way = 1;
  private scramble: Scramble | null = null;
  private losers: Dancer[] = [];
  private spotsAt = 0;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    const r = radiusFor(players.length);
    this.radius = [r, r];
    this.layout = layoutOf(1, 2);
    for (const p of players) this.add(p);
  }

  get left() { return this.dancers.length; }

  add(p: Player) {
    const { host } = this;
    // Like the seeds of a sunflower, from the middle outwards. There is room for a few more than have come.
    const i = this.entered++, r = Math.min(this.radius[1] - 0.9, (this.radius[1] - 0.8) * Math.sqrt((i + 0.6) / (this.entered + 8)) + (this.entered > 30 ? 0 : 0.4)), a = i * 2.39996;
    const d: Dancer = { p, r, a, ring: 0, from: null, fooled: null, lastSeat: false, closeCalls: 0, story: '' };
    this.dancers.push(d);
    p.place = PLACE;
    p.inTown = false;
    p.held = null;
    p.doing = 'on the way up to the musical chairs';
    const to = this.spotOf(d);
    if (p.task === 'dropping') {
      // They come down from the sky anyway, so they may as well land up here.
      const heading = to.a + Math.PI, { x, z } = to;
      p.meet = { ...p.meet, x, y: STAGE.y, z, heading };
      host.put(p, x, STAGE.y, z, heading);
    } else d.from = { x: p.c.x, y: p.c.y, z: p.c.z, at: host.time + host.random() * 0.8 };
  }

  private spotOf(d: Dancer) { return { x: STAGE.x + Math.sin(d.a) * d.r, z: STAGE.z + Math.cos(d.a) * d.r, a: d.a }; }

  // --- From one part to the next ------------------------------------------

  private go(part: Part) {
    this.part = part;
    this.partAt = this.host.time;
    this.spotsAt = 0;
  }

  /** Old chairs out, new chairs in, and everybody finds a place in the circle. */
  private setUp() {
    const { dancers } = this;
    if (this.round) this.before = { chairs: this.chairs, people: this.people };
    else this.plan = chairsFor(dancers.length);
    this.chairs = this.plan[this.round++];
    this.people = dancers.length;
    this.layout = layoutOf(this.chairs, this.people);
    this.radius = [this.radius[1], this.layout.radius];
    this.playsFrom = this.stopsAt = this.hiccup = null;
    this.way = this.host.random() < 0.5 ? 1 : -1;
    // From the inside out, so that nobody has to cross the whole stage.
    const byDistance = dancers.map((d) => {
      const { c } = d.p, x = c.x - STAGE.x, z = c.z - STAGE.z;
      return { d, r: Math.hypot(x, z), a: Math.atan2(x, z) };
    }).sort((a, b) => a.r - b.r);
    let next = 0;
    for (const file of this.layout.files) {
      const line = byDistance.slice(next, (next += file.people)).sort((a, b) => a.a - b.a);
      // Turn the circle so that everybody is as near to their new place as can be.
      let x = 0, y = 0;
      line.forEach(({ a }, i) => { const off = a - (i / line.length) * TURN; x += Math.cos(off); y += Math.sin(off); });
      const first = Math.atan2(y, x);
      line.forEach(({ d }, i) => Object.assign(d, { r: file.r, a: first + (i / line.length) * TURN, ring: file.ring }));
    }
    const { time } = this.host;
    for (const d of dancers) {
      const { c } = d.p;
      Object.assign(d, { from: { x: c.x, y: STAGE.y, z: c.z, at: time + this.host.random() * 0.25 }, fooled: null, lastSeat: false, story: '' });
      d.p.doing = this.final ? 'one chair away from winning' : `getting ready for round ${this.round}`;
    }
    this.go('set');
  }

  private get final() { return this.chairs === 1; }

  private play() {
    const { random: r, time } = this.host;
    const each = Math.min(11, Math.max(5.2, (MUSIC / this.plan.length) * 0.8));
    const seconds = this.final ? between(r, 9, 13.5) : between(r, each, each + 3.6);
    this.playsFrom = time;
    this.stopsAt = time + seconds;
    // Never in the first round, when people are still learning what the real thing looks like.
    if (this.round > 1 && seconds > 6 && r() < (this.final ? 0.8 : 0.42)) {
      const from = time + between(r, 2.8, seconds - 2.6);
      this.hiccup = [from, from + between(r, 0.5, 0.9)];
      for (const d of this.dancers) if (r() < FOOLED) d.fooled = this.hiccup[1] + between(r, 0.3, 0.9);
    }
    for (const d of this.dancers) {
      d.from = null;
      d.p.doing = this.final ? 'circling the very last chair' : 'circling the chairs';
    }
    this.go('music');
  }

  private stop() {
    this.scramble = new Scramble(this.host, this.layout, this.dancers);
    for (const d of this.dancers) d.p.doing = 'looking for a chair';
    this.go('scramble');
  }

  private settle() {
    const { seated, out } = this.scramble!.result(), { host } = this;
    this.scramble = null;
    this.dancers = seated;
    this.losers = out;
    for (const d of seated) {
      if (d.lastSeat) d.closeCalls++;
      d.p.doing = d.lastSeat ? 'on the last chair, only just' : 'safe on a chair';
      host.gain(d.p.c, 'Luck', 0.2);
    }
    const place = seated.length + 1;
    // The last of them first, so that the best is on top in the end.
    [...out].reverse().forEach((d, i) => {
      const { p } = d, at = place + out.length - 1 - i;
      this.out.unshift({ c: p.c, story: d.story });
      host.gain(p.c, 'Luck', 0.2);
      p.doing = 'left without a chair';
      p.pose = d.story.startsWith('lost') ? 'sob' : 'panic';
      p.speed = 0;
      const { x, z } = p.c;
      this.fallers.push({ p, opensAt: host.time + TIMES.opens + (i / out.length) * Math.min(0.8, out.length * 0.12), from: { x, z }, to: this.landing(), landing: 0 });
      host.tell(lineFor(p.c), [p.c], `came ${ordinal(at)} of ${this.entered.toLocaleString('en')} in musical chairs${d.story ? `, and ${d.story}` : ''}`, { group: 'chairs-out', plural: 'dropped out of musical chairs' });
    });
    this.go('out');
  }

  /** Somewhere open to come down, not in the road. */
  private landing() {
    const { random: r, ground } = this.host;
    for (let i = 0; i < 30; i++) {
      const a = r() * TURN, d = between(r, 8, 15 + Math.min(16, this.entered / 25));
      const x = STAGE.x + Math.sin(a) * d, z = STAGE.z + Math.cos(a) * d;
      if (ground.at(x, z) !== null && !onStreet(x, z)) return { x, z };
    }
    return { x: between(r, -3, 3), z: 18 };
  }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host, age = time - this.partAt;
    this.fall(dt);
    switch (this.part) {
      case 'rise':
        this.rise();
        if (age >= TIMES.rise) this.setUp();
        break;
      case 'set':
        this.takePlaces(dt);
        if (age >= TIMES.set) this.play();
        break;
      case 'music':
        this.circle(dt);
        if (time >= this.stopsAt!) this.stop();
        break;
      case 'scramble':
        this.scramble!.step(dt);
        if (this.scramble!.over) this.settle();
        break;
      case 'out':
        this.sitTight(dt);
        if (this.dancers.length > 1) { if (age >= TIMES.out) this.setUp(); }
        else if (!this.result && age >= TIMES.opens + 1.3) this.finish();
    }
    if (time < this.spotsAt) return;
    this.spotsAt = time + 0.25;
    this.spots = this.findSpots();
  }

  private rise() {
    const { time } = this.host;
    for (const d of this.dancers) {
      const { p, from } = d, { c } = p;
      if (p.task !== 'playing') continue;
      if (!from) { this.waits(d); continue; }
      const t = (time - from.at) / LIFT_TAKES;
      if (t < 0) { p.pose = 'cheer'; continue; }
      const to = this.spotOf(d), across = smooth(t * 1.4), up = smooth(t);
      // Not the pose for beams of light, which would be too bright with so many people so close together.
      p.pose = 'show-off';
      p.speed = 0;
      // Below their place on the stage first, and then up through a trapdoor. The last bit is a little hop.
      c.x = from.x + (to.x - from.x) * across;
      c.z = from.z + (to.z - from.z) * across;
      c.y = from.y + (STAGE.y - from.y) * up + Math.sin(Math.min(1, Math.max(0, t * 5 - 4)) * Math.PI) * 0.7;
      if (t < 1) continue;
      d.from = null;
      c.heading = to.a + Math.PI;
      p.doing = 'waiting for the music';
    }
  }

  private waits({ p }: Dancer) {
    p.doing = 'waiting for the music';
    p.pose = Math.sin(this.host.time * 0.9 + p.c.id * 2.4) > 0.6 ? 'cheer' : 'stand';
  }

  private takePlaces(dt: number) {
    const { time } = this.host;
    for (const d of this.dancers) {
      const { p, from } = d, { c } = p;
      if (!from) { p.pose = 'stand'; p.speed = 0; continue; }
      const to = this.spotOf(d), way = Math.hypot(to.x - from.x, to.z - from.z);
      const t = (time - from.at) / (TIMES.placed - 0.25);
      const x = from.x + (to.x - from.x) * smooth(t), z = from.z + (to.z - from.z) * smooth(t);
      p.speed = t > 0 && t < 1 ? Math.max(0.6, way / TIMES.placed) : 0;
      p.pose = p.speed > 2.4 ? 'run' : p.speed ? 'walk' : 'stand';
      this.face(c, t < 0.85 && way > 0.3 ? Math.atan2(to.x - from.x, to.z - from.z) : d.a + (this.way * Math.PI) / 2, dt * 8);
      [c.x, c.y, c.z] = [x, STAGE.y, z];
      if (t >= 1) d.from = null;
    }
  }

  private circle(dt: number) {
    const { time } = this.host, pace = this.final ? CREEPS : STRUTS, { hiccup } = this;
    for (const d of this.dancers) {
      const { p } = d, { c } = p;
      d.a += (this.way * pace * dt) / d.r;
      const to = this.spotOf(d);
      const caught = hiccup && d.fooled !== null && time > hiccup[0] + 0.1 + (c.id % 5) * 0.03;
      if (caught && time < d.fooled!) {
        // Frozen on the spot, or worse: already on a chair.
        d.from ??= { x: c.x, y: STAGE.y, z: c.z, at: 0 };
        const sits = this.sitsTooSoon(d);
        p.pose = sits ? 'sit' : 'freeze';
        p.speed = 0;
        if (sits) {
          const k = Math.min(1, dt * 14);
          [c.x, c.z] = [c.x + (STAGE.x + sits.x - c.x) * k, c.z + (STAGE.z + sits.z - c.z) * k];
          this.face(c, sits.angle, dt * 16);
          if (!d.story) { d.story = 'fell for it'; p.doing = 'sitting down much too soon'; }
        }
        continue;
      }
      if (caught && d.from) {
        // Back into the circle, which has moved on without them.
        const left = Math.hypot(to.x - c.x, to.z - c.z), step = 3.4 * dt;
        if (left <= step) {
          Object.assign(d, { from: null, fooled: null, story: '' });
          p.doing = 'circling the chairs, a little red in the face';
        } else {
          this.face(c, Math.atan2(to.x - c.x, to.z - c.z), dt * 10);
          c.x += ((to.x - c.x) / left) * step;
          c.z += ((to.z - c.z) / left) * step;
          p.pose = 'run';
          p.speed = 3.4;
          continue;
        }
      }
      
      p.pose = 'strut';
      p.speed = pace;
      [c.x, c.y, c.z] = [to.x, STAGE.y, to.z];
      this.face(c, d.a + (this.way * Math.PI) / 2, dt * 8);
    }
  }

  /** The chair that they sat down on during a false stop, if they did: the one right beside them, one person to a chair. */
  private sitsTooSoon(d: Dancer) {
    const seats = this.layout.seats, x = d.from!.x - STAGE.x, z = d.from!.z - STAGE.z;
    if (d.p.c.id % 10 >= SITS_DOWN * 10 && !(this.final && d === this.dancers[0])) return null;
    const near = seats.find((s) => s.ring === d.ring && Math.hypot(s.x - x, s.z - z) < 2.05);
    const first = near && this.dancers.find((o) => o.from && o.fooled !== null && o.ring === d.ring && o.p.c.id % 10 < SITS_DOWN * 10 && Math.hypot(near.x + STAGE.x - o.from.x, near.z + STAGE.z - o.from.z) < 2.05);
    return near && (!first || first === d) ? near : null;
  }

  private sitTight(dt: number) {
    const { result } = this;
    for (const { p } of this.dancers) {
      if (!result) { p.pose = 'sit'; continue; }
      // The winner jumps up and stands in front of the throne.
      const { c } = p, seat = this.layout.seats[0], k = Math.min(1, dt * 5);
      p.pose = 'cheer';
      c.x += (STAGE.x + seat.x + Math.sin(seat.angle) * 0.95 - c.x) * k;
      c.z += (STAGE.z + seat.z + Math.cos(seat.angle) * 0.95 - c.z) * k;
    }
  }

  /** Down through the trapdoor: a moment on thin air, a short fall, and then the umbrella. */
  private fall(dt: number) {
    const { host } = this, { time } = host;
    for (const f of this.fallers) {
      const { p } = f, { c } = p, t = time - f.opensAt;
      if (t < 0) continue;
      const falls = t - TIMES.hangs;
      if (falls < 0) {
        // Like in a cartoon, they don't fall before they have looked down.
        p.pose = 'panic';
        p.speed = 5;
        continue;
      }
      const drop = Math.min(FREE_FALL, (FALLS_AT * falls * falls) / 2), opened = Math.sqrt((2 * FREE_FALL) / FALLS_AT);
      const ground = 0.1;
      if (falls < opened) c.y = STAGE.y - drop;
      else {
        if (!p.held) {
          p.held = 'umbrella';
          p.pose = 'stand';
          p.speed = 0;
          p.doing = 'floating back into town under an umbrella';
        }
        // The umbrella brakes, and then they glide to where they will land.
        const glide = falls - opened, slow = SINKS + (Math.sqrt(2 * FALLS_AT * FREE_FALL) - SINKS) * Math.exp(-3 * glide);
        c.y = Math.max(ground, c.y - slow * dt);
        const u = smooth((STAGE.y - FREE_FALL - c.y) / (STAGE.y - FREE_FALL - ground));
        const sway = Math.sin(time * 1.7 + c.id) * 0.5 * (1 - u);
        c.x = f.from.x + (f.to.x - f.from.x) * u + sway;
        c.z = f.from.z + (f.to.z - f.from.z) * u;
        this.face(c, Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z) + Math.sin(time * 0.9 + c.id) * 0.5, dt * 2);
      }
      if (c.y > ground) continue;
      host.put(p, f.to.x, host.ground.at(f.to.x, f.to.z) ?? ground, f.to.z);
      p.held = undefined;
      p.place = '';
      host.letGo(p);
      f.landing = time;
    }
    if (this.fallers.some((f) => f.landing)) this.fallers = this.fallers.filter((f) => !f.landing);
  }

  private face(c: Character, to: number, most: number) {
    const d = Math.atan2(Math.sin(to - c.heading), Math.cos(to - c.heading));
    c.heading += Math.max(-most, Math.min(most, d));
  }

  private finish() {
    const [winner] = this.dancers;
    winner.p.doing = 'the last one with a chair';
    const seconds = this.out[0];
    this.result = {
      places: [[winner.p.c], ...this.out.map((o) => [o.c])],
      won: 'won musical chairs',
      note: `Got the last chair${seconds ? `, ahead of ${seconds.c.name}` : ''}`,
    };
  }

  // --- Telling the cameras and the screen ---------------------------------

  private findSpots(): GameSpot[] {
    if (this.part === 'scramble') return this.scramble!.spots();
    const { dancers } = this, name = (d: Dancer) => d.p.c.name;
    if (this.part === 'out') return this.losers.slice(0, 4).map((d) => ({ kind: 'out', subjects: [d.p.c.id], score: 62, caption: `${name(d)} has nowhere to sit` }));
    if (this.part !== 'music' && this.part !== 'set') return [];
    const spots: GameSpot[] = [];
    for (const d of dancers) if (d.story === 'fell for it') spots.push({ kind: 'fooled', subjects: [d.p.c.id], score: 72, caption: `${name(d)} sat down much too soon` });
    const some = [...dancers].sort((a, b) => b.closeCalls - a.closeCalls || Number(!!b.p.c.userId) - Number(!!a.p.c.userId)).slice(0, 24);
    // Nobody walks between them and the camera.
    const outside = Math.max(...this.layout.files.map((f) => f.r));
    for (const d of some) {
      const caption = this.final ? `${name(d)} needs this chair`
        : d.closeCalls > 1 ? `${name(d)} has got the last chair ${d.closeCalls === 2 ? 'twice' : `${d.closeCalls} times`} already`
        : d.closeCalls ? `${name(d)} only just got the last chair in time`
        : `${name(d)} is circling the chairs`;
      spots.push({ kind: 'circle', subjects: [d.p.c.id], score: 30 + Math.min(3, d.closeCalls) * 12 + (d.r === outside ? 14 : 0), caption });
    }
    return spots;
  }

  board(): GameBoard {
    // A name matters more than the one it happened with, when both don't fit.
    const row = ({ c, story }: { c: Character; story: string }) => ({
      name: c.name, player: !!c.userId, text: c.name.length + story.length > ROOM ? story.replace(/ with .*/, '').replace(/on \S+'s lap$/, 'on a lap') : story,
    });
    const n = (count: number) => count.toLocaleString('en');
    const playing = this.round > 0;
    const lucky = this.dancers.filter((d) => d.closeCalls).sort((a, b) => b.closeCalls - a.closeCalls).slice(0, 3)
      .map((d) => ({ c: d.p.c, story: d.closeCalls === 1 ? 'last chair' : `last chair ×${d.closeCalls}` }));
    const winner = this.result && this.dancers[0];
    return {
      name: 'Musical chairs',
      value: winner ? winner.p.c.name : playing ? `${n(this.chairs)} ${this.chairs === 1 ? 'chair' : 'chairs'}` : n(this.dancers.length),
      note: winner ? '' : playing ? `Round ${this.round} of ${this.plan.length}` : 'Get ready',
      until: winner ? 'has won' : playing ? `for ${n(this.people)} players` : 'players',
      blocks: [
        ...(this.out.length ? [{ heading: 'Just out', rows: this.out.slice(0, lucky.length ? 5 : 8).map(row) }] : []),
        ...(lucky.length && !winner ? [{ heading: 'Only just', rows: lucky.map(row) }] : []),
      ],
    };
  }

  facts(): ChairsFacts {
    return {
      round: this.round, chairs: this.chairs, people: this.people, before: this.before, radius: this.radius, playsFrom: this.playsFrom, stopsAt: this.stopsAt, hiccup: this.hiccup,
      final: this.round > 0 && this.final, horn: hornAt(this.radius[1]), free: this.scramble?.free ?? 0, eyeOn: this.scramble?.eyeOn ?? null,
    };
  }
}

// --- Where people gather ----------------------------------------------------

const places = new WeakMap<object, Meeting[]>();

/** Free paving round the monument, the south side first, where the cameras are. */
function placesIn(host: GameHost): Meeting[] {
  let found = places.get(host.world);
  if (found) return found;
  found = [];
  const taken = host.world.spots.square;
  for (let x = -15.5; x <= 15.5; x += 0.95) for (let z = -3; z <= 20.6; z += 0.95) {
    const away = Math.hypot(x - STAGE.x, z - STAGE.z), y = host.ground.at(x, z);
    if (away < 7.4 || y === null || !inSquare(x, z) || taken.some((s) => Math.hypot(s.x - x, s.z - z) < 0.55)) continue;
    // Every other row is shifted, so that they don't stand on a grid.
    const jitter = (n: number) => (Math.abs(Math.sin(x * 12.9 + z * 78.2 + n) * 43758.5) % 1) * 0.36 - 0.18;
    found.push({ x: x + jitter(1), y, z: z + jitter(2), node: -1, heading: Math.atan2(STAGE.x - x, STAGE.z - z) });
  }
  found.sort((a, b) => Math.hypot(a.x, a.z - 17.5) - Math.hypot(b.x, b.z - 17.5));
  places.set(host.world, found);
  return found;
}

export const CHAIRS: GameRules = {
  id: 'chairs',
  fewest: 12,
  home: 'beam',
  meet(i, host) {
    const all = placesIn(host), at = all[i % all.length];
    if (at.node < 0) at.node = host.nodeBy(at.x, at.z);
    return at;
  },
  start: (host, players) => new MusicalChairs(host, players),
};
