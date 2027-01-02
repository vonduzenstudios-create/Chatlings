import * as THREE from 'three';
import { SETTLEMENTS } from '../sim/country';
import { sheet } from '../sim/atlas';
import { ISLAND } from '../arena/island';
import { type Bridge, BRIDGES, onBridge } from '../bridges/plan';
import { POST } from '../sim/crowField';
import { POOL } from '../skate/pool';
import { KITCHEN } from '../games/cookoff/kitchen';
import { PARK } from '../games/paintball/field';
import { onWay } from '../sim/crown';
import { PLOTS } from '../sim/plots';
import { BANK, beside as besideIt, byMonument as B, DOJO, FOUNTAIN, over, TAVERN } from '../sim/square';
import { CANYON } from '../canyon/land';
import { pitToWorld } from '../sim/titansPit';
import { ISLE } from '../sim/isle';
import type { ProjectId } from '../sim/projects';
import { BRIDGE, SITES } from '../sim/sites';
import { YARD } from '../sneak/yard';
import type { BiomeId, FaithId, PlaceId, Vec3 } from '../../shared';
import { onShrine, SHRINES } from '../faith/shrines';
import type { Person } from '../feed';
import type { GameStatus } from '../games/game';
import { ELDER } from '../sim/places/forest';
import { CAR_SPACING, carAt, TRAIN_CARS, trainAt } from '../sim/transit';
import type { Glade } from '../wilds/land';
import { rayAt, type RayLine, rayPlace, ROOST } from '../wilds/rays';
import { clearView, type Blocker } from '../sim/world';
import type { Ground } from '../brawl/ground';
import { CLINICS, fromHouse } from '../heal/clinics';
import { groundHeight } from '../view/terrain';
import { groundBelow } from '../sim/land';
import { mostHidden, TOO_MUCH } from './apart';
import { Dolly, Level, Mover } from './steady';

/** Camera moves. A rig is asked once a frame where the camera should be. */

export interface Pose { eye: THREE.Vector3; at: THREE.Vector3; fov: number; /** Which way is up in the picture. It is set upright again before every move. */ up?: THREE.Vector3 }

export interface Rig {
  /** `t` is seconds since the shot began. Writes into `out`. */
  move(t: number, dt: number, out: Pose): void;
}

/** What the rigs may know about the world. */
export interface Surroundings {
  people: readonly Person[];
  blockers: Blocker[];
  /** The tops of the palm trees. Nobody minds them in the town's own shots, but a camera down on the beach is often among them. */
  palms: Blocker[];
  /** For shots from low down, where a barrel or a hay bale is enough to be in the way. */
  ground?: Ground;
  sun: THREE.Vector3;
  /** Game time. */
  time(): number;
  /** Extra height of someone who is still floating down. */
  lift(id: number): number;
  random(): number;
  /** The game as it stands right now. What a game's camera is handed when a shot begins never changes after that. */
  game?(): GameStatus | null;
}

/** The latest facts about the game that a shot began with. */
export function latest(g: GameStatus, s: Surroundings): GameStatus { const now = s.game?.(); return now && now.id === g.id ? now : g; }

const UPRIGHT = new THREE.Vector3(0, 1, 0.001);
const HEAD = 1.35;
const LYING = 0.5;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const approach = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

/** The middle of the group, at chest height. */
export function focusOf(s: Surroundings, ids: number[], out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0);
  for (const id of ids) { const p = s.people[id]; out.x += p.x; out.y += p.y + (p.pose === 'sleep' ? LYING : HEAD) + s.lift(id); out.z += p.z; }
  return out.divideScalar(ids.length);
}

/** Keeps up with a focus point without copying every step of it, and never lets a teleport smear across the screen. */
export class Tracker {
  private goal = new THREE.Vector3();
  private mover: Mover;
  constructor(private s: Surroundings, private ids: number[], seconds: number) { this.mover = new Mover(focusOf(s, ids, new THREE.Vector3()), seconds); }
  get point() { return this.mover.point; }
  update(dt: number) { return this.mover.to(focusOf(this.s, this.ids, this.goal), dt); }
}

export const aboveGround = (v: THREE.Vector3, by = 0.7) => { v.y = Math.max(v.y, groundBelow(v.x, v.y, v.z) + by); };

export interface OrbitOptions { angle: number; radius: number; height: number; turn: number; fov: number; push?: number; rise?: number; seconds: number }

/** A drone circling its subject, with an optional push in and rise. */
export function orbit(s: Surroundings, ids: number[], o: OrbitOptions): Rig {
  const track = new Tracker(s, ids, 0.6);
  return {
    move(t, dt, out) {
      const f = track.update(dt);
      const k = ease(t / o.seconds);
      const r = o.radius * (1 - (o.push ?? 0) * k);
      const a = o.angle + o.turn * t;
      out.at.copy(f);
      out.eye.set(f.x + Math.sin(a) * r, f.y + o.height + (o.rise ?? 0) * k, f.z + Math.cos(a) * r);
      aboveGround(out.eye);
      out.fov = o.fov;
    },
  };
}

/** Moves along with someone. `angle` is where the camera sits around them: 0 in front, π behind, π/2 beside. */
export function escort(s: Surroundings, id: number, o: { angle: number; radius: number; height: number; fov: number }): Rig {
  const track = new Tracker(s, [id], 0.55);
  let facing = s.people[id].yaw;
  const ahead = new THREE.Vector3();
  return {
    move(_t, dt, out) {
      const f = track.update(dt);
      const p = s.people[id];
      // Turn slowly, so the camera swings round corners instead of snapping.
      facing += Math.atan2(Math.sin(p.yaw - facing), Math.cos(p.yaw - facing)) * approach(dt, 1.4);
      const a = facing + o.angle;
      out.eye.set(f.x + Math.sin(a) * o.radius, f.y + o.height, f.z + Math.cos(a) * o.radius);
      aboveGround(out.eye);
      ahead.set(Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(Math.abs(o.angle) > 2 ? 2.2 : 0);
      out.at.copy(f).add(ahead);
      out.fov = o.fov;
    },
  };
}

/** A camera on a tripod that pans to follow, zooming to keep its subject the same size. */
export function tripod(s: Surroundings, ids: number[], eye: Vec3, width: number): Rig {
  const track = new Tracker(s, ids, 0.55);
  return {
    move(_t, dt, out) {
      out.eye.set(eye.x, eye.y, eye.z);
      out.at.copy(track.update(dt));
      const d = out.eye.distanceTo(out.at);
      out.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(width / d)), 14, 50);
    },
  };
}

/** A slow glide between two camera positions. */
export function glide(from: { eye: Vec3; at: Vec3 }, to: { eye: Vec3; at: Vec3 }, fov: number, seconds: number): Rig {
  const mix = (out: THREE.Vector3, a: Vec3, b: Vec3, k: number) => out.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  return {
    move(t, _dt, out) {
      const k = Math.min(1, t / seconds);
      mix(out.eye, from.eye, to.eye, k);
      mix(out.at, from.at, to.at, k);
      out.fov = fov;
    },
  };
}

/** High above, drifting around the whole town. */
export function city(angle: number, turn: number, radius: number, height: number): Rig {
  return {
    move(t, _dt, out) {
      const a = angle + turn * t;
      out.eye.set(3 + Math.sin(a) * radius, height, FOUNTAIN.z + 8 + Math.cos(a) * radius);
      out.at.set(3 - Math.sin(a) * 4, 3, FOUNTAIN.z + 8 - Math.cos(a) * 4);
      out.fov = 38;
    },
  };
}

