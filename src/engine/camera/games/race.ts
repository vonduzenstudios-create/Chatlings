import * as THREE from 'three';
import { TRACKS } from '../../coach/express';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import type { GameStatus } from '../../games/game';
import { GO, type RaceFacts } from '../../games/race/race';
import { ahead, HURDLES, LAP, onTrack, RAILWAY, trackAt } from '../../run/track';
import { aboveGround, glide, type Rig, type Surroundings } from '../rigs';
import { comeDown, type GameCamera } from './index';

/**
 * How the town race is filmed: mostly from the track itself, just in front of whoever leads, because nothing stands in the way there.
 * Low behind the hurdles for the falls, over people's shoulders when they have to wait for the train, and in the stadium from the stands,
 * from the grass, and through the arch over the line.
 */

/** Metres round the track from the start, to the right of the middle, and up. */
const at = (s: number, u: number, up: number): Vec3 => { const p = onTrack(s, u); return { x: p.x, y: up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as RaceFacts;
/** From one place on the lap to another, whichever way is shorter. */
const between = (from: number, to: number) => { const d = ahead(from, to); return d > LAP / 2 ? d - LAP : d; };

/** Somebody's place on the track, followed softly. */
function follow(s: Surroundings, id: number, seconds: number) {
  const now = () => { const p = s.people[id], t = trackAt(p.x, p.z); return t && { ...t, up: p.y }; };
  const place = now() ?? { s: 0, u: 0, up: 0 };
  return (dt: number) => {
    const next = now();
    if (next) {
      const by = between(place.s, next.s), k = Math.abs(by) > 15 ? 1 : softly(dt, seconds);
      place.s += by * k;
      place.u += (next.u - place.u) * k;
      place.up += (next.up - place.up) * softly(dt, 0.15);
    }
    return place;
  };
}

/** Rises over the heads of people that it would otherwise run into. */
function overHeads(s: Surroundings) {
  let more = 0;
  return (eye: THREE.Vector3, dt: number) => {
    let near = 0;
    for (const p of s.people) if (p.visible && Math.abs(p.x - eye.x) < 2.2 && Math.abs(p.z - eye.z) < 2.2) near++;
    const goal = Math.min(4, near * 1.1);
    more += (goal - more) * (dt ? softly(dt, goal > more ? 0.35 : 1.2) : 1);
    eye.y += more;
  };
}

/** Runs along in front of somebody, or behind them when `far` is less than nothing, looking back at them. */
function along(s: Surroundings, id: number, o: { far: number; side: number; up: number; fov: number; look?: number }): Rig {
  const track = follow(s, id, 0.28), rise = overHeads(s);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, at(p.s + o.far, Math.max(-3.6, Math.min(3.6, p.u * 0.6 + o.side * (1 + t * 0.03))), o.up));
      aboveGround(out.eye, 0.5);
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s - (o.look ?? 0.6), p.u * 0.9, 1.15 + p.up * 0.6));
      out.fov = o.fov;
    },
  };
}

/** Waits low behind the next hurdle, and turns after them when they have come over it. */
function atHurdle(s: Surroundings, id: number, side: number): Rig {
  const track = follow(s, id, 0.12), from = track(0).s;
  const next = HURDLES.reduce((a, b) => (ahead(from, b) < ahead(from, a) ? b : a));
  const eye = at(next + 6.5, side * 3.1, 0.95);
  const look = new THREE.Vector3();
  return {
    move(t, dt, out) {
      const p = track(dt), there = at(p.s, p.u, 1.1 + p.up * 0.7);
      if (t < 0.05) set(look, there);
      else look.lerp(new THREE.Vector3(there.x, there.y, there.z), softly(dt, 0.16));
      set(out.eye, eye);
      out.at.copy(look);
      out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(3 / out.eye.distanceTo(look))), 22, 56);
    },
  };
}

