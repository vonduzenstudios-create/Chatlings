import * as THREE from 'three';
import type { GameSpot, GameStatus } from '../../games/game';
import { WORDS } from '../../games/tomato/kinds';
import { angleOf, at, FOUNT, fromMiddle, giantAt, GIANT, HEAP, heapOf, lorryAt, turnTo, WASHES, YARD, type TomatoFacts } from '../../games/tomato/yard';
import { clearView } from '../../sim/world';
import { aboveGround, bestAngle, glide, openAir, orbit, seesAll, type Rig, type Surroundings } from '../rigs';
import { Level } from '../steady';
import type { GameCamera, GamePart, GameWide } from '.';

/** How the tomato fight is filmed: the lorries skidding in, the rush for the heaps, the whole square from the sea side, and single throws from close by. */

const PLACE = 'Town square';
const V = (x: number, y: number, z: number) => ({ x, y, z });
const factsOf = (g: GameStatus) => g.facts as TomatoFacts;
const n = (v: number) => v.toLocaleString('en');
const latest = (g: GameStatus) => factsOf(g).lorries.at(-1)!;

/** Seconds before a load comes down that the camera cuts from the street to the heap. */
const CUTS = 1.1;
/** How long the main camera stays with the rush for the heaps, and with the mess after the giant one has burst. */
const RUSH = 4.2, MESS = 3;
/** From the middle of the fountain to the front of the town hall, less some room. */
const HALL = 11.6;
/** The title makes way for the giant tomato after so many seconds. */
const RUN_TITLE = 2.6;

