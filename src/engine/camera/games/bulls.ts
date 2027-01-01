import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import { OPENS, type BullFacts } from '../../games/bulls/bullRun';
import { bullAt, FLOWERS, herdAt, LOOP, onRoute, PEN, RING_GATE, routeAt } from '../../games/bulls/herd';
import { inRing } from '../../games/bulls/ring';
import type { GameStatus } from '../../games/game';
import { sheet } from '../../sim/atlas';
import { aboveGround, glide, type Rig, type Surroundings } from '../rigs';
import type { GameCamera } from './index';

/**
 * How the bull run is filmed: from the street itself, because nothing stands in the way there. Mostly backing away in front of
 * people with the horns right behind them, sometimes from over the herd, and in the Bullring from the sand, the seats and the gate.
 */

const at = (s: number, u: number, up: number): Vec3 => { const p = onRoute(s, u); return { x: p.x, y: p.y + up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const RING_AT = sheet('bullring').at;
const factsOf = (g: GameStatus) => g.facts as BullFacts;

/** Somebody's place on the way and how high over the ground they are, followed softly. */
function follow(s: Surroundings, g: GameStatus, id: number, seconds: number) {
  // In the ring everybody goes round and round, but never far from the herd.
  const about = herdAt(factsOf(g).legs, s.time()).s + 6;
  const now = (about: number) => { const p = s.people[id], t = routeAt(p.x, p.z, 20, about); return t && { s: t.s, u: t.u, up: Math.max(0, p.y - onRoute(t.s, t.u).y) }; };
  const place = now(about) ?? { s: 0, u: 0, up: 0 };
  return (dt: number) => {
    const next = now(place.s);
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
function backingAway(s: Surroundings, g: GameStatus, id: number, o: { far: number; side: number; up: number; fov: number; look?: number }): Rig {
  const track = follow(s, g, id, 0.26), rise = overHeads(s);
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
function lookUp(s: Surroundings, g: GameStatus, id: number, side: number): Rig {
  const track = follow(s, g, id, 0.1), from = track(0), stand = at(from.s + 10, side * 2.6, 2.1), rise = overHeads(s);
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

/** Metres into the ring from its middle, to the right, and up, as seen from the gate. */
const inside = (ahead: number, right: number, up: number): Vec3 => ({ ...inRing(ahead, right), y: up });
/** Where whoever is left runs now, more or less. */
const chase = (g: GameStatus, s: Surroundings) => { const { legs, back } = factsOf(g); return (herdAt(legs, s.time()).s + back) / 2; };

/** On the sand, with the gate in front and the giant above it, when they burst in with the herd behind them. */
function throughTheGate(side: number): Rig {
  return {
    move(t, _dt, out) {
      set(out.eye, inside(6.5 - t * 0.25, side * (6.5 - t * 0.2), 1.7));
      set(out.at, inside(-15, 0, 5.6 - Math.min(1.8, t * 0.35)));
      out.fov = 66;
    },
  };
}

/** From high up in the seats, across the whole ring. */
function fromTheSeats(g: GameStatus, s: Surroundings, side: number): Rig {
  let round = chase(g, s);
  return {
    move(t, dt, out) {
      round += (chase(g, s) - round) * softly(dt, 0.7);
      const p = onRoute(round, 0), a = 0.95 + t * 0.03, mid = inside(0, 0, 0);
      set(out.eye, inside(Math.cos(a) * 19, side * Math.sin(a) * 19, 8.4));
      out.at.set(mix(mid.x, p.x, 0.45), 1.6, mix(mid.z, p.z, 0.45));
      out.fov = 62;
    },
  };
}

/** From the middle of the sand, turning after them, with the full stands going by behind. */
function fromTheMiddle(g: GameStatus, s: Surroundings): Rig {
  let round = chase(g, s);
  return {
    move(t, dt, out) {
      round += (chase(g, s) - round) * softly(dt, 0.3);
      const p = onRoute(round, 0), q = onRoute(round, -11.5);
      out.eye.set(q.x, 2.1 + t * 0.05, q.z);
      out.at.set(p.x, 1.6, p.z);
      out.fov = 60;
    },
  };
}

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;
const LAND = OPENS - 3.6;
const place = PLACE_NAMES.station;

export const BULLS_CAMERA: GameCamera = {
  meets: { eye: at(PEN.gate + 17, 2.2, 3.4), at: at(PEN.gate, 0, 1.3), place },
  // Up the lane to the ring where it is going to end, and the giant on its gate.
  invites: (seconds) => glide({ eye: RING_AT(-45, 15, -30), at: RING_AT(-73, 14, -86) }, { eye: RING_AT(-58, 9, -52), at: RING_AT(-73, 17, -86) }, 50, seconds + 1),

  opening: ({ part }) => (part === 'land' || part === 'ready' || part === 'away' ? part : null),

  part(part, g, s) {
    const { opens, legs } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place, caption: () => 'Everybody into the street',
      title: (now) => ({ text: 'The last one running wins', note: `${players(now.entered)}, ${factsOf(now).bulls} bulls` }),
      rig: {
        // The giant over the gate where they mean to end up, then up over the town that lies in between, and down to the crowd in front of the pen. It stops short of the first bunting.
        move(t, _dt, out) {
          const k = ease((t + since) / LAND), end = at(PEN.gate + 18.5, 1.4, 4.4), look = at(PEN.gate + 4, 0, 1);
          const a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k, turn = ease((k - 0.12) / 0.6);
          out.eye.set(a * -52 + b * -14 + c * end.x, a * 15 + b * 62 + c * end.y, a * -40 + b * -26 + c * end.z);
          out.at.set(mix(-73.5, look.x, turn), mix(15, look.y, turn), mix(-85, look.z, turn));
          out.fov = mix(58, 50, k);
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
      place, caption: () => 'They are out!', title: () => (s.time() < opens + 2.4 ? { text: 'Run!', note: 'All the way to the Bullring' } : null),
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
    const { s: herd } = herdAt(factsOf(g).legs, s.time()), side = s.random() < 0.5 ? -1 : 1;
    // In front of them it would get to the ring first, and run into the seats.
    const rig = herd > LOOP - 12 ? (s.random() < 0.55 ? fromTheSeats(g, s, side) : fromTheMiddle(g, s)) : herd > RING_GATE - 34 ? throughTheGate(side) : withTheHerd(g, s, s.random() < 0.5 || herd > RING_GATE - 60);
    return {
      rig, seconds: 5 + s.random() * 1.5,
      place: herd > RING_GATE - 60 ? PLACE_NAMES.bullring : 'The streets of town', tagRange: 40,
      caption: (now) => {
        const left = Math.round(RING_GATE - herdAt(factsOf(now).legs, s.time()).s), n = now.left;
        return now.stage === 'won' ? 'There is nobody left to chase' : left > 12 ? `${players(n)} left, and ${left} metres to the Bullring` : `${players(n)} left, and no way out`;
      },
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects, side = s.random() < 0.5 ? -1 : 1, { legs, charges } = factsOf(g);
    const herd = herdAt(legs, s.time()).s, ring = herd > LOOP - 12;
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
    if (!s.people[id] || !routeAt(s.people[id].x, s.people[id].z, 20, herd)) return null;
    if (herd > RING_GATE - 26 && herd < LOOP - 14) return throughTheGate(side);
    if (ring && spot.kind !== 'toss') return s.random() < 0.35 ? fromTheSeats(g, s, side) : s.random() < 0.6 ? fromTheMiddle(g, s) : backingAway(s, g, id, { far: 6, side: side * 1.6, up: 1.5, fov: 56, look: 3 });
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
        return backingAway(s, g, id, { far: 5.4, side: side * 1.5, up: 1.5, fov: 54, look: 3 });
      }
      case 'toss': return lookUp(s, g, id, side);
      case 'lamp': return backingAway(s, g, id, { far: 6.5, side: -Math.sign(follow(s, g, id, 1)(0).u) * 2, up: 1.7, fov: 50, look: 0.5 });
      case 'fall': case 'dive': return backingAway(s, g, id, { far: 6, side: side * 1.6, up: 1.4, fov: 52, look: 1.5 });
      default: return backingAway(s, g, id, { far: 5.8, side: side * 1.7, up: 1.6, fov: 52, look: 3.2 });
    }
  },
};
