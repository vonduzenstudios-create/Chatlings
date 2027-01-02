import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import type { Character } from './character';
import { dayTimeAt, findAge } from './climate';
import { EVENT_TIMING } from './events';
import { HOUSE_AFTER, isBedtime, STAYS_UP_FOR } from './night';
import type { SavedCharacter } from './save';
import { AWAKE_FOR, Sim, sleepsRough } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null = null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
const hour = (sim: Sim) => dayTimeAt(sim.age) * 24;
/** Lets the town run until this hour comes round. */
const until = (sim: Sim, h: number) => { do sim.tick(1); while (Math.abs(hour(sim) - h) > 0.05); };
const noEvents = (sim: Sim) => { for (const e of sim.schedule.upcoming) e.start += 1e6; };
/** Born long enough ago to have a house. */
const settled = (sim: Sim, name: string) => {
  const c = say(sim, name, 'birth');
  c.bornAt -= HOUSE_AFTER * 2;
  return c;
};
const inBed = (c: Character) => c.abed && c.phase === 'doing';

describe('at night', () => {
  it('most of the town goes home to bed, some stay up, and in the morning everyone gets up', () => {
    const sim = new Sim({ seed: 3 });
    noEvents(sim);
    until(sim, 20);
    expect(sim.characters.filter((c) => c.abed)).toHaveLength(0);
    // Some are still on their way, from as far as the villages along the coast.
    until(sim, 3.5);
    const beds = sim.characters.filter(inBed);
    const abed = sim.characters.filter((c) => c.abed);
    expect(abed.length).toBeGreaterThan(20);
    expect(abed.length).toBeLessThan(47);
    // On average seven in ten are there by now, and from town to town it is between four and nine in ten.
    expect(beds.length).toBeGreaterThan(abed.length * 0.4);
    expect(beds.filter((c) => !c.inside).every((c) => c.homeless)).toBe(true);
    expect(beds.some(sleepsRough)).toBe(true);
    until(sim, 7.5);
    // Whoever was knocked out on the way to bed is still lying there.
    expect(sim.characters.filter((c) => c.abed && !c.brawl)).toHaveLength(0);
  });

  it('somebody in the middle of a game can be told to go to bed after it', () => {
    const { sim, c } = fisher();
    // A game carries them about, so they are on no path.
    c.game = {} as NonNullable<typeof c.game>;
    c.lastNode = -1;
    say(sim, 'Dan', 'home');
    expect(c.activity).toBe('home');
    expect(c.abed).toBe(true);
  });

  /** A player with a house who has been told to fish, and is not one of those who stay up. */
  const fisher = (name = 'Dan') => {
    const sim = new Sim({ residents: 0 });
    noEvents(sim);
    const c = settled(sim, name);
    say(sim, name, 'fish');
    until(sim, 20.55);
    c.turnAt = sim.time + 1;
    return { sim, c };
  };

  it('a player keeps their order, and is back at it in the morning', () => {
    const { sim, c } = fisher();
    until(sim, 1.5);
    expect(c).toMatchObject({ abed: true, inside: true, asleep: false });
    expect(sim.profile(c.id)!.now).toBe('is asleep at home');
    until(sim, 9);
    expect(c).toMatchObject({ abed: false, activity: 'fish', phase: 'doing', ordered: true });
  });

  it('whoever is on the way to the magic creatures gets there before they go to bed', () => {
    const sim = new Sim({ residents: 0, seed: 6 });
    noEvents(sim);
    const people = Array.from({ length: 30 }, (_, i) => settled(sim, `P${i}`));
    until(sim, 19);
    for (const c of people) say(sim, c.name, 'tame');
    const there = new Set<Character>();
    for (let i = 0; i < 540; i++) {
      sim.tick(1);
      for (const c of people) { if (c.taming) there.add(c); if (!there.has(c)) expect(c.abed, c.name).toBe(false); }
    }
    // The others came to blows on the way.
    expect(there.size).toBeGreaterThan(27);
  });

  it('whoever their player has just talked to stays up, and any message gets them out of bed', () => {
    const { sim, c } = fisher();
    say(sim, 'Dan', 'train');
    sim.tick(STAYS_UP_FOR - 20);
    expect(c).toMatchObject({ abed: false, activity: 'train', ordered: true });

    const other = fisher();
    until(other.sim, 1);
    expect(other.c.abed).toBe(true);
    say(other.sim, 'Dan');
    expect(other.c).toMatchObject({ abed: false, inside: false, activity: 'fish', ordered: true });
    say(other.sim, 'Dan', 'work');
    other.sim.tick(60);
    expect(other.c).toMatchObject({ abed: false, activity: 'work', ordered: true });
  });

  it('!home sends them to bed until the morning', () => {
    const { sim, c } = fisher();
    say(sim, 'Dan', 'home');
    until(sim, 1.5);
    expect(c).toMatchObject({ abed: true, inside: true });
    say(sim, 'Dan', 'home');
    expect(c.inside).toBe(true);
    until(sim, 7.5);
    expect(c.abed).toBe(false);
  });

  it('an event gets those up who were told to do it, and leaves other orders alone', () => {
    const sim = new Sim({ residents: 0 });
    noEvents(sim);
    const fish = settled(sim, 'Fish'), train = settled(sim, 'Train');
    say(sim, 'Fish', 'fish');
    say(sim, 'Train', 'train');
    until(sim, 20.55);
    fish.turnAt = train.turnAt = sim.time;
    until(sim, 23.5);
    expect(fish.abed && train.abed).toBe(true);
    const [arena, derby] = sim.schedule.upcoming;
    sim.schedule.upcoming = [{ ...derby, start: sim.time + EVENT_TIMING.gathers }, arena];
    sim.tick(1);
    expect(fish).toMatchObject({ abed: false, activity: 'fish' });
    expect(train).toMatchObject({ abed: true, resume: 'train' });
    // And they stay for all of it.
    sim.tick(60);
    expect(fish.abed).toBe(false);
  });

  it('a player who went quiet for long stays asleep, whatever the hour', () => {
    const { sim, c } = fisher();
    sim.tick(AWAKE_FOR + 100);
    expect(c.asleep).toBe(true);
    const saved = sim.save(c.id).data;
    until(sim, 20);
    until(sim, 12);
    expect(c).toMatchObject({ asleep: true, abed: false, inside: true });
    expect(sim.save(c.id).data).toEqual(saved);
  });
});

