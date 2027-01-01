import { CLINICS, nearestClinic } from './clinics';
import { MAX_SKILL, PRIORITY, type GameEvent, type Item, type Skill, type Vec3 } from '../../shared';
import type { Brawls } from '../brawl/brawls';
import type { Character } from '../sim/character';
import { rollLoot } from '../sim/loot';
import { between, type Rng } from '../sim/rng';
import { turnTo } from '../sim/turn';
import type { Spot } from '../sim/world';

/**
 * The medics of the clinic. When a street fight leaves somebody out cold, two of them run out with a stretcher.
 * They bring the patient round on the spot, or carry them back to a bed and see to them there. Either way the patient
 * is up long before they would have been by themselves. A medic who is alone there goes with just a bag.
 */

/** Metres per second. */
const RUN = 4.6, CARRY = 2.9, STEP = 1.9;
/** They go no further than this, along the streets. */
const FURTHEST = 150;
/** Seconds: a look at the patient, on and off the stretcher, and round to its ends. */
const LOOK = [3, 4.4] as const, LOAD = 1.4, TAKE_HOLD = 1.1, LIFT = 0.5, GET_UP = 2.4;
/** Seconds that a beginner and a master take to see to somebody in a bed, and a medic alone in the street. */
const TEND = { bed: [16, 7], alone: [24, 9] } as const;
/** Chance to bring them round without a stretcher at all. */
const ON_THE_SPOT = { least: 0.1, more: 0.6 };
/** Chance to drop them on the way. */
const BUTTERFINGERS = { most: 0.14, least: 0.02 };
/** What a patient is worth to each medic. Practice is in minutes. */
const PAY = { coins: 12, forMastery: 18, practice: 1.5, thanks: 0.08, bonus: 25 };

/** From one medic to the other, with the stretcher in between. */
export const HOLD = 2.5;
/** Height of the canvas on the ground and in their hands. */
export const CANVAS = { low: 0.1, high: 0.68 };
/** Somebody on their back has their feet where they stood, and their middle this far behind that. */
export const MIDDLE = 0.85;

export type CarePose = 'medic-stand' | 'medic-walk' | 'medic-run' | 'tend' | 'bear' | 'bear-run' | 'limp' | 'down' | 'out-cold' | 'get-up' | 'cheer';

type Point = { x: number; z: number };
const CLINIC_NUMBERS = CLINICS.map((_, i) => i);

/** Someone on a rescue, as a medic or as the patient. While this exists it moves them. */
export interface Care {
  c: Character;
  crew: Crew;
  part: 'medic' | 'patient';
  pose: CarePose;
  /** Metres per second right now. */
  speed: number;
}

type Phase =
  /** On the way there. */
  | 'running'
  /** Kneeling beside the patient, and what may follow from that. */
  | 'looking' | 'treating'
  | 'loading' | 'taking-hold' | 'carrying' | 'dropped'
  | 'unloading' | 'tending'
  /** The patient is getting up. */
  | 'rising';

export interface Crew {
  id: number;
  patient: Character;
  /** The first one leads the way. */
  medics: Care[];
  phase: Phase;
  since: number;
  until: number;
  /** When they set off. */
  began: number;
  /** Where the leader has walked, for the other to follow. */
  trail: Point[];
  /** Where the stretcher stands, or null while they hold it between them. */
  stretcher: (Vec3 & { yaw: number }) | null;
  /** The patient lies with their head towards the leader, because turning them round would take longer. */
  headFirst: boolean;
  /** Where everyone was when this phase began, and where they go in it. */
  moves: { c: Character; from: Vec3 & { heading: number }; to: Vec3 & { heading: number } }[];
  bed: Spot | null;
  /** The cameras have been told that they are on their way. */
  seen: boolean;
  /** Metres still to go when somebody loses their grip. */
  slipsAt: number;
}

