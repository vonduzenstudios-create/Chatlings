import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import { BELL } from '../../games/gauntlet/gauntlet';
import { DECK, HALF, inWorld, onCourse, SEA, SLOPE, STRETCHES, TOP, type GauntletFacts } from '../../games/gauntlet/course';
import type { GameStatus } from '../../games/game';
import type { Rig, Surroundings } from '../rigs';
import type { GameCamera, GamePart, GameWide } from './index';

/**
 * How the gauntlet is filmed: mostly from the platform that people are trying to reach, looking back at them with whatever is about to hit them
 * and the coast behind. Never from between the mallets. On the slope from the top, down into their faces.
 */

const PLACE = PLACE_NAMES.gauntlet;
/** Metres along the course, to the east of its middle, and up. */
const at = (s: number, u: number, y: number): Vec3 => ({ ...inWorld(s, u), y });
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const clamp = THREE.MathUtils.clamp;
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const factsOf = (g: GameStatus) => g.facts as GauntletFacts;
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`;

/** Through a few places after one another. Each is where the camera is, and what it looks at. */
function fly(stops: [Vec3, Vec3][], fov: [number, number], seconds: number): Rig {
  const line = (k: 0 | 1) => new THREE.CatmullRomCurve3(stops.map((p) => new THREE.Vector3(p[k].x, p[k].y, p[k].z)), false, 'centripetal');
  const eyes = line(0), looks = line(1);
  return {
    move(t, _dt, out) {
      const k = ease(t / seconds);
      eyes.getPoint(k, out.eye);
      looks.getPoint(k, out.at);
      out.fov = fov[0] + (fov[1] - fov[0]) * k;
    },
  };
}

/** Where somebody is, followed softly. Somebody who is flying is followed more closely. */
function follow(s: Surroundings, id: number, seconds: number) {
  const now = () => { const p = s.people[id]; return { ...onCourse(p.x, p.z), y: Math.max(SEA - 0.2, p.y) }; };
  const place = now();
  return (dt: number) => {
    const next = now(), k = Math.abs(next.s - place.s) > 9 ? 1 : softly(dt, seconds);
    place.s += (next.s - place.s) * k;
    place.u += (next.u - place.u) * k;
    place.y += (next.y - place.y) * k;
    return place;
  };
}

/** Stays in one place and turns after somebody, zoomed so that they stay the same size. `wide` is how many metres fit beside them. */
function watch(s: Surroundings, id: number, eye: Vec3, wide: number, o: { up?: number; drift?: number; most?: number } = {}): Rig {
  const track = follow(s, id, 0.2);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, eye);
      out.eye.x += (o.drift ?? 0) * t;
      set(out.at, at(p.s, p.u, p.y + (o.up ?? 0.9)));
      out.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(wide / out.eye.distanceTo(out.at))), 15, o.most ?? 50);
    },
  };
}

/** The stretch that somebody is on, or in the water beside. */
const stretchOf = (s: Surroundings, id: number) => { const p = s.people[id], { s: far } = onCourse(p.x, p.z); return STRETCHES.find((q) => far < q.rest - 1) ?? STRETCHES[4]; };

/** From the platform that they are on their way to. */
function fromAhead(s: Surroundings, id: number, wide: number, up = 3.4): Rig {
  const p = s.people[id], { u } = onCourse(p.x, p.z), { to } = stretchOf(s, id), side = s.random() < 0.5 ? -1 : 1;
  return watch(s, id, at(to + 1.8, clamp(u + side * (2 + s.random() * 2), -HALF + 1, HALF - 1), DECK + up), wide, { drift: -side * 0.15 });
}

/** Out over the water, close to somebody who is hanging on to something. */
function overWater(s: Surroundings, id: number, radius: number): Rig {
  const p = s.people[id], here = onCourse(p.x, p.z), track = follow(s, id, 0.3), side = -Math.sign(Math.sin(p.yaw)) || 1;
  return {
    move(t, dt, out) {
      const q = track(dt);
      // They face the bridge, so this is from beside them, with their legs over the water.
      set(out.eye, at(here.s + radius * 0.8 - t * 0.15, here.u + side * radius * 0.62, DECK + 1.5));
      set(out.at, at(q.s, q.u, q.y + 1));
      out.fov = 46;
    },
  };
}

/** On the slope, from the top. */
function fromTop(s: Surroundings, id: number, wide: number, up: number): Rig {
  const p = s.people[id], { u } = onCourse(p.x, p.z), side = u > 0 ? -1 : 1;
  return watch(s, id, at(SLOPE.to + 2.6, u + side * 2.2, TOP + up), wide, { up: 0.8, drift: side * 0.12 });
}

/** On the slope, from below it. */
function fromFoot(s: Surroundings, id: number, wide: number): Rig {
  const p = s.people[id], { u } = onCourse(p.x, p.z), side = u > 0 ? -1 : 1;
  return watch(s, id, at(SLOPE.from - 6.5, clamp(u + side * 5, -HALF, HALF), DECK + 4.6), wide, { up: 0.7, drift: side * 0.15 });
}

export const GAUNTLET_CAMERA: GameCamera = {
  meets: { eye: at(2, HALF + 5, 6.2), at: at(-8, 4, 1), place: PLACE },

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    if (g.part === 'wake' || g.part === 'ready' || g.part === 'away') return g.part;
    // Whatever else is going on, everybody sees the bell being rung.
    const { wonAt } = factsOf(g);
    return wonAt !== null && time < wonAt + 4.5 ? 'bell' : null;
  },

  part(part, g, s): GamePart {
    const side = s.random() < 0.5 ? -1 : 1;
    switch (part) {
      case 'bell': {
        const [id] = factsOf(g).front, name = s.people[id].name;
        return { place: PLACE, subjects: [id], caption: () => `${name} rang the bell`, title: () => ({ text: 'Ding!', note: `${name} is at the top` }), rig: watch(s, id, at(SLOPE.to - 1.5, 2.6, TOP + 2.4), 3.6, { up: 1.9, drift: -0.25 }) };
      }
      // Off the bell and back over everything that they will have to get past, while it comes to life.
      case 'wake': return {
        place: PLACE, caption: () => 'The machines are waking up', title: () => ({ text: 'The gauntlet', note: 'First to ring the bell at the top wins' }),
        rig: fly([
          [at(97, side * 4, TOP + 3.4), at(BELL.s, 0, TOP + 3.6)],
          [at(103, side * 15, TOP + 7), at(88, 0, 4)],
          [at(66, side * 25, 13), at(56, 0, 1)],
          [at(29, side * 20, 10.5), at(12, 0, 2)],
          [at(21, side * 8, 7.8), at(-6, 0, 1)],
        ], [44, 46], 6.4),
      };
      // Low behind the first mallets, with everybody on the other side of them.
      case 'ready': return {
        place: PLACE, caption: (g) => `${people(g.entered)} at the start`, title: (g) => ({ text: `${people(g.entered)}, five obstacles`, note: 'Three... two... one...' }),
        rig: fly([[at(7.4, side * 4.4, 2.7), at(-3, side * 1.4, 1.7)], [at(6.6, side * 1.8, 2.1), at(-3, side * 0.4, 1.6)]], [52, 46], 3.6),
      };
      default: return {
        place: PLACE, caption: (g) => `${people(g.entered)} are off`,
        // Under the beams, with everybody running at the camera.
        rig: fly([[at(20.8, side * 5, 3.4), at(1, side * 1.5, 1.3)], [at(21.6, side * 8.5, 4), at(5, 0, 1.1)]], [44, 48], 4),
      };
    }
  },

  wide(g, s): GameWide {
    const side = s.random() < 0.5 ? -1 : 1, kind = s.random(), { lead } = factsOf(g), seconds = 6 + s.random() * 1.5;
    const rig = lead > 86 && kind > 0.35
      // Later on nearly everybody is at the slope: from over the bouncers, up to the bell.
      ? fly([[at(63, side * 13, 15), at(90, 0, 3)], [at(68, side * 7, 12), at(93, 0, 4.5)]], [48, 46], seconds + 2)
      : kind < 0.4
      // All of it, from out over the sea.
      ? fly([[at(30, side * 66, 30), at(48, side * 2, 1)], [at(50, side * 62, 25), at(52, 0, 1.5)]], [42, 42], seconds + 2)
      : kind < 0.7
        // From over the beach, out along the course.
        ? fly([[at(-26, side * 12, 17), at(34, 0, 0)], [at(-8, side * 9, 15), at(48, 0, 1)]], [48, 44], seconds + 2)
        // Beside whoever is in front.
        : fly([[at(clamp(lead + 8, 30, 92), side * (HALF + 13), 11), at(clamp(lead - 14, 10, 80), 0, 1)], [at(clamp(lead, 24, 84), side * (HALF + 15), 13), at(clamp(lead - 18, 8, 76), 0, 1)]], [46, 46], seconds + 2);
    return {
      rig, seconds, place: PLACE, tagRange: 60,
      caption: (now) => { const f = factsOf(now); return f.wonAt !== null ? 'Somebody has rung the bell' : `${people(now.left)} on the course, the first of them ${Math.max(1, Math.round(100 - f.lead))} m from the bell`; },
    };
  },

  spot(spot, _g, s) {
    const [id, second] = spot.subjects, p = s.people[id], here = onCourse(p.x, p.z), onSlope = here.s > SLOPE.from;
    switch (spot.kind) {
      case 'bell': return watch(s, id, at(SLOPE.to - 1.5, 2.6, TOP + 3), 3.6, { up: 1.9, drift: -0.25 });
      case 'flip': {
        const { from, to } = STRETCHES[2], side = here.u > 0 ? -1 : 1;
        return fly([[at(to + 1.6, here.u + side * 5.5, 5.4), at((from + to) / 2 + 1, here.u, 0.2)], [at(to + 0.6, here.u + side * 4, 4.4), at((from + to) / 2, here.u, 0)]], [46, 42], 5);
      }
      case 'cling': case 'back': return overWater(s, id, 4);
      case 'slope':
        // The first time, all of the slope with the bell on top of it.
        if (spot.title) return fly([[at(68, here.u * 0.4 + 9, 9), at(92, 0, 5)], [at(73, here.u * 0.6 + 4, 5.4), at(93, 0, 5.4)]], [50, 46], 6);
        return s.random() < 0.5 ? fromTop(s, id, 4.4, 3.2) : fromFoot(s, id, 4.8);
      case 'top': {
        const other = second === undefined ? here : onCourse(s.people[second].x, s.people[second].z);
        return fromTop(s, id, clamp(2.6 + Math.abs(other.u - here.u), 2.6, 7), 1.9);
      }
      case 'so-close': return fromTop(s, id, 3.6, 2.6);
      case 'bowled': return s.random() < 0.6 ? fromFoot(s, id, 3.6) : fromTop(s, id, 4, 3);
      case 'flying': case 'slapped': return fromAhead(s, id, 4.4, 3.2);
      case 'rash': return fromAhead(s, id, 4.2, 3.2);
      case 'climber': return onSlope ? fromTop(s, id, 3.4, 2.6) : fromAhead(s, id, 3);
      // Straight down on the fish and the bridges now and then, where all the going round and round is to be seen.
      case 'fish': case 'bridges': case 'bouncers':
        if (s.random() < 0.35) return fly([[at(here.s + 7, here.u + 3, 15), at(here.s, here.u, 0)], [at(here.s + 8, here.u - 2, 13), at(here.s + 2, here.u, 0)]], [44, 44], 7);
        return fromAhead(s, id, 4.4, 3.8);
      case 'mallets': return fromAhead(s, id, 4.6, 4);
      default: return null;
    }
  },
};
