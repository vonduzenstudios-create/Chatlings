import { describe, expect, it } from 'vitest';
import { ITEMS, MATERIALS, toolBoost, type CommandName, type MaterialId, type Tool } from '../../shared';
import type { SavedTown } from './save';
import { Sim } from './sim';
import { BLUEPRINTS, crackChance, signed, type Good } from './smithing';

const say = (sim: Sim, name: string, command: CommandName | null = null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
/** A town with nobody else in it and no events. */
const quiet = (...names: string[]) => quietAs(undefined, ...names);
const quietAs = (seed: number | undefined, ...names: string[]) => {
  const sim = new Sim({ residents: 0, seed });
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  const heard: string[] = [];
  sim.onEvent((e) => heard.push(`${e.who.map((w) => w.name).join()} ${e.text}`));
  return { sim, heard, people: names.map((n) => say(sim, n, 'birth')) };
};
const until = (sim: Sim, done: () => boolean, most = 900) => { for (let i = 0; i < most && !done(); i++) sim.tick(1); expect(done()).toBe(true); };
const tool = (kind: Tool['kind'], metal: Tool['metal'], fine = false): Tool => ({ kind, metal, fine, maker: 'Fern' });

describe('smithing', () => {
  it('!smith uses up ore and logs, and the first thing smiths make is a tool of their own', () => {
    const { sim, heard, people: [fern] } = quiet('Fern');
    sim.gather(fern, 'copper', 30);
    sim.gather(fern, 'oak-log', 10);
    say(sim, 'Fern', 'smith');
    until(sim, () => !!fern.tools.rod || !!fern.tools.axe || !!fern.tools.pick);
    expect(sim.placeOf(fern)).toBe('The forge');
    expect(fern.materials.copper).toBeLessThanOrEqual(27);
    expect(fern.materials['oak-log']).toBeLessThanOrEqual(9);
    expect(Object.values(fern.tools)[0]).toMatchObject({ metal: 'copper', maker: 'Fern' });
    expect(heard.some((h) => /^Fern forged a (masterwork )?copper (fishing rod|axe|pickaxe) and now (fishes|chops|mines) [68]% faster$/.test(h))).toBe(true);
    until(sim, () => sim.skill(fern, 'Smithing') > 0);
  });

  it('goes on with scrap when there is nothing to work with', () => {
    const { sim, heard, people: [fern] } = quiet('Fern');
    say(sim, 'Fern', 'smith');
    until(sim, () => heard.some((h) => h.startsWith('Fern hammered out ')));
    expect(fern.coins).toBeGreaterThan(0);
    expect(fern.materials).toEqual({});
  });

  it('cracks less often as smiths learn, and loses only part of the ore', () => {
    expect(crackChance(0, 0)).toBeGreaterThan(crackChance(50, 0));
    expect(crackChance(620, 620)).toBeGreaterThan(crackChance(1000, 620));
    expect(crackChance(1000, 0)).toBeGreaterThan(0);
    const { sim, people: [fern] } = quiet('Fern');
    fern.materials = { iron: 9, 'pine-log': 3 };
    fern.work = { plan: BLUEPRINTS.find((b) => b.item === 'iron-sword')!, name: 'an iron sword' };
    fern.skills.Smithing = 40;
    const host = sim.forge['host'], { random } = host;
    host.random = () => 0;
    sim.forge.finish(fern);
    host.random = random;
    expect(fern.materials).toEqual({ iron: 7, 'pine-log': 2 });
    expect(fern.owned.has('iron-sword')).toBe(false);
  });

  it('can be done with materials that exist, by smiths of every level, and never makes a Legendary', () => {
    for (const b of BLUEPRINTS) {
      expect(b.ores + b.logs).toBeGreaterThan(0);
      if (b.ore) expect(MATERIALS[b.ore].kind).toBe('ore');
      if (b.item) expect(ITEMS[b.item].grade).not.toBe('Legendary');
    }
    expect(BLUEPRINTS.some((b) => b.level === 0 && b.ore === null)).toBe(true);
  });
});

describe('tools', () => {
  it('make the work go faster by as much as they say, apart from the time it takes to get to the next tree', () => {
    for (const [command, kind] of [['chop', 'axe'], ['mine', 'pick'], ['fish', 'rod']] as const) {
      // Over a few towns, because luck decides how much each strike brings.
      const [without, ...rest] = [false, true].map((has) => [1, 2, 3, 4].reduce((sum, seed) => {
        const { sim, people: [dan] } = quietAs(seed, 'Dan');
        if (has) dan.tools[kind] = tool(kind, 'starmetal');
        say(sim, 'Dan', command);
        until(sim, () => dan.phase === 'doing');
        let got = 0;
        const gather = sim.gather.bind(sim);
        sim.gather = (c, id, n = 1) => { got += n; return gather(c, id, n); };
        for (let i = 0; i < 30; i++) { sim.tick(60); say(sim, 'Dan'); }
        return sum + got;
      }, 0));
      expect(rest[0] / without).toBeGreaterThan(1.1);
      expect(rest[0] / without).toBeLessThan(1.5);
    }
    // Half an hour in twenty-four towns takes a while when other tests run beside it.
  }, 120_000);

  it('are a quarter better as a masterwork', () => {
    expect(toolBoost(tool('pick', 'gold', true))).toBeCloseTo(0.25);
    expect(toolBoost(undefined)).toBe(0);
  });
});

describe('the shop', () => {
  const pick: Good = { tool: { kind: 'pick', metal: 'silver', fine: false }, fine: false, price: 60, maker: { key: 'id-Fern', name: 'Fern' } };

  it('sells the tool for the work they were told to do, pays the smith half, and they go back to it', () => {
    const { sim, heard, people: [dan, fern] } = quiet('Dan', 'Fern');
    sim.forge.shelf.splice(0, Infinity, { ...pick, tool: { kind: 'axe', metal: 'gold', fine: false } }, pick);
    dan.coins = 20;
    dan.banked = 200;
    say(sim, 'Dan', 'mine');
    sim.tick(1);
    say(sim, 'Dan', 'shop');
    until(sim, () => !!dan.tools.pick);
    expect(dan.tools).toEqual({ pick: { kind: 'pick', metal: 'silver', fine: false, maker: 'Fern' } });
    expect([dan.coins, dan.banked]).toEqual([0, 160]);
    // Half the price, and perhaps a coin or two for work done while Dan was on the way.
    expect(fern.coins).toBeGreaterThanOrEqual(30);
    expect(fern.coins).toBeLessThan(34);
    expect(heard).toContain("Dan bought Fern's silver pickaxe and now mines 15% faster");
    expect(fern.diary.at(-1)!.text).toBe('sold a silver pickaxe to Dan');
    until(sim, () => dan.activity === 'mine');
    expect(dan.ordered).toBe(true);
  });

  it('never takes more than half of what somebody has', () => {
    const { sim, heard, people: [dan] } = quiet('Dan', 'Fern');
    sim.forge.shelf.splice(0, Infinity, pick);
    dan.coins = 100;
    say(sim, 'Dan', 'shop');
    until(sim, () => heard.some((h) => h.startsWith('Dan went to the forge shop')));
    expect(dan.coins).toBe(100);
    expect(sim.forge.shelf).toHaveLength(1);
  });

  it('has something to sell on the first day, for all the residents made before', () => {
    const { forge } = new Sim({ seed: 3 });
    expect(forge.shelf.length + forge.rack.length).toBeGreaterThan(5);
  });
});

describe('weapons for the arena', () => {
  it('take the place of others of the same grade, once each, and never put a bow in place of a sword', () => {
    const { sim, people: [fern, dan] } = quiet('Fern', 'Dan');
    const maker = { key: 'id-Fern', name: 'Fern' }, { rack } = sim.forge;
    rack.splice(0, Infinity, { item: 'bow', maker }, { item: 'katana', maker });
    const like = (Object.keys(ITEMS) as (keyof typeof ITEMS)[]).find((id) => id !== 'katana' && ITEMS[id].slot === 'held' && ITEMS[id].grade === ITEMS.katana.grade && sim.forge.arm(id).maker && rack.length === 1)!;
    expect(like).toBeDefined();
    expect(sim.forge.arm('katana')).toEqual({ item: 'katana', maker: null });
    expect(signed({ item: 'katana', maker }, dan)).toBe("Fern's katana");
    expect(signed({ item: 'katana', maker }, fern)).toBe('their own katana');
    expect(signed({ item: 'katana', maker: null }, dan)).toBe('a katana');
  });

  it('are named when somebody wins with one', () => {
    const { sim, heard, people } = quiet(...Array.from({ length: 12 }, (_, i) => `P${i}`));
    const fern = say(sim, 'Fern', 'birth');
    const maker = { key: 'id-Fern', name: 'Fern' };
    const weapons = (Object.keys(ITEMS) as (keyof typeof ITEMS)[]).filter((id) => ITEMS[id].slot === 'held' && ITEMS[id].grade !== 'Legendary');
    // Whatever falls from the sky is hers.
    sim.arena['host'].arm = (item) => ({ item, maker });
    expect(weapons.length).toBeGreaterThan(5);
    sim.schedule.bringForward('arena', sim.time + 30);
    sim.tick(1);
    for (const p of people) say(sim, p.name, 'arena');
    until(sim, () => heard.some((h) => h.includes('won the arena')), 1200);
    const won = heard.find((h) => h.includes('won the arena'))!;
    if (won.includes(' with ')) {
      expect(won).toMatch(/^P\d+ won the arena with Fern's [\w' -]+, the last of 1[23], and got /);
      expect(fern.diary.some((d) => /^made the .+ that P\d+ won the arena with$/.test(d.text))).toBe(true);
    } else expect(won).toMatch(/won the arena, the last of/);
  });
});

