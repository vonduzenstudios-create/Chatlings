import * as THREE from 'three';
import { bowlAt, bowlEdge, FLOOR } from '../arena/colosseum';
import { ISLAND, type Bulk } from '../arena/island';
import { groundsAt } from '../arena/venues';
import { landAt } from '../explore/continents';
import { groundHeight } from '../view/terrain';
import { groundBelow } from '../sim/land';

/** Room to leave between the lens and anything large. */
const ROOM = 1.3;
/** From here on somebody is nearer to the outside of the colosseum than to its floor. */
const OUTSIDE = 143;
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/**
 * Keeps a camera that moves along with somebody out of what it passes on the way: it rises over bushes and
 * loose rocks, and swings around trees, boulders and ruins.
 */
export class ElbowRoom {
  private offset = new THREE.Vector3();
  private goal = new THREE.Vector3();

  /** How much of the way from what it looks at to where it wants to be the camera may go, before a cliff is in between. */
  private arm = 1;

  /** Moves `eye` clear. False if it is so deep inside something that only another shot will help. */
  clear(eye: THREE.Vector3, at: THREE.Vector3, bulky: readonly Bulk[], fresh: boolean, dt: number): boolean {
    const { goal, offset } = this;
    goal.set(0, 0, 0);
    let fits = true;
    for (const b of bulky) {
      const dx = eye.x + goal.x - b.x, dz = eye.z + goal.z - b.z;
      const reach = b.r + ROOM + 2;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const d = Math.hypot(dx, dz);
      if (b.low) {
        // Starts to rise well before it gets there, so that nobody notices.
        const rise = b.top + 0.5 - eye.y;
        if (rise > 0) goal.y = Math.max(goal.y, rise * smooth((reach - d) / 2));
      } else if (eye.y < b.top + 0.4 && d < b.r + ROOM) {
        // Behind something that stands against the wall there is no room, so the camera comes out in front of it.
        if (this.toTheFront(eye, goal, b, b.r + ROOM)) continue;
        const out = b.r + ROOM - d;
        if (d < b.r * 0.5) fits = false;
        goal.x += (dx / (d || 1)) * out;
        goal.z += (dz / (d || 1)) * out;
      }
    }
    if (fresh) offset.copy(goal);
    else offset.lerp(goal, 1 - Math.exp(-dt / 0.12));
    eye.add(offset);
    // It lags a little, which looks natural, but it may not end up inside.
    for (const b of bulky) {
      const dx = eye.x - b.x, dz = eye.z - b.z, d = Math.hypot(dx, dz), least = b.r + 0.6;
      if (b.low || d >= least || eye.y > b.top + 0.4 || this.toTheFront(eye, eye, b, least, true)) continue;
      eye.x += (dx / (d || 1)) * (least - d);
      eye.z += (dz / (d || 1)) * (least - d);
    }
    this.keepOffTheStands(eye);
    eye.y = Math.max(eye.y, groundBelow(eye.x, eye.y, eye.z) + 0.5);
    return this.inFrontOfCliffs(eye, at, fresh, dt) && fits;
  }

  /** On land with cliffs: closer to what it looks at, if the ground gets in the way. False if there is hardly any room left. */
  private inFrontOfCliffs(eye: THREE.Vector3, at: THREE.Vector3, fresh: boolean, dt: number): boolean {
    const far = eye.distanceTo(at);
    if (far > 45 || !(groundsAt(eye.x, eye.z)?.cliffs || landAt(eye.x, eye.z))) { this.arm = 1; return true; }
    const steps = Math.ceil(far / 0.9), low = Math.max(at.y, groundHeight(at.x, at.z) + 0.6);
    let free = 1;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps, x = at.x + (eye.x - at.x) * u, z = at.z + (eye.z - at.z) * u;
      if (groundHeight(x, z) + 0.25 > low + (eye.y - low) * u) { free = Math.max(0, (k - 1.4) / steps); break; }
    }
    // Quickly in, and slowly out again.
    this.arm = fresh ? free : this.arm + (free - this.arm) * (1 - Math.exp(-dt / (free < this.arm ? 0.07 : 0.7)));
    if (this.arm < 0.995) {
      eye.lerpVectors(at, eye, this.arm);
      eye.y = Math.max(eye.y, groundHeight(eye.x, eye.z) + 0.4);
    }
    return this.arm * far > 1.9;
  }

  /** Adds to `move` what it takes to get `least` metres away from something at the foot of the wall, towards the middle. False if it isn't there. */
  private toTheFront(eye: THREE.Vector3, move: THREE.Vector3, b: Bulk, least: number, itself = false): boolean {
    const ix = ISLAND.x - b.x, iz = ISLAND.z - b.z, far = Math.hypot(ix, iz);
    if (far < FLOOR.r - 9 || far > FLOOR.r) return false;
    const dx = (itself ? eye.x : eye.x + move.x) - b.x, dz = (itself ? eye.z : eye.z + move.z) - b.z;
    // How far in front of it, and how far to its side.
    const front = (dx * ix + dz * iz) / far, side = (dx * iz - dz * ix) / far;
    const out = Math.sqrt(Math.max(0, least * least - side * side)) - front;
    move.x += (ix / far) * out;
    move.z += (iz / far) * out;
    return true;
  }

  /** The colosseum is a ring, so there is an inside and an outside. Low cameras stay in front of the stands. */
  private keepOffTheStands(eye: THREE.Vector3) {
    const dx = eye.x - ISLAND.x, dz = eye.z - ISLAND.z, d = Math.hypot(dx, dz), up = eye.y - FLOOR.y;
    if (d > OUTSIDE + 4 || bowlAt(d) + 0.6 <= up) return;
    const to = d > OUTSIDE ? OUTSIDE + 4 : bowlEdge(up - 0.6) - 0.7;
    if (d <= to && d <= OUTSIDE) return;
    eye.x = ISLAND.x + (dx * to) / d;
    eye.z = ISLAND.z + (dz * to) / d;
  }
}
