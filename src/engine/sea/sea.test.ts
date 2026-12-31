import { describe, expect, it } from 'vitest';
import type { CommandName, GameEvent } from '../../shared';
import { EVENT_TIMING } from '../sim/events';
import { groundHeight } from '../sim/land';
import { Sim } from '../sim/sim';
import { FARHAVEN_NAME, fromWorld, SEA_LEVEL } from './charts';
import type { FightStatus } from './fight';
import type { Sea } from './sea';

/** A town with players who all want to go to sea with something to sell. No events, so nobody is called away. */
function port(players: number, expects: Sea['expects'], seed = 1) {
  const sim = new Sim({ seed, residents: 0 });
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  sim.sea.expects = expects;
  const heard: string[] = [];
  sim.onEvent((e: GameEvent) => heard.push([...e.who.map((w) => w.name), e.text].join(' ')));
  const say = (i: number, command: CommandName | null) => sim.hear({ userId: `${i}`, name: `Dan${i}`, color: null, command })!;
  const crew = Array.from({ length: players }, (_, i) => say(i, 'birth'));
  for (const c of crew) sim.gather(c, 'oak-log', 12);
  crew.forEach((_, i) => say(i, 'sail'));
  const until = (done: () => boolean, most = 700, each = () => {}) => {
    for (let t = 0; t < most && !done(); t += 0.1) { sim.tick(0.1); each(); }
    expect(done()).toBe(true);
  };
  return { sim, sea: sim.sea, crew, heard, until, say };
}
const home = (sim: Sim) => sim.characters.every((c) => !c.voyage);

describe('a voyage', () => {
  it('takes everybody to the island overseas to sell their packs, and home again', () => {
    const { sim, sea, crew, heard, until } = port(6, 'nothing', 2);
    until(() => crew.every((c) => c.voyage?.aboard));
    const { ship } = crew[0].voyage!;
    expect(crew.every((c) => c.voyage!.ship === ship && c.pack)).toBe(true);
    const coins = crew.map((c) => c.coins), xp = crew.map((c) => c.xp), places = new Set<string>();
    let last = crew.map(({ x, z }) => ({ x, z }));
    until(() => home(sim), 700, () => {
      crew.forEach((c, i) => {
        places.add(sim.placeOf(c));
        expect(Math.hypot(c.x - last[i].x, c.z - last[i].z), `${c.name} ${sim.describe(c)}`).toBeLessThan(2);
        // On board they stay on board.
        if (c.voyage?.aboard && c.voyage.task === 'aboard') expect(Math.abs(fromWorld(sea.attitude(c.voyage.ship), c).x)).toBeLessThan(5);
      });
      last = crew.map(({ x, z }) => ({ x, z }));
    });
    expect([...places]).toEqual(expect.arrayContaining(['At sea', FARHAVEN_NAME, 'The harbour']));
    crew.forEach((c, i) => {
      expect(c.pack).toBeNull();
      expect(c.coins).toBeGreaterThan(coins[i] + 60);
      expect(c.xp).toBeGreaterThan(xp[i] + 20);
      expect(c.y).toBeGreaterThan(groundHeight(c.x, c.z) - 0.2);
      // They wait for the next ship, or go to bed first when it's late.
      expect(c.ordered ? c.activity : c.resume).toBe('sail');
    });
    expect(heard.some((t) => t.includes(`sets sail for ${FARHAVEN_NAME} with 6 aboard`))).toBe(true);
  });

  it('finds everybody back on land after the town was restarted in the middle of it', () => {
    const { sim, crew, until } = port(4, 'pirates');
    until(() => sim.sea.fight?.phase === 'fight');
    const fleet = sim.saveTown(), saves = new Map(crew.map((c) => { const { key, data } = sim.save(c.id); return [key, data] as const; }));
    const next = new Sim({ residents: 0 });
    next.restoreTown(JSON.parse(JSON.stringify(fleet)));
    next.restore(saves);
    expect(next.sea.ships.map((s) => s.name)).toEqual(sim.sea.ships.map((s) => s.name));
    expect(next.sea.ships.every((s) => s.stage === 'moored')).toBe(true);
    for (const c of crew) {
      const back = next.hear({ userId: c.userId!, name: c.name, color: null, command: null })!;
      expect(back.voyage).toBeNull();
      next.tick(1);
      expect(Math.abs(back.z)).toBeLessThan(200);
    }
  });
});