/** Both ends of every car of a train, by its top and its wheels. */
function outlineOf(time: number, train: number): THREE.Vector3[] {
  const { s } = trainAt(time, train);
  return Array.from({ length: TRAIN_CARS }, (_, i) => carAt(s, i)).flatMap(({ x, y, z, yaw, climb }) => [-CAR_SPACING / 2, CAR_SPACING / 2].flatMap((d) => [0, 3.6].map((up) => new THREE.Vector3(x + Math.sin(yaw) * d, y + climb * d + up, z + Math.cos(yaw) * d))));
}

/** How much of the picture the train may take up, to either side and up and down. The rest is for the captions, and for the land. */
const TRAIN_FILLS = { wide: 0.84, high: 0.6 };
/** The narrowest picture that a camera has, as width for each metre of height. */
const NARROWEST = 1.4;

/**
 * Flying along beside a train, always so far off that all of it is in the picture, from the nose of the engine to the last wagon, also in a bend.
 * `from` is where the camera is, seen from the middle of the train: 0 ahead of it, π / 2 on its left. `up` is how high, in radians.
 */
export function besideTrain(s: Surroundings, train: number, o: { from: number; up: number; fov: number }): Rig {
  let way: number | null = null;
  const out = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3(), middle = new THREE.Vector3(), box = new THREE.Box3();
  const high = Math.tan((o.fov * Math.PI) / 360) * TRAIN_FILLS.high, wide = Math.tan((o.fov * Math.PI) / 360) * NARROWEST * TRAIN_FILLS.wide;
  return {
    move(t, dt, pose) {
      const time = s.time(), { yaw } = carAt(trainAt(time, train).s, 2), points = outlineOf(time, train);
      way = way === null ? yaw : way + Math.atan2(Math.sin(yaw - way), Math.cos(yaw - way)) * approach(dt, 1.6);
      const a = way + o.from + t * 0.02;
      out.set(Math.sin(a) * Math.cos(o.up), Math.sin(o.up), Math.cos(a) * Math.cos(o.up));
      side.set(Math.cos(a), 0, -Math.sin(a));
      over.crossVectors(out, side);
      box.setFromPoints(points).getCenter(middle);
      let far = 0;
      for (const p of points) {
        p.sub(middle);
        far = Math.max(far, p.dot(out) + Math.max(Math.abs(p.dot(side)) / wide, Math.abs(p.dot(over)) / high));
      }
      pose.eye.copy(middle).addScaledVector(out, far);
      aboveGround(pose.eye, 2);
      pose.at.copy(middle);
      pose.fov = o.fov;
    },
  };
}

/** Where to fly from: any side with an open view of the engine, the middle and the end for all of the way, or else null. */
export function sideOfTrain(s: Surroundings, train: number, o: { up: number; fov: number; seconds: number }): number | null {
  const now = s.time(), pose: Pose = { eye: new THREE.Vector3(), at: new THREE.Vector3(), fov: 0 };
  // Ahead of it, beside it, and behind it. Never right in line with it, where the engine hides the rest.
  const sides = [0.55, 0.9, 1.25, 1.6, 2, 2.4].flatMap((a) => [a, -a]).map((a) => ({ a: a + (s.random() - 0.5) * 0.2, luck: s.random() - Math.abs(Math.abs(a) - 1) * 0.3 })).sort((p, q) => q.luck - p.luck);
  const STEP = 0.4, steps = Math.ceil(o.seconds / STEP);
  let time = now;
  for (const { a } of sides) {
    // The very flight that it would be, because it lags behind the train in a bend.
    const rig = besideTrain({ ...s, time: () => time }, train, { ...o, from: a });
    const open = Array.from({ length: steps + 1 }, (_, n) => n * STEP).every((t, n) => {
      time = now + t;
      rig.move(t, n ? STEP : 0, pose);
      if (!openAir(s.blockers, pose.eye, 1.5)) return false;
      if (n % 5 && n < steps) return true;
      const { s: nose } = trainAt(time, train);
      return [0, 2, TRAIN_CARS - 1].every((i) => {
        const { x, y, z } = carAt(nose, i), aim = { x, y: y + 2.6, z };
        for (let u = 0.1; u < 0.95; u += 0.1) if (groundHeight(aim.x + (pose.eye.x - aim.x) * u, aim.z + (pose.eye.z - aim.z) * u) > aim.y + (pose.eye.y - aim.y) * u) return false;
        return clearView(s.blockers, pose.eye, aim);
      });
    });
    if (open) return a;
  }
  return null;
}

/** Flying along with a sky ray, off the tip of a wing and a little above it, with the land far below. `side` is 1 for its left. */
export function besideRay(s: Surroundings, line: RayLine, ray: number, side: number): Rig {
  let way: number | null = null;
  return {
    move(t, dt, out) {
      const { x, y, z, yaw } = rayPlace(rayAt(s.time(), ray, line).s, line);
      way = way === null ? yaw : way + Math.atan2(Math.sin(yaw - way), Math.cos(yaw - way)) * approach(dt, 1.2);
      const a = way + side * (0.75 + t * 0.07);
      out.eye.set(x + Math.sin(a) * 23, y + 9.5, z + Math.cos(a) * 23);
      aboveGround(out.eye, 2);
      out.at.set(x, y + 1.5, z);
      out.fov = 50;
    },
  };
}

/** Starts from wherever the camera was and flies into another rig. */
export function flyInto(from: Pose, rig: Rig, seconds: number): Rig {
  const start = { eye: from.eye.clone(), at: from.at.clone(), fov: from.fov };
  return {
    move(t, dt, out) {
      rig.move(t, dt, out);
      if (t >= seconds) return;
      const k = ease(t / seconds);
      // Turn towards the subject a little sooner than travelling there.
      out.eye.lerpVectors(start.eye, out.eye, k);
      out.at.lerpVectors(start.at, out.at, ease(t / (seconds * 0.8)));
      out.fov = start.fov + (out.fov - start.fov) * k;
      out.up?.lerp(UPRIGHT, 1 - k).normalize();
    },
  };
}

const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
/** A point at the scrapyard, as seen from its gate. */
const yard = (x: number, y: number, z: number): Vec3 => ({ ...YARD.toWorld({ x, z }), y: PLOTS.scrapyard.y + y });

/** A point on the mine's ledge, measured from its middle. */
const M = (x: number, y: number, z: number): Vec3 => V(PLOTS.mine.x + x, PLOTS.mine.y + y, PLOTS.mine.z + z);
/** Measured from the middle of the kitchen's plot. */
const K = (x: number, y: number, z: number): Vec3 => V(PLOTS.kitchen.x + x, PLOTS.kitchen.y + y, PLOTS.kitchen.z + z);
/** Measured from the middle of the forge's plot. */
const F = (x: number, y: number, z: number): Vec3 => V(PLOTS.forge.x + x, PLOTS.forge.y + y, PLOTS.forge.z + z);

/** Measured from the middle of the trade post, and of the two villages. */
const T = (x: number, y: number, z: number): Vec3 => V(PLOTS.depot.x + x, PLOTS.depot.y + y, PLOTS.depot.z + z);
const S = (x: number, y: number, z: number): Vec3 => V(PLOTS.saltmere.x + x, PLOTS.saltmere.y + y, PLOTS.saltmere.z + z);
const W = (x: number, y: number, z: number): Vec3 => V(PLOTS.barleywick.x + x, PLOTS.barleywick.y + y, PLOTS.barleywick.z + z);

