import * as THREE from 'three';
import { CANYON } from '../canyon/land';
import { KITCHEN } from '../games/cookoff/kitchen';
import { PARK } from '../games/paintball/field';
import { BULL_LANE } from '../games/bulls/herd';
import { TRACK } from '../run/track';
import { GRASS } from '../sim/bareLand';
import { cheesiness, HILL, hillAt } from '../sim/cheeseHill';
import { HOMEWARD_LINE } from '../sim/cheesePath';
import { CHART, offCoast, sandAt, SHORE_Z } from '../sim/coast';
import { openAt, regionsAt, SETTLEMENTS, type RegionId } from '../sim/country';
import { roadAt, ROADSIDE } from '../sim/countryRoads';
import { CROWN, crownAt } from '../sim/crown';
import { groundHeight, lerp, noise, smooth } from '../sim/land';
import { PLOTS } from '../sim/plots';
import { RAIL } from '../sim/rail';
import { nearPit, outOfPit, worldToPit } from '../sim/titansPit';
import { GLADE } from '../wilds/land';
import { grazed, ploughed, woodAt } from './fields';
import { landscape, lie, MADE, SAND, SNOW_CAP, WET_SAND } from './groundColors';

/**
 * The ground of the mainland, in square tiles. Each is made of squares of all sizes: small where people walk, along roads and coasts and
 * where the land is rough, and large everywhere else. No meshes in here, only lists of numbers, so that a worker can make them.
 */

/** Metres along each side of a tile. */
export const TILE_WIDE = 512;
/** The smallest squares, and how many of them make a tile. */
const SMALL = 2, N = TILE_WIDE / SMALL;
/** The largest squares. */
const LARGE = 32;
/** Beyond this far from the water's edge the bottom of the sea can't be seen. */
const DARK = 26;
/** How far the edges of a tile hang down, so that no gaps show towards the next one. */
const HEM = 3, FAR_HEM = 14;

/** `soft` ground is smooth and shares its corners. `hard` ground has a face of its own for every triangle, which cheese and ice need. */
export interface Soft { position: Float32Array; color: Uint16Array; soft: Int8Array; lie: Uint16Array; stony: Uint8Array; made: Uint8Array | null; index: Uint16Array | Uint32Array }
export interface Hard { position: Float32Array; color: Float32Array; soft: Float32Array; lie: Float32Array; stony: Float32Array; made: Float32Array; cheese: Float32Array; slope: Float32Array }
export interface Tile { i: number; j: number; soft: Soft | null; hard: Hard | null }

/** A home of a magic creature of the sand, among grass. */
export interface Dune { x: number; z: number; size: number }

/** All tiles with any land in them. */
export const TILES: readonly (readonly [i: number, j: number])[] = (() => {
  const out: [number, number][] = [];
  for (let i = Math.floor(CHART.x0 / TILE_WIDE); i * TILE_WIDE < CHART.x0 + CHART.w * 4; i++) for (let j = Math.floor(CHART.z0 / TILE_WIDE); j * TILE_WIDE < CHART.z0 + CHART.d * 4; j++) {
    let land = false;
    for (let a = 0; a <= 32 && !land; a++) for (let b = 0; b <= 32 && !land; b++) land = offCoast((i + a / 32) * TILE_WIDE, (j + b / 32) * TILE_WIDE) < DARK;
    if (land) out.push([i, j]);
  }
  return out;
})();

const C = (hex: string) => new THREE.Color(hex);
/** The mown run of the cheese roll, with some room for its edges. */
export const VERGE = HILL.half + 4;
/** Cheese Mountain, in bands. */
export const MOWN = [C('#93cc67'), C('#74b04f'), C('#84be5b')];
const FOREST_FLOOR = C('#57834a');
const GRAVEL = [C('#a59b89'), C('#8d8577')];
/** Rock, ice and snow on the mountain of the Frozen Crown. */
const SLATES = [C('#66758a'), C('#526175'), C('#7d8ea3')];
const BLUE_ICE = C('#8fc6e2');
const TRODDEN = [C('#c9b27f'), C('#b79f6d')];
/** The layers in the red cliffs, from the bottom up. */
const RED_LAYERS: readonly [number, THREE.Color][] = [[6, C('#8a4634')], [6, C('#a9543a')], [3, C('#e2b184')], [9, C('#c0603c')], [4, C('#d98652')], [8, C('#b0503a')], [3, C('#efc99c')], [7, C('#cf7446')], [6, C('#b8523a')]];
/** Under the trees: fallen leaves, moss and needles. */
const FLOOR: Partial<Record<RegionId, THREE.Color>> = { forest: C('#4c5f33'), pines: C('#4d5236'), birches: C('#66803f'), snow: C('#cbd9e2'), meadow: C('#56793a'), pastures: C('#5d833f'), mountains: C('#566a40'), marsh: C('#4d5c36'), storm: C('#5a6a48') };
const HEATHER = C('#9b6fa0'), MUD = C('#5d5a3c');
/** Sand goes on this far beyond the edge of a home in the dunes, in metres. */
const DUNES = 15;
/** What the canyon's own ground covers: see canyonGround.ts. It dips along its edge. */
export const CANYON_GROUND = { x0: CANYON.x0 - 14, x1: CANYON.x1, z0: CANYON.z0 - 16, z1: CANYON.z1 + 16 };
/** Everything this close to the middle of the Frozen Crown goes round its lake in rings. */
const RINGED = 126;

