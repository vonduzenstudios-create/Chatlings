import { MODELS } from '../../../models/catalogue';
import type { BuildPlace } from './kit';

/**
 * The clinic: a long house open to the street, with a row of beds along its back wall and a bench at either end where
 * medicine is mixed. In the yard in front, medics practise on dummies. The way from the gate to the beds stays free,
 * because they come running along it with a stretcher.
 */
export const buildClinic: BuildPlace = (b, plot, gate) => {
  // It faces the way of the gate, along +x. What is drawn to the right of its middle stands north of it.
  const yaw = Math.PI / 2;
  const { bed, bench } = MODELS.clinic.anchors;
  const house = plot.x - plot.w / 2 + MODELS.clinic.d / 2 + 0.3;
  const at = (p: { x: number; z: number }) => ({ x: house + p.z, z: plot.z - p.x });
  const floor = plot.y + bench[0].y;
  const front = house + MODELS.clinic.d / 2;

  b.put('clinic', house, plot.z, { yaw });
  const yard = b.node(front + 1.7, plot.z);
  b.link(gate, yard);
  // Along the feet of the beds. The middle one is straight ahead.
  const aisle = [...bed].sort((p, q) => p.x - q.x).map((p) => { const { x, z } = at({ x: p.x, z: 0.95 }); return { x: p.x, node: b.node(x, z, floor) }; });
  for (let i = 1; i < aisle.length; i++) b.link(aisle[i - 1].node, aisle[i].node);
  b.link(yard, aisle[2].node);
  const nearest = (x: number) => aisle.reduce((p, q) => (Math.abs(q.x - x) < Math.abs(p.x - x) ? q : p)).node;
  // The middle one first: it is the quickest to get to, and the best to see.
  for (const p of [...bed].sort((p, q) => Math.abs(p.x) - Math.abs(q.x))) b.extra('clinic beds', { ...at(p), y: plot.y + p.y, node: nearest(p.x), heading: yaw });

  // Medics on the far side of a dummy face the street. The near side fills up last.
  const mats = [-2.9, 2.9, -5.8, 5.8].map((z) => ({ x: front + 2.35, z: plot.z + z }));
  for (const m of mats) b.put('practice_mat', m.x, m.z);
  const { stand } = MODELS.practice_mat.anchors;
  const kneel = (side: -1 | 1, end: number) => {
    for (const m of mats) {
      const s = stand.filter((p) => Math.sign(p.x) === side)[end];
      b.spot({ x: m.x + s.x, z: m.z + s.z, node: yard, heading: side < 0 ? yaw : -yaw });
    }
  };
  const mix = (k: number) => { for (const s of [bench[k], bench[3 - k]]) b.spot({ ...at(s), y: floor, node: nearest(s.x), heading: yaw, bench: true }); };
  kneel(-1, 0);
  mix(1);
  kneel(-1, 1);
  mix(0);
  kneel(1, 0);
  kneel(1, 1);

  for (const side of [-1, 1]) {
    for (let z = 3.3; z < plot.d / 2; z += 2.05) b.put('fence', plot.x + plot.w / 2 - 0.3, plot.z + side * z, { yaw });
    b.put('street_lamp', plot.x + plot.w / 2 - 0.5, plot.z + side * 2.1);
    b.put('planter', front + 0.55, plot.z + side * 7.3, { yaw });
  }
};
