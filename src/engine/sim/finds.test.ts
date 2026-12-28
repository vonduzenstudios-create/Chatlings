import { describe, expect, it } from 'vitest';
import { GRADES, ITEMS, type CommandName } from '../../shared';
import type { Character } from './character';
import { EVENT_TIMING } from './events';
import { ADMIRE_FOR, SHOW_FOR, Sim, type Moment } from './sim';

const say = (sim: Sim, name: string, command: CommandName | null) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;

/** Dan, fishing, up to the moment that he finds something. */
function fishUp(seed = 1) {
  const sim = new Sim({ residents: 0, seed });
  const dan = say(sim, 'Dan', 'birth');
  say(sim, 'Dan', 'fish');
  for (let i = 0; !dan.show; i++) {
    expect(i, 'Dan never finds anything').toBeLessThan(36_000);
    if (i % 6000 === 0) say(sim, 'Dan', null);
    sim.tick(0.1);
  }
  return { sim, dan, id: dan.show.item, slot: ITEMS[dan.show.item].slot };
}

const loot = (moments: Moment[]) => moments.filter((m) => m.kind === 'loot');

describe('a find', () => {
  it('is shown to everyone first, and only then put on', () => {
    const { sim, dan, id, slot } = fishUp();
    expect(loot(sim.takeMoments()).at(-1)).toMatchObject({ item: id, subjects: [dan.id] });
    expect(dan.owned.has(id)).toBe(true);
    expect(sim.describe(dan)).toMatch(/^showing off an? /);
    const { x, z } = dan;
    sim.tick(SHOW_FOR - 0.5);
    expect(dan.gear[slot]).toBeNull();
    expect([dan.x, dan.z]).toEqual([x, z]);
    sim.tick(1);
    expect(dan.gear[slot]).toBe(id);
    expect([dan.x, dan.z]).toEqual([x, z]);
    sim.tick(ADMIRE_FOR);
    expect(dan.show).toBeNull();
    expect(dan.activity).toBe('fish');
  });

  it('leaves alone what a player chose to wear, even if they choose it during the show', () => {
    const { sim, dan, slot } = fishUp();
    sim.equip(dan.id, slot, null);
    sim.tick(SHOW_FOR + ADMIRE_FOR + 1);
    expect(dan.show).toBeNull();
    expect(dan.gear[slot]).toBeNull();
  });

  it('is worn in the save already, so that a restart half-way loses nothing', () => {
    const { sim, dan, id, slot } = fishUp();
    expect(sim.save(dan.id).data.gear[slot]).toBe(id);
    expect(dan.gear[slot]).toBeNull();
  });

  it('holds up a new order until it has been shown', () => {
    const { sim, dan, id, slot } = fishUp();
    say(sim, 'Dan', 'train');
    const { x, z } = dan;
    sim.tick(1);
    expect([dan.x, dan.z]).toEqual([x, z]);
    sim.tick(SHOW_FOR + ADMIRE_FOR + 5);
    expect(dan.gear[slot]).toBe(id);
    expect(Math.hypot(dan.x - x, dan.z - z)).toBeGreaterThan(2);
  });
});

describe('a prize', () => {
  it('from a contest is shown after the winner had their moment', () => {
    const sim = new Sim({ seed: 5 });
    sim.tick(EVENT_TIMING.first + EVENT_TIMING.every + EVENT_TIMING.lasts - 1);
    sim.takeMoments();
    let won = 0, winner = -1;
    let prize: Moment | undefined;
    while (!prize && sim.time < 900) {
      sim.tick(0.1);
      for (const m of sim.takeMoments()) {
        if (m.kind === 'winner') { won = sim.time; winner = m.subjects[0]; }
        if (m.kind === 'loot' && m.subjects[0] === winner && / won .* in the fishing derby$/.test(m.caption)) prize = m;
      }
    }
    expect(prize).toBeDefined();
    expect(sim.time - won).toBeGreaterThan(10);
  });

  it('from the arena comes home first, and then goes on', () => {
    const sim = new Sim({ seed: 3 });
    const seen: { c: Character; m: Moment }[] = [];
    let champion: Character | undefined;
    // They may have found something else before.
    const prize = () => seen.find(({ c, m }) => c === champion && m.caption.endsWith(' in the arena'));
    while (sim.time < 900 && !(prize() && !champion!.finds.length)) {
      sim.tick(0.1);
      champion ??= sim.characters.find((c) => c.name === sim.arena.winner);
      for (const m of loot(sim.takeMoments())) seen.push({ c: sim.characters[m.subjects[0]], m });
    }
    const { m } = prize()!;
    expect(m.caption).toMatch(/ won an? .* in the arena$/);
    expect(m.title!.note).toMatch(/^An? (Epic|Legendary) prize for /);
    const { slot, grade } = ITEMS[m.item!];
    expect(GRADES.indexOf(ITEMS[champion!.gear[slot]!].grade)).toBeGreaterThanOrEqual(GRADES.indexOf(grade));
  });
});
