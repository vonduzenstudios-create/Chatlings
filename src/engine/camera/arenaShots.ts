import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { crossingOf, type Berth } from '../arena/airship';
import { SHIP } from '../arena/battle';
import { FLOOR, seatsTop } from '../arena/colosseum';
import { ISLAND } from '../arena/island';
import type { Circle } from '../arena/storm';
import { venueOf } from '../arena/venues';
import type { BattleStatus } from '../feed';
import { groundHeight } from '../view/terrain';
import { besideShip, royaleCall } from './royaleShots';
import { clearView } from '../sim/world';
import { bestAngle, focusOf, glide, openAir, type Rig, type Surroundings } from './rigs';
import { Beside } from './apart';
import { Level, Mover, shortOfCliffs } from './steady';

/**
 * How the arena is filmed. The call to fight shows the colosseum, the countdown happens over the town, and in between the airship
 * comes in from the sea. Then one fighter is followed up a rope, everyone goes up at once, and the camera flies over the rim of the
 * colosseum with the airship and watches them land.
 */

export type ArenaPart = 'arena-call' | 'arena-ship' | 'arena-countdown' | 'arena-taken' | 'arena-everyone' | 'arena-crossing' | 'arena-landing';

/** Seconds that the call to fight stays up, and that the countdown starts before entries close. */
const CALL = 7;
export const COUNTDOWN = 8;
/** The airship is filmed from this long before the start until the countdown. */
const SHIP_FROM = 19;
/** When the picture changes during the lift-off and during the drop. */
const TAKEN = 3.4;
const CROSSING = SHIP.arrives;
/** Where they jump from an airship that flies on, the camera stays with it until the last one that it waits for has jumped. */
const crossingOver = ({ venue }: BattleStatus) => { const { crossing, takes } = venueOf(venue); return crossing && takes ? takes.drop - crossing.falls : CROSSING; };

/** The part of the opening that belongs on the main camera now, or null when it is free. */
export function arenaPart(battle: BattleStatus, startsIn: number, time: number): ArenaPart | null {
  const age = time - battle.phaseAt;
  switch (battle.phase) {
    case 'entries': return age < CALL ? 'arena-call' : startsIn <= COUNTDOWN ? 'arena-countdown' : startsIn <= SHIP_FROM ? 'arena-ship' : null;
    case 'lift-off': return age < TAKEN && battle.star !== null ? 'arena-taken' : 'arena-everyone';
    case 'drop': return age < crossingOver(battle) || battle.star === null ? 'arena-crossing' : 'arena-landing';
    default: return null;
  }
}

const fighters = (n: number) => `${n.toLocaleString('en')} fighters`;

