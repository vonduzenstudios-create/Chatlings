import { describe, expect, it } from 'vitest';
import { LOOKS } from '../../models/people/looks';
import { BIOME_IDS, FAITH_IDS, FAITHS, FIGHT_STYLES, minutesForNext } from '../../shared';
import type { Appearance, CommandName, GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENT_TIMING } from './events';
import { AWAKE_FOR, Sim } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });

describe('viewers', () => {
  it('only !birth makes a character, and only once', () => {
    const sim = new Sim({ residents: 0 });
    expect(say(sim, 'Dan', 'fish')).toBeNull();
    const c = say(sim, 'Dan', 'birth');
    expect(say(sim, 'Dan', 'birth')).toBe(c);
    expect(sim.characters).toHaveLength(1);
  });

  it('keeps the same character when a viewer changes their name', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    sim.hear({ userId: 'id-Dan', name: 'Danielle', color: null, command: null });
    expect(c.name).toBe('Danielle');
    expect(sim.characters).toHaveLength(1);
  });

  it.each([['fish', 'Fishing'], ['train', 'Self-defense'], ['mine', 'Mining']] as const)('!%s raises %s and carries on until told otherwise', (command, skill) => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', command);
    sim.tick(20 * 60);
    expect(c.phase).toBe('doing');
    expect(c.activity).toBe(command);
    expect(c.skills[skill]).toBeGreaterThan(2);
  });

  it('!work earns coins', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', 'work');
    sim.tick(10 * 60);
    expect(c.coins).toBeGreaterThan(20);
  });

  it('go home to sleep after silence, and any message wakes them', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', 'fish');
    sim.tick(AWAKE_FOR + 240);
    expect(c.asleep && c.inside).toBe(true);
    say(sim, 'Dan', null);
    expect(c.asleep).toBe(false);
  });

  it('may only wear what they own, in the right slot', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    expect(sim.equip(c.id, 'hat', 'top-hat')).toEqual({ ok: false, reason: 'not-owned' });
    c.owned.add('top-hat');
    expect(sim.equip(c.id, 'top', 'top-hat')).toEqual({ ok: false, reason: 'wrong-slot' });
    expect(sim.equip(c.id, 'hat', 'top-hat')).toEqual({ ok: true });
    expect(sim.profile(c.id)!.gear.hat).toBe('top-hat');
  });
});

describe('looks', () => {
  it('can be changed by anyone to anything on the list, and the stream hears of it', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    const feed = new LocalFeed(sim);
    const { rev } = feed.people[c.id]!;
    for (const [part, values] of Object.entries(LOOKS) as [keyof Appearance, readonly string[]][]) {
      expect(values).toContain(c.appearance[part]);
      for (const value of values) expect(sim.restyle(c.id, part, value)).toEqual({ ok: true });
      expect(sim.profile(c.id)!.appearance[part]).toBe(values.at(-1));
    }
    feed.sync();
    expect(feed.people[c.id]!.rev).toBe(rev + 1);
    expect(feed.people[c.id]!.appearance).toEqual(c.appearance);
  });

  it('cannot be set to anything else', () => {
    const sim = new Sim({ residents: 0 });
    const c = say(sim, 'Dan', 'birth')!;
    const before = { ...c.appearance };
    for (const [part, value] of [['head', 'toString'], ['skin', '#00ff00'], ['toString', 'x'], ['__proto__', 'x']])
      expect(sim.restyle(c.id, part as keyof Appearance, value!)).toEqual({ ok: false, reason: 'no-such-look' });
    expect(sim.restyle(99, 'head', 'bob')).toEqual({ ok: false, reason: 'no-such-character' });
    expect(c.appearance).toEqual(before);
  });
});