/** `clear` are circles where nobody has ploughed: x, z and how wide they are, one after the other. */
export function painter(homes: readonly Dune[], clear: Float32Array = new Float32Array()) {
  const color = new THREE.Color(), this_ = new THREE.Color();
  const dunes = homes.map((g) => ({ x: g.x, z: g.z, r: GLADE.edge * g.size + DUNES }));
  const duneAt = (x: number, z: number) => dunes.reduce((most, d) => { const far = Math.hypot(x - d.x, z - d.z); return far < d.r ? Math.max(most, 1 - smooth(d.r - 9, d.r - 3, far + noise(x * 5, z * 5) * 3)) : most; }, 0);
  const { forest, mine } = PLOTS;
  const unploughed = (x: number, z: number) => {
    let least = 1;
    for (let k = 0; k < clear.length; k += 3) { const dx = x - clear[k], dz = z - clear[k + 1], r = clear[k + 2] + 9; if (Math.abs(dx) < r && Math.abs(dz) < r) least = Math.min(least, smooth(r - 7, r, Math.hypot(dx, dz))); }
    return least;
  };
  /** What `paint` has found out about a place. */
  const at = { color, rock: 0, /** How much of it is ploughed and sown, and how much is pasture. */ crops: 0, grazed: 0, cheese: 0, slate: 0, grass: 1, holds: 1, made: MADE.ground as number };

  /** Colours the ground at one point, `h` high and `steep` being how much it rises over a metre. */
  function paint(x: number, z: number, h: number, steep: number) {
    const n = noise(x * 2.1, z * 2.1), off = offCoast(x, z), down = SHORE_Z + off, sand = off > -14 ? sandAt(x, z) : 0, open = openAt(x, z);
    const { grass, crags, made, crops, white, high, red } = landscape(color, x, z);
    at.made = made;
    const wood = Math.hypot(Math.max(0, Math.abs(x - forest.x) - forest.w / 2), Math.max(0, Math.abs(z - forest.z) - forest.d / 2));
    if (wood < 40) color.lerp(FOREST_FLOOR, (1 - smooth(0, 26, wood + n * 6)) * 0.75);
    // Many feet keep the paintball field bare, most of all in the middle.
    const field = Math.hypot(x - PARK.x, z - PARK.z);
    if (field < 200) {
      if (field < PARK.fence + 6) color.lerp(this_.copy(TRODDEN[0]).lerp(TRODDEN[1], Math.abs(noise(x * 6, z * 6))), 0.85 * (1 - smooth(PARK.r - 8, PARK.fence + 3, field + n * 7)) * (n > 0.1 ? 1 : 0.55 + 0.45 * (1 - field / PARK.fence)));
      // Soot and gravel in the yard of the paint works, all round the field and between the halls.
      const yard = Math.max(1 - smooth(74, 84, field + n * 5), Math.abs(x - PARK.x) < 80 && z < PARK.z ? smooth(PARK.z - 126, PARK.z - 104, z + n * 8) : 0) * smooth(PARK.fence - 3, PARK.fence + 1, field) * (1 - smooth(PARK.z + 56, PARK.z + 66, z));
      color.lerp(this_.copy(GRAVEL[0]).lerp(GRAVEL[1], Math.abs(noise(x * 5, z * 5))), yard * 0.85);
    }
    // Hundreds of heels have worn the floor of the Titans' Pit down to sand.
    if (nearPit(x, z)) {
      const { along, across } = worldToPit(x, z), worn = Math.max(1 - smooth(13, 21, outOfPit(along, across) + n * 5), 1 - smooth(4, 7, Math.hypot(across, Math.max(0, Math.abs(along) - 68)) + n * 2));
      color.lerp(this_.copy(TRODDEN[0]).lerp(TRODDEN[1], Math.abs(noise(x * 6, z * 6))), 0.9 * worn);
    }
    // Miners and carts keep the ledge by the mine bare.
    const ledge = smooth(9, 0, Math.hypot(Math.max(0, Math.abs(x - (mine.x - 12)) - 30), Math.max(0, Math.abs(z - (mine.z + 5)) - 16)) + n * 3);
    if (ledge) color.lerp(this_.copy(GRAVEL[0]).lerp(GRAVEL[1], Math.abs(noise(x * 5, z * 5))), ledge);
    // It is dark under trees.
    if (open > 0.35 && off < -6) {
      const [region] = regionsAt(x, z)[0], floor = FLOOR[region];
      if (floor) color.lerp(floor, 0.8 * woodAt(x, z, region, open, off));
    }
    // Heather on the moors, and mud in the hollows of the marsh.
    if (crags > 0.05 && grass < 0.85 && !red && !white) color.lerp(HEATHER, 0.35 * smooth(0.2, 0.7, noise(x * 0.33 + 3, z * 0.29)));
    if (h < 1.2 && off < -14 && open > 0.5) color.lerp(MUD, 0.6 * smooth(1, 0.1, h + n * 0.3));
    // Steep ground is rock, and so are high mountains and any cliff, right down into the water. There is none on a beach.
    // The shader paints the rock itself, with its cracks and ragged edges.
    const early = crags * open;
    let rock = Math.max(smooth(0.62 - early * 1.4, 0.95 - early, steep + n * 0.1), smooth(38, 56, h + n * 9) * (1 - open), smooth(74, 104, h + n * 12) * open * high, smooth(-4, 0, off + n * 2)) * (down > 30 ? 1 - sand : 1);
    if (red > 0.3 && rock > 0) {
      let up = h + 1.6 * noise(x * 0.9, z * 0.9), i = 0;
      while (up > RED_LAYERS[i][0]) { up -= RED_LAYERS[i][0]; i = (i + 1) % RED_LAYERS.length; }
      color.lerp(RED_LAYERS[i][1], rock);
    }
    // Cheese instead of rock. The shader paints it, with its layers and holes.
    const cheesy = cheesiness(x, z);
    let cheese = cheesy * Math.max(rock, smooth(0.5, 0.75, steep));
    const cap = Math.max(smooth(56, 64, h + n * 9 - steep * 5) * (1 - open), smooth(86, 98, h + n * 9 - steep * 14) * open * high) * (1 - cheesy);
    color.lerp(SNOW_CAP, cap);
    rock *= 1 - cap;
    at.slate = 0;
    const dune = duneAt(x, z);
    color.lerp(SAND, dune);
    rock *= 1 - dune;
    if (down > 40) { color.lerp(SAND, smooth(43, 46, down + noise(x * 5, 0) * 1.2) * sand); color.lerp(WET_SAND, smooth(SHORE_Z - 2.2, SHORE_Z, down) * sand); }
    // The Frozen Crown is white all year, with bare rock where it is steep and blue ice in the cracks.
    const crown = crownAt(x, z);
    if (crown) {
      const ice = smooth(0.12, 0.42, crown.share + n * 0.12), bare = crown.r < 100 && steep < 3 ? 0 : smooth(0.85, 1.35, steep + n * 0.35);
      this_.copy(SNOW_CAP).lerp(SLATES[0], bare);
      if (bare > 0.3) this_.lerp(noise(x * 9, z * 9) > 0.2 ? BLUE_ICE : n > 0 ? SLATES[1] : SLATES[2], 0.7 * bare);
      if (crown.r < 63.5) this_.copy(SLATES[1]).lerp(BLUE_ICE, 0.25);
      color.lerp(this_, ice);
      rock = lerp(rock, 0.55 + bare * 0.45, ice);
      at.slate = ice;
    }
    const hill = hillAt(x, z);
    if (hill && hill.s >= -HILL.back - 4 && hill.s <= HILL.end + 4) {
      // Cheese Mountain is mown in bands, light and dark.
      const mown = 1 - smooth(HILL.half - 0.5, HILL.half + 3, hill.d + n * 1.5);
      color.lerp(MOWN[2], mown);
      rock *= 1 - mown;
      cheese *= 1 - mown;
    }
    [at.rock, at.cheese] = [rock, cheese];
    const [g, holds] = lie(Math.max(dune, smooth(43, 46, down + noise(x * 5, 0) * 1.2) * sand), smooth(SHORE_Z - 2.2, SHORE_Z, down), grass * (1 - cap));
    at.grass = g * (1 - rock);
    at.holds = holds * (1 - rock * 0.37);
    // Farmland keeps clear of roads, houses, water and slopes. The shader draws the fields.
    at.crops = at.grazed = 0;
    if (open > 0.5 && off < -14 && steep < 0.45 && rock < 0.3) {
      const level = smooth(-14, -22, off) * smooth(0.5, 0.8, open), sown = Math.max(crops ? smooth(0.4, 0.75, crops) : 0, ploughed(x, z));
      if (sown) at.crops = sown * level * smooth(0.35, 0.2, steep) * tilled(x, z) * (roadAt(x, z, ROADSIDE + 1.5) ? 0 : 1) * unploughed(x, z);
      at.grazed = grazed(x, z) * level * smooth(0.45, 0.3, steep) * tilled(x, z);
    }
    return at;
  }
  return { paint, dunes };
}

