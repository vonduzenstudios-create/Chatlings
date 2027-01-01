import * as THREE from 'three';
import { PLACE_NAMES } from '../../../shared';
import type { GameSpot, GameStatus } from '../../games/game';
import { needle, STAGE, TIMES, type ChairsFacts } from '../../games/chairs/stage';
import { HALL, HORN, RECORD, STEPS, STEPS_END, TIERS_END } from '../../games/chairs/venue';
import { Tracker, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart } from '.';

/**
 * How musical chairs is filmed. It opens with a flight up the steps and over the record. Every round is then told in the same
 * three pictures, so that anybody who has just arrived gets it at once: the needle coming down and the whole circle with the number of
 * chairs, the circle again with the arm behind it just before the music stops, and the unlucky ones, who drop out of the picture
 * at the bottom and come out of the horn at the top. In between there is time for a few faces.
 *
 * The horn and the shell stand behind the record and the stalls in front of it, so a camera low down looks from the front, and one
 * from further away goes over the stalls. Angles are measured from the front, +x is on the right.
 */

const factsOf = (g: GameStatus) => g.facts as ChairsFacts;
const PLACE = PLACE_NAMES.green;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Seconds from the start of a round until the camera may go and look at people. */
const INTRO = 2.2;
/** Shorter than this isn't worth a cut. */
const WORTH = 4;
/** Seconds into the next round that the camera goes on following those who are out. */
const FOLLOWS = 1.5;
/** Which way the needle is, seen from the middle. */
const NEEDLE = 1.3;
/** Too few to need close-ups: everybody can be seen all the time. */
const FEW = 4;

/** Every other round begins at the needle, and it takes this many seconds from there to the people. */
const atNeedle = (round: number) => round % 2 === 1;
const GLIDES = 2.6;

/** Some number from 0 to 1 that stays the same for this round. */
const luck = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;

/** When the camera is free to look at people: after the start of the music, and until a little before it stops. */
function closeUps({ playsFrom, stopsAt, people, round }: ChairsFacts): [number, number] | null {
  if (stopsAt === null || playsFrom === null || people <= FEW) return null;
  // The time before the stop changes from round to round, so that a cut doesn't give it away.
  const from = playsFrom + (atNeedle(round) ? GLIDES + 1 : INTRO), to = stopsAt - 1.3 - luck(playsFrom) * 1.6;
  return to - from >= WORTH ? [from, to] : null;
}

/** Circles the stage with all of it in the picture. `near` is how close it ends up, as a part of that distance. */
function circle(s: Surroundings, radius: () => number, o: { from: number; turn: number; tilt: number; near?: [number, number, number]; /** Aims higher, as a part of the distance, for more of the horn above them. */ raise?: number; eyeOn?: () => { x: number; z: number } | null }): Rig {
  const began = s.time();
  const at = new THREE.Vector3(STAGE.x, STAGE.y + 0.6, STAGE.z), goal = new THREE.Vector3();
  let r = radius(), close = 0;
  return {
    move(t, dt, out) {
      r += (radius() - r) * Math.min(1, dt * 1.6);
      const eyeOn = o.eyeOn?.();
      close += ((eyeOn ? 1 : 0) - close) * Math.min(1, dt * 2.6);
      goal.set(STAGE.x + (eyeOn?.x ?? 0) * 0.8, STAGE.y + 0.7, STAGE.z + (eyeOn?.z ?? 0) * 0.8);
      at.lerp(goal, Math.min(1, dt * 2.6));
      const [k0, k1, over] = o.near ?? [1, 1, 1], k = k0 + (k1 - k0) * ease(t / over);
      const far = (3.6 + r * 2.15) * k * (1 - close * Math.min(0.45, r * 0.04));
      const a = o.from + o.turn * (s.time() - began);
      out.eye.set(at.x + Math.sin(a) * Math.cos(o.tilt) * far, at.y + Math.sin(o.tilt) * far, at.z + Math.cos(a) * Math.cos(o.tilt) * far);
      out.at.copy(at);
      out.at.y += far * (o.raise ?? 0);
      out.fov = 40;
    },
  };
}

