import { describe, expect, it, vi } from 'vitest';
import type { AdminOrder } from '../../shared';
import { LocalFeed } from '../feed';
import { isTester } from '../sim/character';
import { EVENTS } from '../sim/events';
import { makeRng } from '../sim/rng';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { Admin } from './admin';

const world = makeWorld();

function town(residents = 40) {
  const sim = new Sim({ seed: 4, residents, world });
  let clock = 0;
  const admin = new Admin(sim, { random: makeRng(9), now: () => clock });
  const live = (seconds: number, until: () => boolean = () => false) => {
    for (let t = 0; t < seconds && !until(); t += 0.5) {
      const passed = Math.min(0.5, admin.passes(0.5));
      sim.tick(passed);
      admin.step(passed);
      sim.takeMoments();
      if (!passed) break;
    }
  };
  const order = (o: AdminOrder) => { admin.order(o); return admin.state().log[0]; };
  return { sim, admin, live, order, pass: (ms: number) => (clock += ms) };
}

describe('events', () => {
  it.each(EVENTS.map((e) => e.id))('%s starts on demand, and ends early', { timeout: 60_000 }, (id) => {
    const errors = vi.spyOn(console, 'error');
    const { sim, live, order } = town(60);
    order({ do: 'add-testers', count: 20 });
    live(10);
    expect(order({ do: 'event', id }).ok).toBe(true);
    live(1);
    expect(sim.schedule.open?.def.id).toBe(id);
    expect(order({ do: 'skip' }).ok).toBe(true);
    live(400, () => !!sim.schedule.live);
    live(20);
    expect(sim.schedule.live?.def.id).toBe(id);
    expect([...sim.schedule.live!.joined].filter((n) => isTester(sim.characters[n])).length).toBeGreaterThan(8);
    order({ do: 'stop' });
    live(150, () => !sim.schedule.open);
    expect(sim.schedule.open).toBeNull();
    // Everybody gets home while the next event is on, also from the far ends of the island. It can be called for at once.
    order({ do: 'event', id: 'derby' });
    live(120);
    expect(sim.schedule.live?.def.id).toBe('derby');
    live(120, () => !sim.characters.some((c) => c.game || c.arena));
    expect(sim.characters.filter((c) => c.game || c.arena).map((c) => c.name)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['going up', 2], ['flying to the island', 14], ['jumping out over it', 21], ['coming down', 26], ['landing', 28],
  ])('ends a battle on the island while people are %s', { timeout: 60_000 }, (_, seconds) => {
    const errors = vi.spyOn(console, 'error');
    const { sim, live, order } = town(60);
    order({ do: 'add-testers', count: 20 });
    order({ do: 'event', id: 'arena' });
    live(1);
    order({ do: 'skip' });
    live(400, () => !!sim.schedule.live);
    live(seconds);
    expect(sim.arena.phase).not.toBe('fight');
    order({ do: 'stop' });
    live(120, () => sim.arena.phase === 'won');
    expect(sim.arena.left).toBe(1);
    expect(sim.arena.winner).not.toBeNull();
    live(60, () => !sim.schedule.open);
    expect(sim.schedule.open).toBeNull();
    live(60);
    expect(sim.characters.filter((c) => c.arena)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('gives way to another one while people gather', () => {
    const { sim, live, order } = town();
    for (const id of ['chairs', 'arena', 'hide', 'market', 'ice']) {
      order({ do: 'event', id });
      live(12);
      expect(sim.schedule.open?.def.id).toBe(id);
    }
    expect(sim.schedule.upcoming.filter((e) => e.def.id === 'chairs').length).toBeLessThan(2);
  });

  it('only comes when called for, while events are on hold', () => {
    const { sim, live, order } = town();
    order({ do: 'hold', on: true });
    live(1000);
    expect(sim.schedule.open).toBeNull();
    order({ do: 'event', id: 'derby' });
    live(60);
    expect(sim.schedule.live?.def.id).toBe('derby');
    live(300);
    expect(sim.schedule.open).toBeNull();
    order({ do: 'hold', on: false });
    live(700, () => !!sim.schedule.open);
    expect(sim.schedule.open).not.toBeNull();
  });
});

describe('test players', () => {
  it('come, leave, come back, and are never kept', () => {
    const { sim, admin, live, order } = town();
    sim.hear({ userId: '77', name: 'PlayerOne', color: null, command: 'birth' });
    order({ do: 'add-testers', count: 200 });
    live(12);
    expect(admin.state()).toMatchObject({ testers: { here: 200, coming: 0 }, people: { players: 1 } });
    // Long enough for them to be anywhere, and in each other's bad books.
    live(700);
    order({ do: 'remove-testers' });
    live(600, () => !admin.state().testers.leaving);
    expect(admin.state().testers).toMatchObject({ here: 0, leaving: 0 });
    const feed = new LocalFeed(sim);
    expect(feed.people.filter((p) => p.name.startsWith('Test') && p.visible)).toEqual([]);
    expect(feed.status().population).toMatchObject({ residents: 40, players: 1 });
    expect(JSON.stringify([sim.saveTown(), sim.characters.filter((c) => !isTester(c)).map((c) => sim.save(c.id).data.bonds)])).not.toContain('test:');
    order({ do: 'add-testers', count: 50 });
    live(60);
    expect(admin.state().testers.here).toBe(50);
    expect(sim.characters.filter(isTester).length).toBe(200);
    expect(new LocalFeed(sim).people.filter((p) => p.name.startsWith('Test') && p.visible).length).toBeGreaterThan(20);
  });

  it('do not build anything that stays', () => {
    const { sim, live, order } = town(0);
    order({ do: 'hold', on: true });
    order({ do: 'add-testers', count: 30 });
    live(12);
    for (const command of ['build', 'ship', 'smith'] as const) {
      order({ do: 'testers-do', command });
      live(300);
    }
    const { projects, fleet } = sim.saveTown();
    expect(projects).toMatchObject({ wood: 0, stone: 0, built: 0 });
    expect(fleet!.yard).toMatchObject({ logs: 0, helpers: {} });
  });

  it('no more than there is room for', () => {
    const { admin, order } = town(0);
    order({ do: 'add-testers', count: 900 });
    expect(order({ do: 'add-testers', count: 900 }).text).toContain('100 test players');
    expect(order({ do: 'add-testers', count: 1 }).ok).toBe(false);
    expect(admin.state().testers.coming).toBe(1000);
  });
});

describe('everything else', () => {
  it('gives somebody coins, items, levels, skills and work', () => {
    const { sim, live, order } = town();
    const ada = sim.hear({ userId: '77', name: 'PlayerOne', color: '#123456', command: 'birth' })!;
    order({ do: 'coins', who: '@playerone', count: 50 });
    order({ do: 'level', who: 'PLAYERONE', level: 12 });
    order({ do: 'skill', who: 'PlayerOne', skill: 'Running', level: 300 });
    order({ do: 'item', who: 'PlayerOne', item: 'crown' });
    expect(order({ do: 'command', who: 'PlayerOne', command: 'fish' })).toMatchObject({ ok: true, text: 'PlayerOne: !fish.' });
    expect(sim.profile(ada.id)).toMatchObject({ coins: 50, level: 12, activity: 'fish' });
    expect(ada.skills.Running).toBe(300);
    expect(ada.color).toBe('#123456');
    live(60, () => !!ada.show);
    expect(ada.show?.item).toBe('crown');
    const resident = sim.characters[0];
    expect(order({ do: 'command', who: resident.name, command: 'train' }).ok).toBe(true);
    expect(resident.activity).toBe('train');
  });

  it('stages fights, on land and at sea', { timeout: 60_000 }, () => {
    const { sim, live, order } = town();
    order({ do: 'hold', on: true });
    live(60);
    expect(order({ do: 'fight', who: '', mobs: false }).ok).toBe(true);
    expect(sim.brawls.active.length).toBeGreaterThan(0);
    live(90);
    expect(order({ do: 'fight', who: '', mobs: true }).ok).toBe(true);
    expect(sim.brawls.active.some((b) => b.mobs)).toBe(true);
    order({ do: 'sea', foe: 'kraken' });
    live(800, () => !!sim.sea.fight);
    expect(sim.sea.fight?.kind).toBe('kraken');
    live(1);
    expect(sim.sea.expects).toBeNull();
  });

  it('changes the weather without changing the real calendar', () => {
    const { sim, admin, live, order } = town();
    live(20);
    const age = sim.saveTown().age;
    order({ do: 'sky', season: 'winter', weather: 'snow', hour: 21 });
    expect(admin.state()).toMatchObject({ season: 'winter', weather: 'snow', visiting: true });
    live(10);
    expect(sim.saveTown().age).toBe(age + 10);
    const c = sim.hear({ userId: '77', name: 'PlayerOne', color: null, command: 'birth' })!;
    expect(sim.save(c.id).data.bornAt).toBe(age + 10);
    expect(order({ do: 'sky', season: 'summer', weather: 'blizzard' }).ok).toBe(false);
    order({ do: 'sky' });
    expect(admin.state().visiting).toBe(false);
    expect(Math.round(sim.age)).toBe(age + 10);
  });

  it('lets go of the camera by itself', () => {
    const { sim, live, order, pass } = town();
    order({ do: 'watch', place: 'pier' });
    expect(sim.watch).toEqual({ place: 'pier' });
    order({ do: 'watch', who: sim.characters[3].name });
    live(2);
    expect(sim.watch).toEqual({ person: 3 });
    pass(6 * 60_000);
    live(1);
    expect(sim.watch).toBeNull();
  });

  it.each([
    null, 7, 'stop', {}, { do: 'drop-tables' }, { do: 'event', id: 'nope' }, { do: 'skip' }, { do: 'stop' }, { do: 'speed', speed: 1e9 }, { do: 'speed' }, { do: 'add-testers', count: 1e9 }, { do: 'add-testers', count: '5' },
    { do: 'coins', who: 'nobody at all', count: 5 }, { do: 'coins', count: 5 }, { do: 'item', who: 'Rook', item: 'constructor' }, { do: 'command', who: 'Rook', command: 'toString' }, { do: 'watch', place: 'hasOwnProperty' }, { do: 'sky', season: 'mud' }, { do: 'skill', who: 'Rook', skill: '__proto__', level: 5 }, { do: 'reload' },
  ])('refuses %j', (wanted) => {
    const { sim, admin } = town();
    sim.characters[0].name = 'Rook';
    const before = JSON.stringify(sim.save(0));
    admin.order(wanted);
    expect(admin.state().log[0].ok).toBe(false);
    expect(JSON.stringify(sim.save(0))).toBe(before);
  });
});
