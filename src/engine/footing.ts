import type { Vec3 } from '../shared';
import type { TownStatus } from './feed';
import { beastAt, type BeastFacts } from './games/beast/moves';
import { deckAt } from './games/chairs/stage';
import { cartAt, type CookoffFacts } from './games/cookoff/gaze';
import { stretcherAt } from './heal/clinic';
import { armTip } from './sea/arms';
import type { Character } from './sim/character';
import { cageY } from './skate/pool';
import type { SkateFacts } from './games/skate/skate';

/**
 * What somebody stands on, lies on or hangs from that moves while they may move about on it: the lift at the Deep End, the record of the
 * Grand Gramophone on its way up, the back of the giant beast, a porter's cart, a stretcher that is picked up, or an arm of the kraken.
 * All of it is drawn from the exact time, and people a moment late (see carried.ts), so they would hang through the floor of a lift.
 * Every page measures their place from the thing itself instead, and only what they do on it is late. `n` says which of several it is.
 */
export interface Footing { on: 'cage' | 'record' | 'beast' | 'cart' | 'stretcher' | 'arm'; n: number }
export type Frame = Vec3 & { yaw: number };

export function footingOf({ arena, game, voyage, care }: Character): Footing | null {
  if (arena) return null;
  if (game) return game.task === 'playing' ? game.footing ?? null : null;
  if (voyage) return voyage.heldBy === null ? null : { on: 'arm', n: voyage.heldBy };
  return care?.part === 'patient' && care.crew.phase === 'taking-hold' ? { on: 'stretcher', n: care.crew.id } : null;
}

/** Where that is, in the same terms as the place of whoever is on it: the world's, or for an arm the ship's. Null when it isn't there. */
export function footingAt({ on, n }: Footing, time: number, { game, stretchers, sea }: Pick<TownStatus, 'game' | 'stretchers' | 'sea'>): Frame | null {
  switch (on) {
    case 'cage': return game?.id === 'skate' ? { x: 0, y: cageY((game.facts as SkateFacts | null)?.liftAt ?? null, time), z: 0, yaw: 0 } : null;
    case 'record': return game?.id === 'chairs' ? { x: 0, y: deckAt(game.part, time - game.partAt), z: 0, yaw: 0 } : null;
    case 'beast': { const acts = game?.id === 'beast' && (game.facts as BeastFacts | null)?.acts; return acts && acts.length ? beastAt(acts, time) : null; }
    case 'cart': {
      const haul = game?.id === 'cookoff' && (game.facts as CookoffFacts | null)?.hauls.find((h) => h.n === n && time >= h.out && time <= h.home);
      return haul ? cartAt(haul, time) : null;
    }
    case 'stretcher': { const s = stretchers.find((o) => o.id === n); return s ? stretcherAt(s, time) : null; }
    case 'arm': {
      const { fight } = sea, arm = fight?.arms.find((a) => a.id === n), ship = fight && sea.ships.find((s) => s.id === fight.ship);
      return arm && ship ? { ...armTip(arm, ship.type, time), yaw: 0 } : null;
    }
  }
}

/** A place as it is measured from a frame, and back again. */
export function within(f: Frame, { x, y, z, yaw }: Frame): Frame {
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw), dx = x - f.x, dz = z - f.z;
  return { x: dx * c - dz * s, y: y - f.y, z: dx * s + dz * c, yaw: yaw - f.yaw };
}
export function outOfFrame(f: Frame, { x, y, z, yaw }: Frame): Frame {
  const s = Math.sin(f.yaw), c = Math.cos(f.yaw);
  return { x: f.x + x * c + z * s, y: f.y + y, z: f.z - x * s + z * c, yaw: f.yaw + yaw };
}
