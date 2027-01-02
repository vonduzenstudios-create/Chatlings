import * as THREE from 'three';
import type { GameSpot, GameStatus } from '../../games/game';
import { andOthers, COUNTS_AT, type HideFacts } from '../../games/hide/hide';
import { byMonument } from '../../sim/square';
import { clearView, FOUNTAIN } from '../../sim/world';
import { aboveGround, bestAngle, glide, openAir, orbit, Tracker, type Rig, type Surroundings } from '../rigs';
import { Beside } from '../apart';
import { Level } from '../steady';
import type { GameCamera, GamePart } from './index';

/** How hide and seek is filmed: down at the height of somebody crouching in a bush, and from above when everybody runs. */

/** Seconds that the counting, the running and "ready or not" stay on the main camera. */
const SHOWS = { count: 6, scatter: 7, ready: 4 };
/** Lower than for people who stand. */
const CROUCHING = -0.75;
/** How far off a hunter may be and still belong in the picture. */
const TOGETHER = 9;

const seekerOf = (g: GameStatus, s: Surroundings) => s.people[(g.facts as HideFacts).seekers[0]];

export const HIDE_CAMERA: GameCamera = {
  meets: { eye: byMonument(-12, 7, 31), at: byMonument(0, 2, 9), place: 'Town square' },

  opening(g, time) {
    const age = time - g.partAt;
    if (g.part === 'seek') return age < SHOWS.ready ? 'ready' : null;
    return age < SHOWS.count ? 'count' : age < SHOWS.count + SHOWS.scatter ? 'scatter' : null;
  },

  part(part, g, s): GamePart {
    const { name: first, id } = seekerOf(g, s), many = (g.facts as HideFacts).seekers.length, name = andOthers(first, many), several = many > 1;
    if (part === 'scatter') return {
      // Up and away over the square, so that everybody can be seen to run.
      rig: glide({ eye: byMonument(8, 7, 30), at: byMonument(0, 0.5, 14) }, { eye: byMonument(24, 34, 52), at: byMonument(0, 0, 7) }, 46, SHOWS.scatter),
      place: 'Town square', caption: () => 'Everybody runs off to hide',
    };
    if (part === 'ready') {
      const { x, z } = COUNTS_AT;
      return {
        rig: glide({ eye: { x: x + 1.4, y: 1.5, z: z + 4.6 }, at: { x, y: 1.35, z } }, { eye: { x: x + 0.7, y: 1.35, z: z + 2.9 }, at: { x, y: 1.4, z } }, 40, SHOWS.ready),
        subjects: [id], place: 'Town square', caption: () => `${name} ${several ? 'start' : 'starts'} looking`, title: () => ({ text: 'Ready or not!', note: `${name} ${several ? 'are' : 'is'} coming` }),
      };
    }
    // Along the edge of the water, past whoever counts, at everybody running off.
    const { x, z } = COUNTS_AT;
    return {
      rig: glide({ eye: { x: x + 3.5, y: 1.75, z: z - 0.8 }, at: { x, y: 1.5, z: z + 0.1 } }, { eye: { x: x + 2.7, y: 1.6, z: z - 1 }, at: { x, y: 1.55, z: z + 0.1 } }, 50, SHOWS.count),
      subjects: [id], place: 'Town square', caption: () => `${name} ${several ? 'count' : 'counts'} while everybody hides`, title: () => ({ text: 'Hide!', note: `${name} ${several ? 'are' : 'is'} counting` }),
    };
  },

  wide(_g, s) {
    const busy = s.people.filter((p) => p.visible && p.inEvent && p.speed > 1);
    const over = busy.length && s.random() < 0.85 ? busy[Math.floor(s.random() * busy.length)] : { x: FOUNTAIN.x, z: FOUNTAIN.z };
    // Clear of the monument, the towers and the roofs.
    const open = (a: number) => openAir(s.blockers, new THREE.Vector3(over.x * 0.9 + Math.sin(a) * 19, 14, over.z * 0.9 + Math.cos(a) * 19), 2);
    const tries = Array.from({ length: 6 }, () => s.random() * Math.PI * 2), a = tries.find(open) ?? tries[0], turn = s.random() < 0.5 ? 0.06 : -0.06;
    return {
      rig: {
        move(t, _dt, out) {
          out.at.set(over.x * 0.9, 0, over.z * 0.9);
          out.eye.set(out.at.x + Math.sin(a + turn * t) * 19, 14 + t * 0.5, out.at.z + Math.cos(a + turn * t) * 19);
          out.fov = 44;
        },
      },
      seconds: 6.5, place: 'All over town', tagRange: 50,
      caption: (g) => (g.part === 'count' ? 'Everybody runs off to hide' : `${g.left.toLocaleString('en')} still hidden, ${(g.facts as HideFacts).hunters.toLocaleString('en')} on the hunt`),
    };
  },

  // The last two hide at different ends of the town.
  apart: true,

  spot(spot, _g, s) {
    const [first, second] = spot.subjects.map((id) => s.people[id]);
    if (spot.kind === 'chase') return chase(s, first.id, second?.id);
    if (!LOW.has(spot.kind)) return null;
    const hunter = second && Math.hypot(second.x - first.x, second.z - first.z) < TOGETHER ? second : nearestHunter(s, first.id);
    return (hunter && pastThem(s, first.id, hunter.id)) ?? downLow(s, first.id);
  },
};

