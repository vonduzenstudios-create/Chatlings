import type { GameBoard, Slot } from '../../../shared';
import type { Character } from '../../sim/character';
import { between, pick } from '../../sim/rng';
import { knack } from '../../sim/skills';
import { lineFor, type Game, type GameHost, type GameResult, type GameRules, type GameSpot, type Meeting, type Player } from '../game';
import { route, wayTo } from '../../canyon/land';
import { facing, FIELD, haulOf, hauled, inWorld, lineup, needOf, onField, out, READY, SIDES, standsAt, strandAt, sway, type Lineup, type PullFacts, type SideId } from './field';

/**
 * Tug of war. The whole town on one rope, in two sides, with a canyon in between. The rope goes back and forth, and whoever has
 * run out of ground under their feet goes over the edge and is out. Some hang on to the rope for a while, and a few are swung back.
 * Somebody slips and takes a whole row down with them, and in the end one side gives way. Best of three: the last round costs the losers everybody.
 */

/** Hanging on to the rope: `heave` pulls in time with the others, `skid` digs in the heels. The `-left` ones have the rope on their left. */
export type PullPose = 'heave' | 'heave-left' | 'skid' | 'skid-left'
  /** By both hands, with nothing below. */
  | 'dangle';

/** `line-up` is everybody to their places, `ready` the last seconds before a round, `drag` a side going to the edge and over it, and `fallen` a look at who is left. */
export type PullPart = 'line-up' | 'ready' | 'pull' | 'drag' | 'fallen';

// --- How long everything takes, in seconds --------------------------------

const FIRST_LINE_UP = 9;
const LINE_UP = 6.5;
/** Metres per second of somebody who has to come round by the arch. */
const HURRIES = 7.4;
const FALLEN = 7;
/** The same after the last round, until the winners have their moment. By then the last of the losers is at the bottom. */
const ALL_OVER = 8;
/** A round is steered towards ending at about this time. Before most of it is over, whoever is about to lose digs in. After it, whoever is behind gets weaker. */
const ROUND: [number, number] = [30, 42];
const DIGS_IN_UNTIL = 0.62;
/** Wins that it takes. */
export const WINS = 2;

// --- What moves the rope --------------------------------------------------

/** Metres per second for each person in five that one side has more on the rope. */
const PULL = 0.5;
/** How fast the rope takes on a new speed. */
const HEAVY = 0.55;
/** How a whole side feels wanders about this much, and for about this many seconds at a time. */
const MOOD = 0.16;
const MOOD_LASTS = 5;
/** How much whoever is at the edge finds in themselves, all of a sudden. */
const DIG_IN = 0.34;
/** Whoever has just lost their front rows wants a word about it. It makes a third round likely. */
const REVENGE = 0.055;

// --- Slipping -------------------------------------------------------------

/** Seconds from one fall to the next on the same side. Later in a round the grass is worn and it happens more often. */
const FALLS: [number, number] = [6, 13];
/** Seconds between the first wobble and the fall. */
const WOBBLES = 2;
/** The share of a side that goes down together. */
const TAKES_DOWN: [number, number] = [0.05, 0.3];
/** Falling spreads this many metres a second. */
const SPREADS = 6.5;
const LIES: [number, number] = [0.9, 1.7];
const GETS_UP = 2.4;

// --- Who is the strongest -------------------------------------------------

/** Kilos a second. */
const KILOS = 11;
/** How different people are today, and how much that changes during the game. */
const FORM = 0.17;
const DRIFT = 0.1;
/** What skills are worth at 1000, see `knack`: as strong as so many others on top of themselves. On a small side that is a lot, so it never counts for more than `MOST` of the whole side. */
const STRONGER = 5, MOST = 0.35;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const COUNT = new Intl.NumberFormat('en');
const count = (n: number) => COUNT.format(n);

/** What everybody on a side puts on. Their own hat and shoes stay. */
const SHIRT = SIDES.map(({ color, dark }) => ({ look: { topColor: color, legsColor: dark }, off: ['top', 'legs', 'back'] as Slot[] }));

// --- Over the edge --------------------------------------------------------

/** Metres per second, every second. A little less than in life, so that there is time to see it. */
const FALLS_AT = 13;
/** How far out from their own edge they land: on the sand beside the river, or in it. */
const LANDS: [number, number] = [3.7, 9];
/** Seconds that they lie down there before they fade. They go over backwards first. */
const LIES_THERE = 1.5;
/** How likely somebody is to hang on to the rope with nothing under their feet, how many of a side do at once, and for how long. */
const HANGS = 0.3, HANGING = 3;
const GRIP: [number, number] = [3.6, 8];
/** Metres from the edge that they slide down the rope, so that there is nothing but air round them. */
const SLIDES = 1.1;
/** Nobody is back on their feet before this. */
const SWINGS = 2;
/** Seconds between two of them that the camera goes to. */
const NEXT_HANGS = 9;
/** From the ground to the feet of somebody who hangs from the rope. */
const HANGS_AT = -0.65;

