import { EVENT_SKILLS, MAX_SKILL, minutesForNext, PACE, SKILLS, xpAt, XP_PER_MINUTE, type Skill, type SkilledEvent } from '../../shared';
import type { Character } from './character';
import type { Rng } from './rng';

export { minutesForNext };

/** All the minutes that somebody has put into their skills. */
function practice({ skills, progress }: Pick<Character, 'skills' | 'progress'>, perPoint = minutesForNext): number {
  let minutes = 0;
  for (const s of SKILLS) {
    minutes += progress[s] ?? 0;
    for (let level = 0; level < (skills[s] ?? 0); level++) minutes += perPoint(level);
  }
  return minutes;
}

/** The experience of someone who earned all of it by practising the skills they have. */
export const xpFromSkills = (c: Pick<Character, 'skills' | 'progress'>) => Math.round(practice(c) * XP_PER_MINUTE * PACE.experience);

/** Nobody was to be above level 10 when the slower pace came in. */
const HIGHEST_THEN = 10;

/** Residents have more skill than their level says, so that players find them at about their own level. */
export const residentXp = (c: Pick<Character, 'skills' | 'progress'>) => Math.min(xpAt(HIGHEST_THEN), Math.round(xpFromSkills(c) * 0.15));
/** How long a point of a skill used to take, in minutes. */
const oldMinutesForNext = (level: number) => 1 + level / 25;

/**
 * Moves someone over who was saved while everything still grew many times faster. Players keep the skills they have, and half of
 * their experience, up to level 10. Residents get the skills that the same practice would give them now, or nobody could catch up with them.
 */
export function fromOldPace(c: Character, xp = practice(c, oldMinutesForNext) * XP_PER_MINUTE) {
  for (const s of SKILLS) {
    if (c.skills[s] === undefined) continue;
    const old = c.skills[s], part = Math.min(0.999, (c.progress[s] ?? 0) / oldMinutesForNext(old));
    if (!c.userId) {
      let minutes = practice({ skills: { [s]: old }, progress: {} }, oldMinutesForNext), level = 0;
      while (minutes >= minutesForNext(level)) minutes -= minutesForNext(level++);
      c.skills[s] = level;
    }
    c.progress[s] = part * minutesForNext(c.skills[s]!);
  }
  c.xp = c.userId ? Math.min(xpAt(HIGHEST_THEN), xp * PACE.experience) : residentXp(c);
}

/**
 * How good somebody is at an event, from 0 for a beginner to 1 for 1000 in all of its main skills (EVENT_SKILLS). What they gain by it
 * has to grow evenly with this number, so that every hundred points are worth the same: about one and a half times the chance to win.
 * That is little at the levels most players have, and adds up to winning most of the time at the very top.
 * `scripts/measure-skills.ts` plays an event over and over and says what the numbers in it come to.
 */
export function knack(host: { skill(c: Character, s: Skill): number }, c: Character, event: SkilledEvent): number {
  let all = 0;
  for (const [s, part] of Object.entries(EVENT_SKILLS[event])) all += part * host.skill(c, s as Skill);
  return all / MAX_SKILL;
}

/**
 * In a contest where everybody does the same thing until time is up, a little more skill would win every time. So everybody has a good or
 * a bad day as well: this multiplies what they get done. The dice are shaped so that the chance to win goes by `BETTER`, whoever else is there.
 */
const DAYS = 0.25, BETTER = 150;
export const goodDay = (random: Rng, able: number) => Math.exp(DAYS * (able * Math.log(BETTER) - Math.log(-Math.log(Math.max(1e-9, random())))));
