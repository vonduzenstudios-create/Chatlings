/** Active minutes needed to go from one level to the next: one minute, plus a little more each time. */
export const minutesForNext = (level: number) => 1 + level / 25;

/** Everyone has a strength of 100 plus their skill; a side's share of the total is its chance to win. */
export const winChance = (mine: number, theirs: number) => (100 + mine) / (200 + mine + theirs);