const SLIPS = ['slipped', 'sneezed', 'lost a shoe', 'swallowed a fly', 'let go to wave at somebody', 'stepped on a shoelace'];

type Mode = 'run' | 'wait' | 'pull' | 'down' | 'dragged' | 'edge' | 'saved' | 'hanging' | 'falling' | 'out' | 'cheer';

export interface Puller {
  p: Player;
  c: Character;
  side: SideId;
  /** Their number in the side, and the place that comes with it. */
  i: number;
  lane: number;
  k: number;
  /** Metres from the middle to their place, along the rope and across. */
  along: number;
  across: number;
  mode: Mode;
  since: number;
  until: number;
  speed: number;
  /** Game time that they go down with somebody else. */
  fallsAt: number;
  /** While they are dragged: how far from the middle they lose their feet. */
  drops: number;
  tumbles: boolean;
  /** On the way to a place that they can't walk straight to. */
  way: { x: number; z: number }[];
  /** Metres per second on the way down, along the rope and across. */
  flies: { along: number; across: number };
  form: number;
  drift: number;
  kilos: number;
  /** What their skills add to their own strength, 1 being as much as anybody has. */
  strong: number;
}

export class TugOfWar implements Game {
  part: PullPart = 'line-up';
  partAt: number;
  spots: GameSpot[] = [];
  result: GameResult | null = null;
  readonly all: Puller[] = [];
  /** Everybody of each side, and those of them who are still on this side of the grave. */
  readonly sides: [Puller[], Puller[]] = [[], []];
  readonly standing: [Puller[], Puller[]] = [[], []];
  round = 1;
  wins: [number, number] = [0, 0];
  /** Where the flag is, in metres to the east, and how far it has to come this round. */
  need = 1;
  rope = 0;
  speed = 0;
  /** The same without the heaving. */
  private middle = 0;
  plan: Lineup;
  most: number;
  private drag: PullFacts['drag'] = null;
  private mood: [number, number] = [0, 0];
  private nextFall: [number, number] = [0, 0];
  private lasts = 30;
  private lastLoser: SideId | null = null;
  private dugIn: [number, number] = [0, 0];
  private scenes: { spot: GameSpot; until: number }[] = [];
  /** What is told of a fall once it happens. */
  /** How many of each side the round began with. */
  private began: [number, number] = [1, 1];
  private falls: { at: number; happen(): void }[] = [];
  private looksAt = 0;
  private hangsAt = 0;
  private best: [Puller | null, Puller | null] = [null, null];

  constructor(private host: GameHost, players: Player[]) {
    this.partAt = host.time;
    // Everybody stays on the half that they came to, as far as the numbers allow.
    const halves: [Player[], Player[]] = [[], []];
    for (const p of shuffled(players, host.random)) halves[onField(p.meet.x, p.meet.z).along < 0 ? 0 : 1].push(p);
    for (const [a, b] of [[0, 1], [1, 0]]) while (halves[a].length > halves[b].length + 1) {
      // Whoever is still up in the sky can come down anywhere.
      const k = halves[a].findIndex((p) => p.task === 'dropping');
      halves[b].push(halves[a].splice(Math.max(0, k), 1)[0]);
    }
    this.most = Math.max(halves[0].length, halves[1].length);
    this.plan = lineup(this.most);
    for (const side of [0, 1] as const) for (const p of halves[side]) this.enlist(p, side);
    this.measure();
  }

  /** How long this round is, in metres of rope. */
  private measure() {
    this.began = [this.standing[0].length, this.standing[1].length];
    this.need = needOf(this.plan, Math.max(...this.began));
  }

  get left() { return this.standing[0].length + this.standing[1].length; }

  /** A latecomer goes to the side that has fewer people, and to the very end of it. */
  add(p: Player) { this.enlist(p, this.standing[0].length > this.standing[1].length ? 1 : 0); }

  private enlist(p: Player, side: SideId) {
    const { host } = this, { random } = host, i = this.standing[side].length;
    const m: Puller = {
      p, c: p.c, side, i, ...this.plan.slot(i), mode: 'run', since: host.time, until: 0, speed: between(random, 3, 4.6), fallsAt: Infinity,
      drops: 0, tumbles: false, way: [], flies: { along: 0, across: 0 }, form: normal(random) * FORM, strong: STRONGER * knack(host, p.c, 'pull'), drift: normal(random) * DRIFT, kilos: 0,
    };
    p.held = null;
    p.inTown = false;
    p.place = FIELD.name;
    p.dress = SHIRT[side];
    p.doing = `lining up for ${SIDES[side].name}`;
    this.all.push(m);
    this.sides[side].push(m);
    this.standing[side].push(m);
    if (p.task !== 'dropping') {
      const at = this.placeOf(m);
      m.speed = Math.max(m.speed, Math.hypot(at.x - p.c.x, at.z - p.c.z) / (FIRST_LINE_UP - 2.5));
      // Some had to change sides, and some have only just got off the bus.
      m.way = route(p.c, at);
      if (m.way.length) m.speed = HURRIES;
    }
  }

