import type { ModelId } from '../../models/catalogue';
import { MODELS } from '../../models/catalogue';
import { TRACKS } from '../coach/express';
import { noise } from '../sim/bareLand';
import { offCoast, sandAt } from '../sim/coast';
import { openAt, regionsAt, SETTLEMENTS, toFresh, type RegionId } from '../sim/country';
import { roadAt, ROADS, ROADSIDE } from '../sim/countryRoads';
import { groundHeight } from '../sim/land';
import { RAIL } from '../sim/rail';
import { makeRng } from '../sim/rng';
import { dice, edgesIn, fieldAt, grazed, ploughed, roomForFields, UNCUT, woodAt } from './fields';
import { TILE_WIDE } from './groundTile';

/**
 * The woods and everything else that grows wild out in the country. Tens of thousands of trees, so they are no part of the town plan:
 * nobody bumps into them, and the simulation knows nothing of them. They are made with the ground they stand on.
 */

/** Plants come in groves: squares with everything in them, so that whole groves can be left out of a picture. */
export const GROVE = 128;

export interface Kind { model: ModelId; /** Its usual size, and how much that varies. */ scale: number; vary: number; /** Metres from its middle that it keeps for itself. */ room: number; tall: boolean }
const tall = (model: ModelId, scale: number, vary = 0.35, room = 2.6): Kind => ({ model, scale, vary, room, tall: true });
const low = (model: ModelId, scale = 1, vary = 0.5, room = 1): Kind => ({ model, scale, vary, room, tall: false });
export const KINDS = {
  oak: tall('tree_forest_oak', 1.25), pine: tall('tree_tall_pine', 1.5, 0.7, 2.2), birch: tall('tree_birch', 1.3, 0.5, 2), maple: tall('tree_maple', 1.3), fir: tall('snow_fir', 1.2, 0.7, 2.3), smallOak: tall('tree_oak', 2, 0.9, 2), smallPine: tall('tree_pine', 2, 1.1, 1.7),
  yew: tall('tree_yew', 0.9), dead: tall('tree_dead', 1.6, 0.8, 1.4), palm: tall('tree_palm', 1.25, 0.4, 1.8), mangrove: tall('mangrove', 0.9, 0.3, 3), cactus: tall('cactus', 1.1, 0.7, 1.2), willow: tall('tree_willow', 1.35, 0.5, 2.6), poplar: tall('tree_poplar', 1.25, 0.25, 1.4),
  bush: low('bush', 1.3, 0.9), fern: low('fern', 0.8), flowers: low('flowers', 1.2), tuft: low('grass_tuft', 1.6), rock: low('rock', 1.4, 1.2), boulder: low('boulder', 1.1, 0.9, 2.4), red: low('red_rock', 1, 0.9, 2.6), reeds: low('reeds', 1.2), stump: low('stump', 1.2),
  gorse: low('gorse', 1.25, 0.7, 1.2), long: low('tall_grass', 1.2, 0.5, 0.8), heather: low('heather', 1.3, 0.7, 0.9), wild: low('wildflowers', 1.15, 0.5, 0.9), fallen: low('fallen_tree', 1, 0.5, 2.6), haystack: low('haystack', 1, 0.3, 2.4), hay: low('hay', 1.15, 0.1, 1.2), milestone: low('milestone', 1.1, 0.1, 0.5),
  hedge: low('hedgerow', 1, 0.24, 0.5), wall: low('stone_wall', 1, 0.05, 0.3), fence: low('rail_fence', 1, 0.05, 0.3), gate: low('field_gate', 1, 0, 0.3),
} as const;
type KindId = keyof typeof KINDS;
export const KIND_LIST = Object.values(KINDS) as readonly Kind[];
const NUMBER = Object.fromEntries((Object.keys(KINDS) as KindId[]).map((id, i) => [id, i])) as Record<KindId, number>;

