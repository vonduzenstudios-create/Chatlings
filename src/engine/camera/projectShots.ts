import * as THREE from 'three';
import type { ProjectId } from '../sim/projects';
import { SITES, towerHeight } from '../sim/sites';
import { clearView } from '../sim/world';
import { openAir, type Rig, type Surroundings } from './rigs';

/** For something that the town has just finished building: a slow turn round it, and then in to the names on its plaque. */

/** Metres from the plaque at the end. */
const READ_FROM = 4.5;
const TURN = 0.9, ROUND = 7.2, DOWN = 2.6, READ = 4.5;
export const BUILT_SHOT = ROUND + DOWN + READ;

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** `floor` is the floor of the sky tower that is finished, or 0 for anything else. */
export function builtRig(s: Surroundings, id: ProjectId, floor: number): Rig {
  const site = SITES[id], { plaque } = site;
  const top = floor ? towerHeight(floor) : site.h;
  // Of a high tower only the top is new.
  const low = Math.max(0, top - 22), middle = new THREE.Vector3(site.x, site.y + low + (top - low) * (floor > 1 ? 0.62 : 0.48), site.z);
  const radius = Math.max(site.r * 1.7 + 5, (top - low) * 1.25 + (floor > 1 ? 11 : 6));
  const at = (angle: number, height: number, out = new THREE.Vector3()) => out.set(site.x + Math.sin(angle) * radius, site.y + height, site.z + Math.cos(angle) * radius);
  const height = (k: number) => low + (top - low) * (1.15 - 0.45 * k) + 2;
  const start = [0, 0.45, -0.45, 0.9, -0.9, 1.5, -1.5].map((off) => site.yaw - TURN / 2 + off).find((a) => [0, 0.25, 0.5, 0.75, 1].every((k) => {
    const eye = at(a + TURN * k, height(k));
    return openAir(s.blockers, eye, 1) && clearView(s.blockers, eye, { x: site.x, y: site.y + top + 1.5, z: site.z });
  })) ?? site.yaw - TURN / 2;
  const reading = new THREE.Vector3(plaque.x + Math.sin(plaque.yaw + 0.16) * READ_FROM, plaque.y + 2.1, plaque.z + Math.cos(plaque.yaw + 0.16) * READ_FROM);
  const names = new THREE.Vector3(plaque.x, plaque.y + 1.3, plaque.z);
  return {
    move(t, _dt, out) {
      const k = ease(t / (ROUND + 1)), close = ease((t - ROUND) / DOWN);
      at(start + TURN * k, height(k), out.eye).lerp(reading, close);
      // Never lower than its last stretch, or it would fly through the fence of a neighbour.
      out.eye.y += Math.sin(close * Math.PI) * 1.5;
      out.at.copy(middle).lerp(names, ease((t - ROUND + 0.4) / DOWN));
      out.fov = 44 - 6 * close;
    },
  };
}