/** Spots about somebody who is crouching, or sitting very still. */
const LOW = new Set<GameSpot['kind']>(['settle', 'hidden', 'near', 'close', 'missed', 'sneeze', 'box', 'last']);

function nearestHunter(s: Surroundings, id: number) {
  const p = s.people[id];
  let best = null, least = TOGETHER;
  for (const o of s.people) {
    const d = Math.hypot(o.x - p.x, o.z - p.z);
    if (o.visible && o.gear.held === 'butterfly-net' && o.id !== id && d < least) [best, least] = [o, d];
  }
  return best;
}

/** Beyond somebody who is hiding, looking past them at the hunter. Null if something is in the way. */
function pastThem(s: Surroundings, id: number, hunter: number): Rig | null {
  const track = new Tracker(s, [id], 0.6), other = new Tracker(s, [hunter], 0.7);
  const f = track.update(0), h = other.update(0);
  const away = Math.atan2(f.x - h.x, f.z - h.z), eye = new THREE.Vector3(), focus = new THREE.Vector3();
  const at = (a: number, r: number) => eye.set(f.x + Math.sin(a) * r, f.y + 0.1, f.z + Math.cos(a) * r);
  const angle = [0.45, -0.45, 0.8, -0.8, 1.2, -1.2].map((by) => away + by).find((a) => {
    at(a, 4.6);
    focus.copy(f).setY(f.y - 0.5);
    return openAir(s.blockers, eye, 0.25) && clearView(s.blockers, eye, focus) && (s.ground?.inView(f, eye) ?? true);
  });
  if (angle === undefined) return null;
  const beside = new Beside();
  let last = angle;
  return {
    move(t, dt, out) {
      track.update(dt);
      other.update(dt);
      // The hunter walks about, so it goes round to where both can be seen, unless something stands there.
      const r = 4.6 - Math.min(0.5, t * 0.07), to = beside.from(angle, h, f, dt) - last;
      // After something that stood in the way it catches up, without a jump.
      const next = last + Math.max(-ROUND * dt, Math.min(ROUND * dt, to));
      at(next, r);
      focus.copy(f).setY(f.y - 0.5);
      if (openAir(s.blockers, eye, 0.25) && clearView(s.blockers, eye, focus)) last = next;
      at(last, r);
      out.eye.copy(eye);
      aboveGround(out.eye, 0.5);
      // Mostly at the one who hides, and a little towards whoever is coming.
      const far = Math.hypot(h.x - f.x, h.z - f.z), k = Math.min(0.3, 1 / Math.max(1, far));
      out.at.set(f.x + (h.x - f.x) * k, f.y - 0.45, f.z + (h.z - f.z) * k);
      out.fov = 46;
    },
  };
}

