import { describe, expect, it } from 'vitest';
import { HULLS } from '../../models/ships/hulls';
import { MODELS } from '../../models/catalogue';
import { BIOME_IDS, type Field } from '../../shared';
import { airshipAt, MOORED, OVER_SQUARE } from '../arena/airship';
import { groundsAt } from '../arena/venues';
import { FLIGHTS } from '../camera/aerials';
import { BERTHS, courseOf, type Leg } from '../sea/charts';
import type { Character } from '../sim/character';
import { groundHeight } from '../sim/land';
import { Lanes } from '../sim/lanes';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { Ground } from '../brawl/ground';
import { Traffic } from '../view/traffic';
import { inWilds } from '../wilds/land';
import { rayAt, rayPlace, roundOn } from '../wilds/rays';
import { BRIDGE_PARTS } from './pieces';
import { alongBridge, BRIDGE_LIST, bridgeAt, BRIDGES, CROWN, deckAt, onBridge, PIER, piersOf, ropeAt, throughArch, TOWER } from './plan';

const { gladiator, wobbly } = BRIDGES;
const world = makeWorld();

describe('the bridges', () => {
  it('begin and end on dry land, level with it', () => {
    for (const b of BRIDGE_LIST) for (const s of [0, b.length]) for (const back of [0, 3, 6]) for (const side of [-1.5, 0, 1.5]) {
      const p = onBridge(b, s ? s + back : -back, side);
      expect(Math.abs(groundHeight(p.x, p.z) - b.deck(s)), `${b.id} at ${s}`).toBeLessThan(0.3);
    }
  });
  it('leave no holes or steps in the land behind them', () => {
    for (const b of BRIDGE_LIST) for (const end of [0, 1]) for (let back = 0; back < 30; back++) for (let side = -24; side <= 24; side++) {
      const at = (d: number, k: number) => { const p = onBridge(b, end ? b.length + d : -d, k); return groundHeight(p.x, p.z); };
      expect(Math.abs(at(back + 1, side) - at(back, side)), `${b.id}, end ${end}, ${back} back, ${side} aside`).toBeLessThan(2.5);
      expect(Math.abs(at(back, side + 1) - at(back, side)), `${b.id}, end ${end}, ${back} back, ${side} aside`).toBeLessThan(2.5);
    }
  });
  it('have no ground on their decks, and water below the middle', () => {
    for (const b of BRIDGE_LIST) for (let s = 1; s < b.length - 1; s += 2) for (const side of [-b.half, 0, b.half]) {
      const p = onBridge(b, s, side), ground = groundHeight(p.x, p.z);
      expect(ground, `${b.id} at ${s}`).toBeLessThan(p.y);
      if (Math.abs(s - b.length / 2) < b.length * 0.15) expect(ground).toBeLessThan(-1);
    }
  });
  it('are never too steep, nor under water', () => {
    for (const b of BRIDGE_LIST) for (let s = 1; s < b.length; s++) {
      expect(Math.abs(b.deck(s) - b.deck(s - 1)), `${b.id} at ${s}`).toBeLessThan(0.25);
      expect(b.deck(s)).toBeGreaterThan(-0.1);
    }
    for (let s = TOWER.at; s < wobbly.length - TOWER.at; s++) expect(ropeAt(wobbly, s) - wobbly.deck(s)).toBeGreaterThan(1.2);
  });
  it('know the way there and back', () => {
    for (const b of BRIDGE_LIST) {
      const p = onBridge(b, 40, 1.2), back = alongBridge(b, p.x, p.z);
      expect(back.s).toBeCloseTo(40);
      expect(back.side).toBeCloseTo(1.2);
      expect(bridgeAt(p.x, p.z)?.bridge).toBe(b);
      expect(deckAt(p.x, p.z)).toBeCloseTo(b.deck(40));
      expect(world.placements.filter((m) => m.model.startsWith(b.id)).length).toBe(b.pieces + 2);
    }
    expect(BRIDGE_PARTS.every((m) => m.model in MODELS)).toBe(true);
  });
  it('have nothing else standing on them', () => {
    const own = new Set(BRIDGE_PARTS);
    for (const p of world.placements) if (!own.has(p)) expect(bridgeAt(p.x, p.z, 1.2), p.model).toBeNull();
  });
});

