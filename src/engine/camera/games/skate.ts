import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import type { Person } from '../../feed';
import type { GameStatus } from '../../games/game';
import { STEPS, type SkateFacts, READY } from '../../games/skate/skate';
import { angleOf, clamp, ease, FLAT, floorY, FOAM, HOME_A, LIFT, liftY, outOf, POOL, profile, rideAt, round, TOWER, turnBetween } from '../../skate/pool';
import type { Rig, Surroundings } from '../rigs';
import { Mover } from '../steady';
import type { GameCamera, GamePart } from './index';

/**
 * How the big shred is filmed. The bowl is empty in the middle, so that is where most of the cameras are: from there people come
 * down the wall at you on every side. Never under the water while the tap is on. In the final, down the ramp right behind whoever
 * jumps, and then up at them against the sky.
 */

const PLACE = PLACE_NAMES.deepend, EAST = Math.PI / 2, NORTH = Math.PI;
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const factsOf = (g: GameStatus) => g.facts as SkateFacts;
const count = (n: number) => n.toLocaleString('en');
const wet = (g: GameStatus) => g.part === 'tap' || g.part === 'flood';

/** Through a few places after one another. Each is where the camera is, and what it looks at. */
function fly(stops: [Vec3, Vec3][], fov: [number, number], seconds: number): Rig {
  const line = (k: 0 | 1) => new THREE.CatmullRomCurve3(stops.map((p) => new THREE.Vector3(p[k].x, p[k].y, p[k].z)), false, 'centripetal');
  const eyes = line(0), looks = line(1);
  return {
    move(t, _dt, out) {
      const p = clamp(t / seconds, 0, 1), k = 0.3 * p + 0.7 * ease(p);
      eyes.getPoint(k, out.eye);
      looks.getPoint(k, out.at);
      out.fov = mix(fov[0], fov[1], k);
    },
  };
}

/** Which way most of those who are still rolling are, seen from the middle. */
function pack(s: Surroundings) {
  const now = () => {
    let x = 0, z = 0;
    for (const p of s.people) if (p.board && p.visible && outOf(p.x, p.z) < POOL.r + 0.5) { x += p.x - POOL.x; z += p.z - POOL.z; }
    return x || z ? Math.atan2(x, z) : HOME_A;
  };
  let a = now();
  return (dt: number) => (a += turnBetween(a, now()) * softly(dt, 0.7));
}

/** From over the plughole, turning with the pack as it goes round the walls. */
function fromTheMiddle(s: Surroundings, up: number): Rig {
  const way = pack(s);
  return {
    move(t, dt, out) {
      const a = way(dt);
      set(out.eye, round(a + 0.5, 4.5 + t * 0.3, up + t * 0.12));
      set(out.at, round(a + 0.12, FLAT, 5));
      out.fov = 60;
    },
  };
}

/** Slowly round the pool, high enough to see over the rim. */
function crane(from: number, turn: number, radius: number, up: number, fov = 50): Rig {
  return {
    move(t, _dt, out) {
      set(out.eye, round(from + turn * t, radius, up - t * 0.3));
      set(out.at, round(from + turn * t, -3, 4));
      out.fov = fov;
    },
  };
}

/** Straight down, or nearly, with all of the pool in the picture. */
function fromAbove(s: Surroundings): Rig {
  const turn = s.random() < 0.5 ? 0.03 : -0.03, start = s.random() * 6;
  return {
    move(t, _dt, out) {
      set(out.eye, round(start + turn * t, 14, 88 - t * 1.4));
      set(out.at, round(0, 0, 3));
      out.fov = 56;
    },
  };
}

/** How high the tiles are this far out. */
const tilesY = (r: number) => (r <= FLAT ? floorY(r) : floorY(FLAT) + POOL.bend * (1 - Math.sqrt(Math.max(0, 1 - ((r - FLAT) / POOL.bend) ** 2))));

