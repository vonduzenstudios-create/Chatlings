import * as THREE from 'three';
import { PLACE_NAMES } from '../../../shared';
import type { GameSpot, GameStatus } from '../../games/game';
import { STAGE, TIMES, type ChairsFacts } from '../../games/chairs/stage';
import { Tracker, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart } from '.';

/**
 * How musical chairs is filmed. Every round is told in the same three pictures, so that anybody who has just
 * arrived gets it at once: the whole circle with the number of chairs, the whole stage again just before the music
 * stops, and the unlucky ones dropping out of it. In between there is time for a few faces.
 */

const factsOf = (g: GameStatus) => g.facts as ChairsFacts;
const PLACE = PLACE_NAMES.green;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Seconds from the start of a round until the camera may go and look at people. */
const INTRO = 2.2;
/** Shorter than this isn't worth a cut. */
const WORTH = 4;
/** Too few to need close-ups: everybody can be seen all the time. */
const FEW = 4;

/** Some number from 0 to 1 that stays the same for this round. */
const luck = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;

/** When the camera is free to look at people: after the start of the music, and until a little before it stops. */
function closeUps({ playsFrom, stopsAt, people }: ChairsFacts): [number, number] | null {
  if (stopsAt === null || playsFrom === null || people <= FEW) return null;
  // The time before the stop changes from round to round, so that a cut doesn't give it away.
  const from = playsFrom + INTRO, to = stopsAt - 1.3 - luck(playsFrom) * 1.6;
  return to - from >= WORTH ? [from, to] : null;
}

/** Circles the stage with all of it in the picture. `near` is how close it ends up, as a part of that distance. */
function circle(s: Surroundings, radius: () => number, o: { from: number; turn: number; tilt: number; near?: [number, number, number]; eyeOn?: () => { x: number; z: number } | null }): Rig {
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
      out.at.copy(at);
      out.eye.set(at.x + Math.sin(a) * Math.cos(o.tilt) * far, at.y + Math.sin(o.tilt) * far, at.z + Math.cos(a) * Math.cos(o.tilt) * far);
      out.fov = 40;
    },
  };
}

const side = (s: Surroundings) => (s.random() < 0.5 ? -1 : 1);
const many = (n: number, one: string, more: string) => `${n.toLocaleString('en')} ${n === 1 ? one : more}`;

