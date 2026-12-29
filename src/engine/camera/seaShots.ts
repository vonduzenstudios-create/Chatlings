import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { type Hull, HULLS, type ShipType } from '../../models/ships/hulls';
import { type ArmStatus, armLine, headAt } from '../sea/arms';
import { type Attitude, onShip, SEA_LEVEL, SLIP } from '../sea/charts';
import { attitudeById, type FightStatus, PIRATE_SHIP, sideBySide } from '../sea/fight';
import type { Scene, SeaStatus } from '../sea/sea';
import { attitudeOf, SINKS_IN } from '../sea/ships';
import type { Person } from '../feed';
import type { Rig, Surroundings } from './rigs';

/**
 * How ships and what happens on them are filmed. Nearly every camera sails along: it is placed in the ship's own terms,
 * with x to the ship's left, y up from the water and z towards the bow, and floats steadily beside a ship that rolls.
 */

/** What there is to know about the sea. Asked again every frame, because a ship may get other orders during a shot. */
export type Chart = () => { sea: SeaStatus; time: number };

export type FightPart = 'sea-sighted' | 'sea-foe' | 'sea-wide' | 'sea-star' | 'sea-deck' | 'sea-high' | 'sea-over' | 'sea-lost';

/** The order in which a fight is shown. It keeps coming back to whoever does the most. */
const RUNNING_ORDER: FightPart[] = ['sea-wide', 'sea-star', 'sea-deck', 'sea-foe', 'sea-star', 'sea-high'];
/** Stay on the last blow for a moment. */
export const LAST_BLOW = 1.4;
/** Seconds of the approach before the camera goes to see who is coming. */
const FIRST_SIGHT = 6;

/** What to show next, after this many shots of the fight itself. */
export function fightPart(f: FightStatus, shown: number, time: number): FightPart {
  if (f.phase === 'sighted') return time - f.phaseAt < FIRST_SIGHT ? 'sea-sighted' : 'sea-foe';
  if (f.phase === 'over') return f.result === 'won' ? 'sea-over' : 'sea-lost';
  return RUNNING_ORDER[shown % RUNNING_ORDER.length];
}

/** Two ends of a slow move. Lengths are in ship's lengths, so that a small ship fills the picture as well as a large one. */
interface Move { from: Vec3; to: Vec3; at: Vec3; and?: Vec3; fov?: number; seconds?: number }
const V = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** Under sail. */
const SAILING: Record<string, Move> = {
  'sail-beside': { from: V(1, 0.17, 0.95), to: V(1.05, 0.22, -0.35), at: V(0, 0.26, 0.05) },
  'sail-behind': { from: V(0.55, 0.62, -1.35), to: V(-0.25, 0.4, -1.2), at: V(0, 0.2, 0.5), fov: 46 },
  'sail-bow': { from: V(0.55, 0.13, 1.25), to: V(-0.2, 0.2, 1.4), at: V(0, 0.32, 0) },
  'sail-above': { from: V(0.35, 1.05, 0.95), to: V(-0.3, 0.9, 1.05), at: V(0, 0.05, 0) },
};
const LEAVING: Move = { from: V(-0.75, 0.3, 1.3), to: V(-1.1, 0.45, 0.9), at: V(0, 0.2, 0) };

/** In a fight, `x` is towards the side that the enemy is on. */
const FIGHTING: Partial<Record<FightPart, Move>> = {
  'sea-wide': { from: V(-0.95, 0.52, 0.95), to: V(-1.05, 0.42, 0.35), at: V(0.15, 0.12, 0) },
  'sea-high': { from: V(-0.55, 1, -0.75), to: V(-0.75, 0.85, -0.25), at: V(0.15, 0.03, 0) },
  'sea-lost': { from: V(-1.05, 0.5, 0.9), to: V(-1.6, 0.85, 1.4), at: V(0.05, 0.1, 0), and: V(0.05, 0, 0), seconds: 10 },
};

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix = (a: Vec3, b: Vec3, k: number): Vec3 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
const scaled = (p: Vec3, k: number, side = 1): Vec3 => ({ x: p.x * k * side, y: p.y * k, z: p.z * k });
const between = ([a, b]: [number, number], random: () => number) => a + (b - a) * random();

