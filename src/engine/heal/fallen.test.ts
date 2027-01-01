import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CommandName } from '../../shared';
import { onRoad } from '../brawl/ground';
import { backToLife } from '../camera/rigs';
import { LocalFeed, type Person } from '../feed';
import type { Player } from '../games/game';
import type { Character } from '../sim/character';
import { Sim, type Moment } from '../sim/sim';
import { CLINICS, nearestClinic } from './clinics';
import { FADE, goneAt } from './fallen';

/** An event that is under way, with so many players in it. */
function start(id: 'melee' | 'paintball' | 'bulls' | 'pull', players: number, { seed = 1, residents = 16 } = {}) {
  const sim = new Sim({ seed, residents });
  const say = (name: string, command: CommandName) => sim.hear({ userId: `id-${name}`, name, color: null, command })!;
  for (let i = 0; i < players; i++) say(`V${i}`, 'birth');
  sim.schedule.bringForward(id, sim.time + 1);
  sim.tick(2);
  for (let i = 0; i < players; i++) say(`V${i}`, id);
  while (sim.arena.phase !== 'fight' && sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, say, feed: new LocalFeed(sim) };
}
/** How far somebody is from the middle of the clinic they come back at. */
const fromMiddle = (c: Character) => { const { middle } = CLINICS[c.fallen!.clinic]; return Math.hypot(c.x - middle.x, c.z - middle.z); };
const isOn = (sim: Sim) => sim.arena.phase !== 'closed' || sim.games.stage !== 'closed';
const host = (sim: Sim) => (sim.games as unknown as { lent: { die(p: Player, lies?: number): void } }).lent;

