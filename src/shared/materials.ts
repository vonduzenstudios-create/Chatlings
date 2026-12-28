/**
 * Everything people gather to make something of later, such as wood, ore and raw fish. Unlike an item it can't be worn, and it is only counted.
 * No three.js in here, so the simulation and the website both use this one list.
 */

export const MATERIAL_KINDS = ['wood'] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];

export interface MaterialInfo {
  kind: MaterialKind;
  /** Lower case, reads on from a number: "oak logs", "iron ore". */
  name: string;
  /** The same for just one, where that is different: "oak log". */
  one?: string;
  /** The level it first turns up at, in the skill that gathers it. */
  level: number;
  /** What the work pays for each one, in coins. People keep the material as well. */
  value: number;
  /** As many as one person can hold. Without it there is no limit. */
  most?: number;
}

export const MATERIALS = {
  'pine-log': { kind: 'wood', name: 'pine logs', one: 'pine log', level: 0, value: 1 },
  'birch-log': { kind: 'wood', name: 'birch logs', one: 'birch log', level: 20, value: 2 },
  'oak-log': { kind: 'wood', name: 'oak logs', one: 'oak log', level: 50, value: 3 },
  'maple-log': { kind: 'wood', name: 'maple logs', one: 'maple log', level: 100, value: 4 },
  'yew-log': { kind: 'wood', name: 'yew logs', one: 'yew log', level: 200, value: 6 },
  'moonwood-log': { kind: 'wood', name: 'moonwood logs', one: 'moonwood log', level: 350, value: 8 },
  /** From the giant old tree. It has no use for skill, only for company. */
  'elder-log': { kind: 'wood', name: 'elderwood logs', one: 'elderwood log', level: 0, value: 5 },
} as const satisfies Record<string, MaterialInfo>;

export type MaterialId = keyof typeof MATERIALS;
/** How many someone has of each. Whatever they have none of may be missing. */
export type Materials = Partial<Record<MaterialId, number>>;

export const material = (id: MaterialId): MaterialInfo => MATERIALS[id];

/** "1 oak log", "3 oak logs", "2 iron ore". */
export function amountOf(id: MaterialId, n: number): string {
  const { name, one } = material(id);
  return `${n.toLocaleString('en')} ${n === 1 && one ? one : name}`;
}
