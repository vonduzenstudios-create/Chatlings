import * as THREE from 'three';
import { PLACE_NAMES, type Vec3 } from '../../../shared';
import { OPENS, type BullFacts } from '../../games/bulls/bullRun';
import { bullAt, FLOWERS, herdAt, LOOP, onRoute, PEN, RING_GATE, routeAt } from '../../games/bulls/herd';
import { inRing } from '../../games/bulls/ring';
import type { GameStatus } from '../../games/game';
import { sheet } from '../../sim/atlas';
import { glide, latest, type Rig, type Surroundings } from '../rigs';
import { Dolly, Level } from '../steady';
import type { GameCamera } from './index';
import { aheadOfLine, behindLine, everybody, inLine, keepUp, type Way } from './line';

/**
 * How the bull run is filmed: from the street itself, because nothing stands in the way there. Mostly backing away in front of
 * the whole line of runners, from the first of them to the horns, sometimes from over the herd, and in the Bullring from the sand, the seats and the gate.
 */

const at = (s: number, u: number, up: number): Vec3 => { const p = onRoute(s, u); return { x: p.x, y: p.y + up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const RING_AT = sheet('bullring').at;
const factsOf = (g: GameStatus) => g.facts as BullFacts;

const STREETS: Way = {
  at, half: 2.6,
  find: (p, about = 0) => { const t = routeAt(p.x, p.z, 20, about); return t && { s: t.s, u: t.u, up: Math.max(0, p.y - onRoute(t.s, t.u).y) }; },
  // Never through the gate of the ring ahead of them: there the camera stops, and they run in below it.
  eye: (s, up, subject) => ({ s: subject < RING_GATE ? Math.min(s, Math.max(RING_GATE - 5, subject + 2)) : s, up }),
};

/** The line of people as it runs: where the herd is, and the first of them. */
const lineOf = (g: GameStatus, s: Surroundings) => { const { legs, front } = factsOf(latest(g, s)), herd = herdAt(legs, s.time()).s; return { herd, front: Math.max(herd + 6, front) }; };
function followLine(g: GameStatus, s: Surroundings) {
  const from = lineOf(g, s), herd = new Dolly(from.herd, 0.5), front = new Dolly(from.front, 1.1, 60);
  return (dt: number) => { const now = lineOf(g, s); return { herd: herd.to(now.herd, dt), front: front.to(now.front, dt) }; };
}

/** In the ring everybody goes round and round, but never far from the herd, and there is no front. */
const among = (g: GameStatus, s: Surroundings) => ({ about: () => lineOf(g, s).herd + 6, front: lineOf(g, s).herd > LOOP - 12 ? undefined : () => lineOf(g, s).front });
const withRunner = (s: Surroundings, g: GameStatus, id: number, side: number, o: { look?: number; behind?: number } = {}) => inLine(STREETS, s, id, { side: side * 1.6, look: 2.5, ...o, ...among(g, s) });

/** Stays where it is, and looks up after somebody who flies. From behind them the others are seen running on. */
function lookUp(s: Surroundings, g: GameStatus, id: number, side: number, behind: boolean): Rig {
  const track = keepUp(STREETS, s, id, 0.4, among(g, s).about), from = track(0), stand = at(STREETS.eye!(from.s + (behind ? -9.5 : 13.5), 0, from.s).s, side * 2.4, behind ? 3.9 : 3.2);
  return {
    move(_t, dt, out) {
      const p = track(dt);
      set(out.eye, stand);
      out.eye.y = Math.max(out.eye.y, 0.7);
      set(out.at, at(p.s + (behind ? 2 : -1), p.u * 0.6, 1.3 + p.up * 0.6));
      out.fov = 60;
    },
  };
}

/** Along with the herd: from behind it over the horns, or in front of everybody, with the first of them at the bottom of the picture and the bulls at the top. */
function withTheHerd(g: GameStatus, s: Surroundings, behind: boolean): Rig {
  const line = followLine(g, s);
  return {
    move(t, dt, out) {
      const { herd, front } = line(dt), long = front - herd;
      if (behind) {
        set(out.eye, at(herd - 13.5, 0.8, 6.2 + long * 0.04 + t * 0.12));
        set(out.at, at(herd + 5 + long * 0.35, 0, 0.4));
        out.fov = 56;
        return;
      }
      set(out.eye, at(front + 8.5, -1.5 + t * 0.2, 4.8 + long * 0.06));
      set(out.at, at(front - 3.5 - long * 0.18, 0, 0.5));
      out.fov = 54;
    },
  };
}

/** All of it in one picture, from the last bull to the first runner. */
const everyoneAndTheHerd = (g: GameStatus, s: Surroundings) => everybody(STREETS, s, () => { const { herd, front } = lineOf(g, s); return { back: herd - 4, front }; }, 4.5);

/** Metres into the ring from its middle, to the right, and up, as seen from the gate. */
const inside = (ahead: number, right: number, up: number): Vec3 => ({ ...inRing(ahead, right), y: up });
/** Where whoever is left runs now, more or less. */
const chase = (g: GameStatus, s: Surroundings) => { const { legs, back } = factsOf(latest(g, s)); return (herdAt(legs, s.time()).s + back) / 2; };

/** On the sand, with the gate in front and the giant above it, when they burst in with the herd behind them. Then it turns after them. */
function throughTheGate(g: GameStatus, s: Surroundings, side: number): Rig {
  const way = new Dolly(chase(g, s), 0.8);
  return {
    move(t, dt, out) {
      const round = way.to(chase(g, s), dt), p = onRoute(round, 0), gate = inside(-15, 0, 5.6 - Math.min(1.8, t * 0.35)), k = ease((round - RING_GATE - 1) / 13);
      set(out.eye, inside(3.5 - t * 0.2, side * (2.2 - t * 0.1), 3));
      out.at.set(mix(gate.x, p.x, k), mix(gate.y, 1.4, k), mix(gate.z, p.z, k));
      out.fov = 66;
    },
  };
}

/** From high up in the seats, across the whole ring. */
function fromTheSeats(g: GameStatus, s: Surroundings, side: number): Rig {
  const way = new Dolly(chase(g, s), 0.9);
  return {
    move(t, dt, out) {
      const round = way.to(chase(g, s), dt);
      const p = onRoute(round, 0), a = 0.95 + t * 0.03, mid = inside(0, 0, 0);
      set(out.eye, inside(Math.cos(a) * 19, side * Math.sin(a) * 19, 8.4));
      out.at.set(mix(mid.x, p.x, 0.45), 1.6, mix(mid.z, p.z, 0.45));
      out.fov = 62;
    },
  };
}

/** From the middle of the sand, turning after them, with the full stands going by behind. */
function fromTheMiddle(g: GameStatus, s: Surroundings): Rig {
  const way = new Dolly(chase(g, s), 0.8);
  return {
    move(t, dt, out) {
      const round = way.to(chase(g, s), dt);
      const p = onRoute(round, 0), q = onRoute(round, -11.5);
      out.eye.set(q.x, 3 + t * 0.05, q.z);
      out.at.set(p.x, 1.4, p.z);
      out.fov = 64;
    },
  };
}

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;
const LAND = OPENS - 3.6;
const place = PLACE_NAMES.station;

export const BULLS_CAMERA: GameCamera = {
  // Over the fence of the Bullring, which they jump behind.
  lowest: 0.5,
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
    const pace = new Dolly(herdAt(legs, s.time()).s, 0.9), lead = new Dolly(factsOf(g).front, 1.4, 60);
    return {
      place, caption: () => 'They are out!', title: () => (s.time() < opens + 2.4 ? { text: 'Run!', note: 'All the way to the Bullring' } : null),
      rig: {
        move(t, dt, out) {
          const from = pace.to(herdAt(legs, s.time()).s, dt);
          // Low enough that the title covers the street and not the people.
          const many = Math.min(1, g.entered / 160), first = Math.min(lead.to(factsOf(latest(g, s)).front, dt) + 7, from + 50);
          set(out.eye, at(Math.max(from + 19 + many * 13, first) + t * 0.5, -1.8, 4.6 + many * 3.4));
          set(out.at, at(Math.max(from + 5 + many * 7, first - 20), 0.3, -0.7 - many * 1.4));
          out.fov = 52;
        },
      },
    };
  },

  wide(g, s) {
    const { s: herd } = herdAt(factsOf(g).legs, s.time()), side = s.random() < 0.5 ? -1 : 1;
    // In front of them it would get to the ring first, and run into the seats.
    const rig = herd > LOOP - 12 ? (s.random() < 0.55 ? fromTheSeats(g, s, side) : fromTheMiddle(g, s)) : herd > RING_GATE - 34 ? throughTheGate(g, s, side) : (s.random() < 0.7 && everyoneAndTheHerd(g, s)) || withTheHerd(g, s, s.random() < 0.4 || lineOf(g, s).front > Math.min(RING_GATE - 60, herd + 34));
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
      // From in front of them, or over their backs at the crowd that has turned round to look.
      const back = new Dolly(0, 0.8), behind = side > 0 || lineOf(g, s).front > FLOWERS + 10;
      return {
        move(t, dt, out) {
          const on = back.to(Math.max(0, herdAt(legs, s.time()).s - FLOWERS), dt);
          set(out.eye, at(FLOWERS + on + (behind ? -11 : 12 - t * 0.1), behind ? 1.2 : -1.9, behind ? 4.6 : 3.4));
          set(out.at, at(FLOWERS + on + (behind ? 4 : 0), 0, 0.8));
          out.fov = 52;
        },
      };
    }
    if (!s.people[id] || !routeAt(s.people[id].x, s.people[id].z, 20, herd)) return null;
    if (herd > RING_GATE - 26 && herd < LOOP - 14) return throughTheGate(g, s, side);
    if (ring && spot.kind !== 'toss') return s.random() < 0.45 ? fromTheSeats(g, s, side) : s.random() < 0.6 ? fromTheMiddle(g, s) : aheadOfLine(STREETS, s, id, { ...among(g, s), far: 8.5, side: side * 1.6, up: 2.6, fov: 58, look: 3 });
    switch (spot.kind) {
      case 'charge': {
        const c = charges.find((o) => o.id === id);
        if (c && s.random() < 0.3) {
          // From the bull's own shoulder.
          const b = bullAt(legs, charges, c.bull, s.time()), along = new Dolly(b.s, 0.5), across = new Level(b.u);
          return {
            move(_t, dt, out) {
              const now = bullAt(legs, factsOf(latest(g, s)).charges, c.bull, s.time()), on = along.to(now.s, dt), u = across.to(now.u, dt);
              set(out.eye, at(on - 7.5, clamp(u * 0.5 + side * 1.3, -2.6, 2.6), 4));
              set(out.at, at(on + 6, u * 0.5, 0.8));
              out.fov = 56;
            },
          };
        }
        return withRunner(s, g, id, side);
      }
      case 'toss': return lookUp(s, g, id, side, s.random() < 0.8);
      // From behind, with the others running on past the lamp.
      case 'lamp': return behindLine(STREETS, s, id, { ...among(g, s), far: 9, side: -Math.sign(STREETS.find(s.people[id], herd)!.u) * 2, up: 3.4 });
      case 'fall': case 'dive': return withRunner(s, g, id, side, { look: 1, behind: 0.6 });
      default: return withRunner(s, g, id, side);
    }
  },
};
