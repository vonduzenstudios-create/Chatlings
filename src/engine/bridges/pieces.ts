import type { ModelId } from '../../models/catalogue';
import { rng } from '../../models/kit/rng';
import type { Placement } from '../../shared';
import { BRIDGES, type Bridge, GATE, onBridge, piersOf, PIER, TOWER } from './plan';

/** What the bridges are made of, for the world, the pictures and the cameras. */

/** A model that comes in several shapes picks one by its seed. This is a seed that gives a certain shape. */
function seedOf(shape: number, shapes: number): number {
  for (let seed = 1; ; seed++) if (Math.floor(rng(seed)() * shapes) === shape) return seed;
}

const at = (model: ModelId, p: { x: number; y: number; z: number }, yaw: number, scale = 1, seed = 1): Placement => ({ model, x: p.x, y: p.y, z: p.z, yaw, scale, seed });
/** The deck itself. Each piece has its height built in. */
const pieces = (b: Bridge, model: ModelId) => Array.from({ length: b.pieces }, (_, v) => at(model, { ...onBridge(b, ((v + 0.5) * b.length) / b.pieces), y: 0 }, b.yaw, 1, seedOf(v, b.pieces)));

/** Every second pier has a champion on both of its balconies. The others are for people to stand on and look at the sea. */
export const hasStatues = (pier: number) => pier % 2 === 0;

function gladiator(b: Bridge): Placement[] {
  const out = pieces(b, 'gladiator_piece');
  for (const s of [GATE.at, b.length - GATE.at]) out.push(at('gladiator_gate', onBridge(b, s), b.yaw + (s > b.length / 2 ? Math.PI : 0)));
  piersOf(b).forEach((s, i) => {
    if (!i || i === b.pieces || !hasStatues(i)) return;
    for (const k of [-1, 1]) out.push(at('champion_statue', onBridge(b, s, k * (b.half + 0.7 + PIER.balcony * 0.36)), b.yaw - (k * Math.PI) / 2, 1.05));
  });
  return out;
}

const wobbly = (b: Bridge): Placement[] => [
  ...pieces(b, 'wobbly_piece'),
  at('wobbly_tower', onBridge(b, TOWER.at), b.yaw),
  at('wobbly_tower', onBridge(b, b.length - TOWER.at), b.yaw + Math.PI),
];

export const BRIDGE_PARTS: readonly Placement[] = [...gladiator(BRIDGES.gladiator), ...wobbly(BRIDGES.wobbly)];
