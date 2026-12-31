import * as THREE from 'three';
import type { BrawlStatus } from '../feed';
import { CANYON } from '../canyon/land';
import { FLOOR } from '../arena/colosseum';
import { ISLAND } from '../arena/island';
import { ROYALE, royaleShoreAt } from '../arena/royale/land';
import { RING } from '../games/bulls/ring';
import { PARK } from '../games/paintball/field';
import { POOL } from '../skate/pool';
import { sheet } from '../sim/atlas';
import { PLOTS } from '../sim/plots';
import { PIT } from '../sim/titansPit';

/** Between the start and the far side of the whale. */
const BAY = sheet('whalebay').at(-62, 0, 92);

/** A lamp over each street fight after dark, so that the two of them stand out from the crowd and the street. While there is none near the camera, it lights the place it is needed at: the faces in the forge, the titans over the pit, both edges of So Long Canyon, the field of the Paint Works, the home straight, the sand of the Bullring, Whale Bay, or the floor of the Colosseum. */

const COLOR = '#ffe3b8';
const POWER = 3.4;
/** Where it hangs: on the open side of the ring, where the cameras are, so that it lights the faces they see. */
const IN_FRONT = 5;
const UP = 7.5;
const FADE = 1.2;
const CONE = 0.62;
interface Room {
  from: THREE.Vector3; at: THREE.Vector3; color: string; power: number; cone: number;
  /** It comes on between these distances from the camera, and fights further away than `own` from `at` leave it alone. */
  seen: readonly [number, number]; own: number;
  /** Only after dark. */
  night?: true;
  /** It comes from so many metres towards the camera, or everybody in the picture would be dark against the light. */
  aside?: number;
}
const ROOMS: readonly Room[] = [
  // Under the front of the forge's roof, shining in.
  { from: new THREE.Vector3(PLOTS.forge.x - 1.5, 2.9, PLOTS.forge.z - 2.2), at: new THREE.Vector3(PLOTS.forge.x - 1.5, 0.7, PLOTS.forge.z - 6.4), color: '#ffb066', power: 2.6, cone: 1.25, seen: [70, 35], own: 0 },
  // As if all the fires and lanterns of the Titans' Pit were one: from above the low stands, so that the cameras in the west see what it shines on.
  { from: new THREE.Vector3(PIT.x - 24, 62, PIT.z), at: new THREE.Vector3(PIT.x + 4, 6, PIT.z), color: '#ffb873', power: 1.5, cone: 1.08, seen: [190, 125], own: 75, night: true },
  // The fires at both edges of So Long Canyon, and what they show of the walls.
  { from: new THREE.Vector3(CANYON.x, CANYON.top + 58, CANYON.z), at: new THREE.Vector3(CANYON.x, CANYON.top - 8, CANYON.z), color: '#ffc08a', power: 2, cone: 0.85, seen: [230, 150], own: 60, night: true, aside: 34 },
  // All the lamps round the field of the Paint Works.
  { from: new THREE.Vector3(PARK.x, 62, PARK.z), at: new THREE.Vector3(PARK.x, 0, PARK.z), color: '#fff1d6', power: 1.9, cone: 0.95, seen: [170, 110], own: 75, night: true, aside: 34 },
  // The lamps along the deck of Whale Bay, on the swimmers and the whale.
  { from: new THREE.Vector3(BAY.x, 58, BAY.z), at: new THREE.Vector3(BAY.x, 0, BAY.z), color: '#dcebff', power: 1.7, cone: 0.85, seen: [100, 70], own: 45, night: true, aside: 30 },
  // The floodlights of the Town Stadium, and all the lamps in the arches of the Bullring.
  { from: new THREE.Vector3(112, 62, -26), at: new THREE.Vector3(114, 4, -30), color: '#fff0d8', power: 1.7, cone: 0.72, seen: [112, 80], own: 30, night: true, aside: 24 },
  { from: new THREE.Vector3(RING.x, 52, RING.z), at: new THREE.Vector3(RING.x, 3, RING.z), color: '#ffc98a', power: 2, cone: 0.7, seen: [130, 80], own: 34, night: true, aside: 20 },
  // The fires and the lit arches of the Colosseum.
  { from: new THREE.Vector3(ISLAND.x, 104, ISLAND.z), at: new THREE.Vector3(ISLAND.x, FLOOR.y, ISLAND.z), color: '#ffd2a0', power: 2.1, cone: 0.92, seen: [270, 170], own: 120, night: true, aside: 40 },
  // The lamps under the water line of the Deep End, and those round its rim.
  // It hangs low, so that people high up in the air have some of it on them.
  { from: new THREE.Vector3(POOL.x, 46, POOL.z), at: new THREE.Vector3(POOL.x, 16, POOL.z), color: '#e6f1ff', power: 3.2, cone: 1.25, seen: [170, 115], own: 60, night: true, aside: 34 },
];

/** Last Laugh Island is far too large for one lamp, so there the moon shines on whatever is in front of the camera. */
const MOON = { color: '#c9d6ff', power: 1.5, cone: 1.15, up: 34, back: 12, ahead: 20 };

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
  follow(eye: THREE.Vector3, ahead?: THREE.Vector3) {
    const far = ({ fight }: Lamp) => Math.hypot(fight.x - eye.x, fight.z - eye.z);
    let best: Lamp | null = null;
    for (const lamp of this.lamps.values()) if (!best || far(lamp) < far(best)) best = lamp;
    for (const room of ROOMS) {
      const away = eye.distanceTo(room.at), [off, full] = room.seen, power = room.power * (room.night ? this.night : 1) * Math.min(1, Math.max(0, (off - away) / (off - full)));
      if (power <= 0 || (best && (far(best) <= away - room.own || Math.hypot(best.fight.x - room.at.x, best.fight.z - room.at.z) <= room.own))) continue;
      const dx = eye.x - room.at.x, dz = eye.z - room.at.z, k = room.aside ? room.aside / Math.max(20, Math.hypot(dx, dz)) : 0;
      this.set(room.color, power, room.cone, HERE.set(room.from.x + dx * k, room.from.y, room.from.z + dz * k), room.at);
      return;
    }
    this.light.intensity = 0;
    const dx = eye.x - ROYALE.x, dz = eye.z - ROYALE.z, out = Math.hypot(dx, dz) - royaleShoreAt(Math.atan2(dx, dz)), moon = this.night * Math.min(1, Math.max(0, 1 - out / 60)) * Math.min(1, Math.max(0, (150 - eye.y) / 50));
    if (ahead && moon > 0) {
      this.set(MOON.color, MOON.power * moon, MOON.cone, HERE.copy(eye).addScaledVector(ahead, -MOON.back).setY(eye.y + MOON.up), THERE.copy(eye).addScaledVector(ahead, MOON.ahead));
      return;
    }
    if (!best) return;
    const { x, y, z, front } = best.fight;
    this.set(COLOR, POWER * best.strength * this.night, CONE, HERE.set(x + Math.sin(front) * IN_FRONT, y + UP, z + Math.cos(front) * IN_FRONT), THERE.set(x, y + 0.6, z));
  }

  private set(color: string, power: number, cone: number, from: THREE.Vector3, at: THREE.Vector3) {
    this.light.color.set(color);
    this.light.intensity = power;
    this.light.angle = cone;
    this.light.position.copy(from);
    this.light.target.position.copy(at);
  }
}
const HERE = new THREE.Vector3(), THERE = new THREE.Vector3();
