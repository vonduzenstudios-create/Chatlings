import { describe, expect, it } from 'vitest';
import { DAY_LENGTH, dayTimeAt, findAge, SEASON_DAYS, seasonAt, SEASONS, snowCoverAt, strikesBetween, weatherAt, weatherKindAt, wetnessAt, yearAt, type WeatherKind } from './climate';
import { Sim } from './sim';

const YEAR = DAY_LENGTH * SEASON_DAYS * 4;

describe('climate', () => {
  it('opens on a summer morning and goes through the seasons in order', () => {
    expect(seasonAt(0)).toBe('summer');
    expect(dayTimeAt(0) * 24).toBeGreaterThan(9);
    const seen = [seasonAt(0)];
    for (let age = 0; age < YEAR; age += 60) if (seasonAt(age) !== seen.at(-1)) seen.push(seasonAt(age));
    expect(seen).toEqual(['summer', 'fall', 'winter', 'spring', 'summer']);
  });

  it('is one season further at the same hour of the next real day', () => {
    for (const hours of [1, 9, 17]) {
      const today = SEASONS.indexOf(seasonAt(hours * 3600)), tomorrow = SEASONS.indexOf(seasonAt((hours + 24) * 3600));
      expect(tomorrow).toBe((today + 1) % 4);
    }
  });

  it('never jumps in the time of day, not even where the seasons meet', () => {
    for (let age = 0; age < YEAR; age += 5) {
      const gap = Math.abs(dayTimeAt(age + 5) - dayTimeAt(age));
      expect(Math.min(gap, 1 - gap)).toBeLessThan(0.02);
    }
  });

  it('snows only in winter, and changes gradually', () => {
    const seen = new Set<WeatherKind>();
    for (let age = 0; age < YEAR * 3; age += 5) {
      const now = weatherAt(age), next = weatherAt(age + 5);
      seen.add(weatherKindAt(age));
      for (const key of Object.keys(now) as (keyof typeof now)[]) expect(Math.abs(next[key] - now[key])).toBeLessThan(0.2);
      if (now.snow > 0.1) expect(yearAt(age) >= 3 || yearAt(age) < 0.05).toBe(true);
    }
    expect(seen.size).toBe(8);
  });

  it('is fair weather or merely cloudy more than half of the time', () => {
    for (const season of SEASONS) {
      let good = 0, all = 0;
      for (let age = 0; age < YEAR * 12; age += 300) if (seasonAt(age) === season) { all++; if (['clear', 'cloudy', 'windy'].includes(weatherKindAt(age))) good++; }
      expect(good / all, season).toBeGreaterThan(season === 'winter' ? 0.4 : 0.55);
    }
  });

  it('never calls it fair while it still rains, snows or hangs in fog, nor the other way round', () => {
    for (let age = 300; age < YEAR * 3; age += 1) {
      const kind = weatherKindAt(age), { rain, snow, fog } = weatherAt(age);
      if (['clear', 'cloudy', 'windy'].includes(kind)) expect(Math.max(rain, snow, fog), `${kind} at ${age}`).toBeLessThan(0.1);
      if (kind === 'shower' || kind === 'thunder') expect(rain, `${kind} at ${age}`).toBeGreaterThan(0.01);
    }
  });

  it('covers winter in snow and lets it melt', () => {
    expect(snowCoverAt(findAge({ season: 'winter', weather: 'clear' }))).toBeGreaterThan(0.6);
    expect(snowCoverAt(findAge({ season: 'winter', weather: 'blizzard' }))).toBeGreaterThan(0.75);
    for (const season of ['spring', 'summer', 'fall'] as const) expect(snowCoverAt(findAge({ season }))).toBe(0);
    for (let age = 0; age < YEAR; age += 5) expect(Math.abs(snowCoverAt(age + 5) - snowCoverAt(age))).toBeLessThan(0.06);
  });

  it('leaves puddles after rain', () => {
    const rain = findAge({ season: 'spring', weather: 'shower' });
    expect(wetnessAt(rain)).toBeGreaterThan(0.8);
    expect(wetnessAt(findAge({ season: 'summer', weather: 'clear' }) + 0)).toBeLessThan(0.7);
  });

  it('keeps lightning to thunderstorms and seconds apart', () => {
    const storm = findAge({ season: 'summer', weather: 'thunder' });
    const strikes = strikesBetween(storm - 30, storm + 30).concat(strikesBetween(storm + 30, storm + 90));
    expect(strikes.length).toBeGreaterThan(2);
    strikes.slice(1).forEach((at, i) => expect(at - strikes[i]).toBeGreaterThan(4));
    const clear = findAge({ season: 'summer', weather: 'clear' });
    expect(strikesBetween(clear, clear + 50)).toEqual([]);
  });
});

describe('climate in the town', () => {
  it('goes on where it was after a restart', () => {
    const sim = new Sim({ seed: 1, residents: 2 });
    sim.restore(new Map(), 100_000);
    expect(sim.age).toBe(100_000);
    expect(sim.season).toBe(seasonAt(100_000));
  });

  it('tells the ticker when a season begins, and not when the town opens', () => {
    const sim = new Sim({ seed: 1, residents: 0 });
    const lines = () => { const out: string[] = []; for (let l; (l = sim.ticker.next(sim.time)); ) out.push(`${l.names.join()} ${l.text}`); return out; };
    sim.restore(new Map(), findAge({ season: 'fall' }));
    sim.tick(1);
    expect(lines().filter((l) => /has begun/.test(l))).toEqual([]);
    let left = 0;
    while (seasonAt(sim.age + left) === 'fall') left++;
    sim.restore(new Map(), sim.age + left - 1);
    sim.tick(3);
    expect(lines()).toContain('Winter has begun');
  });
});