  // --- Places ---------------------------------------------------------------

  /** Metres from the middle, on their own side. */
  private away(m: Puller) { return onField(m.c.x, m.c.z).along * out(m.side); }

  /** Where somebody belongs now, which moves with the rope. */
  private placeOf(m: Puller) {
    const { x, z } = inWorld(out(m.side) * m.along + this.rope, m.across);
    return { x, y: FIELD.y, z, heading: facing(m.side) };
  }

  private pose(m: Puller, pose: 'heave' | 'skid', doing: string) {
    // The rope runs on one side of them or the other.
    const left = (m.across > this.plan.across(m.lane)) === (m.side === 0);
    m.p.pose = left ? `${pose}-left` : pose;
    m.p.doing = doing;
  }

  private act(m: Puller, pose: Player['pose'], doing: string) { m.p.pose = pose; m.p.doing = doing; }

  private set(m: Puller, mode: Mode, until = Infinity) {
    m.mode = mode;
    m.since = this.host.time;
    m.until = until;
    m.p.speed = 0;
  }

  private setPart(part: PullPart) {
    this.part = part;
    this.partAt = this.host.time;
  }

  // --- From one part to the next --------------------------------------------

  private direct(dt: number) {
    const { time, random } = this.host, age = time - this.partAt;
    switch (this.part) {
      case 'line-up':
        // The rope is carried back to the middle.
        this.rope *= Math.exp(-dt * 2.2);
        if (age < (this.round === 1 ? FIRST_LINE_UP : LINE_UP)) return;
        this.rope = this.middle = this.speed = 0;
        this.drag = null;
        return this.setPart('ready');
      case 'ready':
        if (age < READY) return;
        this.setPart('pull');
        this.measure();
        this.lasts = between(random, ...ROUND);
        this.mood = [0, 0];
        this.dugIn = [0, 0];
        // Nobody falls in the first moments.
        this.nextFall = [time + between(random, 3, 9), time + between(random, 3, 9)];
        for (const m of this.all) if (m.mode === 'wait') this.set(m, 'pull');
        return;
      case 'pull': return this.tug(dt);
      case 'drag': {
        const before = this.rope;
        this.rope = hauled(this.drag!, time);
        this.speed = (this.rope - before) / dt;
        if (age < this.drag!.takes) return;
        this.speed = 0;
        return this.settle();
      }
      case 'fallen':
        if (this.result) return;
        // In a small game a whole side can be gone after one round.
        if (Math.max(...this.wins) >= WINS || this.standing.some((side) => !side.length)) return age < ALL_OVER ? undefined : this.finish();
        if (age < FALLEN) return;
        this.round++;
        this.setPart('line-up');
        for (const m of [...this.closeUp(0), ...this.closeUp(1)]) {
          this.set(m, 'run');
          const at = inWorld(out(m.side) * m.along, m.across);
          // Whatever happened to them, they are back in time.
          m.speed = Math.max(between(random, 2.6, 4), Math.hypot(at.x - m.c.x, at.z - m.c.z) / (LINE_UP - 1.6));
        }
    }
  }

  /** Whoever is left of a side moves up, so that nobody is missing in the front rows. */
  private closeUp(side: SideId): Puller[] {
    const team = this.standing[side].sort((a, b) => a.i - b.i);
    team.forEach((m, i) => Object.assign(m, { i, ...this.plan.slot(i) }));
    return team;
  }

  // --- The rope ---------------------------------------------------------------