const side = (s: Surroundings) => (s.random() < 0.5 ? -1 : 1);
const many = (n: number, one: string, more: string) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;

export const CHAIRS_CAMERA: GameCamera = {
  // In over the forks and the steps, with the record at their feet and the horn above them.
  meets: { eye: { x: STAGE.x - 5, y: 13.5, z: STAGE.z + 25 }, at: { x: STAGE.x, y: 11.5, z: STAGE.z - 6 }, place: PLACE },

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    const facts = factsOf(g), age = time - g.partAt;
    switch (g.part) {
      case 'rise': return age < TIMES.lifts + TIMES.lifting - 0.4 ? 'venue' : 'land';
      case 'set': return facts.round > 1 && age < FOLLOWS ? `drop-${facts.round - 1}` : facts.final ? 'final' : `round-${facts.round}`;
      case 'music': case 'scramble': {
        if (facts.final) return 'final';
        const free = closeUps(facts);
        // Whatever it was that saw the music stop stays on.
        return !free || time < free[0] ? `round-${facts.round}` : time < free[1] ? null : `stop-${facts.round}`;
      }
      case 'out': return `drop-${facts.round}`;
      default: return null;
    }
  },

  part(part, g, s): GamePart {
    const facts = factsOf(g), [what] = part.split('-');
    const radius = () => facts.radius[1];
    const title = { text: 'Musical chairs', note: 'When the music stops, grab a chair' };
    if (what === 'venue') return { rig: venue(s, facts), place: PLACE, caption: () => 'Everybody is on the record', title: () => title };
    if (what === 'land') return { rig: circle(s, radius, { from: 0.8, turn: -0.12, tilt: 0.26, near: [1.5, 0.98, 4.5], raise: 0.08 }), place: PLACE, caption: (now) => many(now.entered, 'player', 'players'), title: () => title };
    if (what === 'drop') return { rig: drop(s, facts), place: PLACE, caption: (now) => (now.left === 1 ? '' : `${many(facts.people - facts.chairs, 'player is', 'players are')} out`) };
    const counts = `${many(facts.people, 'player', 'players')}, ${many(facts.chairs, 'chair', 'chairs')}`;
    // The caption is asked for all the time, so that is how the camera hears where to look.
    let live = facts;
    const watch = (now: GameStatus) => { live = factsOf(now); return counts; };
    if (what === 'final') {
      const two = s.people.filter((p) => p.inEvent && p.visible && p.y > STAGE.y - 0.5).slice(0, 2);
      const began = s.time();
      return {
        rig: circle(s, radius, { from: 0.5 * side(s), turn: 0.075 * side(s), tilt: 0.22, near: [2.6, 0.75, 9], raise: 0.05 }), place: PLACE, caption: watch,
        title: () => (s.time() - began < 6 && two.length === 2 ? { text: 'One chair left', note: `${two[0].name} or ${two[1].name}` } : null),
      };
    }
    const began = s.time();
    const rig = what === 'stop'
      // From a little higher up, so that the free chairs can be seen between all those people, and from across the arm, to see it lift off.
      ? circle(s, radius, { from: NEEDLE - Math.PI + s.random() * 0.7 - 0.2, turn: 0.05 * side(s), tilt: 0.56, near: [1.08, 0.9, 6], raise: 0.04, eyeOn: () => live.eyeOn })
      : atNeedle(facts.round) ? pastNeedle(s, () => live, g.entered)
      : circle(s, radius, { from: s.random() * 1.8 - 0.9, turn: 0.09 * side(s), tilt: facts.people <= FEW ? 0.3 : 0.38, near: [1.25, 0.95, 6], raise: 0.07, eyeOn: () => (facts.people <= 12 ? live.eyeOn : null) });
    return {
      rig, place: PLACE, caption: watch,
      title: () => (what === 'round' && s.time() - began < 3.6 ? { text: `Round ${facts.round}`, note: counts } : null),
    };
  },

  wide(g, s) {
    const facts = factsOf(g), luck = s.random(), radius = () => facts.radius[1];
    return {
      rig: luck < 0.3 ? overHeads(s, radius) : luck < 0.55 ? fromAbove(s, radius)
        : circle(s, radius, { from: s.random() * 2.4 - 1.5, turn: 0.07 * side(s), tilt: 0.2 + s.random() * 0.16, near: [1.35, 1.15, 7], raise: 0.12 }),
      seconds: 7, place: PLACE, tagRange: 40,
      caption: (now) => `${many(now.left, 'player', 'players')}, ${many(factsOf(now).chairs, 'chair', 'chairs')}`,
    };
  },

  spot: (spot, _g, s) => (spot.kind === 'stalls' ? inTheStalls(spot, s) : spot.kind === 'circle' || spot.kind === 'fooled' || spot.kind === 'out' || spot.kind === 'trip' || spot.kind === 'lap' ? alongside(spot, s, 5.8) : alongside(spot, s, 6.8)),
};