/** Close by and low down, on whichever side is open. */
function downLow(s: Surroundings, id: number): Rig | null {
  const seconds = 8, turn = s.random() < 0.5 ? 0.035 : -0.035;
  for (const [radius, height] of [[6, 0.3], [6, 0.8], [6, 1.3], [5.6, 1.8], [6, 3.2], [4, 0.3], [5, 4.2]]) {
    const angle = bestAngle(s, [id], radius, height, { turn, seconds, face: 0.35 });
    if (angle === null) continue;
    // Low down, a barrel is enough to hide them from the camera too.
    const p = s.people[id], eye = { x: p.x + Math.sin(angle) * radius, z: p.z + Math.cos(angle) * radius };
    if (height < 1 && s.ground && !s.ground.inView(p, eye)) continue;
    const rig = orbit(s, [id], { angle, radius, height, turn, fov: 42, push: 0.08, seconds });
    return {
      move(t, dt, out) {
        rig.move(t, dt, out);
        out.at.y += CROUCHING * (s.people[id].speed > 2 ? 0 : 0.7);
      },
    };
  }
  return null;
}

/** How fast a camera goes round the two at most, in radians a second. */
const ROUND = 1;

/** In front of whoever runs, flying backwards, with the hunter behind them. Where something is in the way it rises, and it stays up there. */
function chase(s: Surroundings, id: number, hunter?: number): Rig {
  const track = new Tracker(s, [id], 0.55), after = hunter === undefined ? null : new Tracker(s, [hunter], 0.7), side = s.random() < 0.5 ? 0.5 : -0.5, AWAY = 7.5, LOWEST = 2.4, HIGHEST = 9;
  let facing = s.people[id].yaw, up: Level | null = null, need = LOWEST;
  // The hunter isn't always straight behind, and both belong in the picture.
  const both = () => { const h = after?.point, f = track.point, d = h ? Math.hypot(f.x - h.x, f.z - h.z) : 99; return h && d > 1.2 && d < TOGETHER ? { a: Math.atan2(f.x - h.x, f.z - h.z), d, h } : null; };
  let from = both()?.a ?? facing;
  return {
    move(_t, dt, out) {
      const f = track.update(dt), { yaw } = s.people[id];
      after?.update(dt);
      facing += Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing)) * (1 - Math.exp(-dt / 1.2));
      const two = both(), turn = (two?.a ?? facing) - from;
      // No faster than that, or the picture is a blur when they turn back or the hunter drops out of it.
      from += Math.max(-ROUND * dt, Math.min(ROUND * dt, Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt / 1.1))));
      // Looks a second ahead as well, so that it is up there in time.
      for (const on of [0, 4, 8, 12]) {
        const x = f.x + Math.sin(facing) * on, z = f.z + Math.cos(facing) * on, aim = { x, y: f.y, z };
        for (out.eye.set(x + Math.sin(from + side) * AWAY, f.y + need, z + Math.cos(from + side) * AWAY); need < HIGHEST && !(openAir(s.blockers, out.eye, 0.3) && clearView(s.blockers, out.eye, aim)); out.eye.y = f.y + need) need += 1;
      }
      up ??= new Level(need, 0.9);
      out.eye.set(f.x + Math.sin(from + side) * AWAY, f.y + up.to(need, dt), f.z + Math.cos(from + side) * AWAY);
      aboveGround(out.eye);
      const back = two ? Math.min(2.4, two.d * 0.4) : 1.5;
      out.at.set(f.x - Math.sin(from) * back, f.y - 0.3, f.z - Math.cos(from) * back);
      out.fov = 50;
    },
  };
}