/** Somebody in the bowl, filmed from its middle. `ahead` is metres round the pool in front of them, `inside` how much nearer to the middle. */
function inside(over: () => boolean, s: Surroundings, id: number, o: { ahead: number; inside: number; up: number; fov: number; look?: number }): Rig {
  const p = s.people[id], at = new THREE.Vector3(p.x, p.y + 0.9, p.z), goal = new THREE.Vector3(), eye = new THREE.Vector3(), mover = new Mover(at, 0.28);
  let first = true, way = 0, before = angleOf(p.x, p.z);
  return {
    move(t, dt, out) {
      goal.set(p.x, p.y + 0.9, p.z);
      at.copy(mover.to(goal, dt));
      const a = angleOf(at.x, at.z), r = outOf(at.x, at.z), turn = turnBetween(before, a);
      before = a;
      // On the side that they are going to.
      way += (Math.sign(turn) * Number(Math.abs(turn) > 1e-4) - way) * softly(dt, 0.6);
      const k = 1 - 0.18 * ease(t / 5), dx = Math.cos(a) * way * o.ahead * k, dz = -Math.sin(a) * way * o.ahead * k, near = round(a, r - o.inside * k);
      goal.set(near.x + dx, 0, near.z + dz);
      const far = outOf(goal.x, goal.z);
      if (far > POOL.r - 2.5) goal.set(POOL.x + (goal.x - POOL.x) * (POOL.r - 2.5) / far, 0, POOL.z + (goal.z - POOL.z) * (POOL.r - 2.5) / far);
      goal.y = Math.max(profile(Math.min(far, FLAT)).y + (far > FLAT ? 3 : 0.7), at.y * 0.5 + o.up + 1, over() ? 7.4 : 0);
      if (first || eye.distanceTo(goal) > 14) eye.copy(goal); else eye.lerp(goal, softly(dt, 0.9));
      first = false;
      // Whoever lands right in front of the camera would fill the picture, or be out of it.
      const close = eye.distanceTo(at);
      if (close < 6.5) eye.sub(at).multiplyScalar(6.5 / Math.max(close, 0.1)).add(at);
      eye.y = Math.max(eye.y, tilesY(outOf(eye.x, eye.z)) + 0.6);
      out.eye.copy(eye);
      out.at.copy(at);
      out.at.y += o.look ?? 0;
      out.fov = o.fov;
    },
  };
}

/** Is this somebody on a board in the bowl, or on the way down the plughole? Cameras for the street would end up under the floor. */
export const isInPool = (p: Person) => p.y > 0.5 && outOf(p.x, p.z) < POOL.r + 0.3;
/** Whoever skates there between events. */
export const skaterRig = (s: Surroundings, id: number): Rig => inside(() => false, s, id, s.random() < 0.5 ? { ahead: 6.4, inside: 6.6, up: 1.4, fov: 50 } : { ahead: 3.4, inside: 10, up: 1.8, fov: 48 });

/** Stays where it is and turns after somebody. */
function watch(s: Surroundings, id: number, eye: Vec3, fov: [number, number], o: { drift?: [number, number, number]; softly?: number; seconds?: number } = {}): Rig {
  const p = s.people[id], at = new THREE.Vector3(p.x, p.y + 0.9, p.z), goal = new THREE.Vector3(), mover = new Mover(at, 2.2 * (o.softly ?? 0.12), 25), [dx, dy, dz] = o.drift ?? [0, 0, 0];
  return {
    move(t, dt, out) {
      goal.set(p.x, p.y + 0.9, p.z);
      at.copy(mover.to(goal, dt));
      out.eye.set(eye.x + dx * t, eye.y + dy * t, eye.z + dz * t);
      out.at.copy(at);
      out.fov = mix(fov[0], fov[1], ease(t / (o.seconds ?? 4)));
    },
  };
}

/** The moment when the first number is over the third duck. */
const MARKED = 2;

