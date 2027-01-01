import { expect, it } from 'vitest';
import { Beside, hiddenPart, TOO_MUCH, type Figure } from './apart';

const person: Figure = { x: 0, y: 0, z: 0, half: 0.36, h: 1.8 }, yak: Figure = { x: 0, y: 0, z: 1.3, half: 0.55, h: 1.3 };

it('knows when somebody stands behind a creature, and when the two are side by side', () => {
  expect(hiddenPart({ x: 0.4, y: 1.3, z: 7 }, person, yak)).toBeGreaterThan(0.5);
  expect(hiddenPart({ x: 6, y: 1.3, z: 0.6 }, person, yak)).toBe(0);
  // From straight above nobody hides anybody.
  expect(hiddenPart({ x: 0.1, y: 14, z: 1 }, person, yak)).toBeLessThan(TOO_MUCH);
});

it('goes round two people who circle each other, smoothly, and leaves the camera alone while both can be seen', () => {
  const beside = new Beside(), still = new Beside(), dt = 1 / 30;
  let last = Math.PI / 2, hidden = 0, fastest = 0;
  for (let t = 0; t < 12; t += dt) {
    // Once round each other in about 15 seconds.
    const turn = t * 0.42, a = { ...person, x: Math.sin(turn) * 0.7, z: Math.cos(turn) * 0.7 }, b = { ...person, x: -a.x, z: -a.z };
    const angle = beside.from(Math.PI / 2, a, b, dt);
    if (hiddenPart({ x: Math.sin(angle) * 7, y: 1.6, z: Math.cos(angle) * 7 }, a, b) > TOO_MUCH) hidden += dt;
    fastest = Math.max(fastest, Math.abs(angle - last) / dt);
    last = angle;
    expect(still.from(Math.PI / 2, { x: 0, z: 1 + t * 0.1 }, { x: 0, z: -1 }, dt)).toBe(Math.PI / 2);
  }
  expect(hidden).toBe(0);
  expect(fastest).toBeLessThan(1);
});
