import { describe, expect, it } from 'vitest';
import { GOODS, GOODS_IDS, LAND_IDS, LANDS, MATERIAL_KINDS, packingFor, payFor, valueOf, type CommandName, type Pack } from '../../shared';
import { LocalFeed } from '../feed';
import { dayTimeAt } from './climate';
import { isBedtime } from './night';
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
/** Seconds until something is so. */
const until = (sim: Sim, done: () => boolean, most = 900) => { let i = 0; for (; i < most && !done(); i++) sim.tick(1); expect(done()).toBe(true); return i; };

describe('what goes in a pack', () => {
  it('has a use for every kind of material, and a better pack for every new level', () => {
    const used = new Set(GOODS_IDS.flatMap((id) => Object.keys(GOODS[id].needs)));
    expect([...used].sort()).toEqual([...MATERIAL_KINDS].sort());
    const levels = GOODS_IDS.map((id) => GOODS[id].level);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    for (const id of GOODS_IDS) if (GOODS[id].level) expect(GOODS[id].worth).toBeGreaterThan(1);
    // The mail can always be taken.
    expect(packingFor('mail', {})).toEqual([]);
  });

  it('takes what there is most of, and is worth more with dear things in it', () => {
    expect(packingFor('timber', { 'pine-log': 4 })).toBeNull();
    expect(packingFor('timber', { 'pine-log': 4, 'yew-log': 2 })).toEqual([['pine-log', 4], ['yew-log', 1]]);
    expect(packingFor('mason', { stone: 9 })).toBeNull();
    expect(packingFor('mason', { stone: 9, 'oak-log': 3 })).toEqual([['oak-log', 3], ['stone', 4]].reverse());
    expect(valueOf('timber', [['yew-log', 5]])).toBeGreaterThan(valueOf('timber', [['pine-log', 5]]));
  });

  it('pays more the further it goes, and most across the sea', () => {
    const pay = LAND_IDS.map((id) => payFor({ value: 40 }, id));
    const far = LAND_IDS.map((id) => LANDS[id].far * LANDS[id].danger);
    const order = (of: number[]) => of.map((_, i) => i).sort((a, b) => of[a] - of[b]);
    expect(order(pay)).toEqual(order(far));
    expect(payFor({ value: 40 }, 'farhaven') / payFor({ value: 40 }, 'saltmere')).toBeGreaterThan(2);
  });
});

describe('!pack', () => {
  it('ties up a pack, carries it all the way and is paid for it, over and over', () => {
    const { sim, heard, people: [dan] } = quiet('Dan');
    const feed = new LocalFeed(sim);
    sim.gather(dan, 'pine-log', 12);
    say(sim, 'Dan', 'pack');
    until(sim, () => dan.packing !== null);
    expect(sim.placeOf(dan)).toBe('The trade post');
    expect(sim.describe(dan)).toBe('tying up a timber pack at the trade post');
    until(sim, () => dan.pack !== null);
    expect(dan.materials['pine-log']).toBe(7);
    sim.tick(5);
    feed.sync();
    const land = LANDS[dan.pack!.to].name;
    expect(feed.people[dan.id]).toMatchObject({ pack: 'timber', pose: 'haul', doing: `is carrying a timber pack to ${land}` });
    expect(feed.people[dan.id].speed).toBeLessThan(dan.walkSpeed * 0.8);
    const coins = dan.coins, xp = dan.xp;
    until(sim, () => dan.pack === null);
    expect(sim.placeOf(dan)).toBe(land);
    expect(dan.coins).toBeGreaterThan(coins + 30);
    expect(dan.xp).toBeGreaterThan(xp + 20);
    expect(dan.skills.Hauling).toBeGreaterThan(0);
    expect(heard.some((h) => h.startsWith(`Dan delivered a timber pack`) && h.includes(`to ${land} for`))).toBe(true);
    // And back for the next.
    until(sim, () => dan.pack !== null);
    expect(dan.materials['pine-log']).toBe(2);
    say(sim, 'Dan');
    until(sim, () => dan.pack === null);
    // Nothing left that fills a pack, so it is the mail.
    until(sim, () => dan.pack !== null);
    expect(dan.pack!.goods).toBe('mail');
  });

  it('leaves the pack at the trade post for another order, and takes it up again', () => {
    const { sim, people: [dan] } = quiet('Dan');
    const feed = new LocalFeed(sim);
    say(sim, 'Dan', 'pack');
    until(sim, () => dan.pack !== null);
    const pack = dan.pack;
    sim.tick(8);
    say(sim, 'Dan', 'fish');
    sim.tick(1);
    feed.sync();
    expect(dan.pack).toBe(pack);
    expect(feed.people[dan.id].pack).toBeNull();
    expect(dan.hurry).toBe(1);
    say(sim, 'Dan', 'pack');
    expect(dan.spot!.place).toBe(pack!.to);
    until(sim, () => dan.pack === null);
  });

  it('is in no hurry to bed with a pack on', () => {
    const { sim, people: [dan] } = quiet('Dan');
    say(sim, 'Dan', 'pack');
    until(sim, () => dan.pack !== null);
    let age = sim.age;
    while (!isBedtime(dayTimeAt(age))) age += 5;
    sim.skipTo(age + 20);
    sim.tick(1);
    dan.turnAt = 0;
    dan.awakeUntil = sim.time + 100;
    sim.tick(30);
    expect(dan.activity).toBe('pack');
    expect(dan.pack).not.toBeNull();
    // Once it is sold, it is time.
    dan.pack = null;
    dan.awakeUntil = sim.time + 100;
    sim.tick(5);
    expect(dan.abed).toBe(true);
  });
});

