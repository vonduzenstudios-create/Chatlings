import { describe, expect, it } from 'vitest';
import { CLIPS } from './clips';
import { settle } from './crowd';
import { BODIES, BUILDS, HAIR_COLORS, HEIGHTS, LOOKS, SHIRT_COLORS, SKIN_COLORS, TROUSER_COLORS, withFeatures } from './looks';
import { motion } from './motion';
import { heightOn, ORDINARY, physiqueOf, taller } from './physique';

const all = Object.keys(HEIGHTS).flatMap((height) => Object.keys(BUILDS).flatMap((build) => Object.keys(BODIES).map((body) => ({ height, build, body }))));

describe('body types', () => {
  it('leave an ordinary body as it is', () => {
    expect(physiqueOf({ height: 'average', build: 'medium', body: 'straight' })).toEqual(ORDINARY);
    expect(physiqueOf({ height: 'from an old save', build: '?', body: '?' })).toEqual(ORDINARY);
    expect(taller(ORDINARY)).toBe(0);
  });

  it('never add up to something that no longer looks like a body', () => {
    for (const a of all) {
      const p = physiqueOf(a), name = Object.values(a).join(' ');
      for (const v of Object.values(p)) expect(Number.isFinite(v), name).toBe(true);
      expect(p.legs, name).toBeGreaterThanOrEqual(0.3);
      expect(p.legs, name).toBeLessThan(1.85);
      // Not more than about twice as wide as usual for how tall their trunk is.
      expect(p.waist / p.upper, name).toBeLessThan(2.05);
      expect(p.hip / p.upper, name).toBeLessThan(1.9);
      expect(1.7 + taller(p), name).toBeGreaterThan(1);
      expect(1.7 + taller(p), name).toBeLessThan(2.4);
    }
  });

  it('get larger from each step to the next', () => {
    const heights = Object.keys(HEIGHTS).map((height) => taller(physiqueOf({ height, build: 'medium', body: 'straight' })));
    const waists = Object.keys(BUILDS).map((build) => physiqueOf({ height: 'average', build, body: 'straight' }).waist);
    for (const list of [heights, waists]) expect(list).toEqual([...list].sort((a, b) => a - b));
  });

  it('are all found among people who are born', () => {
    const seen = new Set<string>();
    for (const skin of SKIN_COLORS) for (const hairColor of HAIR_COLORS) for (const topColor of SHIRT_COLORS) for (const legsColor of TROUSER_COLORS.slice(0, 3)) {
      const a = withFeatures({ skin, hairColor, topColor, legsColor });
      for (const part of ['height', 'build', 'body'] as const) seen.add(`${part} ${a[part]}`);
    }
    for (const part of ['height', 'build', 'body'] as const) for (const value of LOOKS[part]) expect(seen).toContain(`${part} ${value}`);
  });

  it('stay on seats, on the ground and on ropes, whoever they are', () => {
    const { tracks } = motion();
    for (const a of all) {
      const size = physiqueOf(a), name = Object.values(a).join(' ');
      const at = (clip: keyof typeof CLIPS, y: number) => { const now = settle(size, clip, tracks[clip], 9); return now.up + heightOn({ legs: now.legs, upper: size.upper }, y, tracks[clip].hips); };
      expect(at('sit', 0.45), name).toBeCloseTo(0.45);
      expect(at('sleep', 0.15), name).toBeCloseTo(0.15);
      expect(at('skate', 0.15), name).toBeCloseTo(0.15);
      expect(at('hang', tracks.hang.hands), name).toBeCloseTo(tracks.hang.hands);
      expect(settle(size, 'sit', tracks.sit, 9).legs, name).toBeLessThan(1.2);
      // Standing about, the feet are on the ground.
      expect(settle(size, 'idle', tracks.idle, 0), name).toEqual({ legs: size.legs, up: 0 });
      // Back up again, nothing holds them any more.
      expect(settle(size, 'get-up', tracks['get-up'], 2.4).up, name).toBeCloseTo(0);
    }
  });
});
