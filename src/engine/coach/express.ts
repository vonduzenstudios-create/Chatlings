import type { Vec3 } from '../../shared';
import { UP_TO_CANYON } from '../canyon/road';
import { Curve } from '../sim/curve';
import { bareGround } from '../sim/bareLand';
import { ROADS } from '../sim/countryRoads';
import { RAIL } from '../sim/rail';
import { BUS_STOPS, ROW, STATION, type BusStop, type BusStopId } from './roads';

/**
 * The lines of the express: a track on posts, high over fields, roads and rivers, from the station in town to every event place out in the
 * country. Trains never turn round. They have a cab at both ends, and go home the way they came.
 */

type At = readonly [x: number, z: number];

/** How high above the ground the track is, at least, and how steeply it may climb. */
const CLEAR = 7.6, STEEPEST = 0.13;
/** On the way down to a station it may be steeper than that. */
const LAST = 260, STEEP = 0.19;
/** Metres before the end of the line in which it comes down to the ground. */
const DOWN = 150;

// Where the lines go, seen on the map. Two that start with the same points share their track.
const WEST: At[] = [[-40, 31.9], [-92, 34], [-140, 41], [-200, 38], [-300, 0], [-470, -60], [-640, -86]];
const COAST: At[] = [[-820, -70], [-1000, 0], [-1240, 90], [-1500, 160], [-1720, 190], [-1960, 170], [-2200, 190]];
const FAR: At[] = [[-2440, 300], [-2720, 390], [-3000, 420], [-3280, 400]];
const ON: At[] = [[-3600, 260], [-3860, 80], [-4060, -90]];
const NORTHWEST: At[] = [[-820, -200], [-1000, -430], [-1180, -700]];
const HAY: At[] = [[-1330, -880], [-1560, -940], [-1800, -1010]];
const EAST: At[] = [[80, 32], [118, 37], [200, 34], [290, -10]];
const VIA: Record<BusStopId, At[]> = {
  crowfield: [...WEST, ...NORTHWEST, [-1280, -900], [-1360, -968], [-1420, -982]],
  whalebay: [...WEST, ...COAST.slice(0, 2), [-1080, 130], [-1110, 290], [-1150, 372]],
  gauntlet: [...WEST, ...COAST, [-2380, 330], [-2480, 455], [-2560, 500]],
  splatter: [...WEST, ...NORTHWEST, ...HAY, [-2150, -1060], [-2500, -1090], [-2860, -1107]],
  deepend: [...WEST, ...COAST, ...FAR, [-3560, 480], [-3800, 760], [-3960, 1100], [-4050, 1360], [-4150, 1478]],
  cookoff: [...WEST, ...COAST, ...FAR, ...ON, [-4170, -230], [-4240, -268]],
  canyon: [...WEST, ...COAST, ...FAR, ...ON, [-4180, -300], [-4320, -560], [-4480, -840], [-4590, -1120], [-4640, -1400], [-4680, -1680], [-4720, -1900], [-4775, -2010], ...UP_TO_CANYON.slice(1, -2).map(([x, z]) => [x, z] as const)],
  green: [...EAST, [480, -80], [760, -110], [1080, -70], [1420, -60], [1720, -140], [1940, -330], [2080, -540], [2230, -700], [2340, -735]],
  crown: [...EAST, [390, -170], [500, -480], [590, -820], [640, -1160], [900, -1420], [1010, -1700], [1050, -2050], [1140, -2450], [1330, -2850], [1560, -3240], [1760, -3560], [1790, -3740], [1720, -3828]],
  cheese: [...WEST, ...NORTHWEST, ...HAY, [-1990, -1160], [-2130, -1420], [-2180, -1720], [-2170, -2060], [-2160, -2420], [-2150, -2760], [-2080, -3040], [-1900, -3200], [-1720, -3260], [-1560, -3240], [-1470, -3230]],
};