/** One long flight: in between the tuning forks, up the piano steps, and down to the people on the record as it rises with them. */
function venue(s: Surroundings, facts: ChairsFacts): Rig {
  const r = facts.radius[1], x = side(s), low = STAGE.y + 2.2 + r * 0.16, near = Math.min(RECORD + 6, 8 + r * 1.35);
  const path = new THREE.CatmullRomCurve3([[x * 3, 9, STEPS_END + 34], [x * 2, 7.5, STEPS_END + 10], [-x * 1, 12.5, STEPS.from + 2], [-x * near * 0.45, low, near * 0.9]].map(([px, y, z]) => new THREE.Vector3(STAGE.x + px, y, STAGE.z + z)), false, 'centripetal');
  const horn = new THREE.Vector3(HALL.x, HORN.mouth.y - 6, HALL.z + HORN.mouth.z), crowd = new THREE.Vector3(STAGE.x, STAGE.y - 0.6, STAGE.z);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / (TIMES.lifts + TIMES.lifting - 0.8));
      path.getPoint(k * (0.35 + 0.65 * k) * (1.6 - 0.6 * k), out.eye);
      out.at.lerpVectors(horn, crowd, ease((k - 0.45) / 0.5));
      out.fov = 54 - ease(k) * 8;
    },
  };
}

/** Behind the needle as it comes down on the record. Once the music plays, past it and over to the people. */
function pastNeedle(s: Surroundings, facts: () => ChairsFacts, entered: number): Rig {
  const n = needle(facts(), entered), r = Math.hypot(n.x - STAGE.x, n.z - STAGE.z), from = r + 7.5;
  return {
    move(_t, _dt, out) {
      const { playsFrom, radius } = facts(), k = playsFrom === null ? 0 : ease((s.time() - playsFrom - 0.3) / GLIDES);
      const away = from + (Math.min(from, 4.6 + radius[1] * 2) - from) * k, a = NEEDLE - 3 / r - k * 0.25;
      out.eye.set(STAGE.x + Math.sin(a) * away, STAGE.y + 2.7 + k * radius[1] * 0.42, STAGE.z + Math.cos(a) * away);
      out.at.set(STAGE.x + (n.x - STAGE.x) * 0.42 * (1 - k), STAGE.y + 0.9 - k * 0.6, STAGE.z + (n.z - STAGE.z) * 0.42 * (1 - k));
      out.fov = 46 - k * 6;
    },
  };
}

/** From the top of the stalls, through a long lens. */
function overHeads(s: Surroundings, radius: () => number): Rig {
  const a = side(s) * (0.62 + s.random() * 0.5), turn = 0.012 * side(s), away = TIERS_END - 1.4;
  return {
    move(t, _dt, out) {
      out.eye.set(STAGE.x + Math.sin(a + turn * t) * away, 15.2, STAGE.z + Math.cos(a + turn * t) * away);
      out.at.set(STAGE.x, STAGE.y + 3.4 - radius() * 0.06, STAGE.z);
      out.fov = 25 + radius() * 1.15 - Math.min(3, t * 0.4);
    },
  };
}

