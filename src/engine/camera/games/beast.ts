import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import { actAt, beastAt, blowOf, END_Z, MONUMENT, NORTH, START_Z, toWorld, wayLeft, type BeastFacts, type Placed } from '../../games/beast/moves';
import type { GameSpot, GameStatus } from '../../games/game';
import { RAIL_Z } from '../../sim/rail';
import { clearView } from '../../sim/world';
import { aboveGround, glide, openAir, type Pose, type Rig, type Surroundings } from '../rigs';
import { Mover } from '../steady';
import type { GameCamera, GamePart, GameWide } from './index';

/**
 * How the beast attack is filmed. During the fight the main camera stays on the beast, as Matthew asked: it goes round it,
 * comes closer and backs off again, but always so that the beast and the whole wave of people around it are in the picture.
 * Whoever gets thrown about is filmed for the second camera, with the beast behind them. Both shake when a fist comes down.
 */

const RISES = 6, ROARED = 9.4;
const CHARGE = 3.6, STAND = 5, GOES_HOME = 5;

/** The latest there is to know, because a shot lasts longer than the beast plans ahead. */
let latest: GameStatus | null = null;
const facts = () => latest!.facts as BeastFacts;
const beast = (s: Surroundings): Placed => beastAt(facts().acts, s.time());

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const soft = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

/** Every blow and every fall goes through the camera too, less so from far away. */
function shaking(s: Surroundings, rig: Rig): Rig {
  return {
    move(t, dt, out) {
      rig.move(t, dt, out);
      const now = s.time(), { acts } = facts(), act = actAt(acts, now), blow = blowOf(act);
      let k = 0;
      if (blow && now > blow.time) k = Math.exp(-(now - blow.time) * 4.5) * (act.clip === 'stomp' ? 1 : 0.4);
      if (act.clip === 'collapse' && now - act.at > 3.05) k = 1.3 * Math.exp(-(now - act.at - 3.05) * 3);
      if (act.clip === 'roar' && now - act.at > 0.9 && now - act.at < 2.7) k = 0.22;
      if (k < 0.01) return;
      const b = beastAt(acts, now), far = Math.hypot(out.eye.x - b.x, out.eye.z - b.z);
      k *= Math.min(1, 16 / far) * 0.42;
      const dy = Math.sin(now * 61) * k, dx = Math.sin(now * 47 + 1) * k * 0.6;
      out.eye.y += dy;
      out.eye.x += dx;
      out.at.y += dy * 0.4;
    },
  };
}

function isOpen(s: Surroundings, eye: Vec3, margin?: number): boolean {
  return openAir(s.blockers, eye, margin) && openAir(s.palms, eye, margin);
}

/** Does anybody stand so close to the lens that they would fill the picture? */
const isCrowded = (s: Surroundings, eye: Vec3) => s.people.some((p) => p.visible && Math.abs(p.x - eye.x) < 1.6 && Math.abs(p.z - eye.z) < 1.6 && eye.y < p.y + 2.4 && eye.y > p.y - 1);

/** Is this a place for a camera: in the open, and not inside the beast? */
function mayStand(s: Surroundings, eye: Vec3, b: Placed): boolean {
  const c = Math.cos(b.yaw), n = Math.sin(b.yaw), dx = eye.x - b.x, dz = eye.z - b.z;
  const x = dx * c - dz * n, z = dx * n + dz * c;
  if (Math.abs(x) < 8.5 && z > -20 && z < 13 && eye.y < b.y + 16) return false;
  return isOpen(s, eye);
}

/**
 * On the far side of someone, looking back at them with the beast behind. `lift` is how much the camera looks up,
 * in metres at the subject.
 */
