import { MAX_SKILL, minutesForNext, PACE } from './pace';
import type { Skill } from './people';

/**
 * The way somebody fights with their bare hands. Nobody picks one: it comes from how they spend their days.
 * It changes how a fight looks and hardly at all who wins it.
 */
export const FIGHT_STYLES = {
  box: { name: 'Fisticuffs', now: 'puts up their fists like everybody else' },
  dojo: { name: 'Martial arts', now: 'has learned martial arts at the dojo' },
  kicks: { name: 'High kicks', now: 'has the legs to fight with high kicks' },
  heavy: { name: 'Heavy hitting', now: 'has grown strong enough for haymakers' },
  sly: { name: 'Dirty tricks', now: 'fights with dirty tricks now' },
} as const;
export type FightStyle = keyof typeof FIGHT_STYLES;

/** The level at which a skill starts to show in a fight, about three hours of nothing else, and at which the best move comes with it, after about ten. */
export const STYLE_FROM = 30, MASTER_FROM = 60;

/** Which skills lead to which style. The highest of them counts. */
const LEADS_TO: Record<Exclude<FightStyle, 'box'>, readonly Skill[]> = {
  dojo: ['Self-defense'],
  // And everything else they do on foot: see `legsOf`.
  kicks: ['Running'],
  heavy: ['Mining', 'Woodcutting', 'Smithing', 'Building', 'Hauling'],
  sly: ['Stealth'],
};

/** Walking is worth half as much to somebody's legs as training on the track. */
const WALKING = 0.5;

/** Minutes of practice that it takes to get to each level. */
const MINUTES = [0];
for (let level = 0; level < MAX_SKILL; level++) MINUTES.push(MINUTES[level] + minutesForNext(level));

/** The level of Running that somebody's legs are worth, with all the seconds they have walked in their life. */
export function legsOf(running: number, walked: number, player: boolean): number {
  const minutes = MINUTES[running] + (walked / 60) * WALKING * (player ? 1 : PACE.residents);
  let level = running;
  while (level < MAX_SKILL && MINUTES[level + 1] <= minutes) level++;
  return level;
}

/** How somebody fights, and how far they have got with it. */
export function fightStyleOf(skill: (s: Skill) => number, walked: number, player: boolean): { style: FightStyle; level: number } {
  let style: FightStyle = 'box', best = STYLE_FROM - 1;
  for (const [id, skills] of Object.entries(LEADS_TO) as [Exclude<FightStyle, 'box'>, readonly Skill[]][]) {
    const level = id === 'kicks' ? legsOf(skill('Running'), walked, player) : Math.max(...skills.map(skill));
    if (level > best) [style, best] = [id, level];
  }
  return { style, level: style === 'box' ? 0 : best };
}

/** The animations for it. They are in src/models/people/fighting.ts. */
export type FightClip =
  /** A stance for every style, over and over. For somebody with a weapon there is `guard`. */
  | 'guard-box' | 'guard-dojo' | 'guard-kicks' | 'guard-heavy' | 'guard-sly'
  /** What each style does before a fight. All of them go round, but for `bow` (once, 2.4 s). */
  | 'sleeves' | 'bow' | 'limber' | 'knuckles' | 'beckon'
  | 'jab' | 'punch' | 'hook' | 'gut-punch' | 'uppercut' | 'kick'
  | 'palm-strike' | 'knife-hand' | 'side-kick' | 'roundhouse' | 'flying-kick'
  | 'quick-kicks' | 'high-kick' | 'heel-drop' | 'whirl-kick'
  | 'haymaker' | 'hammer-fists' | 'headbutt' | 'shoulder-barge'
  | 'sweep' | 'slaps' | 'toe-stomp' | 'sucker-punch'
  /** Keeping a blow off, all once. */
  | 'block' | 'duck' | 'sway'
  /** Getting one on the head from either side, in the belly or on the shin, all once. */
  | 'hit' | 'hit-other' | 'hit-gut' | 'hit-leg';
