import { onRoad, type Ground } from '../brawl/ground';
import { FOUNTAIN, SQUARE, type World } from './world';

/** Where a crowd stands round the monument in the town square, when an event starts there. */

/** Right in front of it, on the side of the sea. Kept free for whoever has something to do there. */
export const IN_FRONT = { x: FOUNTAIN.x, y: SQUARE.y, z: FOUNTAIN.z + FOUNTAIN.r + 0.9 };

interface Place { x: number; y: number; z: number; node: number; heading: number }
let known: { world: World; places: Place[]; tried: number } | null = null;

/** Rings round the monument, as many as it takes. */
export function roundTheMonument(i: number, { world, ground, nodeBy }: { world: World; ground: Pick<Ground, 'at'>; nodeBy(x: number, z: number): number }): Place {
  if (known?.world !== world) known = { world, places: [], tried: 0 };
  const { places } = known;
  while (places.length <= i && known.tried < 9000) {
    // A sunflower's spiral, starting from the edge of the fountain.
    const k = known.tried++, a = k * 2.39996, r = Math.sqrt((FOUNTAIN.r + 1.6) ** 2 + k * 0.62);
    const x = FOUNTAIN.x + Math.sin(a) * r, z = FOUNTAIN.z + Math.cos(a) * r, y = ground.at(x, z);
    if (y === null || onRoad(x, z) || Math.hypot(x - IN_FRONT.x, z - IN_FRONT.z) < 1.8) continue;
    places.push({ x, y, z, node: nodeBy(x, z), heading: Math.atan2(FOUNTAIN.x - x, FOUNTAIN.z - z) });
  }
  return places[i % places.length];
}
