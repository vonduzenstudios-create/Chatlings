import * as THREE from 'three';
import type { Vec3 } from '../../shared';
import { TRACKS } from '../coach/express';
import { BUS_STOPS, HALT, STATION } from '../coach/roads';
import { TRACK } from '../run/track';
import { HILL, hillAt, LANDING } from '../sim/cheeseHill';
import { offCoast } from '../sim/coast';
import { roadAt, ROADS, ROADSIDE } from '../sim/countryRoads';
import { CROWN } from '../sim/crown';
import { groundHeight } from '../sim/land';
import { RAIL } from '../sim/rail';
import { STREETS } from '../sim/streets';
import type { Mainland } from './mainland';
import { pieces, strips, type Paint } from './paint';

/** What carries people over the land: the posts and the track of the express with its platforms, and the bridges of the country roads and the railway over the rivers. */

const CONCRETE = '#e4dcc8', SHADE = '#c9bfa8', STEEL = '#9aa6ad', BRASS = '#d9a441', TEAL = '#2f8f93', STONE = '#cbb68a', STONE_DARK = '#a8926a', IRON = '#a8483c', PLANK = '#8b6f52';

/** The beam that the express rides on, seen from the front: metres to the left and up from where its wheels are. */
const BEAM = [[-0.95, -1.35], [0.95, -1.35], [1.35, -0.32], [1.35, -0.06], [-1.35, -0.06], [-1.35, -0.32]] as const;
/** A rail on either side of the beam, and a line of colour along its edges. */
const rail = (aside: number) => [[aside - 0.09, -0.06], [aside + 0.09, -0.06], [aside + 0.09, 0.05], [aside - 0.09, 0.05]] as const;
const stripe = (side: number) => (side > 0 ? [[1.3, -0.26], [1.4, -0.26], [1.4, -0.12], [1.3, -0.12]] : [[-1.4, -0.26], [-1.3, -0.26], [-1.3, -0.12], [-1.4, -0.12]]) as readonly (readonly [number, number])[];
/** Metres from post to post, and how far one may move along to get out of somebody's way. */
const POSTS = 34, MOVES = [0, 5, -5, 9, -9, 13, -13];

const box = (p: Paint, x: number, y: number, z: number, w: number, h: number, d: number, hex: string, yaw = 0) => p.add(new THREE.BoxGeometry(w, h, d).rotateY(yaw).translate(x, y + h / 2, z), hex);
const post = (p: Paint, x: number, from: number, z: number, to: number, r: number, hex: string) => { if (to > from) p.add(new THREE.CylinderGeometry(r * 0.82, r, to - from, 10, 1, true).translate(x, (from + to) / 2, z), hex); };

/** Whether a post here would stand on a street, a road, a railway or the running track. */
const inTheWay = (x: number, z: number) => !!roadAt(x, z, ROADSIDE + 1.6) || !!RAIL.nearest(x, z, 3) || !!TRACK.nearest(x, z, 4.6) || STREETS.some(({ line }) => line.nearest(x, z, 4.4)) || (x > HALT.x0 - 12 && x < HALT.x1 + 12 && z > 20 && z < 34) || onTheRun(x, z);
/** Nobody who runs after the cheese should meet a post. */
function onTheRun(x: number, z: number) { const h = hillAt(x, z); return !!h && h.s > -HILL.back && h.s < HILL.end && h.d < HILL.half + 2.5; }