/** Past the front of something that the town builds, closer and lower as it goes. */
const site = (id: ProjectId, from: number, to: number, out = 1): { from: { eye: Vec3; at: Vec3 }; to: { eye: Vec3; at: Vec3 } } => {
  const { x, y, z, yaw, h, r } = SITES[id];
  const end = (turn: number, away: number, up: number) => ({ eye: V(x + Math.sin(yaw + turn) * away, y + up, z + Math.cos(yaw + turn) * away), at: V(x, y + h * 0.4, z) });
  return { from: end(from, (r * 2 + 8) * out, h + 3), to: end(to, (r * 1.7 + 5) * out, h * 0.6 + 1.5) };
};

/** Measured from the middle of the lower stations of the two cable cars. */
const CABLE = (x: number, y: number, z: number): Vec3 => V(PLOTS.cablecar.x + x, PLOTS.cablecar.y + y, PLOTS.cablecar.z + z);
const LIFT = (x: number, y: number, z: number): Vec3 => V(PLOTS.cheeselift.x + x, PLOTS.cheeselift.y + y, PLOTS.cheeselift.z + z);
/** Measured from the middle of Gramophone Green. */
const G = (x: number, y: number, z: number): Vec3 => V(PLOTS.green.x + x, PLOTS.green.y + y, PLOTS.green.z + z);

/** In the Titans' Pit: metres to the south of its middle, up, and to the west. */
const U = (along: number, y: number, across: number): Vec3 => ({ ...pitToWorld(along, across), y });

/** In So Long Canyon: metres to the east of the middle of the rope, up from the table land, and to the south. */
const Y = (along: number, y: number, across: number): Vec3 => V(CANYON.x + along, CANYON.top + y, CANYON.z + across);

/** Measured from where the rays lie down behind the town. */
const H = (x: number, y: number, z: number): Vec3 => V(ROOST.x + x, ROOST.y + y, ROOST.z + z);
/** Measured from the middle of the dojo's hall, and from the middle of the first clinic's plot. */
const D = (x: number, y: number, z: number): Vec3 => V(DOJO.x + x, y, DOJO.z + z);
const Q = (x: number, y: number, z: number): Vec3 => V(PLOTS.clinic.x + x, y, PLOTS.clinic.z + z);
/** In front of a building that looks at the monument: metres to the right of its door, seen from inside, up, and away from it. */
const before = (b: typeof TAVERN, right: number, y: number, out: number): Vec3 => ({ ...besideIt(b, right, out), y });
/** From the gardens behind the square, down towards the gate of the first clinic. */
const ACROSS_THE_STREET = { from: { eye: Q(20, 12, 7), at: Q(4, 0, -0.5) }, to: { eye: Q(13.5, 6.4, 4), at: Q(4.5, 0.6, -1) } };
/** The clinic with this number, as people come back to life there. The others are seen over their court, from in front. */
export function backToLife(clinic: number): { from: { eye: THREE.Vector3; at: THREE.Vector3 }; to: { eye: THREE.Vector3; at: THREE.Vector3 } } {
  const site = CLINICS[clinic];
  if (!site?.court) {
    const { from, to } = ACROSS_THE_STREET, v = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);
    return { from: { eye: v(from.eye), at: v(from.at) }, to: { eye: v(to.eye), at: v(to.at) } };
  }
  const at = (right: number, up: number, out: number) => { const { x, z } = fromHouse(site, right * site.side, out); return new THREE.Vector3(x, site.plot.y + up, z); };
  return { from: { eye: at(12, 12, 27), at: at(0, 0, 8) }, to: { eye: at(6.5, 6.6, 22), at: at(-0.5, 0.8, 7) } };
}

/** Places that were measured on a sheet of their own. */
const PIER = sheet('pier').at, BULLS = sheet('bullring').at, WHALES = sheet('whalebay').at, WALLOP = sheet('wallop').at, HARBOUR = sheet('harbour').at, CHEESE = sheet('cheese').at;
/** A point beside a bridge: this share of the way over it, metres to the left, and metres above the deck. */
const beside = (b: Bridge) => (share: number, side: number, up: number): Vec3 => { const p = onBridge(b, b.length * share, side); return V(p.x, p.y + up, p.z); };
const onStone = beside(BRIDGES.gladiator);

/** At a shrine: round the court with the idol behind it, and low past those who kneel there, up to the face of it. */
const atShrine = (id: FaithId) => {
  const s = SHRINES[id], at = (right: number, up: number, out: number): Vec3 => { const { x, z } = onShrine(s, right, out); return V(x, s.plot.y + up, z); };
  return [
    { from: { eye: at(17, 12, 27), at: at(0, 4.5, -7) }, to: { eye: at(9, 7, 25), at: at(0, 5.5, -9) } },
    { from: { eye: at(-15, 2.6, 19), at: at(0, 5, -11) }, to: { eye: at(-9, 2.2, 17), at: at(0, 6.5, -11) } },
  ];
};

