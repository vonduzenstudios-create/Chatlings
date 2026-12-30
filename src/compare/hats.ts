import type * as THREE from 'three';
import type { V3 } from '../models/kit/sculpt';
import { HATS } from '../models/people/hats';
import type { HatShape } from '../models/people/hatKit';
import { B } from '../models/people/rig';
import { ITEMS } from '../shared/items';
import { Fine } from './fine';
import { seat, type Fit } from './heads';
import { pack, unpack } from './mesh';
import { TILE, type TileId } from './tiles';

/** The game's own hats, resized to sit on the caricature heads, with a surface to go with the better models. */

const MADE_OF: Record<string, TileId> = {
  'wool-cap': TILE.canvas, 'baseball-cap': TILE.canvas, 'bucket-hat': TILE.canvas, headband: TILE.canvas, 'flat-cap': TILE.canvas, beret: TILE.canvas, bandana: TILE.canvas, 'captains-cap': TILE.canvas,
  'cowboy-hat': TILE.leather, 'frog-hood': TILE.canvas, 'pirate-hat': TILE.leather, 'top-hat': TILE.canvas, 'wizard-hat': TILE.canvas, 'jester-hat': TILE.canvas, 'chef-hat': TILE.canvas, 'propeller-cap': TILE.canvas,
};
export const HAT_LIST = Object.keys(HATS).sort((a, b) => Object.keys(ITEMS).indexOf(a) - Object.keys(ITEMS).indexOf(b)).map((id) => ({ id, name: (ITEMS as Record<string, { name: string }>)[id].name }));

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function hatFor(hat: string, fit: Fit): THREE.BufferGeometry[] {
  const to = seat(hat, fit), E = 0.0005;
  return ([0, 1, 2] as const).map((lod) => {
    const f = new Fine(lod, true);
    f.bone(B.head, () => f.of(MADE_OF[hat] ?? TILE.none, () => (HATS as Record<string, HatShape>)[hat].build(f)));
    const s = f.shape();
    for (let i = 0; i < s.pos.length; i += 3) {
      const p: V3 = [s.pos[i], s.pos[i + 1], s.pos[i + 2]], q = to(p), n = [s.nor[i], s.nor[i + 1], s.nor[i + 2]];
      const j = [0, 1, 2].map((c) => { const e = to([p[0] + (c === 0 ? E : 0), p[1] + (c === 1 ? E : 0), p[2] + (c === 2 ? E : 0)]); return [e[0] - q[0], e[1] - q[1], e[2] - q[2]] as V3; });
      const w = [cross(j[1], j[2]), cross(j[2], j[0]), cross(j[0], j[1])], m = [0, 1, 2].map((c) => w[0][c] * n[0] + w[1][c] * n[1] + w[2][c] * n[2]), l = Math.hypot(...m) || 1;
      for (let c = 0; c < 3; c++) { s.pos[i + c] = q[c]; s.nor[i + c] = m[c] / l; }
      const a = (i / 3) * 4;
      // What spins or floats does so round a point, which moves along.
      if (s.anim[a]) { const o = to([s.anim[a + 1], s.anim[a + 2], s.anim[a + 3]]); for (let c = 0; c < 3; c++) s.anim[a + 1 + c] = o[c]; }
    }
    return unpack(pack(s));
  });
}
