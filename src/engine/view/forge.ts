import * as THREE from 'three';
import type { Clip } from '../../shared';
import type { Person } from '../feed';
import type { Celebration } from './celebration';

/** What glows at the forge: the piece on each smith's anvil, sparks at every blow, and steam when it goes into the water. */

/** When the hammer comes down, in seconds into the `forge` clip, and how long that clip is. */
const FALLS_AT = 0.68, SWING = 1.1;
/** When the blade meets the water in the `quench` clip. */
const HISSES_AT = 0.8;
/** Sparks are too small to see from further away than this, and the glow from further than the second. */
const NEAR = 34, GLOWS = 140;
const MOST = 40;
/** From a smith's feet, the way they face: the top of the anvil, and the tub at their right hand. */
const ANVIL = { ahead: 0.535, up: 0.895 }, TUB = { ahead: 0.45, right: 0.64, up: 0.5 };
const HOT = new THREE.Color('#ff7a1f'), WHITE_HOT = new THREE.Color('#ffd27a');

export class ForgeView {
  /** The pieces that are being worked on. */
  readonly object = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.035, 0.075), new THREE.MeshBasicMaterial(), MOST);
  /** How far into their clip everybody was a frame ago. */
  private before = new Map<number, number>();
  private struck = new Map<number, number>();
  private at = new THREE.Object3D();
  private color = new THREE.Color();

  constructor(private specks: Celebration) {
    this.object.frustumCulled = false;
    this.object.setColorAt(0, HOT);
    this.object.count = 0;
  }

  update(time: number, people: readonly Person[], clipOf: (id: number) => { clip: Clip; time: number } | null, eyes: readonly THREE.Vector3[], night: number) {
    let n = 0;
    for (const p of people) {
      if ((p.pose !== 'smith' && p.pose !== 'quench') || !p.visible) { if (this.before.delete(p.id)) this.struck.delete(p.id); continue; }
      const far = Math.min(...eyes.map((e) => Math.hypot(e.x - p.x, e.z - p.z)));
      if (far > GLOWS) continue;
      const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
      const playing = clipOf(p.id);
      const clip = playing?.clip === 'forge' ? 'forge' : playing?.clip === 'quench' ? 'quench' : null;
      const into = clip === 'forge' ? playing!.time % SWING : clip ? playing!.time : 0, was = this.before.get(p.id) ?? into;
      this.before.set(p.id, into);
      const passed = (at: number) => clip && was < at && into >= at;
      if (p.pose === 'quench') {
        if (clip === 'quench' && passed(HISSES_AT) && far < NEAR * 2) this.specks.steam({ x: p.x + sin * TUB.ahead - cos * TUB.right, y: p.y + TUB.up, z: p.z + cos * TUB.ahead + sin * TUB.right }, time, night);
        continue;
      }
      const x = p.x + sin * ANVIL.ahead, y = p.y + ANVIL.up, z = p.z + cos * ANVIL.ahead;
      if (clip === 'forge' && passed(FALLS_AT)) {
        this.struck.set(p.id, time);
        if (far < NEAR) this.specks.sparks({ x, y: y + 0.03, z }, time);
      }
      if (n >= MOST) continue;
      this.at.position.set(x, y, z);
      this.at.rotation.y = p.yaw + 0.12;
      this.at.updateMatrix();
      this.object.setMatrixAt(n, this.at.matrix);
      // It flares up under every blow.
      this.object.setColorAt(n++, this.color.copy(HOT).lerp(WHITE_HOT, 0.15 + 0.85 * Math.exp(-(time - (this.struck.get(p.id) ?? -Infinity)) * 4)));
    }
    this.object.count = n;
    if (!n) return;
    this.object.instanceMatrix.needsUpdate = true;
    this.object.instanceColor!.needsUpdate = true;
  }
}
