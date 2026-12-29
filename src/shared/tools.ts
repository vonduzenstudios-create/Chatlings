import { MATERIALS, type MaterialId } from './materials';

/**
 * Tools that smiths make. Whoever has one gathers faster with it, and it never wears out.
 * Unlike an item it isn't worn: people take out the right one by themselves.
 */

export const TOOL_KINDS = ['rod', 'axe', 'pick'] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];

/** What tools are made of, and how much faster they make the work. 0.1 is a tenth. */
export const TOOL_METALS = {
  copper: 0.06, iron: 0.1, silver: 0.15, gold: 0.2, cobalt: 0.27, starmetal: 0.35,
} as const satisfies Partial<Record<MaterialId, number>>;
export type ToolMetal = keyof typeof TOOL_METALS;

/** What a masterwork is worth, next to an ordinary piece. */
const MASTERWORK = 1.25;

export interface Tool {
  kind: ToolKind;
  metal: ToolMetal;
  /** A masterwork: a quarter better than others. */
  fine: boolean;
  /** Name of the smith who made it. */
  maker: string;
}
/** The best one that somebody has of each. */
export type Tools = Partial<Record<ToolKind, Tool>>;

const NAMES: Record<ToolKind, string> = { rod: 'fishing rod', axe: 'axe', pick: 'pickaxe' };

/** "silver pickaxe" */
export const toolName = ({ kind, metal }: Pick<Tool, 'kind' | 'metal'>) => `${metal} ${NAMES[kind]}`;
/** How much faster it makes the work: 0.15 for a silver one, and 0 for none at all. */
export const toolBoost = (t: Pick<Tool, 'metal' | 'fine'> | undefined) => (t ? TOOL_METALS[t.metal] * (t.fine ? MASTERWORK : 1) : 0);

export const isToolMetal = (id: unknown): id is ToolMetal => typeof id === 'string' && Object.hasOwn(TOOL_METALS, id);
/** The Smithing level that a metal takes, which is the Mining level at which it first turns up. */
export const metalLevel = (metal: ToolMetal): number => MATERIALS[metal].level;
