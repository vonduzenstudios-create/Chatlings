import { describe, expect, it } from 'vitest';
import { levelAt, MAX_LEVEL, MAX_SKILL, PACE, xpAt, xpForNext, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import { Sim } from './sim';

const say = (sim: Sim, name: string, command: CommandName) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;

function newcomer(command?: CommandName) {
  const sim = new Sim({ residents: 0 });
  const c = say(sim, 'Dan', 'birth');
  if (command) say(sim, 'Dan', command);
  const news: GameEvent[] = [];
  sim.onEvent((e) => { if (e.kind === 'level' && !e.skill) news.push(e); });
  return { sim, c, news };
}

describe('levels', () => {
  it('start at 1, end at 99, and each takes what it says and more than the last', () => {
    expect(levelAt(0)).toBe(1);
    let xp = 0;
    for (let level = 1; level <= MAX_LEVEL; level++) {
      expect(xpAt(level)).toBe(xp);
      expect(levelAt(xp)).toBe(level);
      if (level > 1) expect(levelAt(xp - 0.01)).toBe(level - 1);
      if (level > 1 && level < MAX_LEVEL) expect(xpForNext(level)).toBeGreaterThan(xpForNext(level - 1));
      xp += xpForNext(level);
    }
    expect(MAX_LEVEL).toBe(99);
    expect(xpForNext(MAX_LEVEL)).toBe(0);
    expect(levelAt(xp * 100)).toBe(MAX_LEVEL);
  });

  it.each(['fish', 'train', 'mine', 'chop', 'cook', 'sneak', 'work'] as const)('go up with !%s', (command) => {
    const { sim, c } = newcomer(command);
    sim.tick(25 * 60);
    expect(sim.profile(c.id)!.level).toBeGreaterThanOrEqual(2);
  });

  it('do not go up from hanging around', () => {
    const { sim, c } = newcomer('home');
    sim.tick(60);
    expect(c.activity).toBe('home');
    expect(c.xp).toBe(0);
  });

  it('go on when a skill has reached the top', () => {
    const { sim, c } = newcomer('fish');
    c.skills.Fishing = MAX_SKILL;
    sim.tick(12 * 60);
    expect(c.skills.Fishing).toBe(MAX_SKILL);
    expect(c.xp).toBeGreaterThan(30);
  });

  it('tell players about each, and the cameras about every fifth', () => {
    const { sim, c, news } = newcomer();
    for (let i = 0; levelAt(c.xp) < 11; i++) sim.earn(c, 10);
    expect(news.map((e) => e.text)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => `reached level ${n}`));
    expect(sim.takeMoments().filter((m) => m.kind === 'level').map((m) => m.caption)).toEqual(['Dan reached level 5', 'Dan reached level 10']);
  });

  it('tell it once when a large reward is worth several', () => {
    const { sim, c, news } = newcomer();
    sim.earn(c, xpAt(12) / PACE.experience);
    expect(news.map((e) => [e.text, e.level])).toEqual([['reached level 12', 12]]);
    sim.earn(c, NaN);
    sim.earn(c, -50);
    expect(c.xp).toBe(xpAt(12));
  });

  it('stop at the highest one', () => {
    const { sim, c } = newcomer();
    sim.earn(c, 1e12);
    sim.earn(c, 1e12);
    expect(c.xp).toBe(xpAt(MAX_LEVEL));
    expect(sim.profile(c.id)).toMatchObject({ level: MAX_LEVEL });
  });

  it('grow much slower for residents, who never go offline', () => {
    const sim = new Sim({ residents: 1 });
    const [c] = sim.characters, { xp } = c;
    sim.earn(c, 100);
    expect(c.xp - xp).toBeCloseTo(100 * PACE.experience * PACE.residents);
  });

  it('leave nobody above 10 in a new town', () => {
    for (const c of new Sim({ residents: 200 }).characters) expect(levelAt(c.xp)).toBeLessThanOrEqual(10);
  });

  it('reach the cameras and the website', () => {
    const { sim, c } = newcomer();
    const feed = new LocalFeed(sim);
    expect(feed.people[c.id].level).toBe(1);
    const { rev } = feed.people[c.id];
    sim.earn(c, (xpAt(7) + 12.5) / PACE.experience);
    feed.sync();
    expect(feed.people[c.id]).toMatchObject({ level: 7, rev: rev + 1 });
    expect(sim.profile(c.id)).toMatchObject({ level: 7, xp: { have: 12, need: xpForNext(7) } });
  });
});
