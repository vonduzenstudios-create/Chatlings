/**
 * The sizes of the ships, in metres. No three.js in here: the crews walk their decks by this list, and the models are built from it.
 * Measured from the middle of the ship at the water, with the bow towards +z. Heights are above the water.
 */

export type ShipType = 'tub' | 'sloop' | 'brig' | 'galleon' | 'pirate' | 'pirate-galleon';

export interface Hull {
  /** What people call one of these. */
  name: string;
  length: number;
  beam: number;
  /** How deep it goes, and how high the main deck, the raised deck at the stern and the rail are. */
  draft: number;
  deck: number;
  poop: number;
  rail: number;
  /** The main deck: half its width, and from the stern to the bow. The raised deck begins where it ends. */
  half: number;
  aft: number;
  fore: number;
  /** Where the masts stand, and how tall they are. */
  masts: { z: number; h: number }[];
  /** The one at the wheel. */
  helm: number;
  /** How many can be on deck, and how many more fit below. */
  onDeck: number;
  below: number;
}

export const HULLS: Record<ShipType, Hull> = {
  tub: { name: 'tub', length: 11, beam: 4.4, draft: 0.9, deck: 1, poop: 1, rail: 0.6, half: 1.65, aft: -3.6, fore: 3.6, masts: [{ z: 0.6, h: 7.5 }], helm: -4.1, onDeck: 8, below: 0 },
  sloop: { name: 'sloop', length: 16, beam: 5.4, draft: 1.2, deck: 1.35, poop: 2, rail: 0.65, half: 2.1, aft: -4.2, fore: 5.6, masts: [{ z: 1.2, h: 12.5 }], helm: -5.6, onDeck: 16, below: 8 },
  brig: { name: 'brig', length: 24, beam: 7.2, draft: 1.7, deck: 1.8, poop: 3, rail: 0.75, half: 2.95, aft: -6.4, fore: 8.4, masts: [{ z: 4.6, h: 16 }, { z: -3.2, h: 17 }], helm: -8.8, onDeck: 30, below: 30 },
  galleon: { name: 'galleon', length: 33, beam: 9.4, draft: 2.3, deck: 2.4, poop: 4.4, rail: 0.8, half: 3.95, aft: -8.4, fore: 11.6, masts: [{ z: 8.4, h: 19 }, { z: -0.4, h: 22 }, { z: -9.6, h: 16 }], helm: -11.6, onDeck: 48, below: 112 },
  pirate: { name: 'pirate ship', length: 24, beam: 7.2, draft: 1.7, deck: 1.8, poop: 3, rail: 0.75, half: 2.95, aft: -6.4, fore: 8.4, masts: [{ z: 4.6, h: 16 }, { z: -3.2, h: 17 }], helm: -8.8, onDeck: 30, below: 30 },
  'pirate-galleon': { name: 'pirate galleon', length: 33, beam: 9.4, draft: 2.3, deck: 2.4, poop: 4.4, rail: 0.8, half: 3.95, aft: -8.4, fore: 11.6, masts: [{ z: 8.4, h: 19 }, { z: -0.4, h: 22 }, { z: -9.6, h: 16 }], helm: -11.6, onDeck: 48, below: 200 },
};

/** Half the width of the deck at some point along it. It narrows towards the bow. */
export function halfAt({ half, fore, aft }: Hull, z: number): number {
  const k = Math.max(0, Math.min(1, (z - fore * 0.45) / (fore * 0.55)));
  return z < aft ? half * 0.9 : half * (1 - 0.42 * k * k);
}

/** How far a ship is along at the shipyard: the keel, the ribs, the planks, the deck and masts, and then ready to go. */
export const STAGES = 5;
export const stageAt = (progress: number) => Math.min(STAGES - 1, Math.floor(progress * (STAGES - 1) + 1e-9));

/** Where the guns stand, on both sides. */
export function gunsOf(type: ShipType): number[] {
  const { length, aft, fore } = HULLS[type];
  const n = length > 30 ? 6 : length > 20 ? 4 : length > 12 ? 2 : 0;
  return Array.from({ length: n }, (_, i) => aft + 2.6 + ((i + 0.5) / n) * (fore - aft - 5));
}
