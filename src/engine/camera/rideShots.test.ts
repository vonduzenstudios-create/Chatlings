import * as THREE from 'three';
import { expect, it } from 'vitest';
import { supports } from '../../models/world/fair';
import { COASTER_AT, TRACK_LENGTH, trackAt } from '../fair/coaster';
import { RIDES, seatAt, type Seat } from '../fair/rides';
import { LocalFeed, type Person } from '../feed';
import { Sim } from '../sim/sim';
import { rideRig, rideSeconds, rideShots } from './rideShots';
import type { Pose, Surroundings } from './rigs';

const track = Array.from({ length: Math.round(TRACK_LENGTH) }, (_, s) => trackAt(s).at);
const posts = supports().map(({ from, to, r }) => ({ r, line: new THREE.Line3(new THREE.Vector3(...from), new THREE.Vector3(...to)) }));
const nothing = new THREE.Vector3();

it('keeps cameras on the rides out of the track and its posts, and on whoever they are for', () => {
  const feed = new LocalFeed(new Sim({ seed: 1, residents: 1 })), someone = feed.people[0];
  for (const seat of [0, 1, 6, 23, 24, 40].map((n): Seat => ({ ride: 'coaster', seat: n })).concat({ ride: 'wheel', seat: 9 }, { ride: 'wheel', seat: 18 }, { ride: 'carousel', seat: 3 }, { ride: 'carousel', seat: 18 })) for (const [kind] of rideShots(seat)) {
    const { every } = RIDES[seat.ride];
    for (let from = 0; from < every; from += every / 6) {
      let time = from;
      const p: Person = { ...someone, seat }, s = { people: [p], time: () => time, random: () => 0.3 } as unknown as Surroundings;
      const rig = rideRig(kind, s, p)!, pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0, up: new THREE.Vector3(0, 1, 0) };
      const seconds = rideSeconds(seat, time, Math.random);
      expect(seconds).toBeGreaterThan(4);
      expect(seconds).toBeLessThan(30);
      for (let t = 0; t < seconds; t += 0.1, time += 0.1) {
        rig.move(t, 0.1, pose);
        const { eye, at } = pose, about = `${kind} of ${seat.ride} ${seat.seat} at ${time.toFixed(1)}`;
        expect(eye.y, about).toBeGreaterThan(0.6);
        // Only the nearest is given to expect, which is slow, and there are millions of them.
        let near = Infinity, room = Infinity;
        for (const o of track) near = Math.min(near, Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z));
        expect(near, about).toBeGreaterThan(0.8);
        const here = eye.clone().sub(new THREE.Vector3(COASTER_AT.x, 0, COASTER_AT.z));
        for (const { line, r } of posts) room = Math.min(room, line.closestPointToPoint(here, true, nothing).distanceTo(here) - r);
        expect(room, about).toBeGreaterThan(0.35);
        const who = seatAt(seat, time), to = new THREE.Vector3(who.x, who.y + 1, who.z).sub(eye);
        if (to.length() < 30) expect(to.angleTo(at.clone().sub(eye)), about).toBeLessThan(kind === 'ride-turning' ? 0.6 : 0.85);
      }
    }
  }
});