function beforeTheBeast(s: Surroundings, id: number, o: { radius: number; height: number; lift: number; fov: number; quick?: number }): Rig {
  const p = s.people[id], b = beast(s);
  const out = Math.atan2(p.x - b.x, p.z - b.z);
  const eye = new THREE.Vector3();
  const place = (a: number, up: number, f: Vec3) => {
    eye.set(f.x + Math.sin(a) * o.radius, f.y + 1.2 + up, f.z + Math.cos(a) * o.radius);
    aboveGround(eye);
    eye.y = Math.max(eye.y, 0.25);
    return eye;
  };
  const side = s.random() < 0.5 ? 1 : -1;
  let angle = out + 0.35 * side, height = o.height + 5;
  search: for (const alone of [true, false]) for (const up of [o.height, o.height + 1.5, o.height + 4]) for (const turn of [0.35, -0.35, 0.8, -0.8, 1.25, -1.25, 1.7, -1.7]) {
    place(out + turn * side, up, p);
    if (!mayStand(s, eye, b) || (alone && isCrowded(s, eye)) || !clearView(s.blockers, eye, { x: p.x, y: p.y + 1.3, z: p.z })) continue;
    [angle, height] = [out + turn * side, up];
    break search;
  }
  const mover = new Mover(new THREE.Vector3(p.x, p.y, p.z), o.quick ? o.quick * 2 : 0.55, 25), turning = side * 0.05;
  let over = 0;
  return shaking(s, {
    move(t, dt, pose) {
      const f = mover.to(p, dt);
      // Up over whatever they flew past, and down again only slowly.
      const free = isOpen(s, place(angle + turning * t, height + over, f), 0.8);
      over = Math.min(12, Math.max(0, over + (free ? -0.4 : 9) * dt));
      pose.eye.copy(place(angle + turning * t, height + over, f));
      pose.at.set(f.x, f.y + 1.2 + o.lift, f.z);
      pose.fov = o.fov;
    },
  });
}

/** From behind someone's shoulder, up at what they are aiming for. */
function overTheShoulder(s: Surroundings, id: number): Rig {
  const p = s.people[id], side = s.random() < 0.5 ? 1 : -1;
  const mover = new Mover(new THREE.Vector3(p.x, p.y, p.z), 0.6);
  return shaking(s, {
    move(_t, dt, pose) {
      const f = mover.to(p, dt), b = beast(s), a = Math.atan2(f.x - b.x, f.z - b.z);
      pose.eye.set(f.x + Math.sin(a) * 5 + Math.cos(a) * 1.9 * side, f.y + 2.2, f.z + Math.cos(a) * 5 - Math.sin(a) * 1.9 * side);
      aboveGround(pose.eye);
      pose.at.set(f.x + (b.x - f.x) * 0.5, f.y + 3.6, f.z + (b.z - f.z) * 0.5);
      pose.fov = 54;
    },
  });
}

/** From beside its back, looking down at who is on it, with the crowd far below. From further forward its horns are in the way, and lower down so is all of it. */
function onItsBack(s: Surroundings, id: number): Rig {
  const p = s.people[id], b = beast(s);
  const start = b.yaw + (s.random() < 0.5 ? 1 : -1) * (1.4 + s.random() * 0.4), turn = (s.random() - 0.5) * 0.14;
  const f = new THREE.Vector3(p.x, Math.max(p.y, 11), p.z), goal = new THREE.Vector3(), from = new THREE.Vector3(b.x, 0, b.z);
  return shaking(s, {
    move(t, dt, pose) {
      const now = beast(s), a = start + turn * t;
      f.lerp(goal.set(p.x, p.y, p.z), soft(dt, 0.3));
      from.lerp(goal.set(now.x, 0, now.z - 2.5), soft(dt, 0.35));
      pose.eye.set(from.x + Math.sin(a) * 11, 18.6, from.z + Math.cos(a) * 11);
      pose.at.set(f.x, f.y + 0.7, f.z);
      pose.fov = 42;
    },
  });
}

/** All of it from one side, keeping up as it goes. */
function fromTheSide(s: Surroundings, o: { away: number; height: number; ahead: number; fov: number; look?: number; push?: number }): Rig {
  const first = beast(s);
  let side = s.random() < 0.5 ? 1 : -1;
  const at = new THREE.Vector3(), eye = new THREE.Vector3(), goal = new THREE.Vector3();
  const stand = (b: Placed, out: THREE.Vector3, up = o.height) => {
    const p = toWorld({ x: b.x, z: b.z, yaw: Math.PI }, side * o.away, o.ahead);
    return out.set(p.x, up, p.z);
  };
  let { height } = o;
  search: for (height of [o.height, o.height + 4, o.height + 9]) for (const flip of [1, -1]) {
    side *= flip;
    if (openAir(s.blockers, stand(first, eye, height)) && clearView(s.blockers, eye, V(first.x, 8, first.z - 4))) break search;
  }
  stand(first, eye, height);
  const look = (b: Placed, out: THREE.Vector3) => out.set(b.x, o.look ?? 6.5, b.z - 4);
  look(first, at);
  return shaking(s, {
    move(t, dt, pose) {
      const b = beast(s);
      eye.lerp(stand(b, goal, height), soft(dt, 0.9));
      at.lerp(look(b, goal), soft(dt, 0.6));
      pose.eye.copy(eye).lerp(at, Math.min(0.3, (o.push ?? 0) * t));
      aboveGround(pose.eye);
      pose.at.copy(at);
      pose.fov = o.fov;
    },
  });
}

