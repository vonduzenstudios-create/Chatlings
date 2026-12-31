import { describe, expect, it } from 'vitest';
import { MATERIALS, type CommandName, type MaterialId } from '../../shared';
import { burnChance, FED_FOR, priceNow, RECIPES } from './cooking';
import type { SavedCharacter } from './save';
import { Sim } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null = null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
/** A town with nobody else in it and no events. */
const quiet = (...names: string[]) => {
  const sim = new Sim({ residents: 0 });
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  const heard: string[] = [];
  sim.onEvent((e) => heard.push(`${e.who.map((w) => w.name).join()} ${e.text}`));
  return { sim, heard, people: names.map((n) => say(sim, n, 'birth')) };
};
const until = (sim: Sim, done: () => boolean, most = 600) => { for (let i = 0; i < most && !done(); i++) sim.tick(1); expect(done()).toBe(true); };

describe('cooking', () => {
  it('!fish fills the basket, and !cook turns the fish into meals, coins and skill', () => {
    const { sim, heard, people: [dan] } = quiet('Dan');
    say(sim, 'Dan', 'fish');
    sim.tick(12 * 60);
    const fish = () => Object.values(sim.profile(dan.id)!.materials).reduce((a, b) => a + b, 0);
    const before = fish();
    expect(before).toBeGreaterThan(5);
    expect(dan.coins).toBeGreaterThan(5);
    dan.coins = 0;
    say(sim, 'Dan', 'cook');
    until(sim, () => fish() === before - 5);
    expect(sim.placeOf(dan)).toBe('The kitchen');
    expect(dan.coins).toBeGreaterThan(0);
    expect(dan.progress.Cooking).toBeGreaterThan(0);
    expect(heard.some((h) => /^Dan cooked an? fried (perch|trout|eel)$/.test(h))).toBe(true);
    expect(sim.kitchen.counter.length).toBeGreaterThan(0);
  });

  it('goes on with vegetables when there is no fish left', () => {
    const { sim, people: [dan] } = quiet('Dan');
    say(sim, 'Dan', 'cook');
    for (let i = 0; i < 4; i++) { sim.tick(2 * 60); say(sim, 'Dan'); }
    expect(dan).toMatchObject({ activity: 'cook', phase: 'doing' });
    expect(sim.kitchen.counter.every((d) => /^fried (?!perch|trout|eel|cod|pike|halibut)/.test(d.name))).toBe(true);
    expect(sim.kitchen.counter.length).toBeGreaterThan(3);
  });

  it('goes wrong less often as cooks learn, and every recipe is better than the last', () => {
    expect(burnChance(0, 0)).toBeGreaterThan(burnChance(50, 0));
    expect(burnChance(0, 120)).toBeGreaterThan(burnChance(0, 0));
    expect(burnChance(1000, 120)).toBeGreaterThan(0);
    for (let i = 1; i < RECIPES.length; i++) for (const k of ['level', 'boost', 'worth'] as const) expect(RECIPES[i][k]).toBeGreaterThan(RECIPES[i - 1][k]);
    expect((Object.keys(MATERIALS) as MaterialId[]).filter((id) => MATERIALS[id].kind === 'fish')).toHaveLength(6);
  });
});

