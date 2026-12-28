import { GRADES, item, ITEMS, type Gear, type Grade, type Item, type ItemId } from '../../shared';
import { pick, pickWeighted, type Rng } from './rng';

/** Legendaries are one of a kind and will come from the arena and the beast, never from ordinary finds. */
export function rollLoot(r: Rng, bonus = 0): Item {
  const grade = pickWeighted<Grade>(r, [['Common', 60 - bonus], ['Uncommon', 27], ['Rare', 10 + bonus * 0.7], ['Epic', 3 + bonus * 0.3]]);
  const ids = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].grade === grade);
  return item(pick(r, ids));
}

/** Put an item on if it beats what is already worn there. */
export function wearIfBetter(gear: Gear, found: Item) {
  const worn = gear[found.slot];
  if (worn && GRADES.indexOf(ITEMS[worn].grade) >= GRADES.indexOf(found.grade)) return;
  gear[found.slot] = found.id;
}

export const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