/** How to go round the beast: from how high up in radians, how fast, and how close, from beginning to end. 1 is just far enough off for the beast and the people around it. */
interface Course { up: number; spin: number; near: readonly [number, number]; /** From which side, in radians from straight ahead of the beast, and how much to either side of that. */ side: number; give: number; /** Metres above the ground of what it looks at. Rather high up, because the health bar covers the top of the picture. */ look: number }

const COURSES = {
  /** Half way round, closing in or backing off. */
  round: { up: 0.42, spin: 0.075, near: [1.2, 0.72], side: 0, give: Math.PI, look: 8 },
  /** From behind the crowd, so that it towers over them. */
  low: { up: 0.2, spin: 0.045, near: [0.95, 0.7], side: 0, give: 1.3, look: 10 },
  /** Down on all of the wave. */
  high: { up: 0.85, spin: 0.055, near: [1.15, 0.95], side: 0, give: Math.PI, look: 5 },
  /** Over its shoulders, at what it sees: the crowd, and beyond them the town. */
  back: { up: 0.5, spin: 0.04, near: [0.85, 1.05], side: Math.PI, give: 0.5, look: 6.5 },
  /** Its head and its back, with whoever is up there. */
  close: { up: 0.5, spin: 0.09, near: [0.62, 0.55], side: 0, give: 2.4, look: 11 },
} satisfies Record<string, Course>;
type CourseId = keyof typeof COURSES;

/** How far from the beast most of the people in the fight are. */
function reachOf(s: Surroundings, b: Placed): number {
  const far = s.people.filter((p) => p.inEvent && p.visible).map((p) => Math.hypot(p.x - b.x, p.z - b.z)).sort((x, y) => x - y);
  return Math.min(36, Math.max(13, far[Math.floor(far.length * 0.8)] ?? 0));
}

/** Round the beast on one of these courses. Of all sides, it starts from one with an open view of it and of the people. */
function roundTheBeast(s: Surroundings, id: CourseId, seconds: number): Rig {
  const { up, spin, side, give, look, near } = COURSES[id], first = beast(s);
  const [from, to] = id === 'round' && s.random() < 0.5 ? [near[1], near[0]] : near;
  let reach = reachOf(s, first);
  const at = new THREE.Vector3(first.x, look, first.z - 2.5), goal = new THREE.Vector3(), eye = new THREE.Vector3();
  const place = (angle: number, height: number, k: number, out: THREE.Vector3) => {
    const d = Math.max(27, (reach * 1.4 + 25) * (from + (to - from) * k));
    out.set(at.x + Math.sin(angle) * Math.cos(height) * d, at.y + Math.sin(height) * d, at.z + Math.cos(angle) * Math.cos(height) * d);
    aboveGround(out);
    return out;
  };
  const around = s.blockers.filter((b) => b.x1 > first.x - 90 && b.x0 < first.x + 90 && b.z1 > first.z - 90 && b.z0 < first.z + 90);
  const nearby = { ...s, blockers: around };
  const sees = (b: Placed) => clearView(around, eye, V(b.x, 9, b.z));
  // A few of the people, from all over the crowd.
  const some = s.people.filter((p) => p.inEvent && p.visible && p.y < 2).filter((_, i, all) => i % Math.ceil(all.length / 8) === 0);
  let start = NORTH + side, turn = spin, best = -Infinity;
  for (let i = 0; i < 12; i++) {
    const a = NORTH + side + ((i + s.random()) / 6 - 1) * give, way = s.random() < 0.5 ? spin : -spin;
    // Rather from the front, where its face is and most of the people are.
    let score = s.random() * 1.2 + 0.8 * Math.cos(a - NORTH - side) + (Math.sin(a) * s.sun.x + Math.cos(a) * s.sun.z) * 0.5;
    for (const k of [0, 0.5, 1]) {
      place(a + way * seconds * k, up, k, eye);
      if (!isOpen(nearby, eye, 1.5)) score -= 4;
      if (!sees(first)) score -= 3;
      score += (1.5 * some.filter((p) => clearView(around, eye, V(p.x, p.y + 1.2, p.z))).length) / Math.max(1, some.length);
    }
    if (score > best) [best, start, turn] = [score, a, way];
  }
  let over = 0;
  return shaking(s, {
    move(t, dt, pose) {
      const b = beast(s), k = Math.min(1, t / seconds), e = k * k * (3 - 2 * k);
      at.lerp(goal.set(b.x, look, b.z - 2.5), soft(dt, 0.8));
      reach += (reachOf(s, b) - reach) * soft(dt, 2.5);
      // Higher up, over whatever would come in between.
      place(start + turn * t, up + over, e, eye);
      const free = isOpen(nearby, eye, 1.2) && sees(b);
      over = Math.min(1.35 - up, Math.max(0, over + (free ? -0.03 : 0.5) * dt));
      pose.eye.copy(place(start + turn * t, up + over, e, eye));
      pose.at.copy(at);
      pose.fov = 46;
    },
  });
}

