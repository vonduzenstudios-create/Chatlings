import type { ModelId } from '../../../models/catalogue';
import type { Placement } from '../../../shared';
import { facing, type Glade, roundGlade } from '../../wilds/land';
import { groundHeight } from '../land';
import type { Spot, Track, World } from '../world';

/** What every glade has where magic creatures live: a path round it, and room to stand. */

export interface Tools {
  put(model: ModelId, x: number, z: number, more?: Partial<Placement>): void;
  node(x: number, z: number, y?: number): number;
  link(a: number, b: number): void;
  tracks: Track[];
  spots: World['spots'];
  /** Every glade that magic creatures live in. */
  glades: Glade[];
}

const TAU = Math.PI * 2;

/** Creatures live here from now on. `round` is the path round it, and people arrive from `from`. */
export function settle({ glades, spots }: Pick<Tools, 'glades' | 'spots'>, glade: Glade, round: readonly number[], from: { x: number; z: number }) {
  const k = facing(glade, from), g = { ...glade, id: glades.length, node: round[k], side: (k * TAU) / 8 };
  glades.push(g);
  standRound(g, round, from, spots);
}

/** Path nodes round a glade. */
export function roundOf(g: Glade, { node, link }: Pick<Tools, 'node' | 'link'>): number[] {
  const round = Array.from({ length: 8 }, (_, k) => { const p = roundGlade(g, k); return node(p.x, p.z, groundHeight(p.x, p.z)); });
  round.forEach((n, k) => link(n, round[(k + 1) % 8]));
  return round;
}

/** Room to stand round a glade, facing in. The best places are on the side where people arrive, with their friends beside them. */
function standRound(g: Glade, round: readonly number[], from: { x: number; z: number }, spots: World['spots']) {
  const way = Math.atan2(from.x - g.x, from.z - g.z), here: (Spot & { off: number })[] = [];
  [13.2 * g.size, 13.2 * g.size + 1.3].forEach((d, row) => {
    const n = Math.floor((d * TAU) / 1.35);
    for (let i = 0; i < n; i++) {
      const a = ((i + row / 2) / n) * TAU, k = Math.round(a / (TAU / 8)) % 8;
      // The ways in from the ring stay free.
      if (Math.abs(Math.sin(a - (k * TAU) / 8)) * d < 0.9) continue;
      const x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d;
      here.push({ x, y: groundHeight(x, z), z, node: round[k], heading: a + Math.PI, place: g.biome, glade: g.id, off: Math.abs(Math.atan2(Math.sin(a - way), Math.cos(a - way))) * 13 + row * 9 });
    }
  });
  here.sort((a, b) => a.off - b.off);
  spots[g.biome].push(...here.map(({ off: _, ...s }) => s));
}
