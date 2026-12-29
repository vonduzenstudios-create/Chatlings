import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import { LET_GO, type CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { HILL, hillAt, onHill } from '../../sim/cheeseHill';
import { aboveGround, type Rig, type Surroundings } from '../rigs';
import type { GameCamera } from './index';

/**
 * How the cheese roll is filmed. Up the hill from the finish to the crowd on the summit, face to face with the cheese,
 * and then mostly from further down the hill, so that whoever leads runs at the camera with everybody else behind them.
 */

const at = (s: number, u: number, up: number): Vec3 => { const p = onHill(s, u); return { x: p.x, y: p.y + up, z: p.z }; };
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as CheeseFacts;

/** Somebody's place on the hill, followed softly. */
function follow(s: Surroundings, id: number, seconds: number) {
  const now = () => { const p = s.people[id], h = hillAt(p.x, p.z); return h ? { s: h.s, u: h.u, up: Math.max(0, p.y - h.y) } : null; };
  const place = now() ?? { s: 0, u: 0, up: 0 };
  return (dt: number) => {
    const next = now();
    if (next) {
      const k = Math.abs(next.s - place.s) > 15 ? 1 : softly(dt, seconds);
      place.s += (next.s - place.s) * k;
      place.u += (next.u - place.u) * k;
      place.up += (next.up - place.up) * softly(dt, 0.15);
    }
    return place;
  };
}

/** Rises over the heads of a crowd that it would otherwise be stuck in. */
export function overHeads(s: Surroundings) {
  let more = 0;
  return (eye: THREE.Vector3, dt: number) => {
    let near = 0;
    for (const p of s.people) if (p.inEvent && p.visible && Math.abs(p.x - eye.x) < 3.4 && Math.abs(p.z - eye.z) < 3.4) near++;
    const goal = Math.min(6, Math.max(0, near - 1) * 0.9);
    more += (goal - more) * (dt ? softly(dt, goal > more ? 0.35 : 1.2) : 1);
    eye.y += more;
  };
}

/** Runs down the hill in front of somebody, looking back up at them and at whatever comes after them. */
function inFront(s: Surroundings, id: number, o: { ahead: number; side: number; up: number; fov: number; look?: number }): Rig {
  const track = follow(s, id, 0.3), rise = overHeads(s);
  return {
    move(t, dt, out) {
      const p = track(dt);
      // The camera stops just past the line, so that they come over it.
      const eye = Math.min(p.s + o.ahead, Math.max(HILL.finish + 8, p.s + 3.5));
      set(out.eye, at(eye, p.u * 0.8 + o.side * (1 + t * 0.03), o.up));
      aboveGround(out.eye, 0.5);
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s - (o.look ?? 1), p.u * 0.9, 1.2 + p.up * 0.6));
      out.fov = o.fov;
    },
  };
}

/** Alongside somebody, from the open side of the hill, with the mountain behind them. */
function beside(s: Surroundings, id: number, away: number, up: number, fov: number): Rig {
  const track = follow(s, id, 0.28), rise = overHeads(s);
  return {
    move(t, dt, out) {
      const p = track(dt);
      set(out.eye, at(p.s + 2.6 + t * 0.15, p.u - away, 0));
      out.eye.y = Math.max(out.eye.y, at(p.s, p.u, 0).y) + up;
      rise(out.eye, t < 0.05 ? 0 : dt);
      set(out.at, at(p.s + 0.3, p.u, 0.8 + p.up * 0.7));
      out.fov = fov;
    },
  };
}

/** Backs away down the hill in front of the loose cheese, with everybody it is after in between. */
function fromTheCheese(g: GameStatus, s: Surroundings, side: number): Rig {
  const { legs } = factsOf(g), first = wheelAt(legs, s.time());
  let down = first.s, across = first.u;
  return {
    move(t, dt, out) {
      const w = wheelAt(legs, s.time());
      down += (w.s - down) * softly(dt, 0.35);
      across += (w.u - across) * softly(dt, 0.6);
      const eye = Math.min(HILL.end - 3, down + mix(17, 12, ease(t / 5)));
      // Through the middle of the gate and under its sign, not through a tower.
      const gate = ease((eye - (HILL.finish - 24)) / 16);
      set(out.eye, at(eye, mix(across * 0.7 + side * 3.4, side * 1.5, gate), mix(4.2, 2.5, gate)));
      aboveGround(out.eye, 1);
      set(out.at, at(down + 1.5, across, 1 + w.air * 0.5));
      out.fov = 44;
    },
  };
}

/** Waits below the finish with a long lens, and widens as they come closer. The gate is round the picture when the first runs through. */
function atTheLine(s: Surroundings, ids: number[]): Rig {
  const place = () => Math.max(...ids.map((id) => { const p = s.people[id]; return hillAt(p.x, p.z)?.s ?? 0; }));
  let lead = place();
  return {
    move(t, dt, out) {
      lead += (place() - lead) * softly(dt, 0.5);
      const near = Math.min(HILL.finish - 3, lead);
      set(out.eye, at(HILL.finish + 12.5, -3.5 + t * 0.12, 3.4));
      set(out.at, at(near, -0.6, 1.1));
      out.fov = mix(44, 25, Math.min(1, (HILL.finish - 3 - near) / 28));
    },
  };
}

