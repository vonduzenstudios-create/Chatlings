import type { Activity } from './people';

/** A character's one overall level, next to the skills. All that is kept is their experience. The level follows from it. */

/** Experience for a minute of ordinary work. Everything else that gives some is measured by it. */
export const XP_PER_MINUTE = 10;

/** Work that gives experience without teaching a skill. At pace 1, a minute counts as a full minute. Practising a skill gives it by itself. */
export const WORK_PACE: Partial<Record<Activity, number>> = { work: 1 };

/** Experience needed to go from one level to the next. The first takes three minutes, and each after it one minute more. */
export const xpForNext = (level: number) => (2 + level) * XP_PER_MINUTE;

/** All the experience that a level takes, from the start: the sum of `xpForNext` over every level before it. */
export const xpAt = (level: number) => ((level - 1) * (level + 4) * XP_PER_MINUTE) / 2;

/** `xpAt` the other way round. Everybody starts at level 1, and there is no highest level. */
export const levelAt = (xp: number) => Math.floor((Math.sqrt(25 + (8 * xp) / XP_PER_MINUTE) - 3) / 2);