/** Two ends of a glide for a first look at each place. */
export const PLACE_SHOTS: Record<Exclude<PlaceId, BiomeId>, { from: { eye: Vec3; at: Vec3 }; to: { eye: Vec3; at: Vec3 } }[]> = {
  // Down towards the middle of one of the small towns. vistas.ts films all of them from every side.
  village: SETTLEMENTS.filter((s) => s.size === 3 && s.y > 1).map(({ x, y, z, id }) => {
    const from = (a: number, d: number, up: number) => V(x + Math.sin(id + a) * d, y + up, z + Math.cos(id + a) * d);
    return { from: { eye: from(0, 96, 40), at: from(0, 12, 0) }, to: { eye: from(0.35, 66, 25), at: from(0, 4, 1) } };
  }),
  pier: [
    { from: { eye: V(47, 9, 84), at: V(30, 0.5, 60) }, to: { eye: V(41, 5.5, 79), at: V(30, 1, 61) } },
    { from: { eye: V(12, 6, 74), at: V(30, 1, 60) }, to: { eye: V(19, 4, 72), at: V(30, 1.2, 61) } },
  ],
  beach: [
    { from: { eye: V(-10, 4.5, 60), at: V(10, 0, 50) }, to: { eye: V(4, 3.4, 58.5), at: V(20, 0.4, 51) } },
    { from: { eye: V(62, 7, 63), at: V(44, 0, 50) }, to: { eye: V(54, 4.5, 60), at: V(38, 0.4, 51) } },
  ],
  park: [
    // In from the sea over the last bend, to the wheel and the loop behind it.
    { from: { eye: PIER(206, 26, 122), at: PIER(262, 8, 74) }, to: { eye: PIER(222, 15, 108), at: PIER(268, 9, 76) } },
    // Through the gate at the height of whoever walks in.
    { from: { eye: PIER(240, 3.4, 33), at: PIER(243, 5, 62) }, to: { eye: PIER(240.4, 2.6, 45), at: PIER(248, 7, 70) } },
    // Along the promenade, past the stalls.
    { from: { eye: PIER(221, 4.2, 57.5), at: PIER(246, 3, 62) }, to: { eye: PIER(236, 3, 57.4), at: PIER(262, 6, 68) } },
    // Below the loop.
    { from: { eye: PIER(304, 5, 104), at: PIER(288, 7, 90) }, to: { eye: PIER(296, 3, 107), at: PIER(286, 8.5, 90) } },
  ],
  helixshrine: atShrine('helix'), duckshrine: atShrine('duck'), cheeseshrine: atShrine('cheese'),
  cablecar: [
    // Along the hall with the cabins coming in, then up after one of them to the mountain.
    { from: { eye: CABLE(-18.6, 4.2, 15.4), at: CABLE(-0.6, 4, 0.4) }, to: { eye: CABLE(-12.1, 3, 12.4), at: CABLE(3.4, 5, -4.6) } },
    { from: { eye: CABLE(-14.6, 15, -6.6), at: CABLE(19.4, 14, -23.6) }, to: { eye: CABLE(-2.6, 19, -20.6), at: CABLE(35.4, 27, -44.6) } },
  ],
  crown: [
    // In over the gate, with the lake and the palace behind it, then low along the ice.
    { from: { eye: onWay(150, -26, 44), at: onWay(-10, 0, 6) }, to: { eye: onWay(112, -10, 26), at: onWay(-40, 0, 10) } },
    { from: { eye: onWay(-6, 50, 5), at: onWay(-70, -14, 16) }, to: { eye: onWay(6, 38, 3.4), at: onWay(-72, -4, 17) } },
  ],
  cheeselift: [
    // Down to the mouse over the way in, then out after a cabin, with the castle far above it.
    { from: { eye: LIFT(13.6, 9, 26.4), at: LIFT(-0.4, 5, 2.4) }, to: { eye: LIFT(3.6, 4, 17.4), at: LIFT(-0.4, 5, 0.4) } },
    { from: { eye: LIFT(-13.4, 12, 8.4), at: LIFT(16.6, 34, -58.6) }, to: { eye: LIFT(-9.4, 17, -5.6), at: LIFT(28.6, 60, -108.6) } },
  ],
  cheese: [
    // In from the south to the castle, then all of it from the far side of the bowl.
    { from: { eye: CHEESE(-10, 78, -170), at: CHEESE(48, 74, -250) }, to: { eye: CHEESE(12, 84, -190), at: CHEESE(54, 80, -252) } },
    { from: { eye: CHEESE(-212, 62, -104), at: CHEESE(-110, 26, -224) }, to: { eye: CHEESE(-184, 56, -110), at: CHEESE(-98, 32, -224) } },
  ],
  dojo: [
    { from: { eye: D(8, 11, 24), at: D(0, 1, 8) }, to: { eye: D(-3, 7.5, 19), at: D(0, 1.4, 7) } },
    { from: { eye: D(-10, 4, 16.5), at: D(0, 1.4, 7) }, to: { eye: D(-8.5, 3, 14), at: D(2, 1.4, 7) } },
  ],
  market: [
    // Down into the aisle between two rows of stalls, and over the other pair of rows from the side of the monument.
    { from: { eye: over(69, 37.6, 7), at: over(48, 37.6, 1.2) }, to: { eye: over(62.5, 37.6, 3.6), at: over(43, 37.6, 1.4) } },
    { from: { eye: over(-55, 21, 13), at: over(-44, 38, 1.2) }, to: { eye: over(-52, 26, 9.5), at: over(-44, 38.5, 1.3) } },
  ],
  square: [
    { from: { eye: B(-14, 10, 37), at: B(0, 11, 0) }, to: { eye: B(12, 11.5, 39), at: B(0, 12, 0) } },
    { from: { eye: B(-4, 48, 56), at: B(0, 2, 0) }, to: { eye: B(27, 17, 35), at: B(0, 10, -2) } },
    // Low over the paving, with the monument against the sky and the clock tower beside it.
    { from: { eye: B(-13, 1.6, 25), at: B(1, 14, -4) }, to: { eye: B(-8, 1.8, 26.5), at: B(0.6, 15, -4) } },
    // From one end to the other, past the crescent of guild houses.
    { from: { eye: B(-44, 5, 3), at: B(-8, 9, -34) }, to: { eye: B(-29, 4, 3), at: B(6, 11, -42) } },
  ],
  station: [
    { from: { eye: V(-26, 6, 43), at: V(-12, 1.5, 33) }, to: { eye: V(-16, 4.5, 42), at: V(-9, 1.5, 33) } },
    { from: { eye: V(3, 4, 40), at: V(-12, 1.4, 33) }, to: { eye: V(-1, 3.4, 38.6), at: V(-14, 1.4, 33) } },
  ],
  tavern: [{ from: { eye: before(TAVERN, 7.5, 5, 15), at: before(TAVERN, 0, 1.4, 3) }, to: { eye: before(TAVERN, 5.5, 3, 11.5), at: before(TAVERN, 0, 1.5, 3) } }],
  kitchen: [
    // Down over the tables to the stoves, then along the cooks' faces.
    { from: { eye: K(11, 9.5, 20), at: K(0, 1, -2) }, to: { eye: K(2, 3.9, 7), at: K(0, 1.6, -5) } },
    { from: { eye: K(5, 2.5, 0), at: K(2.2, 1.35, -5) }, to: { eye: K(-4.6, 2.3, 0), at: K(-2, 1.35, -5) } },
  ],
  clinic: [
    // Over the fence and the dummies to the beds, then along the row of them.
    { from: { eye: Q(15, 7, 7.5), at: Q(0, 1, -0.5) }, to: { eye: Q(6.6, 3.1, -0.1), at: Q(-3, 0.9, -0.3) } },
    { from: { eye: Q(2.2, 2.4, 3.3), at: Q(-3.6, 0.8, 0.1) }, to: { eye: Q(2.2, 2.3, -3.3), at: Q(-3.6, 0.8, -0.1) } },
  ],
  forge: [
    // Down past the giant anvil on the roof to the smiths, then along the row of them.
    { from: { eye: F(13, 11, 17), at: F(1, 3.5, -5) }, to: { eye: F(2.5, 3.6, 6), at: F(-1.5, 1.5, -5) } },
    { from: { eye: F(3.4, 2.5, 0.6), at: F(0, 1.3, -4.6) }, to: { eye: F(-4.8, 2.3, 0.6), at: F(-2.6, 1.3, -4.6) } },
  ],
  bank: [{ from: { eye: before(BANK, 3, 5, 15), at: before(BANK, 0, 1.6, 2) }, to: { eye: before(BANK, 1.6, 3, 11), at: before(BANK, -0.2, 1.5, 2) } }],
  forest: [
    // Over the gate and the sawmill, then in under the trees towards the giant one.
    { from: { eye: V(-2, 16, -120), at: V(-20, 1, -154) }, to: { eye: V(-10, 11, -126), at: V(-20, 1, -158) } },
    { from: { eye: V(ELDER.x + 5, 1.8, ELDER.z + 9), at: V(ELDER.x, 5, ELDER.z) }, to: { eye: V(ELDER.x - 3, 2.2, ELDER.z + 8.6), at: V(ELDER.x, 3, ELDER.z) } },
    { from: { eye: V(ELDER.x + 16, 30, ELDER.z + 34), at: V(ELDER.x, 2, ELDER.z + 6) }, to: { eye: V(ELDER.x + 4, 25, ELDER.z + 28), at: V(ELDER.x, 3, ELDER.z) } },
  ],
  mine: [
    // In over the gate towards the tunnel, then along one side past the rocks.
    { from: { eye: M(-6, 9, 25), at: M(0, 1.5, -3) }, to: { eye: M(3, 5, 15), at: M(-1, 1.6, -5) } },
    { from: { eye: M(16, 4, 9), at: M(8, 1, -5) }, to: { eye: M(4.5, 2.6, 5.5), at: M(11, 1.2, -5) } },
    { from: { eye: M(-15, 6, 13), at: M(-9, 1, -3) }, to: { eye: M(-4, 3.4, 8), at: M(-11, 1.2, -4) } },
  ],
  bullring: [
    // Up the lane to the giant on the gate, and over the sand from the seats.
    { from: { eye: BULLS(-52, 17, -46), at: BULLS(-72, 12, -82) }, to: { eye: BULLS(-60, 13.5, -56), at: BULLS(-72, 13, -82) } },
    { from: { eye: BULLS(-96.6, 9, -112.2), at: BULLS(-78, 3, -98) }, to: { eye: BULLS(-91.3, 8, -118.4), at: BULLS(-76, 4, -94) } },
  ],
  whalebay: [
    // In from the sea over the whale and its key, then past its tail to the ramp, and along the racks.
    { from: { eye: WHALES(-22, 20, 138), at: WHALES(-58, 3, 108) }, to: { eye: WHALES(-34, 11, 126), at: WHALES(-62, 3, 100) } },
    { from: { eye: WHALES(-106, 6, 122), at: WHALES(-84, 5, 107) }, to: { eye: WHALES(-103, 3.4, 104), at: WHALES(-78, 4, 104) } },
    { from: { eye: WHALES(-98, 4.4, 80), at: WHALES(-78, 0.8, 66) }, to: { eye: WHALES(-96, 3.4, 68), at: WHALES(-76, 1, 60) } },
  ],
  bikeyard: [
    // Up at the penny-farthing from below, and over the ramp with it on the way.
    { from: { eye: V(-138, 1.4, 36.5), at: V(-145, 9, 20) }, to: { eye: V(-141.5, 1.8, 34.5), at: V(-145, 11, 18) } },
    { from: { eye: V(-164, 9, 34), at: V(-145, 5, 24) }, to: { eye: V(-157, 5, 30.5), at: V(-144, 6, 25) } },
  ],
  gauntlet: [
    // Up the slope to the octopus, which is asleep, then the gate from the coast road, and past the mallets towards the bell.
    { from: { eye: WALLOP(-172, 9, 136), at: WALLOP(-186, 19, 188) }, to: { eye: WALLOP(-179, 12, 148), at: WALLOP(-186, 24, 190) } },
    { from: { eye: WALLOP(-203, 4.5, 39), at: WALLOP(-186, 9, 54) }, to: { eye: WALLOP(-193, 3.6, 36), at: WALLOP(-186, 11, 56) } },
    { from: { eye: WALLOP(-172, 8, 62), at: WALLOP(-188, 3, 92) }, to: { eye: WALLOP(-178, 7, 70), at: WALLOP(-187, 6, 110) } },
  ],
  roost: [
    // Low past the people who wait, to the ray that lies there, and down from the hill over the wing.
    { from: { eye: H(-21, 3.4, 25), at: H(0, 2, 2) }, to: { eye: H(-14, 2.2, 21), at: H(0, 2.4, 2) } },
    { from: { eye: H(26, 13, 24), at: H(0, 1, 4) }, to: { eye: H(18, 7.5, 25), at: H(0, 1.5, 6) } },
  ],
  track: [
    // Down from the top of the straight stand to whoever warms up, and across the grass to the arch over the line.
    { from: { eye: V(101.4, 8.4, -9), at: V(116, 4, -30) }, to: { eye: V(102.6, 6, -16), at: V(116, 2.4, -34) } },
    { from: { eye: V(113, 5.4, -7), at: V(110, 5, -40) }, to: { eye: V(113.4, 2.8, -14), at: V(110, 4.4, -42) } },
    // From outside, with the flame in front.
    { from: { eye: V(84, 22, 40), at: V(114, 16, -10) }, to: { eye: V(92, 14, 33), at: V(116, 14, -12) } },
    // Over the houses in the north, where the track goes round behind them.
    { from: { eye: V(24, 26, -161), at: V(0, 0, -127) }, to: { eye: V(-4, 22, -159), at: V(-22, 0, -125) } },
  ],
  busstation: [
    // Along the row of buses, over the people upstairs, and from the front.
    { from: { eye: V(74, 7.5, 27), at: V(56, 2.4, 31.5) }, to: { eye: V(58, 5.6, 26.6), at: V(42, 2.4, 31.5) } },
    { from: { eye: V(27, 2.2, 28.4), at: V(44, 2, 31.4) }, to: { eye: V(30, 4.4, 27.4), at: V(46, 2.4, 31.4) } },
  ],
  green: [
    // Up the piano steps between the tuning forks, down past the shell to the record, and from the shore round the side.
    { from: { eye: G(-5, 7, 72), at: G(0, 20, 0) }, to: { eye: G(-3, 15, 46), at: G(0, 16, 0) } },
    { from: { eye: G(-44, 38, 52), at: G(0, 10, 0) }, to: { eye: G(-30, 27, 48), at: G(0, 11, 0) } },
    { from: { eye: G(56, 24, 44), at: G(0, 13, -4) }, to: { eye: G(44, 21, 54), at: G(0, 13, -4) } },
  ],
  scrapyard: [
    // In through the gate, under the sign.
    { from: { eye: yard(2.2, 3.4, 24), at: yard(0, 1.4, 0) }, to: { eye: yard(0, 2.1, 15.5), at: yard(0, 1, -2) } },
    // Over the heap, with the dog's back in front and everybody it is about to see beyond.
    { from: { eye: yard(10.5, 9.5, -14), at: yard(0, 0.4, 0) }, to: { eye: yard(6.5, 7.6, -10.5), at: yard(-0.5, 0.8, 1.5) } },
    { from: { eye: yard(-15, 8, 12), at: yard(0, 0.5, 0) }, to: { eye: yard(-14, 6.5, 2), at: yard(1, 0.5, -1.5) } },
  ],
  harbour: [
    // In from the sea past the ships, then along the quay.
    { from: { eye: HARBOUR(172, 13, 118), at: HARBOUR(118, 2, 66) }, to: { eye: HARBOUR(150, 7, 100), at: HARBOUR(118, 2.5, 66) } },
    { from: { eye: HARBOUR(90, 7, 44), at: HARBOUR(116, 2, 62) }, to: { eye: HARBOUR(101, 4.2, 46.4), at: HARBOUR(120, 1.8, 60) } },
  ],
  shipyard: [
    { from: { eye: HARBOUR(186, 9, 40), at: HARBOUR(162, 2, 52) }, to: { eye: HARBOUR(177, 5, 41.5), at: HARBOUR(160, 2, 52) } },
    { from: { eye: HARBOUR(140, 8, 76), at: HARBOUR(162, 2, 53) }, to: { eye: HARBOUR(147, 5, 72), at: HARBOUR(162, 2.4, 53) } },
  ],
  depot: [
    // From the beach over the tables, with the sea behind, and from the water along the faces.
    { from: { eye: T(9, 7.5, -14), at: T(0, 0.8, 0) }, to: { eye: T(1.5, 4.4, -10.6), at: T(-1, 1, 0) } },
    { from: { eye: T(9, 2.7, -5.4), at: T(4.5, 1.2, 1.4) }, to: { eye: T(1.6, 2.3, -5.2), at: T(-3, 1.2, 1.2) } },
    { from: { eye: T(18, 8, 14), at: T(0, 0.6, -1) }, to: { eye: T(11.5, 5.6, 13), at: T(-1, 0.8, -1) } },
  ],
  saltmere: [
    { from: { eye: S(26, 12, 26), at: S(0, 1, 0) }, to: { eye: S(13, 6, 18), at: S(0, 1.4, 0) } },
    { from: { eye: S(-8.5, 3.2, 9), at: S(0, 1.3, 3) }, to: { eye: S(-4, 2.6, 10), at: S(1, 1.4, 2) } },
  ],
  barleywick: [
    { from: { eye: W(-26, 13, 25), at: W(2, 2, -1) }, to: { eye: W(-13, 6.5, 17), at: W(1, 2, -1) } },
    { from: { eye: W(6, 3.2, 5.4), at: W(-1, 1.3, 2.6) }, to: { eye: W(-1, 2.8, 10.5), at: W(0, 1.5, 2) } },
  ],
  // Up the avenue to the front, down the nave to the scarecrow with the window behind it, and over its shoulder.
  crowfield: [
    { from: { eye: V(POST.x + 3.6, 3, POST.z + 102), at: V(POST.x, 17, POST.z + 60) }, to: { eye: V(POST.x + 1.5, 4.8, POST.z + 87), at: V(POST.x, 14, POST.z + 30) } },
    { from: { eye: V(POST.x - 15, 7, POST.z + 52), at: V(POST.x, 13, POST.z) }, to: { eye: V(POST.x - 6, 4, POST.z + 32), at: V(POST.x, 15, POST.z) } },
    { from: { eye: V(POST.x + 12, 23, POST.z - 10.5), at: V(POST.x, 4, POST.z + 26) }, to: { eye: V(POST.x + 8, 20, POST.z - 9.5), at: V(POST.x - 1, 4, POST.z + 28) } },
  ],
  splatter: [
    // Over the wall, towards the giant tin and what came out of it.
    { from: { eye: V(PARK.x - 34, 27, PARK.z + 74), at: V(PARK.x, 6, PARK.z - 20) }, to: { eye: V(PARK.x - 15, 14, PARK.z + 46), at: V(PARK.x, 11, PARK.z - 50) } },
    { from: { eye: V(PARK.x - 19, 7, PARK.z + 13), at: V(PARK.x, 2, PARK.z) }, to: { eye: V(PARK.x - 9, 5, PARK.z + 15), at: V(PARK.x, 2, PARK.z) } },
  ],
  pit: [
    // Over the low side with both titans in the picture, up at the one in the north from between the feet of the other, and out of the pit.
    { from: { eye: U(14, 34, 82), at: U(0, 15, 0) }, to: { eye: U(4, 25, 60), at: U(0, 15, 0) } },
    { from: { eye: U(47, 3, 2), at: U(-54, 16, 0) }, to: { eye: U(34, 4, 4), at: U(-54, 22, 0) } },
    { from: { eye: U(-4, 3, 16), at: U(40, 14, -4) }, to: { eye: U(-10, 6, 15), at: U(54, 23, 0) } },
  ],
  canyon: [
    // Up the river towards the arch and the two noses behind it, along the edge from high up, and down past the wall to the water.
    { from: { eye: Y(20, -44, 150), at: Y(-2, -8, 40) }, to: { eye: Y(4, -32, 118), at: Y(0, 2, 20) } },
    { from: { eye: Y(64, 34, 62), at: Y(-4, -14, -8) }, to: { eye: Y(40, 24, 66), at: Y(-4, -14, -4) } },
    { from: { eye: Y(4, 9, 30), at: Y(-1, -30, -6) }, to: { eye: Y(-3, 5, 24), at: Y(1, -46, -4) } },
  ],
  deepend: [
    { from: { eye: V(POOL.x + 62, 34, POOL.z - 74), at: V(POOL.x - 8, 9, POOL.z) }, to: { eye: V(POOL.x + 34, 25, POOL.z - 62), at: V(POOL.x - 10, 7, POOL.z + 4) } },
    { from: { eye: V(POOL.x + 30, 14.5, POOL.z - 26), at: V(POOL.x - 14, 5, POOL.z + 10) }, to: { eye: V(POOL.x + 14, 13, POOL.z - 36), at: V(POOL.x - 12, 5, POOL.z + 8) } },
  ],
  // Over the gate with its knife and fork, and down into the labyrinth.
  cookoff: [
    { from: { eye: V(KITCHEN.x + 22, 24, KITCHEN.z + 74), at: V(KITCHEN.x, 4, KITCHEN.z) }, to: { eye: V(KITCHEN.x + 8, 27, KITCHEN.z + 48), at: V(KITCHEN.x, 2, KITCHEN.z - 4) } },
    { from: { eye: V(KITCHEN.x - 27, 15, KITCHEN.z + 20), at: V(KITCHEN.x, 1, KITCHEN.z) }, to: { eye: V(KITCHEN.x - 16, 10, KITCHEN.z + 25), at: V(KITCHEN.x + 2, 1, KITCHEN.z - 4) } },
  ],
  guesthouse: [site('guesthouse', 0.7, 0.1)],
  library: [site('library', -0.6, 0.1)],
  watchtower: [site('watchtower', 0.6, -0.1)],
  skytower: [site('skytower', -0.7, 0), site('skytower', 0.8, 0.2)],
  // From over the sea, with the island beyond, and then along the deck from the sand.
  bridge: [
    { from: { eye: V(BRIDGE.x + 22, 9, 58), at: V(BRIDGE.x, 0.5, 72) }, to: { eye: V(BRIDGE.x + 15, 4.5, 64), at: V(BRIDGE.x, 1, 78) } },
    { from: { eye: V(BRIDGE.x + 6, 6, 42), at: V(BRIDGE.x, 1, 60) }, to: { eye: V(BRIDGE.x + 2.5, 3.6, 47), at: V(BRIDGE.x, 1, 66) } },
  ],
  gladiator: [
    // In from the sea to the balcony in the middle, and along the deck to the gate with the Colosseum behind it.
    { from: { eye: onStone(0.3, 46, 9), at: onStone(0.5, 0, 1) }, to: { eye: onStone(0.42, 22, 5), at: onStone(0.5, 0, 1.4) } },
    { from: { eye: onStone(0.62, 7, 5), at: onStone(1.05, 0, 4) }, to: { eye: onStone(0.74, 1.5, 3), at: onStone(1.05, 0, 6) } },
  ],
  colosseum: [
    // Up at the gate over the heads of those who stand in front of it, then down past its banners to them.
    { from: { eye: V(ISLAND.x + 15, 9, ISLAND.z - 196), at: V(ISLAND.x, 9, ISLAND.z - 160) }, to: { eye: V(ISLAND.x + 8, 4.2, ISLAND.z - 186), at: V(ISLAND.x, 9, ISLAND.z - 160) } },
    { from: { eye: V(ISLAND.x - 20, 7, ISLAND.z - 180), at: V(ISLAND.x, 3, ISLAND.z - 162) }, to: { eye: V(ISLAND.x - 12, 4, ISLAND.z - 178), at: V(ISLAND.x + 1, 2.8, ISLAND.z - 162) } },
  ],
  island: [
    { from: { eye: V(ISLE.x + 27, 11, ISLE.z + 16), at: V(ISLE.x, 1, ISLE.z) }, to: { eye: V(ISLE.x + 14, 6, ISLE.z + 15), at: V(ISLE.x, 1.4, ISLE.z) } },
    { from: { eye: V(ISLE.x - 22, 7, ISLE.z - 14), at: V(ISLE.x, 1, ISLE.z) }, to: { eye: V(ISLE.x - 9, 4.4, ISLE.z - 17), at: V(ISLE.x, 1.2, ISLE.z) } },
  ],
};