export function arenaTitle(part: ArenaPart, battle: BattleStatus, startsIn: number): { text: string; note: string } | null {
  const left = Math.ceil(startsIn);
  switch (part) {
    case 'arena-call': return { text: `The ${battle.prize} is open`, note: `Type ${battle.command} to enter` };
    case 'arena-countdown': return { text: `The ${battle.prize}`, note: left > 0 ? `Entries close in ${left}` : 'Entries are closed' };
    case 'arena-taken': case 'arena-everyone': return { text: `${fighters(battle.entered)} going up`, note: 'Entries are closed' };
    case 'arena-crossing': return { text: venueOf(battle.venue).rule, note: `${fighters(battle.entered)} over ${venueOf(battle.venue).grounds.name.replace(/^The /, 'the ')}` };
    case 'arena-ship': case 'arena-landing': return null;
  }
}

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export function arenaRig(part: ArenaPart, s: Surroundings, { star, field, mark, venue }: BattleStatus, ship: () => Berth): Rig {
  const { crossing, grounds } = venueOf(venue);
  if (grounds.cliffs && part === 'arena-call') return royaleCall(grounds, CALL + 1);
  if (crossing && part === 'arena-crossing') return besideShip(ship, field, crossingOf(field, crossing).from.yaw);
  switch (part) {
    // From the feet of the giants at the gate up over the rim, until the whole floor lies open.
    case 'arena-call': return sweep([V(X - 44, 9, Z - 262), V(X - 74, 30, Z - 226), V(X - 58, 92, Z - 188)], [V(X - 20, 32, Z - 158), V(X + 4, 34, Z - 140), V(X + 6, 0, Z - 6)], 52, CALL + 1);
    case 'arena-countdown': return dive([V(100, 58, 132), V(56, 24, 86), V(29, 8, 66)], [V(4, 6, 10), V(1, 27, 9)], COUNTDOWN);
    // It comes in from the sea and passes right over the beach.
    case 'arena-ship': return watchShip(ship, V(27, 3.4, 58));
    case 'arena-taken': return lookUp(s, star!, 7);
    case 'arena-everyone': return glide({ eye: V(40, 11, 66), at: V(3, 23, 9) }, { eye: V(58, 30, 88), at: V(1, 30, 9) }, 54, 8);
    // Behind the airship, over the heads of the giants and the rim. Then it hangs over the floor.
    case 'arena-crossing': return sweep([V(X + 92, 58, Z - 246), V(X + 74, 88, Z - 178), V(X + 44, 96, Z - 112)], [V(X, 62, Z - 130), V(X, 52, Z - 40), V(field.x, 34, field.z)], 58, CROSSING + 0.6);
    case 'arena-landing': return lookUp(s, star!, 7.8, mark);
  }
}

/** The middle of the colosseum. */
const { x: X, z: Z } = ISLAND;

const vector = (v: Vec3) => new THREE.Vector3(v.x, v.y, v.z);

/** Hangs in the sky for a moment, dives, and settles as the time runs out. */
function dive(eye: [Vec3, Vec3, Vec3], at: [Vec3, Vec3], seconds: number): Rig {
  const curve = new THREE.QuadraticBezierCurve3(...(eye.map(vector) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]));
  const [from, to] = at.map(vector);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / seconds);
      const e = k * k * k * (k * (6 * k - 15) + 10);
      curve.getPoint(e, out.eye);
      out.at.lerpVectors(from, to, Math.min(1, e * 1.15));
      out.fov = 50 - 6 * e;
    },
  };
}

/** Flies a curve past three points, and looks at three others on the way. */
function sweep(eye: [Vec3, Vec3, Vec3], at: [Vec3, Vec3, Vec3], fov: number, seconds: number): Rig {
  const [path, look] = [eye, at].map((points) => new THREE.CatmullRomCurve3(points.map(vector), false, 'centripetal'));
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / seconds), e = k * (2 - k) * 0.5 + k * k * (3 - 2 * k) * 0.5;
      path.getPoint(e, out.eye);
      look.getPoint(e, out.at);
      out.fov = fov;
    },
  };
}

/** Follows the airship with the eyes, from one place. */
function watchShip(ship: () => Berth, from: Vec3): Rig {
  return {
    move(_t, _dt, out) {
      const { x, y, z } = ship();
      out.eye.set(from.x, Math.max(from.y, groundHeight(from.x, from.z) + 2.4), from.z);
      out.at.set(x, y + 7, z);
      out.fov = 50;
    },
  };
}

/** From the ground beside someone who is on their way up, or down to the place where they land. */
function lookUp(s: Surroundings, id: number, radius: number, mark: { x: number; z: number } | null = null): Rig {
  const star = mark ? { ...s.people[id], ...mark } : { ...s.people[id] };
  const ground = mark ? groundHeight(star.x, star.z) : star.y;
  // Look for a clear view of where they stand, not of where they are in the air.
  const standing = { ...s, people: s.people.map((p) => (p.id === id ? { ...p, x: star.x, z: star.z, y: ground, speed: 0 } : p)) };
  // From low down, or over whatever grows there.
  let angle: number | null = null, lift = 0;
  for (lift of [-0.5, 1.5, 4, 7]) if ((angle = bestAngle(standing, [id], radius, lift, { face: 1.6 })) !== null) break;
  const from = angle ?? star.yaw;
  const goal = new THREE.Vector3();
  return {
    move(t, _dt, out) {
      const p = s.people[id];
      const r = radius - Math.min(1, t / 4) * 0.8;
      out.eye.set(star.x + Math.sin(from) * r, 0, star.z + Math.cos(from) * r);
      out.eye.y = Math.max(groundHeight(out.eye.x, out.eye.z) + 0.6, ground + 1.25 + lift);
      goal.set(p.x, p.y + 1.25, p.z);
      // Never quite straight up, where the picture would spin.
      out.at.set(goal.x, Math.min(goal.y, ground + r * 5), goal.z);
      out.fov = 46 + Math.min(12, Math.max(0, goal.y - ground - 2) * 1.2);
    },
  };
}

