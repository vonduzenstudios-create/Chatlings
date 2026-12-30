import { GRADES, MOB_BLOWS, MOBS, TEACHES, type Activity, type Mob, type MobKind, type MoveStyle, type Skill } from '../../shared';
import type { Character } from '../sim/character';
import { between, pickWeighted, type Rng } from '../sim/rng';
import type { Point } from './taming';

/**
 * Letting mobs out of their orbs. Most of the time they are in there, so that a town full of owners isn't a town full of
 * animals. Nobody has to do anything for it: people know best which one is any use.
 */

/** Seconds. The page draws the throw, the flash and the way back from these. */
export const ORB = {
  /** The orb flies, and then it opens. */
  opens: 0.6,
  /** A mob that charges gets there. */
  lands: 1.5,
  /** The way back into the orb, and home. It is the end of its time outside. */
  back: 0.75,
} as const;
/** How long one helps at work, and the pause before the next one. Together that is about a sixth of the time. */
const HELPS = [26, 36] as const, PAUSE = [120, 200] as const;
/** After a charge it stands there for a moment, looking pleased. */
const CHARGE_TAKES = 3.4;
const CAUGHT = 2.4;
/** How long the owner is busy throwing. */
export const THROW_TAKES = 0.9;

/** A mob that is out of its orb. */
export interface Summon {
  mob: Mob;
  /** When the orb was thrown, and when it is all over. */
  at: number;
  until: number;
  /** Against a giant beast: where it charges, and when it hits. On board a ship that is in the ship's own terms, so that it comes along. */
  charge: { x: number; y: number; z: number; lands: number; done: boolean } | null;
  /** Just won over, right here, and about to see its orb for the first time. */
  caught: Point | null;
  /** In a battle with another mob: where it stands, and what it is doing. */
  bout: Bout | null;
}

/** A mob's part in a mob battle. Each page works out every step it takes from this and the time. */
export interface Bout extends Point {
  y: number;
  /** Where the other one stands, and how large that is, to know where to stop. */
  foe: Point;
  foeKind: MobKind;
  act: BoutAct;
}
export type BoutAct =
  /** Out of its orb, or back in its place and waiting for its turn. */
  | { kind: 'ready'; at: number }
  /** It begins now, and what it does lands later. After that it goes back to its place. */
  | { kind: 'strike'; at: number; lands: number; style: MoveStyle; color: number | null; hits: boolean; hard: boolean }
  /** These are known a little ahead, so that every page has them on time. */
  | { kind: 'hurt' | 'dodge' | 'faint'; at: number }
  /** `near`: it has only just hit the other one, and has to walk back to its place before this begins. */
  | { kind: 'won'; at: number; near: boolean };
/** Seconds that a mob takes to get back into its place after a move. */
export const BACK_IN = 0.55;

export const gradeOf = ({ kind }: Pick<Mob, 'kind'>) => GRADES.indexOf(MOBS[kind].grade);

/** Work that a mob can come along to. The rest is too short, too quiet, or has animals enough. */
const WORK = new Set<Activity>(['fish', 'train', 'mine', 'chop', 'cook', 'work', 'smith', 'build', 'ship']);

const isUseful = (mob: Mob, activity: Activity) => {
  const { gift } = MOBS[mob.kind];
  return gift.kind !== 'teach' ? WORK.has(activity) : WORK.has(activity) && TEACHES[activity].some(({ skill }) => gift.skills === 'all' || gift.skills.includes(skill));
};

/** Somebody at work may let one out. Returns it if they do. */
export function summonForWork(c: Character, time: number, r: Rng): Mob | null {
  if (c.summon || time < c.summonAt) return null;
  const good = c.mobs.filter((m) => isUseful(m, c.activity));
  // Nothing in their orbs is any good at this. Ask again when there may be something new.
  if (!good.length) { c.summonAt = time + PAUSE[0]; return null; }
  const mob = pickWeighted(r, good.map((m) => [m, 1 + gradeOf(m)] as const));
  c.summon = { mob, at: time, until: time + between(r, ...HELPS), charge: null, caught: null, bout: null };
  c.summonAt = c.summon.until + between(r, ...PAUSE);
  return mob;
}

/** Their best one charges at a giant beast. Never at a person: Matthew decided that mobs don't fight people. */
export function summonToCharge(c: Character, time: number, at: Point & { y: number }) {
  const mob = c.mobs.reduce((a, b) => (gradeOf(b) > gradeOf(a) ? b : a));
  c.summon = { mob, at: time, until: time + CHARGE_TAKES, charge: { x: at.x, y: at.y, z: at.z, lands: time + ORB.lands, done: false }, caught: null, bout: null };
}

/** The mob whose charge hits home now, and how hard. Says so once. */
export function landsCharge({ summon }: Character, time: number): { mob: Mob; harm: number } | null {
  if (!summon?.charge || summon.charge.done || time < summon.charge.lands) return null;
  summon.charge.done = true;
  return { mob: summon.mob, harm: MOB_BLOWS[MOBS[summon.mob.kind].grade] };
}

export function catchMob(c: Character, time: number, mob: Mob, at: Point) {
  // It is out already. All that is left is the way in.
  c.summon = { mob, at: time - ORB.opens - 1, until: time + CAUGHT, charge: null, caught: at, bout: null };
}

/** Whatever it was doing, it goes back into its orb. */
export function callBack(c: Character, time: number) {
  if (c.summon) c.summon = { ...c.summon, until: Math.min(c.summon.until, time + ORB.back) };
}

/** How many times as fast they learn something, with what is out beside them. */
export function lessonsWith({ summon }: Pick<Character, 'summon'>, skill: Skill): number {
  if (!summon || summon.charge || summon.caught || summon.bout) return 1;
  const { gift } = MOBS[summon.mob.kind];
  return gift.kind === 'teach' && (gift.skills === 'all' || gift.skills.includes(skill)) ? 1 + gift.share : 1;
}