/** Past the monument at what is coming for it. The closer it gets, the more it fills the picture. */
function fromTheSquare(s: Surroundings, seconds: number, low: boolean): Rig {
  const side = s.random() < 0.5 ? 1 : -1, at = new THREE.Vector3(), goal = new THREE.Vector3();
  const first = beast(s);
  at.set(first.x, 7.5, first.z - 6);
  return shaking(s, {
    move(t, dt, pose) {
      const b = beast(s), k = Math.min(1, t / seconds);
      at.lerp(goal.set(b.x, 9, b.z - 6), soft(dt, 0.7));
      pose.eye.set(side * (17 - k * 2), low ? 2.4 + k * 0.8 : 14 - k * 2, MONUMENT.z - (low ? 9 : 13));
      pose.at.copy(at).x += side * 1.2;
      const d = pose.eye.distanceTo(at);
      pose.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan((low ? 13 : 17) / d)), 26, 60);
    },
  });
}

const all = (g: GameStatus) => (g.entered === 1 ? 'one of you' : `${g.entered.toLocaleString('en')} people`);
const toGo = (s: Surroundings) => Math.ceil(wayLeft(beast(s).z));

/** The course before this one, so that no two in a row look alike. */
let last: CourseId | 'square' | null = null;

/** In turn how far it still has to go, and what is happening to one of the players down there. */
function whatHappens(s: Surroundings): (g: GameStatus) => string {
  const WAY = 3, SOMEBODY = 3.2;
  let until = s.time() + WAY, about = '';
  return (g) => {
    const now = s.time();
    if (now >= until) {
      about = about ? '' : g.spots.find((o) => s.people[o.subjects[0]].player && !o.title)?.caption ?? '';
      until = now + (about ? SOMEBODY : WAY);
    }
    return about || `The beast is ${toGo(s)} metres from the monument`;
  };
}

