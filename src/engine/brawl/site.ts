import { RAIL } from '../sim/rail';
import { clearView, type Blocker } from '../sim/world';
import { onRoad, type Ground, type Point } from './ground';

/** Finds room for a fight: a spot near the two of them, with space for a ring of people and an open side for the camera. */

export interface Place extends Point { y: number }

export interface Site extends Place {
  /**
   * The direction from the fight towards its open side, where nobody stands and the camera does.
   * The two fight across it, so from there one is always on the left and the other on the right.
   */
  front: number;
  /** Places in the ring, nearest row first. */
  ring: Place[];
}

/** How far the camera stands back, and how high. */
const CAMERA = { away: 6, up: 1.7 };
/** How far to either side of the middle a fight reaches, with somebody stretched out on the ground. */
export const WIDTH = 2;
const ROWS = [3.4, 4.4, 5.4];
const ELBOW_ROOM = 0.95;
/** Half the width of the ring's open side. */
const OPENING = 0.95;
/** Who has to fit in: how far from the middle the two stand, how far the picture reaches, and how much wider the ring is. */
export interface Room { stand: number; wide: number; ring: number }
export const FISTS: Room = { stand: 1.8, wide: WIDTH, ring: 0 };
/** With two mobs between them. */
export const MOBS_BETWEEN: Room = { stand: 2.7, wide: 2.9, ring: 0.5 };
/** The furthest the two of them move to find room. Then they take it outside. */
const FURTHEST = 12.6;
const FRONTS = 12;

const from = (p: Point, angle: number, distance: number): Point => ({ x: p.x + Math.sin(angle) * distance, z: p.z + Math.cos(angle) * distance });
/** Where along that line the camera has to see all of them. Two mobs stand half-way between the middle and their owners. */
export const acrossOf = (wide: number) => (wide > WIDTH ? [-wide, -wide / 2, 0, wide / 2, wide] : [-wide, 0, wide]);
/** Towards the right of the picture, seen from the front. */
export const across = (front: number) => front + Math.PI / 2;

export function findSite(ground: Ground, blockers: Blocker[], a: Point, b: Point, room: Room = FISTS): Site | null {
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const wayTo = ground.waysTo(middle, FURTHEST + 1);
  if (!wayTo(a) || !wayTo(b)) return null;
  let best: Omit<Site, 'ring'> | null = null, bestScore = 0;
  for (let d = 0; d <= FURTHEST; d += 1.4) for (let k = 0; k < (d ? 8 : 1); k++) {
    const at = from(middle, (k / 8) * Math.PI * 2 + d, d);
    const y = ground.at(at.x, at.z);
    if (y === null) continue;
    const way = wayTo(at);
    // Close by, but only by a long way round.
    if (!way || way.length * 0.6 > d + 6) continue;
    // A rough count of the room all round it, before looking at each side.
    const free = Array.from({ length: FRONTS }, (_, i) => stands(ground, { ...at, y }, from(at, (i / FRONTS) * Math.PI * 2, ROWS[0])));
    for (let i = 0; i < FRONTS; i++) {
      const front = (i / FRONTS) * Math.PI * 2;
      const behind = free.filter((is, j) => is && Math.cos(front - (j / FRONTS) * Math.PI * 2) < Math.cos(OPENING)).length;
      // Out of the traffic if possible, and with the light behind the camera, which comes from the sea.
      const score = behind * 1.5 - d * 0.55 - (onRoad(at.x, at.z) ? 7 : 0) - (overRails(at, front) ? 8 : 0) + Math.cos(front) + 10;
      if (score <= bestScore || !roomToFight(ground, { ...at, y }, front, room) || !roomToFilm(ground, blockers, { ...at, y }, front, room)) continue;
      best = { ...at, y, front };
      bestScore = score;
    }
  }
  return best && { ...best, ring: ringAround(ground, best, room) };
}

/** Would a train drive between them and the camera? */
const overRails = (at: Point, front: number) => at.z > 20 && [1.5, 3.5, CAMERA.away].some((d) => { const p = from(at, front, d); return RAIL.nearest(p.x, p.z, 2); });

function stands(ground: Ground, centre: Place, p: Point): boolean {
  const y = ground.at(p.x, p.z);
  return y !== null && Math.abs(y - centre.y) < 0.3 && ground.clear(centre, p);
}

const roomToFight = (ground: Ground, centre: Place, front: number, { stand }: Room) => [-stand, stand].every((s) => stands(ground, centre, from(centre, across(front), s)));

function roomToFilm(ground: Ground, blockers: Blocker[], centre: Place, front: number, { wide }: Room): boolean {
  // Both of them in full view, also when the camera moves to the side and one of them is on the ground.
  const ends = acrossOf(wide).map((s) => from(centre, across(front), s));
  for (const turn of [-0.42, -0.2, 0, 0.2, 0.42]) if (!ends.every((p) => ground.inView(p, from(centre, front + turn, CAMERA.away), !turn))) return false;
  return [-0.45, 0, 0.45].every((turn) => {
    const eye = { ...from(centre, front + turn, CAMERA.away), y: centre.y + CAMERA.up };
    return clearView(blockers, eye, { ...centre, y: centre.y + 1.2 }) && !blockers.some((b) => eye.x > b.x0 && eye.x < b.x1 && eye.z > b.z0 && eye.z < b.z1);
  });
}

function ringAround(ground: Ground, centre: Omit<Site, 'ring'>, room: Room): Place[] {
  const ring: Place[] = [];
  ROWS.forEach((row0, row) => {
    const r = row0 + room.ring;
    const places = Math.floor(((Math.PI - OPENING) * 2 * r) / ELBOW_ROOM);
    for (let i = 0; i <= places; i++) {
      // The second row looks between the heads of the first.
      const p = from(centre, centre.front + OPENING + ((i + (row % 2) / 2) / places) * (Math.PI - OPENING) * 2, r);
      if ((!(row % 2) || i < places) && stands(ground, centre, p)) ring.push({ ...p, y: ground.at(p.x, p.z)! });
    }
  });
  return ring;
}