/** What the clinic needs from the town. */
export interface Host {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  skill(c: Character, s: Skill): number;
  gain(c: Character, s: Skill, minutes: number): void;
  /** Awake, and not in the middle of something else. */
  isFree(c: Character): boolean;
  /** Is this open ground, where somebody can kneel? */
  isOpen(x: number, z: number): boolean;
  nodeBy(x: number, z: number): number;
  wayTo(c: Character, node: number): number;
  send(c: Character, node: number, way: Vec3[], hurry: number): void;
  /** Along the way that `send` gave them. True once they are there. */
  stride(c: Character, dt: number): boolean;
  put(c: Character, x: number, y: number, z: number, heading: number): void;
  /** Back to their own life, from where they are. */
  resume(c: Character): void;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  note(c: Character, text: string): void;
  moment(who: Character[], caption: string, score: number): void;
  find(c: Character, item: Item, where: string): void;
}

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export class Clinic {
  crews: Crew[] = [];
  private count = 0;
  private lookAt = 0;
  /** When each medic last went out. */
  private turns = new Map<number, number>();

  constructor(private host: Host, private brawls: Brawls, private beds: Spot[]) {}

  // --- Setting off --------------------------------------------------------

  step(dt: number) {
    const { time } = this.host;
    if (time >= this.lookAt) {
      this.lookAt = time + 1;
      this.answer();
    }
    for (const crew of [...this.crews]) this.live(crew, dt);
  }

  /** Somebody is lying in the street, and there are medics who can be there in time. */
  private answer() {
    const { host, brawls } = this;
    const lying = brawls.lying.filter(({ c }) => !this.crews.some((o) => o.patient === c));
    if (!lying.length) return;
    let ready = host.characters.filter((c) => c.activity === 'heal' && c.phase === 'doing' && !c.finds.length && host.isFree(c));
    // Players before the others, and of those whoever has waited longest.
    const last = (c: Character) => this.turns.get(c.id) ?? -Infinity;
    ready.sort((a, b) => Number(!!b.userId) - Number(!!a.userId) || (last(a) === last(b) ? a.id - b.id : last(a) - last(b)));
    // Players who have been hit come first as well.
    for (const { c: patient, until } of lying.sort((a, b) => Number(!!b.c.userId) - Number(!!a.c.userId))) {
      if (!ready.length) return;
      const node = host.nodeBy(patient.x, patient.z);
      // Two of the same clinic go together. Better two from further away than one, and otherwise the nearest.
      const teams = CLINIC_NUMBERS.flatMap((i) => {
        const team = ready.filter((c) => nearestClinic(c) === i).slice(0, this.beds.length ? 2 : 1);
        return team.length ? [{ team, far: host.wayTo(team[0], node) }] : [];
      }).sort((a, b) => b.team.length - a.team.length || a.far - b.far);
      const found = teams.find(({ team, far }) => {
        const takes = far / RUN + LOOK[1] + (team.length > 1 ? LOAD * 2 + TAKE_HOLD + far / CARRY + this.slowness(team, TEND.bed) : this.slowness(team, TEND.alone));
        return far <= FURTHEST && host.time + takes + 5 <= until;
      });
      if (!found) continue;
      ready = ready.filter((c) => !found.team.includes(c));
      this.setOff(patient, found.team, node);
    }
  }

  private setOff(patient: Character, team: Character[], node: number) {
    const { host } = this, { time } = host;
    const crew: Crew = { id: ++this.count, patient, medics: [], phase: 'running', since: time, until: Infinity, began: time, trail: [], stretcher: null, headFirst: false, moves: [], bed: null, seen: false, slipsAt: -1 };
    crew.medics = team.map((c) => (c.care = { c, crew, part: 'medic', pose: 'medic-run', speed: 0 }));
    for (const c of team) this.turns.set(c.id, time);
    const [lead, mate] = team;
    crew.trail = mate ? [at(mate), at(lead)] : [];
    const { side } = this.around(patient);
    host.send(lead, node, [{ ...side(0.05, 0.62), y: patient.y }], RUN / lead.walkSpeed);
    this.crews.push(crew);
    // With a stretcher, it is worth seeing once they both have hold of it.
    if (!mate) host.moment([lead], `${lead.name} is on the way to help ${patient.name}`, 54 + players(patient, lead));
  }

  /** From 0 to 1: how good they are together. The first hundred points count for a third of it, so that practice shows. */
  private mastery(crew: Character[]) { return Math.sqrt(crew.reduce((n, c) => n + this.host.skill(c, 'Healing'), 0) / crew.length / MAX_SKILL); }
  private slowness(crew: Character[], [beginner, master]: readonly [number, number]) { return mix(beginner, master, this.mastery(crew)); }

  /** Places beside somebody who lies on the ground: `along` them from the middle to the feet, and `out` to the side with the most room. */
  private around(p: Character) {
    const { sin, cos } = Math, a = p.heading, middle = { x: p.x - sin(a) * MIDDLE, z: p.z - cos(a) * MIDDLE };
    const beside = (hand: number) => (along: number, out: number) => ({ x: middle.x + sin(a) * along + cos(a) * out * hand, z: middle.z + cos(a) * along - sin(a) * out * hand });
    const right = beside(1), left = beside(-1), room = (side: typeof right) => [0.6, 1, 1.4].filter((o) => { const q = side(0, o); return this.host.isOpen(q.x, q.z); }).length;
    // The stretcher needs more room than a medic on their knees.
    return room(right) > room(left) ? { middle, side: left, other: right } : { middle, side: right, other: left };
  }

  // --- On the way ---------------------------------------------------------

  private begin(crew: Crew, phase: Phase, lasts = Infinity) {
    crew.phase = phase;
    crew.since = this.host.time;
    crew.until = crew.since + lasts;
    crew.moves = [];
  }

  private live(crew: Crew, dt: number) {
    const { host } = this, { time, random } = host;
    const { patient, medics } = crew, [lead, mate] = medics, team = medics.map((m) => m.c);
    const over = time >= crew.until;
    // Woken by somebody else, or carried off by something bigger.
    if (!patient.care && patient.brawl?.task !== 'out' && crew.phase !== 'rising') return this.disband(crew);
    switch (crew.phase) {
      case 'running': {
        const there = this.lead(crew, dt, 'bear-run', 'medic-run');
        if (mate && !crew.seen && this.holds(crew)) {
          crew.seen = true;
          host.moment([lead.c], `${names(team)} are off with the stretcher to pick up ${patient.name}`, 54 + players(patient, ...team));
        }
        if (!there) return;
        // Now they won't wake by themselves.
        this.brawls.hold(patient);
        this.begin(crew, 'looking', between(random, ...LOOK));
        const { middle, side, other } = this.around(patient);
        if (!mate) { crew.until = time + this.slowness(team, TEND.alone); crew.phase = 'treating'; return; }
        const down = other(0, 0.85);
        crew.stretcher = { ...down, y: patient.y, yaw: patient.heading };
        // One beside them, and the other at their head.
        this.go(crew, lead.c, side(0.05, 0.62), middle);
        this.go(crew, mate.c, side(-1.45, 0.1), middle);
        return;
      }
      case 'looking': case 'treating':
        this.settle(crew, 1.5, 'tend');
        if (!over) return;
        if (crew.phase === 'treating' || random() < ON_THE_SPOT.least + ON_THE_SPOT.more * this.mastery(team)) return this.wake(crew);
        return this.load(crew);
      case 'loading':
        this.settle(crew, LOAD, 'tend');
        if (over) this.takeHold(crew);
        return;
      case 'taking-hold': {
        this.settle(crew, TAKE_HOLD, 'bear');
        const up = Math.max(0, (time - crew.since - TAKE_HOLD) / LIFT);
        if (up > 0) this.lift(crew, Math.min(1, up));
        if (over) this.carry(crew);
        return;
      }
      case 'carrying': {
        const there = this.lead(crew, dt, 'bear', 'bear');
        this.lie(crew);
        if (!there && lengthOf(lead.c) < crew.slipsAt) return this.drop(crew);
        if (there) this.unload(crew);
        return;
      }
      case 'dropped': {
        const u = Math.min(1, (time - crew.since) / 0.35);
        patient.y = mix(crew.moves[0].from.y, crew.moves[0].to.y, u * u);
        for (const m of medics) { this.still(m, u < 1 ? 'bear' : 'medic-stand'); m.c.heading = turnTo(m.c.heading, towards(m.c, crew.stretcher!), dt * 8); }
        if (over) this.load(crew, true);
        return;
      }
      case 'unloading':
        this.settle(crew, LOAD, 'medic-walk');
        if (!over) return;
        patient.care!.pose = 'limp';
        this.begin(crew, 'tending', this.slowness(team, TEND.bed) * between(random, 0.9, 1.2));
        return;
      case 'tending':
        for (const m of medics) this.still(m, 'tend');
        // As they will be when they get up.
        if (time > crew.until - 0.6) patient.care!.pose = 'out-cold';
        if (over) this.wake(crew);
        return;
      case 'rising': {
        const { care } = patient, u = Math.min(1, (time - crew.since) / GET_UP);
        for (const m of medics) this.still(m, u > 0.75 ? 'cheer' : 'tend');
        if (care) {
          care.pose = 'get-up';
          // Off the bed as their hips come up.
          const { from, to } = crew.moves[0], k = Math.min(1, Math.max(0, (u - 0.28) / 0.3));
          patient.y = mix(from.y, to.y, k * k * (3 - 2 * k));
        }
        if (over) this.finish(crew);
      }
    }
  }

  /** The first one along their way, and the other behind them. */
  private lead(crew: Crew, dt: number, together: CarePose, alone: CarePose): boolean {
    const [lead, mate] = crew.medics, { c } = lead;
    // They don't start out side by side. Whoever is in front waits a little for the other end of the stretcher.
    const waits = mate && gap(mate.c, c) > HOLD + 0.25 ? 0.4 : 1;
    const there = this.host.stride(c, dt * waits);
    lead.speed = c.moving ? c.walkSpeed * c.pace * c.hurry * waits : 0;
    lead.pose = mate ? together : alone;
    if (!mate) return there;
    const { trail } = crew;
    if (gap(trail.at(-1)!, c) > 0.12) trail.push(at(c));
    // Along the trail, until the stretcher fits between them. They set off from different places, so at first the second one catches up.
    const m = mate.c, before = at(m);
    // The leader has run right past the other one: no need to go the long way round.
    if (gap(m, c) <= HOLD && lengthOf({ ...at(m), route: trail }) > HOLD * 1.6) trail.splice(0, trail.length - 1);
    let left = (c.walkSpeed * c.hurry) * 1.5 * dt;
    while (left > 0 && trail.length > 1 && gap(m, c) > HOLD) {
      const d = gap(m, trail[0]);
      if (d < 0.02) { trail.shift(); continue; }
      const step = Math.min(left, d, gap(m, c) - HOLD + 0.001);
      m.x += ((trail[0].x - m.x) / d) * step;
      m.z += ((trail[0].z - m.z) / d) * step;
      left -= step;
      if (step >= d) trail.shift();
    }
    // With somebody on the stretcher they walk round each other, rather than past.
    const near = gap(m, c);
    if (crew.phase === 'carrying' && near > 0.1 && near < HOLD) {
      const step = Math.min(HOLD - near, c.walkSpeed * c.hurry * 1.5 * dt);
      m.x += ((m.x - c.x) / near) * step;
      m.z += ((m.z - c.z) / near) * step;
    }
    // Up a kerb a moment after the leader.
    m.y += (c.y - m.y) * Math.min(1, dt * 5);
    mate.speed = dt ? gap(before, m) / dt : 0;
    const apart = gap(m, c);
    mate.pose = this.holds(crew) ? together : 'medic-run';
    if (apart > 0.1) m.heading = turnTo(m.heading, towards(m, c), dt * 8);
    return there;
  }

  /** Whether the stretcher is between the two of them. */
  holds({ medics: [lead, mate], stretcher }: Crew) { return !!mate && !stretcher && Math.abs(gap(lead.c, mate.c) - HOLD) < 0.45; }

  /** In a straight line to somewhere close by, over the first seconds of this phase. */
  private go(crew: Crew, c: Character, to: Point & { y?: number }, face: Point | number) {
    const heading = typeof face === 'number' ? face : towards(to, face);
    crew.moves.push({ c, from: { x: c.x, y: c.y, z: c.z, heading: c.heading }, to: { x: to.x, y: to.y ?? c.y, z: to.z, heading } });
  }

  /** Everybody moves to where they are going in this phase. Medics who have arrived do `then`. */
  private settle(crew: Crew, seconds: number, then: CarePose) {
    const { host } = this, age = host.time - crew.since;
    for (const { c, from, to } of crew.moves) {
      const care = c.care;
      if (!care) continue;
      const far = gap(from, to), takes = care.part === 'patient' ? seconds : Math.min(seconds, Math.max(0.3, far / STEP));
      const u = Math.min(1, age / takes), k = u * u * (3 - 2 * u);
      // Patients are lifted over the edge of the bed.
      const hop = care.part === 'patient' ? 0.22 * Math.sin(Math.PI * u) : 0;
      const heading = care.part === 'patient' ? turnTo(from.heading, to.heading, k * Math.PI) : u < 0.7 && far > 0.4 ? towards(from, to) : to.heading;
      host.put(c, mix(from.x, to.x, k), mix(from.y, to.y, k) + hop, mix(from.z, to.z, k), care.part === 'patient' ? heading : turnTo(c.heading, heading, 0.45));
      if (care.part === 'patient') continue;
      care.speed = u < 1 && far > 0.1 ? far / takes : 0;
      care.pose = care.speed ? 'medic-walk' : then;
    }
    for (const m of crew.medics) if (!crew.moves.some((o) => o.c === m.c)) this.still(m, then);
  }

  private still(m: Care, pose: CarePose) {
    m.speed = 0;
    m.pose = pose;
  }

  // --- With the stretcher -------------------------------------------------

  /** Where the patient's feet are on the stretcher, and which way they point. */
  private onIt(crew: Crew, x: number, z: number, yaw: number, y: number) {
    const heading = yaw + (crew.headFirst ? Math.PI : 0);
    return { x: x + Math.sin(heading) * MIDDLE, y, z: z + Math.cos(heading) * MIDDLE, heading };
  }

  /** Onto the stretcher, from the street where they lie. */
  private load(crew: Crew, again = false) {
    const { patient, medics } = crew;
    if (!patient.care) {
      this.brawls.drop(patient);
      patient.moving = false;
      patient.care = { c: patient, crew, part: 'patient', pose: 'limp', speed: 0 };
    }
    const { x, y, z, yaw } = crew.stretcher!;
    this.begin(crew, 'loading', LOAD + (again ? 1 : 0));
    const spot = this.onIt(crew, x, z, yaw, y + CANVAS.low);
    this.go(crew, patient, spot, spot.heading);
    if (again) medics.forEach(({ c }, i) => this.go(crew, c, { x: x + Math.cos(yaw) * (i ? -0.75 : 0.75), y, z: z - Math.sin(yaw) * (i ? -0.75 : 0.75) }, { x, z }));
    else this.host.moment([medics[0].c, patient], `${medics.map((m) => m.c.name).join(' and ')} are lifting ${patient.name} onto the stretcher`, 57 + players(patient, ...medics.map((m) => m.c)));
  }

  /** Round to the ends of it, and up. */
  private takeHold(crew: Crew) {
    const { host, beds } = this, { patient, medics: [lead, mate] } = crew, s = crew.stretcher!;
    // The bed that nobody is in or on the way to.
    const taken = (b: Spot) => this.crews.filter((o) => o.bed === b).length;
    // At the nearest clinic that has one.
    const ways = new Map<number, number>();
    const far = (b: Spot) => { const i = nearestClinic(b); if (!ways.has(i)) ways.set(i, host.wayTo(lead.c, b.node)); return ways.get(i)!; };
    crew.bed ??= beds.reduce((a, b) => (taken(b) < taken(a) || (taken(b) === taken(a) && far(b) < far(a)) ? b : a));
    // The leader takes the end that is nearer to home.
    const end = (yaw: number) => ({ x: s.x + (Math.sin(yaw) * HOLD) / 2, y: s.y, z: s.z + (Math.cos(yaw) * HOLD) / 2 });
    const turned = s.yaw + Math.PI, ahead = this.homeward(crew, s);
    const yaw = Math.cos(s.yaw - ahead) >= Math.cos(turned - ahead) ? s.yaw : turned;
    if (yaw !== s.yaw) crew.headFirst = !crew.headFirst;
    crew.stretcher = { ...s, yaw };
    this.begin(crew, 'taking-hold', TAKE_HOLD + LIFT);
    this.go(crew, lead.c, end(yaw), yaw);
    this.go(crew, mate.c, end(yaw + Math.PI), yaw);
    host.put(patient, patient.x, patient.y, patient.z, patient.heading);
  }

  /** Which way the first few steps of the way home go. */
  private homeward(crew: Crew, from: Point) {
    const { host } = this, { c } = crew.medics[0], { bed } = crew;
    host.send(c, bed!.node, [], CARRY / c.walkSpeed);
    const next = c.route.find((p) => gap(p, from) > 1.5) ?? bed!;
    c.route = [];
    return towards(from, next);
  }

  private lift(crew: Crew, u: number) {
    const s = crew.stretcher!;
    const y = mix(s.y + CANVAS.low, s.y + CANVAS.high, u * u * (3 - 2 * u));
    crew.patient.y = y;
  }

  private carry(crew: Crew) {
    const { host } = this, { random } = host, { medics: [lead, mate], bed } = crew, team = [lead.c, mate.c];
    this.begin(crew, 'carrying');
    crew.stretcher = null;
    crew.trail = [at(mate.c), at(lead.c)];
    // To the foot of the bed.
    const foot = { x: bed!.x + Math.sin(bed!.heading) * 1.5, y: lead.c.y, z: bed!.z + Math.cos(bed!.heading) * 1.5 };
    host.send(lead.c, bed!.node, [foot], CARRY / lead.c.walkSpeed);
    const slips = random() < mix(BUTTERFINGERS.most, BUTTERFINGERS.least, this.mastery(team));
    // Once is enough, and nobody drops anybody inside the clinic.
    crew.slipsAt = slips && crew.slipsAt < 0 ? between(random, 0.35, 0.85) * lengthOf(lead.c) : 0;
    host.moment([crew.patient], `${names(team)} are carrying ${crew.patient.name} to the clinic`, 56 + players(crew.patient, ...team));
  }

  /** The patient goes along between the two. */
  private lie(crew: Crew) {
    const { medics: [lead, mate], patient } = crew;
    const yaw = towards(mate.c, lead.c), spot = this.onIt(crew, (lead.c.x + mate.c.x) / 2, (lead.c.z + mate.c.z) / 2, yaw, (lead.c.y + mate.c.y) / 2 + CANVAS.high);
    this.host.put(patient, spot.x, spot.y, spot.z, spot.heading);
    patient.care!.pose = 'limp';
    patient.care!.speed = lead.speed;
  }

  /** The canvas is on the ground again before anybody is back on it. */
  private lay(crew: Crew) {
    const { medics: [lead, mate] } = crew;
    crew.stretcher = { x: (lead.c.x + mate.c.x) / 2, y: (lead.c.y + mate.c.y) / 2, z: (lead.c.z + mate.c.z) / 2, yaw: towards(mate.c, lead.c) };
    lead.c.route = [];
    crew.patient.care!.speed = 0;
    return crew.stretcher;
  }

  private drop(crew: Crew) {
    const { host } = this, { patient, medics } = crew, [lead, mate] = medics;
    this.begin(crew, 'dropped', 2.4);
    crew.slipsAt = 0;
    const { x, y, z, yaw } = this.lay(crew);
    // Off one side of it.
    const { heading } = patient, side = host.random() < 0.5 ? 1 : -1;
    host.put(patient, patient.x + Math.cos(yaw) * 0.55 * side, patient.y, patient.z - Math.sin(yaw) * 0.55 * side, heading);
    crew.moves = [{ c: patient, from: { x, y: patient.y, z, heading }, to: { x, y, z, heading } }];
    host.emit(PRIORITY.progress, 'rescue', [lead.c], `and ${mate.c.name} dropped ${patient.name} on the way to the clinic`);
    host.note(mate.c, `dropped ${patient.name} on the way to the clinic`);
    host.moment([patient, lead.c], `${lead.c.name} and ${mate.c.name} have dropped ${patient.name}`, 66 + players(patient, lead.c, mate.c));
  }

  private unload(crew: Crew) {
    const { patient, medics: [lead, mate] } = crew, bed = crew.bed!;
    this.lay(crew);
    // It stands on the floor in front of the bed, and the patient comes off it feet first or not.
    this.begin(crew, 'unloading', LOAD);
    this.go(crew, patient, bed, bed.heading);
    const floor = lead.c.y, middle = { x: bed.x - Math.sin(bed.heading) * MIDDLE, z: bed.z - Math.cos(bed.heading) * MIDDLE };
    [lead, mate].forEach(({ c }, i) => this.go(crew, c, { x: middle.x + Math.cos(bed.heading) * (i ? -0.8 : 0.8), y: floor, z: middle.z - Math.sin(bed.heading) * (i ? -0.8 : 0.8) }, middle));
  }

  // --- On their feet again ------------------------------------------------

  private wake(crew: Crew) {
    const { brawls } = this, { patient, bed } = crew;
    this.begin(crew, 'rising', GET_UP);
    if (!patient.care) return brawls.wake(patient);
    const { x, y, z, heading } = patient;
    crew.moves = [{ c: patient, from: { x, y, z, heading }, to: { x, y: bed ? crew.medics[0].c.y : y, z, heading } }];
  }

  private finish(crew: Crew) {
    const { host } = this, { random } = host, { patient, medics } = crew, team = medics.map((m) => m.c);
    const took = Math.round(host.time - crew.began), inBed = !!patient.care;
    const mastery = this.mastery(team);
    for (const c of team) {
      c.coins += Math.round((PAY.coins + PAY.forMastery * mastery) * between(random, 0.8, 1.2));
      host.gain(c, 'Healing', PAY.practice);
      c.cheerUntil = host.time + 2;
    }
    const what = `had ${patient.name} back on their feet in ${took} seconds`;
    host.emit(team.some((c) => c.userId) || patient.userId ? PRIORITY.milestone : PRIORITY.progress, 'rescue', [team[0]], team[1] ? `and ${team[1].name} ${what}` : what);
    if (team[1]) host.note(team[1], what);
    host.note(patient, `was patched up by ${names(team)}${inBed ? ' at the clinic' : ' on the spot'}`);
    host.moment([patient, team[0]], `${patient.name} is back on their feet, thanks to ${names(team)}`, 58 + players(patient, ...team));
    const lucky = team[Math.floor(random() * team.length)];
    if (random() < PAY.thanks) host.find(lucky, rollLoot(random, PAY.bonus * mastery), `in a thank-you parcel from ${patient.name}`);
    this.disband(crew);
  }

  /** Everybody goes back to what they were doing. */
  private disband(crew: Crew) {
    this.crews = this.crews.filter((o) => o !== crew);
    const { patient, medics } = crew;
    if (patient.brawl) this.brawls.letGo(patient);
    for (const { c } of [...medics, ...(patient.care ? [patient.care] : [])]) {
      if (c.care?.crew !== crew) continue;
      const lying = c === patient;
      c.care = null;
      // From the stretcher or the bed, back down to where the medics stand.
      this.host.put(c, c.x, lying ? medics[0].c.y : c.y, c.z, c.heading);
      this.host.resume(c);
    }
  }

  /** Something bigger has come for one of them. They carry on from here afterwards. */
  leave(c: Character) { this.disband(c.care!.crew); }

  // --- Telling others -----------------------------------------------------

  /** Stretchers that can be seen: in the hands of two medics, or standing somewhere. */
  get stretchers(): StretcherStatus[] {
    return this.crews.filter((o) => o.medics.length > 1 && (o.stretcher || this.holds(o))).map(({ id, medics: [lead, mate], stretcher, phase, since }) => ({
      id, ids: [lead.c.id, mate.c.id], at: stretcher && { ...stretcher }, liftsAt: phase === 'taking-hold' ? since + TAKE_HOLD : null,
    }));
  }

  /** Reads after "Rook is". */
  describe({ c, crew, part }: Care): string {
    const { patient, medics, phase } = crew, who = part === 'patient' ? names(medics.map((m) => m.c)) : patient.name;
    if (part === 'patient') switch (phase) {
      case 'rising': return 'getting back up';
      case 'tending': return `being patched up by ${who}`;
      case 'dropped': return `on the ground again, thanks to ${who}`;
      default: return `on a stretcher, carried by ${who}`;
    }
    switch (phase) {
      case 'running': return `running to pick up ${who}`;
      case 'loading': case 'taking-hold': return `lifting ${who} onto a stretcher`;
      case 'carrying': case 'unloading': return `carrying ${who} to the clinic`;
      case 'dropped': return `apologising to ${who}`;
      case 'rising': return `helping ${who} up`;
      default: return c === medics[0].c ? `patching up ${who}` : `helping ${medics[0].c.name} patch up ${who}`;
    }
  }
}

export interface StretcherStatus {
  id: number;
  /** The two who carry it. The first one is in front. */
  ids: [number, number];
  /** Where it stands, or null while they hold it. */
  at: (Vec3 & { yaw: number }) | null;
  /** The game time at which it leaves the ground, if that is about to happen. */
  liftsAt: number | null;
}
/** Where a stretcher stands, or is on its way up to their hands. Null once they carry it. */
export function stretcherAt({ at, liftsAt }: StretcherStatus, time: number): (Vec3 & { yaw: number }) | null {
  if (!at) return null;
  const u = liftsAt === null ? 0 : Math.min(1, Math.max(0, (time - liftsAt) / LIFT));
  return { ...at, y: at.y + (CANVAS.high - CANVAS.low) * u * u * (3 - 2 * u) };
}

const at = ({ x, z }: Point): Point => ({ x, z });
const names = (team: Character[]) => team.map((c) => c.name).join(' and ');
const players = (...all: Character[]) => (all.some((c) => c.userId) ? 8 : 0);
function lengthOf({ x, z, route }: Point & { route: readonly Point[] }) {
  let length = 0, from: Point = { x, z };
  for (const p of route) { length += gap(from, p); from = p; }
  return length;
}
