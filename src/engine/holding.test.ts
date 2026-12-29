import { describe, expect, it } from 'vitest';
import { SLUNG, type CommandName, type ItemId } from '../shared';
import { LocalFeed } from './feed';
import type { BeastAttack } from './games/beast/beast';
import { findAge } from './sim/climate';
import { Sim } from './sim/sim';

/** A town where everybody owns this, without any events. */
function town(item: ItemId, players = 8) {
  const sim = new Sim({ residents: 0, seed: 1 });
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  const say = (i: number, command: CommandName) => sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command })!;
  const all = Array.from({ length: players }, (_, i) => say(i, 'birth'));
  sim.tick(20);
  for (const c of all) {
    Object.assign(c.gear, { held: item, back: null });
    // Nothing that they find takes its place.
    c.chosen.add('held').add('back');
  }
  const feed = new LocalFeed(sim);
  const look = () => { feed.sync(); return all.map((c) => feed.people[c.id]); };
  const visit = (want: Parameters<typeof findAge>[0]) => sim.skipTo(findAge(want, sim.age));
  return { sim, all, say, look, visit };
}

describe('what people have in their hands', () => {
  it('is no weapon in everyday life, though a few wear theirs where it can be seen', () => {
    for (const item of ['iron-sword', 'war-hammer', 'frying-pan'] as const) {
      const { sim, all, say, look } = town(item, 40);
      all.forEach((_, i) => say(i, (['fish', 'train', 'work', 'home'] as const)[i % 4]));
      for (let t = 0; t < 120; t += 10) {
        sim.tick(10);
        const people = look(), slung = people.filter((p) => p.slung);
        expect(people.filter((p) => p.gear.held)).toEqual([]);
        expect(slung.length).toBeLessThan(people.length / 3);
        if (item === 'frying-pan') expect(slung).toEqual([]);
      }
      // They still own it, and it is still what they have chosen.
      expect(all.every((c) => c.gear.held === item)).toBe(true);
    }
  });

  it('leaves the back free for what they wear there', () => {
    const { all, look } = town('spear', 40);
    expect(look().some((p) => p.slung === 'spear')).toBe(true);
    for (const c of all) c.gear.back = 'red-cape';
    expect(look().some((p) => p.slung)).toBe(false);
    expect(SLUNG.spear).toBe('back');
  });

  it('is an umbrella in the rain and a lantern in the dark', () => {
    const umbrella = town('umbrella'), lantern = town('lantern');
    const held = (t: ReturnType<typeof town>) => t.look().filter((p) => p.gear.held && p.pose !== 'sleep').length;
    umbrella.visit({ weather: 'clear', hour: 12 });
    expect(held(umbrella)).toBe(0);
    umbrella.visit({ weather: 'thunder', hour: 12 });
    expect(held(umbrella)).toBeGreaterThan(4);
    lantern.visit({ hour: 12 });
    expect(held(lantern)).toBe(0);
    lantern.visit({ hour: 22 });
    expect(held(lantern)).toBeGreaterThan(4);
  });

  it('is their own weapon against the beast, from the moment that it rises until they go home', () => {
    const { sim, all, say, look } = town('iron-sword');
    sim.schedule.bringForward('beast', sim.time + 1);
    sim.tick(2);
    all.forEach((_, i) => say(i, 'defend'));
    while (sim.games.stage === 'gathering') {
      sim.tick(1);
      if (sim.games.stage === 'gathering') expect(look().some((p) => p.gear.held)).toBe(false);
    }
    const near = (sim.games.game as BeastAttack).all.filter((d) => !d.aim);
    expect(near.length).toBeGreaterThan(2);
    const people = look();
    for (const { p } of near) expect(people[all.indexOf(p.c)].gear.held).toBe('iron-sword');
  });

  it('is their own weapon in a fight at sea, and nothing on the way there', () => {
    const { sim, all, say, look } = town('katana', 4);
    sim.sea.expects = 'pirates';
    for (const c of all) sim.gather(c, 'oak-log', 12);
    all.forEach((_, i) => say(i, 'sail'));
    for (let t = 0; t < 700 && !sim.sea.fight; t += 0.5) {
      expect(look().some((p) => p.gear.held)).toBe(false);
      sim.tick(0.5);
    }
    const { fight } = sim.sea, aboard = look().filter((_, i) => all[i].voyage?.ship === fight!.ship && all[i].voyage!.aboard);
    expect(aboard.length).toBeGreaterThan(0);
    expect(aboard.every((p) => p.gear.held === 'katana' && !p.slung)).toBe(true);
    for (let t = 0; t < 300 && sim.sea.fight; t += 0.5) sim.tick(0.5);
    expect(sim.sea.fight).toBeNull();
    expect(look().some((p) => p.gear.held)).toBe(false);
  });
});
