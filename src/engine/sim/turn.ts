/** Turns from one heading towards another the short way round, by at most `max`. */
export function turnTo(from: number, to: number, max: number) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-max, Math.min(max, d));
}