export const SKATE_CAMERA: GameCamera = {
  meets: { eye: round(HOME_A - 0.55, 27, 14.5), at: round(HOME_A, 43, POOL.rim + 0.6), place: PLACE },

  // In from the sea, past the tower with the duck on top, and round over the empty pool.
  invites: (seconds) => fly([
    [round(-2.2, 150, 40), round(-EAST, 52, 34)],
    [round(-2.0, 92, 46), round(-EAST, 50, 36)],
    [round(-0.95, 62, 40), round(NORTH, 6, 12)],
    [round(-0.35, 40, 30), round(NORTH, 26, 7)],
  ], [48, 54], seconds + 1),
  arrives: (seconds) => fly([
    [round(0.5, 96, 62), round(0, 0, 8)],
    [round(0.75, 52, 38), round(HOME_A, 14, 8)],
    [round(1.4, 26, 20), round(HOME_A, 34, 10)],
    [round(HOME_A - 0.55, 27, 14.5), round(HOME_A, 43, POOL.rim + 0.6)],
  ], [50, 46], seconds),

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    const [part] = g.part.split('-');
    if (part === 'session' || part === 'slippery') return null;
    return part === 'flood' && time - g.partAt > 5 ? null : g.part;
  },

  part(name, g, s): GamePart {
    const [part, k] = name.split('-'), own = { place: PLACE }, facts = factsOf(g), j = facts.jumps[+(k ?? 0)];
    const who = j ? s.people[j.id] : null;
    // Everybody drops in once, and then the finalists do so one by one.
    switch (j ? `jump ${part}` : part) {
      // Up out of the plughole, round past everybody on the edge, until all of it is in the picture.
      case 'wake': return {
        ...own, caption: () => 'Welcome to the Deep End', title: () => ({ text: 'The big shred', note: `${count(facts.players)} skaters. The last four still rolling reach the final` }),
        rig: fly([
          [round(0.35, 17, 4.4), round(-EAST, 53, 40)],
          [round(0.75, 13, 7), round(-2.3, 44, 19)],
          [round(0.3, 22, 16), round(HOME_A + 0.35, 42, 8)],
          [round(-0.15, 38, 31), round(NORTH, 8, 6)],
        ], [62, 56], 7.4),
      };
      // Over their shoulders, and over the edge.
      case 'ready': return {
        ...own, caption: () => 'Toes over the edge', title: (now) => ({ text: `${clamp(Math.ceil(now.partAt + READY - s.time()), 1, 3)}`, note: 'Everybody drops in at once' }),
        rig: fly([[round(HOME_A + 0.2, 49.2, 15), round(HOME_A, 20, 4)], [round(HOME_A + 0.05, 46.2, 13.2), round(HOME_A, 26, 3)]], [58, 64], 4),
      };
      // From the bottom of the pool, up at everybody who is coming.
      case 'drop': return {
        ...own, caption: (now) => `${count(now.left)} people drop in`,
        rig: fly([[round(HOME_A + Math.PI, 8, 3.6), round(HOME_A, 40, 8.6)], [round(HOME_A + Math.PI, 16, 6.4), round(HOME_A + 0.2, 28, 4)]], [60, 58], 4.5),
      };
      case 'tap': return {
        ...own, caption: () => 'What was that noise?', title: () => ({ text: 'Somebody touched the tap', note: 'Nobody knows who' }),
        rig: fly([[round(0.5, 20, 12), round(0, 47, 18.5)], [round(0.32, 26, 15), round(0, 44, 18)]], [40, 46], 4),
      };
      case 'flood': return {
        ...own, caption: () => 'Stay on the wall!', title: (now) => (s.time() - now.partAt < 3.4 ? { text: 'Stay on the wall!', note: 'Whoever touches the water goes down the plughole' } : null),
        rig: fly([[round(0.75, 30, 15), round(0, 34, 12)], [round(1, 40, 25), round(0, 12, 6)], [round(1.15, 45, 32), round(0, 2, 4)]], [54, 56], 5.4),
      };
      case 'last': return {
        ...own, subjects: facts.final, caption: () => `${facts.final.length} are still rolling`, title: () => ({ text: `The last ${['', 'one', 'two', 'three', 'four'][facts.final.length] ?? ''} rolling`.trim(), note: 'Up the tower with them' }),
        rig: crane(s.random() * 6, 0.12, 24, 21, 58),
      };
      // Up beside the lift, and on past it to the duck.
      case 'lift': return {
        ...own, subjects: facts.final, caption: () => 'On the way up, 26 metres over the rim', title: () => ({ text: 'The final', note: 'One jump each off the tower. Three ducks decide' }),
        rig: {
          move(t, _dt, out) {
            const up = liftY(clamp((t - 0.6) / 5.8, 0, 1)), e = ease((t - 5) / 2.4);
            out.eye.set(LIFT.x + mix(12, 19, e), up + mix(1.2, 3, e), LIFT.z - mix(8.5, 13, e));
            out.at.set(LIFT.x + mix(0, 1, e), up + mix(1.6, 5.5, e), LIFT.z + mix(0, 4, e));
            out.fov = 52;
          },
        },
      };
      case 'jump air': return {
        ...own, subjects: [j.id], caption: () => `${who!.name} goes for ${j.trick}`,
        rig: watch(s, j.id, round(EAST - 0.36, 32, 13), [54, 44], { drift: [0, 0.25, -0.5], softly: 0.1, seconds: 1.4 }),
      };
      case 'jump land': return {
        ...own, subjects: [j.id], caption: () => (j.lands ? `${who!.name} lands ${j.trick}` : `${who!.name} lands on everything except the wheels`), title: () => ({ text: j.lands ? 'Landed!' : 'Ouch!', note: j.trick[0].toUpperCase() + j.trick.slice(1) }),
        rig: watch(s, j.id, round(EAST - 0.85, 21, 5.4), [44, 32], { drift: [-0.4, 0, 0], softly: 0.14, seconds: 2.6 }),
      };
      case 'jump score': return {
        ...own, caption: (now) => { const m = factsOf(now).jumps[+k]?.marks ?? []; return s.time() - now.partAt > MARKED ? `${m.reduce((a, b) => a + b, 0)} points for ${who!.name}` : 'The ducks have made up their minds'; },
        title: (now) => { const m = factsOf(now).jumps[+k]?.marks ?? []; return s.time() - now.partAt > MARKED ? { text: `${m.reduce((a, b) => a + b, 0)} points`, note: `${who!.name}, ${j.trick}` } : null; },
        rig: fly([[round(EAST - 0.25, 15, 13), round(EAST, 48.6, 16)], [round(EAST + 0.12, 19, 13.6), round(EAST, 48.6, 16.4)]], [40, 36], 4),
      };
    }
    // Eye to eye on the edge, and then down the ramp after them.
    const back = new THREE.Vector3(), here = new THREE.Vector3();
    return {
      ...own, subjects: [j.id], caption: () => `${who!.name} drops in from the tower`, title: (now) => (s.time() - now.partAt < 2.4 ? { text: who!.name, note: `Going for ${j.trick}` } : null),
      rig: {
        move(_t, _dt, out) {
          const t = s.time() - g.partAt - STEPS;
          here.set(who!.x, who!.y + 1, who!.z);
          if (t < 0.15) {
            const e = ease((t + STEPS) / 1.5);
            out.eye.set(POOL.x - TOWER.edge + mix(6.4, 5, e), TOWER.top + mix(3.4, 2.4, e), POOL.z + mix(5, 3.6, e));
            out.at.set(POOL.x - TOWER.edge - 0.7, TOWER.top + 1.3, POOL.z);
            out.fov = 50;
            back.copy(here);
            return;
          }
          // Behind them and above, close enough to feel the speed.
          let late = 0.06, r = rideAt(Math.max(0, t - late), j.high);
          while (late < 1 && Math.hypot(r.x - who!.x, r.y - who!.y) < 5.6) { late += 0.02; r = rideAt(Math.max(0, t - late), j.high); }
          // Off the ground at right angles to it, or the bend would be in the way.
          const off = r.lean?.tilt ?? 0, east = r.lean ? Math.sign(r.lean.toward) : 0;
          back.set(r.x + Math.sin(off) * east * 3.4 - Number(t - late < 0) * 2, r.y + Math.cos(off) * 3.4, r.z + 0.8);
          out.eye.copy(back);
          out.at.copy(here).x += 2 * Math.cos(off);
          out.at.y -= 2 * Math.sin(off) * east - 0.3;
          out.fov = mix(58, 74, ease(t / 2.2));
        },
      },
    };
  },

  wide(g, s) {
    const luck = s.random(), water = wet(g), from = [0.62, 2.1, -2.3, -0.75][Math.floor(s.random() * 4)], turn = s.random() < 0.5 ? 0.05 : -0.05;
    return {
      rig: !water && luck < 0.4 ? fromTheMiddle(s, 5) : luck < 0.6 ? fromAbove(s) : luck < 0.8 ? crane(from, turn, 38, 27, 56)
        : fly([[{ x: POOL.x - 39, y: 41, z: POOL.z - 11 }, round(EAST, 6, 3)], [{ x: POOL.x - 36, y: 38, z: POOL.z - 14 }, round(EAST, 10, 3)]], [58, 54], 7),
      seconds: 5.5 + s.random() * 1.5, place: PLACE, tagRange: 40,
      caption: (now) => (now.part === 'flood' ? `${count(now.left)} are still over the water` : now.part === 'slippery' ? `Wet tiles, and ${count(now.left)} are still rolling` : `${count(now.left)} are still rolling`),
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects, side = s.random(), over = () => wet(g);
    switch (spot.kind) {
      case 'spat': return watch(s, id, { x: FOAM.x - 13.5, y: 4.4, z: FOAM.z - 8.5 }, [56, 46], { drift: [0, -0.2, 0], seconds: 2.6 });
      case 'air': return inside(over, s, id, { ahead: 5, inside: 11, up: 1.8, fov: 54 });
      case 'crash': case 'fall': return inside(over, s, id, { ahead: 5.6, inside: 8.6, up: 1.9, fov: 52, look: -0.2 });
      case 'cling': return inside(over, s, id, { ahead: 5, inside: 12, up: 5, fov: 52, look: -0.9 });
      default: return side < 0.5 ? inside(over, s, id, { ahead: 6.4, inside: 6.4, up: 1.4, fov: 52 }) : inside(over, s, id, { ahead: 3.4, inside: 8.8, up: 1.3, fov: 52 });
    }
  },
};
