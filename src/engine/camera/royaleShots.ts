import * as THREE from 'three';
import type { Berth } from '../arena/airship';
import type { Circle } from '../arena/storm';
import type { Grounds, Wild } from '../arena/venues';
import { groundHeight } from '../view/terrain';
import { bestAngle, focusOf, openAir, type Rig, type Surroundings } from './rigs';
import { Level, Mover, shortOfCliffs } from './steady';

/**
 * How the battle royale on Last Laugh Island is filmed where that differs from the colosseum. People take a while to find each
 * other there, so between the fights the cameras fly through the valleys and show who is about to run into whom.
 */

/** The invitation: in over the snow and up the valley, until the head on the mountain looks at us. Metres from the middle of the island. */
export function royaleCall({ x, z }: Grounds, seconds: number): Rig {
  const V = (dx: number, y: number, dz: number) => new THREE.Vector3(x + dx, y, z + dz);
  const path = new THREE.CatmullRomCurve3([V(262, 30, -292), V(196, 34, -206), V(140, 58, -122), V(98, 82, -66)], false, 'centripetal');
  const look = new THREE.CatmullRomCurve3([V(150, 16, -160), V(80, 26, -90), V(20, 50, -16), V(14, 58, -10)], false, 'centripetal');
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / seconds), e = k * (2 - k);
      path.getPoint(e, out.eye);
      look.getPoint(e, out.at);
      out.fov = 54;
    },
  };
}

/** Beside the airship while it flies over the island and people jump, with the land below. */
export function besideShip(ship: () => Berth, field: Circle, course: number): Rig {
  const sin = Math.sin(course), cos = Math.cos(course), across = Math.min(74, 40 + field.r * 0.12);
  return {
    move(t, _dt, out) {
      const s = ship(), along = (s.x - field.x) * sin + (s.z - field.z) * cos;
      // It waits near the edge of the field, lets the ship come past, and then goes with it a little more slowly.
      const mine = Math.max(-field.r * 0.72 + t * 4, Math.min(along + 34, -field.r * 0.72 + t * field.r * 0.13));
      out.eye.set(field.x + sin * mine - cos * across, s.y + 19 + t * 0.6, field.z + cos * mine + sin * across);
      out.at.set(s.x, Math.max(40, s.y - 15), s.z);
      // While it is still far off, look where it comes from and where it is going.
      const far = Math.hypot(s.x - out.eye.x, s.z - out.eye.z), k = Math.min(0.5, Math.max(0, (far - 180) / 500));
      out.at.lerp(goal.set(field.x, groundHeight(field.x, field.z) + 10, field.z), k);
      out.fov = 56;
    },
  };
}
const goal = new THREE.Vector3();

/** Two people who don't know about each other yet, from high enough to see what is between them. */
export function closeCallRig(around: Surroundings, ids: number[]): Rig | null {
  // From up there the crown of a tree is as much in the way as a wall.
  const s: Surroundings = { ...around, blockers: around.blockers.map(({ open: _open, ...b }) => b) };
  const [a, b] = ids.map((id) => s.people[id]), apart = () => Math.hypot(a.x - b.x, a.z - b.z);
  const turn = (s.random() < 0.5 ? -1 : 1) * 0.05;
  for (const steep of [0.75, 1.1, 1.7]) {
    const radius = 6.5 + apart() * 0.85, angle = bestAngle(s, ids, radius, radius * steep, { turn, seconds: 6 });
    if (angle === null) continue;
    const mover = new Mover(focusOf(s, ids, new THREE.Vector3()), 0.6), next = new THREE.Vector3(), room = new Level(radius, 1.3), settle = shortOfCliffs();
    return {
      move(t, dt, out) {
        const point = mover.to(focusOf(s, ids, next), dt), r = room.to(6.5 + Math.min(30, apart()) * 0.85, dt);
        out.at.copy(point);
        out.eye.set(point.x + Math.sin(angle + turn * t) * r, point.y + r * steep, point.z + Math.cos(angle + turn * t) * r);
        settle(out.eye, point, dt);
        out.fov = 46;
      },
    };
  }
  return null;
}

/** Metres per second of a flight through the valleys. */
const FLIES = 10.5;
/** Low over the ground, along a way that people take too. Null if there is no good one here. */
export function valleyRig(random: () => number, ground: Grounds, wild: Wild, circle: Circle, seconds: number): Rig | null {
  const inside = wild.haunts.filter((h) => Math.hypot(h.x - circle.x, h.z - circle.z) < circle.r + 10);
  for (let tries = 0; tries < 4 && inside.length > 3; tries++) {
    const from = inside[Math.floor(random() * inside.length)];
    const far = inside.filter((h) => { const d = Math.hypot(h.x - from.x, h.z - from.z); return d > 75 && d < 190; });
    if (!far.length) continue;
    const to = far[Math.floor(random() * far.length)], long = FLIES * seconds + 34;
    const way: { x: number; z: number }[] = [{ ...from }];
    let length = 0;
    for (let k = 0; k < 60 && length < long; k++) {
      const at = way[way.length - 1], next = wild.next(at, to), d = Math.hypot(next.x - at.x, next.z - at.z);
      if (d < 0.5) break;
      const step = Math.min(1, 9 / d);
      way.push({ x: at.x + (next.x - at.x) * step, z: at.z + (next.z - at.z) * step });
      length += d * step;
    }
    if (length < long * 0.9) continue;
    const near = ground.blockers.filter((b) => way.some((p) => p.x > b.x0 - 14 && p.x < b.x1 + 14 && p.z > b.z0 - 14 && p.z < b.z1 + 14));
    // As low as the trees allow.
    for (const up of [5.5, 9, 14, 20]) {
      const points = way.map((p, i) => {
        // Over the highest ground nearby, so that it climbs before a slope and not into it.
        const y = Math.max(...way.slice(Math.max(0, i - 1), i + 3).map((q) => ground.heightAt(q.x, q.z)));
        return new THREE.Vector3(p.x, y + up, p.z);
      });
      const path = new THREE.CatmullRomCurve3(points, false, 'centripetal'), all = path.getLength(), share = (FLIES * seconds) / all;
      let clear = 0;
      const at = new THREE.Vector3();
      for (let k = 0; k <= 24; k++) if (openAir(near, path.getPointAt((share * k) / 24, at), 0.2)) clear++;
      if (clear < 24) continue;
      return {
        move(t, _dt, out) {
          const u = Math.min(0.999, (t * FLIES) / all);
          path.getPointAt(u, out.eye);
          path.getPointAt(Math.min(1, u + 24 / all), out.at);
          out.at.y -= up * 0.45;
          out.fov = 56;
        },
      };
    }
  }
  return null;
}
