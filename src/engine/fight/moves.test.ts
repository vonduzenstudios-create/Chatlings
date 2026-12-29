import { describe, expect, it } from 'vitest';
import { fightStyleOf, FIGHT_STYLES, legsOf, MASTER_FROM, STYLE_FROM, type FightStyle, type Skill } from '../../shared';
import { Brawls, type Host } from '../brawl/brawls';
import type { Character } from '../sim/character';
import { makeRng } from '../sim/rng';
import { makeWorld } from '../sim/world';
import { fistsOf, MOVES, nextMove } from './moves';

const DAILY: Record<FightStyle, Skill | null> = { box: null, dojo: 'Self-defense', kicks: 'Running', heavy: 'Mining', sly: 'Stealth' };
const STYLES = Object.keys(DAILY) as FightStyle[];
const world = makeWorld();

/** Fights between two people who differ in nothing but their style. Returns the share that the first one wins, and seconds per fight. */
function play(a: FightStyle, b: FightStyle, level: number, fights: number, seed = 1): { share: number; seconds: number } {
  // Each of them on either side of the picture.
  const left = side(a, b, level, fights / 2, seed), right = side(b, a, level, fights / 2, seed + 99);
  return { share: (left.share + 1 - right.share) / 2, seconds: (left.seconds + right.seconds) / 2 };
}

function side(a: FightStyle, b: FightStyle, level: number, fights: number, seed: number) {
  const people = [a, b].map((style, id) => ({
    id, name: style, userId: `${id}`, walked: 0, skills: DAILY[style] ? { [DAILY[style]!]: level } : {}, temperament: { bold: 0 }, mobs: [], coins: 0,
    phase: 'doing', heading: 0, route: [], spot: null, fightsWon: 0, fightsLost: 0,
  })) as unknown as Character[];
  const host = { time: 0, characters: [], random: makeRng(seed), skill: () => 0, bond: () => 0, isIdle: () => false, gain() {}, sour() {}, emit() {}, note() {}, settle() {}, settleScore() {} };
  const brawls = new Brawls(host as Host, world);
  people.forEach((c, k) => Object.assign(c, { x: 31.4, y: 0.5, z: 60 + k }));
  // Finding a place takes far longer than the fight, so they fight it again and again on the same spot.
  const fight = brawls.start(people[0], people[1], 'a boat')!, ready = fight.fighters.map((f) => ({ ...f }));
  let won = 0, seconds = 0;
  for (let i = 0; i < fights; i++) {
    ready.forEach((f, k) => { Object.assign(fight.fighters[k], f, { form: 0.88 + host.random() * 0.26 }); Object.assign(f.role, { task: 'fighter', until: Infinity }); });
    Object.assign(fight, { phase: 'face-off', phaseAt: host.time, drift: 0, driftTo: 0, lookAt: Infinity });
    let began = 0;
    while (fight.phase !== 'over') { host.time += 0.1; brawls.step(0.1); if (fight.phase === 'face-off') began = host.time; }
    seconds += host.time - began;
    if (fight.fighters[fight.winner!].role.c === people[0]) won++;
  }
  return { share: won / fights, seconds: seconds / fights };
}

describe('fighting styles', () => {
  it('come from what somebody does all day', () => {
    const of = (skills: Partial<Record<Skill, number>>, walked = 0) => fightStyleOf((s) => skills[s] ?? 0, walked, true).style;
    expect(of({})).toBe('box');
    expect(of({ Fishing: 400, 'Self-defense': STYLE_FROM - 1 })).toBe('box');
    expect(of({ Fishing: 400, 'Self-defense': STYLE_FROM })).toBe('dojo');
    expect(of({ 'Self-defense': 50, Running: 60 })).toBe('kicks');
    expect(of({ Woodcutting: 80, Running: 60 })).toBe('heavy');
    expect(of({ Stealth: 90, Woodcutting: 80 })).toBe('sly');
  });

  it('give those who walk a lot the legs for it', () => {
    expect(legsOf(0, 0, true)).toBe(0);
    expect(legsOf(25, 0, true)).toBe(25);
    expect(legsOf(0, 3600, true)).toBeLessThan(STYLE_FROM);
    expect(legsOf(0, 7 * 3600, true)).toBeGreaterThanOrEqual(STYLE_FROM);
    expect(legsOf(20, 3 * 3600, true)).toBeGreaterThan(25);
    expect(legsOf(0, 7 * 3600, false)).toBeLessThan(STYLE_FROM);
  });

  it('keep the best blow for masters, and never do the same twice in a row', () => {
    for (const style of STYLES) if (DAILY[style]) {
      const know = (level: number) => fistsOf({ skills: { [DAILY[style]!]: level }, walked: 0, userId: 'x' } as unknown as Character);
      expect(know(MASTER_FROM).moves.length).toBe(know(STYLE_FROM).moves.length + 1);
      const f = know(MASTER_FROM), r = makeRng(2);
      let last = nextMove(f, r);
      for (let i = 0; i < 100; i++) {
        const next = nextMove(f, r);
        expect(next).not.toBe(last);
        last = next;
      }
      // A sword stays in the hand.
      for (let i = 0; i < 20; i++) expect(MOVES[nextMove(f, r, true)].with).not.toBe('fist');
    }
    expect(FIGHT_STYLES[STYLES[0]].name).toBe('Fisticuffs');
  });

  it.each([STYLE_FROM, MASTER_FROM])('are worth the same (level %i)', (level) => {
    for (const style of STYLES) {
      const others = STYLES.filter((s) => s !== style).map((s, i) => play(style, s, level, 250, i + 1).share);
      const share = others.reduce((a, b) => a + b) / others.length;
      expect(share, style).toBeGreaterThan(0.43);
      expect(share, style).toBeLessThan(0.57);
    }
  });
});
