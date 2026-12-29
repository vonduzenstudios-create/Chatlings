/**
 * Many people on their way along the same line, in the water or on bikes: everybody has a side that they like, goes round whoever
 * is slower, and nobody ends up inside anybody else.
 */

export interface Mover {
  /** Metres along the line and to the right of it, and how fast both change. */
  s: number; u: number; v: number; w: number;
  /** The speed they are after, and where they like to be. */
  goal: number;
  lane: number;
  beat: number;
}

export interface Room {
  /** Metres between two next to each other, and one behind the other. */
  abreast: number; behind: number;
  /** How quickly they get faster, slower, and to the side. */
  hurry: number; brake: number; dodge: number;
  edges(s: number): { left: number; right: number };
  /** Somebody right in front of them. What does that do to their speed? Metres to the other, along the line and across. */
  meets?(a: Mover, other: Mover, before: number, across: number): number | void;
}

const LONG = 3;
const cell = (s: number, u: number) => Math.floor(s / LONG) * 64 + Math.floor(u) + 32;

export function flow<M extends Mover>(movers: readonly M[], still: readonly M[], dt: number, room: Room) {
  const cells = new Map<number, M[]>();
  for (const m of [...movers, ...still]) {
    const key = cell(m.s, m.u), there = cells.get(key);
    if (there) there.push(m);
    else cells.set(key, [m]);
  }
  for (const m of movers) {
    let { goal } = m, push = (m.lane - m.u) * 0.5;
    const at = Math.floor(m.s / LONG), side = Math.floor(m.u) + 32;
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get((at + i) * 64 + side + j) ?? []) {
      if (o === m) continue;
      const before = o.s - m.s, across = o.u - m.u, gap = Math.abs(across);
      const more = before > 0 && room.meets?.(m, o, before, gap);
      if (more) goal *= more;
      if (gap > room.abreast || before < -room.behind * 0.8 || before > room.behind * 1.8) continue;
      push -= Math.sign(across || m.beat - o.beat) * (room.abreast - gap) * 3.2;
      if (before > 0 && before < room.behind && gap < room.abreast * 0.6) goal = Math.min(goal, Math.max(m.goal * 0.25, o.v - (room.behind - before)));
    }
    m.v += (goal - m.v) * Math.min(1, dt * (goal < m.v ? room.brake : room.hurry));
    m.w += (Math.max(-room.dodge, Math.min(room.dodge, push)) - m.w) * Math.min(1, dt * 5);
    m.s += m.v * dt;
    const { left, right } = room.edges(m.s);
    m.u = Math.max(-left, Math.min(right, m.u + m.w * dt));
  }
}
