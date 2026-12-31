import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { CANYON } from '../canyon/land';
import { PLACE_NAMES } from '../../shared';
import { BUS_STOPS, PITCH, STATION } from '../coach/roads';
import { busAt, type Trip } from '../coach/trips';
import { aboveGround, type Rig, type Surroundings } from './rigs';
import { COUNTDOWN } from './games';

/** How the way to an event out of town is filmed: people getting on, the buses leaving, a piece of the road, and everybody pouring out. */

export type BusPart = 'bus-board' | 'bus-off' | 'bus-road' | 'bus-there';

/** Seconds of each. In between, the camera is free for whatever goes on in town. */
const BOARDS = 9, LEAVES = 7, ROAD = 9, ARRIVES = 6;
/** Seconds after the arrival until everybody is past the camera. In So Long Canyon it goes on along with them. */
const LINGERS = 12;

export function busPart(trip: Trip | null, startsAt: number, time: number): BusPart | null {
  if (!trip || time > startsAt - COUNTDOWN) return null;
  // When the train is early, nobody should have to look at it once it is empty, unless too little time is left for anything else.
  const past = trip.there + LINGERS;
  if (time >= past && trip.stop !== 'canyon' && startsAt - COUNTDOWN - past > 8) return null;
  if (time >= trip.there - ARRIVES) return 'bus-there';
  if (time >= trip.there - ARRIVES - ROAD) return 'bus-road';
  if (time >= trip.off) return time < trip.off + LEAVES ? 'bus-off' : null;
  return time >= trip.off - BOARDS ? 'bus-board' : null;
}

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Along with the row of buses. `from` is where the camera is: 0 ahead of them, a quarter turn to their left. */
function along(s: Surroundings, trip: Trip, o: { from: number; to: number; seconds: number; radius: number; height: number; fov: number }): Rig {
  let way: number | null = null;
  return {
    move(t, dt, out) {
      const { x, y, z, yaw } = busAt(trip, 0, s.time());
      way = way === null ? yaw : way + Math.atan2(Math.sin(yaw - way), Math.cos(yaw - way)) * Math.min(1, dt * 1.3);
      const a = way + o.from + (o.to - o.from) * ease(t / o.seconds), back = PITCH * (trip.buses - 1) * 0.35;
      const [cx, cz] = [x - Math.sin(way) * back, z - Math.cos(way) * back];
      out.eye.set(cx + Math.sin(a) * o.radius, y + o.height, cz + Math.cos(a) * o.radius);
      aboveGround(out.eye, 2);
      out.at.set(cx, y + 2.2, cz);
      out.fov = o.fov;
    },
  };
}