/** Behind whoever has to wait, with the train going by in front of them. */
function atRails(s: Surroundings, id: number, side: number): Rig {
  const from = follow(s, id, 0.3)(0).s;
  const crossing = RAILWAY.reduce((a, b) => (Math.abs(between(from, b.s)) < Math.abs(between(from, a.s)) ? b : a));
  return {
    move(t, _dt, out) {
      set(out.eye, at(crossing.from - 8.5 + t * 0.12, side * 2.6, 2.7));
      set(out.at, at(crossing.from + 3, 0, 1.3));
      out.fov = 54;
    },
  };
}

/** From the top of the straight stand: the runners below, and the full house and the flame behind them. */
function fromTheStand(s: Surroundings, id: number): Rig {
  const track = follow(s, id, 0.7);
  return {
    move(t, dt, out) {
      const p = onTrack(track(dt).s, 0);
      out.eye.set(101.2, 8.2, -9 - t * 0.9);
      out.at.set(mix(p.x, 116, 0.35), 3.4, mix(p.z, -20, 0.3));
      out.fov = 62;
    },
  };
}

/** Low on the grass, with the straight stand and the arch behind whoever comes past. */
function fromTheGrass(s: Surroundings, id: number): Rig {
  const track = follow(s, id, 0.3);
  return {
    move(t, dt, out) {
      const p = onTrack(track(dt).s, track(0).u);
      out.eye.set(117.6 - t * 0.08, 1.15, -27.5);
      out.at.set(p.x, 1.7, p.z);
      out.fov = 50;
    },
  };
}

/** Waits beyond the finish with a long lens, and widens as they come closer. */
function atTheLine(s: Surroundings, id: number): Rig {
  const track = follow(s, id, 0.5);
  return {
    move(t, dt, out) {
      const left = Math.max(2, -between(LAP, track(dt).s));
      const far = Math.min(1, (left - 2) / 50);
      set(out.eye, at(LAP + 13.5, -1.5 + t * 0.1, 2.5));
      set(out.at, at(LAP - left, 0, mix(2.4, 1.6, far)));
      out.fov = mix(50, 19, far);
    },
  };
}

/** Where the track of the express crosses the running track, and how high a camera may fly to get under it. */
const UNDER = TRACKS.flatMap((line) => line.flatMap((p) => { const near = trackAt(p.x, p.z); return near ? [{ s: near.s, y: p.y - 2.5 }] : []; }));
/** Comes down in time to pass under the express, and to see under it. */
const below = (s: number, up: number) => UNDER.reduce((y, over) => Math.min(y, mix(over.y, up, ease((Math.abs(between(s, over.s)) - 18) / 16))), up);

/** Over the front of the race, from ahead of it or from behind. */
function helicopter(g: GameStatus, s: Surroundings, behind: boolean): Rig {
  const track = follow(s, factsOf(g).front[0], 0.8);
  return {
    move(t, dt, out) {
      const p = track(dt);
      if (behind) {
        set(out.eye, at(p.s - 19, 2.5 - t * 0.3, below(p.s - 19, 8.5)));
        set(out.at, at(p.s + 7, 0, 0));
        out.fov = 54;
      } else {
        set(out.eye, at(p.s + 13, 2.8 - t * 0.4, below(p.s + 13, 6)));
        set(out.at, at(p.s - 7, 0, 0.3));
        out.fov = 52;
      }
    },
  };
}

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;
const place = PLACE_NAMES.track;
const LINE_UP = GO - 3.6;
const MEETS = { eye: at(12.5, 2.6, 3), at: at(-4, 0, 2.6), place };