describe('the town', () => {
  it('gets everyone everywhere they set out for', () => {
    const sim = new Sim({ seed: 3 });
    const places = ['bank', 'barleywick', 'beach', 'clinic', 'colosseum', 'deepend', 'depot', 'dojo', 'forest', 'forge', 'gladiator', 'guesthouse', 'harbour', 'kitchen', 'market', 'mine', 'park', 'pier', 'saltmere', 'scrapyard', 'shipyard', 'square', 'station', 'tavern', 'track'];
    const arrived = new Set<string>();
    // Half an hour at least. Quiet places, such as the tavern or the Colosseum's gate, can go without a visitor for longer than that.
    for (let i = 0; i < 1800 || (i < 9000 && !places.every((p) => arrived.has(p))); i++) {
      sim.tick(1);
      for (const c of sim.characters) {
        expect(Number.isFinite(c.x + c.y + c.z)).toBe(true);
        if (c.phase === 'doing' && c.spot) arrived.add(c.spot.place);
      }
    }
    // Residents also go looking for magic creatures, each to whichever landscape they like.
    expect(BIOME_IDS.some((id) => arrived.delete(id))).toBe(true);
    for (const id of BIOME_IDS) arrived.delete(id);
    // And to a shrine now and then, if they believe in something.
    for (const id of FAITH_IDS) arrived.delete(FAITHS[id].shrine);
    expect([...arrived].sort()).toEqual(places);
  });

  it('runs the scheduled events and names a winner', () => {
    const sim = new Sim();
    const seen: GameEvent[] = [];
    sim.onEvent((e) => seen.push(e));
    sim.tick(EVENT_TIMING.first + EVENT_TIMING.every + EVENT_TIMING.lasts + 1);
    // The arena, then the fishing derby.
    expect(seen.filter((e) => e.kind === 'event-start')).toHaveLength(2);
    expect(seen.filter((e) => e.kind === 'event-end').map((e) => e.who.length)).toEqual([1, 1]);
  });

  it('counts who joins an event from the moment people gather for it', () => {
    const sim = new Sim();
    const feed = new LocalFeed(sim);
    // The fishing derby, second on the list.
    sim.tick(EVENT_TIMING.first + EVENT_TIMING.every - EVENT_TIMING.gathers - 1);
    expect(feed.status().upcoming[0].joined).toBeNull();
    sim.tick(2);
    let joined = feed.status().upcoming[0].joined!;
    expect(joined).not.toBeNull();
    const dan = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', 'fish');
    expect(feed.status().upcoming[0].joined).toBe(joined + 1);
    say(sim, 'Dan', 'fish');
    expect(feed.status().upcoming[0].joined).toBe(joined + 1);
    expect(sim.characters).toContain(dan);
    // Leaving again doesn't take anyone off the count.
    say(sim, 'Dan', 'home');
    for (let i = 0; i < EVENT_TIMING.gathers + EVENT_TIMING.lasts - 5; i++) {
      sim.tick(1);
      const { live, upcoming } = feed.status();
      const now = live ? live.joined : upcoming[0].joined!;
      expect(now).toBeGreaterThanOrEqual(joined);
      joined = now;
    }
    expect(feed.status().live).not.toBeNull();
  });

  it('makes friends and rivals over time', () => {
    const sim = new Sim({ seed: 2 });
    const kinds = new Set<string>();
    sim.onEvent((e) => kinds.add(e.kind));
    // Only about one pair an hour falls out for good, so a few hours without any are not unusual.
    sim.tick(3600 * 2);
    for (let i = 0; i < 20 && !(kinds.has('rivals') && kinds.has('friends')); i++) sim.tick(1800);
    for (const k of ['friends', 'rivals', 'scuffle', 'loot', 'catch', 'level']) expect(kinds).toContain(k);
  });

  it('plays out the same way from the same seed', () => {
    const run = () => {
      const sim = new Sim({ seed: 5 });
      sim.tick(300);
      return sim.characters.map((c) => [c.x, c.z, c.coins]);
    };
    expect(run()).toEqual(run());
  });

  it('keeps up with a big crowd', () => {
    const sim = new Sim();
    for (let i = 0; i < 1000; i++) say(sim, `v${i}`, 'birth');
    for (let i = 0; i < 1000; i++) say(sim, `v${i}`, (['fish', 'train', 'work'] as const)[i % 3]);
    const start = performance.now();
    sim.tick(20);
    expect((performance.now() - start) / 20).toBeLessThan(100); // ms of work per second of town time
  });
});

