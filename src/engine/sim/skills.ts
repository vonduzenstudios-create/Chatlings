import { minutesForNext, SKILLS, XP_PER_MINUTE } from '../../shared';
import type { Character } from './character';

export { minutesForNext };

/** The experience of someone who earned all of it by practising the skills they have. */
export function xpFromSkills({ skills, progress }: Pick<Character, 'skills' | 'progress'>): number {
  let minutes = 0;
  for (const s of SKILLS) {
    minutes += progress[s] ?? 0;
    for (let level = 0; level < (skills[s] ?? 0); level++) minutes += minutesForNext(level);
  }
  return Math.round(minutes * XP_PER_MINUTE);
}

/** Everyone has a strength of 100 plus their skill; a side's share of the total is its chance to win. */
export const winChance = (mine: number, theirs: number) => (100 + mine) / (200 + mine + theirs);
