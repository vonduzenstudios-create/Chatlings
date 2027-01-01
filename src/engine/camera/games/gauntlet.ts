import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import { DECK, HALF, inWorld, onCourse, SEA, SLOPE, slopeY, STRETCHES, TOP, type GauntletFacts } from '../../games/gauntlet/course';
import { MIDDLE, STAND } from '../../games/gauntlet/fortress';
import type { GameStatus } from '../../games/game';
import { latest, type Rig, type Surroundings } from '../rigs';
import { Dolly, Level } from '../steady';
import type { GameCamera, GamePart, GameWide } from './index';

/**
 * How the gauntlet is filmed. It opens with the whole Sea Fortress: past it over the sea, in through its gate, and off the face of the
 * octopus as it wakes up. After that mostly from the platform that people are trying to reach, looking back at them with whatever is about to hit them
 * and the coast behind. Never from between the mallets. On the slope from the top, down into their faces.
 */

const PLACE = PLACE_NAMES.gauntlet;
/** Metres along the course, to the east of its middle, and up. */
const at = (s: number, u: number, y: number): Vec3 => ({ ...inWorld(s, u), y });
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const clamp = THREE.MathUtils.clamp;
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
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

/** Where somebody is, kept up with. */
function follow(s: Surroundings, id: number, seconds: number) {
  const now = () => { const p = s.people[id]; return { ...onCourse(p.x, p.z), y: Math.max(SEA - 0.2, p.y) }; };
  const from = now(), along = new Dolly(from.s, seconds, 9), across = new Dolly(from.u, seconds, 9), high = new Level(from.y, 0.8);
  return (dt: number) => { const next = now(); return { s: along.to(next.s, dt), u: across.to(next.u, dt), y: high.to(next.y, dt) }; };
}

