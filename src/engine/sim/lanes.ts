import type { Vec3 } from '../../shared';
import type { Ground } from '../brawl/ground';
import type { PathNode } from './world';

/**
 * Turns a list of path nodes into the line somebody walks. Everybody keeps right, each in a lane of their own,
 * so people coming the other way pass by without having to do anything. On roads that lane is on the pavement.
 */

export interface RoutePoint extends Vec3 { /** The path node this point belongs to, or -1 for a spot or a detour. */ node: number }

/** From the middle of a road to the nearest and the furthest lane on its pavement. */
const PAVEMENT = [2.95, 3.8];
/** The same for paths, the sand and the pier, where there is room for it. */
const PATH = [0.35, 1.25];
/** Corners are cut by this much. */
const ROUNDED = 0.6;

type Point = { x: number; z: number };
/** One stretch of the way: which way it goes, and how far to the right of the middle to walk. */
interface Leg { x: number; z: number; lane: number }

export class Lanes {
  /** Room to the right of the paths that aren't roads, by where they start and end. */
  private room = new Map<number, number>();

  /** For every goal and every start: the length of the shortest way there, and the first node on it. */
  private lengths: Float32Array;
  private via: Int16Array;

  constructor(private nodes: PathNode[], ground: Ground) {
    const n = nodes.length;
    this.lengths = new Float32Array(n * n).fill(Infinity);
    this.via = new Int16Array(n * n).fill(-1);
    for (let goal = 0; goal < n; goal++) this.measure(goal);
    for (const a of nodes) for (const { to } of a.links) {
      const b = nodes[to];
      if (!a.road || !b.road) this.room.set(this.key(a.id, to), roomBeside(a, b, ground));
    }
  }

  /** Works out the ways to one goal from everywhere, outwards from the goal. */
  private measure(goal: number) {
    const { nodes } = this, n = nodes.length;
    const length = this.lengths.subarray(goal * n, (goal + 1) * n), via = this.via.subarray(goal * n, (goal + 1) * n);
    length[goal] = 0;
    /** Reached, but maybe not by the shortest way yet. Never many at once, because the town has few ways out of anywhere. */
    const open = [goal];
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (length[open[i]] < length[open[k]] || (length[open[i]] === length[open[k]] && open[i] < open[k])) k = i;
      const best = open[k];
      open[k] = open[open.length - 1];
      open.pop();
      for (const l of nodes[best].links) if (length[best] + l.cost < length[l.to]) {
        if (length[l.to] === Infinity) open.push(l.to);
        length[l.to] = length[best] + l.cost;
        via[l.to] = best;
      }
    }
  }

  /** The shortest walk to a node, starting from one of some nodes with a head start each. A look-up, so thousands can set out at once. */
  path(starts: { node: number; cost: number }[], goal: number): number[] {
    const row = goal * this.nodes.length;
    let at = starts.reduce((a, b) => (a.cost + this.lengths[row + a.node] <= b.cost + this.lengths[row + b.node] ? a : b)).node;
    const out = [at];
    while (at !== goal && (at = this.via[row + at]) >= 0) out.push(at);
    return out;
  }

  /** Metres from one node to another along the shortest way. */
  length(from: number, to: number) { return this.lengths[to * this.nodes.length + from]; }

  private key(a: number, b: number) { return a * this.nodes.length + b; }

  /** `habit`, from 0 to 1, is how far to the right this person likes to walk. */
  leg(a: number, b: number, habit: number): Leg {
    const p = this.nodes[a], q = this.nodes[b];
    const d = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const room = this.room.get(this.key(a, b));
    const [near, far] = room === undefined ? PAVEMENT : [Math.min(PATH[0], room), Math.min(PATH[1], room)];
    return { x: (q.x - p.x) / d, z: (q.z - p.z) / d, lane: near + (far - near) * habit };
  }

  /**
   * The line along `path`. `before` is the node they are coming from, if they are already on their way
   * to the first one; otherwise they come from, and in the end go to, somewhere off the paths.
   */
  line(path: number[], habit: number, before: number | null, toDoor: boolean): RoutePoint[] {
    const out: RoutePoint[] = [];
    let into = before === null ? null : this.leg(before, path[0], habit);
    path.forEach((n, i) => {
      const { x, y, z } = this.nodes[n];
      const on = i + 1 < path.length ? this.leg(n, path[i + 1], habit) : null;
      const put = (leg: Leg, side: number, along = 0) => out.push({ x: x - leg.z * side + leg.x * along, y, z: z + leg.x * side + leg.z * along, node: n });
      if (!on && toDoor) out.push({ x, y, z, node: n });
      else if (into && on) {
        const turn = into.x * on.z - into.z * on.x;
        if (Math.abs(turn) > 0.35) {
          // Where the two lanes cross.
          out.push({ x: x + (on.x * into.lane - into.x * on.lane) / turn, y, z: z + (on.z * into.lane - into.z * on.lane) / turn, node: n });
        } else {
          // From a path onto the pavement they move over before the road begins, and the other way round after it has ended.
          const wider = on.lane - into.lane;
          put(into, into.lane, -Math.max(0, wider));
          if (Math.abs(wider) > 0.05) put(on, on.lane, Math.max(0, -wider));
        }
      } else if (into ?? on) put((into ?? on)!, (into ?? on)!.lane);
      else out.push({ x, y, z, node: n });
      into = on;
    });
    return out;
  }

  /** The place in the lane towards `to` that is straight across from someone who is walking away from it. */
  across(p: Vec3, from: number, to: number, habit: number): RoutePoint {
    const leg = this.leg(from, to, habit), n = this.nodes[to];
    const along = (p.x - n.x) * leg.x + (p.z - n.z) * leg.z;
    return { x: n.x + leg.x * along - leg.z * leg.lane, y: p.y, z: n.z + leg.z * along + leg.x * leg.lane, node: -1 };
  }
}

/** Takes the sharpness out of the corners. */
export function rounded(from: Point, line: RoutePoint[]): RoutePoint[] {
  const out: RoutePoint[] = [];
  let last = from;
  line.forEach((p, i) => {
    const next = line[i + 1];
    if (next) {
      const a = Math.hypot(p.x - last.x, p.z - last.z), b = Math.hypot(next.x - p.x, next.z - p.z);
      const cut = Math.min(ROUNDED, a / 2, b / 2);
      if (cut > 0.1 && ((p.x - last.x) * (next.x - p.x) + (p.z - last.z) * (next.z - p.z)) / (a * b) < 0.92) {
        out.push({ ...p, x: p.x + ((last.x - p.x) / a) * cut, z: p.z + ((last.z - p.z) / a) * cut }, { ...p, x: p.x + ((next.x - p.x) / b) * cut, z: p.z + ((next.z - p.z) / b) * cut });
        last = p;
        return;
      }
    }
    out.push(p);
    last = p;
  });
  return out;
}

function roomBeside(a: Vec3, b: Vec3, ground: Ground): number {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
  let room = PATH[1];
  for (let s = 0; s <= d; s += 0.4) {
    const x = a.x + ux * s, z = a.z + uz * s, y = ground.at(x, z);
    // Right in front of a door, or on a step.
    if (y === null) continue;
    for (let w = 0.1; w <= room; w += 0.1) {
      const beside = ground.at(x - uz * w, z + ux * w);
      if (beside === null || Math.abs(beside - y) > 0.3) room = w - 0.1;
    }
  }
  return room;
}
