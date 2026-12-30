import * as THREE from 'three';
import type { Vec3 } from '../../../shared';
import { chefAt, glareAt, sweepAt, THRONE, type CookoffFacts } from '../../games/cookoff/gaze';
import { angleOf, KITCHEN, LANES, laneOf, outOf, passAngle, polar, SHELVES, wrap } from '../../games/cookoff/kitchen';
import { SHOUTS } from '../../games/cookoff/menu';
import { OPENING } from '../../games/cookoff/cookoff';
import type { GameSpot, GameStatus } from '../../games/game';
import { TEAMS } from '../../games/paintball/field';
import { glide, Tracker, type Pose, type Rig, type Surroundings } from '../rigs';
import type { GameCamera, GamePart, GameWide } from './index';

/**
 * How the cook-off is filmed. The main camera stays with Gorgon Ramsay from above, wide enough for his whole glare and for
 * everybody who runs from it, just like it does with the beast. The second camera is down in the lanes with the cooks.
 * At the end both of them are at the stage, for the tasting.
 */

const { sin, cos, min, max } = Math;
const V = (x: number, y: number, z: number): Vec3 => ({ x: KITCHEN.x + x, y, z: KITCHEN.z + z });
const clamp = (v: number, lo = 0, hi = 1) => min(hi, max(lo, v));
const ease = (t: number) => { const k = clamp(t); return k * k * (3 - 2 * k); };
const softly = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const place = KITCHEN.name;
const COUNT = new Intl.NumberFormat('en');
const words = ['', 'One', 'Two', 'Three', 'Four', 'Five'];

/** The latest there is to know, because a shot lasts longer than he plans ahead. */
let latest: GameStatus | null = null;
const facts = () => latest!.facts as CookoffFacts;
const chef = (s: Surroundings) => chefAt(facts(), s.time());

/** As far out as a camera may go: over the lanes, but not into the stands. */
const REACH = 40.5;
/** Keeps a camera over the lanes, and above the lid if it comes near the stage. */
function within(eye: THREE.Vector3): THREE.Vector3 {
  const x = eye.x - KITCHEN.x, z = eye.z - KITCHEN.z, r = Math.hypot(x, z);
  if (r > REACH) { eye.x = KITCHEN.x + (x / r) * REACH; eye.z = KITCHEN.z + (z / r) * REACH; }
  eye.y = max(eye.y, mix(3.3, 9.5, ease((8.5 - r) / 3.5)));
  return eye;
}

/** His shout and his glare go through the camera too. */
function shaking(s: Surroundings, rig: Rig): Rig {
  return {
    move(t, dt, out) {
      rig.move(t, dt, out);
      const now = s.time(), { began } = facts(), roar = now - began - OPENING.roar;
      const k = chef(s).burn * 0.035 + (roar > 0 && roar < 1.7 ? 0.09 * Math.sin((roar / 1.7) * Math.PI) : 0);
      out.eye.x += sin(now * 47) * k * 0.6;
      out.eye.y += sin(now * 61) * k;
    },
  };
}

/** How to go round him: how high up in radians, how far off, from beginning to end, and how fast. `behind` follows his back. */
interface Course { up: number; far: readonly [number, number]; spin: number; fov: number; behind?: boolean }
const COURSES = {
  round: { up: 0.72, far: [23, 18], spin: 0.05, fov: 46 },
  high: { up: 1.02, far: [24, 27], spin: 0.04, fov: 48 },
  back: { up: 0.6, far: [15, 17], spin: 0, fov: 52, behind: true },
  low: { up: 0.42, far: [17, 14.5], spin: 0.045, fov: 48 },
} satisfies Record<string, Course>;
type CourseId = keyof typeof COURSES;
let last: CourseId | 'all' | null = null;

