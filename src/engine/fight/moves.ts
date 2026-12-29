import { fightStyleOf, MASTER_FROM, type FightClip, type FightStyle } from '../../shared';
import type { Character } from '../sim/character';
import { pick, type Rng } from '../sim/rng';

/**
 * What people do with their bare hands, for street fights, the arena, the beast and the sea. The style says which blows
 * somebody has, and every style is worth the same: a blow that takes longer hurts more. `moves.test.ts` plays them
 * against each other, so run it after changing a number.
 */

/** Where a blow gets somebody. It decides how they take it. */
export type Aimed = 'head' | 'gut' | 'legs';
export interface Move {
  /** Seconds until they are back in their stance, and when the blow lands, more than once for some. They match the clip of the same name. */
  takes: number;
  lands: readonly number[];
  /** How far apart the two have to stand for it to land where it should, in metres. */
  near: number;
  at: Aimed;
  with: 'fist' | 'foot' | 'body';
  /** How often it knocks somebody off their feet in the arena. */
  floors: number;
  /** Only for those who are really good at it. */
  master?: true;
}

export const MOVES = {
  jab: { takes: 0.9, lands: [0.27], near: 0.99, at: 'head', with: 'fist', floors: 0 },
  punch: { takes: 1.5, lands: [0.18, 0.69], near: 1.00, at: 'head', with: 'fist', floors: 0 },
  hook: { takes: 1.15, lands: [0.55], near: 1.02, at: 'head', with: 'fist', floors: 0.06 },
  'gut-punch': { takes: 1.05, lands: [0.4], near: 1.17, at: 'gut', with: 'fist', floors: 0.04 },
  uppercut: { takes: 1.35, lands: [0.58], near: 0.91, at: 'head', with: 'fist', floors: 0.24, master: true },
  kick: { takes: 1.4, lands: [0.58], near: 0.90, at: 'gut', with: 'foot', floors: 0.16 },
  'palm-strike': { takes: 1, lands: [0.36], near: 0.91, at: 'gut', with: 'fist', floors: 0.06 },
  'knife-hand': { takes: 1.05, lands: [0.44], near: 0.99, at: 'head', with: 'fist', floors: 0.04 },
  'side-kick': { takes: 1.35, lands: [0.52], near: 0.99, at: 'gut', with: 'foot', floors: 0.16 },
  roundhouse: { takes: 1.4, lands: [0.66], near: 1.00, at: 'head', with: 'foot', floors: 0.16 },
  'flying-kick': { takes: 1.5, lands: [0.7], near: 0.98, at: 'head', with: 'foot', floors: 0.3, master: true },
  'quick-kicks': { takes: 1.8, lands: [0.4, 0.6, 0.8, 1, 1.2], near: 0.93, at: 'gut', with: 'foot', floors: 0.03 },
  'high-kick': { takes: 1.2, lands: [0.44], near: 1.02, at: 'head', with: 'foot', floors: 0.12 },
  'heel-drop': { takes: 1.45, lands: [0.74], near: 1.00, at: 'head', with: 'foot', floors: 0.16 },
  'whirl-kick': { takes: 1.8, lands: [0.65, 1.05], near: 0.96, at: 'gut', with: 'foot', floors: 0.14, master: true },
  haymaker: { takes: 1.55, lands: [0.78], near: 1.17, at: 'head', with: 'fist', floors: 0.16 },
  'hammer-fists': { takes: 1.5, lands: [0.74], near: 0.97, at: 'head', with: 'fist', floors: 0.14 },
  headbutt: { takes: 1.25, lands: [0.5], near: 1.33, at: 'head', with: 'body', floors: 0.1 },
  'shoulder-barge': { takes: 1.4, lands: [0.55], near: 1.07, at: 'gut', with: 'body', floors: 0.34, master: true },
  sweep: { takes: 1.35, lands: [0.56], near: 0.84, at: 'legs', with: 'foot', floors: 0.22 },
  slaps: { takes: 1.25, lands: [0.3, 0.48, 0.66, 0.84], near: 0.97, at: 'head', with: 'fist', floors: 0 },
  'toe-stomp': { takes: 1.1, lands: [0.45], near: 0.81, at: 'legs', with: 'foot', floors: 0 },
  'sucker-punch': { takes: 1.8, lands: [1.02], near: 1.06, at: 'head', with: 'fist', floors: 0.22, master: true },
} as const satisfies Partial<Record<FightClip, Move>>;
export type MoveId = keyof typeof MOVES;

