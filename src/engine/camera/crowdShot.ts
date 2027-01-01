import * as THREE from 'three';
import type { Person } from '../feed';
import type { GameId, GameStatus } from '../games/game';
import type { GauntletFacts } from '../games/gauntlet/course';
import type { RaceFacts } from '../games/race/race';
import { HOME_STRAIGHT, LAP } from '../run/track';
import { clearView } from '../sim/world';
import { bySize } from '../sim/sizes';
import { aboveGround, latest, openAir, type Rig, type Surroundings } from './rigs';
import { Dolly } from './steady';

/**
 * A picture of everybody who takes part, for a game that is much smaller or much larger than usual (see sim/sizes.ts). The wide shots of
 * most games show the place. With a dozen people in it they are lost there, and with a thousand the camera stands in the middle of them
 * and sees only the nearest. This one goes by where people are: near enough to a few of them, and high over a mass.
 */
interface Crowd {
  /** How often a wide shot is this one. */
  small?: number; large?: number;
  /** Those in front, best first. The first of them leads the way, and all of them are in the picture. */
  front?(g: GameStatus): number[];
  /** Left out, all the time. */
  when?(g: GameStatus): boolean;
  /** At least so many metres up, to clear whatever stands there. */
  over?: number;
}

const front = (g: GameStatus) => (g.facts as RaceFacts).front;
const CROWDS: Partial<Record<GameId, Crowd>> = {
  hide: { large: 0.7, when: (g) => g.part === 'seek' },
  // The end belongs to the cameras at the line.
  race: { small: 0.35, large: 0.75, front, when: (g) => (g.facts as RaceFacts).lead < LAP - HOME_STRAIGHT - 20 },
  triathlon: { small: 0.3, large: 0.65, front },
  gauntlet: { small: 0.6, large: 0.6, front: (g) => (g.facts as GauntletFacts).front, over: 14 },
  skate: { small: 0.5, large: 0.6, when: (g) => g.part === 'session' || g.part === 'slippery', over: 12 },
  tomato: { small: 0.6 },
  ice: { small: 0.4, over: 9 },
  paintball: { small: 0.3, large: 0.3, over: 12 },
};

/** So many people are enough to know where the crowd is. */
const SOME = 70;
/** The share of them that the picture is made for, and metres from its middle to its edge, at least and at most. */
const SHARE = 0.85, LEAST = 7, MOST = { small: 30, medium: 36, large: 48 };
/** As long a lens as this, or as much wider as those in front need. */
const FOV = 46, WIDEST = 62;
/** The main picture on stream, and how near its edge somebody may be. */
const WIDE = 1.44, EDGE = 0.86;
/** How far from the middle whoever leads may be, as a share of that radius. */
const LEADS = 0.7;
/** Times that radius, from the camera to the middle. */
const AWAY = 1.75;
/** Of the people looked for, this share has to be in plain view. */
const SEEN = 0.7;

/** Where the crowd is now. Where somebody leads, only those go into it who are near enough to them to be in the same picture. */
function gather(all: readonly Person[], first: Person | undefined, most: number) {
  const close = first ? all.filter((p) => Math.hypot(p.x - first.x, p.z - first.z) < most * (1 + LEADS)) : all, who = close.length ? close : [first!];
  const mid = (of: (p: Person) => number) => who.map(of).sort((a, b) => a - b)[who.length >> 1];
  let x = mid((p) => p.x), z = mid((p) => p.z);
  const far = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z), ranked = who.map(far).sort((a, b) => a - b);
  const r = Math.max(LEAST, Math.min(most, Math.max(ranked[Math.floor((ranked.length - 1) * SHARE)] + 2, first ? far(first) / LEADS : 0)));
  const off = first ? far(first) - r * LEADS : 0;
  if (first && off > 0) {
    const k = off / far(first);
    x += (first.x - x) * k;
    z += (first.z - z) * k;
  }
  return { x, z, r, y: who.reduce((sum, p) => sum + p.y, 0) / who.length };
}

