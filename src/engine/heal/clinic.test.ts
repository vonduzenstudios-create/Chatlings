import { describe, expect, it } from 'vitest';
import { MAX_SKILL, type CommandName } from '../../shared';
import { BRAWL_TIMING } from '../brawl/brawls';
import { LocalFeed } from '../feed';
import type { Character } from '../sim/character';
import { Sim } from '../sim/sim';
import type { Crew } from './clinic';
import { CLINICS, nearestClinic } from './clinics';

const say = (sim: Sim, name: string, command: CommandName) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;

/** A quiet town with some medics at the clinic, and Vex out cold in the square, where Rook has just knocked them down. */
function knockout({ medics = 2, seed = 1, skill = 0, command = 'heal' as CommandName } = {}) {
  const sim = new Sim({ residents: 0, seed });
  sim.time = 620;
  for (const e of sim.schedule.upcoming) e.start += 1e6;
  const team = Array.from({ length: medics }, (_, i) => say(sim, `Medic${i}`, 'birth'));
  const rook = say(sim, 'Rook', 'birth'), vex = say(sim, 'Vex', 'birth');
  for (const c of sim.characters) c.socialReadyAt = Infinity;
  for (const c of team) { say(sim, c.name, command); c.skills.Healing = skill; }
  for (const c of [rook, vex]) say(sim, c.name, 'fish');
  sim.tick(90);
  for (const c of [rook, vex]) Object.assign(c, { social: null, socialReadyAt: 0 });
  const spots = sim.world.spots.square.filter((s) => !s.sit), s = spots[(seed * 5) % spots.length];
  [rook, vex].forEach((c, i) => Object.assign(c, { x: s.x + i * 0.8, baseX: s.x + i * 0.8, z: s.z, baseZ: s.z, y: s.y, baseY: s.y, offX: 0, offZ: 0, route: [], phase: 'doing' }));
  const heard: string[] = [];
  sim.onEvent((e) => { if (e.kind === 'rescue' && e.text.includes('back on their feet')) heard.push(`${e.who.map((w) => w.name).join()} ${e.text}`); });
  const brawl = sim.brawls.start(rook, vex, 'a boat')!;
  for (let i = 0; i < 1200 && brawl.phase !== 'over'; i++) sim.tick(0.1);
  expect(brawl.phase).toBe('over');
  const patient = brawl.fighters[brawl.winner ? 0 : 1].role.c;
  return { sim, team, patient, heard, since: sim.time };
}

/** Runs on in small steps until `done`, for ten minutes at most. */
function until(sim: Sim, done: () => boolean, each?: () => void) {
  for (let i = 0; i < 6000 && !done(); i++) { sim.tick(0.1); each?.(); }
  expect(done()).toBe(true);
}
const isDown = (c: Character) => !!c.brawl || !!c.care;
const reach = (sim: Sim, phase: Crew['phase']) => until(sim, () => sim.clinic.crews[0]?.phase === phase);

/** Everybody is back in their own life, with both feet on the ground. */
function allIsWell(sim: Sim) {
  expect(sim.clinic.crews).toEqual([]);
  for (const c of sim.characters) {
    expect(c.care).toBeNull();
    expect(c.y - (sim.brawls.ground.at(c.x, c.z) ?? c.y), c.name).toBeLessThan(0.25);
  }
}

