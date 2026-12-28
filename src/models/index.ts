import type { CreateModels } from '../shared';
import { PeopleCrowd } from './people/crowd';
import { WorldField } from './world/field';

export { MODELS, type ModelId } from './catalogue';
export * from './people/hairStyles';

/** Everything the world view draws: the town in one, the people in the other. */
export const createModels: CreateModels = async () => ({ field: new WorldField(), crowd: new PeopleCrowd() });
export { Beast } from './beast';
export { BEAST, type BeastClip } from './catalogue';