describe('trouble at sea', () => {
  const fightOut = (players: number, kind: 'pirates' | 'kraken', seed: number) => {
    const town = port(players, kind, seed), { sea, until } = town;
    until(() => sea.fight !== null);
    const { ship } = sea.fight!, aboard = town.crew.filter((c) => c.voyage?.ship === ship);
    expect(aboard.length).toBeGreaterThan(0);
    expect(aboard.every((c) => c.pack)).toBe(true);
    let largest = 0, status: FightStatus | null = null;
    until(() => sea.fight?.phase === 'fight', 30);
    until(() => !!sea.fight?.result, 240, () => { status = sea.fight!.status(); largest = Math.max(largest, JSON.stringify(status).length); });
    return { ...town, crew: aboard, ship, largest, result: sea.fight!.result };
  };

  it('a crew that beats the pirates keeps its packs, and is paid for the danger', () => {
    // The best of a few: they don't win every time.
    const won = [1, 2, 3].map((seed) => fightOut(10, 'pirates', seed)).find((f) => f.result === 'won')!;
    expect(won).toBeDefined();
    expect(won.crew.every((c) => c.pack)).toBe(true);
    expect(won.largest).toBeLessThan(4000);
    // Whoever missed this ship may be out on the next one.
    won.until(() => won.crew.every((c) => !c.voyage));
    for (const c of won.crew) expect(c.coins).toBeGreaterThan(100);
    expect(won.heard.join('\n')).toMatch(/pirates packing|sank the ship of Captain/);
  });

  it('pirates who win take the packs, but nothing else', () => {
    const lost = [1, 2, 3, 4].map((seed) => fightOut(1, 'pirates', seed)).find((f) => f.result === 'lost')!;
    expect(lost).toBeDefined();
    const [dan] = lost.crew, gear = JSON.stringify(dan.gear), { coins } = dan;
    expect(dan.pack).toBeNull();
    lost.until(() => home(lost.sim));
    expect(lost.sea.ships).toContain(lost.ship);
    expect(JSON.stringify(dan.gear)).toBe(gear);
    expect(dan.coins).toBeGreaterThanOrEqual(coins);
  });

  it('the kraken takes the ship down when it wins, and everybody swims home', () => {
    const lost = [1, 2, 3].map((seed) => fightOut(4, 'kraken', seed)).find((f) => f.result === 'lost')!;
    expect(lost).toBeDefined();
    lost.until(() => home(lost.sim), 60);
    expect(lost.sea.ships).not.toContain(lost.ship);
    expect(lost.crew.every((c) => !c.pack)).toBe(true);
    // On the beach, with dry land under their feet.
    for (const c of lost.crew) expect(c.y).toBeGreaterThan(SEA_LEVEL + 0.1);
    lost.sim.tick(30);
    expect(lost.sea.ships.length).toBeGreaterThan(0);
  });

  it('is won more often than not by a crew of ten, whoever comes', () => {
    const won = (['pirates', 'kraken'] as const).flatMap((kind) => [1, 2, 3, 4, 5].map((seed) => fightOut(10, kind, seed).result === 'won'));
    expect(won.filter(Boolean).length).toBeGreaterThanOrEqual(6);
  });

  it('carries on without whoever is called away', () => {
    const { sim, sea, crew, until } = port(8, 'pirates');
    until(() => sea.fight?.phase === 'fight');
    sim.sea.drop(crew[2]);
    expect(crew[2].voyage).toBeNull();
    // Some of them set sail again before the others are back.
    const back = new Set<number>();
    until(() => { for (const c of crew) if (!c.voyage) back.add(c.id); return back.size === crew.length; }, 900);
  });

  it('lets go of whoever the arena calls, even after they were told to do something else on land', () => {
    const { sim, sea, crew, until, say } = port(3, 'nothing'), [dan] = crew;
    until(() => sea.ships.some((s) => s.stage === 'crossing') && !!dan.voyage?.aboard);
    say(0, 'fish');
    const arena = sim.schedule.upcoming.find((e) => e.def.id === 'arena')!;
    sim.schedule.upcoming = [Object.assign(arena, { start: sim.time + EVENT_TIMING.arenaGathers })];
    sim.tick(0.2);
    crew.forEach((_, i) => say(i, 'arena'));
    until(() => !!dan.arena, 200);
    expect(dan.voyage).toBeNull();
    until(() => !dan.arena);
    sim.tick(1);
    // Off to the water, not fishing where they stand.
    // Or to bed first, when it's late.
    expect(dan.activity === 'home' ? dan.resume : dan.activity).toBe('fish');
    if (dan.activity === 'fish') expect(dan.spot).not.toBeNull();
  });
});

describe('the shipyard', () => {
  it('turns wood into a ship that slides into the water, named after whoever did the most', () => {
    const { sim, sea, crew, heard, until, say } = port(5, 'nothing');
    crew.forEach((c, i) => { sim.gather(c, 'oak-log', 20); say(i, 'ship'); });
    const before = sea.ships.length, wood = crew[0].materials['oak-log']!, xp = crew[0].xp;
    until(() => sea.ships.length > before, 900);
    const ship = sea.ships.at(-1)!;
    expect(ship.name).toMatch(/^Dan\d's /);
    expect(crew[0].materials['oak-log'] ?? 0).toBeLessThan(wood);
    expect(crew[0].xp).toBeGreaterThan(xp + 10);
    expect(heard.some((t) => t.startsWith(`${ship.name} slides into the water`))).toBe(true);
    until(() => ship.stage === 'moored', 120);
  });
});