/** Round him on one of these courses, always with whatever he looks at in the picture. */
function roundTheChef(s: Surroundings, id: CourseId, seconds: number): Rig {
  const { up, far, spin, fov, behind }: Course = COURSES[id], c = chef(s);
  const at = new THREE.Vector3(c.x, 2, c.z), goal = new THREE.Vector3(), eye = new THREE.Vector3();
  const stand = (a: number, d: number) => within(eye.set(at.x + sin(a) * cos(up) * d, at.y + sin(up) * d, at.z + cos(a) * cos(up) * d));
  // Not with the stage and its lid between him and the lens, and rather from where his face can be seen.
  let angle = c.yaw + Math.PI, best = -Infinity;
  const way = s.random() < 0.5 ? spin : -spin;
  if (!behind) for (let i = 0; i < 12; i++) {
    const a = (i + s.random()) * (Math.PI / 6);
    let score = s.random() * 0.8 + 0.7 * cos(a - c.yaw);
    for (const t of [0, seconds]) {
      stand(a + way * t, far[0]);
      // How near the line of sight comes to the middle of the kitchen, and how much of the way is lost to the stands.
      const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz) || 1, k = clamp(((KITCHEN.x - eye.x) * dx + (KITCHEN.z - eye.z) * dz) / (d * d));
      if (k < 0.95 && Math.hypot(eye.x + dx * k - KITCHEN.x, eye.z + dz * k - KITCHEN.z) < 7) score -= 2.5;
      score -= 0.12 * max(0, far[0] * cos(up) - d);
    }
    if (score > best) [best, angle] = [score, a];
  }
  return shaking(s, {
    move(t, dt, pose) {
      const now = chef(s), g = glareAt(facts(), s.time()), k = ease(t / seconds);
      // Towards the middle between him and those he looks at.
      const lead = g ? 4.5 : 1.6, a = g ? sweepAt(g, s.time()) : now.yaw;
      at.lerp(goal.set(now.x + sin(a) * lead, 1.9, now.z + cos(a) * lead), softly(dt, 0.7));
      if (behind) angle += wrap(now.yaw + Math.PI - angle) * softly(dt, 1.6);
      pose.eye.copy(stand(angle + (behind ? 0 : way * t), mix(far[0], far[1], k)));
      pose.at.copy(at);
      pose.fov = fov;
    },
  });
}

/** The whole kitchen from the edge of the pot, slowly round it. */
function fromTheEdge(s: Surroundings, seconds: number): Rig {
  // Not from the north, where the way in would be cut off by the open lid.
  const c = chef(s), way = s.random() < 0.5 ? 1 : -1, from = angleOf(c) + (s.random() - 0.5) * 1.6;
  return {
    move(t, _dt, pose) {
      const a = from + way * t * 0.045, p = polar(REACH, a), k = t / seconds, look = polar(-3 + 4 * k, a);
      pose.eye.set(p.x, 17.5 - 2.5 * k, p.z);
      pose.at.set(look.x, 0, look.z);
      pose.fov = 56;
    },
  };
}

/** Is there nothing tall between two directions in a lane? */
const isClear = (lane: number, from: number, to: number) => !SHELVES.some((h) => h.lane === lane && Math.sign(wrap(h.a - from)) === Math.sign(wrap(to - from)) && Math.abs(wrap(h.a - from)) < Math.abs(wrap(to - from)) + 0.02);