export function crowdShot(g: GameStatus, s: Surroundings): { rig: Rig; seconds: number; tagRange: number } | null {
  const how = CROWDS[g.id], chance = how && bySize(g.entered, { small: how.small ?? 0, medium: 0, large: how.large ?? 0 });
  if (!how || !chance || g.stage !== 'playing' || how.when?.(g) === false || s.random() > chance) return null;
  const most = bySize(g.entered, MOST), taking = s.people.filter((p) => p.inEvent && p.visible);
  // Those who are out stand about and watch, so whoever moves counts, as long as that is a good part of them.
  const moving = taking.filter((p) => p.speed > 0.6), from = moving.length >= Math.max(3, Math.min(20, taking.length * 0.25)) ? moving : taking;
  if (from.length < 2) return null;
  const every = Math.ceil(from.length / SOME), ids = from.filter((_, i) => i % every === 0).map((p) => p.id);
  const now = () => {
    const who = ids.map((id) => s.people[id]).filter((p) => p.visible && p.inEvent), id = how.front?.(latest(g, s))[0];
    return who.length ? gather(who, id === undefined ? undefined : s.people[id], most) : null;
  };
  const start = now()!, turn = (s.random() < 0.5 ? -1 : 1) * 0.03, eye = new THREE.Vector3();
  const tilts = bySize(g.entered, { small: [0.5, 0.72], medium: [0.6, 0.8], large: [0.66, 0.9] });
  const stand = (c: { x: number; y: number; z: number; r: number }, a: number, tilt: number) => {
    const away = c.r * AWAY;
    eye.set(c.x + Math.sin(a) * Math.cos(tilt) * away, c.y + Math.max(how.over ?? 0, Math.sin(tilt) * away), c.z + Math.cos(a) * Math.cos(tilt) * away);
    aboveGround(eye, 4);
    return eye;
  };
  // Nothing further away than this can be between the camera and them, and there are many thousands of things in the world.
  const reach = start.r * (AWAY + 1) + 5, blockers = s.blockers.filter((b) => b.x1 > start.x - reach && b.x0 < start.x + reach && b.z1 > start.z - reach && b.z0 < start.z + reach);
  const check = ids.filter((_, i) => i % Math.ceil(ids.length / 14) === 0).map((id) => s.people[id]).filter((p) => Math.hypot(p.x - start.x, p.z - start.z) < start.r);
  // A long line of people goes across the picture, not out of it at the bottom.
  const id = how.front?.(latest(g, s))[0], lead = id === undefined ? null : s.people[id], along = lead && Math.hypot(lead.x - start.x, lead.z - start.z) > 3;
  const begin = along ? Math.atan2(lead.x - start.x, lead.z - start.z) + (s.random() < 0.5 ? 1 : -1) * 1.5 : s.random() * Math.PI * 2, turns = along ? [0, Math.PI, 0.5, -0.5, Math.PI + 0.5, Math.PI - 0.5] : [0, 1, 2, 3, 4, 5, 6, 7].map((k) => (k * Math.PI) / 4);
  let best: { a: number; tilt: number; seen: number } | null = null;
  for (const tilt of tilts) for (const by of turns) {
    if ((best?.seen ?? 0) > 0.95) break;
    const a = begin + by, at = stand(start, a, tilt);
    if (!openAir(blockers, at, 1.5)) continue;
    const seen = check.length ? check.filter((p) => clearView(blockers, at, { x: p.x, y: p.y + 1.4, z: p.z })).length / check.length : 1;
    if (seen >= SEEN && seen > (best?.seen ?? 0)) best = { a, tilt, seen };
  }
  if (!best) return null;
  const { a, tilt } = best, at = { x: new Dolly(start.x, 1.3, 60), y: new Dolly(start.y, 2, 60), z: new Dolly(start.z, 1.3, 60), r: new Dolly(start.r, 2.5, 99) };
  let goal = start, fov = 0;
  const view = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), to = new THREE.Vector3();
  /** The lens that it takes to have all of those in front in the picture. */
  const needs = (from: THREE.Vector3, at: THREE.Vector3) => {
    view.copy(at).sub(from).normalize();
    side.set(-view.z, 0, view.x).normalize();
    up.crossVectors(side, view);
    let most = 0;
    for (const id of how.front?.(latest(g, s)) ?? []) {
      const p = s.people[id], deep = to.set(p.x, p.y + 1.2, p.z).sub(from).dot(view);
      if (p.visible && deep > 1) most = Math.max(most, Math.abs(to.dot(up)) / deep, Math.abs(to.dot(side)) / deep / WIDE);
    }
    return Math.max(FOV, Math.min(WIDEST, THREE.MathUtils.radToDeg(2 * Math.atan(most / EDGE))));
  };
  return {
    seconds: 7 + s.random() * 2, tagRange: bySize(g.entered, { small: 70, medium: 50, large: 40 }),
    rig: {
      move(t, dt, out) {
        goal = now() ?? goal;
        const c = { x: at.x.to(goal.x, dt), y: at.y.to(goal.y, dt), z: at.z.to(goal.z, dt), r: Math.max(LEAST, at.r.to(goal.r, dt)) };
        out.eye.copy(stand(c, a + turn * t, tilt));
        out.at.set(c.x, c.y + 0.8, c.z);
        const wanted = needs(out.eye, out.at);
        fov = fov ? fov + (wanted - fov) * (1 - Math.exp(-dt / 0.8)) : wanted;
        out.fov = fov;
      },
    },
  };
}
