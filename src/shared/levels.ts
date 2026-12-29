import { MAX_LEVEL, xpForNext } from './pace';
import type { Activity } from './people';

/** A character's one overall level, next to the skills. All that is kept is their experience. The level follows from it. */

/** Experience for a minute of ordinary work, before `PACE.experience`. Everything else that gives some is measured by it. */
export const XP_PER_MINUTE = 10;

/** Work that gives experience without teaching a skill. At pace 1, a minute counts as a full minute. Practising a skill gives it by itself. */
export const WORK_PACE: Partial<Record<Activity, number>> = { work: 1 };

/** What each level takes from the start, by level. */
const STARTS = [0, 0];
for (let level = 1; level < MAX_LEVEL; level++) STARTS.push(STARTS[level] + xpForNext(level));

/** All the experience that a level takes, from the start. */
export const xpAt = (level: number) => STARTS[level];

/** `xpAt` the other way round. Everybody starts at level 1. */
export function levelAt(xp: number): number {
  let low = 1, high = MAX_LEVEL;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (STARTS[middle] <= xp) low = middle;
    else high = middle - 1;
  }
  return low;
}