const glide = (from: { eye: Vec3; at: Vec3 }, to: { eye: Vec3; at: Vec3 }, seconds: number, fov: number): Rig => ({
  move(t, _dt, out) {
    const k = ease(t / seconds), mix = (a: Vec3, b: Vec3) => [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k] as const;
    out.eye.set(...mix(from.eye, to.eye));
    out.at.set(...mix(from.at, to.at));
    out.fov = fov;
  },
});
/** Past any number of points, one after another. */
function crane(points: { eye: Vec3; at: Vec3 }[], seconds: number, fov: number): Rig {
  const [eye, at] = (['eye', 'at'] as const).map((k) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[k].x, p[k].y, p[k].z)), false, 'centripetal'));
  return { move(t, _dt, out) { const k = 0.6 * Math.min(1, t / seconds) + 0.4 * ease(t / seconds); eye.getPoint(k, out.eye); at.getPoint(k, out.at); out.fov = fov; } };
}
/** In So Long Canyon: metres to the east of the rope, up from the table land, and to the south. */
const K = (along: number, up: number, across: number): Vec3 => ({ x: CANYON.x + along, y: CANYON.top + up, z: CANYON.z + across });
const P = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export function busShot(part: BusPart, s: Surroundings, trip: Trip): { rig: Rig; place: string; caption: string } {
  // The row stands behind its nose, to the east for trains that came from there. Paint works and cheese castle are filmed from the south, because their walls stand in the way in the north.
  const { name, stand } = BUS_STOPS[trip.stop], back = busAt(trip, 0, trip.there).yaw < 0 ? 1 : -1, front = trip.stop === 'splatter' || trip.stop === 'cheese' ? 1 : -1, long = PITCH * trip.buses, side = s.random() < 0.5 ? 1 : -1, place = name[0].toUpperCase() + name.slice(1);
  switch (part) {
    case 'bus-board': return {
      // From across the street, past the open top decks, towards the front of the row.
      rig: glide({ eye: P(STATION.x + long + 5, STATION.y + 5.4, STATION.z - 8), at: P(STATION.x + long - 6, STATION.y + 1, STATION.z) }, { eye: P(STATION.x - 5, STATION.y + 3.6, STATION.z - 7), at: P(STATION.x + 6, STATION.y + 1.2, STATION.z) }, BOARDS + 1, 46),
      place: PLACE_NAMES.busstation, caption: `Next stop: ${name}`,
    };
    case 'bus-off': return { rig: along(s, trip, { from: 0.75, to: 1.35, seconds: LEAVES, radius: 17, height: 7.5, fov: 46 }), place: PLACE_NAMES.busstation, caption: `Off to ${name}` };
    case 'bus-road': return { rig: along(s, trip, { from: side * 2.5, to: side * 1.4, seconds: ROAD, radius: 20, height: 15, fov: 46 }), place: 'Out of town', caption: `On the way to ${name}` };
    case 'bus-there': return trip.stop === 'green' ? {
      // From across the road, over the buses. Then after everybody to what they have come for.
      rig: glide({ eye: P(stand.x + 40, 9, stand.z + 9), at: P(stand.x + 14, 4, stand.z - 7) }, { eye: P(stand.x + 31, 9, stand.z + 16), at: P(stand.x + 28, 10, stand.z - 26) }, 9, 52),
      place, caption: `Everybody off at ${name}`,
    } : trip.stop === 'deepend' ? {
      // From the forecourt, with everybody running past, and then up over them until the pool is in the picture.
      rig: glide({ eye: P(stand.x - back * 9, 4.4, stand.z + 12), at: P(stand.x + back * long * 0.5, 1.6, stand.z + 1) }, { eye: P(stand.x - back * 9, 24, stand.z + 2), at: P(stand.x + back * 22, 6, stand.z + 38) }, 12, 52),
      place, caption: `Everybody off at ${name}`,
    } : trip.stop === 'canyon' ? {
      // Out of the buses, over the arch with the first of them, and on to the two edges. They have a long way to go.
      rig: crane([
        { eye: K(29, 5, 75), at: K(50, 1.4, 63) }, { eye: K(25, 8, 76), at: K(38, 1.4, 58) }, { eye: K(8, 13, 80), at: K(8, 1, 50) },
        { eye: K(-12, 15, 74), at: K(-8, 0, 40) }, { eye: K(-19, 14, 58), at: K(-12, -2, 14) }, { eye: K(-9, 12, 44), at: K(0, -5, 0) },
      ], 31, 54),
        place, caption: `Everybody off at ${name}`,
    } : trip.stop === 'cookoff' ? {
      // Over the buses at the giant knife and fork, and then up until the pot behind them is in the picture.
      rig: glide({ eye: P(stand.x + 34, 6.5, stand.z + 13), at: P(stand.x + 14, 3.5, stand.z - 6) }, { eye: P(stand.x + 19, 15, stand.z + 25), at: P(stand.x + 15, 9, stand.z - 24) }, 11, 54),
      place, caption: `Everybody off at ${name}`,
    } : trip.stop === 'gauntlet' ? {
      // From the beach, up over those who run past, until the fortress in the sea is in the picture.
      rig: glide({ eye: P(stand.x - back * 9, 4.6, stand.z + 13), at: P(stand.x + back * long * 0.5, 1.6, stand.z + 1) }, { eye: P(stand.x - back * 4, 17, stand.z - 9), at: P(stand.x + back * 15, 6, stand.z + 52) }, 11, 54),
      place, caption: `Everybody off at ${name}`,
    } : {
      // From the event's side of the buses, where people run past the camera.
      rig: glide({ eye: P(stand.x - back * 9, stand.y + 7, stand.z + front * 15), at: P(stand.x + back * long * 0.6, stand.y + 1.6, stand.z) }, { eye: P(stand.x - back * 3, stand.y + 4.2, stand.z + front * 13), at: P(stand.x + back * long * 0.4, stand.y + 1.4, stand.z + front) }, 12, 50),
      place, caption: `Everybody off at ${name}`,
    };
  }
}
