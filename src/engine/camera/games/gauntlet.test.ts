import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { GameStatus } from '../../games/game';
import { onCourse } from '../../games/gauntlet/course';
import { isFree, OCTOPUS, SOLIDS } from '../../games/gauntlet/fortress';
import { makeRng } from '../../sim/rng';
import type { Pose, Rig, Surroundings } from '../rigs';
import { GAUNTLET_CAMERA } from './gauntlet';

const status = (lead: number) => ({ id: 'gauntlet', entered: 200, left: 180, facts: { lead, front: [0], wonAt: null } }) as unknown as GameStatus;

/** Follows a shot, and gives the first moment that it goes wrong, if any. */
function trouble(rig: Rig, seconds: number, hides = true): string | null {
  const pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 }, p = new THREE.Vector3();
  for (let t = 0; t <= seconds; t += 0.1) {
    rig.move(t, 0.1, pose);
    const { s, u } = onCourse(pose.eye.x, pose.eye.z), here = `at ${t.toFixed(1)} s, from ${s.toFixed(0)}, ${u.toFixed(0)}, ${pose.eye.y.toFixed(1)} up`;
    if (!isFree(s, u, pose.eye.y, 1)) return `${here}: too close`;
    if (!hides) continue;
    // Nothing large in the middle of the picture, up to just before what it looks at.
    const far = pose.eye.distanceTo(pose.at);
    for (let d = 0; d < far - 9; d += 1) {
      p.lerpVectors(pose.eye, pose.at, d / far);
      const q = onCourse(p.x, p.z);
      if (!isFree(q.s, q.u, p.y, 0)) return `${here}: something in the way after ${d} m`;
    }
  }
  return null;
}

describe('the cameras at the Sea Fortress', () => {
  it('come in over the sea and through the gate without touching anything', () => {
    // The arch itself is on the list of solids, and this is the one shot that goes through it.
    const arch = SOLIDS.find((b) => b.u === 0 && b.s < 0)!, { top } = arch;
    arch.top = -10;
    expect(trouble(GAUNTLET_CAMERA.invites!(7), 7, false)).toBeNull();
    expect(trouble(GAUNTLET_CAMERA.arrives!(8), 8, false)).toBeNull();
    arch.top = top;
  });

  it('never have a tower in front of them, or fly into one', () => {
    for (let seed = 1; seed < 60; seed++) {
      const random = makeRng(seed), s = { random, people: [] } as unknown as Surroundings;
      for (const part of ['wake', 'ready', 'away']) expect(trouble(GAUNTLET_CAMERA.part(part, status(5), s).rig, 6.4), part).toBeNull();
      const lead = (seed * 7) % 100, { rig, seconds } = GAUNTLET_CAMERA.wide(status(lead), s);
      expect(trouble(rig, seconds), `wide, with the first at ${lead}`).toBeNull();
    }
  });

  it('see the octopus over the wall', () => {
    expect(OCTOPUS.eyes.y - OCTOPUS.eyes.round).toBeGreaterThan(SOLIDS.find((b) => b.u === 0 && b.s === 115)!.top);
  });
});