/** Into the homes of magic creatures: from the side where people arrive, over their heads, and low among the creatures. */
export const gladeShots = (homes: readonly Glade[]) => homes.flatMap(({ x, y, z, size, side: way = 0 }, i) => {
  const side = i % 2 ? 1 : -1;
  const at = (turn: number, d: number, up: number): Vec3 => V(x + Math.sin(way + turn) * d * size, y + up, z + Math.cos(way + turn) * d * size);
  return [
    { from: { eye: at(0.35 * side, 27, 11), at: V(x, y, z) }, to: { eye: at(-0.1 * side, 19.5, 6.5), at: V(x, y + 0.6, z) } },
    { from: { eye: at(1.5 * side, 11.5, 2.4), at: at(2.6 * side, 5, 0.8) }, to: { eye: at(1.05 * side, 11, 2.2), at: at(3 * side, 5, 0.8) } },
  ];
});

/** Slow runs along the faces of people busy at each place, for covering an event. */
export const FACE_SHOTS: Partial<Record<PlaceId, { from: { eye: Vec3; at: Vec3 }; to: { eye: Vec3; at: Vec3 } }[]>> = {
  pier: [
    { from: { eye: V(35.6, 2, 58), at: V(30.8, 1.4, 61) }, to: { eye: V(35.6, 1.8, 69), at: V(30.8, 1.4, 72) } },
    { from: { eye: V(24.4, 2, 71), at: V(29.2, 1.4, 67) }, to: { eye: V(24.4, 1.8, 58), at: V(29.2, 1.4, 54) } },
  ],
  beach: [
    { from: { eye: V(47, 1.2, 57), at: V(42, 0.9, 51.5) }, to: { eye: V(38, 1.2, 57), at: V(34, 0.9, 51.5) } },
    { from: { eye: V(12, 1.2, 57), at: V(17, 0.9, 51.5) }, to: { eye: V(22, 1.2, 57), at: V(26, 0.9, 51.5) } },
  ],
  dojo: [{ from: { eye: D(6, 2.1, 3.7), at: D(3, 1.3, 8) }, to: { eye: D(-5, 1.9, 3.7), at: D(-3, 1.3, 8) } }],
  market: [
    { from: { eye: over(31, 38, 2.2), at: over(36, 34.4, 1.4) }, to: { eye: over(47, 38, 2.2), at: over(52, 34.4, 1.4) } },
    { from: { eye: over(-57, 38, 2.2), at: over(-52, 34.4, 1.4) }, to: { eye: over(-41, 38, 2.2), at: over(-36, 34.4, 1.4) } },
  ],
  forge: [{ from: { eye: F(3.6, 2.2, -0.4), at: F(0.2, 1.3, -4.6) }, to: { eye: F(-6.2, 2.1, -0.4), at: F(-3.8, 1.3, -4.6) } }],
  // From between the two rows of rocks, over the front one.
  mine: [
    { from: { eye: M(5.6, 2.4, -3.6), at: M(9.4, 1.2, 1) }, to: { eye: M(15.4, 2.4, -3.4), at: M(13, 1.2, 1.2) } },
    { from: { eye: M(-5.6, 2.4, -3.6), at: M(-9.4, 1.2, 1) }, to: { eye: M(-15.4, 2.4, -3.4), at: M(-13, 1.2, 1.2) } },
  ],
};