export const RACE_CAMERA: GameCamera = {
  meets: MEETS,
  // Past the flame, with the whole stadium behind it.
  invites: (seconds) => glide({ eye: { x: 154, y: 34, z: 56 }, at: { x: 121, y: 24, z: 2 } }, { eye: { x: 66, y: 34, z: 46 }, at: { x: 113, y: 14, z: -20 } }, 50, seconds + 1),
  // Out of the hills behind the stadium, in through the gate, and to the people under the arch.
  arrives: (seconds) => comeDown(MEETS, seconds, { from: { x: 70, y: 60, z: -150 }, by: { x: 99, y: 8, z: -86 } }),

  opening: ({ part }) => (part === 'race' ? null : part),

  part(part, g, s) {
    const { goAt } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'line-up') return {
      place, caption: () => 'Everybody to the start line',
      title: (now) => ({ text: 'Once round the town', note: `${players(now.entered)}, ${Math.round(LAP)} metres` }),
      rig: {
        // The stadium in front of the town that they are about to run round. Then past the flame and over the roof, down to the grass in front of the start.
        move(t, _dt, out) {
          const k = ease((t + since) / LINE_UP), a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k;
          out.eye.set(a * 196 + b * 122 + c * 117.5, a * 62 + b * 46 + c * 3.2, a * 32 + b * -34 + c * -31.5);
          out.at.set(mix(92, 109, k), mix(8, 3.6, k), mix(-34, -45, k));
          out.fov = mix(50, 58, k);
        },
      },
    };
    if (part === 'ready') return {
      place, caption: () => 'On your marks',
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil(goAt - s.time())))}`, note: 'First over the line wins' }),
      rig: {
        move(t, _dt, out) {
          const k = ease(t / 4);
          set(out.eye, at(mix(6.5, 4.6, k), mix(-2.4, -1.5, k), mix(1.3, 1, k)));
          set(out.at, at(-2, 0.3, 1.25));
          out.fov = mix(48, 42, k);
        },
      },
    };
    return {
      place, caption: () => 'They are off!', title: () => (s.time() < goAt + 2.5 ? { text: 'Go!', note: 'Mind the hurdles' } : null),
      rig: {
        // From beside the track, turning after them as they come past.
        move(t, _dt, out) {
          set(out.eye, at(15, -3.6, 1.5));
          set(out.at, at(Math.max(0, t - 0.6) * 4.1 - 1, 0, 2.3 - Math.min(1.1, t * 0.35)));
          out.fov = 58;
        },
      },
    };
  },

  wide(g, s) {
    const { lead, front } = factsOf(g);
    return {
      // Nobody should see the finish from behind. On the way in there is the stand to look down from, and on the way out they have the stadium behind them, and a gate that the higher shot would run into.
      rig: lead > LAP - 24 ? atTheLine(s, front[0]) : lead > LAP - 78 ? fromTheStand(s, front[0]) : helicopter(g, s, lead > 45 && s.random() < 0.45), seconds: 6 + s.random() * 1.5, place, tagRange: 50,
      caption: (now) => {
        const { front: [first], lead, wonAt } = factsOf(now), { name } = s.people[first], left = Math.round(LAP - lead);
        return wonAt !== null ? `${name} is first over the line` : left > 1 ? `${name} is in front, with ${left} metres to go` : `${name} is nearly there`;
      },
    };
  },

  spot(spot, _g, s) {
    const [id] = spot.subjects, side = s.random() < 0.5 ? -1 : 1, p = s.people[id];
    if (!trackAt(p.x, p.z)) return null;
    switch (spot.kind) {
      case 'hurdle': return atHurdle(s, id, side);
      case 'train': return atRails(s, id, side);
      case 'sprint': return between(LAP, follow(s, id, 1)(0).s) < -22 && s.random() < 0.45 ? fromTheGrass(s, id) : atTheLine(s, id);
      case 'line': return {
        move(t, _dt, out) {
          set(out.eye, at(LAP + 11 - t * 0.3, -3.6, 1.7));
          set(out.at, at(LAP + 1, 0.4, 2.5));
          out.fov = 56;
        },
      };
      case 'tumble': return along(s, id, { far: 5, side: side * 1.6, up: 1.1, fov: 46, look: 0 });
      default: return s.random() < 0.7 ? along(s, id, { far: 5.8, side: side * 1.7, up: 1.6, fov: 46, look: 2 }) : along(s, id, { far: -4.8, side: side * 1.5, up: 2.1, fov: 50, look: -3 });
    }
  },
};
