import { PRIORITY, type GameEvent, type MaterialId, type Skill } from '../../shared';
import type { Character } from './character';
import { article } from './loot';
import { between, pick, type Rng } from './rng';

/**
 * The kitchen: cooks turn fish into meals, and whoever eats one learns every skill faster for a while.
 * Better cooks make better meals, so a good cook is worth something to the whole town.
 */

/** What there is to cook. `level` is the Cooking at which it stops going wrong much more often than anything else. */
const INGREDIENTS: { id: MaterialId | null; name: string; level: number; value: number }[] = [
  // From the kitchen's own garden, so that nobody ever stands there with nothing to do.
  { id: null, name: 'turnip', level: 0, value: 1 },
  { id: 'perch', name: 'perch', level: 0, value: 1.5 }, { id: 'trout', name: 'trout', level: 0, value: 2.5 },
  { id: 'eel', name: 'eel', level: 20, value: 3 }, { id: 'cod', name: 'cod', level: 40, value: 5 },
  { id: 'pike', name: 'pike', level: 70, value: 7.5 }, { id: 'halibut', name: 'halibut', level: 120, value: 19 },
];

/** Ways to cook, each learned at a level. `boost` is how much faster the eater learns. */
export const RECIPES: { level: number; name: (what: string) => string; boost: number; worth: number }[] = [
  { level: 0, name: (w) => `fried ${w}`, boost: 0.1, worth: 1.6 },
  { level: 30, name: (w) => `${w} soup`, boost: 0.14, worth: 1.9 },
  { level: 80, name: (w) => `smoked ${w}`, boost: 0.18, worth: 2.2 },
  { level: 150, name: (w) => `${w} pie`, boost: 0.24, worth: 2.6 },
  { level: 300, name: (w) => `${w} curry`, boost: 0.31, worth: 3 },
  { level: 500, name: (w) => `${w} roast`, boost: 0.4, worth: 3.6 },
  { level: 800, name: (w) => `royal ${w} banquet`, boost: 0.5, worth: 4.5 },
];

/** Vegetables do less for people than fish. */
const WITHOUT_FISH = 0.6;
const PERFECT = 1.25;
export const FED_FOR = 20 * 60;
/** Dishes that fit on the counter. */
const COUNTER = 60;
/** Nobody spends more than this share of what they carry on a meal, or this many coins if that is more. */
const SHARE_FOR_FOOD = 0.25, POCKET_MONEY = 10;

export interface Dish {
  name: string;
  perfect: boolean;
  boost: number;
  price: number;
  /** Id of who made it, or null for the pot that is always on. */
  cook: number | null;
}

/** What a cook is busy making. */
export interface Cooking { name: string; fish: MaterialId | null; needs: number; boost: number; worth: number }

/** Free, so that `!eat` always gets them something. */
const FREE_SOUP: Dish = { name: 'turnip soup', perfect: false, boost: 0.05, price: 0, cook: null };

export const burnChance = (cooking: number, needs: number) => Math.min(0.6, Math.max(0.02, 0.25 + (needs - cooking) / 300));

export interface KitchenHost {
  readonly time: number;
  readonly characters: readonly Character[];
  random: Rng;
  skill(c: Character, s: Skill): number;
  spend(c: Character, id: MaterialId, n: number): boolean;
  emit(priority: number, kind: GameEvent['kind'], who: Character[], text: string): void;
  note(c: Character, text: string): void;
  /** Something a camera should see. */
  show(c: Character, score: number, caption: string): void;
}

export class Kitchen {
  /** Made and not yet eaten, oldest first. */
  readonly counter: Dish[] = [];

  constructor(private host: KitchenHost) {}

  /** Decides what to make next: usually the best way they know, sometimes an older favourite. */
  start(c: Character) {
    const { random, time } = this.host;
    const cooking = this.host.skill(c, 'Cooking');
    const known = RECIPES.filter((r) => r.level <= cooking);
    const recipe = random() < 0.65 ? known.at(-1)! : pick(random, known);
    const fish = INGREDIENTS.filter((i) => i.id && (c.materials[i.id] ?? 0) > 0);
    // The best fish they can manage, or else the easiest.
    const manageable = fish.filter((i) => i.level <= cooking);
    const what = manageable.at(-1) ?? fish[0] ?? INGREDIENTS[0];
    c.cooking = { name: recipe.name(what.name), fish: what.id, needs: what.level, boost: recipe.boost * (what.id ? 1 : WITHOUT_FISH), worth: what.value * recipe.worth };
    c.nextResult = time + between(random, 18, 34) / (1 + cooking / 600);
  }

  /** The dish is done, one way or another. The kitchen pays the cook half its price now, and the other half when somebody eats it. */
  finish(c: Character) {
    const { host } = this;
    const { name, fish, needs, boost, worth } = c.cooking!;
    c.cooking = null;
    if (fish && !host.spend(c, fish, 1)) return;
    const cooking = host.skill(c, 'Cooking');
    if (host.random() < burnChance(cooking, needs)) {
      if (c.userId || host.random() < 0.1) host.emit(PRIORITY.progress, 'dish', [c], `burned ${article(name)} ${name}`);
      return;
    }
    const perfect = host.random() < 0.03 + cooking / 10_000;
    const dish: Dish = { name, perfect, boost: boost * (perfect ? PERFECT : 1), price: Math.max(1, Math.round(worth * (perfect ? 2 : 1))), cook: c.id };
    c.coins += Math.ceil(dish.price / 2);
    this.counter.push(dish);
    if (this.counter.length > COUNTER) this.counter.splice(this.counter.reduce((worst, d, i, all) => (d.boost < all[worst].boost ? i : worst), 0), 1);
    const words = perfect ? `cooked a perfect ${name}` : `cooked ${article(name)} ${name}`;
    if (perfect) {
      host.emit(PRIORITY.milestone, 'dish', [c], words);
      host.show(c, 54 + Math.min(20, boost * 40), `${c.name} ${words}`);
    } else if (c.userId) host.emit(PRIORITY.progress, 'dish', [c], words);
  }

  /** They get the best meal they are willing to pay for. Their own cooking is free. */
  serve(c: Character) {
    const { host, counter } = this;
    const budget = Math.max(POCKET_MONEY, c.coins * SHARE_FOR_FOOD);
    // Nothing worse than what they still feel the good of.
    const already = host.time < c.fedUntil ? c.fed : 0;
    let best = -1;
    counter.forEach((d, i) => {
      if (d.boost < already || (d.cook !== c.id && d.price > Math.min(c.coins, budget))) return;
      if (best < 0 || d.boost > counter[best].boost) best = i;
    });
    const dish = best >= 0 ? counter.splice(best, 1)[0] : FREE_SOUP;
    const cook = dish.cook === null ? null : host.characters[dish.cook];
    c.meal = `${cook === c ? 'their own' : cook ? `${cook.name}'s` : 'the free'} ${dish.name}`;
    if (dish.boost >= already) {
      c.fed = dish.boost;
      c.fedUntil = host.time + FED_FOR;
    }
    if (cook && cook !== c) {
      c.coins -= dish.price;
      cook.coins += Math.floor(dish.price / 2);
      host.note(cook, `fed ${c.name} ${dish.perfect ? 'a perfect' : article(dish.name)} ${dish.name}`);
    }
    if (c.userId || cook?.userId) host.emit(PRIORITY.progress, 'meal', [c], `ate ${c.meal} and learns ${Math.round(c.fed * 100)}% faster`);
  }
}
