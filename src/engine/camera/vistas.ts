import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../shared';
import { GROUNDS } from '../arena/venues';
import { FARHAVEN, FARHAVEN_NAME } from '../sea/charts';
import { SETTLEMENTS } from '../sim/country';
import type { Landmark } from '../sim/places/landmarks';
import { PLOTS, type Plot } from '../sim/plots';
import { clearView, type Blocker } from '../sim/world';
import { highAir } from '../view/sky';
import { groundHeight } from '../view/terrain';
import { CAMP, type Glade, GLADES, HORNS, VOLCANO, WILDS } from '../wilds/land';
import { openAir, type Pose, type Rig, type Surroundings } from './rigs';

/**
 * Wide shots of the world that nobody has to write out: every plot of land that is large enough gets them, and so does every
 * island that battles are fought on. A new place is filmed from its first day, and one that moves takes its shots along.
 * Each shot is tried out before it is used: the camera stays clear of the hills and of whatever is built there, and sees its
 * subject from beginning to end. Of the sides that are open it takes the one with the most to see in the background.
 */

export interface Sight extends Vec3 {
  name: string;
  /** Metres from its middle to its edge, and from its ground to its highest roof. */
  reach: number; top: number;
}

/** Smaller plots are part of the town, which has a shot of its own. */
const SMALLEST = 17;
/** Of a larger place, only the middle is the subject. From so far away that all of it fits in, the haze would hide it. */
const LARGEST = 170;
export const TOWN = 'The town';

export function sightsOf(blockers: readonly Blocker[], homes: readonly Glade[] = [], landmarks: readonly Landmark[] = []): Sight[] {
  const highest = (list: readonly Blocker[], x: number, y: number, z: number, w: number, d: number) =>
    list.reduce((top, b) => (b.x1 > x - w / 2 && b.x0 < x + w / 2 && b.z1 > z - d / 2 && b.z0 < z + d / 2 ? Math.max(top, b.h - y) : top), 3);
  const plots: Plot[] = Object.values(PLOTS);
  return [
    { name: TOWN, x: 4, y: 0, z: 2, reach: 78, top: highest(blockers, 0, 0, 0, 60, 60) },
    ...plots.filter((p) => Math.hypot(p.w, p.d) / 2 >= SMALLEST).map(({ place, x, y, z, w, d }) => ({ name: PLACE_NAMES[place], x, y, z, reach: Math.hypot(w, d) / 2, top: highest(blockers, x, y, z, w, d) })),
    ...GROUNDS.map((g) => ({ name: g.name, x: g.x, y: 0, z: g.z, reach: Math.min(LARGEST, g.r * 0.7), top: highest(g.blockers, g.x, 0, g.z, g.r, g.r) })),
    { name: 'The Wilds', x: CAMP.x, y: CAMP.y, z: CAMP.z, reach: 110, top: 12 },
    ...GLADES.filter((_, i) => i % 3 === 1).map(({ biome, x, y, z }) => ({ name: PLACE_NAMES[biome], x, y, z, reach: 30, top: 12 })),
    // Out in the country, where magic creatures live.
    ...homes.filter((g) => g.land && !g.place).map(({ title, x, y, z, size }) => ({ name: title, x, y, z, reach: 30 * size, top: 8 })),
    // The small towns and hamlets.
    ...SETTLEMENTS.filter((s) => s.name && s.y > 0).map(({ name, x, y, z, r, size }) => ({ name: name!, x, y, z, reach: r * 0.7, top: size === 3 ? 12 : 8 })),
    // Ruins, stone circles and whatever else there is between them. The first of each kind.
    ...landmarks.filter((l, i) => landmarks.findIndex((o) => o.id === l.id) === i).map(({ name, x, y, z, reach, top }) => ({ name, x, y, z, reach, top })),
    // The volcano and the highest of the peaks, from their feet to their tops.
    ...[{ ...VOLCANO, name: PLACE_NAMES.grumble }, { ...HORNS[0], name: PLACE_NAMES.brrrlands }].map(({ name, x, z, r, h }) => ({ name, x: WILDS.x + x, y: 12, z: WILDS.z + z, reach: r, top: h - 6 })),
    { name: FARHAVEN_NAME, x: FARHAVEN.x, y: 0, z: FARHAVEN.z, reach: FARHAVEN.r, top: 9 },
  ];
}

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export type VistaKind = 'round' | 'away' | 'towards' | 'across' | 'world';
const CHANCES: Record<VistaKind, number> = { round: 0.24, away: 0.25, towards: 0.17, across: 0.2, world: 0.14 };
/** How far the camera stays above the land, and away from anything on it. */
const ABOVE = 11, ROOM = 7;
/** Sides to try, and how many good ones are enough to choose from. */
const SIDES = 14, ENOUGH = 4;
/** Two places are neighbours if they are this many metres apart. */
const NEIGHBOURS = [90, 700];
/** The subject has to be nearer than this share of how far one can see, or the haze would swallow it. */
/** Nothing further away than this makes a good picture of a place, however clear the air is. */
const WIDEST = 780;
const THROUGH_HAZE = 0.7;

