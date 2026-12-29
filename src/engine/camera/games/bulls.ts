import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import { OPENS, type BullFacts } from '../../games/bulls/bullRun';
import { bullAt, FLOWERS, herdAt, onRoute, PEN, routeAt, SHORE } from '../../games/bulls/herd';
import type { GameStatus } from '../../games/game';
import { aboveGround, type Rig, type Surroundings } from '../rigs';
import type { GameCamera } from './index';

/**
 * How the bull run is filmed: from the street itself, because nothing stands in the way there. Mostly backing away in front of
 * people with the horns right behind them, sometimes from over the herd, and from the water when they come to the beach.
 */

const at = (s: number, u: number, up: number): Vec3 => { const p = onRoute(s, u); return { x: p.x, y: p.y + up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const factsOf = (g: GameStatus) => g.facts as BullFacts;

/** Somebody's place on the way, followed softly. */
function follow(s: Surroundings, id: number, seconds: number) {
  const now = () => { const p = s.people[id], t = routeAt(p.x, p.z, 20); return t && { s: p.z > 51 ? SHORE + Math.max(0, p.z - 51) : t.s, u: t.u, up: Math.max(0, p.y - onRoute(t.s, 0).y) }; };
  const place = now() ?? { s: 0, u: 0, up: 0 };
  return (dt: number) => {
    const next = now();
    if (next) {
      const k = Math.abs(next.s - place.s) > 15 ? 1 : softly(dt, seconds);
      place.s += (next.s - place.s) * k;
      place.u += (next.u - place.u) * k;
      place.up += (next.up - place.up) * softly(dt, 0.12);
    }
    return place;
  };
}

/** Rises over the heads of people that it would otherwise run into. */
function overHeads(s: Surroundings) {
  let more = 0;
  return (eye: THREE.Vector3, dt: number) => {
    let near = 0;
    for (const p of s.people) if (p.visible && Math.abs(p.x - eye.x) < 2.4 && Math.abs(p.z - eye.z) < 2.4) near++;
    const goal = Math.min(3.6, near * 0.9);
    more += (goal - more) * (dt ? softly(dt, goal > more ? 0.3 : 1.2) : 1);
    eye.y += more;
  };
}

/** Backs away in front of somebody, looking at them and at whatever comes after them. */
function backingAway(s: Surroundings, id: number, o: { far: number; side: number; up: number; fov: number; look?: number }): Rig {
  const track = follow(s, id, 0.26), rise = overHeads(s);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, at(p.s + o.far, clamp(p.u * 0.5 + o.side * (1 + t * 0.03), -2.9, 2.9), o.up));
      aboveGround(out.eye, 0.5);
      out.eye.y = Math.max(out.eye.y, 0.4);
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s - (o.look ?? 1.5), p.u * 0.8, 1.2 + p.up * 0.75));
      out.fov = o.fov;
    },
  };
}

/** Stays where it is, and turns after somebody who flies past. */
function lookUp(s: Surroundings, id: number, side: number): Rig {
  const track = follow(s, id, 0.1), from = track(0), stand = at(from.s + 10, side * 2.6, 2.1), rise = overHeads(s);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, stand);
      out.eye.y = Math.max(out.eye.y, 0.7);
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s - 0.5, p.u * 0.9, 1 + p.up * 0.8));
      out.fov = 56;
    },
  };
}

/** Along with the herd: from behind it over the horns, or in front of it with the crowd running at the camera. */
function withTheHerd(g: GameStatus, s: Surroundings, behind: boolean): Rig {
  const { legs } = factsOf(g);
  let place = herdAt(legs, s.time()).s;
  const rise = overHeads(s);
  return {
    move(t, dt, out) {
      place += (herdAt(legs, s.time()).s - place) * softly(dt, 0.25);
      if (behind) {
        set(out.eye, at(place - 13, 0.8, 5.6 + t * 0.12));
        set(out.at, at(place + 8, 0, 0.4));
        out.fov = 56;
        return;
      }
      set(out.eye, at(place + 15, -1.6 + t * 0.2, 3.4));
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(place + 1, 0, 0.9));
      out.fov = 50;
    },
  };
}

/** From over the shallows, with everybody who is left between the camera and the herd. */
function fromTheSea(side: number): Rig {
  return {
    move(t, _dt, out) {
      set(out.eye, at(SHORE + 9 - t * 0.12, side * (5 - t * 0.35), 0));
      out.eye.y = 2.1;
      set(out.at, at(SHORE - 4, 0, 1.1));
      out.fov = 50;
    },
  };
}

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;
const LAND = OPENS - 3.6;
const place = PLACE_NAMES.station;