it('tools, makers, the shelf and the rack are still there when the town opens again', () => {
  const { sim, people: [dan] } = quiet('Dan');
  dan.tools.rod = tool('rod', 'cobalt', true);
  dan.owned.add('katana');
  dan.makers.katana = 'Fern';
  const maker = { key: 'id-Dan', name: 'Dan' };
  sim.forge.shelf.splice(0, Infinity, { item: 'crown', fine: false, price: 90, maker });
  sim.forge.rack.splice(0, Infinity, { item: 'trident', maker });
  const town: SavedTown = JSON.parse(JSON.stringify(sim.saveTown())), { key, data } = JSON.parse(JSON.stringify(sim.save(dan.id)));
  town.forge!.shelf.push({ item: 'no-such-thing' as 'crown', fine: false, price: 5, maker });
  const next = new Sim({ residents: 0 });
  next.restoreTown(town);
  next.restore(new Map([[key, data]]));
  const back = next.byUser.get('id-Dan')!;
  expect(back.tools).toEqual({ rod: tool('rod', 'cobalt', true) });
  expect(back.makers).toEqual({ katana: 'Fern' });
  expect(next.forge.shelf).toEqual([{ item: 'crown', fine: false, price: 90, maker }]);
  expect(next.forge.rack).toEqual([{ item: 'trident', maker }]);
  // Older towns were saved without a forge.
  const old = new Sim({ seed: 2 }), stock = old.forge.shelf.length;
  old.restoreTown({ age: 100 });
  expect(old.forge.shelf).toHaveLength(stock);
});

it('ore that smiths need can be dug up', () => {
  for (const b of BLUEPRINTS) if (b.ore) expect(MATERIALS[b.ore as MaterialId].level).toBeLessThanOrEqual(1000);
});