/** So much more than just them belongs in the picture: whoever runs beside them, and what comes next. */
const ROOMY = 1.35;
/** Stays in one place and turns after somebody, zoomed so that they stay the same size. `wide` is how many metres fit beside them. */
function watch(s: Surroundings, id: number, eye: Vec3, wide: number, o: { up?: number; drift?: number; most?: number } = {}): Rig {
  const track = follow(s, id, 0.65);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, eye);
      out.eye.x += (o.drift ?? 0) * t;
      set(out.at, at(p.s, p.u, p.y + (o.up ?? 0.9)));
      out.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan((wide * ROOMY) / out.eye.distanceTo(out.at))), 20, o.most ?? 58);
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
  const p = s.people[id], here = onCourse(p.x, p.z), track = follow(s, id, 0.6), side = -Math.sign(Math.sin(p.yaw)) || 1;
  return {
    move(t, dt, out) {
      const q = track(dt);
      // They face the bridge, so this is from beside them, with their legs over the water.
      set(out.eye, at(here.s + radius * 0.8 - t * 0.15, here.u + side * radius * 0.62, DECK + 2.2));
      set(out.at, at(q.s, q.u, q.y + 1));
      out.fov = 50;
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

/** Seconds after the bell that the picture of the finish stays, before it goes to the face of whoever rang it. */
const FINISHES = 2.4;
/** Metres to the side of whoever is on the slope. */
const BESIDE = 10.5;

/**
 * Beside whoever is in front on the slope, a little further out than they are, and up with them: so they climb across the picture towards
 * the bell, the others who are close are behind them, and it is easy to see how steep it is and how little is missing.
 * At the top it stays where it is, and they run on to the bell.
 */
function toTheBell(first: () => number, s: Surroundings): Rig {
  const firstOf = () => { const p = s.people[first()]; return onCourse(p.x, p.z); };
  // On the outer lanes there is only room on the inside, because of the stands.
  const from = firstOf(), way = from.u > 0 ? 1 : -1, sideOf = (u: number) => (way * u > HALF - BESIDE - 2 ? -way : way);
  const along = new Dolly(from.s, 1.1), across = new Dolly(from.u, 1.2, 99), stands = new Dolly(from.u + sideOf(from.u) * BESIDE, 2.2, 99);
  return {
    move(t, dt, out) {
      const now = firstOf(), near = clamp(along.to(now.s, dt), SLOPE.from, SLOPE.to + 3), u = across.to(now.u, dt), goes = Math.min(near, SLOPE.to - 1);
      const eye = stands.to(now.u + sideOf(now.u) * BESIDE, dt), off = clamp((eye - u) / BESIDE, -1, 1), room = Math.abs(off);
      // When somebody takes the lead right beside the camera, it goes ahead of them instead.
      set(out.eye, at(goes + 1.5 + Math.sqrt(1 - room * room) * BESIDE, eye - off * Math.min(1, t * 0.08), slopeY(goes) + 4.4));
      // Ahead of them, so that there is always the way that they still have to go.
      const look = near + 2.6 * room;
      set(out.at, at(look, u - off * 1.5, slopeY(look) + 1.5));
      out.fov = 54;
    },
  };
}

export const GAUNTLET_CAMERA: GameCamera = {
  meets: { eye: at(4, 9, 7.6), at: at(-9, 2, 1), place: PLACE },
  // Over the sea in the west, until all of the fortress is in the picture, with the octopus asleep on it.
  invites: (seconds) => fly([[at(74, -72, 13), at(104, 0, 17)], [at(34, -78, 24), at(72, 0, 12)], [at(-6, -66, 30), at(56, 0, 9)]], [44, 50], seconds + 1.5),
  // Down over the beach and in through the gate, over the heads of everybody waiting there.
  arrives: (seconds) => fly([
    [at(-10, 80, 38), at(60, 4, 10)], [at(-27, 34, 31), at(54, 0, 12)], [at(-32.4, 4, 15), at(30, 0, 10)], [at(-30.5, 0, 6), at(20, 0, 9)], [at(-18.4, 0, 3.8), at(20, 0, 8)], [at(-9.5, 0, 6.8), at(40, 0, 7.5)],
  ], [50, 52], seconds),

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    if (g.part === 'wake' || g.part === 'ready' || g.part === 'away') return g.part;
    // Whatever else is going on, everybody sees the bell being rung.
    const { wonAt } = factsOf(g);
    return wonAt !== null && time > wonAt + FINISHES && time < wonAt + FINISHES + 3.4 ? 'bell' : null;
  },

  part(part, g, s): GamePart {
    const side = s.random() < 0.5 ? -1 : 1;
    switch (part) {
      case 'bell': {
        const [id] = factsOf(g).front, name = s.people[id].name;
        return { place: PLACE, subjects: [id], caption: () => `${name} rang the bell`, title: () => ({ text: 'Ding!', note: `${name} is at the top` }), rig: watch(s, id, at(SLOPE.to - 1.5, 2.6, TOP + 2.4), 3.6, { up: 1.9, drift: -0.25 }) };
      }
      // The octopus opens its eyes. Then back over everything that they will have to get past, while it comes to life.
      case 'wake': return {
        place: PLACE, caption: () => 'The octopus is waking up', title: () => ({ text: 'The gauntlet', note: 'First to ring the bell at the top wins' }),
        rig: fly([
          [at(83, side * 5, 16), at(118, 0, 25)],
          [at(79, side * 8, 17), at(114, 0, 23)],
          [at(62, side * 17, 17), at(64, -side * 12, 5)],
          [at(34, side * 18, 14), at(12, 0, 2)],
          [at(21, side * 8, 7.8), at(-6, 0, 1)],
        ], [48, 46], 6.4),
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
    /** Beside the course, over the heads of the people in the stands, and never behind a tower. */
    const beside = (s: number) => (s < MIDDLE.s ? clamp(s, 33, 48) : clamp(s, 69, 91));
    const rig = lead > 76 && kind > 0.6
      // The slope, the bell, and the octopus over it.
      ? fly([[at(64, side * 9, 6.5), at(108, side * 1.5, 18)], [at(69, side * 5, 8), at(108, 0, 19)]], [50, 48], seconds + 2)
      : lead > 86 && kind > 0.3
      // Later on nearly everybody is at the slope: from over the bouncers, up to the bell.
      ? fly([[at(63, side * 13, 15), at(90, 0, 3)], [at(68, side * 7, 12), at(93, 0, 4.5)]], [48, 46], seconds + 2)
      : kind < 0.4
      // All of it, from out over the sea, with the octopus at the far end.
      ? fly([[at(6, side * 72, 34), at(60, side * 2, 6)], [at(22, side * 66, 30), at(66, 0, 8)]], [46, 46], seconds + 2)
      : kind < 0.7
        // From over the wall on the beach, out along the course to the octopus.
        ? fly([[at(-24, side * 19, 16), at(48, 0, 4)], [at(-7, side * 14, 14), at(62, 0, 6)]], [50, 46], seconds + 2)
        // Beside whoever is in front.
        : fly([[at(beside(lead + 6), side * (STAND.u + 3), 11.4), at(clamp(lead - 14, 10, 80), 0, 1)], [at(beside(lead - 3), side * (STAND.u + 5), 13), at(clamp(lead - 18, 8, 76), 0, 1)]], [46, 46], seconds + 2);
    return {
      rig, seconds, place: PLACE, tagRange: 60,
      caption: (now) => { const f = factsOf(now); return f.wonAt !== null ? 'Somebody has rung the bell' : `${people(now.left)} on the course, the first of them ${Math.max(1, Math.round(100 - f.lead))} m from the bell`; },
    };
  },

  // Somebody is on the last metres. Most of them slip, so it says how far they still have to go.
  climax(c, g, s) {
    let last = c.ids[0];
    // Whoever rang the bell, or is closest to it. When they all slip, it stays with the one who nearly made it.
    const first = (now = latest(g, s)) => (last = factsOf(now).wonAt !== null ? factsOf(now).front[0] : now.climax?.ids[0] ?? last);
    return {
      place: PLACE, rig: toTheBell(first, s),
      caption: (now) => {
        const p = s.people[first(now)], left = Math.max(1, Math.round(100 - onCourse(p.x, p.z).s));
        return factsOf(now).wonAt !== null ? `${p.name} rang the bell` : now.climax ? `${p.name} is ${left} ${left === 1 ? 'metre' : 'metres'} from the bell` : `So close, ${p.name}`;
      },
      title: (now) => (factsOf(now).wonAt !== null ? { text: 'Ding!', note: `${s.people[first(now)].name} is at the top` } : null),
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
      case 'cling': case 'back': return overWater(s, id, 6);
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