/** The front of the race and the hill behind it, or from behind, with the valley ahead. */
function helicopter(g: GameStatus, s: Surroundings, behind: boolean): Rig {
  let lead = factsOf(g).lead, front = factsOf(g).front;
  const place = () => {
    const spots = front.map((id) => hillAt(s.people[id].x, s.people[id].z)?.s ?? lead);
    return Math.max(...spots);
  };
  lead = place();
  return {
    move(t, dt, out) {
      lead += (Math.min(place(), HILL.finish) - lead) * softly(dt, 0.8);
      if (behind) {
        set(out.eye, at(Math.max(-24, lead - 24), -5 + t * 0.4, 11));
        set(out.at, at(lead + 9, 0, 0));
        out.fov = 52;
      } else {
        set(out.eye, at(Math.min(HILL.end - 4, lead + 19), -9 + t * 0.7, 6.5));
        set(out.at, at(lead - 9, 1, 0.5));
        out.fov = 50;
      }
    },
  };
}

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;

export const cheeseCamera: GameCamera = {
  meets: { eye: at(15, -4, 5.5), at: at(-3, 0, 1.5), place: HILL.name },

  opening: ({ part }) => (part === 'race' ? null : part),

  part(part, g, s) {
    const { letGo } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place: HILL.name, caption: () => 'Everybody up to the summit',
      title: (now) => ({ text: 'First to the bottom wins', note: `${players(now.entered)}, one cheese` }),
      rig: {
        // Up the hill from the finish, over the ledges, to the people coming down from the sky.
        move(t, _dt, out) {
          const k = ease((t + since) / (LET_GO - 3.8));
          const eye = mix(HILL.finish + 22, 24, k);
          set(out.eye, at(eye, mix(-3, -6, k), mix(7, 8, k) + 7 * Math.sin(k * Math.PI)));
          set(out.at, at(eye - mix(40, 26, k), 0, mix(2, 4, k)));
          out.fov = 56;
        },
      },
    };
    if (part === 'ready') return {
      place: HILL.name, caption: () => 'The cheese is ready to go',
      title: () => ({ text: `${Math.min(3, Math.max(1, Math.ceil(letGo - s.time())))}`, note: 'Catch the cheese' }),
      rig: {
        move(t, _dt, out) {
          const k = ease(t / 4);
          set(out.eye, at(mix(9, 6.8, k), mix(3.4, 1.8, k), mix(1.5, 1.1, k)));
          set(out.at, at(0, 0, 1.5));
          out.fov = mix(46, 40, k);
        },
      },
    };
    let look: THREE.Vector3 | null = null;
    return {
      place: HILL.name, caption: () => 'After that cheese!', title: () => (s.time() < letGo + 1.4 ? { text: 'Go, cheese, go!', note: 'It gets a head start' } : { text: 'After it!', note: 'First to the bottom wins' }),
      rig: {
        // The cheese goes past, and then everybody else comes over the edge.
        move(t, dt, out) {
          const wheel = wheelInWorld(wheelAt(factsOf(g).legs, s.time()));
          set(out.eye, at(17, -7, 2.4));
          const crowd = at(Math.max(-2, (t - 1.8) * 3.2 - 2), 0, 1), k = ease((t - 1.5) / 0.9);
          const x = mix(wheel.x, crowd.x, k), y = mix(wheel.y, crowd.y, k), z = mix(wheel.z, crowd.z, k);
          look = look ? look.lerp(new THREE.Vector3(x, y, z), softly(dt, 0.18)) : new THREE.Vector3(x, y, z);
          out.at.copy(look);
          out.fov = 50;
        },
      },
    };
  },

  wide(g, s) {
    return {
      rig: helicopter(g, s, s.random() < 0.4), seconds: 6 + s.random() * 1.5, place: HILL.name, tagRange: 60,
      caption: (now) => {
        const [first] = factsOf(now).front;
        const { name } = s.people[first], left = Math.round(HILL.finish - factsOf(now).lead);
        return factsOf(now).wonAt !== null ? `${name} is first over the line` : left > 1 ? `${name} is in front, with ${left} metres to go` : `${name} is nearly there`;
      },
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects, side = s.random() < 0.6 ? -1 : 1;
    switch (spot.kind) {
      case 'chased': return fromTheCheese(g, s, side);
      case 'sprint': return atTheLine(s, spot.subjects);
      case 'line': return {
        move(t, _dt, out) {
          set(out.eye, at(HILL.finish + 10 - t * 0.4, -5.5, 2.6));
          set(out.at, at(HILL.finish, 0.5, 1));
          out.fov = 50;
        },
      };
      case 'hit': case 'tumble': return s.random() < 0.65 ? beside(s, id, 7.5, 1.8, 46) : inFront(s, id, { ahead: 7, side: side * 2, up: 1.8, fov: 46 });
      case 'slide': return s.random() < 0.5 ? beside(s, id, 5.5, 1.1, 46) : inFront(s, id, { ahead: 5.5, side: side * 1.2, up: 0.9, fov: 44, look: 0 });
      default: return s.random() < 0.7 ? inFront(s, id, { ahead: 6.2, side: side * 2.2, up: 1.6, fov: 46, look: 2 }) : beside(s, id, 7, 2, 46);
    }
  },
};
