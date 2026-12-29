import { describe, expect, it } from 'vitest';
import type { ChatInput, COMMANDS } from '../../shared';
import { gearAfter } from './loot';
import { Sim } from './sim';
import { xpFromSkills } from './skills';
import type { SavedCharacter } from './save';

const says = (userId: string, name: string, command: keyof typeof COMMANDS | null = null) => ({ userId, name, color: '#ff8800', command, text: '', at: 0 }) as unknown as ChatInput;

/** Closes a town and opens a new one, with the saves in between written out as text. */
function reopen(sim: Sim, change = (saves: Map<string, Partial<SavedCharacter>>) => saves) {
  const saves = new Map(sim.characters.map((c) => {
    const { key, data } = sim.save(c.id);
    return [key, JSON.parse(JSON.stringify(data)) as Partial<SavedCharacter>];
  }));
  const next = new Sim({ seed: 99 });
  next.restore(change(saves), sim.age);
  return next;
}

function busyTown() {
  const sim = new Sim({ seed: 4 });
  sim.hear(says('11', 'Quibble', 'birth'));
  sim.hear(says('22', 'Marrow', 'birth'));
  sim.tick(5);
  sim.hear(says('11', 'Quibble', 'fish'));
  sim.hear(says('22', 'Marrow', 'train'));
  sim.tick(700);
  sim.restyle(sim.byUser.get('11')!.id, 'hair', 'mohawk');
  sim.byUser.get('11')!.banked = 120;
  sim.byUser.get('11')!.fightsWon = 3;
  sim.earn(sim.byUser.get('11')!, 1234);
  sim.gather(sim.byUser.get('11')!, 'oak-log', 7);
  return sim;
}

