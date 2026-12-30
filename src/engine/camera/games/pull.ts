import type { Vec3 } from '../../../shared';
import type { GameStatus } from '../../games/game';
import { FIELD, inWorld, lineup, onField, out, READY, SIDES, type PullFacts, type SideId } from '../../games/pull/field';
import { CHASM, depthOf, LOW, PIT } from '../../sim/titansPit';
import { aboveGround, focusOf, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart } from './index';
import * as THREE from 'three';

/**
 * How the tug of war is filmed. The best place to be is in the air over the pit: nobody is in the way there, and both sides look at it.
 * Whoever is about to go over the edge comes straight at the camera.
 */

const at = (along: number, up: number, across: number): Vec3 => ({ ...inWorld(along, across), y: up });
const set = (v: THREE.Vector3, p: Vec3) => v.set(p.x, p.y, p.z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const factsOf = (g: GameStatus) => g.facts as PullFacts;
const planOf = (g: GameStatus) => lineup(factsOf(g).most);
const count = (n: number) => n.toLocaleString('en');

/** How far back the camera has to be for both sides to fit in the picture, through a lens of 44 degrees. */
const farOff = (g: GameStatus) => { const { front, deep } = planOf(g); return (front + deep + 2.5) * 2 / 1.42; };

/** Both sides and all of the rope, from the west and well above. */
function broadside(g: GameStatus, drift: number, up = 0.62): Rig {
  const d = farOff(g), rope = follow(g);
  return {
    move(t, dt, o) {
      const x = rope(dt) * 0.6;
      set(o.eye, at(x + drift * (t - 4), 1.5 + d * up, d * Math.sqrt(1 - up * up)));
      set(o.at, at(x + drift * (t - 4) * 0.4, 0, d * 0.03));
      o.fov = 44;
    },
  };
}

/** Where the flag is, followed softly. The facts are the same object only as long as the page has no news, so they are read afresh by `latest`. */
function follow(g: GameStatus) {
  let x = factsOf(g).rope.along;
  return (dt: number) => (x += (factsOf(g).rope.along - x) * softly(dt, 0.8));
}

/** From behind and above one side, down the length of the rope to the other, and then up to the titan at the far end. */
function endOn(g: GameStatus, side: SideId): Rig {
  const { front, deep, lanes } = planOf(g), back = front + deep;
  return {
    move(t, _dt, o) {
      // A little to the west, or the rope overhead would hide the titan's face.
      set(o.eye, at(out(side) * (back + 5 + lanes * 0.45 - t * 0.35), 3.6 + lanes * 0.55, 7 + lanes * 0.2 - t * 0.1));
      const k = ease((t - 0.6) / 3.4), far = mix(front * 0.6, PIT.titan, k);
      set(o.at, at(-out(side) * far, mix(0, o.eye.y + (far + back) * 0.075, k), 0));
      o.fov = mix(48, 52, k);
    },
  };
}

/** From high up, so that the two colours and the strands make a pattern. It stays to the side of the rope that hangs over the pit. */
function fromAbove(g: GameStatus): Rig {
  const d = farOff(g);
  return {
    move(t, _dt, o) {
      set(o.eye, at(0, d * (0.96 - t * 0.008), d * 0.6));
      set(o.at, at(0, 0, 0));
      o.fov = 44;
    },
  };
}

/** Over the heads of the people in the low stands, who jump up and down in front of the picture. */
function fromTheStands(g: GameStatus, side: number): Rig {
  const rope = follow(g), out_ = PIT.half + depthOf(LOW) - 1.4, up = LOW.y + LOW.rows * LOW.rise + 2.2;
  return {
    move(t, dt, o) {
      set(o.eye, at(side * (19 - t * 1.1), up + 0.5, out_));
      set(o.at, at(rope(dt) * 0.5 - side * 3, 1.8, -4));
      o.fov = 46;
    },
  };
}

/** From beside the cheek of a titan, as it sees the people far below. */
function overTheShoulder(g: GameStatus, side: SideId): Rig {
  const way = out(side), { lanes } = planOf(g);
  return {
    move(t, _dt, o) {
      const k = ease(t / 7);
      set(o.eye, at(way * mix(75, 71, k), mix(45, 42, k), -6.5));
      set(o.at, at(way * mix(6, 2, k), 2, mix(2, 1, k)));
      o.fov = mix(46, Math.min(30, 19 + lanes), k);
    },
  };
}

/** Up at the face of a titan whose side has won, and down to its people. */
function proudTitan(g: GameStatus, side: SideId): Rig {
  const { front, deep } = planOf(g), way = out(side);
  return {
    move(t, _dt, o) {
      const k = ease((t - 2.6) / 2.6);
      set(o.eye, at(way * mix(front - 5, front - 7, k), mix(3, 5.5, k), 9));
      set(o.at, at(way * mix(PIT.titan + 6, front + deep * 0.6, k), mix(34, 1, k), 0));
      o.fov = mix(44, 50, k);
    },
  };
}

const curve = (...points: Vec3[]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal');

/** The invitation: in along the coast to the titan in the south, through between its legs, and up into the pit. */
function throughTheLegs(seconds: number): Rig {
  const eye = curve(at(98, 27, 66), at(84, 16, 32), at(72, 8, 7), at(58, 6, 0), at(42, 7, 0), at(20, 15, 9));
  const aim = curve(at(4, 22, 0), at(34, 20, 0), at(30, 12, 0), at(-10, 10, 0), at(-34, 14, 0), at(-12, 1, 0));
  return fly(eye, aim, seconds, 54, 54);
}

/** The countdown: past the titan in the south with all of the pit in the picture, and down over the low stands to where people are waiting. */
function pastTheTitan(seconds: number): Rig {
  const eye = curve(at(84, 44, 66), at(52, 27, 48), at(20, 14, 30), at(-3, 7.5, 16)), aim = curve(at(0, 14, 0), at(-2, 7, 0), at(0, -2.5, -3));
  return fly(eye, aim, seconds, 54, 44);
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

/** Looks at somebody from a place measured from where they are: metres towards the pit, up, and to the west. */
function from(s: Surroundings, id: number, o: { pit: number; up: number; west: number; fov: number; push?: number; look?: number }, way = onField(s.people[id].x, s.people[id].z).along < 0 ? 1 : -1): Rig {
  const goal = new THREE.Vector3(), focus = focusOf(s, [id], new THREE.Vector3());
  return {
    move(t, dt, out_) {
      focusOf(s, [id], goal);
      focus.lerp(goal, focus.distanceTo(goal) > 9 ? 1 : softly(dt, 0.35));
      const k = 1 - (o.push ?? 0.12) * ease(t / 7);
      out_.eye.set(focus.x - o.west * k, o.up, focus.z + way * o.pit * k);
      aboveGround(out_.eye, 0.6);
      out_.at.set(focus.x, focus.y + (o.look ?? -0.35), focus.z);
      out_.fov = o.fov;
    },
  };
}

const closeTo = ({ rope }: PullFacts, need: number) => {
  const far = need - Math.abs(rope.along), side = SIDES[rope.along > 0 ? 0 : 1].name;
  return Math.abs(rope.along) < 0.5 ? 'Neither side gives an inch' : far < 0.6 ? `${side} has its toes over the edge` : `${side} is ${far.toFixed(1)} metres from the pit`;
};

export const PULL_CAMERA: GameCamera = {
  meets: { eye: at(-3, 7.5, 16), at: at(0, -2.5, -3), place: FIELD.name },

  invites: throughTheLegs,
  arrives: pastTheTitan,

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    const { round } = factsOf(g);
    if (g.part === 'line-up') return round === 1 ? 'line-up 1' : null;
    if (g.part === 'ready' || g.part === 'drag') return `${g.part} ${round}`;
    return g.part === 'fallen' && time - g.partAt < 4 ? `fallen ${round}` : null;
  },

  part(name, g, s): GamePart {
    const [part] = name.split(' '), own = { place: FIELD.name }, facts = factsOf(g), plan = planOf(g), { front, deep } = plan;
    switch (part) {
      // Low over the heads of one side, across the pit, and up until everybody is in the picture.
      case 'line-up': {
        const d = farOff(g);
        return {
          ...own, caption: () => 'Two sides, one rope', title: (now) => ({ text: `${count(factsOf(now).sides[0])} against ${count(factsOf(now).sides[1])}`, note: 'Best of three. The losers go into the pit' }),
          rig: {
            move(t, _dt, o) {
              const k = ease(t / 7.5);
              set(o.eye, at(mix(-(front + deep + 7), 0, k), mix(4.5 + d * 0.12, 1.5 + d * 0.62, k), mix(5, d * 0.785, k)));
              set(o.at, at(mix(front * 0.4, 0, k), 0, 0));
              o.fov = mix(52, 44, k);
            },
          },
        };
      }
      // Beside the flag, in the air over the pit, with the front row of either side to the left and right and nothing in between.
      case 'ready': return {
        ...own, caption: () => 'They are taking the strain', title: (now) => ({ text: `${Math.min(3, Math.max(1, Math.ceil(now.partAt + READY - s.time())))}`, note: facts.round === 1 ? 'Take the strain' : facts.wins[0] === facts.wins[1] ? 'Whoever wins this one wins' : `Round ${facts.round}` }),
        rig: {
          move(t, _dt, o) {
            const k = ease(t / 4);
            const back = front * 1.02 + 2;
            set(o.eye, at(0, mix(6.5, 3.6, k), back + mix(3, 0, k)));
            set(o.at, at(0, mix(-2.4, -0.8, k), 0));
            o.fov = 56;
          },
        },
      };
      // From the air over the pit at those who are coming, and then down with them.
      case 'drag': {
        const { loser } = facts.drag!, way = out(loser), far = 1 + plan.lanes * 0.13;
        return {
          ...own, caption: () => `${SIDES[loser].name} is going into the pit`, title: () => ({ text: 'Into the pit!', note: facts.wins[1 - loser] ? `This one costs ${SIDES[loser].name} everybody` : `This one costs ${SIDES[loser].name} the front rows` }),
          rig: {
            move(t, _dt, o) {
              const k = ease((t - 0.8) / 2.4);
              set(o.eye, at(-way * (CHASM.half * 0.35 + far * 2 + t * 0.3), 2.4 + far * mix(1.2, 2.2, k), 2.6 * far));
              set(o.at, at(way * CHASM.half * mix(1.05, 0.55, k), mix(0.2, -5.5, k), 0));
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
              // Down the length of the pit, with the losers at the bottom and the winners up at the edge.
              const wide = Math.max(7, Math.min(CHASM.wide, plan.wide));
              set(o.eye, at(way * (1.5 - t * 0.4), 7.5 + wide * 0.12 - t * 0.2, wide + 3.4));
              set(o.at, at(way * 0.8, -5.2, wide * 0.1));
              o.fov = 58;
            },
          },
        };
      }
    }
  },

  wide(g, s) {
    const luck = s.random(), { need } = planOf(g), side: SideId = s.random() < 0.5 ? 0 : 1, { drag } = factsOf(g);
    return {
      rig: g.part === 'fallen' && drag && luck < 0.6 ? proudTitan(g, (1 - drag.loser) as SideId)
        : luck < 0.36 ? broadside(g, side ? 0.5 : -0.5) : luck < 0.6 ? endOn(g, side) : luck < 0.72 ? fromAbove(g) : luck < 0.87 ? fromTheStands(g, out(side)) : overTheShoulder(g, side),
      seconds: 6 + s.random() * 1.5, place: FIELD.name, tagRange: 45,
      caption: (now) => (now.part === 'pull' ? closeTo(factsOf(now), need) : now.part === 'line-up' ? `Everybody back to the rope for round ${factsOf(now).round}` : 'There is nobody left at that end of the rope'),
    };
  },

  spot(spot, g, s) {
    const [id] = spot.subjects;
    // In a small round there is nobody in front, so the camera can come down.
    const crowded = planOf(g).lanes > 1;
    switch (spot.kind) {
      case 'edge': case 'front': return from(s, id, { pit: 5.2, up: 1.35, west: 1.6, fov: 40, look: -0.5 });
      case 'brink': return from(s, id, { pit: 4.6, up: 2.1, west: 2, fov: 42, look: -0.5 });
      // From above, in the middle of the pit, all the way down with them.
      case 'fallen': return from(s, id, { pit: 4.2, up: -3.2, west: 3, fov: 48, push: 0.2, look: -0.3 }, -out(factsOf(g).drag?.loser ?? 0));
      case 'last': return from(s, id, { pit: -4.2, up: 2.6, west: 3.4, fov: 46, look: -0.5 });
      case 'topple': return from(s, id, { pit: 2.4, up: crowded ? 4.6 : 2.4, west: (crowded ? 6 : 5.4), fov: 44, look: -0.9 });
      default: return from(s, id, { pit: 3.1, up: crowded ? 3.1 : 1.8, west: (crowded ? 2.7 : 3.4), fov: 38, look: -0.4 });
    }
  },
};
