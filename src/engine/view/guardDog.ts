import * as THREE from 'three';
import { createGuardDog } from '../../models';
import { PLOTS } from '../sim/plots';
import type { Person } from '../feed';
import type { Dog } from '../sneak/sneaking';
import { YARD } from '../sneak/yard';

/** The guard dog at the scrapyard. The town says what mood it is in, and this decides where it looks. */

/** How far it turns its head to either side, and how long it takes to look from one side to the other. */
const LOOKS = 1.15, SWEEP = 2.4;
const FURTHEST = 1.5;

export class GuardDogView {
  readonly object = new THREE.Group();
  private dog = createGuardDog();
  private mood = '';
  private angle = 0;

  constructor() {
    const { x, z, yaw } = YARD.dog;
    this.object.add(this.dog.object);
    this.object.position.set(x, PLOTS.scrapyard.y, z);
    this.object.rotation.y = yaw;
  }

  update(dt: number, time: number, { mood, since, target }: Dog, people: readonly Person[], night: number) {
    if (mood !== this.mood) this.dog.play((this.mood = mood));
    let goal = 0;
    if (mood === 'awake') goal = LOOKS * Math.sin(((time - since) / SWEEP) * Math.PI);
    const p = target === null ? undefined : people[target];
    if (mood === 'barking' && p) {
      const a = Math.atan2(p.x - YARD.dog.x, p.z - YARD.dog.z) - YARD.dog.yaw;
      goal = Math.max(-FURTHEST, Math.min(FURTHEST, Math.atan2(Math.sin(a), Math.cos(a))));
    }
    this.angle += (goal - this.angle) * (1 - Math.exp(-dt / 0.12));
    this.dog.look(this.angle);
    this.dog.setNight(night);
    this.dog.update(dt);
  }
}
