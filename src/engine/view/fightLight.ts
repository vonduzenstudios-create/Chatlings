import * as THREE from 'three';
import type { BrawlStatus } from '../feed';

/** A lamp over each street fight after dark, so that the two of them stand out from the crowd and the street. */

const COLOR = '#ffe3b8';
const POWER = 3.4;
/** Where it hangs: on the open side of the ring, where the cameras are, so that it lights the faces they see. */
const IN_FRONT = 5;
const UP = 7.5;
const FADE = 1.2;

interface Lamp { fight: BrawlStatus; strength: number }

export class FightLight {
  readonly object = new THREE.Group();
  /** Always the same one light, however many fights there are: a change in the number of lights would make the picture stutter. */
  private light = new THREE.SpotLight(COLOR, 0, 0, 0.62, 1, 0);
  private lamps = new Map<number, Lamp>();
  private night = 0;

  constructor() { this.object.add(this.light, this.light.target); }

  update(dt: number, fights: readonly BrawlStatus[], night: number) {
    this.night = night;
    for (const fight of fights) this.lamps.set(fight.id, { fight, strength: this.lamps.get(fight.id)?.strength ?? 0 });
    for (const [id, lamp] of this.lamps) {
      const on = fights.includes(lamp.fight);
      lamp.strength = Math.min(1, lamp.strength + (on ? dt : -dt) / FADE);
      if (lamp.strength <= 0 && !on) this.lamps.delete(id);
    }
  }

  /** Before drawing each camera: light the fight nearest to it. */
  follow(eye: THREE.Vector3) {
    const far = ({ fight }: Lamp) => Math.hypot(fight.x - eye.x, fight.z - eye.z);
    let best: Lamp | null = null;
    for (const lamp of this.lamps.values()) if (!best || far(lamp) < far(best)) best = lamp;
    this.light.intensity = best ? POWER * best.strength * this.night : 0;
    if (!best) return;
    const { x, y, z, front } = best.fight;
    this.light.position.set(x + Math.sin(front) * IN_FRONT, y + UP, z + Math.cos(front) * IN_FRONT);
    this.light.target.position.set(x, y + 0.6, z);
  }
}
