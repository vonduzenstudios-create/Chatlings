import { BENCHES, BOWL, byHill, SPANS, TIER } from '../../sim/cheeseHill';
import { arcSeats, rowSeats, type Seat } from '../../sim/seats';

/** A stand on Cheese Mountain, which metre of the run it is at, and how near the cheese has to be for people there to get excited. */
export interface CheeseStand { s: number; near: number; seats: Seat[] }

/** The bowl at the finish, the benches halfway, the two spans over the run, and the castle at the top. */
export function cheeseStands(): CheeseStand[] {
  const bowl = (from: number, to: number) => arcSeats({ x: BOWL.x, z: BOWL.z, r: BOWL.inner + 0.3 + TIER.deep * 0.55, y: BOWL.y + TIER.first, rows: BOWL.rows, rise: TIER.rise, deep: TIER.deep, from: BOWL.heading + from, to: BOWL.heading + to });
  /** A row on something at height `y`. `turn` is away from looking down the hill, to the left. */
  const row = (s: number, u: number, turn: number, wide: number, y: number, more = {}) => {
    const p = byHill(s, u);
    return rowSeats({ x: p.x, z: p.z, yaw: p.heading + turn, wide, y, rows: 1, rise: 0, deep: 1, ...more });
  };
  const inCastle = [-10, -18, -26].flatMap((s) => [-1, 1].flatMap((side) => row(s, side * 16.9, side * Math.PI / 2, 7.6, 80, { apart: 0.95 })));
  return [
    { s: 185, near: 60, seats: bowl(BOWL.from, BOWL.to) },
    { s: 186, near: 60, seats: bowl(-BOWL.to, -BOWL.from) },
    { s: 74, near: 26, seats: BENCHES.at.flatMap((s) => { const p = byHill(s, BENCHES.u); return rowSeats({ x: p.x, z: p.z, yaw: p.heading + Math.PI / 2, wide: 7.6, y: p.y + 0.35, rows: 5, rise: 0.6, deep: 1.05 }); }) },
    ...SPANS.map(({ s }) => ({ s, near: 30, seats: [0, Math.PI].flatMap((turn) => row(s + (turn ? -1.6 : 1.6), 0, turn, 15, byHill(s, 0).y + 19.15)) })),
    { s: -2, near: 24, seats: [...inCastle, ...row(-0.6, 8.6, 0, 9, 88), ...row(-0.6, -8.6, 0, 9, 88)] },
  ];
}