/** The campfire on the beach, for when people sleep around it. */
export const CAMPFIRE_AT_NIGHT = { from: { eye: V(-19, 6, 61), at: V(-13, 0, 49.6) }, to: { eye: V(-9, 3.6, 57.5), at: V(-13, 0.2, 49.2) } };

/** The station from the town side, for when the train stands between it and the sea. */
export const STATION_WITH_TRAIN = { from: { eye: V(-25, 6, 24.5), at: V(-11, 1.2, 33) }, to: { eye: V(-19, 4.2, 26), at: V(-10, 1.6, 33) } };

/** Is this point clear of walls and trees? */
export function openAir(blockers: Blocker[], p: Vec3, margin = 0.5): boolean {
  return !blockers.some((b) => {
    if (!(p.x > b.x0 - margin && p.x < b.x1 + margin && p.z > b.z0 - margin && p.z < b.z1 + margin && p.y < b.h + margin && p.y > (b.from ?? -Infinity) - margin)) return false;
    if (!b.askew) return true;
    // It stands askew, and there is room beside it.
    const { x, z, sin, cos, w, d } = b.askew, dx = p.x - x, dz = p.z - z;
    return Math.abs(dx * cos - dz * sin) < w / 2 + margin && Math.abs(dx * sin + dz * cos) < d / 2 + margin;
  });
}

