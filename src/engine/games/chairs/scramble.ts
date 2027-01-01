import { MAX_SKILL, PRIORITY } from '../../../shared';
import { between, pick } from '../../sim/rng';
import { knack } from '../../sim/skills';
import { turnTo } from '../../sim/turn';
import type { GameHost, GameSpot } from '../game';
import type { Dancer } from './chairs';
import { STAGE, type Layout, type Seat } from './stage';

/**
 * From the moment the music stops until every chair is taken. Nobody steers anybody: each of them goes for the
 * nearest chair that still looks free, and finds out on the way whether it is.
 *
 * All positions in here are measured from the middle of the stage, mostly as a distance and an angle,
 * because people run round the rings of chairs and only squeeze between two chairs to get to another ring.
 */

/** Seconds before someone moves, and metres per second once they do. */
const REACTS: [number, number] = [0.16, 0.75], RUNS: [number, number] = [3, 4.1];
/** What skills are worth at 1000, see `knack`: so much sooner off, so much faster, so many trips and daydreams less, and so much stronger in a shoving match. */
const SOONER = 0.6, FASTER = 0.3, SURER = 0.9, STRONGER = 5;
/** The best luck in the world is worth this much off the reaction. */
const LUCKY = 0.07;
/** Some go on dancing. They notice this much later. */
const DREAMS = 0.07, DREAMS_FOR: [number, number] = [0.5, 1.1];
const TRIPS = 0.055, LIES_FOR = 1.05;
/** Someone who gets to a chair this soon after somebody else doesn't let them have it. Longer for the very last chair. */
const TIE = 0.45, LAST_TIE = 1.5;
const SHOVES: [number, number] = [0.9, 1.5], LAST_SHOVES: [number, number] = [2.6, 3.6];
/** How likely a tie turns into shoving, when there are plenty of other chairs. */
const PETTY = 0.18;
/** Someone who is too late to stop sits down on whoever has the chair. */
const LAPS = 0.16, LAP_FOR = 1.1;
const BUMPED_FOR = 0.75;
/** How long the clip of sitting down with a hop takes. */
const PLOPS_FOR = 0.56;
/** Nobody waits longer than this for a round to end. */
const PATIENCE = 11;
/** Everybody has seen it before the trapdoors open. */
const SINKS_IN = 0.7;
const BODY = 0.5;

interface Runner {
  d: Dancer;
  /** Distance from the middle, and angle. */
  r: number; a: number;
  /** They are outside this ring and inside the next. -1 is inside the first. */
  lane: number;
  state: 'reacts' | 'runs' | 'lies' | 'bumped' | 'lap' | 'shoves' | 'sits' | 'beaten';
  /** When this state is over. */
  until: number;
  pace: number;
  target: number | null;
  /** When they last looked whether their chair is still free. */
  looks: number;
  tripsAt: number | null;
  /** Which way they fly when they are bumped. */
  way: number;
  /** Metres to the nearest chair at the moment that the last one went. For the ranking. */
  short: number;
}

interface Shove { seat: number; a: Runner; b: Runner; until: number; from: number }