/** Films a fight side-on, moving back and in as the two part and close. `always` settles for a poor view rather than none. */
export function duelRig(s: Surroundings, ids: number[], always = false): Rig | null {
  const apart = () => {
    const [a, b] = ids.map((id) => s.people[id]);
    return Math.hypot(a.x - b.x, a.z - b.z);
  };
  const reach = () => 5.4 + Math.min(20, apart()) * 0.95;
  const high = s.random() < 0.3;
  const height = high ? 4.4 : 0.9 + s.random() * 0.7;
  const turn = (s.random() < 0.5 ? -1 : 1) * (0.06 + s.random() * 0.08);
  const room = new Level(reach(), 1.3);
  let radius = room.at;
  let lift = height;
  let angle = bestAngle(s, ids, radius, lift, { turn, seconds: 7 });
  // Trees all round: from above.
  for (lift of angle === null ? [4, 7, 12] : []) if ((angle = bestAngle(s, ids, radius, lift)) !== null) break;
  if (angle === null && !always) return null;
  const start = angle ?? s.random() * Math.PI * 2;
  const mover = new Mover(focusOf(s, ids, new THREE.Vector3()), 0.55), goal = new THREE.Vector3(), upright = new THREE.Vector3(), settle = shortOfCliffs(), beside = new Beside();
  return {
    move(t, dt, out) {
      focusOf(s, ids, goal);
      // Whoever won it soon runs off to the next one, so stay with them.
      const standing = ids.filter((id) => s.people[id].pose !== 'down');
      if (standing.length === 1) goal.lerp(focusOf(s, standing, upright), 0.7);
      const point = mover.to(goal, dt);
      radius = room.to(reach(), dt);
      // They circle round each other, so the camera does too if one would hide the other.
      const a = beside.from(start + turn * t, s.people[ids[0]], s.people[ids[1]], dt);
      out.at.copy(point);
      out.at.y -= 0.15;
      out.eye.set(point.x + Math.sin(a) * radius, point.y + lift + Math.max(0, radius - 9) * 0.3, point.z + Math.cos(a) * radius);
      settle(out.eye, out.at, dt);
      out.fov = 43;
    },
  };
}

const placeOf = (s: Surroundings, id: number, y: number, out: THREE.Vector3) => { const p = s.people[id]; return out.set(p.x, p.y + y, p.z); };

/** Someone shooting: over their shoulder at whoever they aim at, or the other way round, with the arrow coming towards us. */
/** Nothing but air between two points, as far as hills and cliffs go. */
function overLand(a: Vec3, b: Vec3): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 1.2);
  for (let k = 0; k < steps; k++) { const u = k / steps; if (groundHeight(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) + 0.3 > a.y + (b.y - a.y) * u) return false; }
  return true;
}

