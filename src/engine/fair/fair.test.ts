import { describe, expect, it } from 'vitest';
import { BERTHS, courseOf, type Leg } from '../sea/charts';
import { sheet } from '../sim/atlas';
import { isAboard, type Character } from '../sim/character';
import { Sim } from '../sim/sim';
import { makeWorld } from '../sim/world';
import { CAR_GAP, CARS, LAP_TIME, MARKS, rolled, trackAt, TRACK_LENGTH } from './coaster';
import { carFrame, DECK, inFrame, platformOf, RIDE_IDS, RIDES, seatAt, serpentAt, turned, visitOf } from './rides';

const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const say = (sim: Sim, name: string, command: 'birth' | 'ride' | 'fish' | 'home') => sim.hear({ userId: name, name, color: null, command })!;
const run = (sim: Sim, seconds: number, each: () => void = () => {}) => { for (let t = 0; t < seconds; t += 0.1) { sim.tick(0.1); each(); } };
/** Straight to the gate, so that nobody has to watch them walk. */
const GATE = sheet('pier').at(240, 0, 54.5);
function atTheGate(sim: Sim, c: Character) {
  const node = sim.world.nodes.reduce((best, n) => (Math.hypot(n.x - GATE.x, n.z - GATE.z) < Math.hypot(best.x - GATE.x, best.z - GATE.z) ? n : best));
  Object.assign(c, { x: node.x, y: node.y, z: node.z, baseX: node.x, baseY: node.y, baseZ: node.z, offX: 0, offZ: 0, lastNode: node.id, route: [], inside: false });
}
/** Somebody in line, whatever ride they picked. */
function rider(sim: Sim, name: string) {
  const c = say(sim, name, 'birth');
  atTheGate(sim, c);
  say(sim, name, 'ride');
  return c;
}

describe('the Sea Serpent', () => {
  it('has a track without corners that never comes too close to itself', () => {
    for (let s = 0; s < TRACK_LENGTH; s += 0.5) {
      const a = trackAt(s), b = trackAt(s + 0.5);
      expect(a.ahead.x * b.ahead.x + a.ahead.y * b.ahead.y + a.ahead.z * b.ahead.z, `at ${s}`).toBeGreaterThan(Math.cos(0.5 / 4.5));
      expect(a.up.x * b.up.x + a.up.y * b.up.y + a.up.z * b.up.z, `at ${s}`).toBeGreaterThan(0.98);
      expect(a.at.y).toBeGreaterThan(0.2);
      for (let o = s + 12; o < Math.min(TRACK_LENGTH, s + TRACK_LENGTH - 12); o += 1) expect(far(a.at, trackAt(o).at), `${s} and ${o}`).toBeGreaterThan(2.9);
    }
  });

  it('goes over the top, upside down, and gently back into the station', () => {
    expect(trackAt(MARKS.crest).at.y).toBeGreaterThan(23);
    expect(trackAt(MARKS.loop).up.y).toBeLessThan(-0.95);
    expect(rolled(LAP_TIME - 0.05).v).toBeLessThan(1);
    for (let t = 0.1; t < LAP_TIME - 0.6; t += 0.1) expect(rolled(t).v, `after ${t} s`).toBeGreaterThan(0.1);
  });

  it('never has two trains near each other', () => {
    const length = CARS * CAR_GAP + 4;
    for (let t = 0; t < 120; t += 0.1) {
      const [a, b] = [0, 1].map((i) => serpentAt(t, i).s), apart = Math.abs(a - b);
      expect(Math.min(apart, TRACK_LENGTH - apart), `at ${t} s`).toBeGreaterThan(length);
    }
  });
});

