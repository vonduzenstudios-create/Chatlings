import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import type { GameStatus } from '../../games/game';
import type { RaceFacts } from '../../games/race/race';
import { HOME_STRAIGHT } from '../../run/track';
import { APRON, beside, COAST, DECK, FROM, HEAP, JOINS, KICKER, PENNY, RIDE, rideHeight, STAND, TAIL, TRACK, type TriathlonFacts } from '../../games/triathlon/course';
import { sheet } from '../../sim/atlas';
import { GO } from '../../games/triathlon/triathlon';
import { fly } from '../aerials';
import { aboveGround, latest, type Rig, type Surroundings } from '../rigs';
import { Dolly, Level, overHeads } from '../steady';
import type { GameCamera } from './index';
import { endsOf, everybody, type Way } from './line';
import { RACE_CAMERA } from './race';

/**
 * How the triathlon is filmed: from a boat beside the swimmers and from over the whale, out of the racks, from a motorbike in
 * front of the riders, and from underneath the jump. The run is filmed like the town race.
 */

const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as TriathlonFacts;
const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'athlete' : 'athletes'}`;
const place = PLACE_NAMES.whalebay;
/** A point on the sheet of Whale Bay, and the middle of the whale. */
const W = sheet('whalebay').at, WHALE = W(-61, 0, 107);
/** Where people are when they swim, seen from their feet: their heads are out of the water. */
const chest = (y: number) => (y < -1 ? 0.1 : y + 1.1);

/**
 * Goes along with somebody: so many metres ahead of them, to their left, and up. They stay out of the middle a little when `look` is ahead.
 * From ahead it keeps further off for as long as that gets whoever is `first` into the picture too.
 */
function chase(s: Surroundings, id: number, o: { far: number; side: number; up: number; fov: number; look?: number; drift?: number; clear?: boolean; first?: () => number }): Rig {
  const p = s.people[id], x = new Dolly(p.x, 0.6, 14), y = new Level(chest(p.y)), z = new Dolly(p.z, 0.6, 14);
  const rise = overHeads(s.people, { within: 2.6, from: 1, most: 3 });
  let yaw = p.yaw;
  const gap = () => { const now = s.people[id], f = o.first && s.people[o.first()]; const by = f ? Math.max(0, (f.x - now.x) * Math.sin(yaw) + (f.z - now.z) * Math.cos(yaw)) : 0; return by * ease((21 - by) / 7); };
  const room = new Level(Math.max(0, o.far > 0 ? gap() + 5.5 - o.far : 0), 1.6);
  return {
    move(t, dt, out) {
      const now = s.people[id], at = { x: x.to(now.x, dt), y: y.to(chest(now.y), dt), z: z.to(now.z, dt) };
      // Only while they are on the move: whoever falls or looks for something turns this way and that.
      if (now.speed > 1) yaw += Math.atan2(Math.sin(now.yaw - yaw), Math.cos(now.yaw - yaw)) * softly(dt, 1.1);
      const more = room.to(o.far > 0 ? Math.max(0, gap() + 5.5 - o.far) : 0, dt);
      const f = o.far + more + (o.drift ?? 0) * t, sin = Math.sin(yaw), cos = Math.cos(yaw), look = (o.look ?? 0) + more * 0.45;
      out.eye.set(at.x + sin * f + cos * o.side, Math.max(at.y - 1.1, -0.45) + o.up + more * 0.15, at.z + cos * f - sin * o.side);
      aboveGround(out.eye, 0.5);
      out.eye.y = Math.max(out.eye.y, 0.25);
      if (out.eye.z > DECK.z0 && out.eye.z < DECK.z1 && out.eye.x > DECK.x0 && out.eye.x < DECK.x1) out.eye.y = Math.max(out.eye.y, DECK.y + 0.8);
      // In front of the stand, never under its floor.
      if (Math.abs(out.eye.z - STAND.z) < STAND.wide / 2 + 3 && out.eye.x < STAND.x + 12) out.eye.x = Math.min(out.eye.x, STAND.x - 3.2);
      if (o.clear) rise(out.eye, t < 0.05 ? 0 : dt);
      out.at.set(at.x + sin * look, at.y, at.z + cos * look);
      out.fov = o.fov;
    },
  };
}

/** From one fixed place, turning after somebody. */
function post(s: Surroundings, id: number, eye: Vec3, o: { fov: number; up?: number; toward?: Vec3; share?: number; to?: Vec3; seconds?: number; near?: number }): Rig {
  const p = s.people[id], at = new THREE.Vector3(), x = new Dolly(p.x, 0.45), y = new Level(chest(p.y) + (o.up ?? 0), 0.7), z = new Dolly(p.z, 0.45);
  return {
    move(t, dt, out) {
      const now = s.people[id], share = o.share ?? 0, by = o.toward ?? eye, go = o.to ? ease(t / (o.seconds ?? 5)) : 0;
      at.set(x.to(now.x, dt), y.to(chest(now.y) + (o.up ?? 0), dt), z.to(now.z, dt));
      set(out.eye, o.to ? { x: mix(eye.x, o.to.x, go), y: mix(eye.y, o.to.y, go), z: mix(eye.z, o.to.z, go) } : eye);
      out.at.set(mix(at.x, by.x, share), mix(at.y, by.y, share), mix(at.z, by.z, share));
      // As close as it takes to keep that many metres to either side of them in the picture.
      out.fov = o.near ? Math.min(o.fov, Math.max(20, THREE.MathUtils.radToDeg(2 * Math.atan(o.near / out.eye.distanceTo(at))))) : o.fov;
    },
  };
}

/** The road that they ride along. */
const ROAD: Way = {
  at: (s, u, up) => { const on = Math.max(0, Math.min(RIDE.length, s)), p = beside(RIDE, on, u), over = s - on; return { x: p.x + Math.sin(p.heading) * over, y: rideHeight(on) + up, z: p.z + Math.cos(p.heading) * over }; },
  half: 4,
  find: (p) => { const on = p.bike ? RIDE.nearest(p.x, p.z, 8) : null; return on && { s: on.s, u: 0, up: 0 }; },
};
/** All the riders, and the way that they have come. */
const allRiders = (g: GameStatus, s: Surroundings) => everybody(ROAD, s, endsOf(ROAD, s, () => Math.min(RIDE.length, Math.max(0, factsOf(latest(g, s)).lead - FROM.ride))), 9);

/** The race camera gets the same facts that it has in the town race. */
const asRace = (g: GameStatus): GameStatus => { const f = factsOf(g), facts: RaceFacts = { goAt: f.goAt, front: f.front, lead: f.lead - FROM.track + JOINS, wonAt: f.wonAt }; return { ...g, facts }; };
const LINE_UP = GO - 3.6;

export const TRIATHLON_CAMERA: GameCamera = {
  // Over the whale and its tail, down to the people at the edge, with what they have to swim round next to them.
  meets: { eye: { x: DECK.x1 + 5.5, y: 3.4, z: DECK.z1 + 0.8 }, at: W(-52, 1.9, 84.6), place, from: W(-128, 58, 188), by: W(-70, 22, 128) },

  // Past the whale, from its tail to its eye, with the deck and the town behind it.
  invites: (seconds) => fly({
    kind: 'whale', seconds: seconds + 1.5, fov: 50,
    eye: [W(-119, 5, 124), W(-97, 8, 137), W(-62, 12, 141), W(-30, 11, 130)],
    at: [W(-80, 5, 103), W(-70, 4, 103), W(-60, 4, 102), W(-56, 4, 101)],
  }),

  opening: ({ part }) => (part === 'race' ? null : part),

  part(part, g, s) {
    const { goAt } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'line-up') return {
      place, caption: () => 'Everybody to the edge of the deck',
      title: (now) => ({ text: 'Swim, bike and run', note: `${players(now.entered)}, once round the whale, out to Saltmere and into the stadium` }),
      rig: {
        // Low over the water towards the eye of the whale, over its back past the turning key, and down to the bikes and the people.
        move(t, _dt, out) {
          const k = ease((t + since) / LINE_UP), a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k;
          out.eye.set(WHALE.x + a * 47 + b * 37 + c * 21, a * 7 + b * 27 + c * 3, WHALE.z + a * 27 + b * 9 - c * 18);
          out.at.set(mix(WHALE.x + 3, APRON.x - 3, k), mix(4.5, 1.2, k), mix(WHALE.z, WHALE.z - 30, ease(k * 1.15)));
          out.fov = mix(54, 50, k);
        },
      },
    };
    if (part === 'ready') return {
      place, caption: () => 'On your marks',
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil(goAt - s.time())))}`, note: 'First into the stadium wins' }),
      rig: {
        // Along their toes.
        move(t, _dt, out) {
          const k = ease(t / 4);
          out.eye.set(APRON.x + mix(9.5, 7.6, k), mix(2, 1.5, k), WHALE.z + mix(-24.6, -26, k));
          out.at.set(APRON.x + mix(1, 0, k), 1.35, WHALE.z - 28.4);
          out.fov = mix(48, 42, k);
        },
      },
    };
    return {
      place, caption: () => 'They are off!', title: () => (s.time() < goAt + 2.5 ? { text: 'Go!', note: 'Mind the tail of the whale' } : null),
      rig: {
        // From a boat beside them as they fly over the edge, and then up for a look at all of them in the water.
        move(t, _dt, out) {
          const k = ease((t - 1.6) / 3.4);
          out.eye.set(APRON.x + mix(13.5, 12, k), mix(0.7, 9, k), WHALE.z + mix(-21.5, -8, k));
          out.at.set(APRON.x + mix(-1, 0, k), mix(1.5, -0.4, k), WHALE.z + mix(-26.5, -21.5, k));
          out.fov = mix(56, 52, k);
        },
      },
    };
  },

  wide(g, s) {
    const { lead, front } = factsOf(g), [id] = front, seconds = 6 + s.random() * 1.5;
    if (lead > FROM.track + 4) { const shot = RACE_CAMERA.wide(asRace(g), s); return { ...shot, place: lead > FROM.finish - HOME_STRAIGHT ? PLACE_NAMES.track : TRACK, caption: (now) => shot.caption!(asRace(now)) }; }
    const caption = (now: GameStatus) => {
      const { front: [first], lead: far } = factsOf(now), { name } = s.people[first];
      return far < FROM.fetch ? `${name} is in front, with ${Math.max(1, Math.round(FROM.fetch - far))} metres to swim` : far < FROM.ride ? `${name} is the first to the bikes` : far < FROM.link ? `${name} is in front, with ${Math.max(1, Math.round(FROM.link - far))} metres to ride` : `${name} is the first to start running`;
    };
    if (lead < FROM.fetch - 8) {
      // The whole whale, from the side of it that they are on.
      const p = s.people[id], from = Math.atan2(p.x - WHALE.x, p.z - WHALE.z);
      return {
        place, seconds, tagRange: 60, caption,
        rig: {
          move(t, _dt, out) {
            const now = s.people[id], a = from + 0.5 - t * 0.05;
            out.eye.set(WHALE.x + Math.sin(a) * 44, 17 + t * 0.3, WHALE.z + Math.cos(a) * 33);
            out.at.set(mix(WHALE.x, now.x, 0.55), 0.5, mix(WHALE.z, now.z, 0.55));
            out.fov = 50;
          },
        },
      };
    }
    if (lead < FROM.ride + 6) return {
      place, seconds, tagRange: 45, caption,
      rig: { move(t, _dt, out) { out.eye.set(WHALE.x - 40 + t * 0.5, 9 - t * 0.35, WHALE.z - 24 - t * 0.9); out.at.set(WHALE.x - 19, 0.2, WHALE.z - 41); out.fov = 50; } },
    };
    return { place: COAST, seconds, tagRange: 55, caption, rig: (s.random() < 0.8 && allRiders(g, s)) || (s.random() < 0.5 ? chase(s, id, { far: -15, side: 2.5, up: 6.5, look: 9, fov: 52 }) : chase(s, id, { far: 13, side: 3, up: 4.6, look: -5, fov: 48 })) };
  },

  climax(c, g, s) {
    const own = RACE_CAMERA.climax!(c, asRace(g), s)!;
    return { ...own, place: PLACE_NAMES.track, caption: (now) => own.caption(asRace(now)) };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects, first = () => factsOf(latest(g, s)).front[0], side = s.random() < 0.5 ? -1 : 1, p = s.people[id];
    if (['run', 'hurdle', 'train', 'sprint', 'line', 'tumble', 'stitch'].includes(spot.kind) || factsOf(g).lead > FROM.track && !p.bike) return RACE_CAMERA.spot!(spot, asRace(g), s);
    const swims = p.y < -1, racing = p.pose === 'run' && p.z < 45, { x, z } = s.people[first()];
    // With so many ahead of them, from behind, and over them at the others.
    const ahead = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw), led = ahead > 13 && ahead < 45;
    switch (spot.kind) {
      case 'tail':
        // Across the water, with the flukes against the sky.
        return post(s, id, { x: TAIL.x - 13, y: 1.5, z: TAIL.z + side * 7 }, { fov: 58, toward: { x: TAIL.x + 3, y: 4.5, z: TAIL.z }, share: 0.5 });
      case 'racks': case 'lost':
        if (swims || p.z > DECK.z1) return post(s, id, W(-76.5, 2.3, 77.4), { fov: 50 });
        return chase(s, id, { far: 6.5, side: side * 1.2, up: 2.8, fov: 54, look: -0.8, clear: true });
      case 'jump': {
        // From right beside the lane, with the big wheel behind them.
        const lip = RIDE.at(KICKER.to);
        return s.random() < 0.65
          ? post(s, id, { x: PENNY.x + 6, y: 1.1, z: 31 }, { fov: 66, toward: { x: PENNY.x - 0.5, y: 5.2, z: 26 }, share: 0.55 })
          : post(s, id, { x: lip.x + 14.5, y: 1.4, z: lip.z + 2.6 }, { fov: 46, toward: { x: lip.x + 3, y: 3, z: lip.z }, share: 0.3, near: 4 });
      }
      case 'heap': return post(s, id, { x: -125.6, y: 3, z: 37.6 }, { fov: 52, toward: { x: HEAP.x, y: 2, z: HEAP.z }, share: 0.25, near: 3.6, to: { x: -124.4, y: 2.2, z: 40.4 }, seconds: 4 });
      case 'crash': case 'mend': return chase(s, id, { far: 7.5, side: side * 3.2, up: 2.6, fov: 52 });
      default:
        if (swims) return !led && s.random() < 0.7 ? chase(s, id, { far: 7, side: side * 4, up: 2, fov: 50, look: -1, first }) : chase(s, id, { far: -7.5, side: side * 1.8, up: 3.4, fov: 54, look: 4 });
        if (racing) return chase(s, id, { far: 8, side: side * 2, up: 2.9, fov: 50, look: -1, first });
        return !led && s.random() < 0.7 ? chase(s, id, { far: 8, side: side * 2.2, up: 2.7, fov: 50, look: -1.5, drift: 0.1, first }) : chase(s, id, { far: -7.5, side: side * 1.8, up: 3.6, fov: 54, look: 5 });
    }
  },
};