export const CHAIRS_CAMERA: GameCamera = {
  // Over the lawn, with the gramophone behind it.
  meets: { eye: { x: STAGE.x + 6, y: 9, z: STAGE.z + 34 }, at: { x: STAGE.x, y: 5, z: STAGE.z - 6 }, place: PLACE },

  opening(g, time) {
    if (g.stage !== 'playing') return null;
    const facts = factsOf(g), age = time - g.partAt;
    switch (g.part) {
      case 'rise': return age < TIMES.lifts + TIMES.lifting ? 'lift' : 'land';
      case 'set': return facts.final ? 'final' : `round-${facts.round}`;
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
    if (what === 'lift') return { rig: lift(s, facts), place: PLACE, caption: () => 'Everybody goes up on the stage', title: () => title };
    if (what === 'land') return { rig: circle(s, radius, { from: 0.9, turn: -0.14, tilt: 0.36, near: [1.5, 0.98, 4.5] }), place: PLACE, caption: (now) => many(now.entered, 'player', 'players'), title: () => title };
    if (what === 'drop') return { rig: drop(s, facts), place: PLACE, caption: (now) => (now.left === 1 ? '' : `${many(facts.people - facts.chairs, 'player is', 'players are')} out`) };
    const counts = `${many(facts.people, 'player', 'players')}, ${many(facts.chairs, 'chair', 'chairs')}`;
    // The caption is asked for all the time, so that is how the camera hears where to look.
    let live = facts;
    const watch = (now: GameStatus) => { live = factsOf(now); return counts; };
    if (what === 'final') {
      const two = s.people.filter((p) => p.inEvent && p.visible && p.y > STAGE.y - 0.5).slice(0, 2);
      const began = s.time();
      return {
        rig: circle(s, radius, { from: 0.5 * side(s), turn: 0.075 * side(s), tilt: 0.24, near: [1.02, 0.7, 14] }), place: PLACE, caption: watch,
        title: () => (s.time() - began < 6 && two.length === 2 ? { text: 'One chair left', note: `${two[0].name} or ${two[1].name}` } : null),
      };
    }
    const began = s.time();
    const rig = what === 'stop'
      // From a little higher up, so that the free chairs can be seen between all those people.
      ? circle(s, radius, { from: s.random() * 1.6 - 0.8, turn: 0.05 * side(s), tilt: 0.62, near: [1, 0.86, 6], eyeOn: () => live.eyeOn })
      : circle(s, radius, { from: s.random() * 1.8 - 0.9, turn: 0.09 * side(s), tilt: facts.people <= FEW ? 0.36 : 0.46, near: [1.06, 0.92, 6], eyeOn: () => (facts.people <= 12 ? live.eyeOn : null) });
    return {
      rig, place: PLACE, caption: watch,
      title: () => (what === 'round' && s.time() - began < 3.6 ? { text: `Round ${facts.round}`, note: counts } : null),
    };
  },

  wide(g, s) {
    const facts = factsOf(g);
    return {
      rig: circle(s, () => facts.radius[1], { from: s.random() * 6.28, turn: 0.08 * side(s), tilt: 0.3 + s.random() * 0.3 }), seconds: 7, place: PLACE, tagRange: 40,
      caption: (now) => `${many(now.left, 'player', 'players')}, ${many(factsOf(now).chairs, 'chair', 'chairs')}`,
    };
  },

  spot: (spot, _g, s) => (spot.kind === 'circle' || spot.kind === 'fooled' || spot.kind === 'out' || spot.kind === 'trip' || spot.kind === 'lap' ? alongside(spot, s, 3.9) : alongside(spot, s, 5)),
};

/** Among the crowd as the stage rolls out under their feet, and then left behind on the lawn as it goes up. */
function lift(s: Surroundings, facts: ChairsFacts): Rig {
  const r = facts.radius[1], x = side(s) * (3 + r * 0.3);
  return {
    move(t, _dt, out) {
      const up = ease((t - TIMES.lifts) / TIMES.lifting), k = ease(t / TIMES.lifts);
      out.eye.set(STAGE.x + x * (1 + up * 0.8), 4.6 + r * 0.34 - k * 2 - up * 1.2, STAGE.z + r * 1.5 + 7 + up * (4 + r * 0.3));
      out.at.set(STAGE.x, 1 + up * (STAGE.y - 2.5), STAGE.z - up * r * 0.2);
      out.fov = 46 + up * 6;
    },
  };
}

/** Level with the floor, to see them stand on nothing, and then down after them with the town below. */
function drop(s: Surroundings, facts: ChairsFacts): Rig {
  const r = facts.radius[1];
  // Whoever drops should be in front of the crowd rather than behind it, so look for the side where most of them are.
  let x = 0, z = 0;
  for (const p of s.people) if (p.inEvent && p.visible && p.y > STAGE.y - 0.5 && p.pose !== 'sit' && p.pose !== 'plop') { x += p.x - STAGE.x; z += p.z - STAGE.z; }
  const a = Math.hypot(x, z) > 0.2 ? Math.atan2(x, z) : 0.4;
  return {
    move(t, _dt, out) {
      const k = ease((t - TIMES.opens - 0.3) / 1.7), far = r + 5.5 + r * 0.25 + k * (3 + r * 0.35);
      const turn = a + 0.3 - t * 0.05;
      out.eye.set(STAGE.x + Math.sin(turn) * far, STAGE.y + 2.1 - k * 3.4, STAGE.z + Math.cos(turn) * far);
      out.at.set(STAGE.x + Math.sin(a) * r * 0.45, STAGE.y + 0.9 - k * 5.6, STAGE.z + Math.cos(a) * r * 0.45);
      out.fov = 44 + k * 8;
    },
  };
}

/** From outside the circle, going round with somebody. */
function alongside(spot: GameSpot, s: Surroundings, far: number): Rig {
  const track = new Tracker(s, spot.subjects, 0.25);
  // A little ahead of them on the outside, so that they come towards the camera.
  const p = s.people[spot.subjects[0]], turns = Math.cos(p.yaw) * (p.x - STAGE.x) - Math.sin(p.yaw) * (p.z - STAGE.z) < 0 ? 1 : -1;
  const lead = p.speed ? turns * 3.1 : 1.2 * side(s), height = 0.7 + s.random() * 0.8;
  let a: number | null = null;
  return {
    move(_t, dt, out) {
      const f = track.update(dt), x = f.x - STAGE.x, z = f.z - STAGE.z, r = Math.hypot(x, z);
      const now = Math.atan2(x, z);
      a = a === null ? now : a + Math.atan2(Math.sin(now - a), Math.cos(now - a)) * Math.min(1, dt * 4);
      const away = r + far, turn = a + lead / Math.max(2, away);
      out.eye.set(STAGE.x + Math.sin(turn) * away, f.y + height, STAGE.z + Math.cos(turn) * away);
      out.at.copy(f);
      out.fov = 40;
    },
  };
}