/** No crops in people's gardens. */
const tilled = (x: number, z: number) => SETTLEMENTS.reduce((most, s) => { const d = Math.hypot(x - s.x, z - s.z); return d < s.r + 16 ? Math.min(most, smooth(s.r - 4, s.r + 14, d)) : most; }, 1);

/** The height that is drawn. Beside a road the ground is level a little further out than it is, or its squares would cut the edge of the road. */
function drawn(x: number, z: number): number {
  const h = groundHeight(x, z);
  if (Math.abs(x - KITCHEN.x) < KITCHEN.wall && Math.hypot(x - KITCHEN.x, z - KITCHEN.z) < KITCHEN.wall) return h - 0.5;
  // The lane of the bulls goes up and down right beside the road, and comes first.
  const road = BULL_LANE.nearest(x, z, 5) ? null : roadAt(x, z, ROADSIDE + 4);
  return road && Math.abs(h - road.y) < 1.3 ? road.y + GRASS : h;
}

export function groundMaker(homes: readonly Dune[], clear?: Float32Array) {
  const { paint, dunes } = painter(homes, clear);
  /** How large the squares may be here, whatever the lie of the land. `room` is how far the square reaches from its middle. */
  function finest(x: number, z: number, room: number): number {
    if (z > 38 - room && z < 82 + room && x > -185 - room && x < 335 + room) return 2;
    if (hillAt(x, z) || cheesiness(x, z) > 0 || nearPit(x, z) || BULL_LANE.nearest(x, z, 7 + room)) return 2;
    if (Math.abs(offCoast(x, z) - 1) < 12 + room) return 4;
    if (roadAt(x, z, Math.min(30, 7 + room)) || RAIL.nearest(x, z, 7 + room) || HOMEWARD_LINE.nearest(x, z, 6 + room) || TRACK.nearest(x, z, 6 + room)) return 4;
    if (dunes.some((d) => Math.hypot(x - d.x, z - d.z) < d.r + room) || SETTLEMENTS.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 12 + room)) return 4;
    const open = openAt(x, z);
    return open === 0 ? 4 : open < 0.6 ? 8 : 16;
  }
  const inCanyon = (x0: number, z0: number, x1: number, z1: number) => x0 > CANYON_GROUND.x0 + 6 && x1 < CANYON_GROUND.x1 - 6 && z0 > CANYON_GROUND.z0 + 6 && z1 < CANYON_GROUND.z1 - 6;

  /**
   * Where on the run of the cheese roll a point is: metres down it, how far inside a strip of twice `VERGE` metres, and how the ground
   * slopes there. The shader needs it for a smooth lawn with straight stripes.
   */
  const onRun = (x: number, z: number): [number, number, number, number] => {
    const hill = hillAt(x, z), inside = hill && hill.s > -HILL.back - 12 && hill.s < HILL.end + 12 ? VERGE - Math.abs(hill.u) : 0;
    if (!hill || inside <= 0) return [hill?.s ?? 0, 0, 0, 0];
    return [hill.s, inside, (groundHeight(x + 0.7, z) - groundHeight(x - 0.7, z)) / 1.4, (groundHeight(x, z + 0.7) - groundHeight(x, z - 0.7)) / 1.4];
  };

  type P = [number, number, number];
  /** Collects triangles with faces of their own. */
  function hardPart() {
    const positions: number[] = [], colors: number[] = [], lies: number[] = [], cheeses: number[] = [], slopes: number[] = [], softs: number[] = [], made: number[] = [], stony: number[] = [];
    const known = new Map<number, number[]>();
    /** The colour of the ground in one corner, and which way it faces there. */
    const cornerAt = (x: number, z: number) => {
      const key = Math.round(x * 50) * 1e6 + Math.round(z * 50);
      let c = known.get(key);
      if (!c) {
        const east = (groundHeight(x + 1.2, z) - groundHeight(x - 1.2, z)) / 2.4, south = (groundHeight(x, z + 1.2) - groundHeight(x, z - 1.2)) / 2.4, l = Math.hypot(east, 1, south), { color: q, rock } = paint(x, z, groundHeight(x, z), Math.hypot(east, south));
        known.set(key, (c = [q.r, q.g, q.b, -east / l, 1 / l, -south / l, rock]));
      }
      return c;
    };
    const triangle = (a: P, b: P, c: P) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], steep = Math.hypot(u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0]) / Math.abs(u[2] * v[0] - u[0] * v[2]);
      // The Frozen Crown and the cheese have one colour for each triangle, which makes them look chiselled. Everything else is soft.
      const mx = (a[0] + b[0] + c[0]) / 3, mz = (a[2] + b[2] + c[2]) / 3, { color: q, rock: own, cheese, slate } = paint(mx, mz, groundHeight(mx, mz), steep);
      const { r, g, b: blue } = q, white = slate > 0.2, hard = Math.max(white ? 1 : 0, cheese);
      for (const [x, y, z] of [a, b, c]) {
        positions.push(x, y, z);
        const here = hard < 0.3 ? cornerAt(x, z) : null, soft = 1 - smooth(0.05, 0.3, hard), rock = here ? here[6] : own;
        if (here) colors.push(here[0], here[1], here[2]); else colors.push(r, g, blue);
        if (here) softs.push(here[3] * soft, here[4] * soft, here[5] * soft); else softs.push(0, 0, 0);
        made.push(white ? MADE.rock : MADE.ground);
        stony.push(white || cheese > 0.05 ? 0 : rock);
        const [down, inside, east, south] = onRun(x, z);
        cheeses.push(cheese, down, inside);
        slopes.push(east, south);
        const { grass, holds } = paint(x, z, y, 0);
        lies.push(grass * (1 - rock), holds * (1 - rock * 0.37));
      }
    };
    return {
      triangle,
      done: (): Hard | null => positions.length ? { position: new Float32Array(positions), color: new Float32Array(colors), soft: new Float32Array(softs), lie: new Float32Array(lies), stony: new Float32Array(stony), made: new Float32Array(made), cheese: new Float32Array(cheeses), slope: new Float32Array(slopes) } : null,
    };
  }

  /** Collects smooth ground, corner by corner. */
  function softPart(x0: number, z0: number) {
    const position: number[] = [], color: number[] = [], soft: number[] = [], lies: number[] = [], stony: number[] = [], made: number[] = [], index: number[] = [];
    const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255), half = (v: number) => THREE.DataUtils.toHalfFloat(v);
    return {
      index,
      corner(x: number, y: number, z: number, nx: number, ny: number, nz: number) {
        const p = paint(x, z, y, Math.hypot(nx, nz) / ny);
        position.push(x - x0, y, z - z0);
        for (const v of [p.color.r, p.color.g, p.color.b]) color.push(Math.round(Math.max(0, Math.min(1, v)) * 65535));
        soft.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0);
        lies.push(half(p.grass), half(p.holds));
        stony.push(byte(p.rock), byte(p.crops), byte(p.grazed), 0);
        made.push(p.made, 0, 0, 0);
        return position.length / 3 - 1;
      },
      /** The same corner again, but lower. */
      below(k: number, deep: number) {
        position.push(position[k * 3], position[k * 3 + 1] - deep, position[k * 3 + 2]);
        for (const [list, n] of [[color, 3], [soft, 4], [lies, 2], [stony, 4], [made, 4]] as const) for (let i = 0; i < n; i++) list.push(list[k * n + i]);
        return position.length / 3 - 1;
      },
      done: (): Soft | null => index.length ? {
        position: new Float32Array(position), color: new Uint16Array(color), soft: new Int8Array(soft), lie: new Uint16Array(lies), stony: new Uint8Array(stony),
        made: made.some((m) => m) ? new Uint8Array(made) : null, index: position.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index),
      } : null,
    };
  }

  /** How large the squares of each tile are, and the heights of their corners, which are only kept for a few tiles because they take up room. */
  const known = new Map<string, { size: Uint8Array; heights: Float32Array | null }>();
  const forget = () => { const full = [...known.values()].filter((k) => k.heights); for (const k of full.slice(0, -6)) k.heights = null; };
  /** The height of the ground as it is drawn, which between the corners of the larger squares isn't quite what it is in `groundHeight`. */
  function heightOn(x: number, z: number): number {
    const i = Math.floor(x / TILE_WIDE), j = Math.floor(z / TILE_WIDE), tile = known.get(`${i} ${j}`);
    if (!tile) return groundHeight(x, z);
    if (!tile.heights) {
      tile.heights = new Float32Array((N + 1) * (N + 1)).fill(NaN);
      known.delete(`${i} ${j}`);
      known.set(`${i} ${j}`, tile);
      forget();
    }
    const { size } = tile, heights = tile.heights!, W = N + 1, p = (x - i * TILE_WIDE) / SMALL, q = (z - j * TILE_WIDE) / SMALL, s = size[Math.floor(q) * N + Math.floor(p)];
    const a = Math.floor(p / s) * s, b = Math.floor(q / s) * s, u = (p - a) / s, v = (q - b) / s;
    const at = (c: number, d: number) => { const k = d * W + c; return Number.isNaN(heights[k]) ? (heights[k] = drawn(i * TILE_WIDE + c * SMALL, j * TILE_WIDE + d * SMALL)) : heights[k]; };
    const h00 = at(a, b), h10 = at(a + s, b), h01 = at(a, b + s), h11 = at(a + s, b + s);
    const finer = (c: number, d: number) => s > 1 && c >= 0 && d >= 0 && c < N && d < N && size[d * N + c] < s, west = finer(a - 1, b), south = finer(a, b + s), east = finer(a + s, b), north = finer(a, b - 1);
    if (!west && !south && !east && !north) {
      if ((a / s + b / s) % 2) return u + v < 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
      return v > u ? h00 + (h11 - h01) * u + (h01 - h00) * v : h00 + (h10 - h00) * u + (h11 - h10) * v;
    }
    // Round its middle, with another corner in every side that smaller squares lie beside.
    const h = s / 2, mid = at(a + h, b + h), du = u - 0.5, dv = v - 0.5, flat = Math.abs(du) > Math.abs(dv), out = Math.max(Math.abs(du), Math.abs(dv)) * 2;
    if (!out) return mid;
    const [from, to, has, c, d] = flat ? (du > 0 ? [h10, h11, east, a + s, b + h] : [h00, h01, west, a, b + h]) : dv > 0 ? [h01, h11, south, a + h, b + s] : [h00, h10, north, a + h, b];
    const t = (flat ? dv : du) / out + 0.5, half = has ? at(c, d) : (from + to) / 2;
    return mid + ((t < 0.5 ? from + (half - from) * t * 2 : half + (to - half) * (t * 2 - 1)) - mid) * out;
  }

  /** A tile as it looks from close by. */
  function near(i: number, j: number): Tile {
    const X = i * TILE_WIDE, Z = j * TILE_WIDE, W = N + 1, heights = new Float32Array(W * W).fill(NaN), size = new Uint8Array(N * N);
    /** Heights at the corners of the smallest squares, each worked out once. */
    const high = (a: number, b: number) => { const k = b * W + a; return Number.isNaN(heights[k]) ? (heights[k] = drawn(X + a * SMALL, Z + b * SMALL)) : heights[k]; };
    const mark = (a: number, b: number, s: number) => { for (let q = b; q < b + s; q++) size.fill(s, q * N + a, q * N + a + s); };
    // Squares are cut in four until they are small enough for what is there, and lie close enough to the real ground.
    const cut = (a: number, b: number, s: number) => {
      const metres = s * SMALL, h = s / 2, x = X + (a + h) * SMALL, z = Z + (b + h) * SMALL;
      const split = () => { cut(a, b, h); cut(a + h, b, h); cut(a, b + h, h); cut(a + h, b + h, h); };
      if (s > 1 && metres > finest(x, z, metres * 0.71)) {
        if (metres > 4 && offCoast(x, z) > DARK + metres * 0.75) return mark(a, b, s);
        return split();
      }
      if (metres > 4 && offCoast(x, z) < DARK) {
        const [p, q, r, t] = [high(a, b), high(a + s, b), high(a, b + s), high(a + s, b + s)];
        const off = Math.max(Math.abs(high(a + h, b + h) - (p + q + r + t) / 4), Math.abs(high(a + h, b) - (p + q) / 2), Math.abs(high(a, b + h) - (p + r) / 2), Math.abs(high(a + s, b + h) - (q + t) / 2), Math.abs(high(a + h, b + s) - (r + t) / 2));
        if (off > metres * 0.05) return split();
      }
      mark(a, b, s);
    };
    const big = LARGE / SMALL;
    for (let a = 0; a < N; a += big) for (let b = 0; b < N; b += big) cut(a, b, big);
    // No square may lie beside one that is less than half as large.
    for (let again = true; again;) {
      again = false;
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
        const s = size[b * N + a];
        if (s < 4 || a % s || b % s) continue;
        let least = s;
        for (let k = 0; k < s; k++) {
          if (a) least = Math.min(least, size[(b + k) * N + a - 1]);
          if (a + s < N) least = Math.min(least, size[(b + k) * N + a + s]);
          if (b) least = Math.min(least, size[(b - 1) * N + a + k]);
          if (b + s < N) least = Math.min(least, size[(b + s) * N + a + k]);
        }
        if (least < s / 2) { again = true; for (const [p, q] of [[0, 0], [s / 2, 0], [0, s / 2], [s / 2, s / 2]]) mark(a + p, b + q, s / 2); }
      }
    }
    known.set(`${i} ${j}`, { size, heights });
    forget();
    const soft = softPart(X, Z), hard = hardPart(), { index } = soft;
    // First the triangles, by the numbers of their corners in the grid, and which way each corner faces.
    const faces: number[] = [], nx = new Float32Array(W * W), ny = new Float32Array(W * W), nz = new Float32Array(W * W), step = SMALL;
    const face = (p: number, q: number, r: number) => {
      const [px, pz, qx, qz, rx, rz] = [p % W, Math.floor(p / W), q % W, Math.floor(q / W), r % W, Math.floor(r / W)], ux = (qx - px) * step, uz = (qz - pz) * step, vx = (rx - px) * step, vz = (rz - pz) * step;
      const uy = heights[q] - heights[p], vy = heights[r] - heights[p], fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
      for (const k of [p, q, r]) { nx[k] += fx; ny[k] += fy; nz[k] += fz; }
      faces.push(p, q, r);
    };
    const hems: [number, number][] = [];
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const s = size[b * N + a];
      if (a % s || b % s) continue;
      const m = s * SMALL, x0 = X + a * SMALL, z0 = Z + b * SMALL;
      if (inCanyon(x0, z0, x0 + m, z0 + m)) continue;
      if ([x0, x0 + m].every((x) => [z0, z0 + m].every((z) => offCoast(x, z) > DARK))) continue;
      const crowned = Math.hypot(x0 + m / 2 - CROWN.x, z0 + m / 2 - CROWN.z);
      if (crowned < 140 && [x0, x0 + m].every((x) => [z0, z0 + m].every((z) => Math.hypot(x - CROWN.x, z - CROWN.z) < RINGED))) continue;
      const at = (p: number, q: number) => { high(p, q); return q * W + p; }, h = s / 2;
      const finer = (p: number, q: number) => s > 1 && p >= 0 && q >= 0 && p < N && q < N && size[q * N + p] < s;
      // Round the square: its corners, and the middle of every side beside smaller squares.
      const round = [at(a, b)];
      if (finer(a - 1, b)) round.push(at(a, b + h));
      round.push(at(a, b + s));
      if (finer(a, b + s)) round.push(at(a + h, b + s));
      round.push(at(a + s, b + s));
      if (finer(a + s, b)) round.push(at(a + s, b + h));
      round.push(at(a + s, b));
      if (finer(a, b - 1)) round.push(at(a + h, b));
      const cx = x0 + m / 2, cz = z0 + m / 2;
      if (cheesiness(cx, cz) > 0 || (hillAt(cx, cz) && onRun(cx, cz)[1] > -1) || (crowned < 260 && (crownAt(cx, cz)?.share ?? 0) > 0.02)) {
        const point = (k: number): P => [X + (k % W) * SMALL, heights[k], Z + Math.floor(k / W) * SMALL];
        const list = round.length === 4 ? ((a / s + b / s) % 2 ? [[0, 1, 3], [3, 1, 2]] : [[0, 1, 2], [0, 2, 3]]).map((t) => t.map((k) => round[k])) : round.map((k, n) => [k, round[(n + 1) % round.length], at(a + h, b + h)]);
        for (const [p, q, r] of list) hard.triangle(point(p), point(q), point(r));
        continue;
      }
      if (round.length === 4) {
        if ((a / s + b / s) % 2) { face(round[0], round[1], round[3]); face(round[3], round[1], round[2]); }
        else { face(round[0], round[1], round[2]); face(round[0], round[2], round[3]); }
      } else { const middle = at(a + h, b + h); round.forEach((k, n) => face(k, round[(n + 1) % round.length], middle)); }
      // The edges of the tile. In the order in which the hem faces outwards.
      const side = (from: number, to: number) => hems.push([from, to]);
      if (a === 0) side(at(a, b), at(a, b + s));
      if (b + s === N) side(at(a, b + s), at(a + s, b + s));
      if (a + s === N) side(at(a + s, b + s), at(a + s, b));
      if (b === 0) side(at(a + s, b), at(a, b));
    }
    const numbers = new Int32Array(W * W).fill(-1);
    const number = (k: number) => {
      if (numbers[k] >= 0) return numbers[k];
      const a = k % W, b = Math.floor(k / W), x = X + a * SMALL, z = Z + b * SMALL;
      let [p, q, r] = [nx[k], ny[k], nz[k]];
      // On the edge both tiles have to agree.
      if (a === 0 || b === 0 || a === N || b === N) { p = groundHeight(x - 3, z) - groundHeight(x + 3, z); r = groundHeight(x, z - 3) - groundHeight(x, z + 3); q = 6; }
      const l = Math.hypot(p, q, r) || 1;
      return (numbers[k] = soft.corner(x, heights[k], z, p / l, q / l, r / l));
    };
    for (const k of faces) index.push(number(k));
    for (const [from, to] of hems) {
      const p = number(from), q = number(to), u = soft.below(p, HEM), v = soft.below(q, HEM);
      index.push(p, u, q, q, u, v);
    }
    return { i, j, soft: soft.done(), hard: hard.done() };
  }

  /** The same tile from kilometres away: one square for every 32 metres. */
  function far(i: number, j: number): Tile {
    const X = i * TILE_WIDE, Z = j * TILE_WIDE, n = TILE_WIDE / LARGE, W = n + 3, soft = softPart(X, Z);
    const heights = Float32Array.from({ length: W * W }, (_, k) => groundHeight(X + ((k % W) - 1) * LARGE, Z + (Math.floor(k / W) - 1) * LARGE)), numbers = new Map<number, number>();
    const number = (a: number, b: number) => {
      const k = (b + 1) * W + a + 1;
      let found = numbers.get(k);
      if (found === undefined) {
        const p = heights[k - 1] - heights[k + 1], r = heights[k - W] - heights[k + W], l = Math.hypot(p, 2 * LARGE, r);
        numbers.set(k, (found = soft.corner(X + a * LARGE, heights[k], Z + b * LARGE, p / l, (2 * LARGE) / l, r / l)));
      }
      return found;
    };
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if ([a, a + 1].every((p) => [b, b + 1].every((q) => offCoast(X + p * LARGE, Z + q * LARGE) > DARK))) continue;
      const [p, q, r, s] = [number(a, b), number(a, b + 1), number(a + 1, b + 1), number(a + 1, b)];
      if ((a + b) % 2) soft.index.push(p, q, s, s, q, r); else soft.index.push(p, q, r, p, r, s);
      const hem = (from: number, to: number) => { const u = soft.below(from, FAR_HEM), v = soft.below(to, FAR_HEM); soft.index.push(from, u, to, to, u, v); };
      if (a === 0) hem(p, q);
      if (b === n - 1) hem(q, r);
      if (a === n - 1) hem(r, s);
      if (b === 0) hem(s, p);
    }
    return { i, j, soft: soft.done(), hard: null };
  }

  /** The top of the Frozen Crown and its cliffs go round the lake in rings, down to where the squares begin. */
  function crown(): Hard {
    const RINGS = [52, 58, 61, 63, 64.6, 65.8, 67, 69.5, 71.5, 73.4, 74.2, 77, 80, 83, 86, 89, 91, 93, 95, 97, 99, 101, 103, 105, 107.5, 110, 113, 116, 119, 122, 125, 128, 131, 134], AROUND = 264;
    const hard = hardPart();
    const point = (i: number, k: number): P => {
      const a = ((k + (i % 2) / 2) / AROUND) * Math.PI * 2, x = CROWN.x + Math.sin(a) * RINGS[i], z = CROWN.z + Math.cos(a) * RINGS[i];
      return [x, groundHeight(x, z) - (i === RINGS.length - 1 ? 1.5 : 0), z];
    };
    for (let i = 1; i < RINGS.length; i++) {
      const inner = Array.from({ length: AROUND + 2 }, (_, k) => point(i - 1, k)), outer = Array.from({ length: AROUND + 2 }, (_, k) => point(i, k));
      for (let k = 0; k < AROUND; k++) {
        if (i % 2) { hard.triangle(inner[k], outer[k], inner[k + 1]); hard.triangle(outer[k], outer[k + 1], inner[k + 1]); }
        else { hard.triangle(inner[k], outer[k], outer[k + 1]); hard.triangle(inner[k], outer[k + 1], inner[k + 1]); }
      }
    }
    return hard.done()!;
  }
  return { near, far, crown, heightOn, paint, /** Whether a tile has been made in full. */ has: (i: number, j: number) => known.has(`${i} ${j}`) };
}