/** What grows in a landscape: how thick its woods are, how much of it they cover, and what stands in them and between them. */
type Mix = readonly (readonly [KindId, number])[];
interface Growth {
  /** Trees to a hectare in a wood. */ thick: number; trees: Mix;
  /** Low things to a hectare under the trees. */ under: number; floor: Mix;
  /** Things to a hectare out in the open. */ open: number; between: Mix;
  /** Thickets to a square of 128 m, and what they are made of. */ thickets: number; tangle: Mix;
}
const LEAFY_TANGLE: Mix = [['bush', 5], ['gorse', 2.5], ['long', 4], ['wild', 2], ['smallOak', 1.6], ['boulder', 0.4], ['fern', 1]];
const GROWTH: Record<RegionId, Growth> = {
  forest: { thick: 105, trees: [['oak', 5], ['smallOak', 2.4], ['birch', 1], ['maple', 0.45], ['pine', 1.5], ['yew', 0.5]], under: 95, floor: [['fern', 8], ['bush', 3], ['smallOak', 1], ['stump', 0.8], ['fallen', 0.5], ['long', 2], ['rock', 0.7], ['wild', 0.7]], open: 60, between: [['bush', 3], ['fern', 5], ['wild', 3], ['long', 4], ['stump', 1], ['fallen', 0.4], ['smallOak', 1.2]], thickets: 1.2, tangle: LEAFY_TANGLE },
  fields: { thick: 60, trees: [['oak', 2], ['smallOak', 2]], under: 40, floor: [['bush', 2], ['long', 2]], open: 14, between: [['wild', 2], ['long', 3], ['bush', 1]], thickets: 0, tangle: LEAFY_TANGLE },
  redrock: { thick: 0, trees: [['cactus', 1]], under: 0, floor: [['tuft', 1]], open: 72, between: [['cactus', 4], ['red', 4.5], ['tuft', 6], ['long', 1.5], ['rock', 2], ['dead', 0.8], ['bush', 0.8]], thickets: 1.6, tangle: [['cactus', 4], ['red', 3], ['rock', 2], ['tuft', 4], ['dead', 0.6]] },
  steppe: { thick: 26, trees: [['smallOak', 2], ['dead', 1]], under: 30, floor: [['long', 5], ['bush', 1.5]], open: 68, between: [['long', 9], ['tuft', 5], ['bush', 2], ['rock', 1.6], ['wild', 0.8], ['dead', 0.4], ['smallOak', 0.6]], thickets: 1, tangle: [['long', 6], ['bush', 3], ['boulder', 0.9], ['rock', 1.5], ['smallOak', 1], ['gorse', 1]] },
  snow: { thick: 62, trees: [['fir', 1]], under: 14, floor: [['fir', 1], ['rock', 2], ['fallen', 0.6]], open: 13, between: [['fir', 4], ['rock', 4], ['boulder', 2], ['dead', 0.6]], thickets: 0.7, tangle: [['fir', 5], ['boulder', 1.4], ['rock', 2]] },
  pines: { thick: 120, trees: [['pine', 5], ['smallPine', 2.5], ['fir', 0.3]], under: 75, floor: [['fern', 7], ['smallPine', 1], ['rock', 1.5], ['fallen', 0.7], ['stump', 0.8], ['long', 1.5], ['bush', 1]], open: 48, between: [['smallPine', 1.8], ['rock', 2], ['fern', 5], ['long', 3], ['wild', 1.4], ['stump', 1], ['fallen', 0.5]], thickets: 1, tangle: [['smallPine', 3], ['fern', 4], ['boulder', 0.8], ['rock', 1.5], ['bush', 2]] },
  pastures: { thick: 52, trees: [['oak', 1], ['smallOak', 2]], under: 45, floor: [['bush', 2], ['fern', 2], ['long', 2]], open: 34, between: [['wild', 6], ['long', 6], ['flowers', 1], ['smallOak', 0.7], ['gorse', 1.5], ['rock', 1.2]], thickets: 0.9, tangle: LEAFY_TANGLE },
  birches: { thick: 90, trees: [['birch', 8], ['maple', 0.3], ['smallPine', 0.6]], under: 70, floor: [['fern', 5], ['bush', 2.5], ['wild', 2], ['long', 3], ['fallen', 0.4], ['rock', 0.8]], open: 46, between: [['birch', 1.2], ['bush', 2], ['wild', 4], ['long', 5], ['rock', 0.8]], thickets: 1.1, tangle: [['birch', 1.8], ['bush', 4], ['long', 4], ['wild', 2], ['gorse', 1]] },
  moor: { thick: 20, trees: [['smallPine', 1], ['dead', 1]], under: 30, floor: [['heather', 3], ['fern', 2]], open: 78, between: [['heather', 11], ['long', 3.5], ['gorse', 2.4], ['rock', 2], ['boulder', 0.8], ['tuft', 2], ['dead', 0.25], ['smallPine', 0.2]], thickets: 1.2, tangle: [['heather', 6], ['gorse', 4], ['boulder', 1.2], ['rock', 2]] },
  dunes: { thick: 34, trees: [['palm', 1]], under: 26, floor: [['long', 3], ['bush', 1]], open: 44, between: [['tuft', 6], ['long', 5], ['cactus', 1], ['palm', 0.8], ['rock', 1]], thickets: 1.3, tangle: [['palm', 2], ['long', 6], ['bush', 1.5], ['rock', 1]] },
  marsh: { thick: 40, trees: [['mangrove', 2], ['willow', 1.6], ['dead', 1.2], ['smallOak', 1]], under: 60, floor: [['reeds', 5], ['fern', 3], ['long', 3], ['fallen', 0.6]], open: 95, between: [['reeds', 9], ['long', 5], ['tuft', 2], ['bush', 2], ['dead', 0.4], ['willow', 0.3]], thickets: 1.3, tangle: [['reeds', 9], ['long', 3], ['willow', 0.7], ['bush', 1.5]] },
  storm: { thick: 50, trees: [['smallPine', 3], ['pine', 1], ['dead', 0.6]], under: 40, floor: [['fern', 3], ['rock', 2], ['long', 2], ['fallen', 0.8]], open: 46, between: [['rock', 3], ['boulder', 1.4], ['long', 5], ['gorse', 2], ['heather', 2], ['smallPine', 0.8], ['dead', 0.4]], thickets: 1, tangle: [['gorse', 4], ['boulder', 1.4], ['rock', 2], ['long', 3]] },
  mountains: { thick: 78, trees: [['pine', 2], ['smallPine', 3], ['fir', 0.4]], under: 45, floor: [['fern', 3], ['rock', 2], ['smallPine', 1], ['fallen', 0.6]], open: 40, between: [['smallPine', 2], ['rock', 4], ['boulder', 1.6], ['long', 4], ['wild', 2], ['gorse', 1]], thickets: 0.9, tangle: [['boulder', 1.6], ['rock', 3], ['smallPine', 2], ['bush', 2], ['long', 2]] },
  meadow: { thick: 72, trees: [['oak', 2.4], ['smallOak', 3], ['birch', 1], ['smallPine', 0.6]], under: 55, floor: [['bush', 3], ['fern', 3], ['long', 2], ['fallen', 0.4], ['wild', 1]], open: 40, between: [['wild', 5], ['long', 7], ['bush', 2.2], ['smallOak', 1.1], ['gorse', 1], ['rock', 0.7]], thickets: 1.2, tangle: LEAFY_TANGLE },
};
/** What goes round fields, and stands beside roads. `none` is an open side. */
type Line = 'hedge' | 'wall' | 'fence' | 'none';
const LINES: Partial<Record<RegionId, readonly (readonly [Line, number])[]>> = {
  fields: [['hedge', 6], ['fence', 1], ['none', 2]], meadow: [['hedge', 6], ['fence', 2], ['wall', 1.4], ['none', 3]], pastures: [['wall', 7], ['hedge', 1], ['fence', 1.4], ['none', 2]], birches: [['fence', 4], ['hedge', 3], ['none', 4]],
  steppe: [['fence', 5], ['wall', 1], ['none', 4]], moor: [['wall', 6], ['none', 4]], storm: [['wall', 6], ['none', 4]], forest: [['fence', 2], ['wall', 1], ['none', 5]], pines: [['fence', 2], ['none', 5]], mountains: [['wall', 3], ['fence', 1], ['none', 4]], marsh: [['fence', 2], ['none', 5]], redrock: [['fence', 1], ['none', 5]], snow: [['fence', 1], ['none', 5]], dunes: [['fence', 1], ['none', 5]],
};
const OPEN: readonly (readonly [Line, number])[] = [['none', 1]];
/** What stands in rows beside the roads of each landscape. */
const ROWS: Partial<Record<RegionId, KindId>> = { fields: 'poplar', meadow: 'smallOak', pastures: 'smallOak', birches: 'birch', dunes: 'palm', marsh: 'willow', steppe: 'poplar' };

