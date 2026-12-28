import * as THREE from 'three';
import { MODELS } from '../../models/catalogue';
import type { Clip, Field, PlaceOptions } from '../../shared';
import type { Person } from '../feed';
import { TOPPLES, treeAt, WOODS, type Felled, type TreePlan } from '../sim/woodland';
import type { Celebration } from './celebration';

/** The forest on screen: trees that shudder under the axe, creak, crash down and grow back, and the chips and leaves that fly. */

/** When the axe bites, in seconds into the `chop` clip, and how long that clip is. */
const BITES_AT = 0.96, SWING = 1.5;
/** Nobody sees a chip fly further away than this. */
const NEAR = 38;
const BARK = 0x8a6a4a, WOOD = 0xe3c08c, DUST = 0xc9b893;
const LEAVES: Record<TreePlan['wood'], number> = { pine: 0x3a7656, birch: 0xa5c35e, oak: 0x6aa84f, maple: 0xd9682f, yew: 0x2f5a3f, moonwood: 0xcfe6f2, elder: 0x5d9c4a };

interface Tree { plan: TreePlan; handle: number; at: PlaceOptions; stump: number | null; /** Game time of the last blow it took. */ hitAt: number; landed: number | null }

export class WoodlandView {
  private trees: Tree[];
  /** Whoever is in the middle of a swing, and how far into it they were a frame ago. */
  private swings = new Map<number, number>();
  private busy = new Set<number>();

  constructor(private field: Field, private specks: Celebration, plans: readonly TreePlan[]) {
    this.trees = plans.map((plan) => {
      const { model } = WOODS[plan.wood];
      const at = { x: plan.x, y: plan.y, z: plan.z, yaw: plan.faces, scale: plan.scale, seed: plan.seed, tilt: 0, tips: plan.yaw - plan.faces };
      return { plan, handle: field.add(model, at), at, stump: null, hitAt: -Infinity, landed: null };
    });
  }

  /** `eyes` are where the cameras are. */
  update(time: number, felled: readonly Felled[], people: readonly Person[], clipOf: (id: number) => { clip: Clip; time: number } | null, eyes: readonly THREE.Vector3[], night: number) {
    this.blows(time, people, clipOf, eyes, night);
    const now = new Set(this.busy);
    this.busy.clear();
    for (const { tree, at } of felled) {
      this.busy.add(tree);
      now.delete(tree);
      this.fell(this.trees[tree], time - at, at, time, night);
    }
    for (const tree of now) {
      // Grown up again, or only shaken.
      const t = this.trees[tree];
      const since = time - t.hitAt;
      t.landed = null;
      this.show(t, since < 0.6 ? 0.014 * Math.exp(-since * 7) * Math.sin(since * 38) : 0, 1, false);
      if (since < 0.6) this.busy.add(tree);
    }
  }

  private blows(time: number, people: readonly Person[], clipOf: (id: number) => { clip: Clip; time: number } | null, eyes: readonly THREE.Vector3[], night: number) {
    for (const p of people) {
      if (p.pose !== 'chop' || !p.visible || !eyes.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < NEAR)) { this.swings.delete(p.id); continue; }
      const playing = clipOf(p.id);
      if (playing?.clip !== 'chop') continue;
      const into = playing.time % SWING, before = this.swings.get(p.id) ?? into;
      this.swings.set(p.id, into);
      if (before >= BITES_AT || into < BITES_AT) continue;
      const ahead = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
      const at = { x: p.x + ahead.x * 0.72, y: p.y + 0.75, z: p.z + ahead.z * 0.72 };
      this.specks.chips(at, ahead, time, WOOD, night);
      const t = this.trees.find(({ plan }) => Math.hypot(plan.x - at.x, plan.z - at.z) < WOODS[plan.wood].trunk * 1.3 + 0.3);
      if (!t || this.busy.has(t.plan.id) && t.landed !== null) continue;
      t.hitAt = time;
      this.busy.add(t.plan.id);
    }
  }

  private fell(t: Tree, age: number, at: number, time: number, night: number) {
    const { plan } = t;
    const { tilt, size, stump } = treeAt(plan.wood, age);
    this.show(t, tilt, size, stump);
    if (age < TOPPLES || t.landed === at) return;
    t.landed = at;
    // Not for a page that opened when it was already down.
    if (age > TOPPLES + 1) return;
    const { model, crown } = WOODS[plan.wood];
    this.specks.crash(plan, { yaw: plan.yaw, length: MODELS[model].h * plan.scale, crown, wide: (MODELS[model].w * plan.scale) / 2 }, time, { leaves: LEAVES[plan.wood], bark: BARK, dust: DUST }, night);
  }

  private show(t: Tree, tilt: number, size: number, stump: boolean) {
    const { at, plan } = t, scale = Math.max(0.001, plan.scale * size);
    if (at.tilt !== tilt || at.scale !== scale) {
      at.tilt = tilt;
      at.scale = scale;
      this.field.move(t.handle, at);
    }
    if (stump && t.stump === null) {
      const giant = plan.wood === 'elder';
      t.stump = this.field.add(giant ? 'stump_big' : 'stump', { x: plan.x, y: plan.y, z: plan.z, yaw: plan.faces, scale: giant ? 1 : WOODS[plan.wood].trunk / 0.27, seed: plan.seed });
    }
    if (!stump && t.stump !== null) { this.field.remove(t.stump); t.stump = null; }
  }
}
