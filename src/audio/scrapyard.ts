import type { Scene } from '../engine';
import { YARD } from '../engine/sneak/yard';
import { BARK } from '../models/guardDog/clips';
import type { TownSounds } from './town';

/** The guard dog at the scrapyard, and whatever people tread on when they try to get past it. */

/** Where its head is, more or less. */
const HEAD = { x: YARD.dog.x + Math.sin(YARD.dog.yaw), y: 1, z: YARD.dog.z + Math.cos(YARD.dog.yaw) };
const EARSHOT = 60;
/** One breath, as in the dog's animation, and when in it the breath goes in. */
const BREATH = 4.2, INWARD = 3.15;

export class ScrapyardSounds {
  private before = 0;
  private mood = -1;
  private clatter = 0;

  constructor(private sounds: TownSounds) {}

  update(scene: Scene) {
    const { status: { dog }, time, eye } = scene, { sounds } = this;
    const last = this.before;
    this.before = time;
    const here = Math.hypot(eye.x - HEAD.x, eye.y - HEAD.y, eye.z - HEAD.z) < EARSHOT;
    sounds.loop('growl', here && dog.mood === 'awake' ? 0.4 * sounds.heard(scene, HEAD, 9).level : 0);
    const news = dog.since !== this.mood, noise = dog.clatter && dog.clatter.at !== this.clatter ? dog.clatter : null;
    this.mood = dog.since;
    if (noise) this.clatter = noise.at;
    // A page that has just opened, or that was asleep itself, has missed whatever happened.
    if (!here || time - last > 1) return;
    if (news && dog.mood === 'stirring') sounds.at(scene, 'dogGrunt', HEAD, 0.5, 12);
    if (noise && time - noise.at < 1) sounds.at(scene, 'tin', { x: noise.x, y: 0.1, z: noise.z }, 0.5, 14);
    /** Did a moment that comes round every so often pass since the last frame? */
    const passed = (every: number, at: number) => Math.floor((time - dog.since - at) / every) > Math.floor((Math.max(last, dog.since) - dog.since - at) / every);
    if (dog.mood === 'asleep' && passed(BREATH, INWARD)) sounds.at(scene, 'dogSnore', HEAD, 0.42, 10);
    if (dog.mood === 'barking' && passed(BARK.every, BARK.at - 0.06)) {
      sounds.at(scene, 'dogBark', HEAD, 0.8, 18);
      sounds.at(scene, 'chain', HEAD, 0.3, 12, 0.04);
    }
  }
}
