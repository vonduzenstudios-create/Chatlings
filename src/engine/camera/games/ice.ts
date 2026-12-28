import * as THREE from 'three';
import { FREEZES_FOR, ICE_TOP, iceField, type IceFacts } from '../../games/ice/field';
import { DIVE_Y, PLACE } from '../../games/ice/ice';
import type { GameSpot, GameStatus } from '../../games/game';
import { duelRig } from '../arenaShots';
import { bestAngle, glide, orbit, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart, GameWide } from '.';

/** How thin ice is filmed: the frost racing out to sea, everybody running after it, and then whoever is about to fall in. */

const OPENING = new Set(['freeze', 'run', 'shelf', 'bolt']);
const V = (x: number, y: number, z: number) => ({ x, y, z });
const factsOf = (g: GameStatus) => g.facts as IceFacts;
const fieldOf = (g: GameStatus) => { const { seed, players } = factsOf(g); return iceField(seed, players); };
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`;

export const ICE_CAMERA: GameCamera = {
  meets: { eye: V(3, 4.2, 65), at: V(-1, 0.9, 50), place: 'The beach' },

  opening: (g) => (g.stage === 'playing' && OPENING.has(g.part) ? g.part : null),

  part(part, g): GamePart {
    const { x, z, r } = fieldOf(g), own = { place: PLACE };
    switch (part) {
      // From the waterline, out to sea behind the frost. The beams that bring the last few come down behind the camera.
      case 'freeze': return {
        ...own, caption: () => 'The bay is freezing over', title: () => ({ text: 'Thin ice', note: 'The bay is freezing over' }),
        rig: glide({ eye: V(3, 2.4, 51.5), at: V(1, 0, 60) }, { eye: V(x * 0.5 + 3, 9 + r * 0.42, 54), at: V(x, 0, z - r * 0.1) }, 52, FREEZES_FOR + 1.6),
      };
      // Low over the ice, backing away from everybody who comes running.
      case 'run': return {
        ...own, caption: (n) => `${people(n.entered)} are running out onto the ice`, title: (n) => ({ text: `${people(n.entered)}, one frozen bay`, note: 'The last one dry wins' }),
        rig: glide({ eye: V(x * 0.3 + 2, 1.9, 64), at: V(x * 0.2, 0.9, 50) }, { eye: V(x + r * 0.35, 5 + r * 0.42, z + r * 1.02 + 5), at: V(x, 0, z - r * 0.35) }, 48, 8 + r / 14),
      };
      case 'shelf': return {
        ...own, caption: () => 'The way back to the beach has gone', title: () => ({ text: 'No way back', note: 'The ice to the beach is breaking up' }),
        rig: glide({ eye: V(x + r + 9, 4 + r * 0.12, 62), at: V(x + r * 0.25, 0, 58) }, { eye: V(x + r + 6, 6.5 + r * 0.16, 65), at: V(x + r * 0.1, 0, 59) }, 46, 4),
      };
      default: return { ...own, caption: () => 'The ice is splitting in two', title: () => ({ text: 'The ice is splitting', note: `${g.left.toLocaleString('en')} are still on it` }), rig: along(factsOf(g).bolt, x, z, r) };
    }
  },

  wide(g, s): GameWide {
    const { hold } = factsOf(g), above = s.random() < 0.35;
    const start = s.random() * Math.PI * 2, turn = (s.random() < 0.5 ? -1 : 1) * 0.05, reach = Math.max(7, hold.r);
    return {
      seconds: 6 + s.random() * 2, place: PLACE, tagRange: 110,
      caption: (now) => `${now.left.toLocaleString('en')} of ${now.entered.toLocaleString('en')} are still dry`,
      rig: {
        move(t, _dt, out) {
          const a = start + turn * t, away = above ? reach * 0.5 : reach * 1.15 + 8;
          out.eye.set(hold.x + Math.sin(a) * away, (above ? reach * 1.9 + 8 : reach * 0.6 + 5) - t * 0.2, hold.z + Math.cos(a) * away);
          out.at.set(hold.x, 0, hold.z);
          out.fov = 44;
        },
      },
    };
  },

  spot(spot, _g, s) {
    const [first] = spot.subjects;
    switch (spot.kind) {
      case 'last-two': return dry(duelRig(s, spot.subjects, true)!);
      // From the ice, looking down at whoever hangs on to it.
      case 'cling': case 'back': return round(s, [first], 4.4, 1.7, 0.15, 2);
      case 'splash': return above(s, first, round(s, [first], 6, 2.6, 0.15));
      case 'crowd': return round(s, [first], 7.5, 2.4 + s.random() * 2, 0.15);
      case 'alone': case 'leap': case 'slip': return round(s, [first], 5.6, 0.7 + s.random() * 1.6, 0.15);
      case 'bowled': return round(s, spot.subjects, 5.6, 1.8, 0.1);
      default: return null;
    }
  },
};

/** Circles them slowly. In a crowd it goes up, so that nobody's head is in the way. `face` is how much it matters to see theirs. */
function round(s: Surroundings, ids: GameSpot['subjects'], radius: number, low: number, push: number, face = 0.8): Rig {
  const p = s.people[ids[0]], near = s.people.filter((o) => o.visible && o.y > ICE_TOP - 0.5 && Math.hypot(o.x - p.x, o.z - p.z) < radius + 1).length;
  const height = low + Math.min(4, Math.max(0, near - 5) * 0.4);
  const turn = (s.random() < 0.5 ? -1 : 1) * 0.07;
  const angle = bestAngle(s, ids, radius, height, { turn, seconds: 8, push, face }) ?? s.random() * Math.PI * 2;
  return dry(orbit(s, ids, { angle, radius, height, turn, fov: 42, push, seconds: 8 }));
}

/** Stays where it is once they swim off under the ice, because there is nothing to see of them there. */
function above(s: Surroundings, id: number, rig: Rig): Rig {
  let gone = false;
  return {
    move(t, dt, out) {
      if (!gone) rig.move(t, dt, out);
      gone ||= t > 1.5 && s.people[id].y < DIVE_Y + 0.4;
    },
  };
}

/** Keeps the camera itself out of the water, whoever it follows down there. */
function dry(rig: Rig): Rig {
  return {
    move(t, dt, out) {
      rig.move(t, dt, out);
      out.eye.y = Math.max(out.eye.y, ICE_TOP + 0.75);
      out.at.y = Math.max(out.at.y, ICE_TOP - 0.1);
    },
  };
}

/** From behind the end where the bolt starts, so that it shoots away from the camera. */
function along(bolt: IceFacts['bolt'], x: number, z: number, r: number): Rig {
  const b = bolt ?? { x0: x, z0: z - r, x1: x, z1: z + r }, long = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) || 1;
  const dx = (b.x1 - b.x0) / long, dz = (b.z1 - b.z0) / long, at = new THREE.Vector3();
  return {
    move(t, _dt, out) {
      const back = 5 + long * 0.1 - t * 0.9;
      out.eye.set(b.x0 - dx * back - dz * 3, 5.5 + long * 0.26 - t * 0.3, b.z0 - dz * back + dx * 3);
      out.at.copy(at.set(b.x0 + dx * long * 0.42, 0, b.z0 + dz * long * 0.42));
      out.fov = 48;
    },
  };
}