export const BEAST_CAMERA: GameCamera = {
  meets: { eye: V(5.5, 3.4, 38.8), at: V(0, 1.2, 52), place: 'The beach' },

  opening(g, time) {
    latest = g;
    const age = time - g.partAt;
    switch (g.part) {
      case 'rise': return age < RISES - 0.2 ? 'beast-rises' : 'beast-roars';
      case 'fight': return age < CHARGE ? 'beast-charge' : null;
      case 'stand': return age < STAND ? 'beast-stand' : null;
      case 'fall': return g.stage === 'playing' ? 'beast-falls' : null;
      case 'lost': return g.stage === 'playing' ? 'beast-wins' : 'beast-leaves';
      default: return null;
    }
  },

  part(part, g, s): GamePart {
    latest = g;
    const place = 'The beach';
    switch (part) {
      case 'beast-rises':
        return {
          rig: shaking(s, glide({ eye: V(4.6, 1.6, 42), at: V(0, 2.4, 62) }, { eye: V(3.4, 3.2, 38.8), at: V(0, 9.5, 62) }, 54, RISES)), place,
          caption: () => 'Something is coming out of the sea', title: () => (s.time() - g.partAt > 2.4 ? { text: 'The beast is coming', note: `${all(g)} against one` } : null),
        };
      case 'beast-roars':
        return { rig: shaking(s, glide({ eye: V(-10, 2.6, 41.5), at: V(0, 8.6, 58) }, { eye: V(-8.6, 2.9, 43.5), at: V(0, 9.6, 58) }, 52, ROARED - RISES)), place, caption: () => 'The beast is not in a good mood' };
      case 'beast-charge':
        return {
          rig: shaking(s, glide({ eye: V(26, 7, 39), at: V(1, 2, 53) }, { eye: V(21, 7.5, 41), at: V(0, 3.4, 57) }, 52, CHARGE)), place,
          caption: () => 'Everybody is running at the beast', title: () => ({ text: 'Defend the town', note: 'Stop it before it reaches the monument' }),
        };
      case 'beast-stand': {
        const title = { text: 'The last stand', note: `${toGo(s)} metres from the monument` };
        return { rig: fromTheSquare(s, STAND, true), place: 'Town square', caption: () => 'The beast is almost at the monument', title: () => title };
      }
      case 'beast-falls':
        return {
          rig: fromTheSide(s, { away: 25, height: 4, ahead: 15, fov: 50, look: 6, push: 0.03 }), place: 'The road from the beach', caption: () => 'The beast is going down',
          title: () => (s.time() - g.partAt > 3 ? { text: 'The beast is down', note: facts().finisher ? `${facts().finisher} struck the last blow` : 'You did it' } : null),
        };
      case 'beast-wins':
        return { rig: fromTheSquare(s, 4, true), place: 'Town square', caption: () => 'The beast has reached the monument', title: () => ({ text: 'The beast got through', note: `With ${Math.max(1, Math.round((100 * facts().health) / facts().most))}% of its health left` }) };
      default: {
        const began = s.time();
        return {
          rig: glideAfter(s), place: 'The road from the beach', caption: () => 'The beast is going home',
          title: () => (s.time() - began < GOES_HOME ? { text: 'Off it goes again', note: 'It only wanted to see the monument' } : null),
        };
      }
    }
  },

  holds: true,

  wide(g, s, news): GameWide {
    latest = g;
    const { z } = beast(s), near = 1 - wayLeft(z) / (START_Z - END_Z), seconds = 9 + s.random() * 3;
    const shot = (rig: Rig): GameWide => ({ rig, seconds, place: placeOf(z), tagRange: 60, caption: whatHappens(s) });
    if (news?.kind === 'charge') return shot(fromTheSquare(s, 5, false));
    if (news?.kind === 'train') return shot(fromTheSide(s, { away: 27, height: 7, ahead: beast(s).z - RAIL_Z + 9, fov: 50, look: 5 }));
    if (news?.kind === 'rider') return shot(roundTheBeast(s, 'close', seconds));
    const chances: [CourseId | 'square', number][] = [['round', 4], ['low', 2], ['high', 1.5], ['back', 1.5], ['close', 1], ['square', near * 3]];
    const open = chances.filter(([id]) => id !== last);
    let luck = s.random() * open.reduce((sum, [, n]) => sum + n, 0);
    const id = (last = (open.find(([, n]) => (luck -= n) < 0) ?? open[0])[0]);
    return shot(id === 'square' ? fromTheSquare(s, seconds, false) : roundTheBeast(s, id, seconds));
  },

  spot(spot: GameSpot, g, s) {
    latest = g;
    const [id] = spot.subjects;
    const doing = s.people[id].doing;
    switch (spot.kind) {
      // It comes straight at you.
      case 'charge': return fromTheSquare(s, 5, false);
      case 'train': return fromTheSide(s, { away: 23, height: 5, ahead: beast(s).z - RAIL_Z + 9, fov: 48, look: 5 });
      case 'rider': return onItsBack(s, id);
      case 'flying': return beforeTheBeast(s, id, { radius: 11, height: 1.2, lift: 0.6, fov: 50, quick: 0.16 });
      case 'danger': return beforeTheBeast(s, id, { radius: 9.5, height: -0.4, lift: 2.6, fov: 56, quick: 0.2 });
      case 'splash': return beforeTheBeast(s, id, { radius: 7, height: 1.2, lift: 0.4, fov: 44 });
      case 'medic': return beforeTheBeast(s, id, { radius: 5.5, height: 0.5, lift: 1.5, fov: 50 });
      case 'shoot': return overTheShoulder(s, id);
      default: return doing.startsWith('riding') ? onItsBack(s, id) : beforeTheBeast(s, id, { radius: 6.5, height: -0.3, lift: 1.7, fov: 54, quick: 0.25 });
    }
  },
};

/** Stays where it is while the beast walks back into the sea. */
function glideAfter(s: Surroundings): Rig {
  const b = beast(s), at = new THREE.Vector3(b.x, 7, b.z), goal = new THREE.Vector3();
  return shaking(s, {
    move(t, dt, pose: Pose) {
      const now = beast(s);
      at.lerp(goal.set(now.x, 5.5, now.z), soft(dt, 0.5));
      pose.eye.set(17, 9 + t * 0.4, MONUMENT.z - 4 + t * 0.8);
      pose.at.copy(at);
      pose.fov = 48 - t * 1.4;
    },
  });
}

const placeOf = (z: number) => (z > 50 ? 'The beach' : z > 30 ? 'The road from the beach' : 'Town square');
