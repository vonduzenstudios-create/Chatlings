import { PLACE_NAMES, type GameBoard } from '../../../shared';
import type { Character } from '../../sim/character';
import { PLOTS } from '../../sim/plots';
import { between } from '../../sim/rng';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { Scramble } from './scramble';
import { below, chairsFor, deckAt, labelFor, layoutOf, radiusFor, STAGE, TIMES, type ChairsFacts, type Layout } from './stage';
import { CASE, inHorn, LABEL, LYING, RECORD, STALLS, STEPS_END, wayTo, type Stall } from './venue';

/**
 * Musical chairs, on the record of the Grand Gramophone. People circle rings of chairs for as long as it plays. When it stops,
 * they scramble (scramble.ts). Whoever has no chair drops through a trapdoor into the works, is blown out of the horn, and floats
 * down to a seat in the stalls under an umbrella, where they watch the rest until the bus goes home.
 */

export type Part = 'rise' | 'set' | 'music' | 'scramble' | 'out';

/** Somebody who is still in, as the game thinks of them. */
export interface Dancer {
  p: Player;
  /** Their place in the circle: how far out, where at the start of the music, and the ring of chairs inside it. */
  r: number; a: number; ring: number;
  /** Where they came from, for walking or floating to where they should be, and when they set out. */
  from: { x: number; y: number; z: number; at: number } | null;
  /** On the stage at last. */
  up?: boolean;
  /** Too late for the lift. */
  late?: boolean;
  /** They fell for the false stop, and hold still until then. */
  fooled: number | null;
  /** Got the last chair of this round. */
  lastSeat: boolean;
  /** How often that has happened. */
  closeCalls: number;
  /** What went wrong, or right: "tripped", "sat on Bea's lap". */
  story: string;
}

interface Faller { p: Player; opensAt: number; to: Stall; /** Seconds in the air, and how far to the side of the horn's middle. */ flies: number; aside: number; landed: boolean }