export const BULLS_CAMERA: GameCamera = {
  meets: { eye: at(PEN.gate + 17, 2.2, 3.4), at: at(PEN.gate, 0, 1.3), place },

  opening: ({ part }) => (part === 'land' || part === 'ready' || part === 'away' ? part : null),

  part(part, g, s) {
    const { opens, legs } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place, caption: () => 'Everybody into the street',
      title: (now) => ({ text: 'The last one running wins', note: `${players(now.entered)}, ${factsOf(now).bulls} bulls` }),
      rig: {
        // The town that they are about to run through, and down to the crowd in front of the gate. It stops short of the first bunting.
        move(t, _dt, out) {
          const k = ease((t + since) / LAND), end = at(PEN.gate + 18.5, 1.4, 4.4), look = at(PEN.gate + 4, 0, 1);
          out.eye.set(mix(-62, end.x, k), mix(70, end.y, k ** 0.7), mix(86, end.z, k));
          out.at.set(mix(-8, look.x, k), look.y, mix(-12, look.z, k));
          out.fov = mix(56, 50, k);
        },
      },
    };
    if (part === 'ready') return {
      place, caption: () => 'They would like to be let out',
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil(opens - s.time())))}`, note: 'Do not stop for anything' }),
      rig: {
        // Eye to eye with the front row, over the gate.
        move(t, _dt, out) {
          const k = ease(t / 4);
          set(out.eye, at(PEN.gate + mix(4.2, 2.6, k), mix(1.6, 0.7, k), mix(2.1, 1.75, k)));
          set(out.at, at(PEN.gate - 3, 0, 1.25));
          out.fov = mix(52, 44, k);
        },
      },
    };
    let from = 0;
    return {
      place, caption: () => 'They are out!', title: () => (s.time() < opens + 2.4 ? { text: 'Run!', note: 'All the way to the sea' } : null),
      rig: {
        move(t, dt, out) {
          const herd = herdAt(legs, s.time()).s;
          from = t < 0.05 ? herd : from + (herd - from) * softly(dt, 0.3);
          // Low enough that the title covers the street and not the people.
          const many = Math.min(1, g.entered / 160);
          set(out.eye, at(from + 19 + many * 13 + t * 0.5, -1.8, 4.6 + many * 3.4));
          set(out.at, at(from + 5 + many * 7, 0.3, -0.7 - many * 1.4));
          out.fov = 52;
        },
      },
    };
  },

  wide(g, s) {
    const herd = herdAt(factsOf(g).legs, s.time());
    return {
      rig: herd.s > SHORE - 16 ? fromTheSea(s.random() < 0.5 ? -1 : 1) : withTheHerd(g, s, s.random() < 0.5), seconds: 5 + s.random() * 1.5,
      place: herd.s > SHORE - 40 ? PLACE_NAMES.beach : 'The streets of town', tagRange: 40,
      caption: (now) => {
        const left = Math.round(SHORE - herdAt(factsOf(now).legs, s.time()).s), n = now.left;
        return now.stage === 'won' ? 'There is nobody left to chase' : left > 12 ? `${players(n)} left, and ${left} metres to the sea` : `${players(n)} left, and no more street`;
      },
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects, side = s.random() < 0.5 ? -1 : 1, { legs, charges } = factsOf(g);
    const beach = herdAt(legs, s.time()).s > SHORE - 14;
    if (spot.kind === 'flowers') {
      let back = 0;
      return {
        move(t, dt, out) {
          back += (Math.max(0, herdAt(legs, s.time()).s - FLOWERS) - back) * softly(dt, 0.3);
          set(out.eye, at(FLOWERS + 9 + back - t * 0.1, side * 1.9, 2.3));
          set(out.at, at(FLOWERS - 0.5 + back, 0, 0.9));
          out.fov = 50;
        },
      };
    }
    if (!s.people[id] || !routeAt(s.people[id].x, s.people[id].z, 20)) return null;
    if (spot.kind === 'sea') return fromTheSea(side);
    if (beach && spot.kind !== 'toss') return s.random() < 0.6 ? fromTheSea(side) : backingAway(s, id, { far: 6, side: side * 2, up: 1.5, fov: 52, look: 3 });
    switch (spot.kind) {
      case 'charge': {
        const c = charges.find((o) => o.id === id);
        if (c && s.random() < 0.3) {
          // From the bull's own shoulder.
          let b = bullAt(legs, charges, c.bull, s.time());
          return {
            move(_t, dt, out) {
              const now = bullAt(legs, factsOf(g).charges, c.bull, s.time()), k = softly(dt, 0.12);
              b = { ...now, s: b.s + (now.s - b.s) * k, u: b.u + (now.u - b.u) * k };
              set(out.eye, at(b.s - 4.4, clamp(b.u + side * 1.3, -2.9, 2.9), 2.9));
              set(out.at, at(b.s + 5, b.u, 0.9));
              out.fov = 58;
            },
          };
        }
        return backingAway(s, id, { far: 5.4, side: side * 1.5, up: 1.5, fov: 54, look: 3 });
      }
      case 'toss': return lookUp(s, id, side);
      case 'lamp': return backingAway(s, id, { far: 6.5, side: -Math.sign(follow(s, id, 1)(0).u) * 2, up: 1.7, fov: 50, look: 0.5 });
      case 'fall': case 'dive': return backingAway(s, id, { far: 6, side: side * 1.6, up: 1.4, fov: 52, look: 1.5 });
      default: return backingAway(s, id, { far: 5.8, side: side * 1.7, up: 1.6, fov: 52, look: 3.2 });
    }
  },
};