describe('the ways over them', () => {
  const lanes = new Lanes(world.nodes, new Ground(world)), square = world.spots.square[0].node;
  const passes = (path: number[], id: string) => path.some((n) => { const p = world.nodes[n], on = bridgeAt(p.x, p.z); return on?.bridge.id === id && Math.abs(on.s - on.bridge.length / 2) < 10; });

  it('lead from the square to the Colosseum on foot', () => {
    const path = lanes.path([{ node: square, cost: 0 }], world.spots.colosseum[0].node);
    expect(passes(path, 'gladiator')).toBe(true);
    for (let i = 1; i < path.length; i++) expect(world.nodes[path[i - 1]].links.some((l) => l.to === path[i] && !l.rail)).toBe(true);
  });
  it('lead from the mainland to every glade in the Wilds, without a ray', () => {
    const [near] = world.overWobbly;
    for (const place of BIOME_IDS) for (const s of world.spots[place].filter((_, i) => i % 40 === 0)) {
      if (!inWilds(s.x, s.z)) continue;
      const path = lanes.path([{ node: near, cost: 0 }], s.node);
      expect(passes(path, 'wobbly'), place).toBe(true);
      for (let i = 1; i < path.length; i++) expect(world.nodes[path[i - 1]].links.some((l) => l.to === path[i] && !l.rail)).toBe(true);
    }
  });
  it('keep everybody between the railings, at the height of the deck', () => {
    for (const b of BRIDGE_LIST) {
      const on = world.nodes.filter((n) => bridgeAt(n.x, n.z)?.bridge === b);
      expect(on.length).toBeGreaterThan(b.length / 6);
      for (const n of on) expect(n.y).toBeCloseTo(deckAt(n.x, n.z)!, 1);
    }
    for (const s of world.spots.gladiator) {
      const { side } = alongBridge(gladiator, s.x, s.z);
      expect(Math.abs(side)).toBeLessThan(gladiator.half + 0.7 + PIER.balcony - 0.6);
    }
    for (const s of world.spots.colosseum) expect(groundsAt(s.x, s.z)!.isClear(s.x, s.z, 0.3)).toBe(true);
  });
  it('let nobody cut the corner through the stone where they turn onto them', () => {
    const lanes = new Lanes(world.nodes, new Ground(world)), stone = world.nodes.filter((n) => bridgeAt(n.x, n.z, 0.1)?.bridge === gladiator), [first, next] = stone;
    // On the level in front of it, the last corner has to be behind them.
    const before = first.links.map((l) => l.to).filter((n) => n !== next.id);
    expect(before).toHaveLength(1);
    const foot = world.nodes[before[0]], { s, side } = alongBridge(gladiator, foot.x, foot.z);
    expect(lanes.path([{ node: foot.id, cost: 0 }], next.id)).toEqual([foot.id, first.id, next.id]);
    expect(Math.abs(side)).toBeLessThan(0.1);
    expect(s).toBeLessThan(-2);
    expect(Math.abs(foot.y - gladiator.deck(0))).toBeLessThan(0.05);
  });
});