/** The ship without the rocking, and not going down either. */
function steady(chart: Chart, id: number): { type: ShipType; at: Attitude } | null {
  const { sea, time } = chart(), ship = sea.ships.find((s) => s.id === id);
  if (ship) return { type: ship.type, at: attitudeOf({ ...ship, sunkAt: null }, time, true) };
  const at = id === PIRATE_SHIP && sea.fight?.pirates ? attitudeById(id, sea, time) : null;
  return at && { type: sea.fight!.pirates!.type, at: { ...at, y: SEA_LEVEL, pitch: 0, roll: 0 } };
}

/** Eye and target in a ship's own terms. If the ship is gone, the camera stays where it was. */
function sailing(chart: Chart, id: number, fov: number, where: (t: number, type: ShipType, dt: number) => { eye: Vec3; at: Vec3 }, rocks = 0): Rig {
  let last = steady(chart, id);
  return {
    move(t, dt, out) {
      last = steady(chart, id) ?? last;
      if (!last) return;
      const { eye, at } = where(t, last.type, dt), { sea, time } = chart();
      let { at: ship } = last;
      const real = rocks ? sea.ships.find((s) => s.id === id) : undefined;
      // On deck the camera goes along with some of the rolling.
      if (real) {
        const { y, pitch, roll } = attitudeOf({ ...real, sunkAt: null }, time);
        ship = { ...ship, y, pitch: pitch * rocks, roll: roll * rocks };
      }
      put(out.eye, onShip(ship, eye));
      put(out.at, onShip(ship, at));
      out.eye.y = Math.max(out.eye.y, SEA_LEVEL + 1.1);
      out.fov = fov;
    },
  };
}
const put = (v: THREE.Vector3, p: Vec3) => v.set(p.x, p.y, p.z);

/** How much of the kraken is between two points on a ship, or around the first of them. */
function armsBetween(chart: Chart, id: number, eye: Vec3, at: Vec3): number {
  const { sea: { ships, fight }, time } = chart(), type = ships.find((s) => s.id === id)?.type;
  if (!type || fight?.ship !== id) return 0;
  const d = { x: at.x - eye.x, y: at.y - eye.y, z: at.z - eye.z }, l = d.x * d.x + d.y * d.y + d.z * d.z || 1;
  const hides = (arm: ArmStatus) => {
    let worst = 0;
    // Swaying over the deck is what they do most of the time.
    for (const p of armLine({ ...arm, act: 'sway', at: -99 }, type, time)) {
      const t = Math.max(0, Math.min(1, ((p.x - eye.x) * d.x + (p.y - eye.y) * d.y + (p.z - eye.z) * d.z) / l));
      const off = Math.hypot(eye.x + d.x * t - p.x, eye.y + d.y * t - p.y, eye.z + d.z * t - p.z);
      // Close to the lens they hide everything.
      if (Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) < 3) worst = 3;
      else if (t < 0.85 && off < 1.3) worst = Math.max(worst, 1.3 - t);
    }
    return worst;
  };
  return fight.arms.reduce((n, a) => n + (a.act === 'sink' ? 0 : hides(a)), 0);
}

/** The one with the clearest view. */
const clearest = <T extends { eye: Vec3; at: Vec3 }>(chart: Chart, id: number, views: T[]): T =>
  views.map((v, i) => ({ v, hidden: armsBetween(chart, id, v.eye, v.at) + i * 0.05 })).sort((a, b) => a.hidden - b.hidden)[0].v;

function moving(chart: Chart, id: number, m: Move, side: number, seconds = m.seconds ?? 9): { rig: Rig; seconds: number } {
  return {
    seconds,
    rig: sailing(chart, id, m.fov ?? 42, (t, type) => {
      const k = ease(t / (seconds + 1)), l = HULLS[type].length;
      return { eye: scaled(mix(m.from, m.to, k), l, side), at: scaled(mix(m.at, m.and ?? m.at, k), l, side) };
    }),
  };
}

