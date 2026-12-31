import { describe, expect, it } from 'vitest';
import { MODELS, type ModelId } from '../../../models/catalogue';
import { trackAt } from '../../run/track';
import { groundHeight } from '../../sim/land';
import { RAIL } from '../../sim/rail';
import { Sim } from '../../sim/sim';
import { trainNear } from '../../sim/transit';
import { makeWorld } from '../../sim/world';
import { bendAt, DECK, deckAt, FROM, inHeap, HEAP, LINK, rackAt, RIDE, SWIM, TAIL, TAIL_AT, tailAt, WHALE } from './course';
import { GO, type Triathlon } from './triathlon';

/** Everybody types !triathlon, and it begins. */
function triathlon(players: number, seed: number) {
  const sim = new Sim({ seed, residents: 20 });
  const say = (command: 'birth' | 'triathlon') => { for (let i = 0; i < players; i++) sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command }); };
  say('birth');
  sim.schedule.bringForward('triathlon', sim.time + 1);
  sim.tick(2);
  say('triathlon');
  while (sim.games.stage !== 'playing') sim.tick(0.5);
  return { sim, game: sim.games.game as Triathlon, began: sim.time };
}

describe('the course of the triathlon', () => {
  it('has a bike for everybody, each in a place of its own on the deck', () => {
    const racks = Array.from({ length: 896 }, (_, i) => rackAt(i));
    for (const { x, z, aisle } of racks) { expect(deckAt(x, z)).toBe(DECK.y); expect(Math.abs(x - aisle)).toBeLessThan(3); }
    expect(new Set(racks.map(({ x, z }) => `${x.toFixed(2)} ${z.toFixed(2)}`)).size).toBe(racks.length);
  });

  it('goes round the whale, and not through it', () => {
    let turned = 0, before: number | null = null;
    for (let s = 0; s <= SWIM.length; s += 1) {
      const { x, z } = SWIM.at(s), a = Math.atan2(x - WHALE.x, z - WHALE.z);
      if (before !== null) turned += Math.atan2(Math.sin(a - before), Math.cos(a - before));
      before = a;
      expect(groundHeight(x, z), `${s} m`).toBeLessThan(0);
    }
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI);
    const under = SWIM.at(TAIL_AT);
    expect(Math.hypot(under.x - TAIL.x, under.z - TAIL.z)).toBeLessThan(TAIL.r);
  });

  it('brings the tail down on the beat, however the clock runs', () => {
    expect(tailAt(TAIL.every * 5 - 0.01).blow).toBe(4);
    expect(tailAt(TAIL.every * 5 + 0.01).blow).toBe(5);
    expect(tailAt(TAIL.every * 5 + 0.01).up).toBeLessThan(0.1);
  });

  it('has nothing in the way of the bikes and the runners, and no rails either', () => {
    // Wheat only tickles.
    const { placements } = makeWorld(), wanted = new Set<string>(['kicker', 'bike_arch', 'penny_farthing', 'bay_deck', 'wheat']);
    for (const [name, curve, half] of [['ride', RIDE, 1.7], ['link', LINK, 0.8]] as const) {
      for (const p of placements) {
        if (wanted.has(p.model)) continue;
        const near = curve.nearest(p.x, p.z, 8), { w, d } = MODELS[p.model as ModelId];
        // The crown of a tree is over everybody's heads.
        const thick = p.model.startsWith('tree_') ? 0.8 : Math.min(w, d);
        if (near) expect(near.d - (thick / 2) * p.scale, `${p.model} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} on the ${name}`).toBeGreaterThan(half);
      }
    }
    for (let s = 0; s < RIDE.length; s += 2) { const { x, z } = RIDE.at(s); expect(RAIL.nearest(x, z, 4), `${s} m`).toBeNull(); expect(bendAt(s)).toBeLessThan(1.9); }
  });

  it('piles up any number of bikes without leaving the yard', () => {
    for (let i = 0; i < 1000; i += 7) { const b = inHeap(i); expect(Math.hypot(b.x - HEAP.x, b.z - HEAP.z)).toBeLessThanOrEqual(HEAP.r); expect(b.y).toBeLessThanOrEqual(HEAP.h); }
  });
});

describe('the triathlon', () => {
  it.each([[4, 1], [60, 2], [400, 4]])('with %i players goes from the water to the stadium, and everybody is ranked and gets home', (players, seed) => {
    const { sim, game, began } = triathlon(players, seed), everybody = game.racers.length;
    expect(everybody).toBeGreaterThanOrEqual(14);
    const kinds = new Set<string>(), poses = new Map<number, string[]>();
    const safe = () => {
      for (const c of sim.characters) {
        if (!c.game || c.ride || !trackAt(c.x, c.z, 4)) continue;
        const rail = RAIL.nearest(c.x, c.z, 1.5);
        if (rail && trainNear(rail.s, 0, sim.time, 0)) throw new Error(`${c.name} was hit by a train at ${sim.time - began}, ${c.game.doing}`);
      }
    };
    while (!game.result) {
      sim.tick(0.1);
      safe();
      for (const { kind, subjects } of game.spots) { kinds.add(kind); expect(subjects.length).toBeGreaterThan(0); }
      for (const { c, p } of game.racers) {
        const seen = poses.get(c.id) ?? poses.set(c.id, []).get(c.id)!, leg = p.pose === 'crawl' ? 'swim' : p.pose === 'pedal' ? 'bike' : trackAt(c.x, c.z) && p.pose === 'run' && !p.bike?.how.startsWith('r') ? 'run' : null;
        if (leg && seen.at(-1) !== leg) seen.push(leg);
      }
      expect(sim.time - began).toBeLessThan(290);
    }
    expect(sim.time - began).toBeGreaterThan(GO + 130);
    const { places } = game.result, [winner] = places[0];
    expect(places).toHaveLength(everybody);
    expect(new Set(places.flat()).size).toBe(everybody);
    expect(poses.get(winner.id)!.filter((leg, i, all) => all.indexOf(leg) === i)).toEqual(['swim', 'bike', 'run']);
    expect(game.leadChanges).toBeGreaterThan(0);
    for (const kind of ['swim', 'racks', 'ride', 'jump', 'heap', 'run', 'sprint', 'line']) expect(kinds, kind).toContain(kind);
    expect(Math.max(...game.racers.map((r) => r.far))).toBeGreaterThanOrEqual(FROM.finish);
    // Bikes that were left behind don't follow anybody home, and nobody is left in the water.
    for (let i = 0; i < 1000; i++) { sim.tick(0.1); if (i < 300) safe(); }
    expect(sim.characters.filter((c) => c.game)).toEqual([]);
    expect(sim.characters.filter((c) => c.z > DECK.z1 && c.x < DECK.x1 && c.x > DECK.x0 && !c.spot).map((c) => c.name)).toEqual([]);
  }, 60_000);
});
