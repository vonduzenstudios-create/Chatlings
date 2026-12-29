import * as THREE from 'three';
import type { BrawlStatus } from '../feed';
import { PARK } from '../games/paintball/field';
import { PLOTS } from '../sim/plots';

/** A lamp over each street fight after dark, so that the two of them stand out from the crowd and the street. While there is none near the camera, it lights the faces in the forge, or does the work of all the lamps round the field of the Paint Works. */

const COLOR = '#ffe3b8';
const POWER = 3.4;
/** Where it hangs: on the open side of the ring, where the cameras are, so that it lights the faces they see. */
const IN_FRONT = 5;
const UP = 7.5;
const FADE = 1.2;
const CONE = 0.62;
/** Under the front of the forge's roof, shining in, and what it shines at. */
const HALL = { from: new THREE.Vector3(PLOTS.forge.x - 1.5, 2.9, PLOTS.forge.z - 2.2), at: new THREE.Vector3(PLOTS.forge.x - 1.5, 0.7, PLOTS.forge.z - 6.4), color: '#ffb066', power: 2.6, cone: 1.25 };
/** It comes on between these distances from the camera. */
const HALL_SEEN = [70, 35];

/** Over the paintball field, coming from the camera's side, or everybody in the picture would be dark against the light. */
const FIELD = { up: 62, aside: 34, color: '#fff1d6', power: 1.9, cone: 0.95, seen: [170, 110] };

interface Lamp { fight: BrawlStatus; strength: number }

export class FightLight {
  readonly object = new THREE.Group();
  /** Always the same one light, however many fights there are: a change in the number of lights would make the picture stutter. */
  private light = new THREE.SpotLight(COLOR, 0, 0, CONE, 1, 0);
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
    const away = eye.distanceTo(HALL.at), hall = Math.min(1, Math.max(0, (HALL_SEEN[0] - away) / (HALL_SEEN[0] - HALL_SEEN[1])));
    const inHall = hall > 0 && (!best || far(best) > away);
    const off = Math.hypot(eye.x - PARK.x, eye.z - PARK.z), field = inHall || (best && far(best) < 60) ? 0 : Math.min(1, Math.max(0, (FIELD.seen[0] - off) / (FIELD.seen[0] - FIELD.seen[1]))) * this.night;
    if (field > 0) {
      const aside = Math.min(1, off / 20) * (FIELD.aside / (off || 1));
      this.light.color.set(FIELD.color);
      this.light.angle = FIELD.cone;
      this.light.intensity = FIELD.power * field;
      this.light.position.set(PARK.x + (eye.x - PARK.x) * aside, FIELD.up, PARK.z + (eye.z - PARK.z) * aside);
      this.light.target.position.set(PARK.x, 0, PARK.z);
      return;
    }
    this.light.color.set(inHall ? HALL.color : COLOR);
    this.light.angle = inHall ? HALL.cone : CONE;
    this.light.intensity = inHall ? HALL.power * hall : best ? POWER * best.strength * this.night : 0;
    if (inHall) {
      this.light.position.copy(HALL.from);
      this.light.target.position.copy(HALL.at);
      return;
    }
    if (!best) return;
    const { x, y, z, front } = best.fight;
    this.light.position.set(x + Math.sin(front) * IN_FRONT, y + UP, z + Math.cos(front) * IN_FRONT);
    this.light.target.position.set(x, y + 0.6, z);
  }
}
