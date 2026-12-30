import { describe, expect, it } from 'vitest';
import { TILE } from '../../../models/fine/tiles';
import { BOUNCERS, FISH, LANES, MALLETS } from '../../games/gauntlet/course';
import { bouncerShape, bridgeShape, courseShape, fishShape, malletShape } from './gauntletProps';
import { boardShape, cageShape, duckShape, tapShape } from './skateProps';

describe('the props of the events', () => {
  it('have a colour, a shine and a surface at every corner', () => {
    for (const shape of [malletShape(), fishShape(), bridgeShape(), tapShape(), cageShape(), duckShape(), boardShape()]) {
      const n = shape.getAttribute('position').count;
      for (const [name, size] of [['color', 3], ['aShine', 1], ['aLoc', 4], ['aLocN', 4]] as const) {
        expect(shape.getAttribute(name).count, name).toBe(n);
        expect(shape.getAttribute(name).itemSize, name).toBe(size);
      }
    }
    const planks = bridgeShape().getAttribute('aLoc');
    expect(Array.from({ length: planks.count }, (_, i) => planks.getW(i))).toContain(TILE.wood);
  });

  it('are light enough to be drawn for every lane at once', () => {
    const size = (g: { index: { count: number } | null }) => g.index!.count / 3;
    const all = size(courseShape()) + LANES * (MALLETS.rows.length * size(malletShape()) + FISH.floats.length * size(fishShape()) + BOUNCERS.at.length * size(bouncerShape()) + size(bridgeShape()));
    expect(all).toBeLessThan(560_000);
  });
});