/** The sunny side of a ship, seen from it: 1 is to its left. */
function sunnySide(s: Surroundings, { yaw }: Attitude) { return s.sun.x * Math.cos(yaw) - s.sun.z * Math.sin(yaw) >= 0 ? 1 : -1; }

/** A ship on its way. */
export function sailRig(s: Surroundings, chart: Chart, id: number, not = ''): { kind: string; rig: Rig; seconds: number } | null {
  const ship = steady(chart, id);
  if (!ship) return null;
  const kinds = [...Object.keys(SAILING), 'sail-wheel'].filter((k) => k !== not), kind = kinds[Math.floor(s.random() * kinds.length)];
  if (kind !== 'sail-wheel') return { kind, ...moving(chart, id, SAILING[kind], sunnySide(s, ship.at)) };
  // Over the shoulder of whoever is at the wheel.
  const side = s.random() < 0.5 ? 1 : -1;
  return {
    kind, seconds: 8, rig: sailing(chart, id, 52, (t, type) => {
      const { helm, poop, deck, fore } = HULLS[type];
      return { eye: V(side * (1.5 - 0.04 * t), poop + 2.5 + 0.03 * t, helm - 2.5), at: V(0, deck + 1.2, fore) };
    }, 0.7),
  };
}

/** What a moment on the water looks like from outside. Null for those that belong to a fight. */
export function sceneRig(chart: Chart, id: number, what: Scene): { rig: Rig; seconds: number } | null {
  const ship = steady(chart, id);
  if (!ship) return null;
  if (what === 'launch') {
    // From the water, as it comes down the slip towards the camera and swings away.
    const l = HULLS[ship.type].length, at = new THREE.Vector3(ship.at.x, ship.at.y, ship.at.z);
    return {
      seconds: 11,
      rig: {
        move(t, dt, out) {
          const now = steady(chart, id)?.at;
          if (now) at.lerp(put(out.at, now), 1 - Math.exp(-dt / 0.5));
          const k = ease(t / 12);
          out.eye.set(SLIP.x - l * (0.95 - 0.3 * k), SEA_LEVEL + 3 + l * 0.12 + 2 * k, SLIP.z1 + 9 + l * (0.75 + 0.35 * k));
          // The ship stays above its name on the screen.
          out.at.copy(at).setY(at.y - l * 0.02);
          out.fov = 54;
        },
      },
    };
  }
  // Leaving backwards and coming in are both best seen from ahead of the bow, on the side of the open water.
  if (what === 'departure' || what === 'arrival') return moving(chart, id, LEAVING, Math.sin(ship.at.yaw) >= 0 ? 1 : -1, 9);
  return null;
}

// --- People on board ---------------------------------------------------------

/** How many masts are in the way of a line on deck. The ropes beside them count for less. */
function mastsBetween({ masts, half }: Hull, a: Vec3, b: Vec3): number {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1;
  const near = (x: number, z: number, r: number) => {
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l));
    return Number(Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < r);
  };
  return masts.reduce((n, { z }) => n + near(0, z, 0.65) + 0.35 * (near(half * 0.85, z, 1.1) + near(-half * 0.85, z, 1.1)), 0);
}