  private tug(dt: number) {
    const { host, need, mood } = this, { time, random } = host;
    const u = (time - this.partAt) / this.lasts, far = this.middle / this.need;
    const force = [0, 0];
    // In a small game the last of a side can lose their footing at the edge with the round still going.
    for (const side of [0, 1] as const) if (!this.standing[side].length) return this.giveWay(side);
    for (const side of [0, 1] as const) {
      let on = 0, strong = 0;
      // Whoever is out doesn't count, or the first round would decide the next.
      for (const m of this.standing[side]) if (m.mode === 'pull') { on++; strong += m.strong; }
      const share = on / this.standing[side].length + Math.min(MOST, strong / this.standing[side].length);
      mood[side] += (-mood[side] * dt) / MOOD_LASTS + MOOD * Math.sqrt((2 * dt) / MOOD_LASTS) * normal(random);
      // How close they are to the edge themselves, 1 being over it.
      const close = -far * out(side);
      let extra = this.lastLoser === side && this.round < WINS * 2 - 1 ? REVENGE : 0;
      if (u < DIGS_IN_UNTIL) {
        extra += 0.5 * Math.max(0, close) ** 4;
        if (close > 0.7 && time > this.dugIn[side]) {
          this.dugIn[side] = time + between(random, 7, 12);
          mood[side] = DIG_IN;
          mood[1 - side] = Math.min(mood[1 - side], 0);
          this.edge(side);
        }
      } else if (u > 1) extra -= Math.max(0, close + 0.15) * (u - 1) * 1.6;
      force[side] = share + mood[side] + extra;
      if (time >= this.nextFall[side]) this.topple(side, u);
    }
    // With more rope to win everything is on a larger scale.
    const wanted = (force[1] - force[0]) * 5 * PULL * (0.4 + need * 0.35);
    for (const f of this.falls) if (time >= f.at) f.happen();
    this.falls = this.falls.filter((f) => time < f.at);
    this.speed += ((wanted - this.speed) * dt) / HEAVY;
    this.middle += this.speed * dt;
    if (u < DIGS_IN_UNTIL) this.middle = clamp(this.middle, -need * 0.94, need * 0.94);
    // The two sides heave by turns, so it goes to and fro all the time.
    this.rope = this.middle + sway(time, this.partAt);
    if (Math.abs(this.middle) >= need) this.giveWay(this.middle > 0 ? 0 : 1);
  }

  /** One slips, and whoever is near goes down as well, like dominoes. */
  private topple(side: SideId, u: number) {
    const { host } = this, { random, time } = host, team = this.standing[side];
    this.nextFall[side] = time + between(random, ...FALLS) / (0.75 + Math.max(0, u) * 0.8);
    const up = team.filter((m) => m.mode === 'pull' && m.fallsAt === Infinity);
    // Never the last few of them, or there would be nobody left on the rope.
    if (!up.length || up.length < team.length * 0.6) return;
    const first = pick(random, up);
    const near = up.map((m) => ({ m, d: Math.hypot((m.along - first.along) * (m.along > first.along ? 0.7 : 1.3), (m.across - first.across) * 0.8) })).sort((a, b) => a.d - b.d);
    const falling = near.slice(0, Math.max(1, Math.round(team.length * between(random, ...TAKES_DOWN) ** (u < 0.3 ? 1.3 : 1)))).filter(({ m }) => m === first || random() < 0.88);
    // A moment earlier they start to wobble, so that a camera can get there in time.
    const at = time + WOBBLES;
    for (const { m, d } of falling) m.fallsAt = at + d / SPREADS;
    const others = falling.length - 1, why = pick(random, SLIPS), who = first.c.name;
    const took = others > 1 ? ` and took ${count(others)} others down` : others ? ` and took ${falling[1].m.c.name} down` : '';
    const { spot } = this.scene('topple', [first], 66 + Math.min(16, others), `${who} is losing their footing`, WOBBLES + 4.5);
    this.falls.push({ at, happen: () => {
      if (others > 1) host.tell(lineFor(first.c), [first.c], `${why}${took} in the tug of war`);
      spot.caption = `${who} ${why}${took}`;
      if (others > 3 && this.round > 1) spot.title = { text: `${who} ${why}`, note: `And took ${count(others)} others down` };
    } });
  }

  /** The first of them have their toes over the edge. */
  private edge(side: SideId) {
    const first = this.standing[side].filter((m) => m.mode === 'pull').sort((a, b) => a.along - b.along)[0];
    if (first) this.scene('edge', [first], 78, `${SIDES[side].name} is digging in, with ${first.c.name} right at the edge`, 6);
  }

  // --- Over the edge ------------------------------------------------------------

  private giveWay(loser: SideId) {
    const { host, plan, need } = this, { random, time } = host, last = this.wins[1 - loser] + 1 >= WINS;
    const haul = haulOf(plan, this.began[loser], need, last);
    this.drag = { loser, at: time, takes: 2.4 + haul / 5.5, from: this.rope, haul };
    this.setPart('drag');
    this.scenes = [];
    this.falls = [];
    // Where the rope stops, some of them are still on solid ground. They let go of it in time.
    for (const m of this.standing[loser]) {
      if (m.mode === 'hanging') continue;
      const goes = m.along - need - haul < FIELD.half;
      this.set(m, 'dragged');
      m.fallsAt = Infinity;
      m.drops = goes ? FIELD.half + between(random, 0.3, 4) : 0;
      m.tumbles = random() < 0.2;
    }
    for (const m of this.standing[1 - loser]) if (m.mode === 'pull') m.fallsAt = Infinity;
  }

