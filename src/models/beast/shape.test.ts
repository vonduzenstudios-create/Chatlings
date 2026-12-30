import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BACK, FALLEN_HEAD } from '../../engine/games/beast/moves';
import { BEAST } from '../catalogue';
import { poseOf } from './clips';
import { BEAST_BONES, BeastPose, solve } from './rig';
import { beastShape } from './shape';

/** The beast as it stands at the end of a clip. */
function posed(clip: 'idle' | 'collapse', lod: 0 | 1) {
  const pose = new BeastPose(), rows = new Float32Array(BEAST_BONES * 12), shape = beastShape(lod), end = clip === 'collapse';
  solve(end ? poseOf(clip, pose, 1, BEAST.clips.collapse.seconds) : pose.reset(), rows);
  const from = shape.getAttribute('position'), bone = shape.getAttribute('aBone'), to = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) for (let row = 0; row < 3; row++) {
    const by = (b: number) => { const o = (b * 3 + row) * 4; return rows[o] * from.getX(i) + rows[o + 1] * from.getY(i) + rows[o + 2] * from.getZ(i) + rows[o + 3]; }, k = bone.getZ(i) / 255;
    to[i * 3 + row] = by(bone.getX(i)) * (1 - k) + by(bone.getY(i)) * k;
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(to, 3)).setIndex(shape.index);
  g.computeBoundingBox();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
}
const below = (m: THREE.Mesh, x: number, y: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)).intersectObject(m)[0]?.point.y ?? -Infinity;

describe('the shape of the beast', () => {
  it('has something under the feet of everybody who stands on it', () => {
    const up = posed('idle', 0), down = posed('collapse', 0);
    for (const p of BACK) expect(Math.abs(below(up, p.x, p.y + 1.6, p.z) - p.y), `${p.x}, ${p.z}`).toBeLessThan(0.25);
    expect(Math.abs(below(down, FALLEN_HEAD.x, FALLEN_HEAD.y + 2, FALLEN_HEAD.z) - FALLEN_HEAD.y)).toBeLessThan(0.25);
  }, 20_000);

  it('stands on the ground and is no larger than it says', () => {
    for (const lod of [0, 1] as const) {
      const { min, max } = posed('idle', lod).geometry.boundingBox!;
      expect(Math.abs(min.y)).toBeLessThan(0.2);
      expect(max.x - min.x).toBeLessThan(BEAST.w + 1);
      expect(max.z - min.z).toBeLessThan(BEAST.d + 1);
      expect(max.y).toBeLessThan(BEAST.h + 1.5);
      expect(beastShape(lod).index!.count / 3).toBeLessThan(lod ? 40_000 : 180_000);
    }
  }, 20_000);
});