/** How many people would stand between the camera and its subject. */
export function inFront(others: Person[], f: THREE.Vector3, angle: number, radius: number, height: number): number {
  const dx = Math.sin(angle), dz = Math.cos(angle);
  let count = 0;
  for (const o of others) {
    const along = (o.x - f.x) * dx + (o.z - f.z) * dz;
    const beside = Math.abs((o.x - f.x) * dz - (o.z - f.z) * dx);
    // The line of sight rises towards the camera, and passes over heads that are far enough below it.
    const lineHeight = f.y + (height * along) / radius;
    // Someone right in front of the lens hides far more than someone next to the subject.
    if (along > 0.4 && along < radius + 0.6 && beside < 0.75 && lineHeight < o.y + 2.1) count += along > radius * 0.5 ? 2 : 1;
  }
  return count;
}

/** Is there no hill between the two? Right beside either of them the ground is never in the way: there it is only rougher than it looks from afar. */
export function overLand(a: Vec3, b: Vec3): boolean {
  const far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), steps = Math.ceil(far / 1.5);
  for (let k = 1; k < steps; k++) { const u = k / steps; if (groundHeight(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) > a.y + (b.y - a.y) * u) return false; }
  return true;
}

/** Can everyone in the shot be seen from here? `hills`: also past the land itself. */
export function seesAll(s: Surroundings, eye: Vec3, ids: number[], hills = true): boolean {
  return ids.every((id) => {
    const p = s.people[id], head = { x: p.x, y: p.y + HEAD + s.lift(id), z: p.z };
    return clearView(s.blockers, eye, head) && (!hills || overLand(eye, head));
  });
}

/**
 * Finds the best side to film someone from: an open view for the whole shot, their face rather than
 * their back, sunlight on them, and a little chance. Returns null if there is no clear side.
 */
