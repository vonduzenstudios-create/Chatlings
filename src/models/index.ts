import type { CreateModels } from '../shared';
import { Herd } from './animals';
import { PeopleCrowd } from './people/crowd';
import { WorldField } from './world/field';

export { MODELS, type ModelId } from './catalogue';
export * from './people/looks';

/** Everything the world view draws: the town, the people and the animals. */
export const createModels: CreateModels = async () => ({ field: new WorldField(), crowd: new PeopleCrowd(), animals: new Herd() });
export { Beast } from './beast';
export { GuardDog } from './guardDog';
export { BEAST, type BeastClip } from './catalogue';