it('remembers the big days in a diary, however many fish follow', () => {
  const sim = new Sim({ residents: 0 });
  const c = say(sim, 'Dan', 'birth')!;
  say(sim, 'Dan', 'fish');
  for (let i = 0; i < 3; i++) { sim.tick(25 * 60); say(sim, 'Dan', null); }
  const { diary } = sim.profile(c.id)!;
  expect(diary.length).toBeLessThanOrEqual(40);
  expect(diary.at(-1)!.text).toContain('was born');
});

describe('materials', () => {
  it('are kept until they are used, and never go below nothing', () => {
    const sim = new Sim({ seed: 3, residents: 1 });
    const [c] = sim.characters;
    c.materials = {};
    expect(sim.gather(c, 'pine-log', 3)).toBe(3);
    expect(sim.gather(c, 'pine-log')).toBe(1);
    expect(sim.spend(c, 'pine-log', 5)).toBe(false);
    expect(sim.profile(c.id)!.materials).toEqual({ 'pine-log': 4 });
    expect(sim.spend(c, 'pine-log', 4)).toBe(true);
    expect(sim.profile(c.id)!.materials).toEqual({});
    expect(sim.spend(c, 'oak-log')).toBe(false);
  });
});

describe('the bank', () => {
  const rich = (sim: Sim) => {
    const c = say(sim, 'Dan', 'birth')!;
    c.coins = 45;
    return c;
  };

  it('!bank puts away everything they carry, then they go back to what they were told to do', () => {
    const sim = new Sim({ residents: 0 });
    const seen: string[] = [];
    sim.onEvent((e) => seen.push(e.text));
    const c = rich(sim);
    say(sim, 'Dan', 'train');
    sim.tick(1);
    say(sim, 'Dan', 'bank');
    sim.tick(1);
    // Asking twice changes nothing.
    say(sim, 'Dan', 'bank');
    expect(sim.profile(c.id)).toMatchObject({ coins: 45, banked: 0, now: 'is walking to the bank' });
    sim.tick(5 * 60);
    expect(sim.profile(c.id)).toMatchObject({ coins: 0, banked: 45, activity: 'train' });
    expect(c.ordered).toBe(true);
    expect(seen).toContain('banked 45 coins');
    expect(sim.profile(c.id)!.diary.map((d) => d.text)).toContain('banked 45 coins');
  });

  it('gets nothing when they are sent somewhere else on the way', () => {
    const sim = new Sim({ residents: 0 });
    const c = rich(sim);
    say(sim, 'Dan', 'bank');
    sim.tick(1);
    say(sim, 'Dan', 'train');
    sim.tick(5 * 60);
    expect([c.coins, c.banked, c.activity]).toEqual([45, 0, 'train']);
  });

  it('is never visited by a player who was not told to, but residents go by themselves', () => {
    const sim = new Sim();
    const c = rich(sim);
    c.coins = 5000;
    const before = sim.characters.map((x) => x.banked);
    for (let i = 0; i < 4; i++) { sim.tick(15 * 60); say(sim, 'Dan', null); }
    expect(c.banked).toBe(0);
    expect(sim.characters.filter((x) => x.banked > before[x.id]).length).toBeGreaterThan(5);
  });
});

describe('the way somebody fights', () => {
  it('comes from how they spend their days, and the town hears about it once', () => {
    const sim = new Sim({ residents: 0 }), seen: string[] = [];
    sim.onEvent((e) => seen.push(e.text));
    const c = say(sim, 'Dan', 'birth')!;
    sim.tick(5);
    say(sim, 'Dan', 'train');
    sim.tick(60);
    expect(sim.profile(c.id)!.fights).toBe('box');
    c.skills['Self-defense'] = 29;
    c.progress['Self-defense'] = minutesForNext(29) - 0.1;
    sim.tick(10 * 60);
    expect(sim.profile(c.id)!.fights).toBe('dojo');
    expect(seen.filter((t) => t === FIGHT_STYLES.dojo.now)).toHaveLength(1);
  });
});