export function layExpress(land: Mainland) {
  strips(land, (on) => {
    for (const track of TRACKS) {
      for (const line of pieces(track)) {
        const p = on(line[line.length >> 1]);
        p.sweep(line, BEAM, CONCRETE);
        for (const side of [-1, 1]) { p.sweep(line, rail(side * 0.8), STEEL); p.sweep(line, stripe(side), TEAL); }
      }
      // Posts under it, wherever it is off the ground.
      let along = 0, next = 6;
      const long: number[] = track.map((q, i) => (i ? (along += Math.hypot(q.x - track[i - 1].x, q.z - track[i - 1].z)) : 0));
      const at = (s: number) => {
        let i = 1;
        while (i < track.length - 1 && long[i] < s) i++;
        const a = track[i - 1], b = track[i], t = Math.min(1, Math.max(0, (s - long[i - 1]) / (long[i] - long[i - 1] || 1)));
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
      };
      for (; next < along - 3; next += POSTS) {
        const spot = MOVES.map((m) => at(Math.max(1, Math.min(along - 1, next + m)))).find(({ x, z }) => !inTheWay(x, z));
        if (!spot) continue;
        const { x, y, z, yaw } = spot, ground = groundHeight(x, z);
        if (y - ground < 2.4) continue;
        const p = on(spot);
        post(p, x, Math.max(ground, -6) - 0.6, z, y - 2.05, 0.78, CONCRETE);
        // The head that the beam lies on, wider at the top.
        p.sweep([-0.75, 0.75].map((d) => ({ x: x + Math.sin(yaw) * d, y, z: z + Math.cos(yaw) * d })), [[-0.6, -2.3], [0.6, -2.3], [1.45, -1.55], [1.45, -1.3], [-1.45, -1.3], [-1.45, -1.55]], SHADE);
        for (const d of [-0.75, 0.75]) { const g = new THREE.Shape([[-0.6, -2.3], [0.6, -2.3], [1.45, -1.55], [1.45, -1.3], [-1.45, -1.3], [-1.45, -1.55]].map(([a, b]) => new THREE.Vector2(a, b))); p.add(new THREE.ShapeGeometry(g).rotateY(d < 0 ? Math.PI : 0).translate(0, 0, d).rotateY(yaw).translate(x, y, z), SHADE); }
        if (y - ground > 3.5) p.add(new THREE.CylinderGeometry(1.05, 1.2, 0.5, 10).translate(x, Math.max(ground, -6) + 0.1, z), SHADE);
      }
    }
    halt(on({ x: STATION.x, z: STATION.z }));
    const deck = (x0: number, x1: number, z0: number, z1: number, y: number, open: readonly ('n' | 's' | 'e' | 'w')[]) => platform(on({ x: x0, z: z0 }), x0, x1, z0, z1, y, open);
    // The Frozen Crown: a long platform beside the train, and a way over the slope to the terrace.
    const c = BUS_STOPS.crown.stand, x = CROWN.x - 51.5;
    deck(c.x - 5, c.end + 1.5, CROWN.z + 96, c.z - 1.75, c.y, ['s']);
    deck(x - 1.7, x + 1.7, CROWN.z + 81, CROWN.z + 96, c.y, ['s', 'n']);
    // The same at the castle on Cheese Mountain.
    const m = BUS_STOPS.cheese.stand;
    deck(m.end - 1.5, LANDING.x - 10, LANDING.z + 2.4, m.z - 1.75, m.y, ['s', 'n']);
    // A buffer at the end of each line.
    for (const { stand, raised } of Object.values(BUS_STOPS)) {
      const way = Math.sign(stand.end - stand.x), bx = stand.x - way * 1.6, p = on(stand);
      box(p, bx, stand.y - (raised ? 1.4 : 0.4), stand.z, 0.7, (raised ? 1.4 : 0.4) + 1.1, 2.4, IRON);
      for (const s of [-0.7, 0.7]) p.add(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 10).rotateZ(Math.PI / 2).translate(bx + way * 0.5, stand.y + 0.75, stand.z + s), STEEL);
    }
  });
}

/** A platform on posts with a railing round it, except on its open sides. */
function platform(p: Paint, x0: number, x1: number, z0: number, z1: number, y: number, open: readonly ('n' | 's' | 'e' | 'w')[]) {
  const w = x1 - x0, d = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  box(p, mx, y - 0.45, mz, w, 0.42, d, CONCRETE);
  box(p, mx, y - 0.03, mz, w - 0.3, 0.035, d - 0.3, STONE);
  // Along the edge of an open side a yellow line, everywhere else a railing.
  const sides = { n: [x0, z0, x1, z0], s: [x0, z1, x1, z1], w: [x0, z0, x0, z1], e: [x1, z0, x1, z1] } as const;
  for (const [side, [ax, az, bx, bz]] of Object.entries(sides) as [keyof typeof sides, readonly [number, number, number, number]][]) {
    const l = Math.hypot(bx - ax, bz - az), flat = az === bz;
    if (open.includes(side)) { if (l > 8) box(p, (ax + bx) / 2, y + 0.004, az + (side === 'n' ? 0.4 : -0.4), l, 0.012, 0.16, BRASS); continue; }
    for (const up of [0.5, 1.02]) box(p, (ax + bx) / 2, y + up, (az + bz) / 2, flat ? l : 0.07, 0.07, flat ? 0.07 : l, up > 1 ? BRASS : STEEL);
    const n = Math.max(1, Math.round(l / 2.2));
    for (let k = 0; k <= n; k++) box(p, ax + ((bx - ax) * k) / n, y, az + ((bz - az) * k) / n, 0.09, 1.02, 0.09, STEEL);
  }
  const nx = Math.max(1, Math.round(w / 9)), nz = Math.max(1, Math.round(d / 7));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const x = x0 + 0.6 + ((w - 1.2) * i) / nx, z = z0 + 0.6 + ((d - 1.2) * j) / nz, ground = groundHeight(x, z);
    if (y - ground > 0.7) post(p, x, ground - 0.6, z, y - 0.4, 0.34, SHADE);
  }
}