describe('the rides', () => {
  it('turns things the way the pictures do', () => {
    // The same three turns as in the shaders, one after another.
    const y = (a: number, [x, h, z]: number[]) => [x * Math.cos(a) + z * Math.sin(a), h, z * Math.cos(a) - x * Math.sin(a)];
    const x = (a: number, [l, h, z]: number[]) => [l, h * Math.cos(a) - z * Math.sin(a), h * Math.sin(a) + z * Math.cos(a)];
    for (let s = 0; s < TRACK_LENGTH; s += 1.7) {
      const f = trackAt(s), { yaw, tilt, tips } = turned(f), turn = (v: number[]) => y(yaw + tips, x(tilt, y(-tips, v)));
      const [ahead, up] = [turn([0, 0, 1]), turn([0, 1, 0])];
      expect(far({ x: ahead[0], y: ahead[1], z: ahead[2] }, f.ahead), `ahead at ${s}`).toBeLessThan(0.01);
      expect(far({ x: up[0], y: up[1], z: up[2] }, f.up), `up at ${s}`).toBeLessThan(0.01);
      const left = turn([1, 0, 0]), l = inFrame({ ...f, at: { x: 0, y: 0, z: 0 } }, 1, 0, 0);
      expect(far({ x: left[0], y: left[1], z: left[2] }, l), `left at ${s}`).toBeLessThan(0.01);
    }
  });

  it('moves every seat smoothly, and brings it to where people wait for it', () => {
    for (const ride of RIDE_IDS) {
      const { units, seats, every, stays, boards } = RIDES[ride];
      for (let seat = 0; seat < units * seats; seat += 3) {
        let was = seatAt({ ride, seat }, 0);
        for (let t = 0.1; t < every + 0.2; t += 0.1) {
          const at = seatAt({ ride, seat }, t);
          expect(far(at, was), `${ride} ${seat} at ${t}`).toBeLessThan(2.4);
          was = at;
        }
        const unit = Math.floor(seat / seats), { began } = visitOf(ride, unit, 500), { on, off } = platformOf({ ride, seat });
        for (const when of [boards + 0.5, stays - 1]) expect(far(seatAt({ ride, seat }, began + when), on), `${ride} ${seat}`).toBeLessThan(ride === 'coaster' ? 4.4 : 4.1);
        for (const p of [on, off]) expect(p.x > DECK.x0 && p.x < DECK.x1 && p.z > DECK.z0 && p.z < DECK.z1 + 1).toBe(true);
      }
    }
  });

  it('is out of the way of the ships', () => {
    const track = Array.from({ length: Math.ceil(TRACK_LENGTH) }, (_, s) => trackAt(s).at);
    for (const leg of ['slide', 'maiden', 'leave-home', 'sail-out', 'leave-far', 'sail-home'] as Leg[]) for (let berth = 0; berth < BERTHS; berth++) {
      for (const { x, z } of courseOf(leg, 'galleon', berth).points) for (const p of track) if (Math.abs(p.x - x) < 12) expect(Math.hypot(p.x - x, p.z - z), `${leg} ${berth} at ${x}, ${z}`).toBeGreaterThan(10);
    }
  });
});