export function bestAngle(s: Surroundings, ids: number[], radius: number, height: number, opts: { turn?: number; seconds?: number; push?: number; rise?: number; face?: number } = {}): number | null {
  const f = focusOf(s, ids, new THREE.Vector3());
  const p = s.people[ids[0]];
  const turn = (opts.turn ?? 0) * (opts.seconds ?? 0);
  const eye = new THREE.Vector3();
  const later = new THREE.Vector3(f.x + Math.sin(p.yaw) * p.speed * 4, f.y, f.z + Math.cos(p.yaw) * p.speed * 4);
  const bystanders = s.people.filter((o) => o.visible && !ids.includes(o.id) && Math.hypot(o.x - f.x, o.z - f.z) < radius + 1);
  const all = ids.map((id) => s.people[id]), line = ids.length === 2 ? Math.atan2(all[1].x - p.x, all[1].z - p.z) : 0;
  let best: number | null = null, bestScore = -Infinity;
  for (let i = 0; i < 20; i++) {
    const a = ((i + s.random()) / 20) * Math.PI * 2;
    const open = [0, 0.25, 0.5, 0.75, 1].every((k) => {
      const from = k && p.speed ? later : f;
      const r = radius * (1 - (opts.push ?? 0) * k);
      eye.set(from.x + Math.sin(a + turn * k) * r, from.y + height + (opts.rise ?? 0) * k, from.z + Math.cos(a + turn * k) * r);
      aboveGround(eye);
      return openAir(s.blockers, eye) && seesAll(s, eye, k && p.speed ? [] : ids) && clearView(s.blockers, eye, from) && (!k || !p.speed || overLand(eye, from));
    });
    if (!open) continue;
    // Side on to a pair, and never so that one of them hides another.
    const facing = Math.cos(a - (ids.length === 2 ? line : p.yaw));
    const merged = all.length > 1 && !p.speed && [0, 1].some((k) => mostHidden(eye.set(f.x + Math.sin(a + turn * k) * radius, f.y + height, f.z + Math.cos(a + turn * k) * radius), all) > TOO_MUCH) ? 3 : 0;
    const score = (ids.length === 2 ? -Math.abs(facing) : facing) * (opts.face ?? 0.8)
      - Math.min(2, inFront(bystanders, f, a, radius, height) * 0.7) - merged
      + (Math.sin(a) * s.sun.x + Math.cos(a) * s.sun.z) * 0.5 + s.random() * 0.7;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}

/** Somebody who has just gone down stays in the picture for so long, because that is what everybody was waiting for. */
const LINGERS = 2;
/** Further apart than this, people would be too small in one picture. With more than six of them it is about all of them rather than about each. */
const TOO_FAR_APART = [38, 46];
/** How steeply it may look down on them, and the seconds that somebody may be hidden before it goes round whatever they are behind. */
const HEIGHTS = [0.2, 0.36, 0.55, 0.8, 1.05, 1.3], HIDES = 0.4;
/** The closest that it comes, with room round them for whatever is about to hit them. */
const ROOM_ROUND = 8.6;

/**
 * Everybody who can still win in one picture, however many are left of them, from a side where nothing hides them.
 * It comes closer as they get fewer, and backs away when they run apart. Null if they are too far apart for that.
 * It is meant for an end that comes so quickly that there is no time to cut from one of them to the next.
 */
export function everyone(s: Surroundings, who: () => number[], o: { fov?: number; lowest?: number } = {}): (Rig & { shows(): number[] }) | null {
  const fov = o.fov ?? 46, first = who().filter((id) => s.people[id].visible);
  if (!first.length) return null;
  const gone = new Map<number, number>();
  let now = 0, last = first;
  const shown = () => [...last, ...[...gone].filter(([id, since]) => now - since < LINGERS && !last.includes(id) && s.people[id].visible).map(([id]) => id)];
  const middleOf = (ids: number[], out: THREE.Vector3) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y = 0;
    for (const id of ids) { const p = s.people[id]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); y += p.y; }
    return out.set((x0 + x1) / 2, y / ids.length + 1, (z0 + z1) / 2);
  };
  const apartOf = (ids: number[]) => Math.max(0, ...ids.map((a) => Math.max(...ids.map((b) => Math.hypot(s.people[a].x - s.people[b].x, s.people[a].z - s.people[b].z)))));
  if (apartOf(first) > TOO_FAR_APART[first.length > 6 ? 1 : 0]) return null;

  const high = Math.tan((fov * Math.PI) / 360) * 0.6, wide = Math.tan((fov * Math.PI) / 360) * NARROWEST * 0.78;
  const out = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3(), d = new THREE.Vector3();
  const look = (a: number, up: number) => { out.set(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)); side.set(Math.cos(a), 0, -Math.sin(a)); over.crossVectors(out, side); };
  /** How far back it takes to have all of them in the picture, head and feet. */
  const awayFrom = (ids: number[], middle: THREE.Vector3) => Math.max(ROOM_ROUND, ...ids.flatMap((id) => [-0.1, 2.1].map((y) => {
    const p = s.people[id];
    d.set(p.x, p.y + y, p.z).sub(middle);
    return d.dot(out) + Math.max((Math.abs(d.dot(side)) + 1) / wide, Math.abs(d.dot(over)) / high);
  })));

  const middle = middleOf(first, new THREE.Vector3()), eye = new THREE.Vector3(), goal = new THREE.Vector3(), lowest = o.lowest ?? 0;
  /** How good a picture of them it would be from there. Every one of them who can't be seen costs more than anything else, and the first of them twice as much. */
  const worth = (ids: number[], at: THREE.Vector3, others: Person[], angle: number, up: number) => {
    look(angle, up);
    const far = awayFrom(ids, at);
    aboveGround(eye.copy(at).addScaledVector(out, far));
    if (!openAir(s.blockers, eye)) return -Infinity;
    const seen = (ids.filter((id) => seesAll(s, eye, [id])).length + (seesAll(s, eye, [ids[0]]) ? 1 : 0)) / (ids.length + 1), [a, b] = ids.map((id) => s.people[id]);
    // Side on to two of them, and otherwise into their faces.
    const facing = ids.length === 2 ? Math.abs(Math.sin(angle - Math.atan2(b.x - a.x, b.z - a.z))) * 0.9 : ids.reduce((sum, id) => sum + Math.cos(angle - s.people[id].yaw), 0) / ids.length * 0.5;
    return seen * 8 + facing - (mostHidden(eye, ids.map((id) => s.people[id])) > TOO_MUCH ? 3 : 0) - Math.min(2, inFront(others, at, angle, far, Math.sin(up) * far) * 0.4) - Math.max(0, up - 0.36) * 2.2 + (Math.sin(angle) * s.sun.x + Math.cos(angle) * s.sun.z) * 0.4;
  };
  const near = (ids: number[], at: THREE.Vector3) => s.people.filter((p) => p.visible && !ids.includes(p.id) && Math.hypot(p.x - at.x, p.z - at.z) < 45);
  let best = { score: -Infinity, angle: 0, up: 0.5 };
  const others = near(first, middle);
  for (const level of HEIGHTS) for (let i = 0; i < 16; i++) {
    const angle = ((i + s.random()) / 16) * Math.PI * 2, up = Math.max(level, lowest), score = worth(first, middle, others, angle, up) + s.random() * 0.4;
    if (score > best.score) best = { score, angle, up };
  }
  look(best.angle, best.up);
  const track = new Mover(middle, 0.8, 40), away = new Level(awayFrom(first, middle), 1), turn = (s.random() < 0.5 ? -1 : 1) * 0.02;
  // When something gets in the way, it goes round or over that, instead of leaving it to a cut. The turn is over 180 degrees at most.
  const round = new Dolly(best.angle, 0.8, 9), rise = new Dolly(best.up, 0.8, 9);
  let hidden = 0, checks = 0;
  return {
    shows: shown,
    move(t, dt, pose) {
      now = t;
      const next = who().filter((id) => s.people[id].visible);
      for (const id of last) if (!next.includes(id)) gone.set(id, t);
      // With nobody left, it stays where it was.
      if (next.length) last = next;
      const ids = shown(), to = track.to(middleOf(ids, middle), dt);
      best.angle += turn * dt;
      hidden = t && (!last.every((id) => seesAll(s, pose.eye, [id])) || mostHidden(pose.eye, last.map((id) => s.people[id])) > TOO_MUCH) ? hidden + dt : 0;
      if (hidden > HIDES && t > checks) {
        checks = t + 1;
        middleOf(last, goal);
        const around = near(last, goal);
        let found = { score: worth(last, goal, around, best.angle, best.up) + 1.5, angle: best.angle, up: best.up };
        for (const level of HEIGHTS) for (let by = -7; by <= 7; by++) {
          const angle = best.angle + by * 0.2, up = Math.max(level, lowest), score = worth(last, goal, around, angle, up) - Math.abs(by) * 0.12 - Math.abs(up - best.up) * 0.8;
          if (score > found.score) found = { score, angle, up };
        }
        best = found;
      }
      look(round.to(best.angle, dt), rise.to(best.up, dt));
      pose.eye.copy(to).addScaledVector(out, away.to(awayFrom(ids, to), dt));
      aboveGround(pose.eye);
      pose.at.copy(to);
      pose.fov = fov;
    },
  };
}
