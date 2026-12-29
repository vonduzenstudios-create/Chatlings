import { GRADES, item, ITEMS, type Gear, type Grade, type Item, type ItemId } from '../../shared';
import type { Character } from './character';
import { pick, pickWeighted, type Rng } from './rng';

/** Legendaries come from winning the arena, and later from the beast, never from ordinary finds. */
export function rollLoot(r: Rng, bonus = 0): Item {
  const grade = pickWeighted<Grade>(r, [['Common', 60 - bonus], ['Uncommon', 27], ['Rare', 10 + bonus * 0.7], ['Epic', 3 + bonus * 0.3]]);
  return rollGrade(r, grade);
}

/** A random item of one grade. */
export function rollGrade(r: Rng, grade: Grade): Item {
  return item(pick(r, (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].grade === grade)));
}

/** Put an item on if it beats what is already worn there. */
export function wearIfBetter(gear: Gear, found: Item) {
  const worn = gear[found.slot];
  if (worn && GRADES.indexOf(ITEMS[worn].grade) >= GRADES.indexOf(found.grade)) return;
  gear[found.slot] = found.id;
}

/** What someone wears once everything they found has been shown off. */
export function gearAfter({ gear, chosen, finds }: Pick<Character, 'gear' | 'chosen' | 'finds'>): Gear {
  const after = { ...gear };
  for (const { item: id } of finds) if (!chosen.has(ITEMS[id].slot)) wearIfBetter(after, item(id));
  return after;
}

export const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
/** "an iron sword", "a pair of work boots", or with its grade, "a Rare top hat". */
export const oneOf = ({ name }: Pick<Item, 'name'>, grade?: string) => {
  const words = grade ? `${grade} ${name}` : name;
  return /[^s]s$/.test(name) ? `a pair of ${words}` : `${article(words)} ${words}`;
};
