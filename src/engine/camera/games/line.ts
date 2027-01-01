import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import { clearView } from '../../sim/world';
import { aboveGround, openAir, type Pose, type Rig, type Surroundings } from '../rigs';
import { groundHeight } from '../../view/terrain';
import { Dolly, Level } from '../steady';

/**
 * How people are filmed who all run the same way: the bull run, the town race, the run of the triathlon, and the cheese roll.
 * Whoever a shot is about, the first of the line belongs in the picture too. So the camera either backs away in front of all of them,
 * or comes after them from behind, a little above their heads, and keeps an even pace however much they weave and hop.
 */
export interface Way {
  /** Metres along, metres to the right of the middle, and metres above the ground there. */
  at(s: number, u: number, up: number): Vec3;
  /** Where somebody is on it, if they are. `about` says which round, where there are several. */
  find(p: Person, about?: number): { s: number; u: number; up: number } | null;
  /** From one place to another, where that isn't simply the difference. */
  between?(from: number, to: number): number;
  /** How far from the middle a camera may be. */
  half: number;
  /** Keeps a camera where there is room for it: how far along it may be, and how high. */
  eye?(s: number, up: number, subject: number): { s: number; up: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const apart = (way: Way, from: number, to: number) => way.between?.(from, to) ?? to - from;

/** Somebody's place on the way, kept up with at an even pace. */
export function keepUp(way: Way, s: Surroundings, id: number, seconds = 0.6, about?: () => number) {
  const from = way.find(s.people[id], about?.()) ?? { s: 0, u: 0, up: 0 }, along = new Dolly(from.s, seconds), across = new Level(from.u), high = new Level(from.up, 0.8);
  return (dt: number) => {
    const next = way.find(s.people[id], about ? along.at : undefined);
    return next ? { s: along.to(along.at + apart(way, along.at, next.s), dt), u: across.to(next.u, dt), up: high.to(next.up, dt) } : { s: along.at, u: across.at, up: high.at };
  };
}

export interface LineOptions {
  /** Metres from whom it is about, to the side, up, and how far past them it looks. */
  far?: number; side: number; up?: number; fov?: number; look?: number;
  /** How far along the first of the line is now. Left out where there is no front, such as round a ring. */
  front?: () => number;
  /** How far ahead of the first the camera stays. */
  room?: number;
  /** Where the first is across the way, on one that is wide enough for them to be out of the picture on one side. */
  across?: () => number;
  about?: () => number;
}
/** The camera stays this far ahead of the first, where the way is narrow, and never further than this from whom it is about. */
const ROOM = 6, FARTHEST = 27;

/** The middle between somebody and the first of the line, across the way. */
function between(o: LineOptions, u: number) {
  const mid = () => (o.across ? (u + o.across()) / 2 : u), over = new Level(mid(), 1.2);
  return (now: number, dt: number) => { u = now; return o.across ? over.to(mid(), dt) : u; };
}

/** Backs away in front of the whole line and looks back at somebody, with everybody ahead of them in the picture as well. */
export function aheadOfLine(way: Way, s: Surroundings, id: number, o: LineOptions): Rig {
  const far = o.far ?? 8.2, track = keepUp(way, s, id, 0.6, o.about), first = track(0), lead = new Dolly(o.front ? Math.max(-far, apart(way, first.s, o.front())) : -far, 1.1, 60);
  const middle = between(o, first.u);
  let high: Level | null = null;
  return {
    move(t, dt, out) {
      const p = track(dt), u = middle(p.u, dt), ahead = lead.to(o.front ? Math.max(-far, apart(way, p.s, o.front())) : -far, dt);
      const more = Math.min(FARTHEST, far + (Math.max(far, ahead + (o.room ?? ROOM)) - far) * ease((ahead + 3) / 6)) - far;
      const lift = Math.min(3, more * 0.2), eye = { s: p.s + far + more, up: (o.up ?? 3) + (high ??= new Level(lift, 2.5)).to(lift, dt) }, free = way.eye?.(eye.s, eye.up, p.s) ?? eye;
      set(out.eye, way.at(free.s, clamp(u * (o.across ? 0.8 : 0.3) + o.side * (1 + t * 0.03), -way.half, way.half), free.up));
      aboveGround(out.eye, 0.5);
      set(out.at, way.at(p.s - (o.look ?? 1.5) + more * 0.45, u * (o.across ? 1 : 0.4), 1 + p.up * 0.6));
      out.fov = o.fov ?? 51;
    },
  };
}

/** Comes after somebody, and sees over them to everybody who is further ahead. */
export function behindLine(way: Way, s: Surroundings, id: number, o: LineOptions): Rig {
  const track = keepUp(way, s, id, 0.6, o.about), middle = between(o, track(0).u);
  return {
    move(t, dt, out) {
      const p = track(dt), u = middle(p.u, dt), eye = { s: p.s - (o.far ?? 8.6), up: (o.up ?? 4) + t * 0.06 }, free = way.eye?.(eye.s, eye.up, p.s) ?? eye;
      set(out.eye, way.at(free.s, clamp(u * (o.across ? 0.8 : 0.3) + o.side * (1 + t * 0.03), -way.half, way.half), free.up));
      aboveGround(out.eye, 0.5);
      set(out.at, way.at(p.s + (o.look ?? 3), u * (o.across ? 1 : 0.5), 0.9 + p.up * 0.6));
      out.fov = o.fov ?? 54;
    },
  };
}

/** With somebody in the line. Whoever has a long crowd ahead of them is seen from behind, or the camera would stand in the middle of it. */
export function inLine(way: Way, s: Surroundings, id: number, o: LineOptions & { behind?: number; /** With the first further ahead than this, always from behind. */ long?: number; /** How far back and how high it is from behind. */ back?: { far: number; up: number } }): Rig {
  const p = way.find(s.people[id], o.about?.()), lead = p && o.front ? apart(way, p.s, o.front()) : 0;
  return lead > (o.long ?? 12.5) || s.random() < (o.behind ?? 0.4) ? behindLine(way, s, id, { ...o, far: o.back?.far, up: o.back?.up, look: undefined, fov: undefined }) : aheadOfLine(way, s, id, o);
}

/** Where everybody is on the way: the last of them, leaving out the few who are far behind, and the first. `least` is a length that is always shown. */
export function endsOf(way: Way, s: Surroundings, front: () => number, least = 8): () => { back: number; front: number } {
  let long = least, asked = -Infinity;
  return () => {
    const first = front();
    // It looks at everybody, so not in every frame.
    if (s.time() - asked > 0.4) {
      asked = s.time();
      const gaps = s.people.flatMap((p) => { const on = p.inEvent && p.visible && way.find(p, first); return on ? [apart(way, on.s, first)] : []; }).filter((gap) => gap > -2 && gap < 90).sort((a, b) => a - b);
      long = Math.max(least, gaps[Math.floor(gaps.length * 0.9)] ?? 0);
    }
    return { back: first - long, front: first };
  };
}

/** More metres of a line than this don't fit, unless people were to be dots, so a longer one is shown from the front to there: along the way, and from the side, where it lies across the picture. */
const LONGEST = 60, ACROSS = 58;
const STEEP = Math.PI / 180;
/** Width over height of the main picture, which shares the screen with the panels. */
export const MAIN_SHAPE = 1.44;
/** Seconds of the shot for which the view is looked at beforehand. */
const AHEAD = [0, 2, 4, 6];

/** Is the land between the two lower than the line of sight? */
function noHill(a: Vec3, b: Vec3): boolean {
  for (let u = 0; u < 0.95; u += 0.05) if (groundHeight(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) > a.y + (b.y - a.y) * u) return false;
  return true;
}

/** From high over the way, looking along the line: on ahead of it (`dir` 1), or behind it (-1). */
function along(way: Way, dir: number, high: number) {
  return (back: number, front: number, t: number, out: Pose) => {
    const long = Math.min(LONGEST, front - back), near = 9 + long * 0.2, up = (7.5 + long * 0.2) * high + t * 0.25, s = dir > 0 ? front + near : front - long - near;
    set(out.eye, way.at(s, 0, up));
    // Halfway between how far down it has to look for the nearest and for the furthest of them.
    const low = Math.atan2(up - 1, near), flat = Math.atan2(up - 1, near + long), down = (low + flat) / 2;
    set(out.at, way.at(s - dir * (up / Math.tan(down)), 0, 0));
    out.fov = clamp((low - flat) / STEEP + 20, 44, 58);
    return !way.eye || way.eye(s, up, front).up > up - 0.5 && Math.abs(way.eye(s, up, front).s - s) < 0.5;
  };
}
/** From the air beside the line, `angle` away from straight ahead of it. */
function aside(way: Way, angle: number, heading: number) {
  return (back: number, front: number, t: number, out: Pose) => {
    const long = Math.min(ACROSS, front - back), far = 15 + long * 0.62, mid = way.at(front - long / 2, 0, 1), a = heading + angle + t * 0.015;
    out.eye.set(mid.x + Math.sin(a) * far, mid.y + far * 0.62, mid.z + Math.cos(a) * far);
    set(out.at, mid);
    out.fov = 50;
    return true;
  };
}

/**
 * Everybody in one picture, from the last to the first, from the air: it flies on ahead of them, comes after them, or goes along beside them.
 * Gives back nothing where houses, trees or a bridge would be in between. `pace` is how many metres they come in a second.
 */
export function everybody(way: Way, s: Surroundings, ends: () => { back: number; front: number }, pace: number): Rig | null {
  const now = ends(), ahead = way.at(now.front, 0, 0), last = way.at(now.front - Math.min(ACROSS, now.front - now.back), 0, 0), heading = Math.atan2(ahead.x - last.x, ahead.z - last.z);
  const long = now.front - now.back, pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 50 };
  const lens = new THREE.PerspectiveCamera(50, MAIN_SHAPE, 0.1, 500), at = new THREE.Vector3();
  // All that can be in the way from any of these places, out of the many thousands of things in the world.
  const line = Array.from({ length: 12 }, (_, k) => way.at(now.back + ((long + pace * 7.5) * k) / 11, 0, 0)), reach = 75;
  const [x0, x1, z0, z1] = [Math.min(...line.map((p) => p.x)), Math.max(...line.map((p) => p.x)), Math.min(...line.map((p) => p.z)), Math.max(...line.map((p) => p.z))];
  const blockers = s.blockers.filter((b) => b.x1 > x0 - reach && b.x0 < x1 + reach && b.z1 > z0 - reach && b.z0 < z1 + reach);
  let best: ReturnType<typeof along> | null = null, most = 0;
  const consider = (view: ReturnType<typeof along>, shows: number, bonus: number) => {
    let seen = 0, asked = 0;
    for (let t = 0; t <= 7.5; t += 0.5) if (!view(now.front - long + pace * t, now.front + pace * t, t, pose) || !openAir(blockers, pose.eye, 1.5)) return;
    for (const t of AHEAD) {
      const front = now.front + pace * t;
      view(front - long, front, t, pose);
      lens.position.copy(pose.eye); lens.fov = pose.fov; lens.lookAt(pose.at); lens.updateProjectionMatrix(); lens.updateMatrixWorld();
      for (let k = 0; k <= 5; k++) {
        // Round a corner they may be beside the picture, and that must never be the first of them.
        const on = way.at(front - (Math.min(long, shows) * k) / 5, 0, 1.2), { x, y, z } = at.set(on.x, on.y, on.z).project(lens), inside = Math.abs(x) < 0.88 && Math.abs(y) < 0.9 && z < 1;
        if (!k && !inside) return;
        asked++;
        if (inside && clearView(blockers, pose.eye, on) && noHill(pose.eye, on)) seen++;
      }
    }
    const worth = seen / asked + bonus;
    if (seen > asked * 0.78 && worth > most) { most = worth; best = view; }
  };
  // Rather their faces than their backs, and a little chance.
  for (const dir of [1, -1]) for (const high of [1, 1.35]) consider(along(way, dir, high), LONGEST, (dir > 0 ? 0.08 : 0) + s.random() * 0.04);
  for (const angle of [0.6, -0.6, 1.1, -1.1, 2.2, -2.2]) consider(aside(way, angle, heading), ACROSS, (Math.abs(angle) < 2 ? 0.02 : -0.04) + s.random() * 0.06);
  if (!best) return null;
  const view: ReturnType<typeof along> = best, front = new Dolly(now.front, 1, 60), length = new Dolly(long, 2.5, 200);
  // The way may have a step or a ramp in it, and from up here nobody should notice.
  let eye: Dolly | null = null, look: Dolly | null = null;
  return {
    move(t, dt, out) {
      const { back, front: first } = ends(), lead = front.to(front.at + apart(way, front.at, first), dt);
      view(lead - length.to(first - back, dt), lead, t, out);
      out.eye.y = (eye ??= new Dolly(out.eye.y, 1.5)).to(out.eye.y, dt);
      out.at.y = (look ??= new Dolly(out.at.y, 1.5)).to(out.at.y, dt);
      aboveGround(out.eye, 2);
    },
  };
}