const TURN = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Scramble {
  private runners: Runner[];
  /** Who has each chair, and since when. */
  private held: ({ by: Runner; at: number } | null)[];
  private shoves: Shove[] = [];
  private allTakenAt = Infinity;
  free: number;
  over = false;
  private readonly began: number;
  private readonly last: boolean;

  constructor(private host: GameHost, private layout: Layout, dancers: Dancer[]) {
    const { random: r, time } = host;
    this.began = time;
    this.free = layout.seats.length;
    this.held = layout.seats.map(() => null);
    this.last = layout.seats.length === 1;
    this.runners = dancers.map((d) => {
      const { c } = d.p, x = c.x - STAGE.x, z = c.z - STAGE.z;
      const luck = this.host.skill(c, 'Luck') / MAX_SKILL, able = knack(host, c, 'chairs'), clumsy = 1 - SURER * able;
      const dreams = !this.last && r() < DREAMS * clumsy;
      const waits = between(r, ...REACTS) * (1 - SOONER * able) * (1 - LUCKY * luck) + (dreams ? between(r, ...DREAMS_FOR) : 0);
      if (dreams) d.story = 'went on dancing';
      return {
        d, r: Math.hypot(x, z), a: Math.atan2(x, z), lane: d.ring, state: 'reacts', until: time + waits, pace: between(r, ...RUNS) * (1 + FASTER * able),
        target: null, looks: 0, way: 0, short: 0,
        tripsAt: dancers.length > 5 && r() < TRIPS * clumsy ? time + waits + between(r, 0.2, 0.7) : null,
      };
    });
  }

  step(dt: number) {
    const { time } = this.host;
    for (const run of this.runners) this.move(run, dt, time);
    this.keepApart(dt);
    for (const s of [...this.shoves]) this.shove(s, time);
    for (const run of this.runners) this.place(run, dt, time);
    if (this.free === 0 && this.allTakenAt === Infinity) {
      this.allTakenAt = time;
      for (const run of this.runners) run.short = this.nearest(run, true)?.metres ?? 9;
    }
    // Taken by people who keep getting pushed off, or by nobody at all.
    if (time - this.began > PATIENCE) this.settle();
    const busy = this.shoves.length > 0 || this.runners.some((x) => x.state === 'lap' || x.state === 'bumped' || x.state === 'lies');
    if (this.free === 0 && !busy && time - this.allTakenAt > SINKS_IN) this.over = true;
  }

  /** Whoever has a chair, and then the others: closest to one first. */
  result(): { seated: Dancer[]; out: Dancer[] } {
    const out = this.runners.filter((x) => x.state !== 'sits').sort((a, b) => a.short - b.short);
    return { seated: this.runners.filter((x) => x.state === 'sits').map((x) => x.d), out: out.map((x) => x.d) };
  }

  /** The place that everybody should be looking at: a shoving match, or else the last free chair. */
  get eyeOn(): { x: number; z: number } | null {
    const seat = this.shoves.length && this.free === 0 ? this.shoves[this.shoves.length - 1].seat : this.free === 1 ? this.held.indexOf(null) : -1;
    if (seat < 0) return null;
    const { x, z } = this.layout.seats[seat];
    return { x, z };
  }

  /** What is worth filming, best first. */
  spots(): GameSpot[] {
    const spots: GameSpot[] = [];
    const name = (x: Runner) => x.d.p.c.name;
    for (const { a, b } of this.shoves) spots.push({ kind: 'shove', subjects: [a.d.p.c.id, b.d.p.c.id], score: this.last ? 95 : 86, caption: `${name(a)} and ${name(b)} are sharing a chair, and neither wants to` });
    if (this.free > 0 && this.free <= 2) {
      const after = this.runners.filter((x) => x.state === 'runs' && x.target !== null).sort((a, b) => this.far(a, a.target!) - this.far(b, b.target!));
      if (after.length > 1) spots.push({ kind: 'last-chair', subjects: [after[0].d.p.c.id, after[1].d.p.c.id], score: 82, caption: `${name(after[0])} and ${name(after[1])} are both after the last chair` });
    }
    for (const x of this.runners) {
      if (x.state === 'lap') spots.push({ kind: 'lap', subjects: [x.d.p.c.id], score: 74, caption: `${name(x)} sat down on somebody's lap` });
      if (x.state === 'lies') spots.push({ kind: 'trip', subjects: [x.d.p.c.id], score: 66, caption: `${name(x)} tripped on the way to a chair` });
      if (spots.length > 6) break;
    }
    return spots;
  }

  // --- One of them --------------------------------------------------------

  private move(run: Runner, dt: number, time: number) {
    const { d } = run, { p } = d, { random: r } = this.host;
    switch (run.state) {
      case 'reacts':
        if (time < run.until) { p.speed = d.story ? p.speed : 0; if (!d.story) p.pose = 'freeze'; return; }
        run.state = 'runs';
        d.story = '';
        return this.choose(run);
      case 'lies':
        if (time < run.until) return;
        run.state = 'runs';
        return this.choose(run);
      case 'bumped':
        run.r += dt * 0.8 * Math.max(0, (run.until - time) / BUMPED_FOR);
        run.a += (run.way * dt * 2.6 * Math.max(0, (run.until - time) / BUMPED_FOR)) / Math.max(1, run.r);
        if (time < run.until) return;
        run.state = 'runs';
        run.lane = this.laneAt(run.r);
        return this.choose(run);
      case 'lap':
        if (time < run.until) return;
        run.until = time + BUMPED_FOR;
        this.bump(run, r() < 0.5 ? -1 : 1);
        return;
      case 'runs': break;
      default: return;
    }
    if (run.tripsAt !== null && time >= run.tripsAt) {
      run.tripsAt = null;
      run.state = 'lies';
      run.until = time + LIES_FOR;
      p.pose = 'floored';
      p.speed = 0;
      d.story = 'tripped';
      return;
    }
    if (run.target === null) return this.despair(run, dt);
    if (time >= run.looks) {
      // From a few steps off they can see whether somebody is sitting there.
      run.looks = time + 0.12 + r() * 0.12;
      if (this.held[run.target] && !this.worthATry(run, run.target, time) && this.far(run, run.target) > 0.9) return this.choose(run);
    }
    if (this.go(run, this.layout.seats[run.target], dt)) this.arrive(run, run.target, time);
  }

  /** The nearest chair that looks free. They misjudge distances a little, so not all neighbours want the same one. */
  private choose(run: Runner) {
    const best = this.nearest(run, false);
    run.target = best ? best.seat : null;
    if (!best) run.until = this.host.time;
    run.d.p.pose = 'run';
  }

  private nearest(run: Runner, any: boolean): { seat: number; metres: number } | null {
    const { seats } = this.layout, { random: r } = this.host;
    let best = -1, least = Infinity;
    for (let i = 0; i < seats.length; i++) {
      if (!any && this.held[i]) continue;
      const metres = this.far(run, i);
      const seems = any ? metres : metres * (0.8 + r() * 0.4);
      if (seems < least) [best, least] = [i, seems];
    }
    return best < 0 ? null : { seat: best, metres: least };
  }

  /** Metres to a chair, round the ring and between the chairs of any ring that is in the way. */
  private far(run: Runner, seat: number): number {
    const s = this.layout.seats[seat], { r } = this.layout.rings[s.ring];
    return Math.abs(wrap(s.angle - run.a)) * Math.max(1, Math.min(run.r, r + 1)) + Math.abs(run.r - r - 0.5) + Math.abs(run.lane - s.ring) * 0.9;
  }

  private laneAt(r: number) {
    let lane = -1;
    this.layout.rings.forEach((ring, i) => { if (r > ring.r) lane = i; });
    return Math.max(this.layout.rings.length === 1 ? 0 : -1, lane);
  }

  /** One step towards a chair. True once they are in front of it. */
  private go(run: Runner, seat: Seat, dt: number): boolean {
    const { rings } = this.layout, { p } = run.d;
    const step = run.pace * dt;
    p.pose = 'run';
    p.speed = run.pace;
    if (run.lane !== seat.ring) {
      // Between two chairs of the ring that is in the way.
      const outwards = run.lane < seat.ring, i = outwards ? run.lane + 1 : run.lane, { r, seats: n } = rings[i];
      const gap = TURN / Math.max(1, n), first = ((i % 2) / 2 + 0.5) * gap;
      const a = first + Math.round((run.a - first) / gap) * gap;
      const side = outwards ? r - 0.75 : r + 0.8;
      if (Math.abs(wrap(a - run.a)) * run.r > 0.12) this.walkTo(run, Math.max(0.3, side), a, step);
      else if (this.walkTo(run, outwards ? r + 0.8 : Math.max(0.3, r - 0.8), a, step)) run.lane = outwards ? i : i - 1;
      return false;
    }
    const { r } = rings[seat.ring], off = wrap(seat.angle - run.a);
    const front = r + 0.55;
    // Round the ring first, close to the chairs, and then in.
    if (Math.abs(off) * Math.max(1, run.r) > 0.8) {
      this.walkTo(run, Math.max(front + 0.35, Math.min(run.r, front + 0.9)), run.a + Math.sign(off) * Math.min(Math.abs(off), 0.5), step);
      return false;
    }
    return this.walkTo(run, front, seat.angle, step);
  }

  /** In a straight line, by at most `step`. */
  private walkTo(run: Runner, r: number, a: number, step: number): boolean {
    const x = Math.sin(run.a) * run.r, z = Math.cos(run.a) * run.r;
    const dx = Math.sin(a) * r - x, dz = Math.cos(a) * r - z, d = Math.hypot(dx, dz);
    const k = d <= step ? 1 : step / d;
    this.moveTo(run, x + dx * k, z + dz * k);
    return k === 1;
  }

  private moveTo(run: Runner, x: number, z: number) {
    run.r = Math.hypot(x, z);
    run.a = Math.atan2(x, z);
  }

  /** Nothing left: they run on for a moment with their arms in the air, and then it sinks in. */
  private despair(run: Runner, dt: number) {
    const { p } = run.d, { time } = this.host;
    if (run.state === 'runs' && time - run.until < 1.1 && this.shoves.length + this.free > 0) {
      p.pose = 'panic';
      p.speed = 3.4;
      run.a += (p.speed * dt * (run.d.p.c.id % 2 ? 1 : -1)) / Math.max(1.2, run.r);
      return;
    }
    run.state = 'beaten';
    p.pose = 'argue';
    p.speed = 0;
  }

  // --- Chairs -------------------------------------------------------------

  /** Is it worth fighting over a chair that somebody has only just sat down on? */
  private worthATry(_run: Runner, seat: number, time: number) {
    const h = this.held[seat];
    return !!h && h.by.state === 'sits' && time - h.at < (this.last ? LAST_TIE : TIE) && !this.shoves.some((s) => s.seat === seat);
  }

  private arrive(run: Runner, seat: number, time: number) {
    const { random: r } = this.host, h = this.held[seat], { d } = run;
    if (!h) {
      this.held[seat] = { by: run, at: time };
      this.free--;
      this.sit(run, seat);
      d.lastSeat = this.free === 0;
      return;
    }
    const few = this.free === 0 && this.layout.seats.length < 9;
    if (this.worthATry(run, seat, time) && (this.last || r() < (few ? 0.75 : PETTY))) {
      const [lo, hi] = this.last ? LAST_SHOVES : SHOVES;
      run.state = h.by.state = 'shoves';
      run.target = seat;
      run.d.p.pose = 'sit';
      run.d.p.speed = 0;
      h.by.d.lastSeat = false;
      this.shoves.push({ seat, a: h.by, b: run, from: time, until: time + between(r, lo, hi) });
      return;
    }
    if (h.by.state === 'sits' && r() < LAPS && !this.runners.some((x) => x.state === 'lap' && x.target === seat)) {
      run.state = 'lap';
      run.until = time + LAP_FOR;
      run.target = seat;
      d.p.pose = 'sit';
      d.p.speed = 0;
      d.story = `sat on ${h.by.d.p.c.name}'s lap`;
      if (d.p.c.userId) this.host.tell(PRIORITY.milestone, [d.p.c], `sat down on ${h.by.d.p.c.name}'s lap in musical chairs`);
      return;
    }
    this.choose(run);
  }

  private sit(run: Runner, seat: number) {
    const lands = run.state !== 'shoves';
    run.state = 'sits';
    run.target = seat;
    run.until = this.host.time + PLOPS_FOR;
    run.d.p.pose = lands ? 'plop' : 'sit';
    run.d.p.speed = 0;
  }

  /** Off the chair that they were on, to one side of it. */
  private bump(run: Runner, way: number) {
    const seat = this.layout.seats[run.target!];
    run.state = 'bumped';
    run.way = way;
    run.r = this.layout.rings[seat.ring].r + 0.6;
    run.a = seat.angle + (way * 0.3) / Math.max(1, run.r);
    run.d.p.pose = 'bumped';
    // The stumble goes to their own left, so they have to face the right way for it.
    run.d.p.c.heading = way > 0 ? seat.angle : seat.angle + Math.PI;
  }

  private shove(s: Shove, time: number) {
    if (time < s.until) return;
    this.shoves.splice(this.shoves.indexOf(s), 1);
    const { random: r } = this.host;
    const strength = ({ d }: Runner) => 1 + STRONGER * knack(this.host, d.p.c, 'chairs');
    const [won, lost] = r() < strength(s.a) / (strength(s.a) + strength(s.b)) ? [s.a, s.b] : [s.b, s.a];
    this.held[s.seat] = { by: won, at: -Infinity };
    this.sit(won, s.seat);
    won.d.lastSeat = true;
    won.d.story = `pushed ${lost.d.p.c.name} off a chair`;
    lost.d.story = `lost a shove with ${won.d.p.c.name}`;
    lost.until = time + BUMPED_FOR;
    this.bump(lost, lost === s.a ? -1 : 1);
    if (this.last || this.layout.seats.length < 6) this.host.tell(won.d.p.c.userId || lost.d.p.c.userId ? PRIORITY.milestone : PRIORITY.filler, [won.d.p.c], `pushed ${lost.d.p.c.name} off the ${this.free === 0 ? 'last ' : ''}chair`);
  }

  /** Ends a round that would not end by itself. */
  private settle() {
    for (const s of this.shoves) s.until = -Infinity;
    this.held.forEach((h, seat) => {
      if (h) return;
      const others = this.runners.filter((x) => x.state !== 'sits' && x.state !== 'shoves');
      const run = pick(this.host.random, others);
      if (!run) return;
      this.held[seat] = { by: run, at: -Infinity };
      this.free--;
      this.sit(run, seat);
    });
    for (const x of this.runners) if (x.state !== 'sits' && x.state !== 'shoves') x.state = 'beaten';
  }

  // --- Everybody together -------------------------------------------------

  /** People who are running push each other aside a little, instead of running through each other. */
  private keepApart(dt: number) {
    const cells = new Map<number, Runner[]>();
    const loose = this.runners.filter((x) => x.state === 'runs' || x.state === 'beaten' || x.state === 'reacts');
    const key = (x: number, z: number) => Math.floor(x) * 4096 + Math.floor(z);
    const at = (x: Runner) => ({ x: Math.sin(x.a) * x.r, z: Math.cos(x.a) * x.r });
    for (const x of loose) {
      const p = at(x), k = key(p.x, p.z);
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(x);
    }
    for (const run of loose) {
      if (run.state === 'reacts') continue;
      const p = at(run);
      let mx = 0, mz = 0;
      for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const o of cells.get(key(p.x + dx, p.z + dz)) ?? []) {
        if (o === run) continue;
        const q = at(o), d = Math.hypot(p.x - q.x, p.z - q.z);
        if (d >= BODY || d < 1e-4) continue;
        mx += ((p.x - q.x) / d) * (BODY - d);
        mz += ((p.z - q.z) / d) * (BODY - d);
      }
      if (!mx && !mz) continue;
      const push = Math.min(1, dt * 7);
      this.moveTo(run, p.x + mx * push, p.z + mz * push);
      // Never through a chair.
      const inner = run.lane >= 0 ? this.layout.rings[run.lane].r + 0.5 : 0.2, outer = this.layout.rings[run.lane + 1]?.r ?? this.layout.radius + 0.2;
      if (run.state === 'beaten') run.r = Math.min(Math.max(run.r, inner), outer - 0.5);
    }
  }

  /** Puts their body where they are. */
  private place(run: Runner, dt: number, time: number) {
    const { c } = run.d.p;
    let x = Math.sin(run.a) * run.r, z = Math.cos(run.a) * run.r, y = 0, heading = c.heading;
    if (run.state === 'sits' || run.state === 'shoves' || run.state === 'lap') {
      const s = this.layout.seats[run.target!], ahead = { x: Math.sin(s.angle), z: Math.cos(s.angle) };
      if (run.state === 'sits' && time >= run.until) run.d.p.pose = 'sit';
      let side = 0, front = 0;
      if (run.state === 'shoves') {
        const m = this.shoves.find((o) => o.seat === run.target)!;
        // Back and forth, harder as it goes on.
        const heave = Math.sin((time - m.from) * 7.5) * (0.05 + 0.07 * Math.min(1, (time - m.from) / 2));
        side = (m.a === run ? -0.24 : 0.24) + heave;
      }
      if (run.state === 'lap') [front, y] = [0.2, 0.24];
      const k = Math.min(1, dt * 14);
      // As seen by whoever sits there, their left is on the side of growing angles.
      const goal = { x: s.x + ahead.x * front + ahead.z * side, z: s.z + ahead.z * front - ahead.x * side };
      const now = { x: c.x - STAGE.x, z: c.z - STAGE.z };
      [x, z] = [now.x + (goal.x - now.x) * k, now.z + (goal.z - now.z) * k];
      heading = turnTo(c.heading, s.angle, dt * 16);
    } else if (run.state === 'runs' || run.state === 'bumped') {
      const dx = x - (c.x - STAGE.x), dz = z - (c.z - STAGE.z);
      if (run.state === 'runs' && Math.hypot(dx, dz) > 0.01) heading = turnTo(c.heading, Math.atan2(dx, dz), dt * 12);
    }
    [c.x, c.y, c.z, c.heading] = [STAGE.x + x, STAGE.y + y, STAGE.z + z, heading];
  }
}