const lines: Curve[] = [];
/** Puts a line over the ground: at least `CLEAR` metres up, never too steep, and level with both stations. */
function lay({ stand }: BusStop, via: At[]): Curve {
  const way = Math.sign(stand.end - stand.x), west = via[0][0] < STATION.x;
  const from: At[] = west ? [[STATION.end + 2, STATION.z], [STATION.end - 12, STATION.z], [STATION.x + 8, STATION.z], [STATION.x - 1, STATION.z]] : [[STATION.x - 2, STATION.z], [STATION.x + 12, STATION.z], [STATION.end - 8, STATION.z], [STATION.end + 1, STATION.z]];
  const to: At[] = [[stand.end + 18 * way, stand.z], [stand.end + 2 * way, stand.z], [(stand.end + stand.x) / 2, stand.z], [stand.x, stand.z]];
  const flat = new Curve([...from, ...via, ...to].map(([x, z]) => ({ x, y: 0, z }))), n = Math.ceil(flat.length / 12), step = flat.length / n;
  const at = Array.from({ length: n + 1 }, (_, i) => flat.at(i * step)), last = flat.length - ROW - 20;
  // Where another line runs already, this one uses its track.
  const shared = at.map(({ x, z }, i) => (i * step > flat.length - 400 ? null : lines.map((l) => l.nearest(x, z, 0.35)).find((p) => p)?.y ?? null));
  const need = at.map(({ x, z }, i) => {
    const s = i * step, left = last - s;
    if (s < ROW + 26) return STATION.y;
    if (left <= 0) return stand.y;
    // Above everything beside the track as well, and down to the ground at the very end.
    const under = Math.max(0, ...[[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].map(([dx, dz]) => bareGround(x + dx, z + dz)));
    // Trains, and people on the roads, pass underneath.
    const crossed = Math.max(...[RAIL, ...ROADS.map((r) => r.line)].map((l) => l.nearest(x, z, 11)?.y ?? -Infinity));
    return Math.max(under + 0.4 + (CLEAR - 0.4) * Math.min(1, left / DOWN), crossed + CLEAR - 1, stand.y - left * STEEP);
  });
  const y = need.map((v, i) => shared[i] ?? v);
  for (let i = 1; i <= n; i++) if (shared[i] === null) y[i] = Math.max(y[i], y[i - 1] - step * (i * step > last - LAST ? STEEP : STEEPEST));
  for (let i = n - 1; i >= 0; i--) if (shared[i] === null) y[i] = Math.max(y[i], y[i + 1] - step * STEEPEST);
  // Soft over the hills, without coming down onto them.
  for (let round = 0; round < 40; round++) for (let i = 1; i < n; i++) if (shared[i] === null && i * step > ROW + 26 && i * step < last) y[i] = Math.max(need[i], (y[i - 1] + 2 * y[i] + y[i + 1]) / 4);
  const line = new Curve(at.map(({ x, z }, i) => ({ x, y: y[i], z })));
  lines.push(line);
  return line;
}

/** From the station in town to each stand. The nose of a train that has arrived is at the end. */
export const LINES_TO = Object.fromEntries((Object.keys(BUS_STOPS) as BusStopId[]).map((id) => [id, lay(BUS_STOPS[id], VIA[id])])) as Record<BusStopId, Curve>;

/** Every piece of track once, in lines of points, for whoever draws it. */
export const TRACKS: readonly (readonly Vec3[])[] = (() => {
  const out: Vec3[][] = [], known: Curve[] = [];
  for (const line of Object.values(LINES_TO)) {
    let piece: Vec3[] = [], before = false;
    const n = Math.ceil(line.length / 6);
    for (let i = 0; i <= n; i++) {
      const p = line.at((line.length * i) / n), there = known.some((k) => { const q = k.nearest(p.x, p.z, 0.5); return q && Math.abs(q.y - p.y) < 0.6; });
      // It begins and ends on the track that is there already.
      if (there && before) { piece = [p]; continue; }
      piece.push(p);
      before = there;
      if (there) { if (piece.length > 1) out.push(piece); piece = [p]; }
    }
    if (piece.length > 1) out.push(piece);
    known.push(line);
  }
  return out;
})();