describe('a town that opens again', () => {
  it('has everybody back as they were', () => {
    const sim = busyTown();
    const next = reopen(sim);
    expect(next.characters).toHaveLength(sim.characters.length);
    for (const c of sim.characters) {
      const { id: _, activity: _a, now: _n, diary, age, sleepsIn, fed, skills, temperament, ...was } = sim.profile(c.id)!;
      const { id: _i, activity: _b, now: _m, ...is } = next.profile(next.characters.find((d) => d.name === c.name)!.id)!;
      // Whoever was still showing off a find is wearing it by now.
      expect(is).toMatchObject({ ...was, gear: gearAfter(c), friends: expect.any(Array), rivals: expect.any(Array) });
      expect([...is.friends].sort()).toEqual([...was.friends].sort());
      expect([...is.rivals].sort()).toEqual([...was.rivals].sort());
      expect(is.age).toBeCloseTo(age, -1);
      if (fed) expect(is.fed).toEqual({ boost: expect.closeTo(fed.boost, 3), left: expect.closeTo(fed.left, -1) });
      else expect(is.fed).toBeNull();
      if (sleepsIn) expect(Math.abs(is.sleepsIn! - sleepsIn)).toBeLessThan(2);
      expect(is.diary.map((d) => d.text)).toEqual(diary.map((d) => d.text));
      is.skills.forEach((s, i) => {
        expect(s.level).toBe(skills[i].level);
        expect(s.progress).toBeCloseTo(skills[i].progress, 2);
      });
      expect(is.temperament.kind).toBeCloseTo(temperament.kind, 0);
    }
    expect(next.profileOfUser('11')!.appearance.hair).toBe('mohawk');
    expect(next.profileOfUser('11')!.banked).toBe(120);
    expect(next.byUser.get('11')!.fightsWon).toBe(3);
    expect(next.profileOfUser('11')!.level).toBeGreaterThan(14);
    expect(next.profileOfUser('11')!.materials).toEqual({ ...sim.profileOfUser('11')!.materials, 'oak-log': 7 });
    expect(next.profileOfUser('11')!.skills.find((s) => s.skill === 'Fishing')!.level).toBeGreaterThan(3);
  });

  it('finds people where they were busy, without a second birth', () => {
    const next = reopen(busyTown());
    expect(next.profileOfUser('11')!.now).toMatch(/fishing/);
    expect(next.profileOfUser('22')!.now).toBe('is training at the dojo');
    expect(next.byUser.get('22')!.ordered).toBe(true);
    expect(next.takeMoments()).toEqual([]);
    next.hear(says('11', 'Quibble', 'birth'));
    expect(next.characters.filter((c) => c.name === 'Quibble')).toHaveLength(1);
    next.tick(300);
  });

  it('lets sleepers sleep, and wakes them when they talk', () => {
    const sim = busyTown();
    sim.tick(1900);
    expect(sim.profileOfUser('11')!.asleep).toBe(true);
    const next = reopen(sim);
    const ada = next.byUser.get('11')!;
    next.tick(30);
    expect(ada).toMatchObject({ asleep: true, inside: true, activity: 'home' });
    next.hear(says('11', 'Quibble', 'fish'));
    expect(ada).toMatchObject({ asleep: false, activity: 'fish' });
  });

  it('gives a sleeper the same save every time, also after another restart', () => {
    const sim = busyTown();
    sim.tick(1900);
    const text = (s: Sim) => { const { bonds: _, ...rest } = s.save(s.byUser.get('11')!.id).data; return JSON.stringify(rest); };
    const before = text(sim);
    sim.tick(500);
    expect(text(sim)).toBe(before);
    const next = reopen(sim);
    next.tick(100);
    expect(JSON.parse(text(next))).toEqual(JSON.parse(before));
  });

  it('copes with saves from another version of the game', () => {
    const next = reopen(busyTown(), (saves) => {
      saves.set('11', { ...saves.get('11'), numbers: {}, materials: { 'no-such-log': 3, 'pine-log': 2 } as never, owned: ['no-such-item' as never, 'top-hat'], gear: { hat: 'no-such-item' as never, top: 'top-hat' }, appearance: { hair: 'no-such-hair' }, home: -5, activity: 'juggle' as never });
      saves.set('33', { name: 'Cy' });
      saves.set('resident:Nobody', { name: 'Nobody' });
      return saves;
    });
    expect(next.profileOfUser('11')).toMatchObject({ coins: 0, banked: 0, owned: ['top-hat'], gear: { hat: null, top: null } });
    expect(next.profileOfUser('11')!.appearance.hair).not.toBe('no-such-hair');
    expect(next.profileOfUser('11')!.materials).toEqual({ 'pine-log': 2 });
    expect(next.profileOfUser('33')!.materials).toEqual({});
    expect(next.profileOfUser('33')).toMatchObject({ name: 'Cy', coins: 0 });
    expect(next.characters.some((c) => c.name === 'Nobody')).toBe(false);
    next.tick(120);
  });

  it('gives everybody from before there were levels the one their skills are worth, without any news of it', () => {
    const sim = busyTown();
    const next = reopen(sim, (saves) => new Map([...saves].map(([key, s]) => [key, { ...s, numbers: { ...s.numbers, xp: undefined } }])));
    for (const c of sim.characters) {
      const now = next.characters.find((d) => d.name === c.name)!;
      expect(Math.abs(now.xp - xpFromSkills(c))).toBeLessThanOrEqual(1);
    }
    expect(next.profileOfUser('11')!.level).toBeGreaterThan(2);
    expect(next.takeMoments()).toEqual([]);
  });

  it('never makes anybody younger than nothing when the age of the town is lost', () => {
    const sim = busyTown();
    const saves = new Map(sim.characters.map((c) => { const { key, data } = sim.save(c.id); return [key, { ...data, bornAt: data.bornAt + 5000 }]; }));
    const next = new Sim({ seed: 99 });
    next.restore(saves, 0);
    for (const c of next.characters) expect(next.profile(c.id)!.age).toBeGreaterThanOrEqual(0);
  });

  it('leaves out characters that a database refuses', () => {
    const sim = new Sim({ seed: 1, residents: 0 });
    sim.hear(says('1', 'A\0da\ud800 😀', 'birth'));
    expect(sim.save(0).data.name).toBe('Ada 😀');
  });
});