describe('prices', () => {
  it('fall for what a land gets a lot of, rise for the rest, and recover', () => {
    const { sim, people: [dan] } = quiet('Dan');
    const sell = (goods: Pack['goods']) => { dan.pack = { goods, value: 40, to: 'saltmere' }; return sim.packs.deliver(dan); };
    expect(sim.packs.demand('saltmere', 'timber')).toBeCloseTo(1);
    for (let i = 0; i < 30; i++) expect(sell('timber')).toBeGreaterThan(0);
    const low = sim.packs.demand('saltmere', 'timber');
    expect(low).toBeCloseTo(0.7);
    expect(sim.packs.demand('saltmere', 'stone')).toBeGreaterThan(1.1);
    expect(sim.packs.demand('barleywick', 'timber')).toBeCloseTo(1);
    sim.tick(4 * 3600);
    expect(sim.packs.demand('saltmere', 'timber')).toBeGreaterThan(0.95);
  });

  it('are the same for a small town and a big one', () => {
    const share = (times: number) => {
      const { sim, people: [dan] } = quiet('Dan');
      for (let i = 0; i < times; i++) for (const goods of ['timber', 'timber', 'timber', 'stone'] as const) { dan.pack = { goods, value: 40, to: 'saltmere' }; sim.packs.deliver(dan); }
      return sim.packs.demand('saltmere', 'stone');
    };
    expect(Math.abs(share(20) - share(200))).toBeLessThan(0.06);
  });
});

describe('a pack for across the sea', () => {
  it('can be made for a ship, be delivered with a bonus, or be lost', () => {
    const { sim, heard, people: [dan] } = quiet('Dan');
    expect(sim.packs.best(dan, true)).toBeNull();
    sim.gather(dan, 'stone', 20);
    sim.packs.start(dan, true);
    sim.packs.finish(dan, true);
    expect(dan.pack).toMatchObject({ goods: 'stone', to: 'farhaven' });
    const pay = sim.packs.deliver(dan, 1.5);
    expect(pay).toBeGreaterThan(payFor({ value: 30 }, 'farhaven'));
    sim.packs.start(dan, true);
    sim.packs.finish(dan, true);
    sim.packs.lose(dan, 'to pirates');
    expect(dan.pack).toBeNull();
    expect(heard).toContain('Dan lost a stone pack to pirates');
  });

  it('goes by land after all when its owner stays ashore', () => {
    const { sim, people: [dan] } = quiet('Dan');
    dan.pack = { goods: 'ore', value: 50, to: 'farhaven' };
    say(sim, 'Dan', 'pack');
    expect(LANDS[dan.pack.to].overseas).toBe(false);
    expect(dan.spot!.place).toBe(dan.pack.to);
  });
});

it('is still on their back after the town was closed', () => {
  const { sim, people: [dan] } = quiet('Dan');
  dan.pack = { goods: 'ore', value: 50, to: 'saltmere' };
  say(sim, 'Dan', 'pack');
  const { key, data } = sim.save(dan.id);
  const saved = JSON.parse(JSON.stringify(data)) as SavedCharacter;
  const next = new Sim({ residents: 0 });
  next.restore(new Map([[key, saved]]));
  expect(next.byUser.get(key)).toMatchObject({ activity: 'pack', pack: { goods: 'ore', value: 50, to: 'saltmere' } });
  const odd = new Sim({ residents: 0 });
  odd.restore(new Map([[key, { ...saved, pack: { goods: 'moon', value: 'x', to: 'nowhere' } as unknown as Pack }]]));
  expect(odd.byUser.get(key)!.pack).toBeNull();
});

it('has residents on the road with packs, too', () => {
  const seen = new Set<string>(), goods = new Set<string>();
  for (const seed of [1, 2]) {
    const sim = new Sim({ seed });
    for (let i = 0; i < 1500; i++) {
      sim.tick(1);
      for (const c of sim.characters) if (sim.packs.carries(c)) { seen.add(`${seed} ${c.name}`); goods.add(c.pack!.goods); }
    }
  }
  // Between 8 and 13 of the 50 in each town, depending on the seed.
  expect(seen.size).toBeGreaterThan(12);
  expect(goods.size).toBeGreaterThan(2);
});
