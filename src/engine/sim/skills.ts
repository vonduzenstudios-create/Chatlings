export { minutesForNext } from '../../shared';

/** Everyone has a strength of 100 plus their skill; a side's share of the total is its chance to win. */
export const winChance = (mine: number, theirs: number) => (100 + mine) / (200 + mine + theirs);
