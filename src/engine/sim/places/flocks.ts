import type { AnimalKind, Placement } from '../../../shared';
import { MODELS, type ModelId } from '../../../models/catalogue';
import { LINES_TO } from '../../coach/express';
import { regionOf, regionsAt, SETTLEMENTS, toFresh, toSea, type RegionId } from '../country';
import { roadAt, ROADSIDE } from '../countryRoads';
import { groundHeight } from '../land';
import { onPlot } from '../plots';
import { RAIL } from '../rail';
import { between, makeRng, pickWeighted } from '../rng';

/** Sheep and cows that graze round the villages and the farms. Each flock keeps to a circle of free, nearly level ground. */
export interface Flock { kind: Extract<AnimalKind, 'sheep' | 'cow'>; many: number; x: number; y: number; z: number; r: number }

/** How likely each kind is beside a village, for every landscape where they are kept, and the most flocks of one village. */
const KEPT: Partial<Record<RegionId, { sheep: number; cow: number; most: number }>> = {
  pastures: { sheep: 2, cow: 2, most: 3 }, moor: { sheep: 4, cow: 0.3, most: 3 }, meadow: { sheep: 1, cow: 1.4, most: 2 }, fields: { sheep: 0.6, cow: 2, most: 2 }, birches: { sheep: 1, cow: 1, most: 1 }, steppe: { sheep: 0.6, cow: 2, most: 2 },
};
const WIDE = [8, 13] as const;

export function flocksOf(placements: readonly Placement[]): Flock[] {
  const r = makeRng(6060), out: Flock[] = [];
  for (const s of SETTLEMENTS) {
    const kept = KEPT[regionOf(s.x, s.z)];
    if (!kept || !s.y) continue;
    const reach = s.r + 90, near = placements.filter((p) => Math.abs(p.x - s.x) < reach + 20 && Math.abs(p.z - s.z) < reach + 20);
    for (let n = 0, tries = 0; n < kept.most && tries < 90; tries++) {
      const a = r() * Math.PI * 2, wide = between(r, ...WIDE), d = between(r, s.r * 0.75, reach - wide), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
      if (toFresh(x, z) < wide + 12 || toSea(x, z) < wide + 40 || onPlot(x, z, wide + 6) || roadAt(x, z, ROADSIDE + wide + 1) || RAIL.nearest(x, z, wide + 6)) continue;
      if (Object.values(LINES_TO).some((l) => l.nearest(x, z, wide + 5)) || out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + wide + 4)) continue;
      if (near.some((p) => Math.hypot(p.x - x, p.z - z) < wide + 0.6 + (Math.max(MODELS[p.model as ModelId].w, MODELS[p.model as ModelId].d) * p.scale) / 2)) continue;
      const y = groundHeight(x, z);
      // On dry land, and not on what somebody has sown.
      if (y < 0.5 || regionsAt(x, z).some(([id, share]) => id === 'fields' && share > 0.4)) continue;
      if ([0, 1, 2, 3, 4, 5, 6, 7].some((i) => Math.abs(groundHeight(x + Math.sin(i * 0.785) * wide, z + Math.cos(i * 0.785) * wide) - y) > 1.6)) continue;
      const kind = pickWeighted(r, [['sheep', kept.sheep], ['cow', kept.cow]] as const);
      out.push({ kind, many: kind === 'cow' ? 2 + Math.floor(r() * 3) : 4 + Math.floor(r() * 4), x, y, z, r: wide });
      n++;
    }
  }
  return out;
}
