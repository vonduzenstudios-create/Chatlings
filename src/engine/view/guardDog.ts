import type * as THREE from 'three';
import { createGuardDog } from '../../models';
import { PLOTS } from '../sim/plots';
import type { Person } from '../feed';
import type { Dog } from '../sneak/sneaking';
import { YARD } from '../sneak/yard';

/** The guard dog at the scrapyard. The town says what mood it is in, and this decides where it looks. */

/** How far it turns its head to either side, and how long it takes to look from one side to the other. */
const LOOKS = 1.15, SWEEP = 2.4;

export class GuardDogView {
  private dog = createGuardDog();
  readonly object = this.dog.object;
  private mood = '';

  constructor() {
    const { x, z, yaw } = YARD.dog;
    const { y } = PLOTS.scrapyard, stake = YARD.toWorld({ x: 1.5, z: -3.4 });
    this.dog.setTransform(x, y, z, yaw, { ...stake, y: y + 0.35 });
  }

  update(dt: number, time: number, { mood, since, target }: Dog, people: readonly Person[], night: number) {
    if (mood !== this.mood) this.dog.play((this.mood = mood));
    let goal = 0;
    if (mood === 'awake') goal = LOOKS * Math.sin(((time - since) / SWEEP) * Math.PI);
    const p = target === null ? undefined : people[target];
    if (mood === 'barking' && p) goal = Math.atan2(p.x - YARD.dog.x, p.z - YARD.dog.z) - YARD.dog.yaw;
    this.dog.look(goal);
    this.dog.setNight(night);
    this.dog.update(dt);
  }

  prepare(camera: THREE.Camera) { this.dog.prepare(camera); }
}