/** A shot as a course: where it is and what it looks at, from 0 at the start to 1 at the end. */
type Course = (k: number, eye: THREE.Vector3, at: THREE.Vector3) => void;
export interface Vista { kind: VistaKind; sight: Sight; seconds: number; rig: Rig }

function courseOf(kind: VistaKind, o: Sight, angle: number, way: number, from?: Sight): Course {
  const ring = (a: number, d: number, up: number, look: number, eye: THREE.Vector3, at: THREE.Vector3) => {
    eye.set(o.x + Math.sin(a) * d, o.y + up, o.z + Math.cos(a) * d);
    at.set(o.x, o.y + look, o.z);
  };
  const near = o.reach + 18 + o.top * 0.6, low = 9 + o.top * 0.75 + near * 0.3;
  switch (kind) {
    case 'round': return (k, eye, at) => ring(angle + way * 0.42 * (k - 0.5), near * 1.35 + 14, low * 1.25 + 6, o.top * 0.3, eye, at);
    // The whole of it, and then all the country round it.
    case 'away': case 'towards': return (k, eye, at) => {
      const e = ease(kind === 'away' ? k : 1 - k);
      ring(angle + way * 0.3 * (e - 0.5), mix(near, near * 1.9 + 95, e), mix(low, low + 74, e), o.top * 0.4, eye, at);
    };
    case 'world': return (k, eye, at) => ring(angle + way * 0.26 * (k - 0.5), 265, 138 - k * 10, 8, eye, at);
    // From behind one place, over it, to the next.
    case 'across': {
      const a = from!, far = Math.hypot(o.x - a.x, o.z - a.z), dx = (o.x - a.x) / far, dz = (o.z - a.z) / far;
      const start = -a.reach * 0.6 - 24, end = far - near - 10;
      let land = 0;
      for (let d = start; d < end + 20; d += 12) land = Math.max(land, groundHeight(a.x + dx * d, a.z + dz * d));
      const high = Math.max(land + 20, a.y + a.top + 16, o.y + low);
      return (k, eye, at) => {
        const d = mix(start, end, mix(k, ease(k), 0.6)), e = ease(k * 1.25);
        eye.set(a.x + dx * d + dz * way * 14 * (1 - k), high + 10 * (1 - k), a.z + dz * d - dx * way * 14 * (1 - k));
        at.set(mix(a.x + dx * a.reach * 0.7, o.x, e), mix(a.y, o.y + o.top * 0.4, e), mix(a.z + dz * a.reach * 0.7, o.z, e));
      };
    }
  }
}

const LASTS: Record<VistaKind, number> = { round: 12, away: 13, towards: 12, across: 15, world: 13 };

/** Does the land itself hide it? */
function overTheHills(eye: Vec3, at: Vec3): boolean {
  for (let t = 0.12; t < 0.86; t += 0.12) if (groundHeight(mix(eye.x, at.x, t), mix(eye.z, at.z, t)) > mix(eye.y, at.y, t) - 1) return false;
  return true;
}

export class Vistas {
  readonly sights: readonly Sight[];
  private eye = new THREE.Vector3();
  private at = new THREE.Vector3();
  constructor(private blockers: Blocker[], homes?: readonly Glade[], landmarks?: readonly Landmark[]) { this.sights = sightsOf(blockers, homes, landmarks); }