const PLACE = PLACE_NAMES.green;
const TURN = Math.PI * 2;
/** Metres per second round the chairs. In the final they creep. */
const STRUTS = 1.3, CREEPS = 0.95;
/** Seconds that the umbrella takes to carry a latecomer from the bus up to the stage. */
const LIFT_TAKES = 4.6;
/** All the music of a whole game, in seconds. With many rounds there is less for each. */
const MUSIC = 78;
const FALLS_AT = 15;
/** Letters that fit on one line of the board. */
const ROOM = 28;
/** They come out of the horn this deep inside it, and rise this much before they sink. */
const DEEP = 7, RISES = 6;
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
  /** How many had come when it began. */
  private expected = 0;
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
  /** Out of the game and in the stalls. */
  private watching: { p: Player; to: Stall; up: number }[] = [];
  /** How many seats have been given away. */
  private seated = 0;
  private spotsAt = 0;

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    const r = radiusFor(players.length);
    this.radius = [r, r];
    this.layout = layoutOf(1, 2);
    this.expected = players.length;
    for (const p of players) this.add(p);
  }

  get left() { return Math.max(1, this.dancers.length); }

  add(p: Player) {
    const { host } = this;
    // Like the seeds of a sunflower, from the middle outwards. There is room for a few more than have come.
    const i = this.entered++, all = Math.max(this.entered, this.expected), r = Math.min(this.radius[1] - 0.9, (this.radius[1] - 0.8) * Math.sqrt((i + 0.6) / (all + 8)) + (all > 30 ? 0 : 0.4)), a = i * 2.39996;
    const d: Dancer = { p, r, a, ring: 0, from: null, fooled: null, lastSeat: false, closeCalls: 0, story: '' };
    this.dancers.push(d);
    p.place = PLACE;
    p.inTown = false;
    p.held = null;
    p.doing = 'getting on the stage for musical chairs';
    // Whoever is late runs no further than the foot of the steps, and goes up from there.
    if (p.task === 'dropping') p.meet = { ...p.meet, x: PLOTS.green.gate.x + between(host.random, -9, 9), y: 0, z: PLOTS.green.gate.z - between(host.random, 2, 5), heading: Math.PI };
    else {
      d.from = { x: p.c.x, y: p.c.y, z: p.c.z, at: host.time + host.random() * 0.5 };
      // Still on the lawn or on the steps, so the umbrella takes them the rest of the way.
      d.late = p.c.y < CASE.top - 0.1;
    }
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
    for (const { p } of this.dancers) p.footing = null;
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
      this.fallers.push({ p, opensAt: host.time + TIMES.opens + (i / out.length) * Math.min(0.8, out.length * 0.12), to: this.seat(), flies: between(host.random, 3.9, 4.7), aside: between(host.random, -1, 1), landed: false });
      host.tell(lineFor(p.c), [p.c], `came ${ordinal(at)} of ${this.entered.toLocaleString('en')} in musical chairs${d.story ? `, and ${d.story}` : ''}`, { group: 'chairs-out', plural: 'dropped out of musical chairs' });
    });
    this.go('out');
  }

  /** The next free seat in the stalls. Once they are full, there is room to stand in front of the steps. */
  private seat(): Stall {
    const free = STALLS[this.seated++];
    if (free) return free;
    const { random: r } = this.host, x = STAGE.x + between(r, -26, 26), z = STAGE.z + STEPS_END + between(r, 0.5, 8);
    return { x, y: 0, z, yaw: Math.PI, row: -1, stand: { x, z } };
  }

  // --- Time ---------------------------------------------------------------

  step(dt: number) {
    const { time } = this.host, age = time - this.partAt;
    this.fall(dt);
    this.watch(dt);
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
    const { time } = this.host, age = time - this.partAt, deck = deckAt('rise', age), label = this.labelAt(age);
    for (const d of this.dancers) {
      const { p } = d, { c } = p;
      if (p.task !== 'playing') continue;
      const to = this.spotOf(d);
      if (!d.from && !d.up) {
        // Fresh off the bus, and the stage has left without them.
        d.from = { x: c.x, y: c.y, z: c.z, at: time };
        d.late = true;
      }
      // Until they have landed on it, latecomers don't go up with it.
      p.footing = d.late && !d.up ? null : { on: 'record', n: 0 };
      const { from } = d;
      if (!from) {
        this.waits(d);
        c.y = deck - below(d.r, label);
        continue;
      }
      const t = (time - from.at) / (d.late ? LIFT_TAKES : TIMES.spreads);
      if (d.late) {
        // Up first, and then across to their place, from above.
        p.pose = 'stand';
        p.held = 'umbrella';
        p.speed = 0;
        p.doing = 'flying up to the stage under an umbrella';
        const across = smooth(t * 1.25 - 0.25);
        [c.x, c.z] = [from.x + (to.x - from.x) * across, from.z + (to.z - from.z) * across];
        c.y = from.y + (deck + 1.6 - from.y) * smooth(t * 1.5) - 1.6 * smooth(t * 5 - 4);
        this.face(c, Math.atan2(to.x - from.x, to.z - from.z), 1);
      } else {
        // To where there is room for everybody, while the label spreads out under their feet.
        const k = smooth(t), way = Math.hypot(to.x - from.x, to.z - from.z);
        [c.x, c.z] = [from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k];
        c.y = deck - below(Math.hypot(c.x - STAGE.x, c.z - STAGE.z), label);
        p.speed = t > 0 && t < 1 && way > 0.4 ? Math.max(0.6, way / 3) : 0;
        p.pose = p.speed > 2.4 ? 'run' : p.speed ? 'walk' : 'cheer';
        if (p.speed) this.face(c, Math.atan2(to.x - from.x, to.z - from.z), 0.4);
      }
      if (t < 1) continue;
      d.from = null;
      d.up = true;
      p.held = null;
      c.heading = to.a + Math.PI;
      p.doing = 'waiting for the music';
    }
  }

  /** Radius of the label, some seconds into the first part. */
  private labelAt(age: number) { return LABEL + (labelFor(this.radius[1]) - LABEL) * smooth(age / TIMES.unrolls); }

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

  /** Down through the trapdoor: a moment on thin air, a short fall into the works, out of the horn, and then the umbrella. */
  private fall(dt: number) {
    const { host } = this, { time } = host;
    for (const f of this.fallers) {
      const { p, to } = f, { c } = p, t = time - f.opensAt;
      if (t < 0) continue;
      const falls = t - TIMES.hangs;
      if (falls < 0) {
        // Like in a cartoon, they don't fall before they have looked down.
        p.pose = 'panic';
        p.speed = 5;
        continue;
      }
      if (falls < TIMES.blown) {
        c.y = STAGE.y - (FALLS_AT * falls * falls) / 2;
        p.visible = falls < TIMES.gone;
        if (!p.visible) p.doing = 'somewhere inside the gramophone';
        continue;
      }
      const flown = (falls - TIMES.blown) / f.flies, opens = (TIMES.opened - TIMES.blown) / f.flies, from = inHorn(DEEP);
      from.x += STAGE.x + f.aside * 2;
      from.z += STAGE.z;
      if (flown < 1) {
        const far = 1 - (1 - flown) ** 1.5, top = from.y + RISES;
        [c.x, c.z] = [from.x + (to.x - from.x) * far, from.z + (to.z - from.z) * far];
        p.visible = true;
        if (flown < opens) {
          c.y = from.y + RISES * (1 - (1 - flown / opens) ** 2);
          p.pose = 'tumble';
          p.speed = 5;
          p.doing = 'blown out of the horn';
        } else {
          // The umbrella brakes, and then they glide to their seat.
          const down = (flown - opens) / (1 - opens);
          c.y = top + (to.y + 0.4 - top) * smooth(down);
          c.x += Math.sin(time * 1.7 + c.id) * 0.5 * down * (1 - down) * 4;
          p.held = 'umbrella';
          p.pose = 'stand';
          p.speed = 0;
          p.doing = 'floating down to the stalls under an umbrella';
        }
        this.face(c, Math.atan2(to.x - from.x, to.z - from.z) + (flown > 0.75 ? Math.PI : 0), flown > opens ? dt * 5 : 9);
        continue;
      }
      host.put(p, to.x, to.y, to.z, to.yaw);
      p.held = undefined;
      p.speed = 0;
      p.pose = 'plop';
      p.doing = this.result ? 'waiting for the train home from musical chairs' : 'watching the rest of musical chairs';
      this.watching.push({ p, to, up: 0 });
      f.landed = true;
    }
    if (this.fallers.some((f) => f.landed)) this.fallers = this.fallers.filter((f) => !f.landed);
  }

  /** Those in the stalls sit and watch, and jump up when somebody else drops. */
  private watch(dt: number) {
    const { time } = this.host;
    for (const w of this.watching) {
      const { p, to } = w, { c } = p;
      if (p.task !== 'playing') continue;
      const mood = Math.sin(time * 0.6 + c.id * 2.4), stands = to.row < 0 || !!this.result || (this.part === 'out' && mood > -0.2) || mood > 0.9;
      w.up += Math.sign(Number(stands) - w.up) * Math.min(dt * 4, Math.abs(Number(stands) - w.up));
      [c.x, c.z] = [to.x + (to.stand.x - to.x) * w.up, to.z + (to.stand.z - to.z) * w.up];
      p.pose = w.up < 0.5 ? 'sit' : this.result || this.part === 'out' || mood > 0.9 ? (c.id % 6 === 0 ? 'film' : 'cheer') : 'stand';
      this.face(c, Math.atan2(STAGE.x - c.x, STAGE.z - c.z), dt * 5);
    }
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
    // Those who have just sat down in the stalls, as long as somebody watches for them.
    for (const { p } of this.watching.slice(-12)) if (this.part === 'music' && p.c.userId) spots.push({ kind: 'stalls', subjects: [p.c.id], score: 44, caption: `${p.c.name} watches the rest from the stalls`, seconds: 5 });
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
    return {
      name: 'Musical chairs',
      value: playing ? `${n(this.chairs)} ${this.chairs === 1 ? 'chair' : 'chairs'}` : n(this.dancers.length),
      note: playing ? `Round ${this.round} of ${this.plan.length}` : 'Get ready',
      until: playing ? `for ${n(this.people)} players` : 'players',
      blocks: [
        ...(this.out.length ? [{ heading: 'Just out', rows: this.out.slice(0, lucky.length ? 5 : 8).map(row) }] : []),
        ...(lucky.length ? [{ heading: 'Only just', rows: lucky.map(row) }] : []),
      ],
    };
  }

  facts(): ChairsFacts {
    return {
      round: this.round, chairs: this.chairs, people: this.people, before: this.before, radius: this.radius, playsFrom: this.playsFrom, stopsAt: this.stopsAt, hiccup: this.hiccup,
      final: this.round > 0 && this.final, free: this.scramble?.free ?? 0, eyeOn: this.scramble?.eyeOn ?? null,
    };
  }
}

// --- Where people gather ----------------------------------------------------

/** On the record, a little closer to the steps than its middle. */
function placeAt(i: number): Meeting {
  const r = 0.3 + 0.52 * Math.sqrt(i + 0.6), a = i * 2.39996, dx = Math.sin(a) * r, dz = Math.cos(a) * r + Math.min(12, Math.max(0, r - 4));
  return { x: STAGE.x + dx, y: LYING - below(Math.hypot(dx, dz), LABEL), z: STAGE.z + dz, node: -1, heading: Math.PI + (i % 7 - 3) * 0.2 };
}

export const CHAIRS: GameRules = {
  id: 'chairs',
  fewest: 12,
  bus: 'green',
  // The record sinks back into its case when it is over. Whoever set off over it on foot would walk through it.
  home: ({ c }) => (c.y > LYING + 0.5 && Math.hypot(c.x - STAGE.x, c.z - STAGE.z) < RECORD ? 'beam' : 'walk'),
  meet: (i) => placeAt(i),
  way: wayTo,
  start: (host, players) => new MusicalChairs(host, players),
};