  /** The rope has stopped. Whoever is left of the losers stands at the edge, and after the last round nobody stands there for long. */
  private settle() {
    const { host } = this, { random, time } = host, { loser } = this.drag!, winner = (1 - loser) as SideId;
    this.wins[winner]++;
    this.lastLoser = loser;
    this.setPart('fallen');
    const over = this.wins[winner] >= WINS;
    // The rope goes slack, and with it the last hope of those who still hang from it.
    for (const m of this.all) if (m.mode === 'hanging') m.until = Math.min(m.until, time + between(random, 0, 1.4));
    const edge = this.standing[loser].filter((m) => m.mode === 'dragged').sort((a, b) => this.away(b) - this.away(a));
    edge.forEach((m, n) => {
      if (over) {
        this.set(m, 'edge', time + (n ? between(random, 0.6, 2.4) : 3.4));
        return this.act(m, 'wobble', 'teetering at the edge of the canyon');
      }
      // The nearest one stands there a little longer, for the camera.
      this.set(m, 'saved', time + (n === edge.length - 1 ? 5.5 : between(random, 0.8, 2.2)));
      this.act(m, 'wobble', 'stopping just short of the edge');
    });
    const last = edge[0], first = edge[edge.length - 1];
    if (last && over) {
      host.tell(lineFor(last.c), [last.c], `was the last of ${SIDES[loser].name} to go over the edge`);
      this.scene('brink', [last], 80, `${last.c.name} is the last of ${SIDES[loser].name}`, 5);
    } else if (first) this.scene('brink', [first], 72, `${first.c.name} let go just in time`, 5);
    for (const m of this.standing[winner]) if (m.mode !== 'hanging') this.set(m, 'cheer');
  }

  private finish() {
    const { host } = this, loser = this.lastLoser!, winner = (1 - loser) as SideId;
    // Whoever is seen as the winner has to be up there on the rock, and not at the bottom of the canyon since an earlier round.
    const up = (m: Puller) => Number(this.standing[m.side].includes(m));
    const [won, lost] = [winner, loser].map((s) => [...this.sides[s as SideId]].sort((a, b) => up(b) - up(a) || b.kilos - a.kilos).map((m) => m.c));
    this.result = { places: [won, ...lost.map((c) => [c])], team: SIDES[winner].name, won: `won the tug of war with ${SIDES[winner].name}`, note: `${this.wins[winner]} rounds to ${this.wins[loser]}. ${won[0].name} was the strongest one left standing` };
    this.spots = [];
    for (const m of this.all) host.gain(m.c, 'Toughness', 1.5);
  }

  /** No more ground under their feet. Some still have the rope in their hands. */
  private goOver(m: Puller) {
    const { host } = this, { random, time } = host;
    if (random() > HANGS || this.all.filter((o) => o.mode === 'hanging' && o.side === m.side).length >= HANGING) return this.fall(m);
    this.set(m, 'hanging', time + between(random, ...GRIP));
    m.p.pose = 'dangle';
    if (time < this.hangsAt) return;
    this.hangsAt = time + NEXT_HANGS;
    this.scene('hanging', [m], 84, `${m.c.name} is hanging from the rope`, m.until - time + 3.5, { text: `Hang on, ${m.c.name}!`, note: `${Math.round(FIELD.y)} metres of nothing underneath` });
  }

  /** They don't hang there any more, one way or the other. */
  private letGo(m: Puller) { for (const s of this.scenes) if (s.spot.kind === 'hanging' && s.spot.subjects[0] === m.c.id) s.until = Math.min(s.until, this.host.time + 3); }

  /** On the way down. They land somewhere beside the river, not too far from the wall. */
  private fall(m: Puller) {
    const { host } = this, { random } = host, { along, across } = onField(m.c.x, m.c.z), takes = Math.sqrt((2 * FIELD.y) / FALLS_AT);
    this.set(m, 'falling');
    // With a last look down after them.
    this.letGo(m);
    const aside = across + between(random, -2.2, 2.2), lands = out(m.side) * (FIELD.half - between(random, ...LANDS));
    m.drops = m.c.y;
    m.flies = { along: (lands - along) / takes, across: (aside - across) / takes };
    m.p.speed = Math.hypot(m.flies.along, m.flies.across);
    this.act(m, random() < 0.55 ? 'tumble' : 'panic', 'falling into the canyon');
    this.standing[m.side].splice(this.standing[m.side].indexOf(m), 1);
    host.tell(lineFor(m.c), [m.c], 'went over the edge in the tug of war', { group: 'pull-fall', plural: 'went over the edge in the tug of war' });
  }

  // --- Moving everybody -----------------------------------------------------------