/** Some of a list, each as often as its number says. */
function choose<T>(list: readonly (readonly [T, number])[], luck: number): T {
  let left = luck * list.reduce((s, [, n]) => s + n, 0);
  for (const [id, n] of list) if ((left -= n) <= 0) return id;
  return list[0][0];
}

/** Numbers for each plant: its kind, where it stands, its heading and its size. */
export const PLANT = 6;
/** The plants of a tile, grove by grove. In each grove the tall ones come first. */
export interface Plants { data: Float32Array; /** For every grove: where its plants begin, how many there are, and how many of those are tall. */ groves: Uint32Array }

/** Circles that nothing may grow in: x, z and how wide they are, one after the other. */
export function gardener(taken: Float32Array): { plantsOn: (i: number, j: number, high?: (x: number, z: number) => number) => Plants; /** Whether there is room for something this wide. `close` is for what belongs beside a road. */ free: (x: number, z: number, room: number, close?: boolean) => boolean } {
  const SQUARE = 16, near = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / SQUARE) * 65_536 + Math.floor(z / SQUARE);
  const keep = (x: number, z: number, room: number) => { const k = key(x, z), list = near.get(k); if (list) list.push(x, z, room); else near.set(k, [x, z, room]); };
  // What is wider than a square goes in all that it touches.
  const wide: [number, number, number][] = [];
  for (let k = 0; k < taken.length; k += 3) if (taken[k + 2] > 12) wide.push([taken[k], taken[k + 1], taken[k + 2]]); else keep(taken[k], taken[k + 1], taken[k + 2]);
  for (const line of TRACKS) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4));
    for (let k = 0; k < n; k++) keep(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, 3);
  }
  const free = (x: number, z: number, room: number, close = false) => {
    if (roadAt(x, z, close ? ROADSIDE + 0.4 : ROADSIDE + 1.5 + room) || RAIL.nearest(x, z, 4 + room)) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const list = near.get(key(x + i * SQUARE, z + j * SQUARE));
      if (list) for (let k = 0; k < list.length; k += 3) if ((list[k] - x) ** 2 + (list[k + 1] - z) ** 2 < (list[k + 2] + room) ** 2) return false;
    }
    return !wide.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < (r + room) ** 2);
  };

  const inVillage = (x: number, z: number, room: number) => SETTLEMENTS.some((s) => Math.abs(s.x - x) < s.r + room && Math.abs(s.z - z) < s.r + room && Math.hypot(s.x - x, s.z - z) < s.r + room);

  // What stands beside the roads, for each tile that a road goes through: fences, walls and hedges for a while, or a row of trees.
  interface Beside { id: KindId; x: number; z: number; yaw: number }
  const beside = new Map<number, Beside[]>(), tileOf = (x: number, z: number) => Math.floor(x / TILE_WIDE) * 65_536 + Math.floor(z / TILE_WIDE);
  ROADS.forEach(({ line }, n) => {
    const r = makeRng(n * 97 + 3), put = (id: KindId, s: number, off: number) => {
      const p = line.at(s), x = p.x + Math.cos(p.heading) * off, z = p.z - Math.sin(p.heading) * off, k = tileOf(x, z), list = beside.get(k), it = { id, x, z, yaw: p.heading + Math.PI / 2 };
      if (list) list.push(it); else beside.set(k, [it]);
    };
    for (const side of [-1, 1]) for (let s = 14 + r() * 40; s < line.length - 14;) {
      const p = line.at(s), region = regionsAt(p.x, p.z)[0][0], long = 45 + r() * 120, kind = choose(LINES[region] ?? OPEN, r()), row = ROWS[region], rows = r() < 0.4 && row;
      const end = Math.min(s + long, line.length - 14);
      if (kind !== 'none') for (let q = s; q < end; q += 4) if (kind !== 'hedge' || r() > 0.05) put(kind, q, side * (ROADSIDE + 2.5));
      if (rows) for (let q = s; q < end; q += 11 + r() * 1.5) put(row, q, side * (ROADSIDE + (kind === 'none' ? 4.6 : 6.4)));
      s = end + (r() < 0.5 ? 8 : 20 + r() * 50);
    }
    for (let s = 250; s < line.length - 100; s += 500) put('milestone', s, ROADSIDE + 0.9);
  });

  /** `high` is the height of the ground as it is drawn there. */
  function plantsOn(i: number, j: number, high: (x: number, z: number) => number = groundHeight): Plants {
    const r = makeRng(i * 7919 + j * 104_729 + 5), side = TILE_WIDE / GROVE, all: number[] = [], X = i * TILE_WIDE, Z = j * TILE_WIDE;
    const groves = Array.from({ length: side * side }, () => ({ talls: [] as number[], lows: [] as number[] }));
    const steep = (x: number, z: number, y: number) => Math.hypot(high(x + 1.5, z) - y, high(x, z + 1.5) - y) / 1.5;
    /** Plants something if there is room for it. Everything goes to the grove it stands in. */
    const plant = (id: KindId, x: number, z: number, { size = r(), yaw = r() * Math.PI * 2, close = false, room = KINDS[id].room } = {}): boolean => {
      const a = Math.floor((x - X) / GROVE), b = Math.floor((z - Z) / GROVE), kind = KINDS[id];
      if (a < 0 || b < 0 || a >= side || b >= side || !free(x, z, room, close)) return false;
      const y = high(x, z), slope = steep(x, z, y);
      if (y < 0.15 || slope > (kind.tall ? 0.75 : 1) || (kind.tall && y > 95 + 20 * noise(x, z))) return false;
      const scale = kind.scale * (1 - kind.vary / 2 + size * kind.vary), { talls, lows } = groves[a * side + b];
      keep(x, z, room * 0.8);
      (kind.tall ? talls : lows).push(NUMBER[id], x, y - 0.05 - slope * (MODELS[kind.model].w * scale * (kind.tall ? 0.05 : 0.2)), z, yaw, scale);
      return true;
    };

    // First what has its own place: beside the roads, and round the fields.
    for (const { id, x, z, yaw } of beside.get(tileOf(X, Z)) ?? []) if (openAt(x, z) > 0.3 && offCoast(x, z) < -7 && !inVillage(x, z, 3)) plant(id, x, z, { yaw, close: true });
    for (const { x, z, yaw, luck, along } of edgesIn(X, Z, TILE_WIDE, 4)) {
      const off = offCoast(x, z);
      if (off > -12) continue;
      const open = openAt(x, z);
      if (open < 0.7 || (Math.max(ploughed(x, z), grazed(x, z)) < 0.5 && regionsAt(x, z)[0][0] !== 'fields')) continue;
      const region = regionsAt(x, z)[0][0], line = choose(LINES[region] ?? OPEN, luck);
      if (line === 'none' || inVillage(x, z, 5) || woodAt(x, z, region, open, off) > 0.35) continue;
      // A gate in the middle of some sides, and gaps where the hedge has died.
      if (Math.abs(along - 0.5) < 0.026 && (luck * 37) % 1 < 0.7) { plant('gate', x, z, { yaw }); continue; }
      if (r() < (line === 'fence' ? 0.02 : 0.06)) continue;
      if (plant(line, x, z, { yaw, size: r() }) && line !== 'fence' && r() < 0.1) { const s = r() < 0.5 ? 1 : -1; plant(r() < 0.3 ? 'oak' : 'smallOak', x + Math.sin(yaw) * s * 1.6, z + Math.cos(yaw) * s * 1.6, { room: 1 }); }
    }

    for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) {
      const x0 = X + a * GROVE, z0 = Z + b * GROVE;
      // As many tries as the thickest wood needs. Most of them come to nothing.
      for (let k = 0; k < TRIES; k++) {
        const x = x0 + r() * GROVE, z = z0 + r() * GROVE, luck = r(), which = r(), off = offCoast(x, z);
        if (off > -6) continue;
        // Reeds, willows and thickets along quiet banks.
        if (off > -30 && luck > 0.45 && toFresh(x, z) < 40) {
          const [region] = regionsAt(x, z)[0], bare = sandAt(x, z) > 0.5;
          if (region !== 'snow' && region !== 'redrock') {
            if (off > -13) { if (!bare || luck > 0.9) plant(bare && which < 0.35 ? (which < 0.06 ? 'fallen' : 'rock') : 'reeds', x, z); }
            else if (luck > 0.7 && openAt(x, z) > 0.3 && !inVillage(x, z, 6)) plant(choose(BANKS, which), x, z);
            continue;
          }
        }
        // Nothing grows as thick as this.
        if (luck > MOST_TREES && 1 - luck > MOST_LOW) continue;
        const open = openAt(x, z);
        if (open < 0.06) continue;
        const [region] = regionsAt(x, z)[0], g = GROWTH[region], wood = woodAt(x, z, region, open, off), low = 1 - luck;
        let id: KindId | null = null;
        if (luck < (wood * g.thick) / HA) id = choose(g.trees, which);
        else if (low < (wood * g.under) / HA) id = choose(g.floor, which);
        else if (low < ((1 - wood) * g.open) / HA || (low < MOST_LOW && region !== 'snow' && region !== 'redrock' && Math.abs(wood - 0.5) < 0.42)) id = choose(wood > 0.08 ? EDGES : g.between, which);
        if (!id || (open < 0.3 && (KINDS[id].tall || MODELS[KINDS[id].model].h > 2))) continue;
        // People keep their fields clear, but for some of the pastures, which wait for the scythe.
        const field = fieldAt(x, z), sown = Math.max(region === 'fields' ? roomForFields(x, z) : 0, ploughed(x, z));
        if (sown > 0.3 && field.edge > 2.4) {
          const crop = dice(field.strip + 3.7, field.row + 3.7);
          if (field.edge > 7 && crop > 0.8 && which < 0.5 && k % 5 === 0) plant(which < 0.09 ? 'haystack' : 'hay', x, z);
          continue;
        }
        if (field.edge > 3 && wood < 0.1 && KINDS[id].tall && which > 0.5 && grazed(x, z) > 0.5) id = 'wild';
        if (field.edge > 3 && wood < 0.1 && grazed(x, z) > 0.5 && dice(field.strip + 7, field.row + 23) > UNCUT && k % 3) continue;
        if (!inVillage(x, z, 8 + KINDS[id].room)) plant(id, x, z);
      }
      // Thickets, with everything close together.
      const cx = x0 + GROVE / 2, cz = z0 + GROVE / 2, about = GROWTH[regionsAt(cx, cz)[0][0]];
      for (let n = Math.floor(about.thickets + r()); n > 0; n--) {
        const x = x0 + r() * GROVE, z = z0 + r() * GROVE, wide = 4 + r() * 8;
        if (offCoast(x, z) > -20 || openAt(x, z) < 0.5 || inVillage(x, z, 14) || ploughed(x, z) > 0.1 || roomForFields(x, z) * Number(regionsAt(x, z)[0][0] === 'fields')) continue;
        for (let k = 0; k < wide * 3.2; k++) { const w = r() * Math.PI * 2, d = wide * r() ** 0.7; plant(choose(about.tangle, r()), x + Math.sin(w) * d, z + Math.cos(w) * d, { size: r() * (1 - (d / wide) * 0.5) }); }
      }
    }
    const out: number[] = [];
    for (const { talls, lows } of groves) {
      out.push(all.length / PLANT, (talls.length + lows.length) / PLANT, talls.length / PLANT);
      for (const list of [talls, lows]) for (const v of list) all.push(v);
    }
    return { data: new Float32Array(all), groves: new Uint32Array(out) };
  }
  return { plantsOn, free };
}

/** Tries for every grove, and how many that makes to a hectare. */
const TRIES = 460, HA = TRIES / (GROVE / 100) ** 2;
const MOST_TREES = Math.max(...Object.values(GROWTH).map((g) => g.thick)) / HA, MOST_LOW = Math.max(...Object.values(GROWTH).flatMap((g) => [g.under, g.open])) / HA;
/** Where a wood ends, and beside rivers and lakes. */
const EDGES: Mix = [['bush', 6], ['fern', 4], ['long', 5], ['gorse', 2], ['wild', 3], ['smallOak', 0.8]], BANKS: Mix = [['willow', 1.3], ['long', 5], ['bush', 3], ['wild', 2], ['rock', 1.5], ['boulder', 0.5], ['fallen', 0.4], ['smallOak', 0.8]];