describe('Whirligig Pier', () => {
  it('can be walked to, with room for a crowd in every line', () => {
    const { nodes, extra, spots } = makeWorld(), seen = new Set([0]), next = [0];
    while (next.length) for (const l of nodes[next.pop()!].links) if (!seen.has(l.to)) { seen.add(l.to); next.push(l.to); }
    for (const ride of RIDE_IDS) {
      const line = extra[`${ride} line`];
      expect(line.length, ride).toBeGreaterThanOrEqual(45);
      for (const s of line) {
        expect(seen.has(s.node) && s.ride === ride && s.y === DECK.y).toBe(true);
        expect(s.x > DECK.x0 + 0.5 && s.x < DECK.x1 - 0.5 && s.z > DECK.z0 + 0.5 && s.z < DECK.z1 - 0.5, `${s.x}, ${s.z}`).toBe(true);
      }
      line.forEach((a, i) => line.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.6)));
    }
    expect(spots.park.length).toBeGreaterThan(40);
    expect(Object.values(extra).flat().length + spots.park.length).toBeGreaterThan(200);
  });

  it('takes people for a ride and then back to what they were doing', () => {
    const sim = new Sim({ seed: 5, residents: 0 });
    const crowd = Array.from({ length: 12 }, (_, i) => say(sim, `r${i}`, 'birth'));
    crowd.forEach((c, i) => { say(sim, `r${i}`, 'fish'); atTheGate(sim, c); say(sim, `r${i}`, 'ride'); });
    const rode = new Set<number>(), stages = new Set<string>();
    const was = crowd.map(({ x, y, z }) => ({ x, y, z }));
    run(sim, 260, () => crowd.forEach((c, i) => {
      if (c.fun) stages.add(c.fun.stage);
      if (c.fun?.stage === 'riding') rode.add(i);
      // Nobody ever jumps from one place to another. Afterwards some go home by train.
      expect(far(c, was[i]), `${c.name} ${c.fun?.stage}`).toBeLessThan(c.fun ? 2.6 : 3.2);
      was[i] = { x: c.x, y: c.y, z: c.z };
    }));
    expect(rode.size).toBe(12);
    expect(stages).toEqual(new Set(['line', 'called', 'ready', 'on', 'riding', 'off', 'leaving']));
    for (const c of crowd) { expect(c.fun).toBeNull(); expect(c.activity).toBe('fish'); expect(c.ordered).toBe(true); expect(c.xp).toBeGreaterThan(0); }
  });

  it('never gives a seat to two people', () => {
    const sim = new Sim({ seed: 8, residents: 0 });
    const crowd = Array.from({ length: 150 }, (_, i) => rider(sim, `p${i}`));
    const rode = new Set<Character>();
    let most = 0;
    run(sim, 300, () => {
      const riding = crowd.filter((c) => c.fun?.stage === 'riding'), seats = riding.map((c) => `${c.fun!.ride}${c.fun!.seat}`);
      expect(new Set(seats).size).toBe(seats.length);
      for (const c of riding) rode.add(c);
      most = Math.max(most, seats.length);
    });
    expect(most).toBeGreaterThan(40);
    expect(rode.size).toBe(150);
  });

  it('lets orders wait until the ride is over', () => {
    const sim = new Sim({ seed: 3, residents: 0 }), c = rider(sim, 'Ann');
    for (let t = 0; t < 200 && c.fun?.stage !== 'riding'; t += 0.1) sim.tick(0.1);
    say(sim, 'Ann', 'fish');
    expect(isAboard(c)).toBe(true);
    run(sim, 1);
    expect(isAboard(c)).toBe(true);
    run(sim, 95);
    expect(c.fun).toBeNull();
    expect(c.activity).toBe('fish');
    expect(c.route.length).toBeGreaterThan(0);
  });

  it('lets go of people in line at once', () => {
    const sim = new Sim({ seed: 4, residents: 0 }), c = rider(sim, 'Ben');
    for (let t = 0; t < 60 && c.fun?.stage !== 'line'; t += 0.1) sim.tick(0.1);
    say(sim, 'Ben', 'fish');
    expect(c.fun).toBeNull();
    run(sim, 3);
    expect(c.moving).toBe(true);
  });

  it('sets riders down when an event needs them', () => {
    const sim = new Sim({ seed: 3, residents: 0 }), c = rider(sim, 'Cat');
    for (let t = 0; t < 200 && c.fun?.stage !== 'riding'; t += 0.1) sim.tick(0.1);
    run(sim, 15);
    (sim as unknown as { freeUp(c: Character): void }).freeUp(c);
    expect(c.fun).toBeNull();
    expect(c.y).toBe(DECK.y);
    expect(c.lastNode).toBeGreaterThanOrEqual(0);
    // Afterwards they go back to the end of the line.
    (sim as unknown as { resumeLife(c: Character): void }).resumeLife(c);
    run(sim, 60);
    expect(c.fun).not.toBeNull();
  });

  it('says what riders are up to', () => {
    const sim = new Sim({ seed: 11, residents: 0 }), said = new Set<string>();
    const crowd = Array.from({ length: 30 }, (_, i) => rider(sim, `q${i}`));
    run(sim, 200, () => crowd.forEach((c) => { if (c.fun) { said.add(sim.describe(c)); expect(sim.placeOf(c)).toBe('Whirligig Pier'); } }));
    expect([...said]).toEqual(expect.arrayContaining(['waiting in line for the Sea Serpent', 'upside down on the Sea Serpent', 'about to go over the top of the Sea Serpent']));
    expect(sim.takeMoments().some((m) => m.kind === 'ride')).toBe(true);
  });
});

/** Seats of the last car are as firmly on the rails as those of the first. */
it('keeps every car on the rails', () => {
  for (let t = 20; t < 60; t += 0.5) for (let car = 0; car < CARS; car++) expect(carFrame(serpentAt(t, 0).s, car).at.y).toBeGreaterThan(0.2);
});