export function archerRig(s: Surroundings, [archer, target]: number[]): Rig | null {
  const from = new THREE.Vector3(), to = new THREE.Vector3(), eye = new THREE.Vector3();
  const incoming = s.random() < 0.35;
  const [near, far] = incoming ? [target, archer] : [archer, target];
  // Behind and a little to one side of whoever is nearest.
  let a = 0;
  const place = (side: number, back: number, up: number) => {
    // Further to the side when the two are close to each other, or the one in front would hide the other.
    side *= 1 + 1.3 * Math.min(1, Math.max(0, (7 - Math.hypot(from.x - to.x, from.z - to.z)) / 4));
    eye.set(from.x + Math.sin(a) * back + Math.cos(a) * side, from.y + up, from.z + Math.cos(a) * back - Math.sin(a) * side);
  };
  placeOf(s, near, 1.25, from);
  placeOf(s, far, 1.1, to);
  const behind = () => Math.atan2(from.x - to.x, from.z - to.z);
  a = behind();
  const first = s.random() < 0.5 ? 1 : -1;
  for (const [side, back, up] of [[1.6 * first, 4.2, 1.1], [-1.6 * first, 4.2, 1.1], [2 * first, 5, 2.3], [-2 * first, 5, 2.3], [1.3 * first, 2.9, 0.7], [-1.3 * first, 2.9, 0.7]] as const) {
    place(side, back, up);
    eye.y = Math.max(eye.y, groundHeight(eye.x, eye.z) + 0.6);
    if (!openAir(s.blockers, eye) || !clearView(s.blockers, eye, from) || !clearView(s.blockers, eye, to) || !overLand(eye, from) || !overLand(eye, to)) continue;
    const goal = new THREE.Vector3(), look = new THREE.Vector3(), one = new Mover(from, 0.5), other = new Mover(to, 0.5), settle = shortOfCliffs();
    return {
      move(t, dt, out) {
        from.copy(one.to(placeOf(s, near, 1.25, goal), dt));
        to.copy(other.to(placeOf(s, far, 1.1, goal), dt));
        // It doesn't swing round at once when one of them runs past the other.
        const turn = behind() - a;
        a += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt / 0.9));
        place(side, back, up);
        settle(eye, from, dt);
        out.eye.copy(eye);
        // Between the two, so that both stay in the picture, and closer on the one far away as time goes on.
        out.at.copy(look.lerpVectors(from, to, 0.6));
        // One of them may go down behind a rise.
        out.at.y = Math.max(out.at.y, groundHeight(out.at.x, out.at.z) + 0.8);
        out.fov = 46 - Math.min(5, t);
      },
    };
  }
  return null;
}

/** Runs ahead of someone who is running for their life, with whoever is after them behind. */
export function chaseRig(s: Surroundings, [runner, hunter]: number[]): Rig | null {
  const p = s.people[runner];
  const side = s.random() < 0.5 ? 1 : -1;
  for (const [angle, radius, height] of [[0.45 * side, 7.4, 1.3], [-0.45 * side, 7.4, 1.3], [1.2 * side, 8.6, 2], [-1.2 * side, 8.6, 2], [0.5 * side, 9.5, 5.5]]) {
    const clear = [0, 5, 10].every((ahead) => {
      const f = { x: p.x + Math.sin(p.yaw) * ahead, y: p.y + 1.3, z: p.z + Math.cos(p.yaw) * ahead };
      const eye = { x: f.x + Math.sin(p.yaw + angle) * radius, y: f.y + height, z: f.z + Math.cos(p.yaw + angle) * radius };
      return openAir(s.blockers, eye) && clearView(s.blockers, eye, f);
    });
    if (!clear) continue;
    const goal = new THREE.Vector3(), front = new Mover(placeOf(s, runner, 1.2, goal), 0.6), back = new Mover(placeOf(s, hunter, 1.2, goal), 0.8), settle = shortOfCliffs();
    let facing = p.yaw;
    const beside = new Beside();
    return {
      move(_t, dt, out) {
        const point = front.to(placeOf(s, runner, 1.2, goal), dt), behind = back.to(placeOf(s, hunter, 1.2, goal), dt);
        facing += Math.atan2(Math.sin(p.yaw - facing), Math.cos(p.yaw - facing)) * (1 - Math.exp(-dt / 1.3));
        const a = beside.from(facing + angle, p, s.people[hunter], dt);
        out.eye.set(point.x + Math.sin(a) * radius, point.y + height, point.z + Math.cos(a) * radius);
        settle(out.eye, point, dt);
        // A little towards the one behind, but never so far that the runner leaves the picture.
        out.at.copy(point).lerp(behind, Math.min(0.28, 1.6 / Math.max(1, point.distanceTo(behind))));
        out.fov = 48;
      },
    };
  }
  return null;
}