describe('the clinic', () => {
  it('gets a knocked-out fighter back on their feet long before they would have come round', () => {
    let carried = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { sim, team, patient, heard, since } = knockout({ seed });
      const coins = team.map((c) => c.coins), healing = team.map((c) => c.skills.Healing ?? 0);
      const before = new Map(sim.characters.map((c) => [c, { ...c }]));
      let inBed = false;
      until(sim, () => !isDown(patient) && !sim.clinic.crews.length, () => {
        for (const c of sim.characters) {
          const b = before.get(c)!;
          // Nobody jumps, whether they walk, kneel down or are lifted.
          if (c.care) expect(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z), `${c.name} ${sim.describe(c)}`).toBeLessThan(0.72);
          Object.assign(b, { x: c.x, y: c.y, z: c.z });
        }
        if (sim.clinic.crews[0]?.phase === 'tending') inBed = true;
      });
      expect(sim.time - since).toBeLessThan(BRAWL_TIMING.out[0] - 10);
      if (inBed) carried++;
      expect(heard).toHaveLength(1);
      expect(heard[0]).toMatch(new RegExp(`^Medic\\d and Medic\\d had ${patient.name} back on their feet in \\d+ seconds$`));
      team.forEach((c, i) => {
        expect(c.coins).toBeGreaterThan(coins[i] + 8);
        expect(c.skills.Healing ?? 0).toBeGreaterThanOrEqual(healing[i]);
      });
      allIsWell(sim);
      sim.tick(60);
      expect(patient.activity).toBe('fish');
      expect(team[0].activity).toBe('heal');
    }
    // Beginners have to take nearly everybody along.
    expect(carried).toBeGreaterThan(2);
  });

  it('needs a stretcher less often, and less time, the better its medics are', () => {
    const run = (skill: number) => {
      let seconds = 0;
      const lifted = new Set<Crew>();
      for (let seed = 1; seed <= 10; seed++) {
        const { sim, patient, since } = knockout({ seed, skill });
        until(sim, () => !isDown(patient), () => { for (const o of sim.clinic.crews) if (o.phase === 'loading') lifted.add(o); });
        seconds += sim.time - since;
      }
      return { carried: lifted.size, seconds };
    };
    const beginners = run(0), masters = run(MAX_SKILL);
    expect(masters.carried).toBeLessThan(beginners.carried);
    expect(masters.seconds).toBeLessThan(beginners.seconds * 0.85);
  }, 90_000);

  it('sends a medic who is alone without a stretcher, and nobody when there is none', () => {
    const { sim, patient, heard, since } = knockout({ medics: 1 });
    until(sim, () => !isDown(patient), () => expect(sim.clinic.stretchers).toEqual([]));
    expect(sim.time - since).toBeLessThan(BRAWL_TIMING.out[0]);
    sim.tick(4);
    expect(heard[0]).toMatch(/^Medic0 had/);
    const none = knockout({ medics: 2, command: 'fish' });
    none.sim.tick(BRAWL_TIMING.out[0] - 5);
    expect(none.patient.brawl?.pose).toBe('out-cold');
    expect(none.heard).toEqual([]);
  });

  it('lets a rescue finish before a medic or the patient follows a new order', () => {
    const { sim, team, patient, heard } = knockout();
    reach(sim, 'carrying');
    say(sim, team[0].name, 'train');
    say(sim, patient.name, 'mine');
    expect(team[0].care).not.toBeNull();
    until(sim, () => !sim.clinic.crews.length);
    expect(heard).toHaveLength(1);
    expect([team[0].activity, patient.activity]).toEqual(['train', 'mine']);
    allIsWell(sim);
  });

  it.each(['running', 'looking', 'loading', 'carrying', 'tending'] as const)('puts everybody down safely when an event calls while they are %s', (phase) => {
    const { sim, patient, team } = knockout();
    // A stretcher comes into it as well.
    sim.clinic['mastery'] = () => 0;
    reach(sim, phase);
    sim.schedule.bringForward('beast', sim.time + 1);
    sim.tick(2);
    say(sim, team[1].name, 'defend');
    say(sim, patient.name, 'defend');
    sim.tick(1);
    until(sim, () => sim.games.stage !== 'gathering');
    sim.tick(1);
    expect(sim.clinic.crews.every((o) => o.medics.every((m) => m.c.care === m))).toBe(true);
    for (const c of sim.characters) if (c.game) expect(c.care).toBeNull();
    until(sim, () => sim.games.stage === 'closed' && !sim.clinic.crews.length);
    allIsWell(sim);
  });

  it('lets the arena have a medic, who walks back to the clinic from there afterwards', () => {
    const { sim, team } = knockout();
    reach(sim, 'running');
    sim.schedule.bringForward('arena', sim.time + 1);
    sim.tick(2);
    for (const c of sim.characters) say(sim, c.name, 'arena');
    until(sim, () => !!team[0].arena);
    expect(team[0].care).toBeNull();
    until(sim, () => !team[0].arena);
    sim.tick(60);
    expect(team[0].activity).toBe('heal');
    expect(team[0].lastNode).toBeGreaterThanOrEqual(0);
    allIsWell(sim);
  });

  it('tells the pages where the stretcher is, whoever holds it', () => {
    const { sim, patient } = knockout();
    const feed = new LocalFeed(sim);
    reach(sim, 'running');
    expect(feed.status().stretchers).toMatchObject([{ at: null }]);
    expect(sim.describe(sim.clinic.crews[0].medics[0].c)).toBe(`running to pick up ${patient.name}`);
    reach(sim, 'looking');
    expect(feed.status().stretchers[0].at).toMatchObject({ x: expect.any(Number), yaw: expect.any(Number) });
  });

  it('never keeps anybody for long in a busy town, and stays on open ground', () => {
    const sim = new Sim({ residents: 50, seed: 5 });
    for (let i = 0; i < 40; i++) { say(sim, `P${i}`, 'birth'); say(sim, `P${i}`, i % 3 ? 'work' : 'heal'); }
    const since = new Map<Character, number>();
    let rescues = 0;
    sim.onEvent((e) => { if (e.kind === 'rescue') rescues++; });
    for (let i = 0; i < 2700; i++) {
      sim.tick(1);
      for (const c of sim.characters) {
        if (!c.care) since.delete(c);
        else if (!since.has(c)) since.set(c, sim.time);
        else expect(sim.time - since.get(c)!, sim.describe(c)).toBeLessThan(170);
      }
    }
    expect(rescues).toBeGreaterThan(1);
  });

  it('carries a patient to the nearest clinic, and the medics go back to their own', () => {
    const { sim, team, patient } = knockout();
    sim.clinic['mastery'] = () => 0;
    reach(sim, 'loading');
    // Somebody has moved them over to the beach.
    const { x, z } = CLINICS[3].plot.gate, crew = sim.clinic.crews[0];
    for (const [i, c] of [patient, ...team].entries()) Object.assign(c, { x: x - 6 - i, z: z - 3, y: -0.3, baseX: x - 6 - i, baseZ: z - 3, baseY: -0.3, lastNode: sim['nodeBy'](x - 6, z - 3) });
    crew.stretcher = { x: x - 7, y: -0.3, z: z - 3, yaw: 0 };
    crew.moves = [];
    reach(sim, 'tending');
    expect(nearestClinic(crew.bed!)).toBe(3);
    until(sim, () => !sim.clinic.crews.length);
    allIsWell(sim);
    sim.tick(120);
    for (const c of team) expect(nearestClinic(c)).toBe(0);
  });

  it('has room for a crowd, with the way to the beds left free', () => {
    const sim = new Sim({ residents: 0, seed: 2 });
    for (let i = 0; i < 60; i++) { say(sim, `P${i}`, 'birth'); say(sim, `P${i}`, 'heal'); }
    sim.tick(160);
    const there = sim.characters.filter((c) => c.phase === 'doing' && !c.care && !c.brawl && c.spot?.place === 'clinic');
    expect(there.length).toBeGreaterThan(45);
    // Those who find no room at the first clinic help out at the others.
    expect(new Set(there.map(nearestClinic)).size).toBe(CLINICS.length);
    for (const c of there) {
      const { x, z, w, d } = CLINICS[nearestClinic(c)].plot;
      expect(Math.abs(c.x - x)).toBeLessThan(w / 2 + 0.5);
      expect(Math.abs(c.z - z)).toBeLessThan(d / 2 + 0.5);
      if (nearestClinic(c) === 0 && c.x > x) expect(Math.abs(c.z - z)).toBeGreaterThan(0.9);
    }
  });
});
