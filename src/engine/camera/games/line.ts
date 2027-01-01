import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import { aboveGround, type Rig, type Surroundings } from '../rigs';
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