/** Close to somebody on deck, going round them slowly, from wherever they can be seen best. */
export function deckRig(s: Surroundings, chart: Chart, id: number, others: readonly Person[], o: { radius?: [number, number]; height?: [number, number]; seconds?: number } = {}): Rig | null {
  const p = s.people[id];
  if (!p.deck || p.aboard === null) return null;
  const { aboard } = p, ship = steady(chart, aboard);
  if (!ship) return null;
  const { random } = s, hull = HULLS[ship.type], radius = between(o.radius ?? [3.8, 5.2], random), height = between(o.height ?? [0.5, 1.6], random), turn = (random() < 0.5 ? -1 : 1) * 0.05, seconds = o.seconds ?? 9;
  const near = [...s.people, ...others].filter((q) => q !== p && q.visible && q.deck && q.aboard === aboard && Math.hypot(q.deck.x - p.deck!.x, q.deck.z - p.deck!.z) < radius);
  const eyeAt = (c: Vec3, a: number, up = height): Vec3 => ({ x: c.x + Math.sin(a) * radius, y: c.y + 1.35 + up, z: c.z + Math.cos(a) * radius });
  const start = 2 * Math.PI * random(), chest = { ...p.deck, y: p.deck.y + 1.35 };
  let best = start, score = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = start + (i / 16) * 2 * Math.PI, eye = eyeAt(p.deck, a), later = eyeAt(p.deck, a + turn * seconds);
    const heads = near.filter(({ deck }) => {
      const along = (deck!.x - chest.x) * Math.sin(a) + (deck!.z - chest.z) * Math.cos(a), beside = Math.abs((deck!.x - chest.x) * Math.cos(a) - (deck!.z - chest.z) * Math.sin(a));
      return along > 0.5 && beside < 0.7;
    }).length;
    const world = a + ship.at.yaw;
    const worth = 0.9 * Math.cos(a - p.deck.yaw) + 0.4 * (Math.sin(world) * s.sun.x + Math.cos(world) * s.sun.z) - 2.5 * (mastsBetween(hull, eye, chest) + mastsBetween(hull, later, chest)) - 0.45 * heads - 1.5 * armsBetween(chart, aboard, eye, chest) + 0.5 * random();
    if (worth > score) [score, best] = [worth, a];
  }
  const c = { x: p.deck.x, y: p.deck.y, z: p.deck.z };
  return sailing(chart, aboard, 42, (t, _type, dt) => {
    const now = s.people[id];
    if (now.deck && now.aboard === aboard) Object.assign(c, mix(c, now.deck, 1 - Math.exp(-dt / 0.45)));
    return { eye: eyeAt(c, best + turn * t, height * (1 - 0.2 * ease(t / seconds))), at: { x: c.x, y: c.y + 1.3, z: c.z } };
  }, 0.6);
}

// --- Fights --------------------------------------------------------------------

/** Somebody to follow through a fight: whoever does the most, or else anybody who still stands. Players first. */
export function heroOf(s: Surroundings, f: FightStatus, not: readonly number[] = []): number | null {
  const up = s.people.filter((p) => p.aboard === f.ship && p.visible && p.deck && p.pose !== 'floored' && !not.includes(p.id));
  return (up.find((p) => p.id === f.star) ?? up.find((p) => p.player) ?? up[0])?.id ?? null;
}

