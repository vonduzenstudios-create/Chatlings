import type { Vec3 } from '../../../shared';
import type { GameStatus } from '../../games/game';
import { FIELD, inWorld, lineup, onField, out, READY, SIDES, type PullFacts, type SideId } from '../../games/pull/field';
import { ARCH, bendAt, CANYON } from '../../canyon/land';
import { aboveGround, focusOf, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart } from './index';
import * as THREE from 'three';

/**
 * How the tug of war is filmed: from the air over the canyon, south of the rope. Nobody is in the way there, both sides are in the picture,
 * and below them is everything that they can fall into. Cameras stay north of the arch, or go through under it.
 */

/** Metres to the east of the middle of the rope, up from where people stand, and to the south. */
const at = (along: number, up: number, across: number): Vec3 => ({ ...inWorld(along, across), y: FIELD.y + up });
/** The same, but measured from the river, which winds. */
const river = (along: number, up: number, across: number): Vec3 => { const p = at(along, up, across); return { ...p, x: p.x + bendAt(p.z) }; };
const set = (v: THREE.Vector3, p: Vec3) => v.set(p.x, p.y, p.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const factsOf = (g: GameStatus) => g.facts as PullFacts;
const planOf = (g: GameStatus) => lineup(factsOf(g).most);
const count = (n: number) => n.toLocaleString('en');
/** From the edge down to the river. */
const DEPTH = CANYON.top;
/** Where the arch begins, seen from the rope. */
const UNDER = ARCH.z - CANYON.z - ARCH.half - 3;

/** The picture is this much wider than high. */
const SHAPE = 1.42;
/** Metres from the middle to the last of a side, with some room behind. */
const reach = (g: GameStatus) => { const { front, deep } = planOf(g); return front + deep + 3.5; };
/** How far back the camera has to be for both sides to fit in the picture. Never as far as the arch. */
const farOff = (g: GameStatus) => Math.min(UNDER, (reach(g) * 2) / 1.25);
/** The lens for that, from so many metres away. */
const lens = (g: GameStatus, d: number) => Math.min(58, (Math.atan(reach(g) / SHAPE / d) * 360) / Math.PI);

/** Both sides, all of the rope, and the drop between them. */
function broadside(g: GameStatus, drift: number, up = 0.24): Rig {
  const d = farOff(g), rope = follow(g);
  return {
    move(t, dt, o) {
      const x = rope(dt) * 0.5 + drift * (t - 4);
      set(o.eye, at(x, 1.5 + d * up, d * Math.sqrt(1 - up * up)));
      set(o.at, at(x * 0.6, -d * 0.09, 0));
      o.fov = lens(g, d);
    },
  };
}

/** Where the flag is, followed softly. The facts are the same object only as long as the page has no news, so they are read afresh. */
function follow(g: GameStatus) {
  let x = factsOf(g).rope.along;
  return (dt: number) => (x += (factsOf(g).rope.along - x) * softly(dt, 0.8));
}

/** From behind and above one side, down the length of the rope and across to the other. */
function endOn(g: GameStatus, side: SideId): Rig {
  const { front, deep, lanes } = planOf(g), back = front + deep;
  return {
    move(t, _dt, o) {
      const k = ease(t / 7);
      set(o.eye, at(out(side) * (back + 5 + lanes * 0.45 - t * 0.35), 4 + lanes * 0.55 + k * 1.5, 6 + lanes * 0.2 - t * 0.1));
      set(o.at, at(-out(side) * front * 0.4, -4 - k * 3, 0));
      o.fov = 50;
    },
  };
}

/** From high up, straight down past both edges to the river. */
function fromAbove(g: GameStatus): Rig {
  const d = farOff(g);
  return {
    move(t, _dt, o) {
      set(o.eye, at(0, d * (0.86 - t * 0.012), d * 0.42));
      set(o.at, at(0, -14, -1));
      o.fov = 48;
    },
  };
}

/** From down at the river: the two of them against the sky, with the rope in between. */
function fromTheRiver(g: GameStatus, side: number): Rig {
  const rope = follow(g);
  return {
    move(t, dt, o) {
      set(o.eye, at(side * (5 - t * 0.5), mix(-50, -46, ease(t / 7)), 27 - t * 0.5));
      set(o.at, at(rope(dt) * 0.6, -4, 0));
      o.fov = 50;
    },
  };
}

/** Along the canyon from the north, with the arch behind the rope. */
function towardsTheArch(g: GameStatus, side: number): Rig {
  const d = farOff(g);
  return {
    move(t, _dt, o) {
      set(o.eye, at(side * (7 - t * 0.7), 5 + d * 0.16 - t * 0.15, -d * 0.92));
      set(o.at, at(0, -3 - d * 0.05, 6));
      o.fov = lens(g, d * 0.92);
    },
  };
}

/** The whole country, with two crowds in it no larger than ants. */
function fromAfar(side: number): Rig {
  return {
    move(t, _dt, o) {
      set(o.eye, at(side * (74 - t * 2), 40 - t * 0.6, 70 - t * 1.2));
      set(o.at, at(side * 2, -15, 0));
      o.fov = 48;
    },
  };
}

/** Along the faces of a side that has won. */
function proud(g: GameStatus, side: SideId): Rig {
  const { front } = planOf(g), way = out(side);
  return {
    move(t, _dt, o) {
      set(o.eye, at(way * (front - 8.5), 1.2 + t * 0.35, 8 - t * 0.9));
      set(o.at, at(way * (front + 3), 0.6, 0));
      o.fov = 50;
    },
  };
}

const curve = (...points: Vec3[]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal');

/** The invitation: in from the sea, up the river between the red walls, under the arch, and up to the two edges. */
function upTheRiver(seconds: number): Rig {
  const eye = curve(river(4, -46, 268), river(0, -50, 205), river(0, -47, 150), river(0, -40, 96), at(0, -31, 54), at(1, -12, 41), at(4, 10, 37));
  const aim = curve(river(0, -44, 200), river(0, -44, 140), river(0, -36, 90), at(0, -24, 40), at(0, -8, 0), at(0, -3, 0), at(0, -5, 0));
  return fly(eye, aim, seconds, 58, 50);
}

/** The countdown: over the table land and the buses with all of the canyon in the picture, and down to where people are waiting. */
function overTheEdge(seconds: number): Rig {
  const eye = curve(at(96, 46, 104), at(66, 32, 72), at(30, 17, 44), at(3, 7, 34)), aim = curve(at(14, -6, 10), at(4, -10, 0), at(0, -10, 0), at(0, -4, 0));
  return fly(eye, aim, seconds, 54, 48);
}

function fly(eye: THREE.Curve<THREE.Vector3>, aim: THREE.Curve<THREE.Vector3>, seconds: number, from: number, to: number): Rig {
  return {
    move(t, _dt, o) {
      const k = Math.min(1, t / seconds), e = 0.35 * k + 0.65 * ease(k);
      eye.getPoint(e, o.eye);
      aim.getPoint(e, o.at);
      o.fov = mix(from, to, e);
    },
  };
}

/** Looks at somebody from a place measured from where they are: metres towards the canyon and to the south, and up from where people stand. */
function from(s: Surroundings, id: number, o: { gap: number; up: number; south: number; fov: number; push?: number; look?: number }): Rig {
  const goal = new THREE.Vector3(), focus = focusOf(s, [id], new THREE.Vector3()), way = onField(s.people[id].x, s.people[id].z).along < 0 ? 1 : -1;
  return {
    move(t, dt, out_) {
      focusOf(s, [id], goal);
      // Over the edge they are fast.
      focus.lerp(goal, focus.distanceTo(goal) > 30 ? 1 : softly(dt, goal.y < FIELD.y - 3 ? 0.12 : 0.35));
      const k = 1 - (o.push ?? 0.12) * ease(t / 7);
      out_.eye.set(focus.x + way * o.gap * k, FIELD.y + o.up, focus.z + o.south * k);
      aboveGround(out_.eye, 0.6);
      out_.at.set(focus.x, focus.y + (o.look ?? -0.35), focus.z);
      out_.fov = o.fov;
    },
  };
}

/** Stays with somebody all the way down, a little below them, and is there when they land. */
function downWith(s: Surroundings, id: number): Rig {
  const goal = new THREE.Vector3(), focus = focusOf(s, [id], new THREE.Vector3()), way = onField(s.people[id].x, s.people[id].z).along < 0 ? 1 : -1;
  let y = focus.y;
  return {
    move(_t, dt, o) {
      focusOf(s, [id], goal);
      focus.lerp(goal, focus.distanceTo(goal) > 30 ? 1 : softly(dt, 0.05));
      y += (goal.y - y) * softly(dt, 0.16);
      o.eye.set(focus.x + way * 3.4, Math.max(y + 0.9, 1.7), focus.z + 5.2);
      aboveGround(o.eye, 0.9);
      o.at.set(focus.x, focus.y - 0.3, focus.z);
      o.fov = 52;
    },
  };
}

const closeTo = ({ rope, need }: PullFacts) => {
  const far = need - Math.abs(rope.along), side = SIDES[rope.along > 0 ? 0 : 1].name;
  return Math.abs(rope.along) < 0.5 ? 'Neither side gives an inch' : far < 0.6 ? `${side} has its toes over the edge` : `${side} is ${far.toFixed(1)} metres from the edge`;
};

export const PULL_CAMERA: GameCamera = {
  meets: { eye: at(3, 7, 34), at: at(0, -4, 0), place: FIELD.name },

  invites: upTheRiver,
  arrives: overTheEdge,

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    const { round } = factsOf(g);
    if (g.part === 'line-up') return round === 1 ? 'line-up 1' : null;
    if (g.part === 'ready' || g.part === 'drag') return `${g.part} ${round}`;
    return g.part === 'fallen' && time - g.partAt < 5 ? `fallen ${round}` : null;
  },

  part(name, g, s): GamePart {
    const [part] = name.split(' '), own = { place: FIELD.name }, facts = factsOf(g), plan = planOf(g), { front, deep } = plan;
    switch (part) {
      // Low over the heads of one side, out over the canyon, and round until everybody is in the picture.
      case 'line-up': {
        const d = farOff(g);
        return {
          ...own, caption: () => 'Two sides, one rope', title: (now) => ({ text: `${count(factsOf(now).sides[0])} against ${count(factsOf(now).sides[1])}`, note: `Best of three, and ${Math.round(DEPTH)} metres down for the losers` }),
          rig: {
            move(t, _dt, o) {
              const k = ease(t / 7.5);
              set(o.eye, at(mix(-(front + deep + 7), 0, k), mix(4.5 + d * 0.12, 1.5 + d * 0.3, k), mix(5, d * 0.95, k)));
              set(o.at, at(mix(front * 0.4, 0, k), -d * 0.12 * k, 0));
              o.fov = mix(52, lens(g, d), k);
            },
          },
        };
      }
      // Beside the flag, in the air over the canyon, with the front row of either side to the left and right and nothing in between.
      case 'ready': return {
        ...own, caption: () => 'They are taking the strain', title: (now) => ({ text: `${Math.min(3, Math.max(1, Math.ceil(now.partAt + READY - s.time())))}`, note: facts.round === 1 ? 'Take the strain' : facts.wins[0] === facts.wins[1] ? 'Whoever wins this one wins' : `Round ${facts.round}` }),
        rig: {
          move(t, _dt, o) {
            const k = ease(t / 2.8), back = front * 1.05 + 2;
            // Down to the river first, so that nobody forgets what is under that rope.
            set(o.eye, at(0, mix(9, 3.2, k), back + mix(3, 0, k)));
            set(o.at, at(0, mix(-10, -2.6, k), 0));
            o.fov = 56;
          },
        },
      };
      // From the air over the canyon at those who are coming, and then after them as they go.
      case 'drag': {
        const { loser } = facts.drag!, way = out(loser), far = 1 + plan.lanes * 0.13;
        return {
          ...own, caption: () => `${SIDES[loser].name} is going over the edge`, title: () => ({ text: 'Over the edge!', note: facts.wins[1 - loser] ? `This one costs ${SIDES[loser].name} everybody` : `This one costs ${SIDES[loser].name} the front rows` }),
          rig: {
            move(t, _dt, o) {
              const k = ease((t - 1.1) / 2.6);
              set(o.eye, at(-way * (FIELD.half * 0.3 + far * 1.6 + t * 0.3), 2.4 + far * mix(1.2, 3.4, k), 4.4 * far));
              set(o.at, at(way * FIELD.half * mix(1, 0.62, k), mix(0.2, -15, k), 0));
              o.fov = 58;
            },
          },
        };
      }
      default: {
        const { loser } = facts.drag!, winner = (1 - loser) as SideId, way = out(loser);
        return {
          ...own, caption: () => `${SIDES[winner].name} wins round ${facts.round}`, title: (now) => ({ text: `${SIDES[winner].name} wins round ${facts.round}`, note: `${SIDES[0].name} ${factsOf(now).wins[0]}, ${SIDES[1].name} ${factsOf(now).wins[1]}` }),
          rig: {
            move(t, _dt, o) {
              // From the river, up at those who are still coming, and down again with the last of them.
              const k = ease((t - 0.2) / 2.2), wide = Math.min(15, plan.wide);
              set(o.eye, at(-way * 5, 5 - DEPTH, wide + 7 - t * 0.3));
              set(o.at, at(way * mix(FIELD.half, 6, k), mix(-DEPTH * 0.35, 1.5 - DEPTH, k), 0));
              o.fov = 60;
            },
          },
        };
      }
    }
  },

  wide(g, s) {
    const luck = s.random(), side: SideId = s.random() < 0.5 ? 0 : 1, { drag } = factsOf(g);
    return {
      rig: g.part === 'fallen' && drag && luck < 0.6 ? proud(g, (1 - drag.loser) as SideId)
        : luck < 0.34 ? broadside(g, side ? 0.5 : -0.5) : luck < 0.46 ? endOn(g, side) : luck < 0.58 ? fromAbove(g) : luck < 0.72 ? fromTheRiver(g, out(side)) : luck < 0.87 ? towardsTheArch(g, out(side)) : fromAfar(out(side)),
      seconds: 6 + s.random() * 1.5, place: FIELD.name, tagRange: 45,
      caption: (now) => (now.part === 'pull' ? closeTo(factsOf(now)) : now.part === 'line-up' ? `Everybody back to the rope for round ${factsOf(now).round}` : 'There is nobody left at that end of the rope'),
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects;
    // In a small round there is nobody in front, so the camera can come down.
    const crowded = planOf(g).lanes > 1;
    switch (spot.kind) {
      case 'edge': case 'front': return from(s, id, { gap: 5.2, up: 2.4, south: 2.2, fov: 42, look: -0.7 });
      case 'brink': return from(s, id, { gap: 4.6, up: 2.8, south: 2.6, fov: 46, look: -0.6 });
      // From above, so that everything they are hanging over is in the picture.
      case 'hanging': return from(s, id, { gap: 3.2, up: 3.4, south: 3.4, fov: 50, look: -0.8, push: 0.2 });
      case 'fallen': return downWith(s, id);
      case 'last': return from(s, id, { gap: -4.2, up: 2.8, south: 3.4, fov: 46, look: -0.5 });
      case 'topple': return from(s, id, { gap: 2.4, up: crowded ? 4.6 : 2.4, south: (crowded ? 6 : 5.4), fov: 44, look: -0.9 });
      default: return from(s, id, { gap: 3.1, up: crowded ? 3.1 : 1.8, south: (crowded ? 2.7 : 3.4), fov: 38, look: -0.4 });
    }
  },
};