export const TOMATO_CAMERA: GameCamera = {
  meets: { eye: V(6, 8, 23), at: V(0, 2, -4), place: PLACE },

  opening(g, time) {
    const f = g.facts as TomatoFacts | null;
    if (!f) return null;
    if (g.stage === 'won') return f.washAt !== null && time > f.washAt - 0.3 && time < f.washAt + WASHES.after + WASHES.takes ? 'wash' : null;
    if (g.stage !== 'playing') return null;
    const tips = f.lorries.length ? latest(g).at - CUTS : Infinity;
    switch (g.part) {
      case 'lorries': return time < f.lorries[0].at - CUTS ? 'lorries' : 'tips';
      case 'grab': return time < g.partAt + RUSH ? 'grab' : null;
      case 'empty': return 'empty';
      case 'refill': return time < tips ? 'again' : 'refill';
      case 'giant': return !f.giant || time < f.giant.at - 1.6 ? 'giant' : time < f.giant.burstsAt ? 'rolls' : time < f.giant.burstsAt + MESS ? 'burst' : null;
      default: return null;
    }
  },

  part(part, g, s): GamePart {
    const own = { place: PLACE }, f = factsOf(g), many = n(g.entered), w = WORDS[f.kind];
    switch (part) {
      // From over people's heads, down the street that the first one comes along.
      case 'lorries': return {
        ...own, caption: () => `Here come the ${w.things}`, title: () => ({ text: w.title, note: 'Everybody throws at everybody' }),
        rig: skids(g, s),
      };
      case 'tips': return { ...own, caption: () => 'A whole lorry load, for each side of the square', rig: heapShot(f.lorries[0].side, 5) };
      case 'grab': return {
        ...own, caption: () => `${many} people are running for the ${w.things}`, title: () => ({ text: `${many} people, two heaps`, note: `Three ${w.hit[1]} and you are out` }),
        rig: glide({ eye: V(-9, 24, 33), at: V(0, 0, -6) }, { eye: V(5, 17, 27), at: V(0, 0, -7) }, 52, RUSH + 1),
      };
      case 'empty': return {
        ...own, caption: () => 'There is nothing left to throw', title: () => ({ text: `Out of ${w.things}`, note: `${n(g.left)} are still in it` }),
        rig: glide({ eye: V(-6, 5.8, 17), at: V(0, 0.8, 1) }, { eye: V(5, 4.8, 15), at: V(1, 0.8, 1) }, 46, 5),
      };
      case 'again': return { ...own, caption: () => 'One more lorry is on its way', title: () => ({ text: `More ${w.things}!`, note: 'Whoever is there first gets the most' }), rig: skids(g, s) };
      case 'refill': return { ...own, caption: () => 'Those who came first are somewhere under there', rig: heapShot(latest(g).side, 4.5) };
      case 'giant': return { ...own, caption: () => 'What does this one have on the back?', rig: skids(g, s) };
      case 'rolls': return { ...own, caption: () => `A ${w.giant} is rolling round the monument`, title: () => (s.time() < f.giant!.at + RUN_TITLE ? { text: 'Run!', note: `That ${w.giant} weighs two tons` } : null), rig: chase(g, s) };
      case 'burst': return { ...own, caption: () => 'There it goes', rig: burst(g) };
      default: return {
        ...own, caption: () => w.wash,
        rig: glide({ eye: V(-16, 20, 40), at: V(0, 6, -9) }, { eye: V(-5, 34, 50), at: V(0, 3, -9) }, 52, WASHES.after + WASHES.takes + 0.5),
      };
    }
  },

  wide(g, s): GameWide {
    const two = g.part === 'duel' && g.spots.find((o) => o.kind === 'last-two');
    if (two) return { seconds: 7, place: PLACE, tagRange: 14, caption: () => two.caption, rig: fence(s, two.subjects) };
    const { hold } = factsOf(g), reach = Math.max(8, hold.r);
    // From the south, where the square is open. The monument is 31 m high, so somewhat to one side of it.
    const high = s.random() < 0.4, away = 11 + reach * (high ? 0.75 : 0.95), height = high ? 9 + reach * 0.8 : 4.5 + reach * 0.32;
    const mx = YARD.x + (hold.x - YARD.x) * 0.4, mz = YARD.z + (hold.z - YARD.z) * 0.4, eye = new THREE.Vector3();
    /** Nothing round the lens, and the middle of the fight in sight. */
    const open = (a: number) => openAir(s.blockers, eye.set(mx + Math.sin(a) * away, height, mz + Math.cos(a) * away), 1.5) && clearView(s.blockers, eye, V(hold.x, 2, hold.z));
    const luck = () => (s.random() < 0.5 ? -1 : 1) * (0.35 + s.random() * 0.7), tries = Array.from({ length: 8 }, luck), start = tries.find((a) => open(a) && open(a - Math.sign(a) * 0.3)) ?? tries[0], turn = -Math.sign(start) * 0.045;
    return {
      seconds: 6 + s.random() * 2, place: PLACE, tagRange: 60,
      caption: (now) => `${n(now.left)} of ${n(now.entered)} are still in it`,
      rig: {
        move(t, _dt, out) {
          const a = start + turn * t, x = mx, z = mz;
          out.eye.set(x + Math.sin(a) * away, height - t * 0.15, z + Math.cos(a) * away);
          out.at.set(x, 0.4, z + 1);
          out.fov = 48;
        },
      },
    };
  },

  climax: (c, _g, s) => (c.ids.length === 2 ? { place: PLACE, caption: (now) => now.spots.find((o) => o.kind === 'last-two')?.caption ?? 'One of them has had enough', rig: fence(s, c.ids) } : null),

  spot(spot, _g, s) {
    const [first] = spot.subjects;
    switch (spot.kind) {
      case 'last-two': return fence(s, spot.subjects);
      case 'throw': case 'revenge': return shoulder(s, spot.subjects) ?? round(s, [first], 6.6, 2);
      case 'gang': return round(s, [first], 9, 3.2, 0.1);
      case 'bath': case 'dash': return round(s, [first], 7.6, 2.9, 0.15);
      case 'flat': case 'buried': case 'slip': case 'out': return round(s, [first], 6.6, 2.5, 0.15);
      case 'sore': return round(s, [first], 5.6, 1.5, 0.1);
      case 'splat': case 'umbrella': return round(s, [first], 6.2, 1.7, 0.15);
      case 'last': case 'busy': return round(s, [first], 7.2, 2, 0.1);
      default: return null;
    }
  },
};