describe('people without a home', () => {
  it('are players on their first day, who then move into a house', () => {
    const sim = new Sim({ residents: 0 });
    noEvents(sim);
    const c = say(sim, 'Dan', 'birth');
    // Not up at the mine, where they would sleep in the bunkhouse.
    until(sim, 19.5);
    say(sim, 'Dan', 'fish').awakeUntil -= STAYS_UP_FOR;
    until(sim, 20.55);
    c.turnAt = sim.time;
    until(sim, 1);
    expect(sim.profile(c.id)!.now).toBe('is asleep by the campfire');
    expect(sleepsRough(c)).toBe(true);
    sim.tick(HOUSE_AFTER);
    expect(sim.profile(c.id)!.diary.map((d) => d.text)).toContain('moved into a house');
    c.turnAt = sim.time;
    sim.tick(100);
    expect(sim.profile(c.id)!.now).toBe('is asleep at home');
  });

  it('always have a place by the fire to sleep, also when bedtime finds them resting', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const sim = new Sim({ seed });
      noEvents(sim);
      for (const name of ['Dan', 'Eve', 'Flo']) say(sim, name, 'birth');
      until(sim, 19);
      // Their players have been quiet long enough not to keep them up.
      for (const name of ['Dan', 'Eve', 'Flo']) say(sim, name, 'home').awakeUntil -= STAYS_UP_FOR;
      for (let t = 0; t < 300; t++) {
        sim.tick(1);
        for (const c of sim.characters.filter((c) => c.homeless && c.phase === 'doing' && c.lastNode !== sim.world.boardingHouse)) expect(c.inside, `${c.name} at ${hour(sim)}`).toBe(false);
        for (const c of sim.characters.filter(sleepsRough)) expect(sim.world.camp.filter((s) => !s.sit), `${c.name} at ${hour(sim)}`).toContain(c.spot);
      }
    }
  });

  it('are the same few residents every time', () => {
    const names = (seed: number) => new Sim({ seed }).characters.filter((c) => c.homeless).map((c) => c.name);
    expect(names(1)).toHaveLength(8);
    expect(names(2)).toEqual(names(1));
  });

  it('stay up when there is no room by the fire, and never share a place', () => {
    const sim = new Sim({ residents: 0 });
    noEvents(sim);
    // By the sea, so that nobody has far to go.
    for (let i = 0; i < 60; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'fish'); }
    until(sim, 20.55);
    for (const c of sim.characters) c.turnAt = sim.time;
    // Time enough for the last of them to walk there, also if they stop to talk on the way.
    until(sim, 3);
    // One of them may still be on their way, or have come off worst in a street fight.
    const beds = sim.characters.filter((c) => c.abed && c.spot);
    expect(beds.filter(sleepsRough).length).toBeGreaterThan(12);
    expect(beds).toHaveLength(sim.world.camp.filter((s) => !s.sit).length);
    expect(new Set(beds.map((c) => c.spot)).size).toBe(beds.length);
  });
});

it('a town that starts at night has everyone in bed at once, with their orders kept', () => {
  const sim = new Sim();
  noEvents(sim);
  const dan = settled(sim, 'Dan');
  say(sim, 'Dan', 'fish');
  until(sim, 20.55);
  dan.turnAt = sim.time;
  until(sim, 0.5);
  expect(dan.abed).toBe(true);
  const saves = new Map<string, Partial<SavedCharacter>>(sim.characters.map((c) => { const { key, data } = sim.save(c.id); return [key, JSON.parse(JSON.stringify(data))]; }));
  expect(saves.get('id-Dan')).toMatchObject({ activity: 'fish', ordered: true });

  const next = new Sim({ seed: 9 });
  next.restore(saves, sim.age);
  expect(isBedtime(dayTimeAt(next.age))).toBe(true);
  expect(next.characters.filter(inBed).length).toBeGreaterThan(30);
  const again = next.byUser.get('id-Dan')!;
  expect(again.homeless).toBe(false);
  expect([again.activity, again.resume]).toContain('fish');
  until(next, 9);
  expect(again).toMatchObject({ abed: false, activity: 'fish', ordered: true });
});

it('ten thousand people can go to bed without holding up the town', () => {
  const sim = new Sim();
  noEvents(sim);
  sim.time = findAge({ hour: 20 });
  for (let i = 0; i < 10_000; i++) settled(sim, `v${i}`);
  for (let i = 0; i < 10_000; i++) say(sim, `v${i}`, (['fish', 'train', 'work'] as const)[i % 3]);
  // Long enough ago to be allowed to bed.
  for (const c of sim.characters) c.awakeUntil -= STAYS_UP_FOR + 30;
  sim.tick(10);
  let worst = 0;
  while (hour(sim) < 22.8) {
    const start = performance.now();
    sim.tick(0.1);
    worst = Math.max(worst, performance.now() - start);
  }
  expect(sim.characters.filter((c) => c.abed).length).toBeGreaterThan(7000);
  expect(worst).toBeLessThan(400);
}, 90_000);