describe('a meal', () => {
  const pie = (cook: number, at = 0) => ({ name: 'trout pie', perfect: false, boost: 0.24, price: 6, at, cook });

  it('pays the cook, makes the eater learn faster for a while, and then they go back to what they were told', () => {
    const { sim, heard, people: [dan, eve] } = quiet('Dan', 'Eve');
    sim.kitchen.counter.push(pie(eve.id));
    dan.coins = 40;
    say(sim, 'Dan', 'train');
    sim.tick(1);
    say(sim, 'Dan', 'eat');
    until(sim, () => dan.fedUntil > sim.time);
    const paid = 40 - dan.coins;
    expect(paid).toBeGreaterThan(2);
    expect(paid).toBeLessThanOrEqual(6);
    expect(eve.coins).toBe(Math.floor(paid / 2));
    expect(sim.profile(dan.id)).toMatchObject({ now: "is eating Eve's trout pie", fed: { boost: 0.24 } });
    expect(heard).toContain("Dan ate Eve's trout pie and learns 24% faster");
    expect(eve.diary.at(-1)!.text).toBe('fed Dan a trout pie');
    until(sim, () => dan.activity === 'train' && dan.phase === 'doing');
    expect(dan.ordered).toBe(true);
    say(sim, 'Eve', 'train');
    until(sim, () => eve.phase === 'doing');
    // Eve may have had some soup by herself.
    eve.fedUntil = -Infinity;
    const start = [dan, eve].map((c) => (c.progress.Toughness ?? 0) + total(c.skills.Toughness ?? 0));
    // Not so long that it gets late and one of them goes looking for somewhere to spend the night.
    sim.tick(3 * 60);
    const [d, e] = [dan, eve].map((c, i) => (c.progress.Toughness ?? 0) + total(c.skills.Toughness ?? 0) - start[i]);
    expect(d / e).toBeCloseTo(1.24, 2);
    sim.tick(FED_FOR);
    expect(sim.profile(dan.id)!.fed).toBeNull();
  });

  it('gets cheaper while it waits, but never free', () => {
    const dear = { ...pie(0), price: 90 };
    expect([0, 300, 600, 9000].map((t) => priceNow(dear, t))).toEqual([90, 45, 18, 18]);
    expect(priceNow({ ...dear, price: 1 }, 9000)).toBe(1);
  });

  it('is free for whoever has nothing, or who made it', () => {
    const { sim, people: [dan, eve] } = quiet('Dan', 'Eve');
    sim.kitchen.counter.push(pie(eve.id));
    for (const n of ['Dan', 'Eve']) say(sim, n, 'eat');
    until(sim, () => dan.fed > 0 && eve.fed > 0);
    expect([dan.fed, dan.coins, eve.fed, eve.coins]).toEqual([0.05, 0, 0.24, 0]);
  });

  it('never makes a better one wear off, nor lasts longer than it should', () => {
    const { sim, people: [dan] } = quiet('Dan');
    dan.fed = 0.4;
    dan.fedUntil = sim.time + 500;
    const { fedUntil } = dan;
    say(sim, 'Dan', 'eat');
    until(sim, () => dan.phase === 'doing' && dan.activity === 'eat');
    expect([dan.fed, dan.fedUntil]).toEqual([0.4, fedUntil]);
  });

  it('still does them good after the town was off, and so does what they were told before it', () => {
    const { sim, people: [dan] } = quiet('Dan');
    say(sim, 'Dan', 'fish');
    sim.tick(1);
    say(sim, 'Dan', 'eat');
    until(sim, () => dan.fed > 0);
    sim.tick(1);
    const saves = new Map<string, Partial<SavedCharacter>>([dan].map((c) => { const { key, data } = sim.save(c.id); return [key, JSON.parse(JSON.stringify(data))]; }));
    const next = new Sim({ residents: 0 });
    next.restore(saves, sim.age);
    const again = next.byUser.get('id-Dan')!;
    expect(again).toMatchObject({ activity: 'fish', ordered: true, fed: 0.05 });
    expect(next.profile(again.id)!.fed!.left).toBeGreaterThan(FED_FOR - 30);
  });

  it('is made and eaten by residents too', () => {
    // About 6 of them on average, from one town to the next. Now and then only one, so this looks at three towns.
    const fed = [3, 4, 5].map((seed) => { const sim = new Sim({ seed }); sim.tick(40 * 60); return sim.characters.filter((c) => c.fed > 0.05).length; });
    expect(fed.reduce((a, b) => a + b), fed.join()).toBeGreaterThan(6);
  }, 90_000);
});

/** Minutes of practice that a level stands for. */
const total = (level: number) => Array.from({ length: level }, (_, i) => 1 + i / 25).reduce((a, b) => a + b, 0);
