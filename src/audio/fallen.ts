import type { Scene } from '../engine';
import type { TownSounds } from './town';

/** Those who died in an event, as they come apart and as they are back at the clinic. */

/** How many may be heard each second. In a big battle there are far more of them. */
const EACH_SECOND = 3;

export class FallenSounds {
  private heard = new Map<number, number>();
  private budget = EACH_SECOND;

  constructor(private town: TownSounds) {}

  update(scene: Scene, dt: number) {
    const { time, people, eye } = scene;
    this.budget = Math.min(EACH_SECOND, this.budget + dt * EACH_SECOND);
    const now = people.filter((p) => p.fade && p.visible && time >= p.fade.at && this.heard.get(p.id) !== p.fade.at);
    if (!now.length) return;
    const far = (p: (typeof people)[number]) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
    for (const p of now.sort((a, b) => far(a) - far(b))) {
      const { at, back } = p.fade!;
      this.heard.set(p.id, at);
      if (time - at > 0.4 || this.budget < 1) continue;
      this.budget--;
      this.town.at(scene, back ? 'comeTogether' : 'comeApart', p, 0.3, 9);
    }
  }
}