/** `subjects` is empty when it shows both sides rather than one person. */
export function fightRig(part: FightPart, s: Surroundings, chart: Chart, f: FightStatus, others: readonly Person[]): { rig: Rig; seconds: number; subjects: number[] } {
  const ship = steady(chart, f.ship), type = ship?.type ?? 'sloop', side = f.pirates?.side ?? f.side, hull = HULLS[type];
  const wide = (p: FightPart) => {
    const m = FIGHTING[p]!, l = hull.length, back = (v: Vec3) => V(v.x, v.y, -v.z);
    // From ahead or from astern, whichever has fewer arms in front of it.
    const views = [m, { ...m, from: back(m.from), to: back(m.to) }].map((move) => ({ move, eye: scaled(move.from, l, side), at: scaled(move.at, l, side) }));
    return { ...moving(chart, f.ship, clearest(chart, f.ship, views).move, side), subjects: [] };
  };
  switch (part) {
    case 'sea-star': case 'sea-over': {
      const hero = heroOf(s, f), won = part === 'sea-over', seconds = won ? 7.5 : 8;
      const rig = hero === null ? null : deckRig(s, chart, hero, others, won ? { radius: [4.6, 5.4], height: [0.6, 1.2], seconds } : { radius: [4.2, 5.4], height: [0.9, 2.2], seconds });
      return rig ? { rig, seconds, subjects: [hero!] } : wide('sea-wide');
    }
    case 'sea-deck': {
      // Low over the planks, from the bow towards the thick of it.
      const crowd = () => {
        const busy = s.people.filter((p) => p.aboard === f.ship && p.visible && p.deck && p.health !== null), n = busy.length || 1;
        return V(busy.reduce((sum, p) => sum + p.deck!.x, 0) / n, hull.deck, busy.reduce((sum, p) => sum + p.deck!.z, 0) / n);
      };
      const c = crowd(), far = Math.min(hull.fore + 0.6, c.z + Math.min(8.5, hull.length * 0.42));
      const x = [-0.45, 0.45, -0.8, 0.8].map((k) => side * hull.half * k).sort((a, b) => mastsBetween(hull, V(a, 0, far), c) - mastsBetween(hull, V(b, 0, far), c))[0], front = V(x, hull.deck + 1.7, far);
      if (armsBetween(chart, f.ship, front, V(0, hull.deck + 1, 0)) > 1) return wide('sea-high');
      return {
        subjects: [], seconds: 7, rig: sailing(chart, f.ship, 50, (t, _type, dt) => {
          Object.assign(c, mix(c, crowd(), 1 - Math.exp(-dt / 0.8)));
          return { eye: { x: x * (1 - 0.06 * t), y: hull.deck + 1.7, z: Math.min(hull.fore + 0.6, c.z + Math.min(8.5, hull.length * 0.42)) - 0.12 * t }, at: { x: c.x * 0.7, y: hull.deck + 1, z: c.z } };
        }, 0.7),
      };
    }
    case 'sea-foe': {
      if (f.kind === 'pirates') {
        // Beside their ship, on the side of ours, and later across from one deck to the other.
        const away = f.phase === 'sighted';
        return away
          ? { subjects: [], ...moving(chart, PIRATE_SHIP, { from: V(0.75, 0.2, 1.05), to: V(0.6, 0.3, 0.9), at: V(0, 0.24, 0), fov: 44 }, side > 0 ? -1 : 1, 7) }
          : { subjects: [], seconds: 7, rig: sailing(chart, f.ship, 48, (t) => {
            const d = side * sideBySide(type, f.pirates!.type);
            return { eye: V(d * 1.05, HULLS[f.pirates!.type].deck + 5.2, hull.fore + 5.5 - 0.3 * t), at: V(d * 0.25, hull.deck + 0.5, -1) };
          }) };
      }
      // Face to face with it, across the deck.
      const face = V(side * (hull.beam / 2 + 6), 2.8, 0);
      const { eye } = clearest(chart, f.ship, [0, 0.25, -0.25, 0.42, -0.42].flatMap((z) => [6.5, 9].map((away) => ({ eye: V(-side * (hull.beam / 2 + away), hull.deck + 3.8, z * hull.length), at: face }))));
      return {
        subjects: [], seconds: 7, rig: sailing(chart, f.ship, 46, (t) => {
          const { fight } = chart().sea, h = headAt(f.side, type, fight?.phase ?? 'over', fight?.phaseAt ?? 0, chart().time);
          return { eye: { ...eye, x: eye.x + side * 0.12 * t }, at: V(h.x * 0.8, Math.max(1, h.y + 2.4), h.z) };
        }, 0.2),
      };
    }
    case 'sea-sighted':
      // Past the crew at the rail towards whatever is out there.
      return f.kind === 'pirates'
        ? { subjects: [], ...moving(chart, f.ship, { from: V(-0.6, 0.5, 1.15), to: V(-0.5, 0.36, 0.95), at: V(0.35, 0.12, -0.9), and: V(0.45, 0.12, -0.5), fov: 48 }, side, FIRST_SIGHT) }
        : { subjects: [], ...moving(chart, f.ship, { from: V(-1.1, 0.5, -0.8), to: V(-0.95, 0.4, -0.5), at: V(0.25, 0.1, 0), fov: 46 }, side, FIRST_SIGHT) };
    case 'sea-lost': return { ...wide('sea-lost'), seconds: SINKS_IN * 0.62 };
    default: return wide(part);
  }
}