describe('dying in an event', () => {
  it('takes everybody who is beaten out of the battle and back to the clinic when it is over', () => {
    const { sim, feed } = start('melee', 20);
    const seen = new Map<number, { faded: number; at: Person | null }>(), moments: Moment[] = [];
    while (isOn(sim)) {
      sim.tick(0.1);
      feed.sync();
      moments.push(...sim.takeMoments());
      if (!isOn(sim)) break;
      for (const p of feed.people) {
        const stage = sim.characters[p.id].arena?.stage;
        expect(p.fade?.back ?? false).toBe(false);
        // Nobody goes home before the end.
        expect(sim.characters[p.id].fallen).toBeNull();
        if (stage !== 'down' && stage !== 'gone') continue;
        const was = seen.get(p.id) ?? { faded: 0, at: null };
        if (p.visible) {
          expect(p.fade).not.toBeNull();
          was.faded = Math.max(was.faded, goneAt(p.fade!, sim.time));
          expect(p.inEvent).toBe(true);
        } else expect(p.inEvent).toBe(false);
        // They stay where they fell.
        if (was.at) expect(Math.hypot(p.x - was.at.x, p.z - was.at.z)).toBeLessThan(0.5);
        else was.at = { ...p };
        seen.set(p.id, was);
      }
    }
    const beaten = sim.arena.entered - 1;
    expect(seen.size).toBe(beaten);
    expect(sim.afterlife.left).toBe(beaten);
    expect([...seen.values()].filter((s) => s.faded > 0.9).length).toBe(beaten);
    const back = new Set<number>();
    for (let i = 0; i < 200 && sim.afterlife.left; i++) {
      sim.tick(0.1);
      feed.sync();
      moments.push(...sim.takeMoments());
      for (const p of feed.people) if (p.fade?.back) {
        back.add(p.id);
        const { clinic } = sim.characters[p.id].fallen!;
        expect(fromMiddle(sim.characters[p.id])).toBeLessThan(CLINICS[clinic].reach + 1);
        expect(p.place).toBe(CLINICS[clinic].name);
      }
    }
    expect(back.size).toBe(beaten);
    expect(moments.filter((m) => m.kind === 'revive')).toHaveLength(1);
    // Silver and bronze hold up their prizes there, one after another.
    const prizes = moments.filter((m) => m.medal).map((m) => m.subjects[0]);
    sim.tick(30);
    prizes.push(...sim.takeMoments().filter((m) => m.medal).map((m) => m.subjects[0]));
    expect(new Set(prizes).size).toBe(prizes.length);
    expect(prizes.length).toBeGreaterThanOrEqual(2);
    expect(sim.characters.every((c) => !c.fallen && !c.arena)).toBe(true);
  });

  it('has room at the clinics for a thousand people at once', () => {
    const { sim } = start('pull', 1000);
    const players = sim.characters.filter((c) => c.game);
    expect(players.length).toBeGreaterThan(990);
    for (const c of players) host(sim).die(c.game!);
    sim.tick(FADE.lies + FADE.takes + 0.2);
    expect(players.every((c) => c.game!.task === 'dead' && !c.game!.visible)).toBe(true);
    sim.callOff();
    while (isOn(sim)) sim.tick(0.1);
    expect(sim.afterlife.left).toBe(players.length);
    const from = sim.time, new_ = new Set<Character>();
    const at = CLINICS.map(() => 0);
    let tight = 0, most = 0;
    while (sim.afterlife.left && sim.time - from < 60) {
      sim.tick(0.1);
      const here = sim.characters.filter((c) => c.fallen?.visible);
      CLINICS.forEach((_, i) => { most = Math.max(most, here.filter((c) => c.fallen!.clinic === i).length); });
      for (const c of here) {
        if (new_.has(c)) continue;
        new_.add(c);
        at[c.fallen!.clinic]++;
        expect(nearestClinic(c)).toBe(c.fallen!.clinic);
        expect(onRoad(c.x, c.z), `${c.x} ${c.z}`).toBe(false);
        expect(sim.brawls.ground.at(c.x, c.z)).not.toBeNull();
        if (here.some((o) => o !== c && Math.hypot(o.x - c.x, o.z - c.z) < 0.65)) tight++;
      }
    }
    expect(new_.size).toBe(players.length);
    expect(tight).toBeLessThan(5);
    // They are spread out: the others take twice as many as the one among the houses, and it never gets crowded anywhere.
    at.forEach((n, i) => expect(n, CLINICS[i].name).toBeLessThanOrEqual(Math.ceil(players.length * (CLINICS[i].court ? 2 : 1) / 7 * 1.25)));
    expect(Math.min(...at)).toBeGreaterThan(40);
    expect(most).toBeLessThan(60);
    expect(sim.time - from).toBeLessThan(40);
    sim.tick(1);
    expect(sim.characters.every((c) => c.game === null && c.fallen === null)).toBe(true);
  });

  it('lets the next event have somebody who is only just coming back', () => {
    const { sim, say } = start('paintball', 30);
    while (isOn(sim)) sim.tick(0.1);
    sim.tick(1.6);
    const back = sim.characters.filter((c) => c.fallen);
    expect(back.length).toBeGreaterThan(5);
    // Whatever they are told to do meanwhile waits until they are on their feet.
    say(back.find((c) => c.userId)!.name, 'fish');
    sim.schedule.bringForward('bulls', sim.time + 0.1);
    sim.tick(0.3);
    for (const c of back) if (c.userId) say(c.name, 'bulls');
    while (sim.games.stage !== 'playing') sim.tick(0.5);
    for (const c of back) if (c.userId) {
      expect(c.game, c.name).not.toBeNull();
      expect(c.fallen).toBeNull();
    }
    expect(sim.afterlife.left).toBe(0);
  });

  it('brings everybody back at the clinic nearest to their home, as long as there is room', () => {
    const { sim } = start('pull', 120), players = sim.characters.filter((c) => c.game);
    for (const c of players) host(sim).die(c.game!);
    sim.callOff();
    while (isOn(sim)) sim.tick(0.1);
    const near = players.filter((c) => {
      const home = sim.world.nodes[c.home], d = CLINICS.map(({ middle }) => Math.hypot(middle.x - home.x, middle.z - home.z));
      return d[c.fallen!.clinic] === Math.min(...d);
    });
    expect(near.length).toBeGreaterThan(players.length * 0.5);
    for (const [i, { name }] of CLINICS.entries()) expect(players.filter((c) => c.fallen!.clinic === i).length, name).toBeGreaterThan(5);
  });

  it('shows every clinic with nothing in the way', () => {
    const { blockers } = new Sim({ residents: 0 }).world;
    const inside = (p: { x: number; y: number; z: number }) => blockers.some((b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y < b.h && p.y > (b.from ?? -Infinity));
    CLINICS.forEach(({ name, middle, plot }, i) => {
      const { from, to } = backToLife(i), head = new Vector3(middle.x, plot.y + 1.5, middle.z);
      for (let k = 0; k <= 1; k += 0.1) {
        const eye = from.eye.clone().lerp(to.eye, k);
        for (let u = 0; u <= 1; u += 0.02) expect(inside(eye.clone().lerp(head, u)), `${name}, ${k.toFixed(1)} and ${u.toFixed(2)}`).toBe(false);
      }
    });
  });

  it('leaves the ones alone who got away from the bulls', () => {
    const { sim } = start('bulls', 60);
    const dead = new Set<Character>();
    while (isOn(sim)) {
      for (const c of sim.characters) if (c.game?.task === 'dead') dead.add(c);
      sim.tick(0.1);
    }
    expect(dead.size).toBeGreaterThan(5);
    expect(dead.size).toBeLessThan(55);
    expect(sim.afterlife.left).toBe(dead.size);
  });
});