describe('what goes past them', () => {
  /** How far a point is from the nearest pier of the stone bridge, with its width taken off. */
  const toPier = (x: number, z: number) => Math.min(...piersOf(gladiator).map((at) => {
    const { s, side } = alongBridge(gladiator, x, z), ds = Math.max(0, Math.abs(s - at) - PIER.half), dw = Math.max(0, Math.abs(side) - gladiator.half - PIER.balcony - 0.7);
    return Math.hypot(ds, dw);
  }));

  it('sails through the arches', () => {
    const moves: { model: string; x: number; y: number; z: number; yaw: number }[] = [];
    const field = { add: (model: string, p: { x: number; y: number; z: number; yaw: number }) => moves.push({ model, ...p }) - 1, move: (h: number, p: { x: number; y: number; z: number; yaw: number }) => { moves[h] = { ...moves[h], ...p }; }, remove() {} } as unknown as Field;
    const traffic = new Traffic(field);
    let under = 0;
    for (let time = 0; time < 400; time += 0.5) {
      traffic.update(0, time, [], [], null);
      for (const b of moves) {
        const size = b.model === 'ferry' || b.model === 'fishing_boat' || b.model === 'rowboat' ? MODELS[b.model] : null;
        if (!size || b.y < -20) continue;
        for (const along of [-0.5, 0, 0.5]) for (const across of [-0.5, 0.5]) {
          const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw), x = b.x + sin * along * size.d + cos * across * size.w, z = b.z + cos * along * size.d - sin * across * size.w;
          expect(toPier(x, z), `${b.model} at ${time}`).toBeGreaterThan(0.8);
          const on = bridgeAt(x, z, 1);
          if (!on) continue;
          under++;
          expect(b.y + size.h).toBeLessThan(on.bridge.deck(on.s) - CROWN);
        }
      }
    }
    expect(under).toBeGreaterThan(10);
    expect(Math.abs(throughArch(152) - 152)).toBeLessThan(gladiator.length / gladiator.pieces / 2 + 0.1);
  });
  it('is no ship with masts', () => {
    for (const type of ['tub', 'sloop', 'brig', 'galleon'] as const) for (let b = 0; b < BERTHS; b++) for (const leg of ['slide', 'maiden', 'leave-home', 'sail-out', 'sail-home', 'beyond', 'homeward'] as Leg[])
      for (const p of courseOf(leg, type, b).points) for (const k of [-0.5, 0, 0.5]) expect(bridgeAt(p.x + Math.sin(p.yaw) * k * HULLS[type].length, p.z + Math.cos(p.yaw) * k * HULLS[type].length, 8), `${type} ${leg}`).toBeNull();
  });
  it('flies high above them, or well to the side', () => {
    for (const line of ['rays', 'laugh'] as const) for (let t = 0; t < roundOn(line); t += 0.5) {
      const p = rayPlace(rayAt(t, 0, line).s, line);
      const on = bridgeAt(p.x, p.z, MODELS.sky_ray.w / 2 + 3);
      if (on) expect(p.y - on.bridge.deck(on.s)).toBeGreaterThan(TOWER.high + 12);
    }
    for (let t = 0; t <= 20; t++) {
      const p = airshipAt({ from: OVER_SQUARE, to: MOORED, at: 0, until: 20 }, t);
      expect(bridgeAt(p.x, p.z, 10), `airship at ${t}`).toBeNull();
    }
  });
  it('leaves room for the cameras', () => {
    for (const f of FLIGHTS.filter((f) => f.kind.endsWith('-bridge'))) for (const e of f.eye) expect(e.y - groundHeight(e.x, e.z), f.kind).toBeGreaterThan(6);
  });
});

describe('the people of the town', () => {
  const run = (minutes: number, each: (sim: Sim) => void) => {
    const sim = new Sim({ seed: 5, residents: 120 });
    for (let t = 0; t < minutes * 60; t += 0.2) { sim.tick(0.2); each(sim); }
    return sim;
  };
  it('walk over both bridges and stand on the balconies', () => {
    const crossed = { gladiator: new Set<number>(), wobbly: new Set<number>() }, seen = new Set<string>();
    let last = 0;
    run(25, (sim) => {
      if (sim.time - last < 1) return;
      last = sim.time;
      for (const c of sim.characters as Character[]) {
        if (c.phase === 'doing' && c.spot) seen.add(c.spot.place);
        const on = !c.arena && !c.game && !c.voyage && !c.ride && bridgeAt(c.x, c.z);
        if (!on || Math.abs(on.s - on.bridge.length / 2) > on.bridge.length * 0.4) continue;
        crossed[on.bridge.id].add(c.id);
        if (c.phase === 'going') expect(Math.abs(c.y - on.bridge.deck(on.s)), `${c.name} on ${on.bridge.id}`).toBeLessThan(0.35);
      }
    });
    expect(crossed.gladiator.size).toBeGreaterThan(4);
    expect(crossed.wobbly.size).toBeGreaterThan(0);
    expect([...seen]).toEqual(expect.arrayContaining(['gladiator', 'colosseum']));
  }, 60_000);
});
