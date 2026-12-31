import { describe, expect, it } from 'vitest';
import { MODELS } from '../../models/catalogue';
import type { CommandName, GameEvent } from '../../shared';
import { TESTER } from '../sim/character';
import { groundHeight } from '../sim/land';
import { makeRng } from '../sim/rng';
import { Sim } from '../sim/sim';
import { continentOf, isBeyond, landAt } from './continents';
import { tripsTo } from './expedition';
import { growthInSteps } from './growth';
import { nameContinent, nameRegion } from './names';

const IDS = Array.from({ length: 14 }, (_, i) => i);

describe('a new continent', () => {
  it('has a way from every ship to every region, over dry land that people can climb', () => {
    for (const id of IDS) {
      const land = continentOf(id), seen = new Set([0]);
      for (const s of seen) for (const n of land.sites[s].next) seen.add(n);
      expect(seen.size, `continent ${id}`).toBe(land.sites.length);
      expect(land.sites.length).toBeGreaterThan(7);
      for (const { a, b, points } of land.trails) for (let i = 1; i < points.length; i++) {
        const p = points[i - 1], q = points[i], y = land.heightAt(q.x, q.z), steep = Math.abs(y - land.heightAt(p.x, p.z)) / Math.hypot(q.x - p.x, q.z - p.z);
        expect(y, `continent ${id}, from ${a} to ${b}`).toBeGreaterThan(-0.5);
        expect(steep, `continent ${id}, from ${a} to ${b}`).toBeLessThan(1);
      }
    }
  });

  it('can be reached by ship, without running aground', () => {
    for (const id of IDS) {
      const land = continentOf(id), ports = land.sites.filter((s) => s.landing);
      expect(ports.length).toBeGreaterThan(3);
      for (const { landing } of ports) for (const p of [...landing!.arrive, ...landing!.depart]) expect(land.heightAt(p.x, p.z), `continent ${id}`).toBeLessThan(-3.5);
    }
  });

  it('lies further and further out, and never on top of another or of what was there before', () => {
    for (const id of IDS) {
      const { x, z, r } = continentOf(id);
      expect(Math.hypot(x, z)).toBeGreaterThan(1900);
      for (const other of IDS.slice(0, id)) { const o = continentOf(other); expect(Math.hypot(o.x - x, o.z - z)).toBeGreaterThan(o.r + r + 200); }
      expect(landAt(x, z)?.id).toBe(id);
      expect(groundHeight(x, z)).toBe(continentOf(id).heightAt(x, z));
    }
    expect([[0, 0], [-1100, 700], [0, -1040], [470, 0]].some(([x, z]) => isBeyond(x, z))).toBe(false);
  });

  it('has things on it that exist, and none in the way of people', () => {
    for (const id of IDS.slice(0, 6)) {
      const land = continentOf(id), steps = growthInSteps(id);
      let step = steps.next();
      while (!step.done) step = steps.next();
      const { placements } = step.value;
      expect(placements.length).toBeGreaterThan(400);
      for (const p of placements) {
        expect(Object.keys(MODELS)).toContain(p.model);
        if (!land.sites.some((s) => s.landmark.x === p.x)) expect(land.roomAt(p.x, p.z), `${p.model} on continent ${id}`).toBeGreaterThan(0);
      }
    }
  }, 20_000);
});

it('names a place after whoever found it, and never two places alike', () => {
  const r = makeRng(3), taken = new Set<string>();
  for (let i = 0; i < 60; i++) for (const name of [nameContinent(r, 'xX_Bob_77', taken), nameRegion(r, 'Bob', 'gloop', taken)]) {
    expect(name).toContain('Bob');
    expect(taken.has(name)).toBe(false);
    taken.add(name);
  }
  for (const odd of ['__77__', '___']) expect(nameContinent(r, odd, new Set())).not.toMatch(/undefined|^$/);
});

/** Players who all want to see the world. No events, so nobody is called away. */
function port(players: number, { seed = 1, residents = 0, id = (i: number) => `${i}` } = {}) {
  const sim = new Sim({ seed, residents }), heard: string[] = [];
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  sim.onEvent((e: GameEvent) => { if (e.kind === 'explore') heard.push(e.text); });
  const say = (i: number, command: CommandName | null) => sim.hear({ userId: id(i), name: `Dan${i}`, color: null, command })!;
  const crew = Array.from({ length: players }, (_, i) => say(i, 'birth'));
  crew.forEach((_, i) => say(i, 'explore'));
  const until = (done: () => boolean, most = 900, each = () => {}) => {
    for (let t = 0; t < most && !done(); t += 0.1) { sim.tick(0.1); each(); }
    expect(done()).toBe(true);
  };
  const map = sim.sea.expeditions, ship = () => sim.sea.ships.find((s) => s.explores && s.crew.length);
  return { sim, heard, say, crew, until, map, ship };
}