/** Circles them slowly. In a crowd it goes up, so that nobody's head is in the way, but not as far as the strings of lights. */
function round(s: Surroundings, ids: GameSpot['subjects'], radius: number, low: number, push = 0.15): Rig | null {
  const p = s.people[ids[0]], near = s.people.filter((o) => o.visible && o.pose !== 'slump' && Math.hypot(o.x - p.x, o.z - p.z) < radius + 1).length;
  const height = Math.min(4.3, low + Math.max(0, near - 4) * 0.3), turn = (s.random() < 0.5 ? -1 : 1) * 0.07;
  const angle = bestAngle(s, ids, radius, height, { turn, seconds: 6, push, face: 0.9 });
  return angle === null ? null : orbit(s, ids, { angle, radius, height, turn, fov: 44, push, seconds: 7 });
}

/** Is somebody's head in front of the lens? */
const crowded = (s: Surroundings, eye: THREE.Vector3, but: number[]) => s.people.some((p) => p.visible && !but.includes(p.id) && Math.hypot(p.x - eye.x, p.z - eye.z) < 1.5);

/** Behind one of them, past their shoulder at the other. */
function shoulder(s: Surroundings, [a, b]: number[]): Rig | null {
  const back = s.random() < 0.35, [near, far] = back ? [b, a] : [a, b];
  if (far === undefined) return null;
  const place = (side: number, out: THREE.Vector3) => {
    const p = s.people[near], q = s.people[far], to = Math.atan2(q.x - p.x, q.z - p.z);
    return out.set(p.x - Math.sin(to) * 4.3 + Math.cos(to) * side * 1.5, p.y + 2.6, p.z - Math.cos(to) * 4.3 - Math.sin(to) * side * 1.5);
  };
  const eye = new THREE.Vector3(), goal = new THREE.Vector3(), at = new THREE.Vector3(), aim = new THREE.Vector3();
  const side = [1, -1].find((k) => { place(k, eye); return fromMiddle(eye) > FOUNT.step + 1.1 && seesAll(s, eye, [near, far]) && !crowded(s, eye, [near, far]); });
  if (side === undefined) return null;
  const look = (out: THREE.Vector3) => { const p = s.people[near], q = s.people[far]; return out.set(p.x + (q.x - p.x) * 0.62, p.y + 1.05, p.z + (q.z - p.z) * 0.62); };
  look(at);
  return {
    move(_t, dt, out) {
      const k = 1 - Math.exp(-dt / 0.8);
      eye.lerp(place(side, goal), k);
      at.lerp(look(aim), k);
      out.eye.copy(eye);
      aboveGround(out.eye);
      out.at.copy(at);
      out.fov = 48;
    },
  };
}

/** Follows a lorry up the street, round the corner in a skid, and backwards into the square. The title covers the lower third, so it stays above that. */
function skids(g: GameStatus, s: Surroundings): Rig {
  const trip = g.part === 'lorries' ? factsOf(g).lorries[0] : latest(g), { side } = trip, aim = new THREE.Vector3(), goal = new THREE.Vector3();
  const look = (out: THREE.Vector3) => { const l = lorryAt(trip, s.time()); return out.set(l?.x ?? side * 46, -0.6, l?.z ?? 26); };
  look(aim);
  return {
    move(t, dt, out) {
      const k = Math.min(1, t / 5), e = k * k * (3 - 2 * k);
      aim.lerp(look(goal), 1 - Math.exp(-dt / 0.25));
      out.eye.set(side * (20 - 7 * e), 7 - 0.8 * e, 25 - 17 * e);
      out.at.copy(aim);
      out.fov = 46;
    },
  };
}

/** From the side at the back of a lorry, while everything comes out of it. */
function heapShot(side: -1 | 1, seconds: number): Rig {
  const { x, z } = heapOf(side);
  return glide({ eye: V(x - side * 6, 5.2, z + 14), at: V(x + side * 1.8, 2, z) }, { eye: V(x - side * 9, 4.4, z + 10.5), at: V(x + side * 0.6, 1.5, z) }, 48, seconds);
}

