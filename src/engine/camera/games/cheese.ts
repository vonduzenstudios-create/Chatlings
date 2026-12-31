import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import { LET_GO, type CheeseFacts } from '../../games/cheese/cheeseRoll';
import { wheelAt, wheelInWorld } from '../../games/cheese/wheel';
import type { GameStatus } from '../../games/game';
import { HILL, hillAt, onHill, SNAP, SPANS, TRAP } from '../../sim/cheeseHill';
import { sheet } from '../../sim/atlas';
import { aboveGround, type Rig, type Surroundings } from '../rigs';
import type { GameCamera } from './index';

/**
 * How the cheese roll is filmed. All of Cheese Mountain first, then up the run and through its arches to the crowd in the castle
 * gate, face to face with the cheese, and then mostly from further down the hill, so that whoever leads runs at the camera with
 * everybody else behind them. When it is won, the mousetrap goes off.
 *
 * The run is open up to 13 m from its middle. Beyond that stand lamps, the legs of the arches, and the stands.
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

/** Rises over the heads of a crowd that it would otherwise be stuck in, by `most` metres. */
export function overHeads(s: Surroundings, most = 6) {
  let more = 0;
  return (eye: THREE.Vector3, dt: number) => {
    let near = 0;
    for (const p of s.people) if (p.inEvent && p.visible && Math.abs(p.x - eye.x) < 3.4 && Math.abs(p.z - eye.z) < 3.4) near++;
    const goal = Math.min(most, Math.max(0, near - 1) * 0.9);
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
      // Never out among the lamps and the legs of the arches: rather further ahead of them then.
      const p = track(dt), u = Math.max(0.2 - HILL.half, p.u - away), ahead = 2.6 + t * 0.15 + away - (p.u - u);
      set(out.eye, at(p.s + ahead, u, 0));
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

/** Backs away in front of the leaders, out under the banner of the finish, and waits below it. The gate is round the picture when the first runs through. */
function atTheLine(s: Surroundings, ids: number[]): Rig {
  const place = () => Math.max(...ids.map((id) => { const p = s.people[id]; return hillAt(p.x, p.z)?.s ?? 0; }));
  let lead = place();
  return {
    move(t, dt, out) {
      lead += (place() - lead) * softly(dt, 0.5);
      const near = Math.min(HILL.finish - 3, lead);
      const eye = Math.min(HILL.finish + 12.5, lead + 15);
      set(out.eye, at(eye, -3.2 + t * 0.12, 2.2));
      set(out.at, at(near, -0.4, 1.9));
      out.fov = mix(46, 40, Math.min(1, (HILL.finish - 3 - near) / 20));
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

/** From behind, through the lower arch into the bowl, with the mousetrap at the end of it. The way below that arch is too steep to see anybody coming from there. */
function intoTheBowl(gate: number): Rig {
  return {
    move(t, _dt, out) {
      set(out.eye, at(gate - 25 + t * 1.3, -4 + t * 0.3, 8.5 - t * 0.2));
      set(out.at, at(gate + 28, 0, 5));
      out.fov = 50;
    },
  };
}

/** Stands below the upper arch, and lets the whole race come through. */
function through(g: GameStatus, s: Surroundings, gate: number, below: number): Rig {
  const { front, lead } = factsOf(g);
  let look = Math.min(gate, lead);
  return {
    move(t, dt, out) {
      const now = Math.max(...front.map((id) => hillAt(s.people[id].x, s.people[id].z)?.s ?? lead));
      look += (Math.min(gate + below * 0.35, now) - look) * softly(dt, 0.7);
      set(out.eye, at(gate + below - t * 0.5, -7.5 + t * 0.35, 3.2 + t * 0.25));
      set(out.at, at(look, 0.5, 5.5));
      out.fov = 54;
    },
  };
}

/** From high up in front of the mousetrap, with a stand on either side and the way they come down in the middle. */
function bowl(): Rig {
  return {
    move(t, _dt, out) {
      set(out.eye, at(HILL.end - 4.5, -7 + t * 0.6, 12.5 - t * 0.35));
      set(out.at, at(HILL.finish - 20, 0, 1.5));
      out.fov = 58;
    },
  };
}

/** The trap part of the show: from so long after the win, for so long. */
const TRAP_SHOT = { from: 0.75, until: SNAP.after + 2.3 };

const players = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'runner' : 'runners'}`;

/** The mountain's own sheet. */
const M = sheet('cheese');
/** Where the countdown ends. */
const CALLED = at(15, -4, 5.5);

export const cheeseCamera: GameCamera = {
  lift: 'cheese',
  meets: { eye: CALLED, at: at(-3, 0, 1.5), place: HILL.name },

  invites: (seconds) => ({
    // Along the mountain, far enough out for all of it: the bowl with the trap, the arches, the fall, and the castle.
    move(t, _dt, out) {
      const k = ease((t / seconds) * 0.8 + 0.1);
      out.eye.set(M.x(mix(-218, -146, k)), mix(64, 60, k), M.z(-104));
      out.at.set(M.x(mix(-112, -76, k)), mix(25, 38, k), M.z(-224));
      out.fov = 52;
    },
  }),

  arrives: (seconds) => {
    // Up over the terraces, round the front of the castle, and down to its gate, where the cheese is waiting.
    const eye = new THREE.CatmullRomCurve3([M.at(-66, 44, -148), M.at(-46, 62, -178), M.at(-26, 76, -214), CALLED].map((p) => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal');
    return {
      move(t, _dt, out) {
        const k = ease(t / seconds);
        eye.getPoint(k, out.eye);
        out.at.set(M.x(mix(8, 23, k)), mix(78, 74.5, k), M.z(mix(-250, -255, k)));
        out.fov = mix(52, 50, k);
      },
    };
  },

  // From below, with the finish, the arches and the castle behind them.
  winner: (id, s) => {
    const track = follow(s, id, 0.35), rise = overHeads(s, 2.4);
    return {
      move(t, dt, out) {
        const p = track(dt);
        set(out.eye, at(p.s + 5.4, mix(p.u * 0.6 + 2.2, p.u * 0.6 + 0.6, ease(t / 9)), 1 + p.up * 0.35));
        aboveGround(out.eye, 0.6);
        rise(out.eye, t < 0.05 ? 0 : dt);
        set(out.at, at(p.s, p.u + 0.1, 1.75 + p.up));
        out.fov = mix(52, 46, ease(t / 9));
      },
    };
  },

  opening(g, time) {
    const { wonAt } = factsOf(g);
    if (wonAt !== null) return time > wonAt + TRAP_SHOT.from && time < wonAt + TRAP_SHOT.until ? 'trap' : null;
    return g.part === 'race' ? null : g.part;
  },

  part(part, g, s) {
    const { letGo } = factsOf(g), since = s.time() - g.partAt;
    if (part === 'land') return {
      place: HILL.name, caption: () => 'Everybody is up at the castle',
      title: (now) => ({ text: 'First to the bottom wins', note: `${players(now.entered)}, one cheese` }),
      rig: {
        // Up the run from above the finish, through both arches, to everybody in the castle gate.
        move(t, _dt, out) {
          const k = ease((t + since) / (LET_GO - 3.8));
          const eye = mix(HILL.finish - 9, 22, k);
          set(out.eye, at(eye, mix(-2, -5, k), 6 + 3 * Math.sin(k * Math.PI)));
          set(out.at, at(eye - mix(44, 26, k), 0, mix(5, 6.5, k)));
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
    if (part === 'trap') {
      const { wonAt, front } = factsOf(g), bang = wonAt! + SNAP.after + SNAP.down;
      return {
        place: HILL.name, subjects: front.slice(0, 1), caption: (now) => `${s.people[factsOf(now).front[0]].name} is first over the line`,
        rig: {
          // Out of the way of those who are still coming in, and shaken by the bang.
          move(t, _dt, out) {
            const after = s.time() - bang, shake = after > 0 ? 0.32 * Math.exp(-after * 5) : 0;
            set(out.eye, at(HILL.finish + 3.6 + t * 0.35, 9.2, 3.1 + shake * Math.sin(after * 55)));
            set(out.at, at(HILL.end - 4, -1.2, TRAP.hinge * 0.62));
            out.fov = 62;
          },
        },
      };
    }
    let look: THREE.Vector3 | null = null;
    return {
      place: HILL.name, caption: () => 'After that cheese!', title: () => (s.time() < letGo + 1.4 ? { text: 'Go, cheese, go!', note: 'It gets a head start' } : { text: 'After it!', note: 'First to the bottom wins' }),
      rig: {
        // The cheese goes past, and then everybody else comes over the edge.
        move(t, dt, out) {
          const wheel = wheelInWorld(wheelAt(factsOf(g).legs, s.time()));
          set(out.eye, at(15, -7, 3.4));
          const crowd = at(Math.max(-2, (t - 1.8) * 3.2 - 2), 0, 1.9), k = ease((t - 1.5) / 0.9);
          const x = mix(wheel.x, crowd.x, k), y = mix(wheel.y, crowd.y, k), z = mix(wheel.z, crowd.z, k);
          look = look ? look.lerp(new THREE.Vector3(x, y, z), softly(dt, 0.18)) : new THREE.Vector3(x, y, z);
          out.at.copy(look);
          out.fov = 46;
        },
      },
    };
  },

  wide(g, s) {
    const { lead } = factsOf(g), arch = SPANS.find((o) => o.s - lead > 6 && o.s - lead < 32);
    return {
      rig: arch && s.random() < 0.75 ? (arch === SPANS[0] ? through(g, s, arch.s, 21) : intoTheBowl(arch.s)) : lead > HILL.finish - 34 ? bowl() : helicopter(g, s, s.random() < 0.4), seconds: 6 + s.random() * 1.5, place: HILL.name, tagRange: 60,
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