  /** Towards a point, on foot. True once they are there. */
  private go(m: Puller, x: number, z: number, speed: number, dt: number) {
    const { c, p } = m, dx = x - c.x, dz = z - c.z, far = Math.hypot(dx, dz), step = Math.min(far, speed * dt);
    if (far < 0.01) { p.speed = 0; return true; }
    const nx = c.x + (dx / far) * step, nz = c.z + (dz / far) * step;
    this.host.put(p, nx, standsAt(nx, nz), nz, Math.atan2(dx, dz));
    p.speed = step === far ? 0 : speed;
    return step === far;
  }

  /** To their place, by way of the arch if they are on the other side. */
  private goRound(m: Puller, x: number, z: number, dt: number) {
    const [next] = m.way;
    if (!next) return this.go(m, x, z, m.speed, dt);
    if (this.go(m, next.x, next.z, m.speed, dt)) m.way.shift();
    m.p.speed = m.speed;
    return false;
  }

  private move(m: Puller, dt: number) {
    const { host } = this, { time, random } = host, { p, c, side } = m, age = time - m.since;
    switch (m.mode) {
      case 'run': {
        const at = this.placeOf(m);
        // With the rope over the edge there is no place for them on it. They stand there until it comes back.
        const short = FIELD.half + 0.25 - onField(at.x, at.z).along * out(side), x = short > 0 ? at.x + out(side) * short : at.x;
        if (this.goRound(m, x, at.z, dt)) {
          if (short > 0 && this.part === 'pull') { c.heading = at.heading; return this.act(m, 'wobble', 'reaching for the rope'); }
          c.heading = at.heading;
          this.set(m, this.part === 'pull' ? 'pull' : 'wait');
          this.act(m, 'stand', `ready to pull for ${SIDES[side].name}`);
        } else this.act(m, p.speed > 2.4 ? 'run' : 'walk', this.part === 'pull' ? 'running back to the rope' : `lining up for ${SIDES[side].name}`);
        return;
      }
      case 'wait': {
        const at = this.placeOf(m);
        host.put(p, at.x, at.y, at.z, at.heading);
        if (this.part === 'ready') this.pose(m, 'skid', 'taking the strain');
        else this.act(m, Math.sin(time * 0.9 + c.id * 2.4) > 0.6 ? 'cheer' : 'stand', `ready to pull for ${SIDES[side].name}`);
        return;
      }
      case 'pull': {
        if (m.fallsAt <= time && this.part === 'pull') {
          m.fallsAt = Infinity;
          this.set(m, 'down', time + between(random, ...LIES));
          return this.act(m, 'floored', 'flat on the ground');
        }
        const at = this.placeOf(m);
        // Off with the rope and everybody on the other end of it.
        if (this.part === 'drag') {
          const speed = Math.abs(this.speed);
          host.put(p, at.x, at.y, at.z, speed > 1.6 ? -at.heading : at.heading);
          p.speed = speed;
          return speed > 1.6 ? this.act(m, 'run', `running off with the rope and all of ${SIDES[1 - side].name}`) : this.pose(m, 'heave', 'pulling with all they have');
        }
        host.put(p, at.x, at.y, at.z, at.heading);
        if (this.away(m) < FIELD.half - 0.12) return this.goOver(m);
        // Their own side is going the wrong way.
        const losing = this.speed * out(side) < -0.45 || m.fallsAt < time + WOBBLES;
        this.pose(m, losing ? 'skid' : 'heave', losing ? 'losing their footing' : `pulling for ${SIDES[side].name}`);
        m.drift += (-m.drift * dt) / 14 + DRIFT * Math.sqrt((2 * dt) / 14) * normal(random);
        m.kilos += KILOS * (1 + m.form + m.drift + m.strong) * dt;
        return;
      }
      case 'down':
        if (time < m.until) return;
        if (p.pose === 'floored') {
          p.pose = 'get-up';
          m.until = time + GETS_UP;
          return;
        }
        this.set(m, 'run');
        m.speed = 3.4;
        return;
      case 'dragged': {
        const at = this.placeOf(m);
        // Whoever was down or on the way catches up with their place on the rope.
        const here = onField(c.x, c.z), goal = onField(at.x, at.z);
        const along = here.along + clamp(goal.along - here.along, -12 * dt, 12 * dt), { x, z } = inWorld(along, here.across + clamp(goal.across - here.across, -3 * dt, 3 * dt));
        const away = along * out(side), flat = away < m.drops;
        host.put(p, x, FIELD.y, z, at.heading);
        p.speed = Math.abs(this.speed);
        if (away < FIELD.half - 0.1) return this.goOver(m);
        if (flat) this.act(m, m.tumbles ? 'tumble' : 'slide', 'being dragged over the edge');
        else this.pose(m, 'skid', 'being dragged towards the edge');
        return;
      }
      case 'edge': {
        if (time < m.until) return;
        // They tip forward, and there is nothing there.
        const { along, across } = onField(c.x, c.z), { x, z } = inWorld(along - out(side) * 1.6 * dt, across);
        host.put(p, x, FIELD.y, z, facing(side));
        if (along * out(side) < FIELD.half) this.fall(m);
        return;
      }
      case 'hanging': {
        // The rope runs beside the place that they stood in.
        const over = m.along + out(side) * this.rope, up = age > SWINGS && over > FIELD.half + 0.15, k = Math.min(1, age / 0.35);
        const away = up ? over : over + (Math.min(over, FIELD.half - SLIDES) - over) * k, { x, z } = inWorld(out(side) * away, strandAt(this.plan, m.lane, away - out(side) * this.rope));
        host.put(p, x, FIELD.y + (up ? 0 : HANGS_AT * k), z, facing(side) + 0.5 * Math.sin(time * 1.1 + c.id));
        if (up && this.part !== 'fallen') {
          this.set(m, 'down', time + 0.4);
          this.letGo(m);
          p.pose = 'floored';
          p.doing = 'back on solid ground';
          host.tell(lineFor(c), [c], 'hung over the canyon by a rope, and was swung back');
          return;
        }
        p.doing = 'hanging from the rope over the canyon';
        if (time >= m.until) this.fall(m);
        return;
      }
      case 'saved': {
        if (time < m.until) return;
        // A few steps back, and then a look at what is left.
        const { across } = onField(c.x, c.z), { x, z } = inWorld(out(side) * (m.along + 0.4), across);
        if (!this.go(m, x, z, 1.5, dt)) return this.act(m, 'walk', 'backing away from the edge');
        c.heading = facing(side);
        const mood = (c.id * 5 + Math.floor((time + c.id * 0.7) / 4)) % 3;
        return this.act(m, mood === 0 ? 'sob' : mood === 1 ? 'shiver' : 'stand', 'looking down into the canyon');
      }
      case 'falling': {
        const { along, across } = onField(c.x, c.z), { x, z } = inWorld(along + m.flies.along * dt, across + m.flies.across * dt);
        // The river is as high as the sea.
        const y = m.drops - 0.5 * FALLS_AT * age * age, floor = Math.max(standsAt(x, z), -0.75);
        host.put(p, x, age > 1.5 ? Math.max(y, floor) : y, z);
        if (y > floor || age <= 1.5) return;
        p.speed = 0;
        this.act(m, 'floored', 'at the bottom of the canyon');
        this.set(m, 'out');
        host.die(p, LIES_THERE);
        return;
      }
      case 'out': return;
      case 'cheer': {
        if (this.result && m.c === this.result.places[0][0]) {
          // The strongest of them comes to the front, where everybody can see them.
          const { x, z } = inWorld(out(side) * (FIELD.half + 1.3), 0);
          if (this.go(m, x, z, 5.5, dt)) { c.heading = 0; this.act(m, 'cheer', 'cheering at the edge of the canyon'); }
          else this.act(m, 'run', 'running up to the edge to cheer');
          return;
        }
        c.heading = facing(side) + 0.5 * Math.sin(c.id * 1.7);
        this.act(m, (c.id * 7 + Math.floor((time + c.id) / 3)) % 5 === 0 ? 'strut' : 'cheer', `cheering for ${SIDES[side].name}`);
        if (p.pose === 'strut') p.speed = 0.001;
        else p.speed = 0;
      }
    }
  }