describe('an expedition', () => {
  it('saves names that the database takes, and nothing that anybody found gets lost', () => {
    const { sim, until, map } = port(8, { residents: 0 });
    // Half a character, which would hold up everybody's save.
    for (const c of sim.characters) c.name = `${c.name}\ud83d`;
    until(() => map.status().regions > 1);
    const saved = JSON.stringify(sim.saveTown());
    expect(saved).not.toMatch(/\\ud83d/);
    const again = new Sim({ seed: 2, residents: 0 });
    again.restoreTown(JSON.parse(saved));
    expect(again.saveTown().fleet!.map).toEqual(JSON.parse(saved).fleet.map);
    expect(again.sea.expeditions.status().regions).toBe(map.status().regions);
    // Saved before there was anything to explore.
    const old = JSON.parse(saved);
    delete old.fleet.map;
    again.restoreTown(old);
  });

  it('finds a continent, opens up new regions, and brings everybody home', () => {
    const { sim, heard, crew, until, map, ship } = port(6, { seed: 3 });
    until(() => !!ship() && crew.every((c) => c.voyage?.aboard));
    const coins = crew.map((c) => c.coins), poses = new Set<string>(), places = new Set<string>();
    let last = crew.map(({ x, z }) => ({ x, z }));
    until(() => crew.every((c) => !c.voyage), 900, () => crew.forEach((c, i) => {
      const v = c.voyage;
      if (v && !v.aboard && ship()?.stage === 'anchored') {
        poses.add(v.pose);
        places.add(sim.placeOf(c));
        const ground = groundHeight(c.x, c.z);
        expect(c.y - ground, sim.describe(c)).toBeGreaterThan(-0.01);
        if (v.pose !== 'swim') expect(c.y - ground, sim.describe(c)).toBeLessThan(0.3);
        // Nobody is anywhere all of a sudden.
        if (v.aboard) expect(Math.hypot(c.x - last[i].x, c.z - last[i].z)).toBeLessThan(1.2);
      }
      last[i] = { x: c.x, z: c.z };
    }));
    expect([...poses]).toEqual(expect.arrayContaining(['swim', 'walk', 'stand', 'cheer']));
    const [land] = map.lands;
    expect(land.name).toContain('Dan');
    expect(land.regions.length).toBeGreaterThan(1);
    expect(heard[0]).toBe(`has discovered a new continent: ${land.name}`);
    expect(places.has(land.regions[0].name) && places.has('In the mist')).toBe(true);
    crew.forEach((c, i) => expect(c.coins).toBeGreaterThan(coins[i]));
    // The first ashore may be on their way already.
    for (const c of crew) expect(['The harbour', 'The road to the east']).toContain(sim.placeOf(c));

    // The next town has the same map, and goes on from there.
    const later = port(0);
    later.sim.restoreTown(JSON.parse(JSON.stringify(sim.saveTown())));
    expect(later.map.save()).toEqual(map.save());
    expect(later.map.status().land?.name).toBe(land.name);
  }, 60_000);

  it('has to look for the next land once the last one is known from coast to coast', () => {
    const { crew, heard, until, map, ship } = port(5, { seed: 2 });
    map.restore({ lands: [{ id: 0, name: 'Bobland', by: 'Bob', regions: continentOf(0).sites.map((s) => ({ site: s.id, name: `r${s.id}`, by: 'Bob' })) }] });
    expect(tripsTo(1)).toBe(2);
    until(() => !!ship() && crew.every((c) => c.voyage?.aboard));
    until(() => crew.every((c) => !c.voyage), 700);
    expect(map.lands).toHaveLength(1);
    expect(heard).toEqual([expect.stringMatching(/^charted a new stretch of ocean, now called The Dan\d /)]);
    until(() => map.lands.length === 2);
    expect(map.status().land?.id).toBe(1);
  }, 60_000);

  it('lets anybody go who is needed elsewhere, at any time', () => {
    for (const stage of ['venturing', 'open-sea', 'nearing', 'anchored', 'ashore', 'departing']) {
      const { sim, crew, say, until, ship } = port(3, { seed: 3 });
      until(() => (stage === 'ashore' ? crew.some((c) => c.voyage?.task === 'exploring') : ship()?.stage === stage));
      const gone = crew.filter((c) => c.voyage)[0];
      sim.sea.drop(gone);
      expect(gone.voyage).toBeNull();
      expect(isBeyond(gone.x, gone.z)).toBe(false);
      say(gone.id, 'fish');
      until(() => crew.every((c) => !c.voyage), 900);
      // Then all of them at once.
      for (const c of crew) say(c.id, 'explore');
      until(() => crew.some((c) => c.voyage?.task === 'exploring') || ship()?.stage === stage, 1200);
      for (const c of crew) if (c.voyage) sim.sea.drop(c);
      until(() => !sim.sea.expeditions.isOut, 400);
    }
  }, 120_000);

  it('takes a crowd in one go, in groups that go different ways', () => {
    const { crew, until, map, ship } = port(70, { seed: 4 });
    until(() => ship()?.stage === 'anchored', 600);
    const { crew: aboard } = ship()!;
    expect(aboard.length).toBeGreaterThan(30);
    until(() => !ship() || ship()!.stage === 'departing', 400);
    expect(map.lands[0].regions.length).toBeGreaterThan(4);
    expect(new Set(map.lands[0].regions.map((o) => o.by)).size).toBeGreaterThan(2);
    until(() => aboard.every((s) => !s.c.voyage || s.c.voyage !== s) || crew.every((c) => !c.voyage), 400);
  }, 60_000);

  it('never sets out without a player, and forgets what test players found', () => {
    const { sim, until, map } = port(4, { seed: 5, id: (i) => `${TESTER}${i}` });
    until(() => (map.lands[0]?.regions.length ?? 0) > 0);
    expect(map.save().lands).toHaveLength(0);
    const quiet = new Sim({ seed: 6, residents: 40 });
    while (quiet.time < 400) { quiet.tick(0.1); expect(quiet.characters.some((c) => c.activity === 'explore')).toBe(false); }
    expect(sim.sea.expeditions.isOut).toBe(true);
  }, 60_000);
});