/** The station in town: a platform over the pavement, with stairs at both ends, a roof of glass and steel over its middle, and its own track on the south side. */
function halt(p: Paint) {
  const { x0, x1, z0, z1, stairs } = HALT, { y } = STATION, mz = (z0 + z1) / 2, d = z1 - z0;
  platform(p, x0, x1, z0, z1, y, ['s', 'e', 'w']);
  const steps = 20;
  for (const [from, way] of [[x0, -1], [x1, 1]] as const) {
    for (let k = 0; k < steps; k++) { const up = y * (1 - (k + 1) / (steps + 1)); box(p, from + way * ((k + 0.5) * stairs) / steps, up - 0.22, mz, stairs / steps + 0.03, 0.24, d - 0.3, k % 2 ? CONCRETE : SHADE); }
    for (const z of [z0 + 0.1, z1 - 0.1]) {
      const line: Vec3[] = [{ x: from, y, z }, { x: from + way * stairs, y: 0.1, z }];
      p.sweep(line, [[-0.09, -0.5], [0.09, -0.5], [0.09, 0.05], [-0.09, 0.05]], TEAL);
      p.sweep(line, [[-0.05, 0.95], [0.05, 0.95], [0.05, 1.05], [-0.05, 1.05]], BRASS);
      for (let k = 0; k <= 5; k++) box(p, from + (way * stairs * k) / 5, y + ((0.1 - y) * k) / 5, z, 0.07, 1, 0.07, STEEL);
    }
  }
  // The beam under the train, which begins right here, and the roof on slim posts along the north side.
  const mid = (x0 + x1) / 2, long = 21;
  for (let k = -1; k <= 1; k++) box(p, mid + k * 9, y, z0 + 0.35, 0.16, 3.6, 0.16, TEAL);
  for (let k = 0; k < 9; k++) { const t = k / 8, x = mid - long / 2 + long * t; p.sweep([{ x, y: y + 3.6, z: z0 + 0.1 }, { x, y: y + 4.05, z: z0 + 1.2 }, { x, y: y + 3.95, z: z1 + 0.1 }], [[-0.05, -0.12], [0.05, -0.12], [0.05, 0], [-0.05, 0]], TEAL); }
  p.sweep([{ x: mid - long / 2, y: y + 3.62, z: mz - 0.2 }, { x: mid + long / 2, y: y + 3.62, z: mz - 0.2 }], [[-1.25, 0.32], [0, 0.34], [1.1, 0], [1.1, 0.06], [0, 0.44], [-1.25, 0.42]], '#d8ebe6');
}

/** Bridges, wherever a road or the railway crosses water. */
export function layRiverBridges(land: Mainland) {
  strips(land, (on) => {
    const cross = (points: readonly Vec3[], half: number, road: boolean) => {
      let run: Vec3[] = [];
      const build = () => {
        if (run.length > 2) {
          const p = on(run[run.length >> 1]), h = half, [body, edge] = road ? [STONE, STONE_DARK] : [IRON, SHADE];
          p.sweep(run, [[-h, -0.75], [h, -0.75], [h, -0.02], [-h, -0.02]], road ? STONE_DARK : PLANK);
          for (const s of [-1, 1]) {
            const [a, b] = s > 0 ? [h, h + 0.38] : [-h - 0.38, -h];
            p.sweep(run, [[a, -0.9], [b, -0.9], [b, road ? 0.95 : 1.15], [a, road ? 0.95 : 1.15]], body);
            p.sweep(run, [[a - 0.07, road ? 0.95 : 1.15], [b + 0.07, road ? 0.95 : 1.15], [b + 0.07, road ? 1.1 : 1.28], [a - 0.07, road ? 1.1 : 1.28]], edge);
          }
          let far = 0;
          for (let i = 1; i < run.length - 1; i++) {
            far += Math.hypot(run[i].x - run[i - 1].x, run[i].z - run[i - 1].z);
            if (far < 9) continue;
            far = 0;
            const { x, y, z } = run[i], yaw = Math.atan2(run[i + 1].x - run[i - 1].x, run[i + 1].z - run[i - 1].z), bed = groundHeight(x, z);
            // On a bridge the bed of the river shows how deep it is, but not lower than anybody sees.
            const foot = Math.max(-3.2, Math.min(bed, y - 1));
            if (y - 0.75 > foot) box(p, x, foot, z, h * 2 + 0.9, y - 0.75 - foot, 1.5, road ? STONE : SHADE, yaw);
          }
        }
        run = [];
      };
      for (const q of points) { if (offCoast(q.x, q.z) > -6.5) run.push(q); else if (run.length) { run.push(q); build(); } }
      build();
    };
    const even = (line: { length: number; at(s: number): Vec3 }) => Array.from({ length: Math.ceil(line.length / 2.5) + 1 }, (_, i) => line.at(Math.min(line.length, i * 2.5)));
    for (const { line } of ROADS) cross(even(line), ROADSIDE + 0.15, true);
    cross(even(RAIL), 2.1, false);
  });
}