/** Starts among the people who have just landed in the middle, and rises while they scatter to the weapons. */
export function dashRig({ x, z, r }: Circle): Rig {
  const y = groundHeight(x, z);
  return sweep([V(x + 2, y + 6, z + 20), V(x + 4, y + r * 0.5 + 6, z + r * 0.5 + 14), V(x + 6, y + r * 0.85 + 10, z + r * 0.9 + 12)], [V(x, y + 2, z), V(x, y, z), V(x, y, z + r * 0.08)], 52, DASH);
}
/** Seconds that it takes. */
export const DASH = 7;

/** The whole battlefield: circling it, or looking straight down into the storm. */
export function islandRig(random: () => number, circle: Circle, above: boolean, most = 140): Rig {
  let start = random() * Math.PI * 2, lift = 0;
  const turn = (random() < 0.5 ? -1 : 1) * 0.045;
  const ground = Math.max(0, groundHeight(circle.x, circle.z));
  const r = Math.max(8, Math.min(circle.r, above ? 150 : most));
  const place = (t: number, eye: THREE.Vector3) => {
    const a = start + turn * t, away = above ? r * 0.35 : r * 1.25 + 12;
    return eye.set(circle.x + Math.sin(a) * away, ground + (above ? r * 2.6 + 9 : r * 0.62 + 9) + lift - t * 0.25, circle.z + Math.cos(a) * away);
  };
  // From where no cliff is in the way, and higher up if they are all round.
  const eye = new THREE.Vector3(), middle = new THREE.Vector3(circle.x, ground + 1.2, circle.z);
  for (let tries = 0; tries < 24 && ![0, 4, 8].every((t) => overLand(place(t, eye), middle)); tries++) { start += Math.PI / 4; lift = Math.floor((tries + 1) / 8) * (r * 0.4 + 8); }
  return {
    move(t, _dt, out) {
      place(t, out.eye);
      out.at.set(circle.x, ground, circle.z);
      out.fov = 44;
    },
  };
}

/** The two of a final in their corners, from the side, coming closer. They stand west and east of the middle, so neither hides the other. */
export function finalRig(random: () => number, { x, z }: Circle): Rig {
  const y = groundHeight(x, z), side = random() < 0.5 ? 0 : Math.PI, turn = (random() < 0.5 ? -1 : 1) * 0.04;
  return {
    move(t, _dt, out) {
      const a = side + turn * (t - 4), away = 7 + 6 * Math.exp(-t / 2.2);
      out.eye.set(x + Math.sin(a) * away, y + 1.3 + away * 0.16, z + Math.cos(a) * away);
      // Low, so that the title below doesn't cover them.
      out.at.set(x, y + 0.45, z);
      out.fov = 44;
    },
  };
}

/** From the last row of the lower stands, over everybody's heads and down to where the fight is. */
export function standsRig(random: () => number, circle: Circle): Rig {
  const dx = circle.x - X, dz = circle.z - Z;
  const start = Math.atan2(dx, dz) + (random() - 0.5) * 1.6, turn = (random() < 0.5 ? -1 : 1) * 0.022;
  return {
    move(t, _dt, out) {
      const a = start + turn * t, { d, up } = seatsTop;
      out.eye.set(X + Math.sin(a) * d, FLOOR.y + up, Z + Math.cos(a) * d);
      // Down far enough to have the people in the rows below in the picture.
      const far = Math.hypot(circle.x - out.eye.x, circle.z - out.eye.z);
      out.at.set(circle.x, out.eye.y - far * 0.27, circle.z);
      out.fov = 52;
    },
  };
}
