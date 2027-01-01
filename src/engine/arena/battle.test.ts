import { describe, expect, it } from 'vitest';
import { ITEMS, type CommandName, type GameEvent } from '../../shared';
import { LocalFeed } from '../feed';
import { EVENT_TIMING, EVENTS } from '../sim/events';
import { Sim } from '../sim/sim';
import { airshipAt, MOORED, OVER_SQUARE } from './airship';
import { royaleRadius } from './royale/grounds';
import { FLOOR } from './colosseum';
import { opening } from './fighter';
import { TREASURES } from './weapons';
import { groundsAt, VENUES, type Venue } from './venues';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command });
const ISLAND = VENUES.royale.grounds;
const OPENS = EVENT_TIMING.first - EVENT_TIMING.arenaGathers;

/** Runs the first battle from sign-up to the end. `watch` is called for every step of it. */
function battle(sim: Sim, watch: () => void = () => {}) {
  sim.tick(EVENT_TIMING.first + 0.1 - sim.time);
  for (let i = 0; sim.arena.phase !== 'closed'; i++) {
    expect(i, 'the battle never ends').toBeLessThan(6000);
    sim.tick(0.1);
    watch();
  }
}

describe('the arena', () => {
  it.each([5, 9, 12])('lets a Grand Melee of only %i people come to an end', (fighters) => {
    for (const seed of [1, 2, 3]) {
      const sim = new Sim({ residents: 0, seed });
      const all = (command: CommandName) => { for (let i = 0; i < fighters; i++) say(sim, `v${i}`, command); };
      all('birth');
      sim.schedule.bringForward('melee', sim.time + 1);
      sim.tick(2);
      all('melee');
      while (sim.arena.phase !== 'fight') sim.tick(0.5);
      const began = sim.time;
      while (sim.arena.phase === 'fight') { sim.tick(0.1); expect(sim.time - began, `seed ${seed}`).toBeLessThan(240); }
    }
  }, 30_000);

  it.each([1, 2, 3])('goes on until one is left, then everyone is back in town (seed %i)', (seed) => {
    const sim = new Sim({ seed });
    for (let i = 0; i < 12; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    const events: GameEvent[] = [];
    sim.onEvent((e) => events.push(e));
    let left = Infinity;
    const fought = new Set<number>();
    battle(sim, () => {
      const { arena } = sim;
      if (arena.phase !== 'fight') return;
      expect(arena.left).toBeLessThanOrEqual(left);
      left = arena.left;
      for (const c of sim.characters) if (c.arena?.stage === 'fighting') {
        fought.add(c.id);
        // Nobody ends up in the sea.
        expect(groundsAt(c.x, c.z, 0)).toBe(ISLAND);
      }
    });
    expect(sim.arena.left).toBe(1);
    expect(sim.arena.entered).toBeGreaterThanOrEqual(16);
    const end = events.filter((e) => e.kind === 'event-end');
    expect(end).toHaveLength(1);
    expect(end[0].who[0].name).toBe(sim.arena.winner);
    const winner = sim.characters.find((c) => c.name === sim.arena.winner)!;
    expect(winner.bestArenaFinish).toBe(1);
    // The best prizes go to the winner.
    expect(events.some((e) => e.kind === 'loot' && e.who[0].id === winner.id && / (Epic|Legendary) /.test(e.text))).toBe(true);
    sim.tick(9);
    for (const c of sim.characters) {
      expect(c.arena).toBeNull();
      // Others may be out at sea, or on a walk to Arena Island. Whoever was called away from a train comes back at the station it was going to.
      const atStation = Object.values(sim.world.stops).some((n) => Math.hypot(sim.world.nodes[n].x - c.x, sim.world.nodes[n].z - c.z) < 30);
      // And some were on their way to the rides on Whirligig Pier.
      if (fought.has(c.id) && !atStation && c.activity !== 'ride') expect(c.z).toBeLessThan(120);
    }
  });

  it('leaves mobs in their orbs, because they don’t fight people', () => {
    const sim = new Sim({ seed: 3, residents: 20 });
    for (let i = 0; i < 12; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    for (const c of sim.characters) c.mobs = [{ kind: 'grizzicle', name: 'Gus', look: 0 }];
    battle(sim, () => { for (const c of sim.characters) if (c.arena) expect(c.summon).toBeNull(); });
  });

  it('costs a loser nothing', () => {
    const sim = new Sim({ seed: 4 });
    const c = say(sim, 'Dan', 'birth')!;
    say(sim, 'Dan', 'fish');
    say(sim, 'Dan', 'arena');
    sim.tick(EVENT_TIMING.first - 1);
    // Two or three minutes' worth, which may not be a whole point yet.
    const practised = () => (c.skills.Toughness ?? 0) * 1000 + (c.progress.Toughness ?? 0);
    const before = { practised: practised(), skills: { ...c.skills }, gear: { ...c.gear }, owned: new Set(c.owned), coins: c.coins };
    battle(sim);
    // Whoever has just been in chat stays up, however late the battle ends.
    say(sim, 'Dan', null);
    sim.tick(9);
    for (const [skill, n] of Object.entries(before.skills)) expect(c.skills[skill as keyof typeof c.skills]).toBeGreaterThanOrEqual(n);
    expect(practised()).toBeGreaterThan(before.practised);
    expect([...before.owned].every((id) => c.owned.has(id))).toBe(true);
    expect(c.coins).toBeGreaterThanOrEqual(before.coins);
    // Back to what they were told to do.
    expect(c.activity).toBe('fish');
    expect(sim.profile(c.id)!.bestArenaFinish).toBe(c.bestArenaFinish);
    expect(c.bestArenaFinish).toBeGreaterThanOrEqual(1);
  });

  it('takes whoever is a few seconds late, because the stream lags, and then closes', () => {
    const sim = new Sim({ seed: 5 });
    const events: GameEvent[] = [];
    sim.onEvent((e) => events.push(e));
    for (const name of ['Ann', 'Bo', 'Cy']) say(sim, name, 'birth');
    say(sim, 'Ann', 'arena');
    sim.tick(EVENT_TIMING.first + EVENT_TIMING.forgives - 0.5 - sim.time);
    expect(sim.arena.phase).toBe('lift-off');
    const before = sim.arena.entered;
    // Twice, as people do.
    const bo = say(sim, 'Bo', 'arena')!;
    say(sim, 'Bo', 'arena');
    expect(sim.arena.entered).toBe(before + 1);
    expect(sim.schedule.live!.joined.size).toBe(before + 1);
    sim.tick(1);
    // Too late, so this one counts for the next battle.
    const cy = say(sim, 'Cy', 'arena')!;
    expect(cy.arena).toBeNull();
    expect(sim.arena.entered).toBe(before + 1);
    expect(events.filter((e) => e.kind === 'event-start').map((e) => e.text)).toEqual([`Arena has closed its entries. ${before + 1} are going up`]);
    battle(sim);
    expect(bo.bestArenaFinish).toBeGreaterThanOrEqual(1);
    expect(bo.bestArenaFinish).toBeLessThanOrEqual(before + 1);
    expect(sim.arena.left).toBe(1);
  });

  it('fits the field to a crowd that enters late', () => {
    const sim = new Sim({ seed: 6 });
    for (let i = 0; i < 300; i++) say(sim, `v${i}`, 'birth');
    sim.tick(EVENT_TIMING.first + 1 - sim.time);
    for (let i = 0; i < 300; i++) say(sim, `v${i}`, 'arena');
    sim.tick(EVENT_TIMING.forgives);
    expect(sim.arena.entered).toBeGreaterThanOrEqual(300);
    expect(sim.arena.field.r).toBe(royaleRadius(sim.arena.entered));
  });

  it('takes people from the square to the island by airship, and back', () => {
    const sim = new Sim({ seed: 2, residents: 20 });
    for (let i = 0; i < 30; i++) say(sim, `v${i}`, 'birth');
    // One of them is far too long on the way to the mine to come back on foot.
    say(sim, 'v0', 'mine');
    sim.tick(OPENS + 1);
    for (let i = 0; i < 30; i++) say(sim, `v${i}`, 'arena');
    const ship = () => airshipAt(sim.arena.ship, sim.time), was = new Map<number, { x: number; y: number; z: number }>();
    expect(ship()).toEqual(MOORED);
    sim.tick(EVENT_TIMING.first - 0.5 - sim.time);
    expect(ship()).toEqual(OVER_SQUARE);
    const waiting = sim.characters.filter((c) => c.arena?.stage === 'waiting');
    expect(waiting.length).toBeGreaterThan(25);
    for (const c of waiting) expect(Math.hypot(c.x - OVER_SQUARE.x, c.z - OVER_SQUARE.z)).toBeLessThan(23);
    const poses = new Set<string>();
    let before = ship();
    battle(sim, () => {
      // Nobody jumps from one place to another while they can be seen, and neither does the airship.
      const now = ship();
      // How fast it has to go depends on where over the island it drops them.
      expect(Math.hypot(now.x - before.x, now.y - before.y, now.z - before.z)).toBeLessThan(28);
      before = now;
      for (const c of sim.characters) {
        const f = c.arena, last = was.get(c.id);
        if (f) poses.add(f.pose);
        if (f?.visible && last && f.stage !== 'returning') expect(Math.hypot(c.x - last.x, c.y - last.y, c.z - last.z), `${c.name} ${f.stage}`).toBeLessThan(8);
        if (f?.visible && f.stage !== 'returning') was.set(c.id, { x: c.x, y: c.y, z: c.z });
        else was.delete(c.id);
      }
    });
    for (const pose of ['hoist', 'glide', 'balloon'] as const) expect(poses).toContain(pose);
    expect(poses).not.toContain('float');
    expect(ship()).toEqual(MOORED);
  });

  it('counts everyone who enters once, and lists the latest', () => {
    const sim = new Sim({ residents: 0 });
    const feed = new LocalFeed(sim);
    for (const name of ['Ann', 'Bo', 'Cy']) say(sim, name, 'birth');
    // Too early: they are signed up as soon as it opens.
    say(sim, 'Ann', 'arena');
    sim.tick(OPENS + 1);
    expect(feed.status().upcoming[0].joined).toBe(1);
    say(sim, 'Bo', 'arena');
    say(sim, 'Bo', 'arena');
    expect(feed.status().upcoming[0].joined).toBe(2);
    expect(feed.status().entrants.map((e) => e.name)).toEqual(['Bo', 'Ann']);
    sim.tick(EVENT_TIMING.arenaGathers);
    expect(feed.status().arena).toMatchObject({ phase: 'lift-off', entered: 2 });
    sim.tick(EVENT_TIMING.forgives);
    // Too late for this one.
    say(sim, 'Cy', 'arena');
    say(sim, 'Bo', 'arena');
    expect(sim.characters[2].arena).toBeNull();
    battle(sim);
    // Long enough for the next battle to be over, however slow the two of them are.
    // They have to say something in the meantime, or they would all be asleep by then.
    for (let i = 0; i < EVENTS.length; i++) {
      for (const name of ['Ann', 'Bo', 'Cy']) say(sim, name, null);
      sim.tick(EVENT_TIMING.every);
    }
    sim.tick(90);
    expect(sim.characters[2].bestArenaFinish).not.toBeNull();
  });

  it('is fought in more ways than one', () => {
    const sim = new Sim({ seed: 6 });
    for (let i = 0; i < 50; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    const feed = new LocalFeed(sim);
    const seen = { shots: 0, hits: 0, escapes: new Set<number>(), gotAway: 0, rested: 0, floored: 0, dodged: 0 };
    const before = new Map<number, { shot: number; health: number; pose: string }>();
    battle(sim, () => {
      if (sim.arena.phase !== 'fight') return;
      feed.sync();
      for (const c of sim.characters) {
        const f = c.arena, was = before.get(c.id);
        if (f?.stage !== 'fighting') continue;
        if (f.shot && f.shot.at !== was?.shot) { seen.shots++; if (f.shot.hits !== null) seen.hits++; }
        if (f.mode === 'escape' && f.health < f.nerve) seen.escapes.add(c.id);
        if (f.mode === 'hide' && seen.escapes.has(c.id)) seen.gotAway++;
        if (was && f.pose === 'hide' && f.health > was.health) seen.rested++;
        if (f.pose === 'dodge' && was?.pose !== 'dodge') seen.dodged++;
        if (f.pose === 'floored') {
          seen.floored++;
          // Nobody hits someone who is down. Only the storm has no manners.
          if (was?.pose === 'floored' && f.hitAt < sim.time - 0.2) expect(was.health - f.health).toBeLessThan(3);
        }
        // Everyone can see how they are doing.
        expect(feed.people[c.id].health).toBeCloseTo(f.health / 100, 1);
        before.set(c.id, { shot: f.shot?.at ?? 0, health: f.health, pose: f.pose });
      }
    });
    expect(seen.shots).toBeGreaterThan(40);
    expect(seen.hits).toBeGreaterThan(10);
    expect(seen.escapes.size).toBeGreaterThan(8);
    expect(seen.gotAway).toBeGreaterThan(0);
    expect(seen.rested).toBeGreaterThan(0);
    expect(seen.floored).toBeGreaterThan(0);
    expect(seen.dodged).toBeGreaterThan(4);
    feed.sync();
    // Whoever is at sea may be in a fight of their own.
    expect(feed.people.filter((p, i) => p.health !== null && !sim.characters[i]?.voyage)).toEqual([]);
  });

  it('gives a sneak a small edge, and practice', () => {
    // In about one battle in three nobody hides for long enough to learn something.
    const learned = [1, 2, 3, 4, 5, 6, 7, 8].some((seed) => {
      const sim = new Sim({ seed });
      for (let i = 0; i < 60; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
      battle(sim);
      return sim.characters.some((c) => (c.skills.Stealth ?? 0) > 0);
    });
    expect(learned).toBe(true);
  }, 60_000);

  it('is called off when nobody can fight, and the next event still comes', () => {
    const sim = new Sim({ residents: 0 });
    say(sim, 'Ann', 'birth');
    say(sim, 'Ann', 'arena');
    sim.tick(EVENT_TIMING.first + 5);
    expect(sim.arena.phase).toBe('closed');
    expect(sim.schedule.open).toBeNull();
    sim.tick(EVENT_TIMING.every);
    expect(sim.schedule.live?.def.id).toBe('derby');
  });

  it('helps good fighters a little, and lets masters win nearly always against beginners', () => {
    const wins = (level: number, rounds: number) => Array.from({ length: rounds }, (_, i) => i + 1).filter((seed) => {
      const sim = new Sim({ seed, residents: 0 });
      // In the colosseum, where a battle takes half as long to work out.
      sim.schedule.bringForward('melee', sim.time + 1);
      for (let i = 0; i < 16; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'melee'); }
      const good = sim.characters.filter((_, i) => i % 2);
      for (const c of good) for (const skill of ['Self-defense', 'Weapons', 'Toughness'] as const) c.skills[skill] = level;
      for (let i = 0; i < 6000 && !(sim.arena.phase === 'closed' && sim.arena.winner); i++) sim.tick(0.1);
      return good.some((c) => c.name === sim.arena.winner);
    }).length;
    // Half of the fighters are good ones, so 15 of 30 and 5 of 10 would be no help at all.
    const little = wins(100, 30);
    expect(little).toBeGreaterThan(12);
    expect(little).toBeLessThan(26);
    expect(wins(1000, 10)).toBeGreaterThan(8);
  }, 120_000);

  it('drops care packages that are better than what lies around, and riskier the better they are', () => {
    const { Epic, Legendary } = TREASURES;
    expect(Legendary.takes).toBeGreaterThan(Epic.takes);
    expect(Legendary.draws).toBeGreaterThan(Epic.draws);
    const sim = new Sim({ seed: 8, residents: 20 });
    for (let i = 0; i < 40; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    const begun = new Map<number, number>(), emptied = new Map<number, number>(), taken = new Set<string>();
    let drew = false;
    battle(sim, () => {
      const { arena } = sim;
      if (arena.phase !== 'fight') return;
      for (const s of arena.supplies) {
        if (s.kind !== 'crate') { for (const w of s.weapons) expect(['Common', 'Uncommon', 'Rare']).toContain(ITEMS[w.item].grade); continue; }
        // Everything that the screen shows of one.
        const shown = new LocalFeed(sim).status().battle!.supplies.find((x) => x.id === s.id)!;
        expect(shown.prize).toBe(s.weapons[0]?.item ?? null);
        if (s.opener && !begun.has(s.id)) {
          begun.set(s.id, sim.time);
          expect(sim.time).toBeGreaterThanOrEqual(s.landsAt);
          expect(s.opener.pose).toBe('unpack');
        }
        if (s.weapons.length) { expect(['Epic', 'Legendary']).toContain(ITEMS[s.weapons[0].item].grade); expect(emptied.has(s.id)).toBe(false); }
        else if (!emptied.has(s.id)) {
          emptied.set(s.id, sim.time);
          expect(sim.time - begun.get(s.id)!).toBeGreaterThan(Epic.takes - 0.3);
        }
      }
      for (const s of arena.spots) if (/care package with/.test(s.caption)) taken.add(s.kind);
      drew ||= arena.supplies.some((s) => s.kind === 'crate' && s.opener && opening(s.opener) === s && s.opener.attackers > 0);
      // Empty ones stay where they are.
      for (const id of emptied.keys()) expect(arena.supplies.some((s) => s.id === id)).toBe(true);
    });
    expect(emptied.size).toBeGreaterThan(0);
    expect(taken.size).toBeGreaterThan(0);
    expect(drew).toBe(true);
  });

  it('keeps up with a big crowd, and still ends', () => {
    const sim = new Sim();
    for (let i = 0; i < 2000; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'arena'); }
    sim.tick(EVENT_TIMING.first + 0.1);
    const from = sim.time, start = performance.now();
    battle(sim);
    expect((performance.now() - start) / (sim.time - from)).toBeLessThan(150); // ms of work per second of town time
    expect(sim.arena.entered).toBeGreaterThanOrEqual(2000);
    expect(sim.time - from).toBeLessThan(EVENT_TIMING.every - EVENT_TIMING.gathers);
  }, 60_000);
});

describe('the free-for-all in the colosseum', () => {
  /** Runs to the moment that everybody has landed. */
  const landed = (viewers: number, seed: number) => {
    const sim = new Sim({ seed });
    sim.schedule.bringForward('melee', sim.time + 1);
    for (let i = 0; i < viewers; i++) { say(sim, `v${i}`, 'birth'); say(sim, `v${i}`, 'melee'); }
    for (let i = 0; i < 2000 && sim.arena.phase !== 'fight'; i++) sim.tick(0.1);
    expect(sim.arena.def.id).toBe('melee');
    return sim;
  };
  const fighters = (sim: Sim) => sim.characters.filter((c) => c.arena?.stage === 'fighting');
  const out = (sim: Sim, at: { x: number; z: number }) => Math.hypot(at.x - sim.arena.field.x, at.z - sim.arena.field.z);

  it.each([[4, 1], [150, 2]])('drops %i viewers in the middle with empty hands, and they run for the weapons all round', (viewers, seed) => {
    const sim = landed(viewers, seed), { arena } = sim, { field } = arena;
    expect(fighters(sim).every((c) => !c.arena!.weapon && out(sim, c) <= field.r * 0.5 + 0.1)).toBe(true);
    expect(arena.supplies.every((s) => out(sim, s) > FLOOR.r - 9)).toBe(true);
    // In every direction.
    expect(new Set(arena.supplies.map((s) => Math.floor(((Math.atan2(s.x - field.x, s.z - field.z) + Math.PI) / (Math.PI * 2)) * 6))).size).toBe(6);
    sim.tick(24);
    const armed = fighters(sim).filter((c) => c.arena!.weapon).length;
    expect(armed).toBeGreaterThan(fighters(sim).length * 0.5);
    // Then they come back to where the others are.
    const farthest = Math.max(...fighters(sim).map((c) => out(sim, c)));
    for (let i = 0; i < 4000 && arena.phase !== 'closed'; i++) {
      sim.tick(0.1);
      // Nobody ends up in the wall.
      for (const c of fighters(sim)) expect(out(sim, c)).toBeLessThan(FLOOR.r + 0.001);
    }
    expect(farthest).toBeGreaterThan(field.r * 0.7);
    // No storm, and no weapons that fall in the middle.
    expect(arena.storm).toBeNull();
    expect(arena.phase).toBe('closed');
    const winner = sim.characters.find((c) => c.name === arena.winner)!;
    expect(winner.medals.gold).toBeGreaterThan(0);
    // The best finish on the character page is about the big battle.
    expect(winner.bestArenaFinish).toBeNull();
  }, 30_000);

  it('keeps its entries apart from those of the arena', () => {
    const sim = new Sim({ seed: 5 });
    say(sim, 'Ann', 'birth');
    say(sim, 'Ann', 'melee');
    sim.tick(OPENS + 1);
    expect(sim.arena.phase).toBe('entries');
    const ann = sim.characters.find((c) => c.name === 'Ann')!;
    expect(sim.schedule.open!.joined.has(ann.id)).toBe(false);
    say(sim, 'Ann', 'arena');
    expect(sim.schedule.open!.joined.has(ann.id)).toBe(true);
  });
});

describe('the venues', () => {
  it('knows whose ground somebody is on', () => {
    expect(groundsAt(ISLAND.x + 40, ISLAND.z)).toBe(ISLAND);
    expect(groundsAt(0, 0)).toBeNull();
  });

  it.each(Object.entries<Venue>(VENUES))('%s puts its field, its people and its weapons on its own ground', (_, venue) => {
    for (const entered of [16, 200, 3000]) {
      const random = () => 0.37, field = venue.field(random, entered);
      expect(venue.landsWithin(field, entered)).toBeLessThanOrEqual(field.r);
      for (const s of venue.weapons(Math.random, field, entered)) expect(venue.grounds.heightAt(s.x, s.z)).toBeGreaterThan(0);
    }
  });
});