/** Down in the lane with somebody, a few steps from them. With luck he is behind them. */
function inTheLane(s: Surroundings, id: number, o: { away: number; up: number; fov: number }): Rig | null {
  const p = s.people[id], r = outOf(p), lane = min(laneOf(r), LANES.length - 1), a = angleOf(p), c = chef(s), mid = mix(r, LANES[lane], 0.75);
  if (r > KITCHEN.wall) return null;
  let best = -Infinity, eye: Vec3 | null = null;
  for (const by of [o.away, -o.away, o.away * 1.35, -o.away * 1.35]) {
    const to = a + by / mid, q = polar(mid, to);
    if (!isClear(lane, a, to) || Math.hypot(q.x - c.x, q.z - c.z) < 4.5) continue;
    // Nobody's hat right in front of the lens, and few on the line from there.
    const dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz || 1;
    let crowd = 0;
    for (const o of s.people) {
      if (o.id === id || !o.visible || Math.abs(o.x - p.x) > 8 || Math.abs(o.z - p.z) > 8) continue;
      const k = clamp(((o.x - q.x) * dx + (o.z - q.z) * dz) / d2), off = Math.hypot(q.x + dx * k - o.x, q.z + dz * k - o.z);
      if (off < 0.8 && k < 0.8) crowd += k < 0.45 ? 1 : 0.4;
      else if (k === 0 && off < 1.3) crowd += 0.6;
    }
    // From the front, and with the chef on the far side.
    const face = cos(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw), beyond = -cos(Math.atan2(q.x - p.x, q.z - p.z) - Math.atan2(c.x - p.x, c.z - p.z));
    const score = face * 0.8 + beyond - crowd * 1.5 - Math.abs(by) * 0.05 + s.random() * 0.3;
    if (score > best) [best, eye] = [score, { ...q, y: o.up }];
  }
  if (!eye) return null;
  const from = eye, track = new Tracker(s, [id], 0.3);
  return shaking(s, {
    move(t, dt, pose) {
      pose.eye.set(from.x, from.y + t * 0.05, from.z);
      pose.at.copy(track.update(dt));
      pose.at.y += 0.15;
      // Whoever runs off gets a tighter picture.
      const d = pose.eye.distanceTo(pose.at);
      pose.fov = clamp((o.fov * o.away) / d, 24, 62) - t * 0.3;
    },
  });
}

/** Ahead of a cart and above the counters, on its way out. */
function beforeTheCart(s: Surroundings, id: number): Rig {
  const p = s.people[id], track = new Tracker(s, [id], 0.25), goal = new THREE.Vector3(), eye = new THREE.Vector3();
  let yaw = p.yaw;
  const stand = (at: THREE.Vector3) => within(goal.set(at.x + sin(yaw + 0.5) * 6.4, at.y + 2.7, at.z + cos(yaw + 0.5) * 6.4));
  eye.copy(stand(track.point));
  return {
    move(_t, dt, pose) {
      yaw += wrap(p.yaw - yaw) * softly(dt, 0.8);
      const at = track.update(dt);
      pose.eye.copy(eye.lerp(stand(at), softly(dt, 0.35)));
      pose.at.copy(at);
      pose.fov = 42;
    },
  };
}

/** What is on the serving counter of a team by now, from the kitchen side of it. */
function atTheCounter(team: number, seconds: number): Rig {
  const { dishes } = facts(), a = passAngle(team, dishes.length), one = polar(KITCHEN.pass + 7.5, a + 0.3), two = polar(KITCHEN.pass + 6, a - 0.16), at = polar(KITCHEN.pass, a);
  return glide({ eye: { ...one, y: 3.6 }, at: { ...at, y: 1.3 } }, { eye: { ...two, y: 3.2 }, at: { ...at, y: 1.3 } }, 44, seconds);
}

/** The best team so far. */
const leader = (f: CookoffFacts) => f.dishes.reduce((best, n, i) => (n > f.dishes[best] ? i : best), 0);
const dishes = (n: number) => `${COUNT.format(n)} ${n === 1 ? 'dish' : 'dishes'}`;
const teamName = (i: number) => `The ${TEAMS[i].name} team`;

/** In turn what he shouts and how it stands. */
function whatHeSays(s: Surroundings): (g: GameStatus) => string {
  const EACH = 3.6, began = s.time(), first = Math.floor(s.random() * SHOUTS.length);
  return (g) => {
    const f = g.facts as CookoffFacts, n = Math.floor((s.time() - began) / EACH), now = glareAt(f, s.time());
    if (chefAt(f, s.time()).stone > 0.4) return 'Gorgon Ramsay has seen himself in a frying pan';
    if (now && s.time() > now.hit + 0.6 && f.hits > 1) return `${COUNT.format(f.hits)} cooks turned to stone in one look`;
    if (now) return 'His snakes are hissing. Hide!';
    const best = leader(f), top = f.dishes[best];
    if (n % 2 && top) return f.dishes.length < 2 ? `${dishes(top)} so far` : f.dishes.filter((d) => d === top).length > 1 ? `The best teams are level at ${dishes(top)}` : `${teamName(best)} is ahead with ${dishes(top)}`;
    return `"${SHOUTS[(first + (n >> 1)) % SHOUTS.length]}"`;
  };
}

