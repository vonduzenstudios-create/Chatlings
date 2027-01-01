import { BAY, BAYS, GAP, inRing, RING } from '../../games/bulls/ring';
import { BULL_LANE, HALF, routeAt } from '../../games/bulls/herd';
import { BAY_MIDDLE, GATE_MIDDLE } from '../../../models/world/bullring';
import { trackAt } from '../../run/track';
import { roadAt, ROADSIDE } from '../countryRoads';
import type { BuildPlace } from './kit';

/** The Bullring, and the lane with fences that leads there from the end of the street, over the running track. */
export const buildBullring: BuildPlace = (b, _plot, gate) => {
  for (let i = 0; i < BAYS; i++) {
    const a = RING.gate + GAP + (i + 0.5) * BAY;
    b.put('ring_bay', RING.x + Math.sin(a) * BAY_MIDDLE, RING.z + Math.cos(a) * BAY_MIDDLE, { yaw: a });
  }
  b.put('bull_gate', RING.x + Math.sin(RING.gate) * GATE_MIDDLE, RING.z + Math.cos(RING.gate) * GATE_MIDDLE, { yaw: RING.gate });

  // Low fences on either side, with gaps where people come across: at the street, where the herd cuts the corner, at the running track, on the way to the sky tower and at the road to the north.
  const step = 2.5, gaps = (x: number, z: number) => !!trackAt(x, z, 5.4) || Math.abs(routeAt(x, z)?.u ?? 9) < HALF + 0.6 || Math.hypot(x + 70, z + 62) < 4 || !!roadAt(x, z, ROADSIDE + 0.9);
  for (let s = 7.5; s < BULL_LANE.length - 12; s += step) for (const side of [-1, 1]) {
    const p = BULL_LANE.at(s + step / 2), x = p.x - Math.cos(p.heading) * side * 3.95, z = p.z + Math.sin(p.heading) * side * 3.95;
    if (gaps(x, z)) continue;
    b.put('fence', x, z, { y: p.y, yaw: p.heading + Math.PI / 2, scale: 1.25 });
  }

  // In through the gate, and round the alley behind the fence. Whoever is there stands at the fence and looks at the sand.
  const node = (ahead: number, right: number) => { const p = inRing(ahead, right); return b.node(p.x, p.z); };
  const inside = node(-15.2, 0), sand = node(-7, 0), middle = node(0, 0);
  for (const [from, to] of [[gate, inside], [inside, sand], [sand, middle]]) b.link(from, to);
  for (const side of [-1, 1]) {
    let last = inside;
    for (let i = 1; i <= 6; i++) {
      const a = side * (0.42 + ((i - 1) / 5.5) * (Math.PI - 0.42)), next = node(-Math.cos(a) * 15.2, Math.sin(a) * 15.2);
      b.link(last, next);
      last = next;
      if (i > 1 && i < 6) for (const k of [-0.05, 0.05]) {
        const p = inRing(-Math.cos(a + k) * 14.9, Math.sin(a + k) * 14.9);
        b.spot({ x: p.x, z: p.z, node: next, heading: Math.atan2(RING.x - p.x, RING.z - p.z) });
      }
    }
  }
  for (const side of [-1, 1]) { const p = inRing(-31.5, side * 7.6); b.put('street_lamp', p.x, p.z); }
};