  // --- What is worth filming ---------------------------------------------------

  private scene(kind: string, who: Puller[], score: number, caption: string, lasts: number, title?: GameSpot['title']) {
    const scene = { spot: { kind, subjects: who.map((m) => m.c.id), score, caption, title }, until: this.host.time + lasts };
    this.scenes.push(scene);
    return scene;
  }

  private look() {
    const { time } = this.host, { standing } = this;
    this.scenes = this.scenes.filter((s) => s.until > time);
    const spots = this.scenes.map((s) => s.spot);
    for (const side of [0, 1] as const) {
      const team = standing[side], strong = team.reduce((a, b) => (b.kilos > a.kilos ? b : a), team[0]);
      if (!strong) continue;
      this.best[side] = strong;
      const { name } = SIDES[side];
      if (this.part === 'pull') {
        if (strong.mode === 'pull') spots.push({ kind: 'strong', subjects: [strong.c.id], score: 46, caption: `Nobody pulls harder for ${name} than ${strong.c.name}, with ${count(Math.round(strong.kilos))} kg` });
        const on = team.filter((m) => m.mode === 'pull');
        const front = on.reduce<Puller | null>((a, b) => (!a || b.along < a.along ? b : a), null), last = on.reduce<Puller | null>((a, b) => (!a || b.along > a.along ? b : a), null);
        const close = (-this.middle * out(side)) / this.need;
        if (front) spots.push({ kind: 'front', subjects: [front.c.id], score: 34 + 40 * clamp(close, 0, 1), caption: close > 0.55 ? `${front.c.name} is about to go over the edge` : `${front.c.name} is in the front row for ${name}` });
        if (last && last !== front) spots.push({ kind: 'last', subjects: [last.c.id], score: 32, caption: `${last.c.name} is the anchor of ${name}` });
        // Players like to see themselves, so one after another gets a turn.
        const named = on.filter((m) => m.c.userId);
        if (named.length) { const m = named[Math.floor(time / 6) % named.length]; spots.push({ kind: 'puller', subjects: [m.c.id], score: 38, caption: `${m.c.name} is pulling for ${name}` }); }
      }
    }
    // Their last moments, and there are more of them than one camera can follow.
    if (this.part !== 'line-up') {
      const going = this.all.filter((m) => (m.mode === 'falling' && (this.part !== 'pull' || time - m.since < 1)) || (m.mode === 'out' && time - m.since < 3));
      for (const m of going.sort((a, b) => Number(!!b.c.userId) - Number(!!a.c.userId)).slice(0, 4)) spots.push({ kind: 'fallen', subjects: [m.c.id], score: 60, caption: `${m.c.name} went into the canyon` });
    }
    this.spots = spots.sort((a, b) => b.score - a.score);
  }

