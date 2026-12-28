import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { ISLAND, islandHeight } from '../arena/island';
import type { BattleStatus } from '../feed';
import { groundHeight } from '../view/terrain';
import { bestAngle, focusOf, glide, type Rig, type Surroundings } from './rigs';

/**
 * How the arena is filmed. The call to fight and the countdown happen over the town. Then one fighter
 * is followed up a beam, everyone goes up at once, and the camera crosses the sea to watch them land.
 */

export type ArenaPart = 'arena-call' | 'arena-countdown' | 'arena-taken' | 'arena-everyone' | 'arena-crossing' | 'arena-landing';

/** Seconds that the call to fight stays up, and that the countdown starts before entries close. */
const CALL = 7;
export const COUNTDOWN = 8;
/** When the picture changes during the lift-off and during the drop. */
const TAKEN = 3.4;
const CROSSING = 3.4;

/** The part of the opening that belongs on the main camera now, or null when it is free. */
export function arenaPart(battle: BattleStatus, startsIn: number, time: number): ArenaPart | null {
  const age = time - battle.phaseAt;
  switch (battle.phase) {
    case 'entries': return age < CALL ? 'arena-call' : startsIn <= COUNTDOWN ? 'arena-countdown' : null;
    case 'lift-off': return age < TAKEN && battle.star !== null ? 'arena-taken' : 'arena-everyone';
    case 'drop': return age < CROSSING || battle.star === null ? 'arena-crossing' : 'arena-landing';
    default: return null;
  }
}

const fighters = (n: number) => `${n.toLocaleString('en')} fighters`;

export function arenaTitle(part: ArenaPart, battle: BattleStatus, startsIn: number): { text: string; note: string } | null {
  const left = Math.ceil(startsIn);
  switch (part) {
    case 'arena-call': return { text: 'The arena is open', note: 'Type !arena to enter' };
    case 'arena-countdown': return { text: 'The arena', note: left > 0 ? `Entries close in ${left}` : 'Entries are closed' };
    case 'arena-taken': case 'arena-everyone': return { text: `${fighters(battle.entered)} going up`, note: 'Entries are closed' };
    case 'arena-crossing': return { text: 'Last one standing wins', note: `${fighters(battle.entered)}, one island` };
    case 'arena-landing': return null;
  }
}

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export function arenaRig(part: ArenaPart, s: Surroundings, star: number | null): Rig {
  switch (part) {
    // The sky goes dark over the town.
    case 'arena-call': return glide({ eye: V(40, 8, 96), at: V(16, 13, 10) }, { eye: V(30, 17, 108), at: V(12, 15, 8) }, 50, CALL + 1);
    case 'arena-countdown': return dive([V(100, 58, 132), V(52, 18, 78), V(16, 7.5, 31)], [V(8, 0, 10), V(12, 7, 6)], COUNTDOWN);
    case 'arena-taken': return lookUp(s, star!, 5.4, false);
    case 'arena-everyone': return glide({ eye: V(52, 17, 84), at: V(8, 15, 8) }, { eye: V(66, 34, 112), at: V(4, 22, 0) }, 54, 6.5);
    case 'arena-crossing': return glide({ eye: V(ISLAND.x + 78, 13, ISLAND.z - 142), at: V(ISLAND.x, 20, ISLAND.z) }, { eye: V(ISLAND.x + 46, 25, ISLAND.z - 84), at: V(ISLAND.x, 11, ISLAND.z) }, 52, CROSSING + 0.6);
    case 'arena-landing': return lookUp(s, star!, 6.2, true);
  }
}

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

/** From the ground beside someone who is on their way up or down a beam. */
function lookUp(s: Surroundings, id: number, radius: number, landing: boolean): Rig {
  const star = s.people[id];
  const ground = landing ? islandHeight(star.x, star.z) : star.y;
  // Look for a clear view of where they stand, not of where they are in the air.
  const standing = { ...s, people: s.people.map((p) => (p.id === id ? { ...p, y: ground, speed: 0 } : p)) };
  const angle = bestAngle(standing, [id], radius, -0.5, { face: 1.6 }) ?? bestAngle(standing, [id], radius, 1.5, { face: 1.6 }) ?? star.yaw;
  const goal = new THREE.Vector3();
  return {
    move(t, _dt, out) {
      const p = s.people[id];
      const r = radius - Math.min(1, t / 4) * 0.8;
      out.eye.set(star.x + Math.sin(angle) * r, 0, star.z + Math.cos(angle) * r);
      out.eye.y = Math.max(groundHeight(out.eye.x, out.eye.z) + 0.6, ground + 0.75);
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
  const reach = () => 3.5 + Math.min(20, apart()) * 0.95;
  const high = s.random() < 0.3;
  const height = high ? 3.6 : 0.35 + s.random() * 0.5;
  const turn = (s.random() < 0.5 ? -1 : 1) * (0.06 + s.random() * 0.08);
  let radius = reach();
  let lift = height;
  let angle = bestAngle(s, ids, radius, lift, { turn, seconds: 7 });
  // Trees all round: from above.
  for (lift of angle === null ? [4, 7, 12] : []) if ((angle = bestAngle(s, ids, radius, lift)) !== null) break;
  if (angle === null && !always) return null;
  const start = angle ?? s.random() * Math.PI * 2;
  const point = focusOf(s, ids, new THREE.Vector3()), goal = new THREE.Vector3();
  return {
    move(t, dt, out) {
      focusOf(s, ids, goal);
      point.lerp(goal, 1 - Math.exp(-dt / 0.4));
      radius += (reach() - radius) * (1 - Math.exp(-dt / 0.8));
      const a = start + turn * t;
      out.at.copy(point);
      out.at.y -= 0.15;
      out.eye.set(point.x + Math.sin(a) * radius, point.y + lift + Math.max(0, radius - 8) * 0.3, point.z + Math.cos(a) * radius);
      out.eye.y = Math.max(out.eye.y, groundHeight(out.eye.x, out.eye.z) + 0.6);
      out.fov = 42;
    },
  };
}

/** The whole battlefield: circling it, or looking straight down into the storm. */
export function islandRig(random: () => number, circle: { x: number; z: number; r: number }, above: boolean): Rig {
  const start = random() * Math.PI * 2, turn = (random() < 0.5 ? -1 : 1) * 0.045;
  const ground = islandHeight(ISLAND.x, ISLAND.z);
  const r = Math.max(8, Math.min(circle.r, 60));
  return {
    move(t, _dt, out) {
      const a = start + turn * t;
      const away = above ? r * 0.35 : r * 1.25 + 12;
      out.eye.set(circle.x + Math.sin(a) * away, ground + (above ? r * 2.6 + 9 : r * 0.62 + 9) - t * 0.25, circle.z + Math.cos(a) * away);
      out.at.set(circle.x, ground, circle.z);
      out.fov = 44;
    },
  };
}
