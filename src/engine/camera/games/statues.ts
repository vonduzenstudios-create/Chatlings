import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import type { GameStatus } from '../../games/game';
import { HEAD, seesAt, type StatuesFacts } from '../../games/statues/gaze';
import { AISLE, bayAt, BAYS, CROW_FIELD, middleOfBay, onField, STOREY } from '../../sim/crowField';
import { glide, type Rig, type Surroundings } from '../rigs';
import { Dolly, Level } from '../steady';
import type { GameCamera, GamePart } from './index';

/**
 * How statues is filmed. While the scarecrow has its back turned the director cuts from one creeping person to the next.
 * As soon as the music stops the main camera belongs to the look: its head coming round, then a slow and silent drift
 * along frozen faces, until it comes to rest on the one who is about to wobble.
 */

const { length: LENGTH, half: HALF, name: PLACE } = CROW_FIELD;
const at = (s: number, u: number, up: number): Vec3 => ({ ...onField(s, u), y: up });
const set = (out: THREE.Vector3, v: Vec3) => out.set(v.x, v.y, v.z);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const factsOf = (g: GameStatus) => g.facts as StatuesFacts;
const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`;

/** Seconds that the picture stays on the scarecrow after it has turned round. */
const GLARES = 0.75;
/** Seconds after the win that belong to the scarecrow and its hat. The winner has the picture after that. */
const BOWS = 5.4;
/** Before that, the picture of the finish stays for so long, so that everybody sees who touched it first. */
const TOUCHES = 1.1;

const place = (s: Surroundings, id: number) => { const p = s.people[id]; return { s: CROW_FIELD.z - p.z, u: p.x - CROW_FIELD.x, y: p.y }; };
/** Whoever stands in a box on the field, not counting some. */
const standing = (s: Surroundings, s0: number, s1: number, u0: number, u1: number, but: number[] = []) => {
  let n = 0;
  for (const p of s.people) if (p.inEvent && p.visible && !but.includes(p.id)) { const w = place(s, p.id); if (w.s > s0 && w.s < s1 && w.u > u0 && w.u < u1) n++; }
  return n;
};
/** Where most of the people in front are. */
const leads = (g: GameStatus, s: Surroundings) => { const spots = factsOf(g).front.map((id) => place(s, id)); return { s: Math.max(0, ...spots.map((p) => p.s)), u: spots.reduce((sum, p) => sum + p.u, 0) / Math.max(1, spots.length) }; };

/** Face to face with whoever is going to move. The camera drifts along everybody next to them on its way there. */
function stare(g: GameStatus, s: Surroundings): Rig {
  const { star, front } = factsOf(g), id = star?.id ?? front[0], from = s.time();
  const who = place(s, id), side = who.u > 0 ? -1 : 1, there = Math.max(1.4, (star?.at ?? from + 2.5) - from);
  // The fuller it is, the more from above.
  const crowd = standing(s, who.s + 0.7, who.s + 6, who.u - 3, who.u + 3, [id]), up = 1.8 + Math.min(3.4, crowd * 0.34), back = 5.2 + Math.min(1.8, crowd * 0.18);
  const look = new THREE.Vector3(), goal = new THREE.Vector3();
  let settled = false, wide = 42;
  return {
    move(t, dt, out) {
      const k = ease(t / there), now = place(s, id), off = side * 7 * (1 - k);
      set(out.eye, at(who.s + back - 0.35 * ease((t - there) / 2), clamp(who.u + off + side * 0.7, 1.5 - HALF, HALF - 1.5), up));
      // Off they go, and the camera looks after them.
      const flies = now.y > 0.8 || Math.hypot(now.s - who.s, now.u - who.u) > 1.5;
      if (flies) set(goal, at(now.s, now.u, now.y * 0.8 + 0.8));
      else set(goal, at(who.s, who.u + off * 0.96, 1.02));
      if (!settled) { look.copy(goal); settled = true; }
      look.lerp(goal, flies ? softly(dt, 0.35) : 1);
      out.at.copy(look);
      wide += ((flies ? 60 : 42) - wide) * softly(dt, 0.5);
      out.fov = wide;
    },
  };
}

/** Its head comes round. Every time it is seen from somewhere else. */
function turning(g: GameStatus, s: Surroundings): Rig {
  const { count, look } = factsOf(g), lead = leads(g, s), side = lead.u > 0 ? -1 : 1;
  if (look === 'double') return overShoulders(s, side);
  if (look === 'feint' || count % 3 === 1) return face(side);
  // From behind its hat, over its shoulder, at everybody.
  if (count % 3 === 2) return glide({ eye: at(LENGTH + 10, side * 7.6, 20.6), at: at(LENGTH - 17, -side * 1.5, 3.4) }, { eye: at(LENGTH + 8.8, side * 6.8, 19.8), at: at(LENGTH - 18, -side * 1.5, 3) }, 50, 3);
  return overShoulders(s, side);
}

/** From behind a handful of those in front, with the scarecrow beyond them. */
function overShoulders(s: Surroundings, side: number): Rig {
  const all = s.people.filter((p) => p.inEvent && p.visible).map((p) => place(s, p.id)).filter((p) => p.y < 0.5 && Math.abs(p.u) < HALF && p.s > -20).sort((a, b) => b.s - a.s);
  const near = all.slice(0, Math.max(3, Math.min(14, Math.ceil(all.length * 0.4)))), last = near.at(-1)?.s ?? 0, u = near.reduce((a, p) => a + p.u, 0) / Math.max(1, near.length);
  const back = clamp(last - 4.5, -19, LENGTH - 19);
  return glide({ eye: at(back, u + side * 2.6, 3.1), at: at(LENGTH, 0, 8.2) }, { eye: at(back + 1.4, u + side * 1.8, 2.8), at: at(LENGTH, 0, 9) }, 48, 3);
}

/** Up at its face, closer and closer. */
function face(side: number): Rig {
  return {
    move(t, _dt, out) {
      const k = ease(t / 1.9);
      set(out.eye, at(LENGTH - mix(23, 17.5, k), -side * 3.6, mix(9, 11, k)));
      set(out.at, at(LENGTH, 0, HEAD.y - 0.2));
      out.fov = mix(38, 31, k);
    },
  };
}

/** A very large face in front of a small one, from the side. */
function noseToNose(g: GameStatus, s: Surroundings): Rig {
  const { id } = factsOf(g).close!, who = place(s, id);
  const [left, right] = [-1, 1].map((k) => standing(s, who.s - 1.5, who.s + 4, Math.min(who.u, who.u + k * 6), Math.max(who.u, who.u + k * 6), [id]));
  const side = left < right || (left === right && who.u > 0) ? -1 : 1, up = 1.7 + Math.min(1.6, Math.min(left, right) * 0.5);
  let y = 0;
  return {
    move(t, dt, out) {
      const k = ease(t / 2.4), now = place(s, id), moved = Math.hypot(now.s - who.s, now.u - who.u) > 1;
      set(out.eye, at(who.s + mix(1.4, 0.4, k), clamp(who.u + side * mix(13, 11, k), 1.5 - HALF, HALF - 1.5), mix(3.8, up + 0.3, k)));
      y += ((moved ? Math.min(now.y, 2.2) : 0) - y) * softly(dt, 0.4);
      set(out.at, at(who.s + mix(5, 1.9, k), who.u, mix(5, 1.75, k) + y));
      out.fov = 42;
    },
  };
}

/** A crow has picked somebody. */
function crowned(g: GameStatus, s: Surroundings): Rig {
  const { id } = factsOf(g).crow!, who = place(s, id), side = who.u > 0 ? -1 : 1;
  const crowd = standing(s, who.s + 0.6, who.s + 4.5, who.u - 2, who.u + 2, [id]), up = 1.9 + Math.min(2, crowd * 0.4);
  let y = 0;
  return {
    move(t, dt, out) {
      const k = ease(t / 2.6), now = place(s, id);
      set(out.eye, at(who.s + mix(6.6, 4.7, k), who.u + side * mix(2.6, 1.5, k), mix(up + 0.6, up, k)));
      y += (Math.min(now.y, 5) - y) * softly(dt, 0.45);
      set(out.at, at(who.s, who.u, mix(1.3, 1.05, k) + y));
      out.fov = 40;
    },
  };
}

/** From the aisle, over the heads of the people in the pews and between two pillars. */
function throughAnArch(s: number, side: number): Rig {
  const middle = middleOfBay(s - 2);
  return glide({ eye: at(middle - 2.4, side * (AISLE.pews + 1.2), 4), at: at(s - 3, side * 2, 1.4) }, { eye: at(middle + 1.8, side * (AISLE.pews + 0.2), 3.7), at: at(s, side * 2, 1.4) }, 40, 7);
}

/** Bays that have lost their upper wall, so that crows sit on the arch and one can see over it. */
const LEDGES = ([-1, 1] as const).flatMap((side) => BAYS[side].flatMap((bay, i) => (i && bay.arch === 'whole' && bay.upper === 'gone' ? [{ side, s: bayAt(i) }] : [])));
/** Up on the arches behind a row of crows, who look down at everybody as well. */
function besideTheCrows(s: number): Rig {
  const ahead = LEDGES.filter((l) => l.s > s - 4).sort((a, b) => a.s - b.s), { side, s: from } = ahead[0] ?? LEDGES.reduce((a, b) => (b.s > a.s ? b : a)), y = STOREY.arcade + 2.3, u = AISLE.pillars;
  return glide({ eye: at(from + 8.4, side * (u + 0.5), y + 0.5), at: at(Math.min(s - 1, from - 5), side * 9, 0) }, { eye: at(from + 7.4, side * u, y), at: at(Math.min(s, from - 4), side * 8, 0) }, 52, 7);
}

/** The countdown: in through the front, over everybody's heads towards the scarecrow, and round to their faces. */
function flyIn(seconds: number): Rig {
  const curve = new THREE.CatmullRomCurve3(([[-43, 8, 25], [-24, 2.5, 12.5], [-6, -3, 10.5], [10, -9, 8], [9, -7.5, 4.4]] as const).map(([s, u, y]) => set(new THREE.Vector3(), at(s, u, y))), false, 'centripetal');
  const ahead = new THREE.Vector3(), them = new THREE.Vector3();
  return {
    move(t, _dt, out) {
      const k = ease(t / (seconds - 0.4)), round = ease((t - 4.1) / 2.9), { eye } = out;
      curve.getPoint(k, eye);
      set(ahead, at(LENGTH, 0, mix(20, 13, k)));
      set(them, at(-6, 0, 1.2));
      const from = Math.atan2(ahead.x - eye.x, ahead.z - eye.z), to = Math.atan2(them.x - eye.x, them.z - eye.z), way = Math.atan2(Math.sin(to - from), Math.cos(to - from)), a = from + way * round;
      const far = mix(Math.hypot(ahead.x - eye.x, ahead.z - eye.z), Math.hypot(them.x - eye.x, them.z - eye.z), round);
      out.at.set(eye.x + Math.sin(a) * far, mix(ahead.y, them.y, round), eye.z + Math.cos(a) * far);
      out.fov = mix(62, 46, round);
    },
  };
}

/** From between its feet, as they come running. */
function dash(g: GameStatus, s: Surroundings): Rig {
  const look = new THREE.Vector3(), goal = new THREE.Vector3(), ids = factsOf(g).front.slice(0, 2);
  // On the side that they come from, so that the post isn't in the way.
  const side = ids.reduce((sum, id) => sum + place(s, id).u, 0) < 0 ? -1 : 1;
  let ready = false;
  return {
    move(t, dt, out) {
      const all = ids.map((id) => place(s, id)), first = Math.max(...all.map((p) => p.s));
      set(out.eye, at(LENGTH + 2.8 - t * 0.12, side * 3.9, 1.9));
      set(goal, at(Math.min(first, LENGTH - 1), all.reduce((a, p) => a + p.u, 0) / all.length * 0.7, 0.5));
      if (!ready) { look.copy(goal); ready = true; }
      out.at.copy(look.lerp(goal, softly(dt, 0.4)));
      // Closer to begin with, and wider as they arrive.
      out.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(4.2 / out.eye.distanceTo(out.at))), 30, 60);
    },
  };
}

export const STATUES_CAMERA: GameCamera = {
  meets: { eye: at(9, -7.5, 4.4), at: at(-6, 0, 1.2), place: PLACE },

  // All of it from over the coast road, towers and window and all, while people are called.
  invites: (seconds) => glide({ eye: at(-46, 104, 50), at: at(16, 2, 19) }, { eye: at(-50, 74, 36), at: at(14, 3, 23) }, 50, seconds),
  arrives: flyIn,

  opening(g, time) {
    const facts = factsOf(g);
    if (g.stage === 'won') return facts.wonAt === null || time > facts.wonAt + BOWS ? null : time < facts.wonAt + TOUCHES ? 'dash' : 'hat';
    if (g.part === 'rise' || g.part === 'dash') return g.part;
    // The page knows ahead of time when the music stops.
    const from = g.part === 'look' ? g.partAt : facts.stopsAt ?? Infinity;
    if (time < from - 0.1) return null;
    if (facts.look === 'feint') return 'turn';
    let sees = seesAt(facts.turns, from);
    if (facts.look === 'double' && sees !== null) {
      // It turns away, and there it is again.
      const again = facts.turns.find(([when, turn]) => when > sees! && turn < 1)?.[0] ?? Infinity;
      if (time < again - 0.2) return 'turn';
      sees = seesAt(facts.turns, again);
      if (sees === null || time < sees + GLARES) return 'again';
    }
    if (sees === null || time < sees + GLARES) return 'turn';
    if (facts.close && facts.close.from > from) return 'close';
    if (facts.crow && facts.crow.from > from) return 'crow';
    return 'stare';
  },

  part(part, g, s): GamePart {
    const facts = factsOf(g), own = { place: PLACE }, name = (id: number) => s.people[id].name;
    switch (part) {
      case 'rise': {
        const since = s.time() - g.partAt;
        return {
          ...own, caption: () => 'It only looks now and then', title: (now) => (s.time() - now.partAt < 4.2 ? { text: 'Statues', note: `${people(now.entered)}, one scarecrow` } : { text: 'Don\'t move while it looks', note: 'The first to touch it wins' }),
          rig: {
            // Everybody comes down from the sky or stands ready. Then round to what they are up against, and close to its back.
            move(t, _dt, out) {
              const age = t + since, round = ease((age - 1.9) / 1.5), near = ease((age - 3) / 2.6);
              set(out.eye, at(mix(15 + age * 0.5, 35, near), mix(-9, 2.6, near), mix(6, 9.5, near)));
              const { x, z } = out.eye, crowd = at(-6, 1, 1.5), post = at(LENGTH, 0, mix(9, HEAD.y - 0.8, near));
              // It turns on the spot, because there is nothing to see in between.
              const from = Math.atan2(crowd.x - x, crowd.z - z), to = Math.atan2(post.x - x, post.z - z), way = Math.atan2(Math.sin(to - from), Math.cos(to - from)), a = from + (way < 0 ? way : way - 2 * Math.PI) * round;
              const far = mix(Math.hypot(crowd.x - x, crowd.z - z), Math.hypot(post.x - x, post.z - z), round);
              out.at.set(x + Math.sin(a) * far, mix(crowd.y, post.y, round), z + Math.cos(a) * far);
              out.fov = mix(52, 40, near);
            },
          },
        };
      }
      case 'turn': return { ...own, caption: () => (facts.look === 'feint' ? 'Did it hear something?' : 'It is looking round'), rig: turning(g, s) };
      case 'again': return { ...own, caption: () => 'And again!', rig: face(s.random() < 0.5 ? 1 : -1) };
      case 'close': return { ...own, subjects: [facts.close!.id], caption: () => `It wants a closer look at ${name(facts.close!.id)}`, title: () => (s.time() < facts.close!.from + 2 ? { text: 'A closer look', note: `${name(facts.close!.id)} must not move` } : null), rig: noseToNose(g, s) };
      case 'crow': return { ...own, subjects: [facts.crow!.id], caption: () => `A crow likes the look of ${name(facts.crow!.id)}`, title: () => (s.time() < facts.crow!.from + 1 ? { text: 'Of all the heads', note: `${name(facts.crow!.id)} must not move` } : null), rig: crowned(g, s) };
      case 'stare': {
        const { star } = facts;
        return { ...own, subjects: star ? [star.id] : [], caption: () => (star && s.time() > star.at + 0.2 ? `${name(star.id)} is only human` : 'Nobody moves'), rig: stare(g, s) };
      }
      case 'dash': return { ...own, subjects: facts.front.slice(0, 2), caption: () => 'It is turning round!', title: () => ({ text: 'Run for it!', note: 'The first to touch it wins' }), rig: dash(g, s) };
      default: {
        const id = facts.winner!;
        return {
          ...own, subjects: [id], caption: () => 'Fair is fair',
          title: () => ({ text: name(id), note: 'touched the scarecrow first' }),
          // Up with the winner, whom it lifts onto its arm.
          rig: glide({ eye: at(LENGTH - 17, -7, 2.6), at: at(LENGTH, 0, 7) }, { eye: at(LENGTH - 19, -8.5, 12), at: at(LENGTH, -1.6, 13.8) }, 52, BOWS),
        };
      }
    }
  },

  wide(g, s) {
    const lead = leads(g, s), side = s.random() < 0.5 ? -1 : 1, kind = s.random();
    const rig = kind < 0.22
      // Along the pillars, with the whole field from the last to the first.
      ? glide({ eye: at(lead.s - 14, side * (HALF - 2.5), 8.5), at: at(lead.s * 0.6 + 8, -side * 3, 0) }, { eye: at(lead.s - 7, side * (HALF - 3), 8), at: at(lead.s * 0.6 + 14, -side * 2, 0.5) }, 52, 7)
      : kind < 0.45 && lead.s > 5 ? throughAnArch(lead.s, side)
        : kind < 0.66
          // What it would see, if it looked.
          ? glide({ eye: at(LENGTH + 10.4, side * 9, 21.5), at: at(mix(lead.s, LENGTH, 0.3) - 14, 0, 0) }, { eye: at(LENGTH + 9.4, side * 7.4, 20.4), at: at(mix(lead.s, LENGTH, 0.3) - 10, 0, 0) }, 50, 7)
          : kind < 0.85 ? besideTheCrows(lead.s)
            : glide({ eye: at(clamp(lead.s - 24, -19, LENGTH - 34), side * 9, 6.5), at: at(LENGTH - 10, 0, 6.4) }, { eye: at(clamp(lead.s - 17, -13, LENGTH - 30), side * 7, 6), at: at(LENGTH - 6, 0, 7.4) }, 46, 7);
    return {
      rig, seconds: 5 + s.random() * 1.5, place: PLACE, tagRange: 60,
      caption: (now) => { const { front, toGo } = factsOf(now); return front.length ? `${s.people[front[0]].name} is in front, with ${Math.max(1, Math.round(toGo))} metres to go` : 'Its back is turned'; },
    };
  },

  spot(spot, _g, s) {
    const [id] = spot.subjects, who = place(s, id), side = who.u > 0 ? -1 : 1;
    if (who.y > 1 || spot.kind === 'flung' || spot.kind === 'row') {
      // From the middle of the field, turning after them.
      const eye = at(clamp(who.s + 6, -14, LENGTH - 6), clamp(who.u + side * 9, 3 - HALF, HALF - 3), 3.2 + Math.min(3, standing(s, who.s, who.s + 7, Math.min(who.u, who.u + side * 9), Math.max(who.u, who.u + side * 9)) * 0.3));
      return after(s, id, eye);
    }
    return spot.kind === 'dash' ? null : ahead(s, id, side);
  },
};

/** Stays where it is and turns after somebody in the air. */
function after(s: Surroundings, id: number, eye: Vec3): Rig {
  const look = new THREE.Vector3(), goal = new THREE.Vector3();
  let ready = false, up = 0;
  return {
    move(_t, dt, out) {
      const p = s.people[id];
      // High enough to look over the hedge, for whoever comes down behind it.
      up += ((Math.abs(p.x - CROW_FIELD.x) > HALF - 1.5 ? 1 : 0) - up) * softly(dt, 0.9);
      goal.set(p.x, p.y + 0.9, p.z);
      if (!ready) { look.copy(goal); ready = true; }
      out.eye.set(eye.x, eye.y + 5.5 * up, eye.z);
      out.at.copy(look.lerp(goal, softly(dt, 0.35)));
      out.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(4.8 / Math.max(4, out.eye.distanceTo(out.at)))), 24, 54);
    },
  };
}

/** Backs away in front of somebody who is creeping, with everybody else behind them. */
function ahead(s: Surroundings, id: number, side: number): Rig {
  const now = place(s, id), rise = { y: 0, need: 0 }, along = new Dolly(now.s, 0.8), across = new Level(now.u);
  return {
    move(t, dt, out) {
      const p = place(s, id), slow = { s: along.to(p.s, dt), u: across.to(p.u, dt) };
      const eye = { s: Math.min(slow.s + 7, LENGTH - 2.6), u: clamp(slow.u + side * (2.2 + t * 0.12), 1.5 - HALF, HALF - 1.5) };
      // Only ever up: people come and go in front of the lens.
      rise.need = Math.max(rise.need, Math.min(3, standing(s, p.s + 0.6, eye.s + 1.5, Math.min(p.u, eye.u) - 1, Math.max(p.u, eye.u) + 1, [id]) * 0.4));
      rise.y += (rise.need - rise.y) * (t ? softly(dt, 1.1) : 1);
      set(out.eye, at(eye.s, eye.u, 2 + rise.y));
      set(out.at, at(slow.s - 0.6, slow.u, 1.05));
      out.fov = 42;
    },
  };
}