  // --- One step -----------------------------------------------------------------

  step(dt: number) {
    this.direct(dt);
    for (const m of this.all) if (m.p.task === 'playing') this.move(m, dt);
    // Somebody was still up in the air when it began.
    if (this.result || this.host.time < this.looksAt) return;
    this.looksAt = this.host.time + 0.25;
    this.look();
  }

  board(): GameBoard {
    const { wins, part, round, best } = this;
    const strongest = (side: SideId) => ({
      heading: `Strongest of ${SIDES[side].name}`,
      rows: [...this.sides[side]].filter((m) => m.kilos > 0).sort((a, b) => b.kilos - a.kilos).slice(0, 3).map((m, i) => ({ rank: String(i + 1), name: m.c.name, player: m.c.userId !== null, text: `${count(Math.round(m.kilos))} kg` })),
    });
    const ahead = wins[0] === wins[1] ? (wins[0] ? 'Whoever wins this one wins' : 'Best of three rounds') : `${SIDES[wins[0] > wins[1] ? 0 : 1].name} leads`;
    return {
      name: 'Tug of war', value: `${wins[0]} : ${wins[1]}`, note: ahead, until: `Round ${round}`,
      blocks: best[0] ? [strongest(0), strongest(1)] : [],
      duel: {
        sides: [0, 1].map((s) => ({ name: SIDES[s].name, color: SIDES[s].color, people: this.standing[s as SideId].length, wins: wins[s] })) as [Duellist, Duellist],
        at: clamp(part === 'line-up' ? 0 : this.part === 'pull' ? this.middle / this.need : this.rope / this.need, -1, 1), wins: WINS,
      },
    };
  }

  facts(): PullFacts {
    return {
      most: this.most, need: this.need, sides: [this.standing[0].length, this.standing[1].length], round: this.round, wins: [...this.wins],
      rope: { along: this.part === 'pull' ? this.middle : this.rope, speed: this.speed, at: this.host.time }, drag: this.drag, best: [this.best[0]?.c.id ?? -1, this.best[1]?.c.id ?? -1],
    };
  }
}

type Duellist = NonNullable<GameBoard['duel']>['sides'][0];

const normal = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

function shuffled<T>(list: readonly T[], r: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Two crowds, one on either side of the canyon, in the order that people come. */
function meet(i: number, host: GameHost): Meeting {
  const side = (i % 2) as SideId, k = i >> 1, wide = 16, row = Math.floor(k / wide), sway = Math.sin(k * 12.9898) * 0.35;
  const { x, z } = inWorld(out(side) * (FIELD.half + 3 + (row % 26) * 1.15 + sway), ((((k * 7) % wide) - (wide - 1) / 2) * 2.05) + sway);
  return { x, y: standsAt(x, z), z, node: host.world.spots.busstation[0].node, heading: facing(side) };
}

/** Everybody goes home by bus. Only whoever is still in the air when it is called off is fetched from there. */
export const TUG_OF_WAR: GameRules = { id: 'pull', fewest: 16, home: ({ c, task }) => (task === 'playing' && c.y < FIELD.y - 0.3 ? 'beam' : 'walk'), bus: 'canyon', way: wayTo, meet, start: (host, players) => new TugOfWar(host, players) };

