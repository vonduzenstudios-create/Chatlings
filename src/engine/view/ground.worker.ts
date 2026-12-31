import { sower, type Patch } from './cover.sow';
import { gardener, type Plants } from './plants';
import { groundMaker, TILE_WIDE, TILES, type Dune, type Hard, type Tile } from './groundTile';

/** Makes the ground of the mainland away from the page, tile by tile. All of it takes about half a minute, and nothing may wait for that. After that it makes the grass round the cameras, wherever they go. */

/** What the page asks for: first where the creatures of the sand live, then where cameras are now, whenever they have moved. `taken` are circles where nothing wild may grow: x, z and how wide they are. */
export type Ask = { homes: readonly Dune[]; taken: Float32Array; /** The same, for what shouldn't stand in the middle of a ploughed field. */ clear: Float32Array } | { eyes: readonly { x: number; z: number }[] } | { /** Patches of grass, the ones that matter most first. A new list takes the place of the old one. */ patches: readonly (readonly [number, number])[] };
/** `kind` is how the tile looks from close by or from afar, or the mountain of the Frozen Crown. `left` is how many there are to come. */
export type Made = { kind: 'near' | 'far'; tile: Tile; plants: Plants | null; left: number } | { kind: 'crown'; hard: Hard; left: number } | { kind: 'patch'; patch: Patch };

const port = self as unknown as { onmessage: (e: MessageEvent<Ask>) => void; postMessage(message: Made, transfer: Transferable[]): void };
const buffers = (part: object | null) => (part ? Object.values(part).filter((v) => v).map((v: Float32Array) => v.buffer) : []);

let eyes: readonly { x: number; z: number }[] = [{ x: 0, z: 0 }], patches: (readonly [number, number])[] = [];
let wake = () => {};
port.onmessage = ({ data }) => {
  if ('eyes' in data) { eyes = data.eyes; return; }
  if ('patches' in data) { patches = [...data.patches]; wake(); return; }
  const maker = groundMaker(data.homes, data.clear), { plantsOn, free } = gardener(data.taken), sow = sower(maker, free), waiting = [...TILES];
  const away = ([i, j]: readonly [number, number]) => Math.min(...eyes.map(({ x, z }) => Math.hypot((i + 0.5) * TILE_WIDE - x, (j + 0.5) * TILE_WIDE - z)));
  // The whole land as it looks from afar comes first, so that there is ground everywhere.
  TILES.forEach(([i, j], k) => {
    const tile = maker.far(i, j);
    port.postMessage({ kind: 'far', tile, plants: null, left: TILES.length * 2 - k }, buffers(tile.soft) as Transferable[]);
  });
  let crowned = false, busy = false;
  const grass = () => {
    for (let n = 0; n < 6 && patches.length;) {
      const patch = sow(...patches.shift()!);
      if (patch) { n++; port.postMessage({ kind: 'patch', patch }, [patch.data.buffer]); }
    }
  };
  const next = () => {
    grass();
    if (waiting.length) {
      // Then whatever is nearest to a camera.
      let best = 0;
      for (let k = 1; k < waiting.length; k++) if (away(waiting[k]) < away(waiting[best])) best = k;
      const [[i, j]] = waiting.splice(best, 1), tile = maker.near(i, j), plants = plantsOn(i, j, maker.heightOn);
      port.postMessage({ kind: 'near', tile, plants, left: waiting.length + (crowned ? 0 : 1) }, [...buffers(tile.soft), ...buffers(tile.hard), ...buffers(plants)] as Transferable[]);
      if (!crowned && TILES.length - waiting.length === 5) {
        crowned = true;
        const hard = maker.crown();
        port.postMessage({ kind: 'crown', hard, left: waiting.length }, buffers(hard) as Transferable[]);
      }
    }
    // In between it hears where the cameras have gone.
    busy = waiting.length > 0 || patches.length > 0;
    if (busy) setTimeout(next, 0);
  };
  wake = () => { if (!busy) { busy = true; next(); } };
  wake();
};