/** Straight down on the record as it goes round, from as high as the horn. */
function fromAbove(s: Surroundings, radius: () => number): Rig {
  const x = side(s) * 0.25, r = radius();
  return {
    move(t, _dt, out) {
      const high = 15 + r * 2.7 - t * 0.5;
      out.eye.set(STAGE.x + x * high, STAGE.y + high, STAGE.z + high * 0.42);
      out.at.set(STAGE.x, STAGE.y, STAGE.z);
      out.fov = 44;
    },
  };
}

/** Level with the floor, to see them stand on nothing and drop. Then up to the horn, that blows them out again. */
function drop(s: Surroundings, facts: ChairsFacts): Rig {
  const r = facts.radius[1];
  // Whoever drops should be in front of the crowd rather than behind it, so look for the side where most of them are, as long as the horn is behind.
  let x = 0, z = 0;
  for (const p of s.people) if (p.inEvent && p.visible && Math.abs(p.y - STAGE.y) < 0.5 && p.pose !== 'sit' && p.pose !== 'plop') { x += p.x - STAGE.x; z += p.z - STAGE.z; }
  const a = Math.max(-0.75, Math.min(0.75, Math.hypot(x, z) > 0.2 ? Math.atan2(x, z) : 0.4));
  const floor = new THREE.Vector3(STAGE.x + Math.sin(a) * r * 0.45, STAGE.y + 0.9, STAGE.z + Math.cos(a) * r * 0.45);
  const horn = new THREE.Vector3(HALL.x, HORN.mouth.y - 3, HALL.z + HORN.mouth.z), up = TIMES.opens + TIMES.hangs + TIMES.gone;
  return {
    move(t, _dt, out) {
      const k = ease((t - up) / 0.8), far = r * 1.25 + 5.5 + k * 1.5, turn = a + 0.22 - t * 0.04;
      out.eye.set(STAGE.x + Math.sin(turn) * far, STAGE.y + 2.3 + r * 0.09 - k * 0.8, STAGE.z + Math.cos(turn) * far);
      out.at.lerpVectors(floor, horn, k * 0.86);
      out.fov = 44 + k * 14;
    },
  };
}

/** Face to face with somebody in the seats, from over the edge of the record. */
function inTheStalls(spot: GameSpot, s: Surroundings): Rig {
  const track = new Tracker(s, spot.subjects, 0.6), off = 0.09 * side(s);
  return {
    move(t, dt, out) {
      const f = track.update(dt), x = f.x - STAGE.x, z = f.z - STAGE.z, away = Math.hypot(x, z) - 7.4 + Math.min(0.9, t * 0.15), a = Math.atan2(x, z) + off - t * 0.004 * Math.sign(off);
      out.eye.set(STAGE.x + Math.sin(a) * away, f.y + 1.5, STAGE.z + Math.cos(a) * away);
      out.at.copy(f);
      out.fov = 43;
    },
  };
}

/** From outside the circle, going round with somebody. */
function alongside(spot: GameSpot, s: Surroundings, far: number): Rig {
  const track = new Tracker(s, spot.subjects, 0.55);
  // A little ahead of them on the outside, so that they come towards the camera.
  const p = s.people[spot.subjects[0]], turns = Math.cos(p.yaw) * (p.x - STAGE.x) - Math.sin(p.yaw) * (p.z - STAGE.z) < 0 ? 1 : -1;
  const lead = p.speed ? turns * 3.1 : 1.2 * side(s), height = 1.2 + s.random() * 0.9;
  let a: number | null = null;
  return {
    move(_t, dt, out) {
      const f = track.update(dt), x = f.x - STAGE.x, z = f.z - STAGE.z, r = Math.hypot(x, z);
      const now = Math.atan2(x, z);
      a = a === null ? now : a + Math.atan2(Math.sin(now - a), Math.cos(now - a)) * (1 - Math.exp(-dt / 0.7));
      const away = r + far, turn = a + lead / Math.max(2, away);
      out.eye.set(STAGE.x + Math.sin(turn) * away, f.y + height, STAGE.z + Math.cos(turn) * away);
      out.at.copy(f);
      out.fov = 43;
    },
  };
}
