import { ITEMS, type CreateModels } from '../shared';
import { Herd } from './animals';
import { createItem } from './figure';
import { fetchPeople } from './fine/shelf';
import { PeopleCrowd } from './people/crowd';
import { withFeatures } from './people/looks';
import { WorldField } from './world/field';

export { MODELS, type ModelId } from './catalogue';
export * from './people/looks';

/** Items are shown without their wearer, but some take a colour from whoever has them. */
const SOMEONE = withFeatures({ skin: '#c68a5c', head: 'quiff', hairColor: '#4a3020', topColor: '#d9534f', legsColor: '#3f5a7a' });

/** Everything the world view draws: the town, the people, the animals, and items by themselves. */
export const createModels: CreateModels = async () => {
  await fetchPeople();
  return {
    field: new WorldField(),
    crowd: new PeopleCrowd(),
    animals: new Herd(),
    item: (id) => createItem(ITEMS[id].slot, id, SOMEONE)!,
  };
};
export { Beast } from './beast';
export { createCheese, createScarecrow } from './solo';
export { ARM_POINTS, createOctopus, OCTOPUS_EYE, OctopusArms } from './octopus';
export { EYES as SCARECROW_EYES } from './world/crowField';
export { createGuardDog, GuardDog } from './guardDog';
export { BEAST, type BeastClip } from './catalogue';
export { CHEF, createDome, createGorgon, createPass, SNAKE_POINTS, SNAKES, TAIL_POINTS } from './gorgonChef';