/** What is left of it, and of everybody who was near. */
function burst(g: GameStatus): Rig {
  const giant = factsOf(g).giant!, end = giant.side * (Math.PI / 2) + giant.way * giant.laps * Math.PI * 2;
  const eye = at(end + giant.way * 0.8, 12.6), later = at(end + giant.way * 0.66, 13.2), aim = at(end, GIANT.ring + 0.6);
  return glide({ eye: V(eye.x, 6, eye.z), at: V(aim.x, 1, aim.z) }, { eye: V(later.x, 7, later.z), at: V(aim.x, 0.4, aim.z) }, 56, MESS);
}

/** How far ahead of it the camera goes, in radians. */
const AHEAD = 0.95;
/** From the edge of the fountain, ahead of the giant tomato, so that it comes towards the camera with everybody running before it. */
function chase(g: GameStatus, s: Surroundings): Rig {
  const giant = factsOf(g).giant!, from = giant.side * (Math.PI / 2), to = from + giant.way * giant.laps * Math.PI * 2;
  let a = from + giant.way * AHEAD;
  const now = new THREE.Vector3(), aim = new THREE.Vector3();
  let begun = false;
  return {
    move(_t, dt, out) {
      const time = s.time(), p = giantAt(giant, time), rolling = p ? p.angle : time < giant.at ? from : to;
      a += (rolling + giant.way * AHEAD - a) * (1 - Math.exp(-dt / 0.45));
      const q = at(a, FOUNT.step + 1), m = p ?? at(rolling, time < giant.at ? HEAP.x : GIANT.ring);
      // Below its middle, because the title covers the lower third of the picture.
      aim.set(m.x, YARD.y + 1, m.z);
      if (!begun) now.copy(aim);
      begun = true;
      now.lerp(aim, 1 - Math.exp(-dt / 0.3));
      out.eye.set(q.x, 4.6, q.z);
      out.at.copy(now);
      out.fov = 62;
    },
  };
}

/**
 * The last two on the step of the fountain, from outside, so that both can be seen in front of the monument. However far round they chase
 * each other, it stands where it has one of them on the left and the other on the right.
 */
function fence(s: Surroundings, ids: number[]): Rig {
  const [first, second] = ids.map((id) => () => angleOf(s.people[id]));
  const high = 1.6 + s.random() * 1.6, now = () => { const p = first(), by = turnTo(p, second()); return { a: p + by / 2, half: Math.abs(by) / 2 }; };
  let { a, half } = now(), up: Level | null = null, need = 0;
  return {
    move(_t, dt, out) {
      const next = now(), k = 1 - Math.exp(-dt / 0.9);
      // With the fountain right between them both sides are as good, so it stays on the one that it is on.
      if (next.half > 1.1 && Math.abs(turnTo(a, next.a)) > Math.PI / 2) { next.a += Math.PI; next.half = Math.PI / 2; }
      a += turnTo(a, next.a) * k;
      half += (next.half - half) * k;
      const wide = FOUNT.step * Math.sin(Math.min(Math.PI / 2, half)) + 2, near = FOUNT.step * Math.cos(half) * 0.9;
      // The town hall is close by in the north. There it stays nearer, with a wider lens.
      const most = Math.cos(a) < -0.05 ? HALL / -Math.cos(a) : Infinity, far = Math.min(most, Math.max(FOUNT.step + 7.6, near + wide / 0.58)), eye = at(a, far), aim = at(a, near);
      // Higher up while there is half a fountain between them, to see over its edge, and over the roof of a market stall as it goes past behind it.
      const low = YARD.y + high + 0.6 + Math.max(0, half - 0.6) * 4.4, top = low + 6, open = () => openAir(s.blockers, out.eye) && seesAll(s, out.eye, ids);
      out.eye.set(eye.x, low, eye.z);
      while (out.eye.y < top && !open()) out.eye.y += 0.75;
      need = out.eye.y < top ? out.eye.y : low;
      up ??= new Level(need, 0.7);
      out.eye.y = up.to(need, dt);
      out.at.set(aim.x, YARD.y + 1.25, aim.z);
      out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(wide / (far - near) / 1.37)), 46, 72);
    },
  };
}