const OUT = OPENING.up + 0.9, CUT = OPENING.draw - 0.1, RUSHES = 3.6, STARTS = 3.4;

export const COOKOFF_CAMERA: GameCamera = {
  meets: { eye: V(3.2, 3.6, 16.5), at: V(0, 3.4, 0), place, from: V(26, 74, 92), by: V(6, 30, 40) },
  holds: true,

  opening(g, time) {
    latest = g;
    const age = time - g.partAt;
    if (g.stage !== 'playing') return null;
    switch (g.part) {
      case 'rise': return age < OUT ? 'cookoff-lid' : age < CUT ? 'cookoff-shout' : 'cookoff-teams';
      case 'cook': return age < STARTS ? 'cookoff-start' : null;
      case 'rush': return age < RUSHES ? 'cookoff-rush' : null;
      case 'stop': return 'cookoff-stop';
      case 'judge': {
        const { tastes } = facts(), n = tastes.reduce((at, t, i) => (time > t.at - 1.2 ? i : at), 0);
        return `cookoff-taste-${n}`;
      }
      default: return null;
    }
  },

  part(part, g, s): GamePart {
    latest = g;
    const age = () => s.time() - g.partAt, f = () => (latest!.facts as CookoffFacts);
    switch (part) {
      case 'cookoff-lid':
        return {
          rig: shaking(s, glide({ eye: V(3.2, 3.6, 16.5), at: V(0, 3.4, 0) }, { eye: V(1.6, 2.7, 12), at: V(0, 4.2, -1) }, 50, OUT)), place, caption: () => 'Something is moving under the lid',
          title: () => (age() > OPENING.up ? { text: 'Gorgon Ramsay', note: 'One look from him turns you to stone' } : null),
        };
      case 'cookoff-shout':
        return {
          rig: shaking(s, glide({ eye: V(-3, 3.3, 7.2), at: V(0, 5, -1.2) }, { eye: V(-2.3, 3.5, 5.6), at: V(0, 5.2, -1.2) }, 46, CUT - OUT)), place, caption: () => `"${SHOUTS[g.entered % SHOUTS.length]}"`,
          title: () => ({ text: 'Gorgon Ramsay', note: 'One look from him turns you to stone' }),
        };
      case 'cookoff-teams':
        return {
          rig: glide({ eye: V(-9, 5, 17), at: V(0, 1.6, 0) }, { eye: V(12, 19, 33), at: V(0, 0, 1) }, 52, OPENING.cook - OPENING.draw), place, caption: () => `${COUNT.format(g.entered)} cooks in the kitchen`,
          title: () => { const n = f().dishes.length; return n > 1 ? { text: `${words[n]} teams`, note: 'The team with the most dishes wins' } : n ? { text: 'Everybody for themselves', note: 'The last three standing show their dishes' } : null; },
        };
      case 'cookoff-start':
        return { rig: roundTheChef(s, 'low', 6), place, caption: () => 'Everybody is off to the pantry', title: () => ({ text: 'Get cooking', note: 'And hide when his snakes hiss' }) };
      case 'cookoff-rush':
        return {
          rig: roundTheChef(s, 'high', 6), place, caption: whatHeSays(s),
          title: () => { const { dishes: all } = f(), i = leader(f()); return { text: 'Nearly time', note: all.length < 2 ? 'He is getting faster' : all.filter((n) => n === all[i]).length > 1 ? `The best teams are level at ${dishes(all[i])}` : `${teamName(i)} is ahead with ${dishes(all[i])}` }; },
        };
      case 'cookoff-stop': {
        const { won, dishes: all } = f(), best = max(0, won), a = passAngle(best, all.length), over = polar(27, a * 0.6), level = all.filter((n) => n === all[best]).length > 1;
        const look = polar(KITCHEN.pass, a);
        return {
          rig: glide({ eye: { ...over, y: 14 }, at: { x: mix(KITCHEN.x, look.x, 0.6), y: 1, z: mix(KITCHEN.z, look.z, 0.6) } }, { eye: V(4.6, 6.6, 12.4), at: V(0, 1.9, -0.2) }, 50, 7), place,
          caption: () => (age() < 2.5 ? 'Hands off the pans' : all.length > 1 ? level ? `Level at ${dishes(all[best])}, but ${teamName(best).replace('The', 'the')} wins the tie` : `${teamName(best)} has put out ${dishes(all[best])}` : 'Three cooks go up to the stage'),
          title: () => (age() < 3 ? { text: 'Time is up', note: all.length > 1 ? level ? `Level at ${dishes(all[best])}` : `${teamName(best)} has the most dishes` : 'Three are still standing' } : null),
        };
      }
      default: {
        const n = Number(part.split('-').pop()), t = f().tastes[n], p = s.people[t.id], side = p.x > KITCHEN.x + 1 ? 1 : p.x < KITCHEN.x - 1 ? -1 : 1, x = p.x - KITCHEN.x;
        return {
          rig: glide({ eye: V(x + side * 1.7, 2.5, 7.6), at: V(x * 0.85, 3.6, 0.4) }, { eye: V(x + side * 1.2, 2.4, 6.7), at: V(x * 0.95, 3.3, 1) }, 54, 4), subjects: [t.id], place,
          caption: () => (s.time() < t.at + 0.8 ? `Gorgon Ramsay tastes the ${t.dish}` : t.verdict),
          title: () => (s.time() < t.at + 0.8 ? null : { text: t.verdict, note: `${t.dish}, by ${p.name}` }),
        };
      }
    }
  },

  wide(g, s, news): GameWide {
    latest = g;
    const seconds = 9 + s.random() * 4, shot = (rig: Rig): GameWide => ({ rig, seconds, place, tagRange: 34, caption: whatHeSays(s) });
    if (news?.kind === 'shine') return shot(roundTheChef(s, 'low', seconds));
    const chances: [CourseId | 'all', number][] = [['round', 4], ['back', 2.5], ['low', 2], ['high', 1.5], ['all', 1.2]], open = chances.filter(([id]) => id !== last);
    let luck = s.random() * open.reduce((sum, [, n]) => sum + n, 0);
    const id = (last = (open.find(([, n]) => (luck -= n) < 0) ?? open[0])[0]);
    return shot(id === 'all' ? fromTheEdge(s, seconds) : roundTheChef(s, id, seconds));
  },

  spot(spot: GameSpot, g, s) {
    latest = g;
    const [id] = spot.subjects;
    switch (spot.kind) {
      case 'cart': return beforeTheCart(s, id);
      case 'dish': return facts().dishes.length > 1 && s.random() < 0.5 && s.people[id].crew !== undefined ? atTheCounter(s.people[id].crew!, 6) : inTheLane(s, id, { away: 4.8, up: 2.7, fov: 44 });
      case 'stone': return inTheLane(s, id, { away: 4.6, up: 2.5, fov: 42 });
      case 'shine': return roundTheChef(s, 'low', 6);
      case 'taste': return closeUp(s, id);
      default: return inTheLane(s, id, { away: 4.8, up: 2.6, fov: 44 });
    }
  },

  /** With their team mates beside them and the chef behind, but only for who is on the stage. */
  winner(id, s) {
    const p = s.people[id];
    if (!latest || Math.abs(p.z - THRONE.z - 3.2) > 1 || Math.abs(p.x - KITCHEN.x) > 4) return null;
    // On this side of the serving counters, which would be in the way.
    return glide({ eye: V(-2.2, 2.3, 7.1), at: V(0, 2.5, 0.6) }, { eye: V(1.7, 2.5, 6.9), at: V(0, 2.4, 0.8) }, 66, 9);
  },
};

/** A cook on the stage and the dish in their hands. */
function closeUp(s: Surroundings, id: number): Rig {
  const p = s.people[id], side = s.random() < 0.5 ? 1 : -1;
  return {
    move(t, _dt, pose: Pose) {
      pose.eye.set(p.x + side * (1.5 - t * 0.08), p.y + 1.9, p.z + 2.9 - t * 0.06);
      pose.at.set(p.x, p.y + 1.25, p.z);
      pose.fov = 40;
    },
  };
}