/** The blows that belong to each style, and the odds and ends around them. */
const STYLES: Record<FightStyle, { /** How hard its blows are. Tuned until no style beat the others: many quick blows also keep the other one from hitting back. */ power: number; moves: readonly MoveId[]; guard: FightClip; greets: FightClip; /** How they keep a blow off. */ saves: readonly SaveClip[] }> = {
  box: { power: 1.05, moves: ['jab', 'punch', 'hook', 'gut-punch'], guard: 'guard-box', greets: 'sleeves', saves: ['block', 'sway'] },
  dojo: { power: 1.03, moves: ['palm-strike', 'knife-hand', 'side-kick', 'roundhouse', 'flying-kick'], guard: 'guard-dojo', greets: 'bow', saves: ['block'] },
  kicks: { power: 0.92, moves: ['quick-kicks', 'high-kick', 'heel-drop', 'kick', 'whirl-kick'], guard: 'guard-kicks', greets: 'limber', saves: ['sway'] },
  heavy: { power: 0.99, moves: ['haymaker', 'hammer-fists', 'headbutt', 'gut-punch', 'shoulder-barge'], guard: 'guard-heavy', greets: 'knuckles', saves: ['block'] },
  sly: { power: 1, moves: ['sweep', 'slaps', 'toe-stomp', 'jab', 'sucker-punch'], guard: 'guard-sly', greets: 'beckon', saves: ['duck'] },
};
export type SaveClip = 'block' | 'duck' | 'sway';
export type GuardClip = `guard-${FightStyle}`;
export type GreetClip = 'sleeves' | 'bow' | 'limber' | 'knuckles' | 'beckon';
/** Good enough with their fists for the uppercut. Nobody has to spend their days at anything for it. */
const BOXER = 30;

/** How a character fights: their style, and the blows they know. */
export interface Fists { style: FightStyle; moves: readonly MoveId[]; last: MoveId | null }
export function fistsOf(c: Character): Fists {
  const { style, level } = fightStyleOf((s) => c.skills[s] ?? 0, c.walked, c.userId !== null);
  if (style === 'box' && (c.skills.Toughness ?? 0) >= BOXER) return { style, moves: [...STYLES.box.moves, 'uppercut'], last: null };
  return { style, moves: STYLES[style].moves.filter((m) => level >= MASTER_FROM || !('master' in MOVES[m])), last: null };
}

/** Somebody's next blow, never the same twice in a row if they know another. With something in their hands they use their feet. */
export function nextMove(f: Fists, random: Rng, armed = false): MoveId {
  const all: readonly MoveId[] = armed ? f.moves.filter((m) => MOVES[m].with !== 'fist') : f.moves;
  const fresh = all.filter((m) => m !== f.last);
  return (f.last = fresh.length ? pick(random, fresh) : all[0] ?? 'kick');
}

export const guardOf = (style: FightStyle) => STYLES[style].guard as GuardClip;
export const greetingOf = (style: FightStyle) => STYLES[style].greets as GreetClip;
export const saveOf = (style: FightStyle, random: Rng) => pick(random, STYLES[style].saves);
/** What somebody at the dojo works on, for as long as they are there. */
export const drillsOf = (style: FightStyle) => STYLES[style].moves.filter((m) => !('master' in MOVES[m]));

/** Seconds before a blow lands that the other one sees it coming, and how long it takes to keep it off. */
export const SEES_IT = 0.22, SAVE_TAKES = 0.5;

/**
 * How hard each part of a blow is, so that slow ones and quick ones are worth the same. `beat` is the length of an
 * ordinary blow with the pause after it, and `pause` how long people wait on average before the next one.
 */
export const weightOf = (m: Move, { style }: Fists, beat: number, pause: number) => ((m.takes + pause) / beat / m.lands.length) * STYLES[style].power;

/** How often somebody in the middle of a blow of their own goes on with it when they are hit. Each part of a quick one is easier to ignore. */
export const stubborn = (m: Move | null | undefined) => 1 - 0.5 / (m?.lands.length ?? 1);

/** How somebody takes a blow. When they are still reeling from the last one it is a different animation, so that every one of them shows. */
export type HurtClip = 'hit' | 'hit-other' | 'hit-gut' | 'hit-leg';
export function hurtBy(at: Aimed, pose: string): HurtClip {
  const clip = at === 'head' ? 'hit' : at === 'gut' ? 'hit-gut' : 'hit-leg';
  return clip !== pose ? clip : clip === 'hit' ? 'hit-other' : 'hit';
}

/** Every pose that is a part of a fight with bare hands. */
export type FistPose = MoveId | GuardClip | GreetClip | SaveClip | HurtClip;
/** The ones that have to begin the moment that they are asked for. */
export const isMove = (pose: string): pose is MoveId => pose in MOVES;
const SUDDEN = new Set<string>(['bow', 'block', 'duck', 'sway', 'hit', 'hit-other', 'hit-gut', 'hit-leg', ...Object.keys(MOVES)] satisfies FistPose[] | string[]);
export const isSudden = (pose: string) => SUDDEN.has(pose);
const FISTS = new Set<string>([...SUDDEN, ...Object.values(STYLES).flatMap((s) => [s.guard, s.greets])]);
export const isFistPose = (pose: string): pose is FistPose => FISTS.has(pose);
export const isHurt = (pose: string) => pose === 'hit' || pose === 'hit-other' || pose === 'hit-gut' || pose === 'hit-leg';
