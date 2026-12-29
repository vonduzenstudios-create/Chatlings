import * as THREE from 'three';
import { CRACKS_FOR, ICE_TOP, iceField, type IceFacts } from '../../games/ice/field';
import { DIVE_Y, PLACE } from '../../games/ice/ice';
import type { GameSpot, GameStatus } from '../../games/game';
import { CROWN, onWay, round as onRound } from '../../sim/crown';
import { duelRig } from '../arenaShots';
import { bestAngle, glide, orbit, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart, GameWide } from '.';

/** How thin ice is filmed: cracks racing out over the lake, everybody running after them, and then whoever is about to fall in. */

const OPENING = new Set(['crack', 'run', 'shelf', 'bolt']);
const factsOf = (g: GameStatus) => g.facts as IceFacts;
const fieldOf = (g: GameStatus) => { const { seed, players } = factsOf(g); return iceField(seed, players); };
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`;

export const ICE_CAMERA: GameCamera = {
  // In from over the gate, with the palace behind the ones who wait.
  meets: { eye: onWay(25, -7, 6.5), at: onWay(-9, 1, 5.5), place: PLACE },
  lift: 'crown',
  // Up over the station and the gate, until the whole lake lies there with the palace at the end of it.
  invites: (seconds) => glide({ eye: onWay(131, -4, 26), at: onWay(60, 0, 12) }, { eye: onWay(92, 0, 36), at: onWay(-14, 0, 8) }, 52, seconds + 1),

  opening: (g) => (g.stage === 'playing' && OPENING.has(g.part) ? g.part : null),

  part(part, g): GamePart {
    const { r, hole } = fieldOf(g), { x, z } = CROWN, own = { place: PLACE };
    switch (part) {
      // From among them, up and back over the cracks as they run out from under their feet.
      case 'crack': return {
        ...own, caption: () => 'The ice is cracking', title: () => ({ text: 'Thin ice', note: 'The lake is breaking up' }),
        rig: glide({ eye: onWay(9, 6, 3), at: onWay(0, 0, 0.8) }, { eye: onWay(Math.min(58, hole * 0.95 + 7), 10, 9 + r * 0.45), at: onWay(-r * 0.12, 0, 0) }, 50, CRACKS_FOR + 1.6),
      };
      // Low over the ice with the waterfall behind them, as they come running at the camera.
      case 'run': return {
        ...own, caption: (n) => `${people(n.entered)} are spreading out over the ice`, title: (n) => ({ text: `${people(n.entered)}, one frozen lake`, note: 'The last one dry wins' }),
        rig: glide({ eye: onRound(CROWN.falls + Math.PI + 0.12, r * 0.55 + 7, 2.2), at: onRound(CROWN.falls, 4, 2.4) }, { eye: onRound(CROWN.falls + Math.PI - 0.12, Math.min(60, hole + 6), 5 + r * 0.24), at: onRound(CROWN.falls, r * 0.3, 1.5) }, 50, 8 + r / 14),
      };
      // Along the edge of the hole, with the palace over the end of it.
      case 'shelf': return {
        ...own, caption: () => 'The way back has gone', title: () => ({ text: 'No way back', note: 'The ice round them is breaking up' }),
        rig: glide({ eye: onRound(CROWN.palace + 1.15, hole + 2.5, 3.4), at: onRound(CROWN.palace + 0.5, hole - 2, 1.5) }, { eye: onRound(CROWN.palace + 1.05, hole + 3, 5.4), at: onRound(CROWN.palace + 0.45, hole - 3, 2) }, 52, 4),
      };
      default: return { ...own, caption: () => 'The ice is splitting in two', title: () => ({ text: 'The ice is splitting', note: `${g.left.toLocaleString('en')} are still on it` }), rig: along(factsOf(g).bolt, x, z, r) };
    }
  },

  wide(g, s): GameWide {
    const { hold } = factsOf(g), luck = s.random(), above = luck < 0.22, sight = luck > 0.55;
    const start = s.random() * Math.PI * 2, turn = (s.random() < 0.5 ? -1 : 1) * 0.05, reach = Math.max(7, hold.r);
    // Now and then across from the palace, the waterfall or the gate, with all of it in the picture.
    const behind = [CROWN.palace, CROWN.palace, CROWN.falls, CROWN.gate][Math.floor(s.random() * 4)] + (s.random() - 0.5) * 0.5;
    return {
      seconds: 6 + s.random() * 2, place: PLACE, tagRange: 110,
      caption: (now) => `${now.left.toLocaleString('en')} of ${now.entered.toLocaleString('en')} are still dry`,
      rig: {
        move(t, _dt, out) {
          if (sight) {
            const a = behind + Math.PI + turn * 0.8 * (t - 3), away = reach * 1.1 + 9;
            out.eye.set(hold.x + Math.sin(a) * away, ICE_TOP + reach * 0.24 + 4.6 + t * 0.12, hold.z + Math.cos(a) * away);
            out.at.set(hold.x + Math.sin(behind) * 12, ICE_TOP + 4.5, hold.z + Math.cos(behind) * 12);
            out.fov = 52;
            return;
          }
          const a = start + turn * t, away = above ? reach * 0.5 : reach * 1.15 + 8;
          out.eye.set(hold.x + Math.sin(a) * away, ICE_TOP + (above ? reach * 1.9 + 8 : reach * 0.6 + 5) - t * 0.2, hold.z + Math.cos(a) * away);
          out.at.set(hold.x, ICE_TOP, hold.z);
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

  // On one little floe in the middle of it all, and then back over the water until the palace stands behind them.
  winner(id, s) {
    const p = s.people[id], dx = Math.sin(CROWN.gate), dz = Math.cos(CROWN.gate);
    return {
      move(t, _dt, out) {
        const k = Math.min(1, t / 7) ** 1.4, away = 5 + 6.5 * k;
        out.eye.set(p.x + dx * away, ICE_TOP + 1.2 + 0.9 * k, p.z + dz * away);
        out.at.set(p.x, ICE_TOP + 0.5 + 0.5 * k, p.z); // Above the title.
        out.fov = 42;
      },
    };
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
      out.eye.set(b.x0 - dx * back - dz * 3, ICE_TOP + 5.5 + long * 0.26 - t * 0.3, b.z0 - dz * back + dx * 3);
      out.at.copy(at.set(b.x0 + dx * long * 0.42, ICE_TOP, b.z0 + dz * long * 0.42));
      out.fov = 48;
    },
  };
}