  /** Is this course clear the whole way, with its subject in view? `view` is how many metres one can see. */
  private isOpen(course: Course, { x, y, z, top, reach }: Sight, across: boolean, view: number): boolean {
    const { eye, at } = this, aim = { x, y: y + top * 0.7 + 1, z };
    // What stands on the place itself is what we came for.
    const others = this.blockers.filter((b) => Math.hypot((b.x0 + b.x1) / 2 - x, (b.z0 + b.z1) / 2 - z) > reach);
    for (let k = 0; k <= 1; k += 0.125) {
      course(k, eye, at);
      if (eye.y < groundHeight(eye.x, eye.z) + ABOVE || !openAir(this.blockers, eye, ROOM)) return false;
      // Flying across, it only comes into view on the way.
      if (across && k < 0.7) continue;
      if (eye.distanceTo(at) > Math.min(WIDEST, view * highAir(eye.y) * THROUGH_HAZE) || !overTheHills(eye, aim)) return false;
      const far = Math.hypot(x - eye.x, z - eye.z) || 1, aside = Math.min(14, reach * 0.5) / far;
      if (![0, 1, -1].every((side) => clearView(others, eye, { x: x + (z - eye.z) * aside * side, y: aim.y, z: z - (x - eye.x) * aside * side }))) return false;
    }
    return true;
  }

  /** How much there is to see behind the subject, with a little for the sun on it. */
  private worth(course: Course, sight: Sight, sun: THREE.Vector3): number {
    const { eye, at } = this;
    course(0.5, eye, at);
    const dx = at.x - eye.x, dz = at.z - eye.z, d = Math.hypot(dx, dz) || 1, x = dx / d, z = dz / d;
    let score = -(x * sun.x + z * sun.z) * 0.5;
    for (const o of this.sights) {
      const ahead = (o.x - eye.x) * x + (o.z - eye.z) * z, beside = Math.abs((o.x - eye.x) * z - (o.z - eye.z) * x);
      if (o !== sight && ahead > d && ahead < 420 && beside < ahead * 0.55) score += 0.4;
    }
    for (const further of [110, 200]) score += Math.min(1, Math.max(0, groundHeight(at.x + x * further, at.z + z * further)) / 50);
    return score;
  }

  /** A vista of somewhere that isn't in `lately`, or null if none can be found right now. `view` is how far one can see in this weather. */
  pick(s: Surroundings, lately: readonly string[], view: number): Vista | null {
    const { random } = s;
    for (let tries = 0; tries < 6; tries++) {
      let luck = random();
      const kind = (Object.keys(CHANCES) as VistaKind[]).find((k) => (luck -= CHANCES[k]) < 0) ?? 'round';
      const open = kind === 'world' ? this.sights.slice(0, 1) : this.sights.filter((o) => !lately.includes(o.name));
      const sight = open[Math.floor(random() * open.length)];
      if (!sight || (kind === 'world' && lately.includes('world'))) continue;
      const vista = this.film(kind, sight, s, view);
      if (vista) return vista;
    }
    return null;
  }

  film(kind: VistaKind, sight: Sight, { random, sun }: Surroundings, view: number): Vista | null {
    const first = random() * Math.PI * 2, good: { course: Course; worth: number }[] = [];
    const way = () => (random() < 0.5 ? 1 : -1);
    const tries = kind === 'across'
      ? this.sights.filter((o) => { const d = Math.hypot(o.x - sight.x, o.z - sight.z); return d > NEIGHBOURS[0] && d < NEIGHBOURS[1]; })
        .sort(() => random() - 0.5).map((o) => () => courseOf(kind, sight, 0, way(), o))
      // Not one after the other, or the choice would be between four views of the same side.
      : Array.from({ length: SIDES }, (_, i) => () => courseOf(kind, sight, first + ((i * 5) / SIDES) * Math.PI * 2, way()));
    for (const make of tries) {
      const course = make();
      if (this.isOpen(course, sight, kind === 'across', view)) good.push({ course, worth: this.worth(course, sight, sun) });
      if (good.length === ENOUGH) break;
    }
    if (!good.length) return null;
    const { course } = good.reduce((a, b) => (b.worth > a.worth ? b : a)), seconds = LASTS[kind];
    return { kind, sight, seconds, rig: { move: (t, _dt, out: Pose) => { course(Math.min(1, t / (seconds + 0.5)), out.eye, out.at); out.fov = 46; } } };
  }

  /** What is in the picture, for flights that were written out by hand. */
  nameAt(at: Vec3): string {
    let best = TOWN, least = Infinity;
    for (const { name, x, z, reach } of this.sights.slice(1)) {
      const d = Math.hypot(at.x - x, at.z - z);
      if (d < reach && d / reach < least) [best, least] = [name, d / reach];
    }
    return best;
  }
}
